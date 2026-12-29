import { NextResponse } from "next/server";
import { z } from "zod";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { Listing } from "@/models/Listing";
import {
  requireActiveProfile,
  requireVerifiedProfile,
} from "@/lib/profile-context";
import { serializeListing } from "@/lib/listing-serialize";
import { getPlatformFees } from "@/lib/platform-fees";
import { actorFromUser, writeAudit } from "@/lib/audit";
import { runListingAiVerification } from "@/lib/listing-verification";
import { maybeTriggerFirstListingCsat } from "@/lib/csat";

const imageSchema = z.object({
  url: z.string().url(),
  publicId: z.string().trim().optional(),
  isPrimary: z.boolean().optional(),
  mediaType: z.enum(["image", "video"]).optional(),
});

const createSchema = z.object({
  listingType: z.enum(["hostel", "house", "apartment", "commercial", "other"]),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(10000),
  address: z.object({
    street: z.string().trim().min(1).max(200),
    city: z.string().trim().min(1).max(100),
    state: z.string().trim().min(1).max(100),
    country: z.string().trim().min(1).max(100).default("Nigeria"),
    lat: z.number().min(-90).max(90).optional().nullable(),
    lng: z.number().min(-180).max(180).optional().nullable(),
  }),
  mapEnabled: z.boolean().optional().default(false),
  price: z.object({
    amount: z.number().positive(),
    currency: z.string().trim().min(1).max(8).default("NGN"),
    period: z.enum(["monthly", "yearly", "term"]),
  }),
  amenities: z.array(z.string().trim().min(1).max(80)).max(40).default([]),
  bedrooms: z.number().int().min(0).max(50).optional(),
  bathrooms: z.number().int().min(0).max(50).optional(),
  sizeSqm: z.number().positive().max(100000).optional(),
  images: z.array(imageSchema).max(20).default([]),
  legalSettings: z
    .object({
      provider: z.enum(["hih", "own_legal"]).default("hih"),
      companyName: z.string().trim().max(160).optional(),
      agreementFeePercent: z.number().min(0).max(100).optional(),
    })
    .optional(),
  availabilityStatus: z
    .enum(["available", "pending", "occupied", "draft"])
    .optional()
    .default("draft"),
});

export async function GET() {
  const { user, response } = await assertUser();
  if (response || !user) return response!;

  const active = await requireActiveProfile(user.id, [
    "landlord",
    "estate_manager",
  ]);
  if (!active.ok) {
    return NextResponse.json({ error: active.error }, { status: active.status });
  }

  await connectDB();
  const [rows, fees] = await Promise.all([
    Listing.find({
      $or: [
        { ownerProfileId: active.profile._id },
        { ownerUserId: user.id },
      ],
    })
      .sort({ updatedAt: -1 })
      .lean(),
    getPlatformFees(),
  ]);

  return NextResponse.json({
    listings: rows.map((r) => serializeListing(r)),
    fees: {
      agreementFeePercent: fees.agreementFeePercent,
      platformFeeMinPercent: fees.platformFeeMinPercent,
      platformFeePercentOwnLegal: fees.platformFeePercentOwnLegal,
    },
  });
}

export async function POST(req: Request) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;

  const active = await requireActiveProfile(user.id, [
    "landlord",
    "estate_manager",
  ]);
  if (!active.ok) {
    return NextResponse.json({ error: active.error }, { status: active.status });
  }

  const verified = await requireVerifiedProfile(active.profile);
  if (!verified.ok) {
    return NextResponse.json(
      { error: verified.error },
      { status: verified.status }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid listing data.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const availabilityStatus = data.availabilityStatus || "draft";
  const publishing = availabilityStatus === "available";

  const images =
    data.images.length > 0
      ? data.images.map((img, i) => ({
          url: img.url,
          publicId: img.publicId || "",
          isPrimary: img.isPrimary ?? i === 0,
          mediaType: img.mediaType === "video" ? ("video" as const) : ("image" as const),
        }))
      : [];

  await connectDB();
  const listing = await Listing.create({
    ownerProfileId: active.profile._id,
    ownerUserId: user.id,
    listingType: data.listingType,
    title: data.title,
    description: data.description,
    address: {
      ...data.address,
      ...(data.address.lat != null && data.address.lng != null
        ? { lat: data.address.lat, lng: data.address.lng }
        : {}),
    },
    price: data.price,
    amenities: data.amenities,
    bedrooms: data.bedrooms,
    bathrooms: data.bathrooms,
    sizeSqm: data.sizeSqm,
    images,
    mapEnabled: Boolean(data.mapEnabled),
    availabilityStatus,
    verificationStatus: publishing ? "pending" : "unverified",
    featured: false,
    publishedAt: publishing ? new Date() : undefined,
    legalSettings: data.legalSettings
      ? {
          provider: data.legalSettings.provider,
          companyName:
            data.legalSettings.provider === "own_legal"
              ? data.legalSettings.companyName
              : undefined,
          agreementFeePercent:
            data.legalSettings.provider === "own_legal"
              ? data.legalSettings.agreementFeePercent
              : undefined,
        }
      : { provider: "hih" as const },
  });

  await writeAudit({
    action: "listing.create",
    summary: `Created listing "${listing.title}"`,
    actor: actorFromUser(user),
    entityType: "listing",
    entityId: String(listing._id),
    request: req,
    metadata: {
      availabilityStatus: listing.availabilityStatus,
      verificationStatus: listing.verificationStatus,
    },
  });

  // AI reviews every uploaded property; marketplace never auto-approves.
  if (
    publishing ||
    availabilityStatus === "occupied" ||
    images.length > 0
  ) {
    await runListingAiVerification({
      listing,
      actor: actorFromUser(user),
      trigger: publishing
        ? "publish"
        : availabilityStatus === "occupied"
          ? "occupied_onboard"
          : "create",
    });
  }

  void maybeTriggerFirstListingCsat(user.id);

  return NextResponse.json(
    { listing: serializeListing(listing.toObject()) },
    { status: 201 }
  );
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { assertAdmin } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { actorFromUser, writeAudit } from "@/lib/audit";
import { notifyUser } from "@/lib/profile-context";
import { getOrCreateWallet } from "@/lib/wallet";
import { serializeStayProperty } from "@/lib/stay-serialize";
import { ALL_STAY_PERMISSIONS } from "@/lib/stay-access";
import { StayProperty } from "@/models/StayProperty";
import { StayMember } from "@/models/StayMember";
import { Profile } from "@/models/Profile";
import { User } from "@/models/User";

const createSchema = z.object({
  ownerEmail: z.string().trim().email(),
  kind: z.enum(["hotel", "shortlet"]),
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(8000).optional(),
  address: z.string().trim().max(240).optional(),
  location: z.string().trim().max(160).optional(),
  landmark: z.string().trim().max(160).optional(),
  state: z.string().trim().max(80).optional(),
  lga: z.string().trim().max(80).optional(),
  feeMode: z.enum(["percent", "capped"]).default("percent"),
  feePercent: z.number().min(0).max(100).optional(),
  feeCap: z.number().min(0).optional(),
  publish: z.boolean().optional(),
});

export async function GET(req: Request) {
  const { response } = await assertAdmin("stays:read");
  if (response) return response;
  await connectDB();
  const url = new URL(req.url);
  const status = url.searchParams.get("status") || "all";
  const filter: Record<string, unknown> = {};
  if (status !== "all") filter.status = status;
  const rows = await StayProperty.find(filter).sort({ updatedAt: -1 }).limit(200);
  const ownerIds = [...new Set(rows.map((r) => String(r.ownerUserId)))];
  const owners = await User.find({ _id: { $in: ownerIds } }).select("name email").lean();
  const ownerMap = new Map(owners.map((o) => [String(o._id), o]));
  return NextResponse.json({
    stays: rows.map((row) => {
      const owner = ownerMap.get(String(row.ownerUserId));
      return serializeStayProperty(row, {
        ownerName: owner?.name || "",
        ownerEmail: owner?.email || "",
      });
    }),
  });
}

export async function POST(req: Request) {
  const { user, response } = await assertAdmin("stays:write");
  if (response || !user) return response!;
  const body = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid stay." },
      { status: 400 }
    );
  }

  await connectDB();
  const owner = await User.findOne({ email: parsed.data.ownerEmail.toLowerCase() });
  if (!owner) {
    return NextResponse.json(
      { error: "No House In Hands user exists with that email." },
      { status: 404 }
    );
  }
  const profile = await Profile.findOne({
    userId: owner._id,
    type: { $in: ["landlord", "estate_manager"] },
  }).sort({ createdAt: 1 });
  if (!profile) {
    return NextResponse.json(
      {
        error:
          "The owner must have a landlord or estate manager profile before a stay account can be created.",
      },
      { status: 409 }
    );
  }

  const publish = Boolean(parsed.data.publish);
  const property = await StayProperty.create({
    kind: parsed.data.kind,
    name: parsed.data.name,
    description: parsed.data.description || "",
    ownerUserId: owner._id,
    ownerProfileId: profile._id,
    status: publish ? "published" : "draft",
    publishedAt: publish ? new Date() : undefined,
    location: {
      address: parsed.data.address || "",
      location: parsed.data.location || "",
      landmark: parsed.data.landmark || "",
      state: parsed.data.state || "",
      lga: parsed.data.lga || "",
    },
    feeMode: parsed.data.feeMode,
    feePercent: parsed.data.feePercent ?? 10,
    feeCap: parsed.data.feeCap ?? 0,
  });

  await StayMember.create({
    propertyId: property._id,
    rootPropertyId: property._id,
    userId: owner._id,
    email: owner.email,
    role: "owner",
    permissions: ALL_STAY_PERMISSIONS,
    status: "active",
  });
  await getOrCreateWallet(profile._id);

  await writeAudit({
    action: "stay.created",
    summary: `Created ${property.kind} ${property.name} for ${owner.email}`,
    actor: actorFromUser(user),
    entityType: "stay",
    entityId: String(property._id),
    request: req,
  });

  await notifyUser({
    userId: String(owner._id),
    type: "stay.account_created",
    title: "Stay account created",
    body: `House In Hands created ${property.name}. Open Stays in your portal to add rooms, photos, and team members.`,
    link: "/portal/stays",
    email: { to: owner.email, subject: "Your House In Hands stay account is ready" },
  });

  return NextResponse.json({ stay: serializeStayProperty(property) }, { status: 201 });
}

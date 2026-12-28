import { NextResponse } from "next/server";
import { z } from "zod";
import mongoose from "mongoose";
import { assertAdmin } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { actorFromUser, writeAudit } from "@/lib/audit";
import { applyLocationPatch, stayPropertyPatchSchema } from "@/lib/stay-input";
import { serializeStayBooking, serializeStayProperty, serializeStayUnit } from "@/lib/stay-serialize";
import { notifyStayBusiness, staySalesSummary } from "@/lib/stay-admin";
import { getOrCreateWallet } from "@/lib/wallet";
import { StayProperty } from "@/models/StayProperty";
import { StayUnit } from "@/models/StayUnit";
import { StayBooking } from "@/models/StayBooking";
import { StayMember } from "@/models/StayMember";
import { StayReview } from "@/models/StayReview";
import { StayThread } from "@/models/StayThread";
import { StayMessage } from "@/models/StayMessage";
import { StayCautionCase } from "@/models/StayCautionCase";
import { StayCalendarBlock } from "@/models/StayCalendarBlock";
import { StayInventoryCheck } from "@/models/StayInventoryCheck";
import { AuditLog } from "@/models/AuditLog";
import { User } from "@/models/User";
import { Profile } from "@/models/Profile";
import { WalletTransaction } from "@/models/WalletTransaction";

type Ctx = { params: Promise<{ id: string }> };

const businessSchema = z.object({
  legalName: z.string().trim().max(160).optional(),
  cacNumber: z.string().trim().max(40).optional(),
  businessAddress: z.string().trim().max(240).optional(),
  authorizedRepName: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(30).optional(),
});

const patchSchema = stayPropertyPatchSchema.extend({
  status: z.enum(["draft", "published", "suspended"]).optional(),
  unavailable: z.boolean().optional(),
  reason: z.string().trim().max(2000).optional(),
  feeMode: z.enum(["percent", "capped"]).optional(),
  feePercent: z.number().min(0).max(100).optional(),
  feeCap: z.number().min(0).optional(),
  businessInfo: businessSchema.optional(),
});

export async function GET(_req: Request, ctx: Ctx) {
  const { response } = await assertAdmin("stays:read");
  if (response) return response;
  const { id } = await ctx.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }
  await connectDB();
  const property = await StayProperty.findById(id);
  if (!property) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }

  const [
    owner,
    profile,
    units,
    subsidiaries,
    members,
    bookings,
    reviews,
    threads,
    messages,
    cautions,
    blocks,
    inventories,
    audits,
    sales,
    wallet,
  ] = await Promise.all([
    User.findById(property.ownerUserId).select("name email phone").lean(),
    Profile.findById(property.ownerProfileId).select("status displayName type").lean(),
    StayUnit.find({ propertyId: property._id }).sort({ createdAt: 1 }),
    StayProperty.find({ parentId: property._id }).sort({ name: 1 }),
    StayMember.find({ propertyId: property._id }).sort({ createdAt: 1 }).lean(),
    StayBooking.find({ propertyId: property._id }).sort({ createdAt: -1 }).limit(80),
    StayReview.find({ propertyId: property._id }).sort({ createdAt: -1 }).limit(40).lean(),
    StayThread.find({ propertyId: property._id }).sort({ lastMessageAt: -1 }).limit(30).lean(),
    StayMessage.find({ propertyId: property._id }).sort({ createdAt: -1 }).limit(40).lean(),
    StayCautionCase.find({ propertyId: property._id }).sort({ updatedAt: -1 }).limit(30).lean(),
    StayCalendarBlock.find({ propertyId: property._id }).sort({ startDate: -1 }).limit(40).lean(),
    StayInventoryCheck.find({ propertyId: property._id }).sort({ updatedAt: -1 }).limit(30).lean(),
    AuditLog.find({ entityType: { $in: ["stay", "stay_booking"] }, entityId: String(property._id) })
      .sort({ createdAt: -1 })
      .limit(40)
      .lean(),
    staySalesSummary([property._id]),
    getOrCreateWallet(property.ownerProfileId),
  ]);

  const ledger = await WalletTransaction.find({ profileId: property.ownerProfileId })
    .sort({ createdAt: -1 })
    .limit(40)
    .lean();

  return NextResponse.json({
    stay: serializeStayProperty(property, {
      ownerName: owner?.name || "",
      ownerEmail: owner?.email || "",
      ownerPhone: owner?.phone || "",
      ownerProfileStatus: profile?.status || "",
      ownerProfileName: profile?.displayName || "",
    }),
    units: units.map(serializeStayUnit),
    subsidiaries: subsidiaries.map((row) => serializeStayProperty(row)),
    members: members.map((row) => ({
      email: row.email,
      role: row.role,
      status: row.status,
      permissions: row.permissions,
    })),
    bookings: bookings.map(serializeStayBooking),
    reviews: reviews.map((row) => ({
      id: String(row._id),
      guestName: row.guestName,
      rating: row.rating,
      comment: row.comment,
      createdAt: row.createdAt,
    })),
    threads: threads.map((row) => ({
      id: String(row._id),
      lastPreview: row.lastPreview,
      lastMessageAt: row.lastMessageAt,
    })),
    messages: messages.map((row) => ({
      authorKind: row.authorKind,
      body: row.body,
      createdAt: row.createdAt,
    })),
    cautions: cautions.map((row) => ({
      id: String(row._id),
      status: row.status,
      cautionAmount: row.cautionAmount,
      refundAmount: row.refundAmount,
    })),
    blocks: blocks.map((row) => ({
      startDate: row.startDate,
      endDate: row.endDate,
      reason: row.reason,
    })),
    inventories: inventories.map((row) => ({
      phase: row.phase,
      items: row.items,
      hostSignature: row.hostSignature,
      guestSignature: row.guestSignature,
    })),
    audits: audits.map((row) => ({
      action: row.action,
      summary: row.summary,
      actorEmail: row.actorEmail,
      createdAt: row.createdAt,
    })),
    sales,
    wallet: {
      availableBalance: wallet.availableBalance,
      lockedBalance: wallet.lockedBalance,
      totalCredited: wallet.totalCredited,
      totalWithdrawn: wallet.totalWithdrawn,
    },
    ledger: ledger.map((tx) => ({
      type: tx.type,
      direction: tx.direction,
      amount: tx.amount,
      description: tx.description,
      createdAt: tx.createdAt,
    })),
  });
}

export async function PATCH(req: Request, ctx: Ctx) {
  const { user, response } = await assertAdmin("stays:write");
  if (response || !user) return response!;
  const { id } = await ctx.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }
  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update." }, { status: 400 });
  }

  await connectDB();
  const property = await StayProperty.findById(id);
  if (!property) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }

  const data = parsed.data;
  const reason = data.reason?.trim() || "";
  if ((data.status === "suspended" || data.unavailable === true) && reason.length < 4) {
    return NextResponse.json(
      { error: "Give a reason of at least 4 characters so the business can be emailed." },
      { status: 400 }
    );
  }

  if (data.name) property.name = data.name;
  if (data.description != null) property.description = data.description;
  if (data.location) {
    property.location = applyLocationPatch(
      property.location as unknown as Record<string, unknown>,
      data.location
    ) as unknown as typeof property.location;
  }
  if (data.images) property.images = data.images;
  if (data.amenities) property.amenities = data.amenities;
  if (data.rules != null) property.rules = data.rules;
  if (data.customFields) property.customFields = data.customFields;
  if (data.checkInTime) property.checkInTime = data.checkInTime;
  if (data.checkOutTime) property.checkOutTime = data.checkOutTime;
  if (data.graceMinutes != null) property.graceMinutes = data.graceMinutes;
  if (data.totalRooms != null) property.totalRooms = data.totalRooms;
  if (data.nightlyAmount != null) property.nightlyAmount = data.nightlyAmount;
  if (data.cautionFee != null) property.cautionFee = data.cautionFee;
  if (data.roomsCount != null) property.roomsCount = data.roomsCount;
  if (data.beds != null) property.beds = data.beds;
  if (data.tvs != null) property.tvs = data.tvs;
  if (data.bathrooms != null) property.bathrooms = data.bathrooms;
  if (data.lightAvailability != null) property.lightAvailability = data.lightAvailability;
  if (data.security != null) property.security = data.security;
  if (data.parking != null) property.parking = data.parking;
  if (data.feeMode) property.feeMode = data.feeMode;
  if (data.feePercent != null) property.feePercent = data.feePercent;
  if (data.feeCap != null) property.feeCap = data.feeCap;
  if (data.businessInfo) {
    property.businessInfo = { ...(property.businessInfo || {}), ...data.businessInfo };
  }

  let emailed = false;
  if (data.status) {
    property.status = data.status;
    if (data.status === "published" && !property.publishedAt) {
      property.publishedAt = new Date();
    }
    if (reason) property.statusReason = reason;
    if (data.status === "suspended") {
      await notifyStayBusiness({
        property,
        type: "stay.suspended",
        title: `${property.name} was suspended`,
        body: `House In Hands suspended ${property.name}. Reason: ${reason}`,
        subject: `House In Hands suspended ${property.name}`,
      });
      emailed = true;
    }
  }
  if (data.unavailable != null) {
    property.unavailable = data.unavailable;
    property.unavailableReason = data.unavailable ? reason : "";
    if (data.unavailable) {
      await notifyStayBusiness({
        property,
        type: "stay.unavailable",
        title: `${property.name} is unavailable`,
        body: `House In Hands made ${property.name} unavailable for booking. Reason: ${reason}`,
        subject: `House In Hands made ${property.name} unavailable`,
      });
      emailed = true;
    }
  }
  await property.save();

  await writeAudit({
    action: "stay.admin_updated",
    summary: `Updated stay ${property.name}${reason ? ` · ${reason}` : ""}`,
    actor: actorFromUser(user),
    entityType: "stay",
    entityId: String(property._id),
    metadata: { ...data, emailed },
    request: req,
  });

  return NextResponse.json({ stay: serializeStayProperty(property) });
}

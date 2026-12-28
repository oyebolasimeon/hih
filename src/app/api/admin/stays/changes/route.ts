import { NextResponse } from "next/server";
import { z } from "zod";
import mongoose from "mongoose";
import { assertAdmin } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { actorFromUser, writeAudit } from "@/lib/audit";
import { notifyUser } from "@/lib/profile-context";
import { saveWalletBankDetails } from "@/lib/wallet";
import { StayChangeRequest } from "@/models/StayChangeRequest";
import { StayProperty } from "@/models/StayProperty";
import { User } from "@/models/User";

export async function GET(req: Request) {
  const { response } = await assertAdmin("stays:read");
  if (response) return response;
  await connectDB();
  const url = new URL(req.url);
  const status = url.searchParams.get("status") || "pending";
  const filter: Record<string, unknown> = {};
  if (status !== "all") filter.status = status;
  const rows = await StayChangeRequest.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  const propertyIds = [...new Set(rows.map((r) => String(r.propertyId)))];
  const userIds = [...new Set(rows.map((r) => String(r.ownerUserId)))];
  const [properties, users] = await Promise.all([
    StayProperty.find({ _id: { $in: propertyIds } }).select("name kind").lean(),
    User.find({ _id: { $in: userIds } }).select("name email").lean(),
  ]);
  const propertyMap = new Map(properties.map((p) => [String(p._id), p]));
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  return NextResponse.json({
    requests: rows.map((row) => {
      const payload = { ...(row.payload || {}) } as Record<string, unknown>;
      if (typeof payload.accountNumber === "string") {
        payload.accountNumber = `****${String(payload.accountNumber).slice(-4)}`;
      }
      return {
        id: String(row._id),
        kind: row.kind,
        status: row.status,
        payload,
        reviewNote: row.reviewNote,
        propertyName: propertyMap.get(String(row.propertyId))?.name || "",
        ownerName: userMap.get(String(row.ownerUserId))?.name || "",
        ownerEmail: userMap.get(String(row.ownerUserId))?.email || "",
        createdAt: row.createdAt,
      };
    }),
  });
}

const reviewSchema = z.object({
  id: z.string().min(1),
  decision: z.enum(["approve", "reject"]),
  note: z.string().trim().max(2000).optional(),
});

export async function PATCH(req: Request) {
  const { user, response } = await assertAdmin("stays:write");
  if (response || !user) return response!;
  const body = await req.json().catch(() => null);
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success || !mongoose.Types.ObjectId.isValid(parsed.data.id)) {
    return NextResponse.json({ error: "Invalid review." }, { status: 400 });
  }

  await connectDB();
  const change = await StayChangeRequest.findById(parsed.data.id);
  if (!change) {
    return NextResponse.json({ error: "Request not found." }, { status: 404 });
  }
  if (change.status !== "pending") {
    return NextResponse.json({ error: "This request was already reviewed." }, { status: 409 });
  }

  const approved = parsed.data.decision === "approve";
  if (approved && change.kind === "bank") {
    const payload = change.payload as {
      bankCode?: string;
      bankName?: string;
      accountNumber?: string;
      accountName?: string;
    };
    if (!payload.bankCode || !payload.bankName || !payload.accountNumber || !payload.accountName) {
      return NextResponse.json({ error: "Bank payload is incomplete." }, { status: 400 });
    }
    await saveWalletBankDetails({
      profileId: change.ownerProfileId,
      userId: String(change.ownerUserId),
      bankCode: payload.bankCode,
      bankName: payload.bankName,
      accountNumber: payload.accountNumber,
      accountName: payload.accountName,
    });
  }

  if (approved && change.kind === "business") {
    const property = await StayProperty.findById(change.propertyId);
    if (property) {
      property.businessInfo = {
        ...(property.businessInfo || {}),
        ...(change.payload as Record<string, string>),
      };
      await property.save();
    }
  }

  change.status = approved ? "approved" : "rejected";
  change.reviewNote = parsed.data.note || "";
  change.reviewedAt = new Date();
  await change.save();

  const owner = await User.findById(change.ownerUserId).select("email name").lean();
  const label = change.kind === "bank" ? "business bank account" : "confidential business information";
  await notifyUser({
    userId: String(change.ownerUserId),
    type: approved ? "stay.change_approved" : "stay.change_rejected",
    title: approved ? "Change approved" : "Change rejected",
    body: approved
      ? `Your ${label} update was approved by House In Hands.`
      : `Your ${label} update was rejected.${parsed.data.note ? ` ${parsed.data.note}` : ""}`,
    link: "/portal/stays",
    email: owner?.email
      ? {
          to: owner.email,
          subject: approved
            ? "House In Hands approved your stay account update"
            : "House In Hands could not approve your stay account update",
        }
      : undefined,
  });

  await writeAudit({
    action: approved ? "stay.change_approved" : "stay.change_rejected",
    summary: `${approved ? "Approved" : "Rejected"} ${change.kind} change`,
    actor: actorFromUser(user),
    entityType: "stay_change",
    entityId: String(change._id),
    request: req,
  });

  return NextResponse.json({ ok: true, status: change.status });
}

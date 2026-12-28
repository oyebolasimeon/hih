import { NextResponse } from "next/server";
import { z } from "zod";
import mongoose from "mongoose";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { getStayAccess, hasStayPermission } from "@/lib/stay-access";
import {
  ensureCautionCase,
  serializeCautionCase,
  settleCautionRefund,
} from "@/lib/stay-caution";
import { notifyUser } from "@/lib/profile-context";
import { StayBooking } from "@/models/StayBooking";
import { StayCautionCase } from "@/models/StayCautionCase";

type Ctx = { params: Promise<{ bookingId: string }> };

async function load(bookingId: string, userId: string) {
  if (!mongoose.Types.ObjectId.isValid(bookingId)) return null;
  const booking = await StayBooking.findById(bookingId);
  if (!booking) return null;
  const isGuest = String(booking.guestUserId) === userId;
  const access = await getStayAccess(userId, String(booking.propertyId));
  const isHost = hasStayPermission(access, "manage_bookings");
  if (!isGuest && !isHost) return null;
  const cautionCase = (await StayCautionCase.findOne({ bookingId })) || (await ensureCautionCase(booking));
  return { booking, isGuest, isHost, cautionCase };
}

export async function GET(_req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { bookingId } = await ctx.params;
  await connectDB();
  const loaded = await load(bookingId, user.id);
  if (!loaded) return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  return NextResponse.json({
    caution: loaded.cautionCase ? serializeCautionCase(loaded.cautionCase) : null,
  });
}

const schema = z.object({
  action: z.enum([
    "mark_eligible",
    "open_dispute",
    "propose_percent",
    "consent",
    "escalate",
    "add_evidence",
  ]),
  percent: z.number().min(0).max(100).optional(),
  note: z.string().trim().max(2000).optional(),
  evidenceUrl: z.string().trim().url().optional(),
});

export async function POST(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { bookingId } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid caution action." }, { status: 400 });
  }
  await connectDB();
  const loaded = await load(bookingId, user.id);
  if (!loaded?.cautionCase) {
    return NextResponse.json({ error: "No caution is held on this booking." }, { status: 404 });
  }
  const cautionCase = loaded.cautionCase;
  if (cautionCase.settledAt) {
    return NextResponse.json({ error: "This caution has already been settled." }, { status: 409 });
  }
  if (loaded.booking.status !== "checked_out") {
    return NextResponse.json({ error: "Checkout must be completed first." }, { status: 409 });
  }

  if (parsed.data.action === "mark_eligible") {
    if (!loaded.isHost) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    if (cautionCase.status !== "held") {
      return NextResponse.json({ error: "This caution is already in review." }, { status: 409 });
    }
    await settleCautionRefund({ cautionCase, refundPercent: 100, note: parsed.data.note });
    return NextResponse.json({ caution: serializeCautionCase(cautionCase) });
  }

  if (parsed.data.action === "open_dispute") {
    if (!loaded.isHost) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    if (cautionCase.status !== "held") {
      return NextResponse.json({ error: "This caution is already in review." }, { status: 409 });
    }
    cautionCase.status = "negotiating";
    cautionCase.hostNote = parsed.data.note || "";
    await cautionCase.save();
    await notifyUser({
      userId: String(loaded.booking.guestUserId),
      type: "stay.caution_dispute",
      title: "Caution review opened",
      body: "The host did not mark a full caution refund. You can agree a percentage or escalate to House In Hands.",
      link: "/portal/bookings",
    });
    return NextResponse.json({ caution: serializeCautionCase(cautionCase) });
  }

  if (parsed.data.action === "propose_percent") {
    if (!["negotiating", "awaiting_consent"].includes(cautionCase.status)) {
      return NextResponse.json({ error: "Open a caution dispute before proposing a percentage." }, { status: 409 });
    }
    if (parsed.data.percent == null) {
      return NextResponse.json({ error: "Refund percentage is required." }, { status: 400 });
    }
    cautionCase.proposedPercent = parsed.data.percent;
    cautionCase.status = "awaiting_consent";
    cautionCase.hostConsentAt = loaded.isHost ? new Date() : undefined;
    cautionCase.guestConsentAt = loaded.isGuest ? new Date() : undefined;
    if (loaded.isHost) cautionCase.hostNote = parsed.data.note || cautionCase.hostNote;
    if (loaded.isGuest) cautionCase.guestNote = parsed.data.note || cautionCase.guestNote;
    await cautionCase.save();
    return NextResponse.json({ caution: serializeCautionCase(cautionCase) });
  }

  if (parsed.data.action === "consent") {
    if (cautionCase.status !== "awaiting_consent") {
      return NextResponse.json({ error: "A refund percentage must be proposed first." }, { status: 409 });
    }
    if (cautionCase.proposedPercent == null) {
      return NextResponse.json({ error: "No refund percentage has been proposed." }, { status: 409 });
    }
    if (loaded.isHost) cautionCase.hostConsentAt = new Date();
    if (loaded.isGuest) cautionCase.guestConsentAt = new Date();
    await cautionCase.save();
    if (cautionCase.hostConsentAt && cautionCase.guestConsentAt) {
      await settleCautionRefund({
        cautionCase,
        refundPercent: cautionCase.proposedPercent,
      });
    }
    return NextResponse.json({ caution: serializeCautionCase(cautionCase) });
  }

  if (parsed.data.action === "escalate") {
    if (!["negotiating", "awaiting_consent"].includes(cautionCase.status)) {
      return NextResponse.json({ error: "Escalate after a caution dispute is open." }, { status: 409 });
    }
    cautionCase.status = "escalated";
    if (loaded.isGuest) cautionCase.guestNote = parsed.data.note || cautionCase.guestNote;
    if (loaded.isHost) cautionCase.hostNote = parsed.data.note || cautionCase.hostNote;
    await cautionCase.save();
    await notifyUser({
      userId: String(cautionCase.ownerUserId),
      type: "stay.caution_escalated",
      title: "Caution dispute escalated",
      body: "House In Hands support will review proof of damage and decide the refund percentage.",
      link: "/portal/stays",
    });
    return NextResponse.json({ caution: serializeCautionCase(cautionCase) });
  }

  if (parsed.data.action === "add_evidence") {
    if (!loaded.isHost) {
      return NextResponse.json({ error: "The stay operator must upload proof of damage." }, { status: 403 });
    }
    if (cautionCase.status !== "escalated") {
      return NextResponse.json({ error: "Upload proof after the case is escalated to House In Hands." }, { status: 409 });
    }
    if (!parsed.data.evidenceUrl) {
      return NextResponse.json({ error: "Evidence URL is required." }, { status: 400 });
    }
    cautionCase.evidence.push({
      url: parsed.data.evidenceUrl,
      note: parsed.data.note || "",
      uploadedByUserId: new mongoose.Types.ObjectId(user.id),
      uploadedAt: new Date(),
    });
    await cautionCase.save();
    return NextResponse.json({ caution: serializeCautionCase(cautionCase) });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}

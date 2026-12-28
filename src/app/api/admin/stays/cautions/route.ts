import { NextResponse } from "next/server";
import { z } from "zod";
import mongoose from "mongoose";
import { assertAdmin } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { serializeCautionCase, settleCautionRefund } from "@/lib/stay-caution";
import { StayCautionCase } from "@/models/StayCautionCase";
import { StayBooking } from "@/models/StayBooking";
import { StayInventoryCheck } from "@/models/StayInventoryCheck";

export async function GET(req: Request) {
  const { response } = await assertAdmin("stays:read");
  if (response) return response;
  await connectDB();
  const status = new URL(req.url).searchParams.get("status") || "escalated";
  const filter: Record<string, unknown> = {};
  if (status !== "all") filter.status = status;
  const rows = await StayCautionCase.find(filter).sort({ updatedAt: -1 }).limit(100);
  const bookingIds = rows.map((row) => row.bookingId);
  const [bookings, inventories] = await Promise.all([
    StayBooking.find({ _id: { $in: bookingIds } }).lean(),
    StayInventoryCheck.find({ bookingId: { $in: bookingIds } }).lean(),
  ]);
  const bookingMap = new Map(bookings.map((b) => [String(b._id), b]));
  return NextResponse.json({
    cases: rows.map((row) => {
      const booking = bookingMap.get(String(row.bookingId));
      return {
        ...serializeCautionCase(row),
        propertyName: booking?.propertyName || "",
        guestName: booking?.guestName || "",
        inventories: inventories
          .filter((item) => String(item.bookingId) === String(row.bookingId))
          .map((item) => ({
            phase: item.phase,
            items: item.items,
            hostSignature: item.hostSignature,
            guestSignature: item.guestSignature,
          })),
      };
    }),
  });
}

const schema = z.object({
  id: z.string().min(1),
  refundPercent: z.number().min(0).max(100),
  note: z.string().trim().min(4).max(2000),
});

export async function PATCH(req: Request) {
  const { user, response } = await assertAdmin("stays:write");
  if (response || !user) return response!;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success || !mongoose.Types.ObjectId.isValid(parsed.data.id)) {
    return NextResponse.json({ error: "Invalid decision." }, { status: 400 });
  }
  await connectDB();
  const cautionCase = await StayCautionCase.findById(parsed.data.id);
  if (!cautionCase) {
    return NextResponse.json({ error: "Case not found." }, { status: 404 });
  }
  if (cautionCase.status !== "escalated" && cautionCase.status !== "hih_decided") {
    return NextResponse.json({ error: "Only escalated cases can be decided here." }, { status: 409 });
  }
  if (!cautionCase.evidence?.length) {
    return NextResponse.json(
      { error: "The operator must upload proof of damage before HIH can decide." },
      { status: 409 }
    );
  }
  cautionCase.status = "hih_decided";
  cautionCase.hihDecisionNote = parsed.data.note;
  if (mongoose.Types.ObjectId.isValid(user.id)) {
    cautionCase.decidedByAdminId = new mongoose.Types.ObjectId(user.id);
  }
  cautionCase.decidedAt = new Date();
  await cautionCase.save();
  await settleCautionRefund({
    cautionCase,
    refundPercent: parsed.data.refundPercent,
    note: parsed.data.note,
  });
  return NextResponse.json({ caution: serializeCautionCase(cautionCase) });
}

import { NextResponse } from "next/server";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { serializeStayBooking } from "@/lib/stay-serialize";
import { StayBooking } from "@/models/StayBooking";
import { StayReview } from "@/models/StayReview";
import { StayCautionCase } from "@/models/StayCautionCase";

export async function GET() {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  await connectDB();
  const rows = await StayBooking.find({ guestUserId: user.id })
    .sort({ createdAt: -1 })
    .limit(100);
  const ids = rows.map((row) => row._id);
  const [reviews, cautions] = await Promise.all([
    StayReview.find({ bookingId: { $in: ids } }).select("bookingId").lean(),
    StayCautionCase.find({ bookingId: { $in: ids } }).lean(),
  ]);
  const reviewed = new Set(reviews.map((row) => String(row.bookingId)));
  const cautionMap = new Map(cautions.map((row) => [String(row.bookingId), row]));
  return NextResponse.json({
    bookings: rows.map((row) => ({
      ...serializeStayBooking(row),
      reviewed: reviewed.has(String(row._id)),
      cautionStatus: cautionMap.get(String(row._id))?.status || null,
    })),
  });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import mongoose from "mongoose";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { refreshStayRating } from "@/lib/stay-reviews";
import { StayBooking } from "@/models/StayBooking";
import { StayReview } from "@/models/StayReview";
import { User } from "@/models/User";
import { triggerCsatSafe } from "@/lib/csat";

const schema = z.object({
  bookingId: z.string().min(1),
  rating: z.number().min(1).max(5),
  comment: z.string().trim().max(2000).optional(),
});

export async function POST(req: Request) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success || !mongoose.Types.ObjectId.isValid(parsed.data.bookingId)) {
    return NextResponse.json({ error: "Invalid review." }, { status: 400 });
  }
  await connectDB();
  const booking = await StayBooking.findOne({
    _id: parsed.data.bookingId,
    guestUserId: user.id,
    status: "checked_out",
  });
  if (!booking) {
    return NextResponse.json(
      { error: "You can review a stay after checkout." },
      { status: 409 }
    );
  }
  const existing = await StayReview.findOne({ bookingId: booking._id });
  if (existing) {
    return NextResponse.json({ error: "You already reviewed this stay." }, { status: 409 });
  }
  const dbUser = await User.findById(user.id).select("name").lean();
  const review = await StayReview.create({
    propertyId: booking.propertyId,
    bookingId: booking._id,
    guestUserId: user.id,
    guestName: dbUser?.name || booking.guestName || "Guest",
    rating: parsed.data.rating,
    comment: parsed.data.comment || "",
  });
  const rating = await refreshStayRating(booking.propertyId);
  void triggerCsatSafe({ userId: user.id, trigger: "app_experience" });
  return NextResponse.json({ review, rating }, { status: 201 });
}

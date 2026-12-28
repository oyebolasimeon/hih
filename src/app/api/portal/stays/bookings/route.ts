import { NextResponse } from "next/server";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { serializeStayBooking } from "@/lib/stay-serialize";
import { StayBooking } from "@/models/StayBooking";

export async function GET() {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  await connectDB();
  const rows = await StayBooking.find({ guestUserId: user.id })
    .sort({ createdAt: -1 })
    .limit(100);
  return NextResponse.json({ bookings: rows.map(serializeStayBooking) });
}

import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { uploadImageBuffer } from "@/lib/cloudinary";
import { getStayAccess, hasStayPermission } from "@/lib/stay-access";
import { StayBooking } from "@/models/StayBooking";

type Ctx = { params: Promise<{ bookingId: string }> };

export async function POST(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { bookingId } = await ctx.params;
  if (!mongoose.Types.ObjectId.isValid(bookingId)) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }
  await connectDB();
  const booking = await StayBooking.findById(bookingId);
  if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  const isGuest = String(booking.guestUserId) === user.id;
  const access = await getStayAccess(user.id, String(booking.propertyId));
  if (!isGuest && !hasStayPermission(access, "manage_bookings")) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file is required." }, { status: 400 });
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  try {
    const uploaded = await uploadImageBuffer(buffer, "house-in-hand/stays/evidence");
    return NextResponse.json({ url: uploaded.url });
  } catch {
    return NextResponse.json({ error: "Upload failed." }, { status: 502 });
  }
}

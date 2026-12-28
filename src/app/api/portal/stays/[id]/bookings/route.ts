import { NextResponse } from "next/server";
import { z } from "zod";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { getStayAccess, hasStayPermission } from "@/lib/stay-access";
import { serializeStayBooking } from "@/lib/stay-serialize";
import { StayBooking } from "@/models/StayBooking";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!hasStayPermission(access, "manage_bookings") || !access) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  const rows = await StayBooking.find({ propertyId: access.property._id })
    .sort({ checkIn: -1 })
    .limit(200);
  return NextResponse.json({ bookings: rows.map(serializeStayBooking) });
}

const patchSchema = z.object({
  bookingId: z.string().min(1),
  status: z.enum(["checked_in", "checked_out", "cancelled"]),
});

export async function PATCH(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid booking update." }, { status: 400 });
  }
  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!hasStayPermission(access, "manage_bookings") || !access) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  const booking = await StayBooking.findOne({
    _id: parsed.data.bookingId,
    propertyId: access.property._id,
  });
  if (!booking) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }
  if (parsed.data.status === "cancelled" && booking.status !== "pending_payment") {
    return NextResponse.json(
      { error: "Only unpaid holds can be cancelled here." },
      { status: 409 }
    );
  }
  if (parsed.data.status === "checked_in" || parsed.data.status === "checked_out") {
    return NextResponse.json(
      {
        error:
          "Complete signed inventory with the guest before check-in or check-out.",
      },
      { status: 409 }
    );
  }
  booking.status = parsed.data.status;
  await booking.save();
  return NextResponse.json({ booking: serializeStayBooking(booking) });
}

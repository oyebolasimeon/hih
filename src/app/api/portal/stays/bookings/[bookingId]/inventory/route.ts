import { NextResponse } from "next/server";
import { z } from "zod";
import mongoose from "mongoose";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { getStayAccess, hasStayPermission } from "@/lib/stay-access";
import { StayBooking } from "@/models/StayBooking";
import { StayInventoryCheck } from "@/models/StayInventoryCheck";
import { StayProperty } from "@/models/StayProperty";
import { maybeTriggerStayOccupancyCsat } from "@/lib/csat";

type Ctx = { params: Promise<{ bookingId: string }> };

const itemSchema = z.object({
  name: z.string().trim().min(1).max(120),
  quantity: z.number().min(0).max(500),
  condition: z.enum(["good", "fair", "damaged", "missing"]),
  notes: z.string().trim().max(300).optional(),
});

async function loadBooking(bookingId: string, userId: string) {
  if (!mongoose.Types.ObjectId.isValid(bookingId)) return null;
  const booking = await StayBooking.findById(bookingId);
  if (!booking) return null;
  const isGuest = String(booking.guestUserId) === userId;
  const access = await getStayAccess(userId, String(booking.propertyId));
  const isHost = hasStayPermission(access, "manage_bookings");
  if (!isGuest && !isHost) return null;
  return { booking, isGuest, isHost };
}

export async function GET(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { bookingId } = await ctx.params;
  await connectDB();
  const loaded = await loadBooking(bookingId, user.id);
  if (!loaded) return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  const phase = new URL(req.url).searchParams.get("phase") === "check_out" ? "check_out" : "check_in";
  const check = await StayInventoryCheck.findOne({ bookingId, phase }).lean();
  return NextResponse.json({
    check: check
      ? {
          phase: check.phase,
          items: check.items,
          hostSignature: check.hostSignature || null,
          guestSignature: check.guestSignature || null,
          guestConfirmedMatch: Boolean(check.guestConfirmedMatch),
        }
      : null,
  });
}

const hostSchema = z.object({
  phase: z.enum(["check_in", "check_out"]),
  items: z.array(itemSchema).min(1).max(80),
  signedName: z.string().trim().min(2).max(120),
});

export async function POST(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { bookingId } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = hostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Inventory items and signature are required." }, { status: 400 });
  }
  await connectDB();
  const loaded = await loadBooking(bookingId, user.id);
  if (!loaded?.isHost) {
    return NextResponse.json({ error: "Only the stay team can list inventory." }, { status: 403 });
  }
  if (parsed.data.phase === "check_in" && !["confirmed", "checked_in"].includes(loaded.booking.status)) {
    return NextResponse.json({ error: "Check-in inventory is available after payment." }, { status: 409 });
  }
  if (parsed.data.phase === "check_out" && loaded.booking.status !== "checked_in") {
    return NextResponse.json({ error: "Check-out inventory is available after check-in." }, { status: 409 });
  }

  const check = await StayInventoryCheck.findOneAndUpdate(
    { bookingId, phase: parsed.data.phase },
    {
      bookingId,
      propertyId: loaded.booking.propertyId,
      phase: parsed.data.phase,
      items: parsed.data.items.map((item) => ({
        ...item,
        notes: item.notes || "",
      })),
      hostSignature: {
        signedByUserId: user.id,
        signedName: parsed.data.signedName,
        signedAt: new Date(),
      },
      guestConfirmedMatch: false,
      guestSignature: undefined,
    },
    { upsert: true, new: true }
  );
  return NextResponse.json({ check });
}

const guestSchema = z.object({
  phase: z.enum(["check_in", "check_out"]),
  signedName: z.string().trim().min(2).max(120),
  confirmedMatch: z.boolean(),
});

export async function PATCH(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { bookingId } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = guestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Signature is required." }, { status: 400 });
  }
  await connectDB();
  const loaded = await loadBooking(bookingId, user.id);
  if (!loaded?.isGuest) {
    return NextResponse.json({ error: "Only the guest can confirm inventory." }, { status: 403 });
  }
  const check = await StayInventoryCheck.findOne({
    bookingId,
    phase: parsed.data.phase,
  });
  if (!check?.hostSignature) {
    return NextResponse.json(
      { error: "The host must list and sign the inventory first." },
      { status: 409 }
    );
  }
  if (!parsed.data.confirmedMatch) {
    return NextResponse.json(
      { error: "Confirm that the listed inventory matches what is in the property." },
      { status: 400 }
    );
  }
  check.guestConfirmedMatch = true;
  check.guestSignature = {
    signedByUserId: new mongoose.Types.ObjectId(user.id),
    signedName: parsed.data.signedName,
    signedAt: new Date(),
  };
  await check.save();

  if (parsed.data.phase === "check_in") {
    loaded.booking.status = "checked_in";
    await loaded.booking.save();
    const stay = await StayProperty.findById(loaded.booking.propertyId)
      .select("ownerUserId")
      .lean();
    void maybeTriggerStayOccupancyCsat({
      guestUserId: loaded.booking.guestUserId
        ? String(loaded.booking.guestUserId)
        : null,
      ownerUserId: stay?.ownerUserId ? String(stay.ownerUserId) : null,
    });
  }
  if (parsed.data.phase === "check_out") {
    loaded.booking.status = "checked_out";
    await loaded.booking.save();
  }

  return NextResponse.json({ check, bookingStatus: loaded.booking.status });
}

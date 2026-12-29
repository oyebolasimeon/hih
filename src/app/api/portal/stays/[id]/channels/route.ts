import { NextResponse } from "next/server";
import { z } from "zod";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { getStayAccess, hasStayPermission } from "@/lib/stay-access";
import { parseStayDay } from "@/lib/stay-dates";
import {
  createStayChannelBooking,
  ensureStayChannelSetup,
  stayChannelLabel,
  stayIcalExportUrl,
  syncStayChannelIcal,
} from "@/lib/stay-channels";
import { serializeStayBooking } from "@/lib/stay-serialize";
import { StayBooking } from "@/models/StayBooking";
import type { StayChannelKey } from "@/models/StayProperty";
import { maybeTriggerStayOccupancyCsat } from "@/lib/csat";

type Ctx = { params: Promise<{ id: string }> };

const channelSchema = z.object({
  key: z.enum(["hih", "airbnb", "booking.com", "expedia", "google", "walk_in", "other"]),
  name: z.string().trim().min(1).max(80),
  enabled: z.boolean(),
  listingUrl: z.string().trim().max(500).optional().or(z.literal("")),
  icalImportUrl: z.string().trim().max(800).optional().or(z.literal("")),
});

const patchSchema = z.object({
  channels: z.array(channelSchema).max(12).optional(),
});

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("sync"),
    channel: z.enum(["airbnb", "booking.com", "expedia", "google", "other"]),
    unitId: z.string().optional(),
  }),
  z.object({
    action: z.literal("create_booking"),
    channel: z.enum(["airbnb", "booking.com", "expedia", "google", "walk_in", "other"]),
    unitId: z.string().optional(),
    checkIn: z.string().min(8),
    checkOut: z.string().min(8),
    guestName: z.string().trim().min(2).max(120),
    guestEmail: z.string().trim().email().optional().or(z.literal("")),
    guestPhone: z.string().trim().max(40).optional(),
    channelReservationId: z.string().trim().max(80).optional(),
    notes: z.string().trim().max(500).optional(),
    nightlyAmount: z.number().min(0).optional(),
  }),
  z.object({
    action: z.literal("cancel_booking"),
    bookingId: z.string().min(1),
  }),
]);

export async function GET(_req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!access) return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  if (
    !hasStayPermission(access, "manage_calendar") &&
    !hasStayPermission(access, "manage_bookings")
  ) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const property = await ensureStayChannelSetup(access.property);
  const bookings = await StayBooking.find({
    propertyId: property._id,
    channel: { $ne: "hih" },
  })
    .sort({ checkIn: -1 })
    .limit(100);

  return NextResponse.json({
    channels: (property.channels || []).map((channel) => ({
      ...channel,
      label: stayChannelLabel(channel.key),
      lastSyncedAt: channel.lastSyncedAt || null,
    })),
    icalExportUrl: stayIcalExportUrl(String(property._id), property.icalExportToken || ""),
    bookings: bookings.map(serializeStayBooking),
  });
}

export async function PATCH(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid channel update." }, { status: 400 });
  }
  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!hasStayPermission(access, "manage_calendar") || !access) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  const property = await ensureStayChannelSetup(access.property);
  if (parsed.data.channels) {
    property.channels = parsed.data.channels.map((channel) => ({
      key: channel.key,
      name: channel.name,
      enabled: channel.enabled,
      listingUrl: channel.listingUrl || "",
      icalImportUrl: channel.icalImportUrl || "",
      lastSyncedAt: property.channels.find((row) => row.key === channel.key)?.lastSyncedAt,
    }));
    await property.save();
  }
  return NextResponse.json({
    channels: property.channels,
    icalExportUrl: stayIcalExportUrl(String(property._id), property.icalExportToken || ""),
  });
}

export async function POST(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid channel action." },
      { status: 400 }
    );
  }

  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!access) return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  const property = await ensureStayChannelSetup(access.property);

  try {
    if (parsed.data.action === "sync") {
      if (!hasStayPermission(access, "manage_calendar")) {
        return NextResponse.json({ error: "Forbidden." }, { status: 403 });
      }
      const result = await syncStayChannelIcal({
        property,
        channelKey: parsed.data.channel as StayChannelKey,
        unitId: parsed.data.unitId,
        userId: user.id,
      });
      return NextResponse.json(result);
    }

    if (parsed.data.action === "create_booking") {
      if (!hasStayPermission(access, "manage_bookings") && !hasStayPermission(access, "manage_calendar")) {
        return NextResponse.json({ error: "Forbidden." }, { status: 403 });
      }
      const checkIn = parseStayDay(parsed.data.checkIn);
      const checkOut = parseStayDay(parsed.data.checkOut);
      if (!checkIn || !checkOut || checkOut <= checkIn) {
        return NextResponse.json({ error: "Choose a valid check-in and check-out." }, { status: 400 });
      }
      const booking = await createStayChannelBooking({
        property,
        unitId: parsed.data.unitId,
        channel: parsed.data.channel,
        channelReservationId: parsed.data.channelReservationId,
        checkIn,
        checkOut,
        guestName: parsed.data.guestName,
        guestEmail: parsed.data.guestEmail,
        guestPhone: parsed.data.guestPhone,
        notes: parsed.data.notes,
        nightlyAmount: parsed.data.nightlyAmount,
      });
      void maybeTriggerStayOccupancyCsat({
        guestUserId: booking.guestUserId ? String(booking.guestUserId) : null,
        ownerUserId: property.ownerUserId ? String(property.ownerUserId) : null,
      });
      return NextResponse.json({ booking: serializeStayBooking(booking) }, { status: 201 });
    }

    if (!hasStayPermission(access, "manage_bookings")) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    const booking = await StayBooking.findOne({
      _id: parsed.data.bookingId,
      propertyId: property._id,
    });
    if (!booking) {
      return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    }
    if (!booking.channel || booking.channel === "hih") {
      return NextResponse.json(
        { error: "Only channel or walk-in bookings can be cancelled here." },
        { status: 409 }
      );
    }
    booking.status = "cancelled";
    await booking.save();
    return NextResponse.json({ booking: serializeStayBooking(booking) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Channel action failed." },
      { status: 400 }
    );
  }
}

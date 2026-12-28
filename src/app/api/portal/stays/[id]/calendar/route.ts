import { NextResponse } from "next/server";
import { z } from "zod";
import mongoose from "mongoose";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { getStayAccess, hasStayPermission } from "@/lib/stay-access";
import { parseStayDay } from "@/lib/stay-dates";
import { stayOccupiedNights } from "@/lib/stay-availability";
import { StayCalendarBlock } from "@/models/StayCalendarBlock";
import { StayBooking } from "@/models/StayBooking";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!access) return NextResponse.json({ error: "Stay not found." }, { status: 404 });

  const url = new URL(req.url);
  const unitId = url.searchParams.get("unitId") || "";
  const from = parseStayDay(url.searchParams.get("from") || new Date().toISOString())!;
  const to = parseStayDay(
    url.searchParams.get("to") || new Date(Date.now() + 90 * 86_400_000).toISOString()
  )!;

  const occupied = await stayOccupiedNights({
    propertyId: access.property._id,
    unitId:
      unitId && mongoose.Types.ObjectId.isValid(unitId)
        ? new mongoose.Types.ObjectId(unitId)
        : access.property.kind === "shortlet"
          ? null
          : undefined,
    from,
    to,
  });
  const blocks = await StayCalendarBlock.find({ propertyId: access.property._id })
    .sort({ startDate: 1 })
    .limit(100)
    .lean();
  const bookings = await StayBooking.find({
    propertyId: access.property._id,
    status: { $in: ["pending_payment", "confirmed", "checked_in"] },
  })
    .select("unitId checkIn checkOut status guestName channel")
    .lean();

  return NextResponse.json({
    occupied,
    blocks: blocks.map((b) => ({
      id: String(b._id),
      unitId: b.unitId ? String(b.unitId) : null,
      startDate: b.startDate,
      endDate: b.endDate,
      reason: b.reason,
    })),
    bookings: bookings.map((b) => ({
      id: String(b._id),
      unitId: b.unitId ? String(b.unitId) : null,
      checkIn: b.checkIn,
      checkOut: b.checkOut,
      status: b.status,
      guestName: b.guestName,
      channel: b.channel || "hih",
    })),
  });
}

const blockSchema = z.object({
  unitId: z.string().optional(),
  startDate: z.string().min(8),
  endDate: z.string().min(8),
  reason: z.string().trim().max(200).optional(),
});

export async function POST(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = blockSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid block." }, { status: 400 });
  }
  const start = parseStayDay(parsed.data.startDate);
  const end = parseStayDay(parsed.data.endDate);
  if (!start || !end || end <= start) {
    return NextResponse.json({ error: "End date must be after start date." }, { status: 400 });
  }

  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!hasStayPermission(access, "manage_calendar") || !access) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const block = await StayCalendarBlock.create({
    propertyId: access.property._id,
    unitId:
      parsed.data.unitId && mongoose.Types.ObjectId.isValid(parsed.data.unitId)
        ? parsed.data.unitId
        : undefined,
    startDate: start,
    endDate: end,
    reason: parsed.data.reason || "",
    createdByUserId: user.id,
  });

  return NextResponse.json({
    block: {
      id: String(block._id),
      startDate: block.startDate,
      endDate: block.endDate,
      reason: block.reason,
    },
  });
}

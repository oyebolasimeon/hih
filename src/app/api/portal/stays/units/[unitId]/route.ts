import { NextResponse } from "next/server";
import { z } from "zod";
import mongoose from "mongoose";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { getStayAccess, hasStayPermission } from "@/lib/stay-access";
import { stayCustomFieldSchema, stayImageSchema } from "@/lib/stay-input";
import { serializeStayUnit } from "@/lib/stay-serialize";
import { StayUnit } from "@/models/StayUnit";

type Ctx = { params: Promise<{ unitId: string }> };

const schema = z.object({
  roomType: z.string().trim().max(80).optional(),
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(4000).optional(),
  nightlyAmount: z.number().min(0).optional(),
  images: z.array(stayImageSchema).max(16).optional(),
  amenities: z.array(z.string().trim().min(1).max(80)).max(40).optional(),
  services: z.array(z.string().trim().min(1).max(80)).max(40).optional(),
  checkInTime: z.string().trim().max(8).optional(),
  checkOutTime: z.string().trim().max(8).optional(),
  graceMinutes: z.number().min(0).max(720).optional(),
  customFields: z.array(stayCustomFieldSchema).max(20).optional(),
  rules: z.string().trim().max(4000).optional(),
  status: z.enum(["available", "maintenance", "hidden"]).optional(),
});

export async function PATCH(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { unitId } = await ctx.params;
  if (!mongoose.Types.ObjectId.isValid(unitId)) {
    return NextResponse.json({ error: "Room not found." }, { status: 404 });
  }
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid room update." }, { status: 400 });
  }

  await connectDB();
  const unit = await StayUnit.findById(unitId);
  if (!unit) return NextResponse.json({ error: "Room not found." }, { status: 404 });
  const access = await getStayAccess(user.id, String(unit.propertyId));
  if (!hasStayPermission(access, "manage_rooms")) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  Object.assign(unit, parsed.data);
  await unit.save();
  return NextResponse.json({ unit: serializeStayUnit(unit) });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { getStayAccess, hasStayPermission } from "@/lib/stay-access";
import { stayCustomFieldSchema, stayImageSchema } from "@/lib/stay-input";
import { serializeStayUnit } from "@/lib/stay-serialize";
import { StayUnit } from "@/models/StayUnit";

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({
  roomType: z.string().trim().max(80).optional(),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(4000).optional(),
  nightlyAmount: z.number().min(0),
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

export async function GET(_req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!access) return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  const units = await StayUnit.find({ propertyId: access.property._id }).sort({ createdAt: 1 });
  return NextResponse.json({ units: units.map(serializeStayUnit) });
}

export async function POST(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid room." },
      { status: 400 }
    );
  }
  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!hasStayPermission(access, "manage_rooms") || !access) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  if (access.property.kind !== "hotel") {
    return NextResponse.json({ error: "Rooms belong to hotels." }, { status: 409 });
  }

  const unit = await StayUnit.create({
    propertyId: access.property._id,
    roomType: parsed.data.roomType || "Standard",
    name: parsed.data.name,
    description: parsed.data.description || "",
    nightlyAmount: parsed.data.nightlyAmount,
    images: parsed.data.images || [],
    amenities: parsed.data.amenities || [],
    services: parsed.data.services || [],
    checkInTime: parsed.data.checkInTime || access.property.checkInTime,
    checkOutTime: parsed.data.checkOutTime || access.property.checkOutTime,
    graceMinutes: parsed.data.graceMinutes ?? access.property.graceMinutes,
    customFields: parsed.data.customFields || [],
    rules: parsed.data.rules || "",
    status: parsed.data.status || "available",
  });

  return NextResponse.json({ unit: serializeStayUnit(unit) }, { status: 201 });
}

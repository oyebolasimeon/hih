import { NextResponse } from "next/server";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { getStayAccess, hasStayPermission } from "@/lib/stay-access";
import { applyLocationPatch, stayPropertyPatchSchema } from "@/lib/stay-input";
import { serializeStayProperty, serializeStayUnit } from "@/lib/stay-serialize";
import { ensureStayChannelSetup, stayIcalExportUrl } from "@/lib/stay-channels";
import { StayUnit } from "@/models/StayUnit";
import { StayProperty } from "@/models/StayProperty";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!access) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }
  const property = await ensureStayChannelSetup(access.property);
  const [units, subsidiaries] = await Promise.all([
    StayUnit.find({ propertyId: property._id }).sort({ createdAt: 1 }),
    StayProperty.find({ parentId: property._id }).sort({ name: 1 }),
  ]);
  return NextResponse.json({
    stay: serializeStayProperty(property, {
      isOwner: access.isOwner,
      permissions: access.permissions,
      channels: property.channels || [],
      icalExportToken: property.icalExportToken || "",
      icalExportUrl: stayIcalExportUrl(String(property._id), property.icalExportToken || ""),
    }),
    units: units.map(serializeStayUnit),
    subsidiaries: subsidiaries.map((row) => serializeStayProperty(row)),
  });
}

export async function PATCH(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = stayPropertyPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid stay update." },
      { status: 400 }
    );
  }

  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!hasStayPermission(access, "manage_property") || !access) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const property = access.property;
  const data = parsed.data;
  if (data.name) property.name = data.name;
  if (data.description != null) property.description = data.description;
  if (data.location) {
    property.location = applyLocationPatch(
      property.location as unknown as Record<string, unknown>,
      data.location
    ) as unknown as typeof property.location;
  }
  if (data.images) property.images = data.images;
  if (data.amenities) property.amenities = data.amenities;
  if (data.rules != null) property.rules = data.rules;
  if (data.customFields) property.customFields = data.customFields;
  if (data.checkInTime) property.checkInTime = data.checkInTime;
  if (data.checkOutTime) property.checkOutTime = data.checkOutTime;
  if (data.graceMinutes != null) property.graceMinutes = data.graceMinutes;
  if (data.totalRooms != null) property.totalRooms = data.totalRooms;
  if (data.nightlyAmount != null) property.nightlyAmount = data.nightlyAmount;
  if (data.cautionFee != null) property.cautionFee = data.cautionFee;
  if (data.roomsCount != null) property.roomsCount = data.roomsCount;
  if (data.beds != null) property.beds = data.beds;
  if (data.tvs != null) property.tvs = data.tvs;
  if (data.bathrooms != null) property.bathrooms = data.bathrooms;
  if (data.lightAvailability != null) property.lightAvailability = data.lightAvailability;
  if (data.security != null) property.security = data.security;
  if (data.parking != null) property.parking = data.parking;
  if (data.logoUrl != null) property.logoUrl = data.logoUrl;
  await property.save();

  return NextResponse.json({ stay: serializeStayProperty(property) });
}

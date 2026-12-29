import { NextResponse } from "next/server";
import { z } from "zod";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { getStayAccess, rootPropertyId } from "@/lib/stay-access";
import { serializeStayProperty } from "@/lib/stay-serialize";
import { StayProperty } from "@/models/StayProperty";
import { StayMember } from "@/models/StayMember";
import { ALL_STAY_PERMISSIONS } from "@/lib/stay-access";
import { maybeTriggerFirstListingCsat } from "@/lib/csat";

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({
  kind: z.enum(["hotel", "shortlet"]),
  name: z.string().trim().min(2).max(160),
  address: z.string().trim().max(240).optional(),
  location: z.string().trim().max(160).optional(),
  state: z.string().trim().max(80).optional(),
  lga: z.string().trim().max(80).optional(),
});

export async function POST(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid subsidiary." }, { status: 400 });
  }

  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!access?.isOwner) {
    return NextResponse.json({ error: "Only the stay owner can create subsidiaries." }, { status: 403 });
  }
  if (access.property.parentId) {
    return NextResponse.json(
      { error: "Create subsidiaries from the main stay account." },
      { status: 409 }
    );
  }

  const parent = access.property;
  const child = await StayProperty.create({
    kind: parsed.data.kind,
    name: parsed.data.name,
    ownerUserId: parent.ownerUserId,
    ownerProfileId: parent.ownerProfileId,
    parentId: parent._id,
    status: "draft",
    location: {
      address: parsed.data.address || "",
      location: parsed.data.location || "",
      landmark: "",
      state: parsed.data.state || parent.location?.state || "",
      lga: parsed.data.lga || "",
    },
    feeMode: parent.feeMode,
    feePercent: parent.feePercent,
    feeCap: parent.feeCap,
  });

  await StayMember.create({
    propertyId: child._id,
    rootPropertyId: rootPropertyId(parent),
    userId: parent.ownerUserId,
    email: user.email || "",
    role: "owner",
    permissions: ALL_STAY_PERMISSIONS,
    status: "active",
  });

  void maybeTriggerFirstListingCsat(String(parent.ownerUserId));

  return NextResponse.json({ stay: serializeStayProperty(child) }, { status: 201 });
}

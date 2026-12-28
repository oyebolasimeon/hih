import { NextResponse } from "next/server";
import { z } from "zod";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { getStayAccess, hasStayPermission } from "@/lib/stay-access";
import { notifyUser } from "@/lib/profile-context";
import { StayChangeRequest } from "@/models/StayChangeRequest";
import { Admin } from "@/models/Admin";
import { User } from "@/models/User";

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({
  legalName: z.string().trim().max(160).optional(),
  cacNumber: z.string().trim().max(40).optional(),
  businessAddress: z.string().trim().max(240).optional(),
  authorizedRepName: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(30).optional(),
});

export async function POST(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid business details." }, { status: 400 });
  }
  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!access?.isOwner) {
    return NextResponse.json({ error: "Only the owner can update business information." }, { status: 403 });
  }

  const change = await StayChangeRequest.create({
    propertyId: access.property.parentId || access.property._id,
    ownerUserId: access.property.ownerUserId,
    ownerProfileId: access.property.ownerProfileId,
    kind: "business",
    payload: parsed.data,
  });

  const admins = await Admin.find({ active: true }).select("userId").lean();
  const adminUsers = await User.find({
    _id: { $in: admins.map((a) => a.userId) },
  })
    .select("email")
    .lean();
  for (const admin of adminUsers) {
    if (!admin.email) continue;
    await notifyUser({
      userId: String(admin._id),
      type: "stay.business_review",
      title: "Stay business update needs review",
      body: `${access.property.name} submitted confidential business information.`,
      link: "/admin/stays",
      email: {
        to: admin.email,
        subject: "House In Hands stay business update awaiting approval",
      },
    });
  }

  return NextResponse.json({ requestId: String(change._id), status: "pending" });
}

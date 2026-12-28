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
  bankCode: z.string().trim().min(2).max(8),
  bankName: z.string().trim().min(2).max(120),
  accountNumber: z.string().trim().min(10).max(20),
  accountName: z.string().trim().min(2).max(120),
});

export async function POST(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid bank details." }, { status: 400 });
  }
  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!hasStayPermission(access, "manage_wallet") || !access) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const pending = await StayChangeRequest.findOne({
    propertyId: access.property.parentId || access.property._id,
    kind: "bank",
    status: "pending",
  });
  if (pending) {
    return NextResponse.json(
      { error: "A bank update is already waiting for House In Hands review." },
      { status: 409 }
    );
  }

  const change = await StayChangeRequest.create({
    propertyId: access.property.parentId || access.property._id,
    ownerUserId: access.property.ownerUserId,
    ownerProfileId: access.property.ownerProfileId,
    kind: "bank",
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
      type: "stay.bank_review",
      title: "Stay bank update needs review",
      body: `${access.property.name} submitted a business bank account change.`,
      link: "/admin/stays",
      email: {
        to: admin.email,
        subject: "House In Hands stay bank update awaiting approval",
      },
    });
  }

  await notifyUser({
    userId: String(access.property.ownerUserId),
    type: "stay.bank_pending",
    title: "Bank update submitted",
    body: "Your business bank account is pending House In Hands review.",
    link: "/portal/stays",
  });

  return NextResponse.json({ requestId: String(change._id), status: "pending" });
}

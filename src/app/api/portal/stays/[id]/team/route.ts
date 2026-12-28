import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { z } from "zod";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { getStayAccess, hasStayPermission, rootPropertyId } from "@/lib/stay-access";
import { appUrl } from "@/lib/app-url";
import { notifyUser } from "@/lib/profile-context";
import { sendBrandedMail } from "@/lib/mail";
import { STAY_PERMISSIONS } from "@/models/StayMember";
import { StayMember } from "@/models/StayMember";
import { StayInvite } from "@/models/StayInvite";
import { User } from "@/models/User";

type Ctx = { params: Promise<{ id: string }> };

const inviteSchema = z.object({
  email: z.string().trim().email(),
  permissions: z.array(z.enum(STAY_PERMISSIONS)).min(1),
  propertyIds: z.array(z.string()).optional(),
});

export async function GET(_req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!access) return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  const rootId = rootPropertyId(access.property);
  const members = await StayMember.find({
    rootPropertyId: rootId,
    status: { $ne: "removed" },
  })
    .sort({ createdAt: 1 })
    .lean();
  return NextResponse.json({
    members: members.map((m) => ({
      id: String(m._id),
      propertyId: String(m.propertyId),
      email: m.email,
      role: m.role,
      permissions: m.permissions,
      status: m.status,
      userId: m.userId ? String(m.userId) : null,
    })),
  });
}

export async function POST(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = inviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid invite." }, { status: 400 });
  }

  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!hasStayPermission(access, "manage_team") || !access) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const email = parsed.data.email.toLowerCase();
  const invitee = await User.findOne({ email });
  const targetIds = parsed.data.propertyIds?.length
    ? parsed.data.propertyIds
    : [String(access.property._id)];
  const rootId = rootPropertyId(access.property);

  const created = [];
  for (const propertyId of targetIds) {
    const targetAccess = await getStayAccess(user.id, propertyId);
    if (!targetAccess) continue;
    const member = await StayMember.findOneAndUpdate(
      { propertyId, email },
      {
        propertyId,
        rootPropertyId: rootId,
        userId: invitee?._id,
        email,
        role: "staff",
        permissions: parsed.data.permissions,
        status: invitee ? "active" : "invited",
        invitedByUserId: user.id,
      },
      { upsert: true, new: true }
    );
    created.push(member);
  }

  const token = randomBytes(18).toString("hex");
  await StayInvite.create({
    propertyId: access.property._id,
    rootPropertyId: rootId,
    email,
    permissions: parsed.data.permissions,
    token,
    invitedByUserId: user.id,
    expiresAt: new Date(Date.now() + 14 * 86_400_000),
  });

  const inviteUrl = appUrl(`/portal/stays/invite/${token}`);
  if (invitee) {
    await notifyUser({
      userId: String(invitee._id),
      type: "stay.team_invite",
      title: "You were added to a stay team",
      body: `You can now manage ${access.property.name} on House In Hands.`,
      link: "/portal/stays",
      email: { to: email, subject: "You were added to a House In Hands stay team" },
    });
  } else {
    try {
      await sendBrandedMail({
        to: email,
        subject: "Invitation to manage a House In Hands stay",
        htmlBody: `<p>You have been invited to help manage <strong>${access.property.name}</strong>.</p><p><a href="${inviteUrl}">Accept the invitation</a> after you create or sign in to your House In Hands account.</p>`,
      });
    } catch (err) {
      console.warn("Stay invite email failed:", err);
    }
  }

  return NextResponse.json({
    invited: created.length,
    inviteUrl: invitee ? null : inviteUrl,
  });
}

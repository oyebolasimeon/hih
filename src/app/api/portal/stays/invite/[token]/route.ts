import { NextResponse } from "next/server";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { StayInvite } from "@/models/StayInvite";
import { StayMember } from "@/models/StayMember";

type Ctx = { params: Promise<{ token: string }> };

export async function POST(_req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { token } = await ctx.params;
  await connectDB();
  const invite = await StayInvite.findOne({ token });
  if (!invite || invite.expiresAt < new Date()) {
    return NextResponse.json({ error: "Invite is invalid or expired." }, { status: 404 });
  }
  if (user.email?.toLowerCase() !== invite.email) {
    return NextResponse.json(
      { error: "Sign in with the invited email address to accept." },
      { status: 403 }
    );
  }

  await StayMember.updateMany(
    { rootPropertyId: invite.rootPropertyId, email: invite.email, status: "invited" },
    { userId: user.id, status: "active" }
  );
  invite.acceptedAt = new Date();
  await invite.save();
  return NextResponse.json({ ok: true });
}

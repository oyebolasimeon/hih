import { NextResponse } from "next/server";
import { z } from "zod";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { actorFromUser } from "@/lib/audit";
import { getStayAccess, hasStayPermission } from "@/lib/stay-access";
import { requestWithdrawal, serializeWithdrawal } from "@/lib/wallet";

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({
  amount: z.number().positive(),
});

export async function POST(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid withdrawal." }, { status: 400 });
  }
  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!hasStayPermission(access, "manage_wallet") || !access) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  try {
    const result = await requestWithdrawal({
      profileId: access.property.ownerProfileId,
      userId: String(access.property.ownerUserId),
      amount: parsed.data.amount,
      actor: actorFromUser(user) || { kind: "user", name: user.name || "User" },
    });
    return NextResponse.json({
      withdrawal: serializeWithdrawal(result.withdrawal),
      message: result.message,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Withdrawal failed." },
      { status: 400 }
    );
  }
}

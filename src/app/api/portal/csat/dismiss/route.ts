import { NextResponse } from "next/server";
import { z } from "zod";
import { assertUser } from "@/lib/api-auth";
import { dismissCsatInvite } from "@/lib/csat";

const schema = z.object({
  inviteId: z.string().min(1),
});

export async function POST(req: Request) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid feedback request." }, { status: 400 });
  }
  await dismissCsatInvite(user.id, parsed.data.inviteId);
  return NextResponse.json({ success: true });
}

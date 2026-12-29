import { NextResponse } from "next/server";
import { z } from "zod";
import { assertUser } from "@/lib/api-auth";
import { submitCsatByToken } from "@/lib/csat";

const schema = z.object({
  token: z.string().min(16),
  score: z.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional(),
});

export async function POST(req: Request) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Choose a score from 1 to 5." }, { status: 400 });
  }
  const result = await submitCsatByToken({
    token: parsed.data.token,
    score: parsed.data.score,
    comment: parsed.data.comment,
    channel: "in_app",
    userId: user.id,
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ success: true });
}

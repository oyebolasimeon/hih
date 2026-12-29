import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { submitCsatByToken } from "@/lib/csat";
import { CsatInvite } from "@/models/CsatInvite";
import { CsatSurvey } from "@/models/CsatSurvey";

type Ctx = { params: Promise<{ token: string }> };

const submitSchema = z.object({
  score: z.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional(),
});

export async function GET(_req: Request, ctx: Ctx) {
  const { token } = await ctx.params;
  await connectDB();
  const invite = await CsatInvite.findOne({ token }).lean();
  if (!invite) {
    return NextResponse.json({ error: "This feedback link is invalid." }, { status: 404 });
  }
  const survey = await CsatSurvey.findById(invite.surveyId).lean();
  if (!survey) {
    return NextResponse.json({ error: "This feedback link is invalid." }, { status: 404 });
  }
  return NextResponse.json({
    csat: {
      title: survey.title,
      question: survey.question,
      followUpPrompt: survey.followUpPrompt,
      status: invite.status,
      expired: invite.expiresAt < new Date() || invite.status === "expired",
      completed: invite.status === "completed",
    },
  });
}

export async function POST(req: Request, ctx: Ctx) {
  const { token } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = submitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Choose a score from 1 to 5." }, { status: 400 });
  }
  const result = await submitCsatByToken({
    token,
    score: parsed.data.score,
    comment: parsed.data.comment,
    channel: "email",
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ success: true });
}

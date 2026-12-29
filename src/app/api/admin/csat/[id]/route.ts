import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { assertAdmin } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { csatSurveySchema, serializeCsatSurvey } from "@/lib/csat-admin";
import { CsatResponse } from "@/models/CsatResponse";
import { CsatSurvey } from "@/models/CsatSurvey";
import { User } from "@/models/User";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { response } = await assertAdmin("users:read");
  if (response) return response;
  const { id } = await ctx.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid CSAT." }, { status: 400 });
  }
  await connectDB();
  const survey = await CsatSurvey.findById(id);
  if (!survey) {
    return NextResponse.json({ error: "CSAT not found." }, { status: 404 });
  }
  const responses = await CsatResponse.find({ surveyId: survey._id })
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();
  const users = await User.find({
    _id: { $in: responses.map((r) => r.userId) },
  })
    .select("name email")
    .lean();
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  return NextResponse.json({
    survey: serializeCsatSurvey(survey),
    responses: responses.map((row) => ({
      id: String(row._id),
      score: row.score,
      comment: row.comment,
      channel: row.channel,
      createdAt: row.createdAt.toISOString(),
      userName: userMap.get(String(row.userId))?.name || "User",
      userEmail: userMap.get(String(row.userId))?.email || "",
    })),
  });
}

export async function PATCH(req: Request, ctx: Ctx) {
  const { response } = await assertAdmin("users:write");
  if (response) return response;
  const { id } = await ctx.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid CSAT." }, { status: 400 });
  }
  const body = await req.json().catch(() => null);
  const parsed = csatSurveySchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the CSAT fields." }, { status: 400 });
  }
  await connectDB();
  const survey = await CsatSurvey.findById(id);
  if (!survey) {
    return NextResponse.json({ error: "CSAT not found." }, { status: 404 });
  }
  const data = parsed.data;
  if (data.title) survey.title = data.title;
  if (data.question) survey.question = data.question;
  if (data.followUpPrompt != null) survey.followUpPrompt = data.followUpPrompt;
  if (data.trigger && !survey.builtIn) survey.trigger = data.trigger;
  if (data.audience) survey.audience = data.audience;
  if (data.channels) survey.channels = data.channels;
  if (data.timing) survey.timing = data.timing;
  if (data.delayMinutes != null) survey.delayMinutes = data.delayMinutes;
  if (data.durationDays != null) survey.durationDays = data.durationDays;
  if (data.oneTime != null) survey.oneTime = data.oneTime;
  if (data.active != null) survey.active = data.active;
  if (data.startsAt !== undefined) {
    survey.startsAt = data.startsAt ? new Date(data.startsAt) : null;
  }
  if (data.endsAt !== undefined) {
    survey.endsAt = data.endsAt ? new Date(data.endsAt) : null;
  }
  await survey.save();
  return NextResponse.json({ survey: serializeCsatSurvey(survey) });
}

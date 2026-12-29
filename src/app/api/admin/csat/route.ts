import { NextResponse } from "next/server";
import { assertAdmin } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { ensureDefaultCsatSurveys } from "@/lib/csat";
import {
  csatSurveySchema,
  serializeCsatSurvey,
  slugifyCsatKey,
} from "@/lib/csat-admin";
import { CsatInvite } from "@/models/CsatInvite";
import { CsatResponse } from "@/models/CsatResponse";
import { CsatSurvey } from "@/models/CsatSurvey";

export async function GET() {
  const { response } = await assertAdmin("users:read");
  if (response) return response;
  await connectDB();
  await ensureDefaultCsatSurveys();

  const surveys = await CsatSurvey.find().sort({ builtIn: -1, createdAt: -1 });
  const surveyIds = surveys.map((s) => s._id);
  const [inviteCounts, responseStats] = await Promise.all([
    CsatInvite.aggregate<{ _id: { surveyId: unknown; status: string }; count: number }>([
      { $match: { surveyId: { $in: surveyIds } } },
      { $group: { _id: { surveyId: "$surveyId", status: "$status" }, count: { $sum: 1 } } },
    ]),
    CsatResponse.aggregate<{
      _id: unknown;
      count: number;
      average: number;
    }>([
      { $match: { surveyId: { $in: surveyIds } } },
      {
        $group: {
          _id: "$surveyId",
          count: { $sum: 1 },
          average: { $avg: "$score" },
        },
      },
    ]),
  ]);

  const stats = new Map(
    responseStats.map((row) => [
      String(row._id),
      { responses: row.count, average: Number(row.average.toFixed(2)) },
    ])
  );
  const invites = new Map<string, Record<string, number>>();
  for (const row of inviteCounts) {
    const id = String(row._id.surveyId);
    const current = invites.get(id) || {};
    current[row._id.status] = row.count;
    invites.set(id, current);
  }

  return NextResponse.json({
    surveys: surveys.map((survey) => ({
      ...serializeCsatSurvey(survey),
      responses: stats.get(String(survey._id))?.responses || 0,
      average: stats.get(String(survey._id))?.average || 0,
      invites: invites.get(String(survey._id)) || {},
    })),
  });
}

export async function POST(req: Request) {
  const { response } = await assertAdmin("users:write");
  if (response) return response;
  const body = await req.json().catch(() => null);
  const parsed = csatSurveySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the CSAT title, question, and schedule." }, { status: 400 });
  }
  await connectDB();
  const data = parsed.data;
  const survey = await CsatSurvey.create({
    key: slugifyCsatKey(data.title),
    title: data.title,
    question: data.question,
    followUpPrompt: data.followUpPrompt || "What should we improve?",
    trigger: data.trigger,
    audience: data.audience,
    channels: data.channels,
    timing: data.timing,
    delayMinutes: data.delayMinutes ?? (data.timing === "delay" ? 60 : 0),
    durationDays: data.durationDays ?? 14,
    oneTime: data.oneTime ?? data.timing === "one_time",
    active: data.active ?? true,
    startsAt: data.startsAt ? new Date(data.startsAt) : null,
    endsAt: data.endsAt ? new Date(data.endsAt) : null,
    builtIn: false,
  });
  return NextResponse.json({ survey: serializeCsatSurvey(survey) }, { status: 201 });
}

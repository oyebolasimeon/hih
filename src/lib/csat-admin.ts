import {
  CSAT_AUDIENCES,
  CSAT_TIMINGS,
  CSAT_TRIGGERS,
  type ICsatSurvey,
} from "@/models/CsatSurvey";
import { z } from "zod";

export const csatSurveySchema = z.object({
  title: z.string().trim().min(3).max(160),
  question: z.string().trim().min(8).max(400),
  followUpPrompt: z.string().trim().max(240).optional(),
  trigger: z.enum(CSAT_TRIGGERS),
  audience: z.enum(CSAT_AUDIENCES).default("all"),
  channels: z.array(z.enum(["in_app", "email"])).min(1),
  timing: z.enum(CSAT_TIMINGS).default("instant"),
  delayMinutes: z.number().int().min(0).max(60 * 24 * 30).optional(),
  durationDays: z.number().int().min(1).max(365).optional(),
  oneTime: z.boolean().optional(),
  active: z.boolean().optional(),
  startsAt: z.string().datetime().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
});

export function serializeCsatSurvey(survey: ICsatSurvey) {
  return {
    id: String(survey._id),
    key: survey.key,
    title: survey.title,
    question: survey.question,
    followUpPrompt: survey.followUpPrompt,
    trigger: survey.trigger,
    audience: survey.audience,
    channels: survey.channels,
    timing: survey.timing,
    delayMinutes: survey.delayMinutes,
    durationDays: survey.durationDays,
    oneTime: survey.oneTime,
    active: survey.active,
    startsAt: survey.startsAt ? survey.startsAt.toISOString() : null,
    endsAt: survey.endsAt ? survey.endsAt.toISOString() : null,
    builtIn: survey.builtIn,
    createdAt: survey.createdAt.toISOString(),
  };
}

export function slugifyCsatKey(title: string) {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return `${base || "csat"}-${Date.now().toString(36)}`;
}

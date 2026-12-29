import mongoose, { Schema, models, model } from "mongoose";

export const CSAT_TRIGGERS = [
  "signup",
  "first_listing",
  "first_occupancy_tenant",
  "first_occupancy_landlord",
  "first_occupancy_stay_host",
  "first_occupancy_stay_guest",
  "app_experience",
  "custom",
] as const;

export type CsatTrigger = (typeof CSAT_TRIGGERS)[number];

export const CSAT_AUDIENCES = [
  "all",
  "tenant",
  "student",
  "landlord",
  "estate_manager",
  "stay_host",
  "stay_guest",
] as const;

export type CsatAudience = (typeof CSAT_AUDIENCES)[number];

export const CSAT_TIMINGS = [
  "instant",
  "delay",
  "stage",
  "duration",
  "one_time",
] as const;

export type CsatTiming = (typeof CSAT_TIMINGS)[number];

export interface ICsatSurvey {
  _id: mongoose.Types.ObjectId;
  key: string;
  title: string;
  question: string;
  followUpPrompt: string;
  trigger: CsatTrigger;
  audience: CsatAudience;
  channels: Array<"in_app" | "email">;
  timing: CsatTiming;
  delayMinutes: number;
  durationDays: number;
  oneTime: boolean;
  active: boolean;
  startsAt?: Date | null;
  endsAt?: Date | null;
  builtIn: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CsatSurveySchema = new Schema<ICsatSurvey>(
  {
    key: { type: String, required: true, unique: true, trim: true, lowercase: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    question: { type: String, required: true, trim: true, maxlength: 400 },
    followUpPrompt: {
      type: String,
      default: "What should we improve?",
      trim: true,
      maxlength: 240,
    },
    trigger: { type: String, enum: CSAT_TRIGGERS, required: true, index: true },
    audience: { type: String, enum: CSAT_AUDIENCES, default: "all" },
    channels: {
      type: [String],
      enum: ["in_app", "email"],
      default: ["in_app", "email"],
    },
    timing: { type: String, enum: CSAT_TIMINGS, default: "instant" },
    delayMinutes: { type: Number, default: 0, min: 0 },
    durationDays: { type: Number, default: 14, min: 1, max: 365 },
    oneTime: { type: Boolean, default: true },
    active: { type: Boolean, default: true, index: true },
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null },
    builtIn: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const CsatSurvey =
  models.CsatSurvey || model<ICsatSurvey>("CsatSurvey", CsatSurveySchema);

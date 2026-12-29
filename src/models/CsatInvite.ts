import mongoose, { Schema, models, model } from "mongoose";
import type { CsatTrigger } from "@/models/CsatSurvey";

export type CsatInviteStatus =
  | "pending"
  | "shown"
  | "completed"
  | "dismissed"
  | "expired";

export interface ICsatInvite {
  _id: mongoose.Types.ObjectId;
  surveyId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  trigger: CsatTrigger;
  token: string;
  status: CsatInviteStatus;
  context: Record<string, string>;
  availableAt: Date;
  expiresAt: Date;
  emailSentAt?: Date | null;
  shownAt?: Date | null;
  completedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const CsatInviteSchema = new Schema<ICsatInvite>(
  {
    surveyId: {
      type: Schema.Types.ObjectId,
      ref: "CsatSurvey",
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    trigger: { type: String, required: true },
    token: { type: String, required: true, unique: true, index: true },
    status: {
      type: String,
      enum: ["pending", "shown", "completed", "dismissed", "expired"],
      default: "pending",
      index: true,
    },
    context: { type: Schema.Types.Mixed, default: {} },
    availableAt: { type: Date, required: true, index: true },
    expiresAt: { type: Date, required: true, index: true },
    emailSentAt: { type: Date, default: null },
    shownAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

CsatInviteSchema.index({ surveyId: 1, userId: 1 });

export const CsatInvite =
  models.CsatInvite || model<ICsatInvite>("CsatInvite", CsatInviteSchema);

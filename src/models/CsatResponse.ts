import mongoose, { Schema, models, model } from "mongoose";

export interface ICsatResponse {
  _id: mongoose.Types.ObjectId;
  surveyId: mongoose.Types.ObjectId;
  inviteId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  score: number;
  comment: string;
  channel: "in_app" | "email";
  createdAt: Date;
  updatedAt: Date;
}

const CsatResponseSchema = new Schema<ICsatResponse>(
  {
    surveyId: {
      type: Schema.Types.ObjectId,
      ref: "CsatSurvey",
      required: true,
      index: true,
    },
    inviteId: {
      type: Schema.Types.ObjectId,
      ref: "CsatInvite",
      required: true,
      unique: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    score: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: "", trim: true, maxlength: 2000 },
    channel: { type: String, enum: ["in_app", "email"], default: "in_app" },
  },
  { timestamps: true }
);

export const CsatResponse =
  models.CsatResponse || model<ICsatResponse>("CsatResponse", CsatResponseSchema);

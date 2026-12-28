import mongoose, { Schema, models, model } from "mongoose";

export type StayCautionStatus =
  | "held"
  | "refunded"
  | "negotiating"
  | "awaiting_consent"
  | "escalated"
  | "hih_decided"
  | "settled";

export interface IStayCautionEvidence {
  url: string;
  note: string;
  uploadedByUserId: mongoose.Types.ObjectId;
  uploadedAt: Date;
}

export interface IStayCautionCase {
  _id: mongoose.Types.ObjectId;
  bookingId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  guestUserId: mongoose.Types.ObjectId;
  ownerUserId: mongoose.Types.ObjectId;
  cautionAmount: number;
  refundPercent: number;
  refundAmount: number;
  hostKeepAmount: number;
  status: StayCautionStatus;
  hostNote: string;
  guestNote: string;
  proposedPercent?: number;
  hostConsentAt?: Date;
  guestConsentAt?: Date;
  evidence: IStayCautionEvidence[];
  hihDecisionNote: string;
  decidedByAdminId?: mongoose.Types.ObjectId;
  decidedAt?: Date;
  settledAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const EvidenceSchema = new Schema<IStayCautionEvidence>(
  {
    url: { type: String, required: true, trim: true },
    note: { type: String, default: "", trim: true },
    uploadedByUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const StayCautionCaseSchema = new Schema<IStayCautionCase>(
  {
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: "StayBooking",
      required: true,
      unique: true,
    },
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: "StayProperty",
      required: true,
      index: true,
    },
    guestUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    ownerUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    cautionAmount: { type: Number, required: true, min: 0 },
    refundPercent: { type: Number, default: 0, min: 0, max: 100 },
    refundAmount: { type: Number, default: 0, min: 0 },
    hostKeepAmount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: [
        "held",
        "refunded",
        "negotiating",
        "awaiting_consent",
        "escalated",
        "hih_decided",
        "settled",
      ],
      default: "held",
      index: true,
    },
    hostNote: { type: String, default: "", trim: true },
    guestNote: { type: String, default: "", trim: true },
    proposedPercent: { type: Number, min: 0, max: 100 },
    hostConsentAt: { type: Date },
    guestConsentAt: { type: Date },
    evidence: { type: [EvidenceSchema], default: [] },
    hihDecisionNote: { type: String, default: "", trim: true },
    decidedByAdminId: { type: Schema.Types.ObjectId, ref: "Admin" },
    decidedAt: { type: Date },
    settledAt: { type: Date },
  },
  { timestamps: true }
);

export const StayCautionCase =
  models.StayCautionCase ||
  model<IStayCautionCase>("StayCautionCase", StayCautionCaseSchema);

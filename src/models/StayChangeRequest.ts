import mongoose, { Schema, models, model } from "mongoose";

export type StayChangeKind = "bank" | "business";
export type StayChangeStatus = "pending" | "approved" | "rejected";

export interface IStayChangeRequest {
  _id: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  ownerUserId: mongoose.Types.ObjectId;
  ownerProfileId: mongoose.Types.ObjectId;
  kind: StayChangeKind;
  status: StayChangeStatus;
  payload: Record<string, unknown>;
  reviewNote: string;
  reviewedByAdminId?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const StayChangeRequestSchema = new Schema<IStayChangeRequest>(
  {
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: "StayProperty",
      required: true,
      index: true,
    },
    ownerUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    ownerProfileId: {
      type: Schema.Types.ObjectId,
      ref: "Profile",
      required: true,
    },
    kind: { type: String, enum: ["bank", "business"], required: true, index: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      index: true,
    },
    payload: { type: Schema.Types.Mixed, required: true },
    reviewNote: { type: String, default: "", trim: true },
    reviewedByAdminId: { type: Schema.Types.ObjectId, ref: "Admin" },
    reviewedAt: { type: Date },
  },
  { timestamps: true }
);

export const StayChangeRequest =
  models.StayChangeRequest ||
  model<IStayChangeRequest>("StayChangeRequest", StayChangeRequestSchema);

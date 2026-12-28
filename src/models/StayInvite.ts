import mongoose, { Schema, models, model } from "mongoose";
import type { StayPermission } from "@/models/StayMember";

export interface IStayInvite {
  _id: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  rootPropertyId: mongoose.Types.ObjectId;
  email: string;
  permissions: StayPermission[];
  token: string;
  invitedByUserId: mongoose.Types.ObjectId;
  acceptedAt?: Date;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const StayInviteSchema = new Schema<IStayInvite>(
  {
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: "StayProperty",
      required: true,
      index: true,
    },
    rootPropertyId: {
      type: Schema.Types.ObjectId,
      ref: "StayProperty",
      required: true,
    },
    email: { type: String, required: true, lowercase: true, trim: true },
    permissions: { type: [String], default: [] },
    token: { type: String, required: true, unique: true, index: true },
    invitedByUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    acceptedAt: { type: Date },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

export const StayInvite =
  models.StayInvite || model<IStayInvite>("StayInvite", StayInviteSchema);

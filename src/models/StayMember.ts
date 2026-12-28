import mongoose, { Schema, models, model } from "mongoose";
import {
  STAY_PERMISSIONS,
  type StayPermission,
} from "@/lib/stay-permissions";

export { STAY_PERMISSIONS, type StayPermission };
export type StayMemberRole = "owner" | "manager" | "staff";
export type StayMemberStatus = "invited" | "active" | "removed";

export interface IStayMember {
  _id: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  rootPropertyId: mongoose.Types.ObjectId;
  userId?: mongoose.Types.ObjectId;
  email: string;
  role: StayMemberRole;
  permissions: StayPermission[];
  status: StayMemberStatus;
  invitedByUserId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const StayMemberSchema = new Schema<IStayMember>(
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
      index: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    role: {
      type: String,
      enum: ["owner", "manager", "staff"],
      default: "staff",
    },
    permissions: {
      type: [String],
      enum: STAY_PERMISSIONS,
      default: [],
    },
    status: {
      type: String,
      enum: ["invited", "active", "removed"],
      default: "active",
      index: true,
    },
    invitedByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

StayMemberSchema.index({ propertyId: 1, email: 1 }, { unique: true });

export const StayMember =
  models.StayMember || model<IStayMember>("StayMember", StayMemberSchema);

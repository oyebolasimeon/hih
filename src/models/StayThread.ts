import mongoose, { Schema, models, model } from "mongoose";

export interface IStayThread {
  _id: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  guestUserId: mongoose.Types.ObjectId;
  lastMessageAt: Date;
  lastPreview: string;
  createdAt: Date;
  updatedAt: Date;
}

const StayThreadSchema = new Schema<IStayThread>(
  {
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: "StayProperty",
      required: true,
      index: true,
    },
    guestUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    lastMessageAt: { type: Date, default: Date.now },
    lastPreview: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

StayThreadSchema.index({ propertyId: 1, guestUserId: 1 }, { unique: true });

export const StayThread =
  models.StayThread || model<IStayThread>("StayThread", StayThreadSchema);

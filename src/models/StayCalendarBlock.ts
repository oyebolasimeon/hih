import mongoose, { Schema, models, model } from "mongoose";

export interface IStayCalendarBlock {
  _id: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  unitId?: mongoose.Types.ObjectId;
  startDate: Date;
  endDate: Date;
  reason: string;
  source: "manual" | "ical";
  channel?: string;
  externalUid?: string;
  createdByUserId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const StayCalendarBlockSchema = new Schema<IStayCalendarBlock>(
  {
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: "StayProperty",
      required: true,
      index: true,
    },
    unitId: { type: Schema.Types.ObjectId, ref: "StayUnit", index: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    reason: { type: String, default: "", trim: true },
    source: { type: String, enum: ["manual", "ical"], default: "manual", index: true },
    channel: { type: String, trim: true },
    externalUid: { type: String, trim: true },
    createdByUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

export const StayCalendarBlock =
  models.StayCalendarBlock ||
  model<IStayCalendarBlock>("StayCalendarBlock", StayCalendarBlockSchema);

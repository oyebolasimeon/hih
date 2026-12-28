import mongoose, { Schema, models, model } from "mongoose";
import type { IStayCustomField, IStayImage } from "@/models/StayProperty";

export type StayUnitStatus = "available" | "maintenance" | "hidden";

export interface IStayUnit {
  _id: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  roomType: string;
  name: string;
  description: string;
  nightlyAmount: number;
  images: IStayImage[];
  amenities: string[];
  services: string[];
  checkInTime: string;
  checkOutTime: string;
  graceMinutes: number;
  customFields: IStayCustomField[];
  rules: string;
  status: StayUnitStatus;
  createdAt: Date;
  updatedAt: Date;
}

const StayUnitSchema = new Schema<IStayUnit>(
  {
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: "StayProperty",
      required: true,
      index: true,
    },
    roomType: { type: String, default: "Standard", trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "", trim: true },
    nightlyAmount: { type: Number, required: true, min: 0 },
    images: {
      type: [
        {
          url: { type: String, required: true },
          publicId: { type: String },
          isPrimary: { type: Boolean, default: false },
        },
      ],
      default: [],
    },
    amenities: { type: [String], default: [] },
    services: { type: [String], default: [] },
    checkInTime: { type: String, default: "14:00", trim: true },
    checkOutTime: { type: String, default: "12:00", trim: true },
    graceMinutes: { type: Number, default: 30, min: 0 },
    customFields: {
      type: [{ label: String, value: String }],
      default: [],
    },
    rules: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: ["available", "maintenance", "hidden"],
      default: "available",
      index: true,
    },
  },
  { timestamps: true }
);

export const StayUnit =
  models.StayUnit || model<IStayUnit>("StayUnit", StayUnitSchema);

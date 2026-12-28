import mongoose, { Schema, models, model } from "mongoose";
import type { StayFeeMode, StayKind } from "@/models/StayProperty";

export type StayBookingStatus =
  | "pending_payment"
  | "confirmed"
  | "checked_in"
  | "checked_out"
  | "cancelled";

export type StayBookingChannel =
  | "hih"
  | "airbnb"
  | "booking.com"
  | "expedia"
  | "google"
  | "walk_in"
  | "other";

export interface IStayBooking {
  _id: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  unitId?: mongoose.Types.ObjectId;
  guestUserId?: mongoose.Types.ObjectId;
  channel: StayBookingChannel;
  channelReservationId?: string;
  guestProfileId?: mongoose.Types.ObjectId;
  kind: StayKind;
  propertyName: string;
  unitName: string;
  checkIn: Date;
  checkOut: Date;
  nights: number;
  nightlyAmount: number;
  cautionFee: number;
  stayTotal: number;
  vatAmount: number;
  vatRate: number;
  cautionHeld: boolean;
  cautionHeldAmount: number;
  grossAmount: number;
  feeMode: StayFeeMode;
  feePercent: number;
  feeCap: number;
  platformFeeAmount: number;
  netAmount: number;
  currency: string;
  status: StayBookingStatus;
  paymentId?: mongoose.Types.ObjectId;
  receiptNumber?: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const StayBookingSchema = new Schema<IStayBooking>(
  {
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: "StayProperty",
      required: true,
      index: true,
    },
    unitId: { type: Schema.Types.ObjectId, ref: "StayUnit", index: true },
    guestUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },
    channel: {
      type: String,
      enum: ["hih", "airbnb", "booking.com", "expedia", "google", "walk_in", "other"],
      default: "hih",
      index: true,
    },
    channelReservationId: { type: String, trim: true },
    guestProfileId: { type: Schema.Types.ObjectId, ref: "Profile" },
    kind: { type: String, enum: ["hotel", "shortlet"], required: true },
    propertyName: { type: String, required: true, trim: true },
    unitName: { type: String, default: "", trim: true },
    checkIn: { type: Date, required: true, index: true },
    checkOut: { type: Date, required: true, index: true },
    nights: { type: Number, required: true, min: 1 },
    nightlyAmount: { type: Number, required: true, min: 0 },
    cautionFee: { type: Number, default: 0, min: 0 },
    stayTotal: { type: Number, default: 0, min: 0 },
    vatAmount: { type: Number, default: 0, min: 0 },
    vatRate: { type: Number, default: 7.5, min: 0 },
    cautionHeld: { type: Boolean, default: false },
    cautionHeldAmount: { type: Number, default: 0, min: 0 },
    grossAmount: { type: Number, required: true, min: 0 },
    feeMode: { type: String, enum: ["percent", "capped"], required: true },
    feePercent: { type: Number, default: 0 },
    feeCap: { type: Number, default: 0 },
    platformFeeAmount: { type: Number, default: 0, min: 0 },
    netAmount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "NGN" },
    status: {
      type: String,
      enum: [
        "pending_payment",
        "confirmed",
        "checked_in",
        "checked_out",
        "cancelled",
      ],
      default: "pending_payment",
      index: true,
    },
    paymentId: { type: Schema.Types.ObjectId, ref: "Payment", index: true },
    receiptNumber: { type: String, trim: true },
    guestName: { type: String, default: "", trim: true },
    guestEmail: { type: String, default: "", trim: true },
    guestPhone: { type: String, default: "", trim: true },
    notes: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

StayBookingSchema.index({ propertyId: 1, unitId: 1, checkIn: 1, checkOut: 1 });

export const StayBooking =
  models.StayBooking || model<IStayBooking>("StayBooking", StayBookingSchema);

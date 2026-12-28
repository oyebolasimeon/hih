import mongoose, { Schema, models, model } from "mongoose";

export type StayInventoryPhase = "check_in" | "check_out";
export type StayInventoryCondition = "good" | "fair" | "damaged" | "missing";

export interface IStayInventoryItem {
  name: string;
  quantity: number;
  condition: StayInventoryCondition;
  notes: string;
}

export interface IStayInventorySignature {
  signedByUserId: mongoose.Types.ObjectId;
  signedName: string;
  signedAt: Date;
}

export interface IStayInventoryCheck {
  _id: mongoose.Types.ObjectId;
  bookingId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  phase: StayInventoryPhase;
  items: IStayInventoryItem[];
  hostSignature?: IStayInventorySignature;
  guestSignature?: IStayInventorySignature;
  guestConfirmedMatch: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ItemSchema = new Schema<IStayInventoryItem>(
  {
    name: { type: String, required: true, trim: true },
    quantity: { type: Number, default: 1, min: 0 },
    condition: {
      type: String,
      enum: ["good", "fair", "damaged", "missing"],
      default: "good",
    },
    notes: { type: String, default: "", trim: true },
  },
  { _id: false }
);

const SignatureSchema = new Schema<IStayInventorySignature>(
  {
    signedByUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    signedName: { type: String, required: true, trim: true },
    signedAt: { type: Date, required: true },
  },
  { _id: false }
);

const StayInventoryCheckSchema = new Schema<IStayInventoryCheck>(
  {
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: "StayBooking",
      required: true,
      index: true,
    },
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: "StayProperty",
      required: true,
      index: true,
    },
    phase: { type: String, enum: ["check_in", "check_out"], required: true },
    items: { type: [ItemSchema], default: [] },
    hostSignature: { type: SignatureSchema },
    guestSignature: { type: SignatureSchema },
    guestConfirmedMatch: { type: Boolean, default: false },
  },
  { timestamps: true }
);

StayInventoryCheckSchema.index({ bookingId: 1, phase: 1 }, { unique: true });

export const StayInventoryCheck =
  models.StayInventoryCheck ||
  model<IStayInventoryCheck>("StayInventoryCheck", StayInventoryCheckSchema);

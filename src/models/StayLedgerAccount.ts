import mongoose, { Schema, models, model } from "mongoose";

export type StayAccountType =
  | "asset"
  | "liability"
  | "equity"
  | "income"
  | "expense";

export interface IStayLedgerAccount {
  _id: mongoose.Types.ObjectId;
  ownerProfileId: mongoose.Types.ObjectId;
  code: string;
  name: string;
  type: StayAccountType;
  system: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const StayLedgerAccountSchema = new Schema<IStayLedgerAccount>(
  {
    ownerProfileId: {
      type: Schema.Types.ObjectId,
      ref: "Profile",
      required: true,
      index: true,
    },
    code: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ["asset", "liability", "equity", "income", "expense"],
      required: true,
    },
    system: { type: Boolean, default: true },
  },
  { timestamps: true }
);

StayLedgerAccountSchema.index({ ownerProfileId: 1, code: 1 }, { unique: true });

export const StayLedgerAccount =
  models.StayLedgerAccount ||
  model<IStayLedgerAccount>("StayLedgerAccount", StayLedgerAccountSchema);

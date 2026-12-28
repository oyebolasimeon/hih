import mongoose, { Schema, models, model } from "mongoose";

export type StayVatReturnStatus = "draft" | "filed";

export interface IStayVatReturn {
  _id: mongoose.Types.ObjectId;
  ownerProfileId: mongoose.Types.ObjectId;
  propertyId?: mongoose.Types.ObjectId;
  periodStart: Date;
  periodEnd: Date;
  vatRate: number;
  taxableSales: number;
  outputVat: number;
  inputVat: number;
  netVatPayable: number;
  status: StayVatReturnStatus;
  filedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const StayVatReturnSchema = new Schema<IStayVatReturn>(
  {
    ownerProfileId: {
      type: Schema.Types.ObjectId,
      ref: "Profile",
      required: true,
      index: true,
    },
    propertyId: { type: Schema.Types.ObjectId, ref: "StayProperty" },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    vatRate: { type: Number, required: true },
    taxableSales: { type: Number, default: 0 },
    outputVat: { type: Number, default: 0 },
    inputVat: { type: Number, default: 0 },
    netVatPayable: { type: Number, default: 0 },
    status: { type: String, enum: ["draft", "filed"], default: "draft" },
    filedAt: { type: Date },
  },
  { timestamps: true }
);

StayVatReturnSchema.index(
  { ownerProfileId: 1, periodStart: 1, periodEnd: 1 },
  { unique: true }
);

export const StayVatReturn =
  models.StayVatReturn ||
  model<IStayVatReturn>("StayVatReturn", StayVatReturnSchema);

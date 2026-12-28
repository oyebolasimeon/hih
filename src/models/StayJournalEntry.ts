import mongoose, { Schema, models, model } from "mongoose";

export interface IStayJournalLine {
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
  memo: string;
}

export interface IStayJournalEntry {
  _id: mongoose.Types.ObjectId;
  ownerProfileId: mongoose.Types.ObjectId;
  propertyId?: mongoose.Types.ObjectId;
  bookingId?: mongoose.Types.ObjectId;
  paymentId?: mongoose.Types.ObjectId;
  entryDate: Date;
  reference: string;
  description: string;
  lines: IStayJournalLine[];
  source: string;
  createdAt: Date;
  updatedAt: Date;
}

const LineSchema = new Schema<IStayJournalLine>(
  {
    accountCode: { type: String, required: true, trim: true },
    accountName: { type: String, required: true, trim: true },
    debit: { type: Number, default: 0, min: 0 },
    credit: { type: Number, default: 0, min: 0 },
    memo: { type: String, default: "", trim: true },
  },
  { _id: false }
);

const StayJournalEntrySchema = new Schema<IStayJournalEntry>(
  {
    ownerProfileId: {
      type: Schema.Types.ObjectId,
      ref: "Profile",
      required: true,
      index: true,
    },
    propertyId: { type: Schema.Types.ObjectId, ref: "StayProperty", index: true },
    bookingId: { type: Schema.Types.ObjectId, ref: "StayBooking", index: true },
    paymentId: { type: Schema.Types.ObjectId, ref: "Payment", index: true },
    entryDate: { type: Date, required: true, index: true },
    reference: { type: String, required: true, unique: true, trim: true },
    description: { type: String, required: true, trim: true },
    lines: { type: [LineSchema], required: true },
    source: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

export const StayJournalEntry =
  models.StayJournalEntry ||
  model<IStayJournalEntry>("StayJournalEntry", StayJournalEntrySchema);

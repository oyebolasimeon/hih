import mongoose, { Schema, models, model } from "mongoose";

export interface IStayReview {
  _id: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  bookingId: mongoose.Types.ObjectId;
  guestUserId: mongoose.Types.ObjectId;
  guestName: string;
  rating: number;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
}

const StayReviewSchema = new Schema<IStayReview>(
  {
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: "StayProperty",
      required: true,
      index: true,
    },
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: "StayBooking",
      required: true,
      unique: true,
    },
    guestUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    guestName: { type: String, default: "Guest", trim: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: "", trim: true, maxlength: 2000 },
  },
  { timestamps: true }
);

export const StayReview =
  models.StayReview || model<IStayReview>("StayReview", StayReviewSchema);

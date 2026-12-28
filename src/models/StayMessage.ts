import mongoose, { Schema, models, model } from "mongoose";

export type StayMessageAuthor = "guest" | "host" | "ai";

export interface IStayMessage {
  _id: mongoose.Types.ObjectId;
  threadId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  authorUserId?: mongoose.Types.ObjectId;
  authorKind: StayMessageAuthor;
  body: string;
  createdAt: Date;
  updatedAt: Date;
}

const StayMessageSchema = new Schema<IStayMessage>(
  {
    threadId: {
      type: Schema.Types.ObjectId,
      ref: "StayThread",
      required: true,
      index: true,
    },
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: "StayProperty",
      required: true,
      index: true,
    },
    authorUserId: { type: Schema.Types.ObjectId, ref: "User" },
    authorKind: {
      type: String,
      enum: ["guest", "host", "ai"],
      required: true,
    },
    body: { type: String, required: true, trim: true, maxlength: 4000 },
  },
  { timestamps: true }
);

export const StayMessage =
  models.StayMessage || model<IStayMessage>("StayMessage", StayMessageSchema);

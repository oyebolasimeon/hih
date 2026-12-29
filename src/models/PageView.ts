import mongoose, { Schema, models, model } from "mongoose";

export type PageViewChannel =
  | "marketing"
  | "infotainment"
  | "marketplace"
  | "stays"
  | "portal"
  | "admin"
  | "auth";

export interface IPageView {
  _id: mongoose.Types.ObjectId;
  sessionKey: string;
  userId?: mongoose.Types.ObjectId | null;
  path: string;
  title: string;
  referrer: string;
  channel: PageViewChannel;
  kind: string;
  slug: string;
  createdAt: Date;
  updatedAt: Date;
}

const PageViewSchema = new Schema<IPageView>(
  {
    sessionKey: { type: String, required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
    path: { type: String, required: true, trim: true, index: true },
    title: { type: String, default: "", trim: true },
    referrer: { type: String, default: "", trim: true },
    channel: {
      type: String,
      enum: [
        "marketing",
        "infotainment",
        "marketplace",
        "stays",
        "portal",
        "admin",
        "auth",
      ],
      default: "marketing",
      index: true,
    },
    kind: { type: String, default: "page", trim: true, index: true },
    slug: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

PageViewSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 180 });
PageViewSchema.index({ channel: 1, createdAt: -1 });

export const PageView =
  models.PageView || model<IPageView>("PageView", PageViewSchema);

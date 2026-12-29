import mongoose, { Schema, models, model } from "mongoose";

export interface IVisitSession {
  _id: mongoose.Types.ObjectId;
  sessionKey: string;
  userId?: mongoose.Types.ObjectId | null;
  userEmail: string;
  userName: string;
  authenticated: boolean;
  startedAt: Date;
  lastSeenAt: Date;
  ip: string;
  userAgent: string;
  device: string;
  browser: string;
  os: string;
  country: string;
  region: string;
  city: string;
  language: string;
  screen: string;
  landingPath: string;
  currentPath: string;
  referrer: string;
  pageViews: number;
  createdAt: Date;
  updatedAt: Date;
}

const VisitSessionSchema = new Schema<IVisitSession>(
  {
    sessionKey: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
    userEmail: { type: String, default: "", trim: true },
    userName: { type: String, default: "", trim: true },
    authenticated: { type: Boolean, default: false, index: true },
    startedAt: { type: Date, required: true, index: true },
    lastSeenAt: { type: Date, required: true, index: true },
    ip: { type: String, default: "", trim: true },
    userAgent: { type: String, default: "", trim: true },
    device: { type: String, default: "desktop", trim: true, index: true },
    browser: { type: String, default: "Other", trim: true },
    os: { type: String, default: "Other", trim: true },
    country: { type: String, default: "", trim: true, index: true },
    region: { type: String, default: "", trim: true },
    city: { type: String, default: "", trim: true },
    language: { type: String, default: "", trim: true },
    screen: { type: String, default: "", trim: true },
    landingPath: { type: String, default: "/", trim: true },
    currentPath: { type: String, default: "/", trim: true },
    referrer: { type: String, default: "", trim: true },
    pageViews: { type: Number, default: 0 },
  },
  { timestamps: true }
);

VisitSessionSchema.index({ lastSeenAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 180 });

export const VisitSession =
  models.VisitSession || model<IVisitSession>("VisitSession", VisitSessionSchema);

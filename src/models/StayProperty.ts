import mongoose, { Schema, models, model } from "mongoose";

export type StayKind = "hotel" | "shortlet";
export type StayStatus = "draft" | "published" | "suspended";
export type StayFeeMode = "percent" | "capped";

export interface IStayImage {
  url: string;
  publicId?: string;
  isPrimary?: boolean;
}

export interface IStayCustomField {
  label: string;
  value: string;
}

export interface IStayLocation {
  address: string;
  location: string;
  landmark: string;
  country: string;
  state: string;
  lga: string;
  lat?: number;
  lng?: number;
  locationUpdatedAt?: Date;
}

export interface IStayBusinessInfo {
  legalName?: string;
  cacNumber?: string;
  businessAddress?: string;
  authorizedRepName?: string;
  phone?: string;
}

export type StayChannelKey =
  | "hih"
  | "airbnb"
  | "booking.com"
  | "expedia"
  | "google"
  | "walk_in"
  | "other";

export interface IStayChannel {
  key: StayChannelKey;
  name: string;
  enabled: boolean;
  listingUrl?: string;
  icalImportUrl?: string;
  lastSyncedAt?: Date;
}

export interface IStayProperty {
  _id: mongoose.Types.ObjectId;
  kind: StayKind;
  name: string;
  description: string;
  ownerUserId: mongoose.Types.ObjectId;
  ownerProfileId: mongoose.Types.ObjectId;
  parentId?: mongoose.Types.ObjectId;
  status: StayStatus;
  unavailable: boolean;
  unavailableReason: string;
  statusReason: string;
  location: IStayLocation;
  images: IStayImage[];
  logoUrl?: string;
  icalExportToken?: string;
  channels: IStayChannel[];
  amenities: string[];
  rules: string;
  customFields: IStayCustomField[];
  checkInTime: string;
  checkOutTime: string;
  graceMinutes: number;
  totalRooms?: number;
  nightlyAmount?: number;
  cautionFee?: number;
  roomsCount?: number;
  beds?: number;
  tvs?: number;
  bathrooms?: number;
  lightAvailability?: string;
  security?: string;
  parking?: string;
  feeMode: StayFeeMode;
  feePercent: number;
  feeCap: number;
  businessInfo?: IStayBusinessInfo;
  aiSupportActive: boolean;
  aiSupportUntil?: Date;
  ratingAverage: number;
  ratingCount: number;
  publishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const StayImageSchema = new Schema<IStayImage>(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, trim: true },
    isPrimary: { type: Boolean, default: false },
  },
  { _id: false }
);

const StayCustomFieldSchema = new Schema<IStayCustomField>(
  {
    label: { type: String, required: true, trim: true },
    value: { type: String, default: "", trim: true },
  },
  { _id: false }
);

const StayLocationSchema = new Schema<IStayLocation>(
  {
    address: { type: String, default: "", trim: true },
    location: { type: String, default: "", trim: true },
    landmark: { type: String, default: "", trim: true },
    country: { type: String, default: "Nigeria", trim: true },
    state: { type: String, default: "", trim: true },
    lga: { type: String, default: "", trim: true },
    lat: { type: Number },
    lng: { type: Number },
    locationUpdatedAt: { type: Date },
  },
  { _id: false }
);

const StayBusinessInfoSchema = new Schema<IStayBusinessInfo>(
  {
    legalName: { type: String, trim: true },
    cacNumber: { type: String, trim: true },
    businessAddress: { type: String, trim: true },
    authorizedRepName: { type: String, trim: true },
    phone: { type: String, trim: true },
  },
  { _id: false }
);

const StayPropertySchema = new Schema<IStayProperty>(
  {
    kind: { type: String, enum: ["hotel", "shortlet"], required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "", trim: true },
    ownerUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    ownerProfileId: {
      type: Schema.Types.ObjectId,
      ref: "Profile",
      required: true,
      index: true,
    },
    parentId: { type: Schema.Types.ObjectId, ref: "StayProperty", index: true },
    status: {
      type: String,
      enum: ["draft", "published", "suspended"],
      default: "draft",
      index: true,
    },
    unavailable: { type: Boolean, default: false, index: true },
    unavailableReason: { type: String, default: "", trim: true },
    statusReason: { type: String, default: "", trim: true },
    location: { type: StayLocationSchema, default: () => ({}) },
    images: { type: [StayImageSchema], default: [] },
    logoUrl: { type: String, trim: true },
    icalExportToken: { type: String, trim: true, index: true },
    channels: {
      type: [
        {
          key: {
            type: String,
            enum: ["hih", "airbnb", "booking.com", "expedia", "google", "walk_in", "other"],
            required: true,
          },
          name: { type: String, required: true, trim: true },
          enabled: { type: Boolean, default: true },
          listingUrl: { type: String, trim: true },
          icalImportUrl: { type: String, trim: true },
          lastSyncedAt: { type: Date },
        },
      ],
      default: [],
    },
    amenities: { type: [String], default: [] },
    rules: { type: String, default: "", trim: true },
    customFields: { type: [StayCustomFieldSchema], default: [] },
    checkInTime: { type: String, default: "14:00", trim: true },
    checkOutTime: { type: String, default: "12:00", trim: true },
    graceMinutes: { type: Number, default: 30, min: 0 },
    totalRooms: { type: Number, min: 0 },
    nightlyAmount: { type: Number, min: 0 },
    cautionFee: { type: Number, min: 0, default: 0 },
    roomsCount: { type: Number, min: 0 },
    beds: { type: Number, min: 0 },
    tvs: { type: Number, min: 0 },
    bathrooms: { type: Number, min: 0 },
    lightAvailability: { type: String, default: "", trim: true },
    security: { type: String, default: "", trim: true },
    parking: { type: String, default: "", trim: true },
    feeMode: { type: String, enum: ["percent", "capped"], default: "percent" },
    feePercent: { type: Number, default: 10, min: 0, max: 100 },
    feeCap: { type: Number, default: 0, min: 0 },
    businessInfo: { type: StayBusinessInfoSchema },
    aiSupportActive: { type: Boolean, default: false },
    aiSupportUntil: { type: Date },
    ratingAverage: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
    publishedAt: { type: Date },
  },
  { timestamps: true }
);

StayPropertySchema.index({ status: 1, kind: 1, "location.state": 1 });

export const StayProperty =
  models.StayProperty || model<IStayProperty>("StayProperty", StayPropertySchema);

import { z } from "zod";

export const stayLocationSchema = z.object({
  address: z.string().trim().max(240).optional(),
  location: z.string().trim().max(160).optional(),
  landmark: z.string().trim().max(160).optional(),
  country: z.string().trim().max(80).optional(),
  state: z.string().trim().max(80).optional(),
  lga: z.string().trim().max(80).optional(),
  lat: z.number().min(-90).max(90).optional().nullable(),
  lng: z.number().min(-180).max(180).optional().nullable(),
});

export const stayCustomFieldSchema = z.object({
  label: z.string().trim().min(1).max(80),
  value: z.string().trim().max(400),
});

export const stayImageSchema = z.object({
  url: z.string().trim().url(),
  publicId: z.string().trim().optional(),
  isPrimary: z.boolean().optional(),
});

export const stayPropertyPatchSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(8000).optional(),
  location: stayLocationSchema.optional(),
  images: z.array(stayImageSchema).max(24).optional(),
  amenities: z.array(z.string().trim().min(1).max(80)).max(40).optional(),
  rules: z.string().trim().max(8000).optional(),
  customFields: z.array(stayCustomFieldSchema).max(30).optional(),
  checkInTime: z.string().trim().max(8).optional(),
  checkOutTime: z.string().trim().max(8).optional(),
  graceMinutes: z.number().min(0).max(720).optional(),
  totalRooms: z.number().min(0).max(5000).optional(),
  nightlyAmount: z.number().min(0).optional(),
  cautionFee: z.number().min(0).optional(),
  roomsCount: z.number().min(0).max(50).optional(),
  beds: z.number().min(0).max(50).optional(),
  tvs: z.number().min(0).max(50).optional(),
  bathrooms: z.number().min(0).max(50).optional(),
  lightAvailability: z.string().trim().max(80).optional(),
  security: z.string().trim().max(160).optional(),
  parking: z.string().trim().max(160).optional(),
  logoUrl: z.string().trim().url().optional().or(z.literal("")),
});

export function applyLocationPatch(
  current: Record<string, unknown> | undefined,
  patch: z.infer<typeof stayLocationSchema>
) {
  const next = { ...(current || {}) };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    next[key] = value === null ? undefined : value;
  }
  if (patch.lat != null || patch.lng != null) {
    next.locationUpdatedAt = new Date();
  }
  return next;
}

export function splitList(value: string) {
  return value
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

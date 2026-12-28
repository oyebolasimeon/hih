import { directionsUrl, stayAiIsActive } from "@/lib/stay-fees";
import { DEFAULT_STAY_COUNTRY } from "@/lib/geo";
import type { IStayProperty } from "@/models/StayProperty";
import type { IStayUnit } from "@/models/StayUnit";
import type { IStayBooking } from "@/models/StayBooking";

export function serializeStayProperty(
  property: IStayProperty,
  extra?: Record<string, unknown>
) {
  const address = [
    property.location?.address,
    property.location?.location,
    property.location?.lga,
    property.location?.state,
    property.location?.country || DEFAULT_STAY_COUNTRY,
  ]
    .filter(Boolean)
    .join(", ");

  return {
    id: String(property._id),
    kind: property.kind,
    name: property.name,
    description: property.description,
    status: property.status,
    unavailable: Boolean(property.unavailable),
    unavailableReason: property.unavailableReason || "",
    statusReason: property.statusReason || "",
    parentId: property.parentId ? String(property.parentId) : null,
    ownerUserId: String(property.ownerUserId),
    ownerProfileId: String(property.ownerProfileId),
    location: {
      address: property.location?.address || "",
      location: property.location?.location || "",
      landmark: property.location?.landmark || "",
      country: property.location?.country || DEFAULT_STAY_COUNTRY,
      state: property.location?.state || "",
      lga: property.location?.lga || "",
      lat: property.location?.lat ?? null,
      lng: property.location?.lng ?? null,
    },
    images: property.images || [],
    logoUrl: property.logoUrl || property.images?.[0]?.url || "",
    amenities: property.amenities || [],
    rules: property.rules || "",
    customFields: property.customFields || [],
    checkInTime: property.checkInTime,
    checkOutTime: property.checkOutTime,
    graceMinutes: property.graceMinutes,
    totalRooms: property.totalRooms ?? null,
    nightlyAmount: property.nightlyAmount ?? null,
    cautionFee: property.cautionFee ?? 0,
    roomsCount: property.roomsCount ?? null,
    beds: property.beds ?? null,
    tvs: property.tvs ?? null,
    bathrooms: property.bathrooms ?? null,
    lightAvailability: property.lightAvailability || "",
    security: property.security || "",
    parking: property.parking || "",
    feeMode: property.feeMode,
    feePercent: property.feePercent,
    feeCap: property.feeCap,
    businessInfo: property.businessInfo || {},
    aiSupportActive: stayAiIsActive(property),
    aiSupportUntil: property.aiSupportUntil || null,
    ratingAverage: property.ratingAverage || 0,
    ratingCount: property.ratingCount || 0,
    directionsUrl: directionsUrl(
      property.location?.lat,
      property.location?.lng,
      address
    ),
    publishedAt: property.publishedAt || null,
    createdAt: property.createdAt,
    updatedAt: property.updatedAt,
    ...extra,
  };
}

export function serializeStayUnit(unit: IStayUnit) {
  return {
    id: String(unit._id),
    propertyId: String(unit.propertyId),
    roomType: unit.roomType,
    name: unit.name,
    description: unit.description,
    nightlyAmount: unit.nightlyAmount,
    images: unit.images || [],
    amenities: unit.amenities || [],
    services: unit.services || [],
    checkInTime: unit.checkInTime,
    checkOutTime: unit.checkOutTime,
    graceMinutes: unit.graceMinutes,
    customFields: unit.customFields || [],
    rules: unit.rules || "",
    status: unit.status,
  };
}

export function serializeStayBooking(booking: IStayBooking) {
  return {
    id: String(booking._id),
    propertyId: String(booking.propertyId),
    unitId: booking.unitId ? String(booking.unitId) : null,
    guestUserId: booking.guestUserId ? String(booking.guestUserId) : null,
    channel: booking.channel || "hih",
    channelReservationId: booking.channelReservationId || "",
    kind: booking.kind,
    propertyName: booking.propertyName,
    unitName: booking.unitName,
    checkIn: booking.checkIn,
    checkOut: booking.checkOut,
    nights: booking.nights,
    nightlyAmount: booking.nightlyAmount,
    cautionFee: booking.cautionFee,
    stayTotal: booking.stayTotal || 0,
    vatAmount: booking.vatAmount || 0,
    vatRate: booking.vatRate || 0,
    cautionHeld: Boolean(booking.cautionHeld),
    cautionHeldAmount: booking.cautionHeldAmount || 0,
    grossAmount: booking.grossAmount,
    feeMode: booking.feeMode,
    platformFeeAmount: booking.platformFeeAmount,
    netAmount: booking.netAmount,
    currency: booking.currency,
    status: booking.status,
    paymentId: booking.paymentId ? String(booking.paymentId) : null,
    receiptNumber: booking.receiptNumber || null,
    guestName: booking.guestName,
    guestEmail: booking.guestEmail,
    guestPhone: booking.guestPhone,
    notes: booking.notes,
    createdAt: booking.createdAt,
  };
}

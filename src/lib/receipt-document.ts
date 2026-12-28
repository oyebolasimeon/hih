import mongoose from "mongoose";
import { formatRentPeriodLabel } from "@/lib/rent-period";
import {
  buildAgreementFeeBreakdown,
  buildRentFeeBreakdown,
  type LegalProvider,
} from "@/lib/platform-fees";
import { getAppBaseUrl } from "@/lib/app-url";
import { getStayAccess, hasStayPermission } from "@/lib/stay-access";
import { stayChannelLabel } from "@/lib/stay-channels";
import { Payment } from "@/models/Payment";
import { Profile } from "@/models/Profile";
import { User } from "@/models/User";
import { Lease } from "@/models/Lease";
import { Listing } from "@/models/Listing";
import { StayBooking } from "@/models/StayBooking";
import { StayProperty } from "@/models/StayProperty";
import type { ReceiptDocumentInput } from "@/lib/receipt-pdf";

export type ReceiptPurpose =
  | "rent"
  | "wallet_deposit"
  | "agreement_fee"
  | "service_due"
  | "stay_booking"
  | "stay_ai";

export type FullReceipt = {
  receiptNumber: string | null;
  paymentId: string;
  purpose: string;
  purposeLabel: string;
  amount: number;
  currency: string;
  grossAmount: number;
  platformFeeAmount: number;
  agreementFeeAmount: number;
  netPayeeAmount: number;
  paidAt: string | null;
  providerRef: string | null;
  receiptPdfUrl: string | null;
  rentPeriodLabel: string | null;
  legalProvider: LegalProvider | null;
  legalCompanyName: string | null;
  breakdown: Array<{ label: string; amount: number; kind: string }>;
  payer: { name: string; email?: string | null } | null;
  payee: { name: string; type: string } | null;
  listing: {
    title: string;
    address?: string;
    listingType?: string;
    bedrooms?: number;
    bathrooms?: number;
    sizeSqm?: number;
    amenities: string[];
    rentAmount?: number;
    rentPeriod?: string;
  } | null;
  business: {
    name: string;
    legalName?: string;
    cacNumber?: string;
    businessAddress?: string;
    authorizedRepName?: string;
    phone?: string;
    logoUrl?: string;
  } | null;
  stay: {
    propertyName: string;
    unitName: string;
    kind: string;
    checkIn: string;
    checkOut: string;
    nights: number;
    guestName: string;
    guestEmail: string;
    guestPhone: string;
    channel: string;
    channelLabel: string;
    channelReservationId: string;
    vatAmount: number;
    vatRate: number;
    stayTotal: number;
    cautionFee: number;
    checkInTime: string;
    checkOutTime: string;
    address: string;
  } | null;
  hihLogoUrl: string;
  lease: {
    id: string;
    rentAmount: number;
    currency: string;
    paymentPeriod: string;
    tenantSignatureName?: string;
    landlordSignatureName?: string;
    tenantSignedAt?: string | null;
    landlordSignedAt?: string | null;
  } | null;
  signatures: Array<{ role: string; name: string; signedAt?: string | null }>;
};

function purposeLabel(purpose?: string | null) {
  if (!purpose) return "Payment";
  if (purpose === "agreement_fee") return "Agreement & legal fee";
  if (purpose === "wallet_deposit") return "Wallet deposit";
  if (purpose === "rent") return "Rent payment";
  if (purpose === "service_due") return "Service due";
  if (purpose === "stay_booking") return "Hotel / shortlet booking";
  if (purpose === "stay_ai") return "Stay AI support subscription";
  return purpose.replace(/_/g, " ");
}

function formatLegalHandler(
  legalProvider: LegalProvider,
  companyName?: string | null
) {
  if (legalProvider === "hih") {
    return "House In Hand (HIH Legal Team)";
  }
  return companyName?.trim() || "Landlord-appointed legal firm";
}

function resolvePaymentPurpose(payment: {
  purpose?: string | null;
  leaseId?: unknown;
  stayBookingId?: unknown;
  stayPropertyId?: unknown;
  agreementFeeAmount?: number | null;
}): ReceiptPurpose {
  if (
    payment.purpose === "rent" ||
    payment.purpose === "wallet_deposit" ||
    payment.purpose === "agreement_fee" ||
    payment.purpose === "service_due" ||
    payment.purpose === "stay_booking" ||
    payment.purpose === "stay_ai"
  ) {
    return payment.purpose;
  }
  if (payment.stayBookingId) return "stay_booking";
  if (payment.stayPropertyId) return "stay_ai";
  if (payment.agreementFeeAmount && payment.agreementFeeAmount > 0) {
    return "agreement_fee";
  }
  if (payment.leaseId) return "rent";
  return "rent";
}

function stayAddress(property: {
  location?: {
    address?: string;
    location?: string;
    lga?: string;
    state?: string;
  };
  businessInfo?: { businessAddress?: string };
}) {
  return (
    [
      property.location?.address,
      property.location?.location,
      property.location?.lga,
      property.location?.state,
    ]
      .filter(Boolean)
      .join(", ") ||
    property.businessInfo?.businessAddress ||
    ""
  );
}

function buildStayBreakdown(input: {
  stayTotal: number;
  cautionFee: number;
  vatAmount: number;
  vatRate: number;
  nights: number;
  nightlyAmount: number;
  grossAmount: number;
}) {
  const lines: Array<{ label: string; amount: number; kind: string }> = [
    {
      label: `Stay · ${input.nights} night(s) × ${input.nightlyAmount.toLocaleString()}`,
      amount: input.stayTotal,
      kind: "charge",
    },
  ];
  if (input.vatAmount > 0) {
    lines.push({
      label: `VAT ${input.vatRate}% included in stay charges`,
      amount: input.vatAmount,
      kind: "subtotal",
    });
  }
  if (input.cautionFee > 0) {
    lines.push({
      label: "Caution fee (held, refundable after checkout)",
      amount: input.cautionFee,
      kind: "charge",
    });
  }
  lines.push({
    label: "Total paid",
    amount: input.grossAmount,
    kind: "total",
  });
  return lines;
}

export async function buildFullPaymentReceipt(
  paymentId: string,
  userId: string
): Promise<FullReceipt | null> {
  const payment = await Payment.findById(paymentId).lean();
  if (!payment || payment.status !== "successful") return null;

  const profiles = await Profile.find({ userId }).select("_id").lean();
  const profileIds = new Set(profiles.map((p) => String(p._id)));
  const isPayer = String(payment.payerUserId) === userId;
  const isPayee =
    payment.payeeProfileId && profileIds.has(String(payment.payeeProfileId));
  const isPlatformPayee =
    payment.platformProfileId && profileIds.has(String(payment.platformProfileId));
  let allowed = Boolean(isPayer || isPayee || isPlatformPayee);
  if (!allowed && payment.stayPropertyId) {
    const access = await getStayAccess(userId, String(payment.stayPropertyId));
    allowed =
      hasStayPermission(access, "manage_accounting") ||
      hasStayPermission(access, "manage_bookings");
  }
  if (!allowed) return null;

  const purpose = resolvePaymentPurpose(payment);
  const [payerUser, payeeProfile, lease, listing, stayBooking, stayProperty] =
    await Promise.all([
      User.findById(payment.payerUserId).select("name email").lean(),
      payment.payeeProfileId
        ? Profile.findById(payment.payeeProfileId).select("displayName type").lean()
        : null,
      payment.leaseId ? Lease.findById(payment.leaseId).lean() : null,
      payment.listingId
        ? Listing.findById(payment.listingId)
            .select(
              "title address listingType bedrooms bathrooms sizeSqm amenities price"
            )
            .lean()
        : null,
      payment.stayBookingId
        ? StayBooking.findById(payment.stayBookingId).lean()
        : purpose === "stay_booking"
          ? StayBooking.findOne({ paymentId: payment._id }).lean()
          : null,
      payment.stayPropertyId
        ? StayProperty.findById(payment.stayPropertyId).lean()
        : null,
    ]);

  const property =
    stayProperty ||
    (stayBooking?.propertyId
      ? await StayProperty.findById(stayBooking.propertyId).lean()
      : null);

  const legalProvider = (lease?.legalProvider ||
    payment.legalProvider ||
    "hih") as LegalProvider;
  const grossAmount = payment.grossAmount ?? payment.amount;
  const platformFeeAmount = payment.platformFeeAmount ?? 0;
  const agreementFeeAmount = payment.agreementFeeAmount ?? 0;
  const netPayeeAmount = payment.netPayeeAmount ?? payment.amount;

  const stayTotal =
    stayBooking?.stayTotal ||
    Math.max(0, (stayBooking?.grossAmount || grossAmount) - (stayBooking?.cautionFee || 0));

  const breakdown =
    purpose === "stay_booking"
      ? buildStayBreakdown({
          stayTotal,
          cautionFee: stayBooking?.cautionFee || 0,
          vatAmount: stayBooking?.vatAmount || 0,
          vatRate: stayBooking?.vatRate || 0,
          nights: stayBooking?.nights || 1,
          nightlyAmount: stayBooking?.nightlyAmount || stayTotal,
          grossAmount,
        })
      : purpose === "stay_ai"
        ? [
            {
              label: "Stay AI support subscription",
              amount: grossAmount,
              kind: "charge",
            },
            { label: "Total paid", amount: grossAmount, kind: "total" },
          ]
        : purpose === "agreement_fee"
          ? buildAgreementFeeBreakdown({
              rentAmount: lease?.rentAmount || grossAmount,
              agreementFee: agreementFeeAmount || payment.amount,
              platformFee: platformFeeAmount,
              currency: payment.currency,
              legalProvider,
              legalCompanyName: lease?.legalCompanyName || payment.legalCompanyName,
            })
          : buildRentFeeBreakdown({
              grossAmount,
              currency: payment.currency,
              platformFee: platformFeeAmount,
              legalProvider,
            });

  const rentPeriodLabel =
    payment.rentPeriodStart && payment.rentPeriodEnd
      ? formatRentPeriodLabel(
          new Date(payment.rentPeriodStart),
          new Date(payment.rentPeriodEnd)
        )
      : null;

  const appUrl = getAppBaseUrl();

  const signatures: FullReceipt["signatures"] = [];
  if (lease?.tenantSignatureName) {
    signatures.push({
      role: "Tenant",
      name: lease.tenantSignatureName,
      signedAt: lease.tenantSignedAt
        ? new Date(lease.tenantSignedAt).toISOString()
        : null,
    });
  }
  if (lease?.landlordSignatureName) {
    signatures.push({
      role: "Landlord",
      name: lease.landlordSignatureName,
      signedAt: lease.landlordSignedAt
        ? new Date(lease.landlordSignedAt).toISOString()
        : null,
    });
  }

  const businessName =
    property?.businessInfo?.legalName ||
    property?.name ||
    payeeProfile?.displayName ||
    "";
  const address = property ? stayAddress(property) : "";

  return {
    receiptNumber: payment.receiptNumber || null,
    paymentId: String(payment._id),
    purpose,
    purposeLabel: purposeLabel(purpose),
    amount: payment.amount,
    currency: payment.currency,
    grossAmount,
    platformFeeAmount,
    agreementFeeAmount,
    netPayeeAmount,
    paidAt: payment.paidAt ? new Date(payment.paidAt).toISOString() : null,
    providerRef: payment.providerRef || null,
    receiptPdfUrl:
      payment.receiptPdfUrl ||
      `${appUrl}/api/portal/payments/${payment._id}/receipt/pdf`,
    rentPeriodLabel,
    legalProvider: purpose === "stay_booking" || purpose === "stay_ai" ? null : legalProvider,
    legalCompanyName:
      purpose === "stay_booking" || purpose === "stay_ai"
        ? null
        : lease?.legalCompanyName || payment.legalCompanyName || null,
    breakdown,
    payer: payerUser
      ? {
          name:
            stayBooking?.guestName ||
            payerUser.name ||
            payerUser.email ||
            "Guest",
          email: stayBooking?.guestEmail || payerUser.email,
        }
      : null,
    payee:
      purpose === "stay_booking" && businessName
        ? { name: businessName, type: "stay_business" }
        : purpose === "stay_ai"
          ? { name: "House In Hand", type: "platform" }
          : payeeProfile
            ? { name: payeeProfile.displayName, type: payeeProfile.type }
            : purpose === "agreement_fee" && legalProvider === "hih"
              ? { name: "House In Hand", type: "platform" }
              : null,
    listing: listing
      ? {
          title: listing.title,
          address: listing.address
            ? `${listing.address.street}, ${listing.address.city}, ${listing.address.state}`
            : undefined,
          listingType: listing.listingType,
          bedrooms: listing.bedrooms,
          bathrooms: listing.bathrooms,
          sizeSqm: listing.sizeSqm,
          amenities: listing.amenities || [],
          rentAmount: listing.price?.amount,
          rentPeriod: listing.price?.period,
        }
      : property && purpose !== "stay_booking"
        ? {
            title: property.name,
            address: address || undefined,
            listingType: property.kind,
            amenities: property.amenities || [],
          }
        : null,
    business: property
      ? {
          name: businessName || property.name,
          legalName: property.businessInfo?.legalName,
          cacNumber: property.businessInfo?.cacNumber,
          businessAddress: property.businessInfo?.businessAddress || address,
          authorizedRepName: property.businessInfo?.authorizedRepName,
          phone: property.businessInfo?.phone,
          logoUrl: property.logoUrl || property.images?.[0]?.url || "",
        }
      : null,
    stay: stayBooking
      ? {
          propertyName: stayBooking.propertyName || property?.name || "",
          unitName: stayBooking.unitName || "",
          kind: stayBooking.kind,
          checkIn: new Date(stayBooking.checkIn).toISOString().slice(0, 10),
          checkOut: new Date(stayBooking.checkOut).toISOString().slice(0, 10),
          nights: stayBooking.nights,
          guestName: stayBooking.guestName || "",
          guestEmail: stayBooking.guestEmail || "",
          guestPhone: stayBooking.guestPhone || "",
          channel: stayBooking.channel || "hih",
          channelLabel: stayChannelLabel(stayBooking.channel || "hih"),
          channelReservationId: stayBooking.channelReservationId || "",
          vatAmount: stayBooking.vatAmount || 0,
          vatRate: stayBooking.vatRate || 0,
          stayTotal,
          cautionFee: stayBooking.cautionFee || 0,
          checkInTime: property?.checkInTime || "",
          checkOutTime: property?.checkOutTime || "",
          address,
        }
      : null,
    hihLogoUrl: `${appUrl}/logo.png`,
    lease: lease
      ? {
          id: String(lease._id),
          rentAmount: lease.rentAmount,
          currency: lease.currency,
          paymentPeriod: lease.paymentPeriod,
          tenantSignatureName: lease.tenantSignatureName,
          landlordSignatureName: lease.landlordSignatureName,
          tenantSignedAt: lease.tenantSignedAt
            ? new Date(lease.tenantSignedAt).toISOString()
            : null,
          landlordSignedAt: lease.landlordSignedAt
            ? new Date(lease.landlordSignedAt).toISOString()
            : null,
        }
      : null,
    signatures,
  };
}

export function fullReceiptToPdfInput(receipt: FullReceipt): ReceiptDocumentInput {
  return {
    title: receipt.purposeLabel,
    receiptNumber: receipt.receiptNumber || receipt.paymentId,
    issuedAt: receipt.paidAt ? new Date(receipt.paidAt) : new Date(),
    payerName: receipt.payer?.name || "Payer",
    payeeName: receipt.payee?.name || "Payee",
    propertyTitle: receipt.stay ? undefined : receipt.listing?.title,
    propertyAddress: receipt.stay?.address || receipt.listing?.address,
    propertyDetails: receipt.listing && !receipt.stay
      ? {
          listingType: receipt.listing.listingType,
          bedrooms: receipt.listing.bedrooms,
          bathrooms: receipt.listing.bathrooms,
          sizeSqm: receipt.listing.sizeSqm,
          amenities: receipt.listing.amenities,
          rentAmount: receipt.listing.rentAmount,
          rentPeriod: receipt.listing.rentPeriod,
        }
      : undefined,
    business: receipt.business || undefined,
    stay: receipt.stay
      ? {
          propertyName: receipt.stay.propertyName,
          unitName: receipt.stay.unitName,
          kind: receipt.stay.kind,
          checkIn: receipt.stay.checkIn,
          checkOut: receipt.stay.checkOut,
          nights: receipt.stay.nights,
          guestName: receipt.stay.guestName,
          guestEmail: receipt.stay.guestEmail,
          guestPhone: receipt.stay.guestPhone,
          channelLabel: receipt.stay.channelLabel,
          channelReservationId: receipt.stay.channelReservationId,
          vatAmount: receipt.stay.vatAmount,
          vatRate: receipt.stay.vatRate,
          checkInTime: receipt.stay.checkInTime,
          checkOutTime: receipt.stay.checkOutTime,
        }
      : undefined,
    legalHandler:
      receipt.legalProvider && receipt.purpose !== "stay_booking" && receipt.purpose !== "stay_ai"
        ? formatLegalHandler(receipt.legalProvider, receipt.legalCompanyName)
        : undefined,
    legalProvider: receipt.legalProvider || undefined,
    reference: receipt.providerRef || undefined,
    currency: receipt.currency,
    lines: receipt.breakdown.map((line) => ({
      label: line.label,
      amount: line.amount,
      kind: line.kind as ReceiptDocumentInput["lines"][number]["kind"],
    })),
    totalAmount: receipt.amount,
    purposeLabel: receipt.purposeLabel,
    rentPeriodLabel: receipt.rentPeriodLabel || undefined,
    signatures: receipt.signatures.map((sig) => ({
      role: sig.role,
      name: sig.name,
      signedAt: sig.signedAt ? new Date(sig.signedAt) : null,
    })),
    footerNote: receipt.business
      ? `This receipt was generated by House In Hand for ${receipt.business.name}. Keep it for your records.`
      : undefined,
  };
}

export async function storeReceiptPdfUrl(
  paymentId: mongoose.Types.ObjectId | string,
  pdfUrl: string
) {
  await Payment.findByIdAndUpdate(paymentId, { receiptPdfUrl: pdfUrl });
}

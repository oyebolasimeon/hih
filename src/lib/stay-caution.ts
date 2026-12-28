import { notifyUser } from "@/lib/profile-context";
import { postCautionSettlementJournal } from "@/lib/stay-ledger";
import {
  creditStayWalletBalance,
  debitStayWalletAvailable,
  releaseStayCautionHold,
} from "@/lib/stay-wallet";
import { StayBooking } from "@/models/StayBooking";
import { StayCautionCase } from "@/models/StayCautionCase";
import { StayProperty } from "@/models/StayProperty";
import { User } from "@/models/User";
import { getActiveProfile } from "@/lib/profile-context";

export async function ensureCautionCase(booking: InstanceType<typeof StayBooking>) {
  if (!booking.cautionFee || booking.cautionFee <= 0) return null;
  if (!booking.guestUserId) return null;
  const property = await StayProperty.findById(booking.propertyId);
  if (!property) return null;
  return StayCautionCase.findOneAndUpdate(
    { bookingId: booking._id },
    {
      $setOnInsert: {
        bookingId: booking._id,
        propertyId: booking.propertyId,
        guestUserId: booking.guestUserId,
        ownerUserId: property.ownerUserId,
        cautionAmount: booking.cautionFee,
        status: "held",
      },
    },
    { upsert: true, new: true }
  );
}

async function guestProfileId(booking: InstanceType<typeof StayBooking>) {
  if (booking.guestProfileId) return booking.guestProfileId;
  const { profile } = await getActiveProfile(String(booking.guestUserId));
  if (!profile) throw new Error("Guest needs a profile before a wallet refund.");
  return profile._id;
}

export async function settleCautionRefund(input: {
  cautionCase: InstanceType<typeof StayCautionCase>;
  refundPercent: number;
  note?: string;
}) {
  if (input.cautionCase.settledAt) return input.cautionCase;
  const booking = await StayBooking.findById(input.cautionCase.bookingId);
  const property = await StayProperty.findById(input.cautionCase.propertyId);
  if (!booking || !property) throw new Error("Stay booking not found.");

  const percent = Math.max(0, Math.min(100, input.refundPercent));
  const refundAmount = Math.round((input.cautionCase.cautionAmount * percent) / 100);
  const hostKeepAmount = input.cautionCase.cautionAmount - refundAmount;
  const heldAmount =
    booking.cautionHeldAmount ||
    Math.min(input.cautionCase.cautionAmount, booking.netAmount || input.cautionCase.cautionAmount);
  const shortfall = Math.max(0, input.cautionCase.cautionAmount - heldAmount);

  await releaseStayCautionHold({
    profileId: property.ownerProfileId,
    amount: heldAmount,
  });
  if (shortfall > 0) {
    await debitStayWalletAvailable({
      profileId: property.ownerProfileId,
      amount: shortfall,
    });
  }

  if (refundAmount > 0) {
    const profileId = await guestProfileId(booking);
    await creditStayWalletBalance({
      profileId,
      amount: refundAmount,
      currency: booking.currency || "NGN",
      type: "stay_caution_refund",
      description: `Caution refund · ${booking.propertyName} · ${percent}% · NGN ${refundAmount.toLocaleString()}`,
      metadata: { bookingId: String(booking._id), refundPercent: percent },
    });
  }

  if (hostKeepAmount > 0) {
    await creditStayWalletBalance({
      profileId: property.ownerProfileId,
      amount: hostKeepAmount,
      currency: booking.currency || "NGN",
      type: "stay_caution_release",
      description: `Caution retained · ${booking.propertyName} · NGN ${hostKeepAmount.toLocaleString()}`,
      metadata: { bookingId: String(booking._id) },
    });
  }

  await postCautionSettlementJournal({
    ownerProfileId: property.ownerProfileId,
    propertyId: property._id,
    bookingId: booking._id,
    cautionAmount: input.cautionCase.cautionAmount,
    cautionHeldAmount: heldAmount,
    refundAmount,
    hostKeepAmount,
  });

  input.cautionCase.refundPercent = percent;
  input.cautionCase.refundAmount = refundAmount;
  input.cautionCase.hostKeepAmount = hostKeepAmount;
  input.cautionCase.status = percent === 100 ? "refunded" : "settled";
  input.cautionCase.settledAt = new Date();
  if (input.note) input.cautionCase.hihDecisionNote = input.note;
  await input.cautionCase.save();

  booking.cautionHeld = false;
  await booking.save();

  const guest = await User.findById(booking.guestUserId).select("email").lean();
  await notifyUser({
    userId: String(booking.guestUserId),
    type: "stay.caution_refund",
    title: "Caution refund processed",
    body: `NGN ${refundAmount.toLocaleString()} (${percent}%) was credited to your wallet for ${booking.propertyName}.`,
    link: "/portal/bookings",
    email: guest?.email
      ? { to: guest.email, subject: "House In Hands caution refund" }
      : undefined,
  });

  return input.cautionCase;
}

export function serializeCautionCase(row: InstanceType<typeof StayCautionCase>) {
  return {
    id: String(row._id),
    bookingId: String(row.bookingId),
    propertyId: String(row.propertyId),
    cautionAmount: row.cautionAmount,
    refundPercent: row.refundPercent,
    refundAmount: row.refundAmount,
    hostKeepAmount: row.hostKeepAmount,
    status: row.status,
    hostNote: row.hostNote,
    guestNote: row.guestNote,
    proposedPercent: row.proposedPercent ?? null,
    hostConsentAt: row.hostConsentAt || null,
    guestConsentAt: row.guestConsentAt || null,
    evidence: row.evidence || [],
    hihDecisionNote: row.hihDecisionNote,
    settledAt: row.settledAt || null,
  };
}
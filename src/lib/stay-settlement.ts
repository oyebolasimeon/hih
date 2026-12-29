import mongoose from "mongoose";
import { generateWalletTxReference } from "@/lib/wallet-utils";
import { getOrCreateWallet } from "@/lib/wallet";
import { getOrCreatePlatformWallet } from "@/lib/platform-wallet";
import { notifyUser } from "@/lib/profile-context";
import { Payment } from "@/models/Payment";
import { Profile } from "@/models/Profile";
import { StayBooking } from "@/models/StayBooking";
import { StayProperty } from "@/models/StayProperty";
import { User } from "@/models/User";
import { Wallet } from "@/models/Wallet";
import { WalletTransaction } from "@/models/WalletTransaction";
import { DEFAULT_STAY_AI_MONTHLY_FEE } from "@/lib/stay-fees";
import { SiteSettings } from "@/models/SiteSettings";
import { holdStayCaution } from "@/lib/stay-wallet";
import { postStayBookingJournal } from "@/lib/stay-ledger";
import { ensureCautionCase } from "@/lib/stay-caution";
import { maybeTriggerStayOccupancyCsat } from "@/lib/csat";

async function creditStayWallet(input: {
  walletId: mongoose.Types.ObjectId;
  profileId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  amount: number;
  currency: string;
  type: "stay_credit" | "platform_fee" | "stay_ai";
  description: string;
  paymentId: mongoose.Types.ObjectId;
  counterpartyProfileId?: mongoose.Types.ObjectId;
  metadata?: Record<string, unknown>;
}) {
  if (input.amount <= 0) return null;
  const walletAfter = await Wallet.findOneAndUpdate(
    { _id: input.walletId },
    {
      $inc: {
        availableBalance: input.amount,
        totalCredited: input.amount,
      },
    },
    { new: true }
  );
  if (!walletAfter) throw new Error("Could not credit wallet.");

  const tx = await WalletTransaction.create({
    walletId: input.walletId,
    profileId: input.profileId,
    userId: input.userId,
    type: input.type,
    direction: "in",
    amount: input.amount,
    currency: input.currency,
    balanceAfter: walletAfter.availableBalance,
    status: "completed",
    reference: generateWalletTxReference("wtx"),
    description: input.description,
    paymentId: input.paymentId,
    counterpartyProfileId: input.counterpartyProfileId,
    metadata: input.metadata,
  });
  return tx;
}

export async function getStayAiMonthlyFee() {
  const settings = await SiteSettings.findOne({ key: "global" }).lean();
  const fee = (settings as { stayAiMonthlyFee?: number } | null)?.stayAiMonthlyFee;
  if (typeof fee === "number" && fee > 0) return fee;
  return DEFAULT_STAY_AI_MONTHLY_FEE;
}

export async function settleStayBookingPayment(
  payment: InstanceType<typeof Payment>
) {
  if (payment.purpose !== "stay_booking") return payment;
  if (payment.landlordWalletTxId) return payment;

  const booking = payment.stayBookingId
    ? await StayBooking.findById(payment.stayBookingId)
    : await StayBooking.findOne({ paymentId: payment._id });
  if (!booking) return payment;

  const property = await StayProperty.findById(booking.propertyId);
  if (!property) return payment;

  const ownerProfile = await Profile.findById(property.ownerProfileId);
  if (!ownerProfile) return payment;

  const ownerWallet = await getOrCreateWallet(ownerProfile._id);
  const net = payment.netPayeeAmount ?? booking.netAmount;
  const fee = payment.platformFeeAmount ?? booking.platformFeeAmount;
  const cautionHold = Math.min(booking.cautionFee || 0, net);
  const operatingCredit = Math.max(0, net - cautionHold);

  const ownerTx = await creditStayWallet({
    walletId: ownerWallet._id,
    profileId: ownerProfile._id,
    userId: ownerProfile.userId,
    amount: operatingCredit,
    currency: payment.currency,
    type: "stay_credit",
    description: `Stay booking net · ${booking.propertyName} · ${booking.nights} night(s) · ${payment.currency} ${operatingCredit.toLocaleString()}`,
    paymentId: payment._id,
    counterpartyProfileId: payment.payerProfileId,
    metadata: {
      stayBookingId: String(booking._id),
      propertyId: String(property._id),
      grossAmount: booking.grossAmount,
      platformFeeAmount: fee,
      cautionHold,
    },
  });

  let cautionTx = null;
  if (cautionHold > 0) {
    cautionTx = await holdStayCaution({
      profileId: ownerProfile._id,
      amount: cautionHold,
      currency: payment.currency,
      description: `Caution held · ${booking.propertyName} · ${payment.currency} ${cautionHold.toLocaleString()}`,
      paymentId: payment._id,
    });
    booking.cautionHeld = true;
    booking.cautionHeldAmount = cautionHold;
  }

  const stayTotal = booking.stayTotal || Math.max(0, booking.grossAmount - (booking.cautionFee || 0));
  await postStayBookingJournal({
    ownerProfileId: ownerProfile._id,
    propertyId: property._id,
    bookingId: booking._id,
    paymentId: payment._id,
    propertyName: booking.propertyName,
    stayTotal,
    vatAmount: booking.vatAmount || 0,
    cautionFee: booking.cautionFee || 0,
    platformFee: fee,
    operatingCredit,
    cautionHold,
  });

  if (fee > 0) {
    const platformWallet = await getOrCreatePlatformWallet();
    const platformProfile = await Profile.findById(platformWallet.profileId);
    if (platformProfile) {
      await creditStayWallet({
        walletId: platformWallet._id,
        profileId: platformProfile._id,
        userId: platformProfile.userId,
        amount: fee,
        currency: payment.currency,
        type: "platform_fee",
        description: `Stay commission · ${booking.propertyName} · booking ${String(booking._id)} · ${payment.currency} ${fee.toLocaleString()}`,
        paymentId: payment._id,
        counterpartyProfileId: ownerProfile._id,
        metadata: {
          stayBookingId: String(booking._id),
          propertyId: String(property._id),
          feeMode: booking.feeMode,
        },
      });
      payment.platformProfileId = platformProfile._id;
    }
  }

  if (ownerTx) payment.landlordWalletTxId = ownerTx._id;
  else if (cautionTx) payment.landlordWalletTxId = cautionTx._id;
  payment.payeeProfileId = ownerProfile._id;
  await payment.save();

  booking.status = "confirmed";
  booking.receiptNumber = payment.receiptNumber;
  booking.paymentId = payment._id;
  await booking.save();
  await ensureCautionCase(booking);

  const guest = await User.findById(booking.guestUserId).select("email name").lean();
  const owner = await User.findById(property.ownerUserId).select("email name").lean();

  await notifyUser({
    userId: String(booking.guestUserId),
    type: "stay.booking_confirmed",
    title: "Stay booking confirmed",
    body: `${booking.propertyName} is booked from ${booking.checkIn.toISOString().slice(0, 10)} to ${booking.checkOut.toISOString().slice(0, 10)}.`,
    link: "/portal/bookings",
    meta: { bookingId: String(booking._id), receiptNumber: payment.receiptNumber },
    email: guest?.email
      ? { to: guest.email, subject: "Your House In Hands stay is confirmed" }
      : undefined,
  });

  if (owner) {
    await notifyUser({
      userId: String(owner._id),
      type: "stay.booking_received",
      title: "New stay booking",
      body: `${booking.guestName || "A guest"} booked ${booking.propertyName}. ${payment.currency} ${net.toLocaleString()} was credited to your wallet.`,
      link: "/portal/stays",
      meta: { bookingId: String(booking._id) },
      email: owner.email
        ? { to: owner.email, subject: "New House In Hands stay booking" }
        : undefined,
    });
  }

  void maybeTriggerStayOccupancyCsat({
    guestUserId: booking.guestUserId ? String(booking.guestUserId) : null,
    ownerUserId: property.ownerUserId ? String(property.ownerUserId) : null,
  });

  return payment;
}

export async function settleStayAiPayment(
  payment: InstanceType<typeof Payment>
) {
  if (payment.purpose !== "stay_ai") return payment;
  if (payment.platformProfileId) return payment;

  const property = payment.stayPropertyId
    ? await StayProperty.findById(payment.stayPropertyId)
    : null;
  if (!property) return payment;

  const platformWallet = await getOrCreatePlatformWallet();
  const platformProfile = await Profile.findById(platformWallet.profileId);
  if (platformProfile) {
    await creditStayWallet({
      walletId: platformWallet._id,
      profileId: platformProfile._id,
      userId: platformProfile.userId,
      amount: payment.amount,
      currency: payment.currency,
      type: "stay_ai",
      description: `Stay AI support subscription · ${property.name} · ${payment.currency} ${payment.amount.toLocaleString()}`,
      paymentId: payment._id,
      counterpartyProfileId: payment.payerProfileId,
      metadata: { propertyId: String(property._id) },
    });
    payment.platformProfileId = platformProfile._id;
    await payment.save();
  }

  const now = new Date();
  const base =
    property.aiSupportUntil && property.aiSupportUntil > now
      ? property.aiSupportUntil
      : now;
  const until = new Date(base);
  until.setMonth(until.getMonth() + 1);
  property.aiSupportActive = true;
  property.aiSupportUntil = until;
  await property.save();

  const owner = await User.findById(property.ownerUserId).select("email").lean();
  await notifyUser({
    userId: String(property.ownerUserId),
    type: "stay.ai_subscribed",
    title: "AI guest support is active",
    body: `AI support for ${property.name} is active until ${until.toISOString().slice(0, 10)}.`,
    link: "/portal/stays",
    email: owner?.email
      ? { to: owner.email, subject: "House In Hands stay AI support activated" }
      : undefined,
  });

  return payment;
}

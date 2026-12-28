import mongoose from "mongoose";
import { generateWalletTxReference } from "@/lib/wallet-utils";
import { getOrCreateWallet } from "@/lib/wallet";
import { Wallet } from "@/models/Wallet";
import { WalletTransaction } from "@/models/WalletTransaction";
import type { WalletTxType } from "@/models/WalletTransaction";

export async function creditStayWalletBalance(input: {
  profileId: mongoose.Types.ObjectId;
  amount: number;
  currency: string;
  type: WalletTxType;
  description: string;
  paymentId?: mongoose.Types.ObjectId;
  metadata?: Record<string, unknown>;
}) {
  if (input.amount <= 0) return null;
  const wallet = await getOrCreateWallet(input.profileId);
  const walletAfter = await Wallet.findOneAndUpdate(
    { _id: wallet._id },
    { $inc: { availableBalance: input.amount, totalCredited: input.amount } },
    { new: true }
  );
  if (!walletAfter) throw new Error("Could not credit wallet.");
  return WalletTransaction.create({
    walletId: wallet._id,
    profileId: wallet.profileId,
    userId: wallet.userId,
    type: input.type,
    direction: "in",
    amount: input.amount,
    currency: input.currency,
    balanceAfter: walletAfter.availableBalance,
    status: "completed",
    reference: generateWalletTxReference("wtx"),
    description: input.description,
    paymentId: input.paymentId,
    metadata: input.metadata,
  });
}

export async function debitStayWalletAvailable(input: {
  profileId: mongoose.Types.ObjectId;
  amount: number;
}) {
  if (input.amount <= 0) return getOrCreateWallet(input.profileId);
  const wallet = await getOrCreateWallet(input.profileId);
  const walletAfter = await Wallet.findOneAndUpdate(
    { _id: wallet._id, availableBalance: { $gte: input.amount } },
    { $inc: { availableBalance: -input.amount } },
    { new: true }
  );
  if (!walletAfter) {
    throw new Error("Operator wallet does not have enough available balance to complete this caution settlement.");
  }
  return walletAfter;
}

export async function holdStayCaution(input: {
  profileId: mongoose.Types.ObjectId;
  amount: number;
  currency: string;
  description: string;
  paymentId?: mongoose.Types.ObjectId;
}) {
  if (input.amount <= 0) return null;
  const wallet = await getOrCreateWallet(input.profileId);
  const walletAfter = await Wallet.findOneAndUpdate(
    { _id: wallet._id },
    {
      $inc: {
        lockedBalance: input.amount,
        totalCredited: input.amount,
      },
    },
    { new: true }
  );
  if (!walletAfter) throw new Error("Could not hold caution.");
  return WalletTransaction.create({
    walletId: wallet._id,
    profileId: wallet.profileId,
    userId: wallet.userId,
    type: "stay_caution_hold",
    direction: "in",
    amount: input.amount,
    currency: input.currency,
    balanceAfter: walletAfter.availableBalance,
    status: "completed",
    reference: generateWalletTxReference("wtx"),
    description: input.description,
    paymentId: input.paymentId,
  });
}

export async function releaseStayCautionHold(input: {
  profileId: mongoose.Types.ObjectId;
  amount: number;
}) {
  if (input.amount <= 0) return getOrCreateWallet(input.profileId);
  const wallet = await getOrCreateWallet(input.profileId);
  const held = Math.min(wallet.lockedBalance, input.amount);
  if (held <= 0) {
    const fallback = Math.min(wallet.availableBalance, input.amount);
    if (fallback <= 0) throw new Error("Caution funds are not available in the operator wallet.");
    const walletAfter = await Wallet.findOneAndUpdate(
      { _id: wallet._id, availableBalance: { $gte: fallback } },
      { $inc: { availableBalance: -fallback } },
      { new: true }
    );
    if (!walletAfter) throw new Error("Could not release caution from wallet.");
    return walletAfter;
  }
  const walletAfter = await Wallet.findOneAndUpdate(
    { _id: wallet._id, lockedBalance: { $gte: held } },
    { $inc: { lockedBalance: -held } },
    { new: true }
  );
  if (!walletAfter) throw new Error("Could not release held caution.");
  return walletAfter;
}

import { NextResponse } from "next/server";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { getStayAccess, hasStayPermission } from "@/lib/stay-access";
import { serializeStayBooking } from "@/lib/stay-serialize";
import { getOrCreateWallet } from "@/lib/wallet";
import { StayBooking } from "@/models/StayBooking";
import { WalletTransaction } from "@/models/WalletTransaction";
import { Withdrawal } from "@/models/Withdrawal";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  await connectDB();
  const access = await getStayAccess(user.id, id);
  if (!hasStayPermission(access, "manage_accounting") || !access) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const bookings = await StayBooking.find({
    propertyId: access.property._id,
    status: { $in: ["confirmed", "checked_in", "checked_out"] },
  })
    .sort({ createdAt: -1 })
    .limit(300);

  const customers = new Map<
    string,
    { name: string; email: string; stays: number; spent: number; lastStay: Date }
  >();
  for (const booking of bookings) {
    const key = booking.guestUserId
      ? String(booking.guestUserId)
      : booking.guestEmail || String(booking._id);
    const current = customers.get(key) || {
      name: booking.guestName,
      email: booking.guestEmail,
      stays: 0,
      spent: 0,
      lastStay: booking.checkIn,
    };
    current.stays += 1;
    current.spent += booking.grossAmount;
    if (booking.checkIn > current.lastStay) current.lastStay = booking.checkIn;
    customers.set(key, current);
  }

  const wallet = await getOrCreateWallet(access.property.ownerProfileId);
  const ledger = await WalletTransaction.find({
    profileId: access.property.ownerProfileId,
  })
    .sort({ createdAt: -1 })
    .limit(80)
    .lean();
  const pendingWithdrawals = await Withdrawal.find({
    profileId: access.property.ownerProfileId,
    status: { $in: ["pending", "processing"] },
  })
    .select("amount status createdAt")
    .lean()
    .catch(() => []);

  const salesTotal = bookings.reduce((sum, b) => sum + b.grossAmount, 0);
  const netTotal = bookings.reduce((sum, b) => sum + b.netAmount, 0);
  const feeTotal = bookings.reduce((sum, b) => sum + b.platformFeeAmount, 0);
  const cautionTotal = bookings.reduce((sum, b) => sum + b.cautionFee, 0);

  return NextResponse.json({
    sales: bookings.map(serializeStayBooking),
    customers: [...customers.entries()].map(([guestUserId, row]) => ({
      guestUserId,
      ...row,
    })),
    receipts: bookings
      .filter((b) => b.receiptNumber)
      .map((b) => ({
        bookingId: String(b._id),
        paymentId: b.paymentId ? String(b.paymentId) : null,
        receiptNumber: b.receiptNumber,
        guestName: b.guestName,
        amount: b.grossAmount,
        channel: b.channel || "hih",
        paidAt: b.updatedAt,
      })),
    ledger: ledger.map((tx) => ({
      id: String(tx._id),
      type: tx.type,
      direction: tx.direction,
      amount: tx.amount,
      description: tx.description,
      createdAt: tx.createdAt,
    })),
    balanceSheet: {
      availableBalance: wallet.availableBalance,
      pendingBalance: wallet.pendingBalance,
      lockedBalance: wallet.lockedBalance,
      totalCredited: wallet.totalCredited,
      totalWithdrawn: wallet.totalWithdrawn,
      salesTotal,
      netTotal,
      feeTotal,
      cautionTotal,
      pendingWithdrawals: pendingWithdrawals.length,
      bank: wallet.bankDetails
        ? {
            bankName: wallet.bankDetails.bankName,
            accountName: wallet.bankDetails.accountName,
            accountNumberLast4: wallet.bankDetails.accountNumberLast4,
          }
        : null,
    },
  });
}

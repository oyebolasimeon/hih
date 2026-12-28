import mongoose from "mongoose";
import { generateWalletTxReference } from "@/lib/wallet-utils";
import { StayLedgerAccount } from "@/models/StayLedgerAccount";
import { StayJournalEntry, type IStayJournalLine } from "@/models/StayJournalEntry";
import { StayVatReturn } from "@/models/StayVatReturn";
import { StayBooking } from "@/models/StayBooking";
import { SiteSettings } from "@/models/SiteSettings";
import { DEFAULT_STAY_VAT_PERCENT } from "@/lib/stay-fees";

export const STAY_CHART_OF_ACCOUNTS = [
  { code: "1000", name: "Operating wallet cash", type: "asset" as const },
  { code: "1010", name: "Caution cash held", type: "asset" as const },
  { code: "1100", name: "Bank", type: "asset" as const },
  { code: "2000", name: "Caution deposits payable", type: "liability" as const },
  { code: "2100", name: "VAT payable", type: "liability" as const },
  { code: "3000", name: "Owner equity", type: "equity" as const },
  { code: "4000", name: "Room and stay revenue", type: "income" as const },
  { code: "4100", name: "Damage recovery", type: "income" as const },
  { code: "5000", name: "Platform commission", type: "expense" as const },
];

export async function getStayVatPercent() {
  const settings = await SiteSettings.findOne({ key: "global" }).lean();
  const rate = (settings as { stayVatPercent?: number } | null)?.stayVatPercent;
  if (typeof rate === "number" && rate >= 0) return rate;
  return DEFAULT_STAY_VAT_PERCENT;
}

export async function ensureStayChartOfAccounts(
  ownerProfileId: mongoose.Types.ObjectId
) {
  for (const account of STAY_CHART_OF_ACCOUNTS) {
    await StayLedgerAccount.findOneAndUpdate(
      { ownerProfileId, code: account.code },
      { ownerProfileId, ...account, system: true },
      { upsert: true }
    );
  }
  return StayLedgerAccount.find({ ownerProfileId }).sort({ code: 1 }).lean();
}

function assertBalanced(lines: IStayJournalLine[]) {
  const debit = lines.reduce((sum, line) => sum + line.debit, 0);
  const credit = lines.reduce((sum, line) => sum + line.credit, 0);
  if (Math.round(debit) !== Math.round(credit)) {
    throw new Error(`Journal is out of balance: debit ${debit} credit ${credit}`);
  }
}

export async function postStayJournal(input: {
  ownerProfileId: mongoose.Types.ObjectId;
  propertyId?: mongoose.Types.ObjectId;
  bookingId?: mongoose.Types.ObjectId;
  paymentId?: mongoose.Types.ObjectId;
  description: string;
  source: string;
  lines: IStayJournalLine[];
  entryDate?: Date;
}) {
  const lines = input.lines.filter((line) => line.debit > 0 || line.credit > 0);
  if (!lines.length) return null;
  assertBalanced(lines);
  await ensureStayChartOfAccounts(input.ownerProfileId);
  return StayJournalEntry.create({
    ownerProfileId: input.ownerProfileId,
    propertyId: input.propertyId,
    bookingId: input.bookingId,
    paymentId: input.paymentId,
    entryDate: input.entryDate || new Date(),
    reference: generateWalletTxReference("sj"),
    description: input.description,
    lines,
    source: input.source,
  });
}

function line(
  code: string,
  name: string,
  debit: number,
  credit: number,
  memo: string
): IStayJournalLine {
  return { accountCode: code, accountName: name, debit, credit, memo };
}

export async function postStayBookingJournal(input: {
  ownerProfileId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  bookingId: mongoose.Types.ObjectId;
  paymentId: mongoose.Types.ObjectId;
  propertyName: string;
  stayTotal: number;
  vatAmount: number;
  cautionFee: number;
  platformFee: number;
  operatingCredit: number;
  cautionHold: number;
}) {
  const revenue = Math.max(0, input.stayTotal - input.vatAmount);
  return postStayJournal({
    ownerProfileId: input.ownerProfileId,
    propertyId: input.propertyId,
    bookingId: input.bookingId,
    paymentId: input.paymentId,
    description: `Stay booking · ${input.propertyName}`,
    source: "stay_booking",
    lines: [
      line("1000", "Operating wallet cash", input.operatingCredit, 0, "Net stay proceeds"),
      line("1010", "Caution cash held", input.cautionHold, 0, "Caution held"),
      line("5000", "Platform commission", input.platformFee, 0, "HIH commission"),
      line("4000", "Room and stay revenue", 0, revenue, "Stay charges ex VAT"),
      line("2100", "VAT payable", 0, input.vatAmount, "Output VAT"),
      line("2000", "Caution deposits payable", 0, input.cautionFee, "Guest caution"),
    ],
  });
}

export async function postCautionSettlementJournal(input: {
  ownerProfileId: mongoose.Types.ObjectId;
  propertyId: mongoose.Types.ObjectId;
  bookingId: mongoose.Types.ObjectId;
  cautionAmount: number;
  cautionHeldAmount: number;
  refundAmount: number;
  hostKeepAmount: number;
}) {
  const held = Math.max(0, input.cautionHeldAmount);
  const shortfall = Math.max(0, input.cautionAmount - held);
  return postStayJournal({
    ownerProfileId: input.ownerProfileId,
    propertyId: input.propertyId,
    bookingId: input.bookingId,
    description: `Caution settlement · refund ${input.refundAmount}`,
    source: "stay_caution",
    lines: [
      line("2000", "Caution deposits payable", input.cautionAmount, 0, "Release caution liability"),
      line("1010", "Caution cash held", 0, held, "Release held cash"),
      line("1000", "Operating wallet cash", 0, shortfall, "Cover caution shortfall"),
      line("1000", "Operating wallet cash", input.hostKeepAmount, 0, "Damage / retained caution"),
      line("4100", "Damage recovery", 0, input.hostKeepAmount, "Retained caution"),
    ],
  });
}

export async function buildStayTrialBalance(
  ownerProfileId: mongoose.Types.ObjectId,
  from?: Date,
  to?: Date
) {
  await ensureStayChartOfAccounts(ownerProfileId);
  const filter: Record<string, unknown> = { ownerProfileId };
  if (from || to) {
    filter.entryDate = {
      ...(from ? { $gte: from } : {}),
      ...(to ? { $lte: to } : {}),
    };
  }
  const entries = await StayJournalEntry.find(filter).lean();
  const accounts = await StayLedgerAccount.find({ ownerProfileId }).sort({ code: 1 }).lean();
  const totals = new Map<string, { debit: number; credit: number }>();
  for (const account of accounts) {
    totals.set(account.code, { debit: 0, credit: 0 });
  }
  for (const entry of entries) {
    for (const row of entry.lines) {
      const current = totals.get(row.accountCode) || { debit: 0, credit: 0 };
      current.debit += row.debit;
      current.credit += row.credit;
      totals.set(row.accountCode, current);
    }
  }

  const trialBalance = accounts.map((account) => {
    const total = totals.get(account.code) || { debit: 0, credit: 0 };
    const balance =
      account.type === "asset" || account.type === "expense"
        ? total.debit - total.credit
        : total.credit - total.debit;
    return {
      code: account.code,
      name: account.name,
      type: account.type,
      debit: total.debit,
      credit: total.credit,
      balance,
    };
  });

  const income = trialBalance
    .filter((row) => row.type === "income")
    .reduce((sum, row) => sum + row.balance, 0);
  const expenses = trialBalance
    .filter((row) => row.type === "expense")
    .reduce((sum, row) => sum + row.balance, 0);
  const assets = trialBalance
    .filter((row) => row.type === "asset")
    .reduce((sum, row) => sum + row.balance, 0);
  const liabilities = trialBalance
    .filter((row) => row.type === "liability")
    .reduce((sum, row) => sum + row.balance, 0);
  const equity = trialBalance
    .filter((row) => row.type === "equity")
    .reduce((sum, row) => sum + row.balance, 0);
  const retained = income - expenses;
  const debitTotal = trialBalance.reduce((sum, row) => sum + row.debit, 0);
  const creditTotal = trialBalance.reduce((sum, row) => sum + row.credit, 0);

  return {
    accounts,
    journals: entries.slice(-80).reverse(),
    trialBalance,
    profitAndLoss: { income, expenses, netProfit: retained },
    balanceSheet: {
      assets,
      liabilities,
      equity: equity + retained,
      balanced: Math.round(assets) === Math.round(liabilities + equity + retained),
    },
    audit: {
      journalCount: entries.length,
      debitTotal,
      creditTotal,
      booksBalance: Math.round(debitTotal) === Math.round(creditTotal),
      statement:
        Math.round(debitTotal) === Math.round(creditTotal)
          ? "Books balance. Debits equal credits for the selected period."
          : "Books do not balance. Review journal entries.",
    },
  };
}

export async function buildStayVatReturn(input: {
  ownerProfileId: mongoose.Types.ObjectId;
  propertyId?: mongoose.Types.ObjectId;
  periodStart: Date;
  periodEnd: Date;
}) {
  const vatRate = await getStayVatPercent();
  const filter: Record<string, unknown> = {
    status: { $in: ["confirmed", "checked_in", "checked_out"] },
    createdAt: { $gte: input.periodStart, $lte: input.periodEnd },
  };
  if (input.propertyId) filter.propertyId = input.propertyId;
  const bookings = await StayBooking.find(filter).lean();
  const taxableSales = bookings.reduce(
    (sum, booking) => sum + Math.max(0, (booking.stayTotal || 0) - (booking.vatAmount || 0)),
    0
  );
  const outputVat = bookings.reduce((sum, booking) => sum + (booking.vatAmount || 0), 0);
  const existing = await StayVatReturn.findOne({
    ownerProfileId: input.ownerProfileId,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
  });
  if (existing?.status === "filed") return existing;

  const doc = await StayVatReturn.findOneAndUpdate(
    {
      ownerProfileId: input.ownerProfileId,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
    },
    {
      ownerProfileId: input.ownerProfileId,
      propertyId: input.propertyId,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      vatRate,
      taxableSales,
      outputVat,
      inputVat: 0,
      netVatPayable: outputVat,
      status: "draft",
    },
    { upsert: true, new: true }
  );
  return doc;
}

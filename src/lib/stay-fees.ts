import type { IStayProperty, StayFeeMode } from "@/models/StayProperty";

export const DEFAULT_STAY_AI_MONTHLY_FEE = 15000;
export const DEFAULT_STAY_VAT_PERCENT = 7.5;

export function extractInclusiveVat(amount: number, vatPercent: number) {
  const rate = Math.max(0, vatPercent);
  if (rate <= 0 || amount <= 0) return 0;
  return Math.round((amount * rate) / (100 + rate));
}

export function resolveStayFee(property: {
  feeMode?: StayFeeMode;
  feePercent?: number;
  feeCap?: number;
  parentFee?: {
    feeMode?: StayFeeMode;
    feePercent?: number;
    feeCap?: number;
  } | null;
}) {
  const source =
    property.feeMode || property.feePercent || property.feeCap
      ? property
      : property.parentFee || property;
  return {
    feeMode: (source.feeMode || "percent") as StayFeeMode,
    feePercent: Number(source.feePercent ?? 10),
    feeCap: Number(source.feeCap ?? 0),
  };
}

export function computeStayQuote(input: {
  nights: number;
  nightlyAmount: number;
  cautionFee?: number;
  feeMode: StayFeeMode;
  feePercent: number;
  feeCap: number;
}) {
  const nights = Math.max(1, input.nights);
  const stayTotal = nights * Number(input.nightlyAmount || 0);
  const cautionFee = Number(input.cautionFee || 0);
  const grossAmount = stayTotal + cautionFee;
  let platformFeeAmount = 0;
  if (input.feeMode === "capped") {
    platformFeeAmount = Math.min(Number(input.feeCap || 0), grossAmount);
  } else {
    platformFeeAmount = Math.round((grossAmount * Number(input.feePercent || 0)) / 100);
  }
  platformFeeAmount = Math.max(0, Math.min(platformFeeAmount, grossAmount));
  return {
    nights,
    stayTotal,
    cautionFee,
    grossAmount,
    platformFeeAmount,
    netAmount: grossAmount - platformFeeAmount,
  };
}

export function stayAiIsActive(property: Pick<IStayProperty, "aiSupportActive" | "aiSupportUntil">) {
  if (!property.aiSupportActive) return false;
  if (!property.aiSupportUntil) return false;
  return property.aiSupportUntil.getTime() > Date.now();
}

export function directionsUrl(lat?: number, lng?: number, address?: string) {
  const destination =
    typeof lat === "number" && typeof lng === "number"
      ? `${lat},${lng}`
      : address || "";
  if (!destination) return "";
  const params = new URLSearchParams({
    api: "1",
    destination,
    travelmode: "driving",
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

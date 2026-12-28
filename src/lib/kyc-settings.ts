import { connectDB } from "@/lib/db";
import { SiteSettings } from "@/models/SiteSettings";

export const KYC_PROVIDERS = ["ai", "youverify"] as const;
export type KycProviderChoice = (typeof KYC_PROVIDERS)[number];
export type KycFallbackChoice = KycProviderChoice | "none";

export type KycVerificationSettings = {
  preferred: KycProviderChoice;
  fallback: KycFallbackChoice;
  /** 0–1. AI auto-approves at or above this confidence. */
  aiAutoApproveMin: number;
  /** 0–1. AI auto-rejects at or below this confidence. */
  aiAutoRejectMax: number;
};

export const DEFAULT_KYC_SETTINGS: KycVerificationSettings = {
  preferred: "youverify",
  fallback: "ai",
  aiAutoApproveMin: Number(process.env.KYC_AI_AUTO_APPROVE_MIN || "0.92"),
  aiAutoRejectMax: Number(process.env.KYC_AI_AUTO_REJECT_MAX || "0.28"),
};

function clamp01(n: number, fallback: number) {
  if (!Number.isFinite(n)) return fallback;
  return Math.min(1, Math.max(0, n));
}

export function normalizeKycSettings(
  raw?: Partial<KycVerificationSettings> | null
): KycVerificationSettings {
  const preferred = KYC_PROVIDERS.includes(raw?.preferred as KycProviderChoice)
    ? (raw!.preferred as KycProviderChoice)
    : DEFAULT_KYC_SETTINGS.preferred;
  let fallback: KycFallbackChoice =
    raw?.fallback === "none" || KYC_PROVIDERS.includes(raw?.fallback as KycProviderChoice)
      ? (raw!.fallback as KycFallbackChoice)
      : DEFAULT_KYC_SETTINGS.fallback;
  if (fallback === preferred) fallback = "none";
  return {
    preferred,
    fallback,
    aiAutoApproveMin: clamp01(
      Number(raw?.aiAutoApproveMin),
      DEFAULT_KYC_SETTINGS.aiAutoApproveMin
    ),
    aiAutoRejectMax: clamp01(
      Number(raw?.aiAutoRejectMax),
      DEFAULT_KYC_SETTINGS.aiAutoRejectMax
    ),
  };
}

export async function getKycSettings(): Promise<KycVerificationSettings> {
  await connectDB();
  const doc = await SiteSettings.findOne({ key: "global" })
    .select("kycVerification")
    .lean();
  return normalizeKycSettings(
    (doc as { kycVerification?: Partial<KycVerificationSettings> } | null)
      ?.kycVerification
  );
}

export async function updateKycSettings(input: KycVerificationSettings) {
  const next = normalizeKycSettings(input);
  if (next.aiAutoRejectMax >= next.aiAutoApproveMin) {
    throw new Error(
      "Reject confidence must be lower than the auto-approve confidence."
    );
  }
  await connectDB();
  await SiteSettings.findOneAndUpdate(
    { key: "global" },
    { $set: { key: "global", kycVerification: next } },
    { upsert: true, new: true }
  );
  return next;
}

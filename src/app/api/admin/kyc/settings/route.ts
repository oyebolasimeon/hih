import { NextResponse } from "next/server";
import { z } from "zod";
import { assertAdmin } from "@/lib/api-auth";
import { actorFromUser, writeAudit } from "@/lib/audit";
import { isYouVerifyConfigured } from "@/lib/youverify";
import {
  getKycSettings,
  updateKycSettings,
  type KycVerificationSettings,
} from "@/lib/kyc-settings";

export async function GET() {
  const { response } = await assertAdmin("kyc:read");
  if (response) return response;
  const settings = await getKycSettings();
  return NextResponse.json({
    settings,
    youVerifyConfigured: isYouVerifyConfigured(),
    aiConfigured: Boolean(
      (process.env.OPENAI_API_KEY || process.env.KYC_AI_API_KEY || "").trim()
    ),
  });
}

const patchSchema = z.object({
  preferred: z.enum(["ai", "youverify"]),
  fallback: z.enum(["ai", "youverify", "none"]),
  aiAutoApproveMin: z.number().min(0.5).max(1),
  aiAutoRejectMax: z.number().min(0).max(0.7),
});

export async function PATCH(req: Request) {
  const { user, response } = await assertAdmin("kyc:write");
  if (response || !user) return response!;

  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid KYC settings." },
      { status: 400 }
    );
  }

  if (
    parsed.data.fallback !== "none" &&
    parsed.data.fallback === parsed.data.preferred
  ) {
    return NextResponse.json(
      { error: "Fallback must be a different provider, or none." },
      { status: 400 }
    );
  }

  try {
    const settings = await updateKycSettings(
      parsed.data as KycVerificationSettings
    );
    await writeAudit({
      action: "kyc.settings",
      summary: `KYC provider set to ${settings.preferred}, fallback ${settings.fallback}`,
      actor: actorFromUser(user),
      entityType: "site_settings",
      entityId: "kycVerification",
      metadata: settings,
    });
    return NextResponse.json({ settings });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not save settings." },
      { status: 400 }
    );
  }
}

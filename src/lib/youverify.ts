/**
 * YouVerify KYC (Nigeria NIN).
 * Docs: https://doc.youverify.co/api-reference/quickcheck/kyc--nigeria/verify-national-identification-number-nin
 * Auth: raw secret in the `token` header (no Bearer prefix).
 */

import { nameSimilarity } from "@/lib/kyc-id";

export type YouVerifyNinResult = {
  ok: boolean;
  configured: boolean;
  found: boolean;
  nameMatched: boolean;
  faceMatched: boolean | null;
  message: string;
  reference?: string;
  fullName?: string;
  identity?: Record<string, string | boolean | null>;
};

function baseUrl() {
  const env = (process.env.YOUVERIFY_ENV || "sandbox").toLowerCase();
  if (process.env.YOUVERIFY_BASE_URL) {
    return process.env.YOUVERIFY_BASE_URL.replace(/\/$/, "");
  }
  return env === "live" || env === "production"
    ? "https://api.youverify.co"
    : "https://api.sandbox.youverify.co";
}

export function isYouVerifyConfigured() {
  return Boolean((process.env.YOUVERIFY_API_KEY || "").trim());
}

function splitName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] || "",
    lastName: parts.length > 1 ? parts[parts.length - 1] : parts[0] || "",
  };
}

function stripHeavy(data: Record<string, unknown>) {
  const copy = { ...data };
  delete copy.image;
  delete copy.signature;
  return copy;
}

export async function verifyNinWithYouVerify(input: {
  nin: string;
  declaredName: string;
  selfieUrl?: string;
}): Promise<YouVerifyNinResult> {
  if (!isYouVerifyConfigured()) {
    return {
      ok: false,
      configured: false,
      found: false,
      nameMatched: false,
      faceMatched: null,
      message: "YouVerify is not configured.",
    };
  }

  const { firstName, lastName } = splitName(input.declaredName);
  const body: Record<string, unknown> = {
    id: input.nin,
    isSubjectConsent: true,
    validations: {
      data: { firstName, lastName },
      ...(input.selfieUrl
        ? { selfie: { image: input.selfieUrl } }
        : {}),
    },
  };

  let payload: Record<string, unknown>;
  try {
    const res = await fetch(`${baseUrl()}/v2/api/identity/ng/nin`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        token: process.env.YOUVERIFY_API_KEY!.trim(),
      },
      body: JSON.stringify(body),
    });
    payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const message =
        (typeof payload.message === "string" && payload.message) ||
        `YouVerify request failed (${res.status}).`;
      return {
        ok: false,
        configured: true,
        found: false,
        nameMatched: false,
        faceMatched: null,
        message,
      };
    }
  } catch {
    return {
      ok: false,
      configured: true,
      found: false,
      nameMatched: false,
      faceMatched: null,
      message: "Could not reach YouVerify.",
    };
  }

  const data = (payload.data || {}) as Record<string, unknown>;
  const status = String(data.status || "").toLowerCase();
  const found = status === "found" || payload.success === true && Boolean(data.firstName);
  const registryName = [data.firstName, data.middleName, data.lastName]
    .filter((v) => typeof v === "string" && v.trim())
    .join(" ");
  const nameMatched =
    found && nameSimilarity(input.declaredName, registryName) >= 0.5;
  const selfieValidation = data.selfieValidation;
  const faceMatched =
    typeof selfieValidation === "boolean" ? selfieValidation : null;
  const reference = typeof data.id === "string" ? data.id : undefined;

  let message = "NIN matched the national register.";
  if (!found) message = "NIN was not found on the national register.";
  else if (!nameMatched) {
    message = "NIN was found, but the name does not match the declared name.";
  } else if (faceMatched === false) {
    message = "NIN name matched, but the selfie did not match the register photo.";
  }

  return {
    ok: found && nameMatched && faceMatched !== false,
    configured: true,
    found,
    nameMatched,
    faceMatched,
    message,
    reference,
    fullName: registryName || undefined,
    identity: {
      firstName: typeof data.firstName === "string" ? data.firstName : null,
      middleName: typeof data.middleName === "string" ? data.middleName : null,
      lastName: typeof data.lastName === "string" ? data.lastName : null,
      gender: typeof data.gender === "string" ? data.gender : null,
      dateOfBirth: typeof data.dateOfBirth === "string" ? data.dateOfBirth : null,
      status: status || null,
      allValidationPassed:
        typeof data.allValidationPassed === "boolean"
          ? data.allValidationPassed
          : null,
      selfieValidation: faceMatched,
      reference: reference || null,
      registrySnapshot: JSON.stringify(stripHeavy(data)).slice(0, 1500),
    },
  };
}

import type { PageViewChannel } from "@/models/PageView";

export const SESSION_COOKIE = "hih_sid";
export const SESSION_IDLE_MS = 30 * 60 * 1000;
export const LIVE_WINDOW_MS = 10 * 60 * 1000;

export type ParsedUa = {
  device: "desktop" | "mobile" | "tablet";
  browser: string;
  os: string;
};

export function parseUserAgent(ua: string): ParsedUa {
  const value = ua || "";
  const tablet = /iPad|Tablet|PlayBook/i.test(value);
  const mobile = /Mobile|Android|iPhone|iPod/i.test(value);
  const device = tablet ? "tablet" : mobile ? "mobile" : "desktop";

  let browser = "Other";
  if (/Edg\//.test(value)) browser = "Edge";
  else if (/OPR\/|Opera/.test(value)) browser = "Opera";
  else if (/Chrome\//.test(value) && !/Edg\//.test(value)) browser = "Chrome";
  else if (/Firefox\//.test(value)) browser = "Firefox";
  else if (/Safari\//.test(value)) browser = "Safari";

  let os = "Other";
  if (/Windows NT/.test(value)) os = "Windows";
  else if (/Android/.test(value)) os = "Android";
  else if (/iPhone|iPad|iPod/.test(value)) os = "iOS";
  else if (/Mac OS X/.test(value)) os = "macOS";
  else if (/Linux/.test(value)) os = "Linux";

  return { device, browser, os };
}

export function isBotUserAgent(ua: string) {
  return /bot|crawler|spider|crawling|preview|slurp|bingpreview/i.test(ua || "");
}

export function clientIp(request: Request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    ""
  );
}

export function geoFromHeaders(request: Request) {
  const country = (
    request.headers.get("cf-ipcountry") ||
    request.headers.get("x-vercel-ip-country") ||
    request.headers.get("x-country") ||
    ""
  )
    .trim()
    .toUpperCase();
  const region = (
    request.headers.get("x-vercel-ip-country-region") ||
    request.headers.get("cf-region") ||
    ""
  ).trim();
  const city = (
    request.headers.get("x-vercel-ip-city") ||
    request.headers.get("cf-ipcity") ||
    ""
  ).trim();
  return {
    country: country === "XX" ? "" : country,
    region,
    city: city ? decodeURIComponent(city) : "",
  };
}

export function normalizePath(path: string) {
  const raw = (path || "/").split("?")[0].split("#")[0].trim() || "/";
  if (!raw.startsWith("/")) return `/${raw}`.slice(0, 300);
  return raw.slice(0, 300);
}

export function classifyPath(path: string): {
  channel: PageViewChannel;
  kind: string;
  slug: string;
} {
  const clean = normalizePath(path);
  if (clean.startsWith("/admin")) {
    return { channel: "admin", kind: "admin", slug: "" };
  }
  if (clean.startsWith("/portal")) {
    return { channel: "portal", kind: "portal", slug: "" };
  }
  if (
    clean.startsWith("/login") ||
    clean.startsWith("/register") ||
    clean.startsWith("/forgot-password") ||
    clean.startsWith("/reset-password") ||
    clean.startsWith("/verify-email")
  ) {
    return { channel: "auth", kind: "auth", slug: "" };
  }
  if (clean === "/blog") {
    return { channel: "infotainment", kind: "stories", slug: "" };
  }
  if (clean.startsWith("/blog/")) {
    return {
      channel: "infotainment",
      kind: "story",
      slug: clean.slice("/blog/".length),
    };
  }
  if (clean.startsWith("/faq")) {
    return { channel: "infotainment", kind: "faq", slug: "" };
  }
  if (
    clean.startsWith("/about") ||
    clean.startsWith("/how-it-works") ||
    clean.startsWith("/house-hunting")
  ) {
    return { channel: "infotainment", kind: "guide", slug: clean };
  }
  if (clean.startsWith("/listings")) {
    return {
      channel: "marketplace",
      kind: clean === "/listings" ? "listings" : "listing",
      slug: clean.startsWith("/listings/") ? clean.slice("/listings/".length) : "",
    };
  }
  if (clean.startsWith("/stays")) {
    return {
      channel: "stays",
      kind: clean === "/stays" ? "stays" : "stay",
      slug: clean.startsWith("/stays/") ? clean.slice("/stays/".length) : "",
    };
  }
  return { channel: "marketing", kind: "page", slug: clean };
}

export function rangeStart(range: string) {
  const now = Date.now();
  if (range === "7d") return new Date(now - 7 * 24 * 60 * 60 * 1000);
  if (range === "30d") return new Date(now - 30 * 24 * 60 * 60 * 1000);
  if (range === "90d") return new Date(now - 90 * 24 * 60 * 60 * 1000);
  return new Date(now - 24 * 60 * 60 * 1000);
}

export function ageBand(dateOfBirth: string) {
  const parsed = new Date(dateOfBirth);
  if (Number.isNaN(parsed.getTime())) return "Unknown";
  const age = Math.floor(
    (Date.now() - parsed.getTime()) / (365.25 * 24 * 60 * 60 * 1000)
  );
  if (age < 18) return "Under 18";
  if (age <= 24) return "18–24";
  if (age <= 34) return "25–34";
  if (age <= 44) return "35–44";
  if (age <= 54) return "45–54";
  return "55+";
}

export function normalizeGender(value: string) {
  const gender = value.trim().toLowerCase();
  if (!gender) return "Unknown";
  if (gender.startsWith("f")) return "Female";
  if (gender.startsWith("m")) return "Male";
  return "Other";
}

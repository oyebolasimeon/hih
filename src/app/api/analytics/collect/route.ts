import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { rateLimit } from "@/lib/redis";
import {
  SESSION_COOKIE,
  SESSION_IDLE_MS,
  classifyPath,
  clientIp,
  geoFromHeaders,
  isBotUserAgent,
  normalizePath,
  parseUserAgent,
} from "@/lib/visit-analytics";
import { PageView } from "@/models/PageView";
import { VisitSession } from "@/models/VisitSession";

export async function POST(request: Request) {
  const ua = request.headers.get("user-agent") || "";
  if (isBotUserAgent(ua)) {
    return NextResponse.json({ ok: true, skipped: "bot" });
  }

  const ip = clientIp(request) || "unknown";
  const allowed = await rateLimit(`analytics:${ip}`, 120, 60).catch(() => true);
  if (!allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const raw = await request.text().catch(() => "");
  let body: {
    type?: string;
    path?: string;
    title?: string;
    referrer?: string;
    language?: string;
    screen?: string;
  } = {};
  if (raw) {
    try {
      body = JSON.parse(raw) as typeof body;
    } catch {
      body = {};
    }
  }

  const path = normalizePath(body.path || "/");
  if (path.startsWith("/api/")) {
    return NextResponse.json({ ok: true, skipped: "api" });
  }

  await connectDB();
  const sessionAuth = await auth();
  const cookieHeader = request.headers.get("cookie") || "";
  const existingKey =
    cookieHeader
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
      ?.slice(SESSION_COOKIE.length + 1) || "";

  const now = new Date();
  const parsed = parseUserAgent(ua);
  const geo = geoFromHeaders(request);
  let session = existingKey
    ? await VisitSession.findOne({ sessionKey: existingKey })
    : null;

  const idle =
    session && now.getTime() - new Date(session.lastSeenAt).getTime() > SESSION_IDLE_MS;
  if (!session || idle) {
    session = await VisitSession.create({
      sessionKey: randomBytes(16).toString("hex"),
      startedAt: now,
      lastSeenAt: now,
      landingPath: path,
      currentPath: path,
      referrer: String(body.referrer || "").slice(0, 400),
      pageViews: 0,
    });
  }

  const classified = classifyPath(path);
  const isPageView = body.type !== "heartbeat" && body.type !== "presence";

  session.lastSeenAt = now;
  session.currentPath = path;
  session.ip = ip;
  session.userAgent = ua.slice(0, 400);
  session.device = parsed.device;
  session.browser = parsed.browser;
  session.os = parsed.os;
  session.country = geo.country || session.country;
  session.region = geo.region || session.region;
  session.city = geo.city || session.city;
  session.language = String(body.language || session.language || "").slice(0, 40);
  session.screen = String(body.screen || session.screen || "").slice(0, 40);
  if (sessionAuth?.user?.id) {
    session.userId = sessionAuth.user.id;
    session.userEmail = sessionAuth.user.email || "";
    session.userName = sessionAuth.user.name || "";
    session.authenticated = true;
  }
  if (isPageView) session.pageViews = (session.pageViews || 0) + 1;
  await session.save();

  if (isPageView) {
    await PageView.create({
      sessionKey: session.sessionKey,
      userId: session.userId || null,
      path,
      title: String(body.title || "").slice(0, 200),
      referrer: String(body.referrer || "").slice(0, 400),
      channel: classified.channel,
      kind: classified.kind,
      slug: classified.slug,
    });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, session.sessionKey, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}

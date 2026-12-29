import { NextResponse } from "next/server";
import { assertAdmin } from "@/lib/api-auth";
import { csvEscape } from "@/lib/admin-reporting";
import { rangeStart } from "@/lib/visit-analytics";
import { hasPermission } from "@/lib/rbac";
import { connectDB } from "@/lib/db";
import { PageView } from "@/models/PageView";
import { User } from "@/models/User";
import { VisitSession } from "@/models/VisitSession";

export async function GET(request: Request) {
  const { user, response } = await assertAdmin();
  if (response) return response;
  if (
    !hasPermission(user?.permissions, "users:read") &&
    !hasPermission(user?.permissions, "audit:read")
  ) {
    return NextResponse.json(
      { error: "You do not have permission for this action." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind") || "sessions";
  const range = searchParams.get("range") || "24h";
  const since = rangeStart(range);
  await connectDB();

  let filename = "sessions.csv";
  let header: string[] = [];
  let lines: string[] = [];

  if (kind === "pageviews") {
    filename = "pageviews.csv";
    header = ["createdAt", "path", "title", "channel", "kind", "sessionKey", "referrer"];
    const rows = await PageView.find({ createdAt: { $gte: since } })
      .sort({ createdAt: -1 })
      .limit(5000)
      .lean();
    lines = rows.map((row) =>
      [
        row.createdAt?.toISOString?.() || row.createdAt,
        row.path,
        row.title,
        row.channel,
        row.kind,
        row.sessionKey,
        row.referrer,
      ]
        .map(csvEscape)
        .join(",")
    );
  } else if (kind === "users") {
    filename = "users.csv";
    header = [
      "createdAt",
      "name",
      "email",
      "emailVerified",
      "phoneVerified",
      "google",
    ];
    const rows = await User.find()
      .sort({ createdAt: -1 })
      .limit(5000)
      .select("name email emailVerified phoneVerified googleId createdAt")
      .lean();
    lines = rows.map((row) =>
      [
        row.createdAt?.toISOString?.() || row.createdAt,
        row.name,
        row.email,
        row.emailVerified !== false,
        !!row.phoneVerified,
        !!row.googleId,
      ]
        .map(csvEscape)
        .join(",")
    );
  } else {
    header = [
      "startedAt",
      "lastSeenAt",
      "userName",
      "userEmail",
      "landingPath",
      "currentPath",
      "device",
      "browser",
      "os",
      "country",
      "city",
      "pageViews",
      "authenticated",
    ];
    const rows = await VisitSession.find({ lastSeenAt: { $gte: since } })
      .sort({ lastSeenAt: -1 })
      .limit(5000)
      .lean();
    lines = rows.map((row) =>
      [
        row.startedAt?.toISOString?.() || row.startedAt,
        row.lastSeenAt?.toISOString?.() || row.lastSeenAt,
        row.userName,
        row.userEmail,
        row.landingPath,
        row.currentPath,
        row.device,
        row.browser,
        row.os,
        row.country,
        row.city,
        row.pageViews,
        row.authenticated,
      ]
        .map(csvEscape)
        .join(",")
    );
  }

  const csv = [header.join(","), ...lines].join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}

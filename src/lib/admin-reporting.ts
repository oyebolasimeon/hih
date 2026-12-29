import { connectDB } from "@/lib/db";
import {
  LIVE_WINDOW_MS,
  ageBand,
  normalizeGender,
  rangeStart,
} from "@/lib/visit-analytics";
import { AuditLog } from "@/models/AuditLog";
import { BlogPost } from "@/models/BlogPost";
import { FaqItem } from "@/models/FaqItem";
import { KycSubmission } from "@/models/KycSubmission";
import { Listing } from "@/models/Listing";
import { PageView } from "@/models/PageView";
import { Payment } from "@/models/Payment";
import { Profile } from "@/models/Profile";
import { StayBooking } from "@/models/StayBooking";
import { StayProperty } from "@/models/StayProperty";
import { User } from "@/models/User";
import { VisitSession } from "@/models/VisitSession";
import { WaitlistSignup } from "@/models/WaitlistSignup";

type CountRow = { label: string; count: number };

function toRows(
  rows: { _id: string | null; count: number }[],
  fallback = "Unknown"
): CountRow[] {
  return rows
    .map((row) => ({
      label: row._id && String(row._id).trim() ? String(row._id) : fallback,
      count: row.count,
    }))
    .sort((a, b) => b.count - a.count);
}

function identityValue(
  identity: Record<string, unknown> | undefined,
  keys: string[]
) {
  if (!identity) return "";
  for (const key of keys) {
    const value = identity[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

export async function buildAdminReport(range: string) {
  await connectDB();
  const since = rangeStart(range);
  const liveSince = new Date(Date.now() - LIVE_WINDOW_MS);
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [
    totalUsers,
    newUsers,
    verifiedEmails,
    verifiedPhones,
    googleUsers,
    profileTypes,
    profileStatuses,
    themes,
    waitlistTotal,
    waitlistInterest,
    listingStates,
    stayStates,
    studentInstitutions,
    kycApproved,
    liveSessions,
    sessionsInRange,
    pageViewsInRange,
    uniqueSessions,
    deviceRows,
    browserRows,
    osRows,
    countryRows,
    channelRows,
    topPages,
    topStories,
    infotainmentViews,
    signupSeries,
    pageViewSeries,
    recentSessions,
    recentSignups,
    listingsTotal,
    listingsVerified,
    staysPublished,
    stayBookings,
    paymentsCompleted,
    kycPending,
    blogPublished,
    faqPublished,
    auditDay,
    publishedStoryDocs,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ createdAt: { $gte: since } }),
    User.countDocuments({ emailVerified: { $ne: false } }),
    User.countDocuments({ phoneVerified: true }),
    User.countDocuments({ googleId: { $nin: ["", null] } }),
    Profile.aggregate([{ $group: { _id: "$type", count: { $sum: 1 } } }]),
    Profile.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    User.aggregate([{ $group: { _id: "$theme", count: { $sum: 1 } } }]),
    WaitlistSignup.countDocuments(),
    WaitlistSignup.aggregate([
      { $group: { _id: "$interest", count: { $sum: 1 } } },
    ]),
    Listing.aggregate([
      { $group: { _id: "$address.state", count: { $sum: 1 } } },
    ]),
    StayProperty.aggregate([
      { $group: { _id: "$location.state", count: { $sum: 1 } } },
    ]),
    Profile.aggregate([
      { $match: { type: "student", "studentFields.institution": { $nin: ["", null] } } },
      { $group: { _id: "$studentFields.institution", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 8 },
    ]),
    KycSubmission.find({ status: "approved" })
      .select("userId checks.identity")
      .lean(),
    VisitSession.find({ lastSeenAt: { $gte: liveSince } })
      .sort({ lastSeenAt: -1 })
      .limit(40)
      .lean(),
    VisitSession.countDocuments({ lastSeenAt: { $gte: since } }),
    PageView.countDocuments({ createdAt: { $gte: since } }),
    PageView.distinct("sessionKey", { createdAt: { $gte: since } }),
    VisitSession.aggregate([
      { $match: { lastSeenAt: { $gte: since } } },
      { $group: { _id: "$device", count: { $sum: 1 } } },
    ]),
    VisitSession.aggregate([
      { $match: { lastSeenAt: { $gte: since } } },
      { $group: { _id: "$browser", count: { $sum: 1 } } },
    ]),
    VisitSession.aggregate([
      { $match: { lastSeenAt: { $gte: since } } },
      { $group: { _id: "$os", count: { $sum: 1 } } },
    ]),
    VisitSession.aggregate([
      { $match: { lastSeenAt: { $gte: since } } },
      { $group: { _id: "$country", count: { $sum: 1 } } },
    ]),
    PageView.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: "$channel", count: { $sum: 1 } } },
    ]),
    PageView.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: "$path", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 12 },
    ]),
    PageView.aggregate([
      {
        $match: {
          createdAt: { $gte: since },
          channel: "infotainment",
          kind: "story",
        },
      },
      { $group: { _id: "$slug", count: { $sum: 1 }, title: { $last: "$title" } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]),
    PageView.countDocuments({
      createdAt: { $gte: since },
      channel: "infotainment",
    }),
    User.aggregate([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d", date: "$createdAt" },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    PageView.aggregate([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d", date: "$createdAt" },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    VisitSession.find({ lastSeenAt: { $gte: since } })
      .sort({ lastSeenAt: -1 })
      .limit(50)
      .lean(),
    User.find()
      .sort({ createdAt: -1 })
      .limit(12)
      .select("name email emailVerified phoneVerified createdAt googleId")
      .lean(),
    Listing.countDocuments(),
    Listing.countDocuments({ verificationStatus: "verified" }),
    StayProperty.countDocuments({ status: "published" }),
    StayBooking.countDocuments(),
    Payment.countDocuments({ status: "successful" }),
    KycSubmission.countDocuments({ status: { $in: ["pending", "draft"] } }),
    BlogPost.countDocuments({ status: "published" }),
    FaqItem.countDocuments({ published: true }),
    AuditLog.countDocuments({ createdAt: { $gte: dayAgo } }),
    BlogPost.find({ status: "published" }).select("slug title").lean(),
  ]);
  const storyTitles = new Map(
    publishedStoryDocs.map((post: { slug: string; title: string }) => [
      post.slug,
      post.title,
    ])
  );

  const genderMap = new Map<string, number>();
  const ageMap = new Map<string, number>();
  const seenUsers = new Set<string>();
  for (const submission of kycApproved) {
    const userKey = String(submission.userId);
    if (seenUsers.has(userKey)) continue;
    seenUsers.add(userKey);
    const identities = (submission.checks || [])
      .map((check: { identity?: Record<string, unknown> }) => check.identity)
      .filter(Boolean) as Record<string, unknown>[];
    const genderRaw = identities
      .map((identity) => identityValue(identity, ["gender", "sex"]))
      .find(Boolean);
    const dobRaw = identities
      .map((identity) =>
        identityValue(identity, ["dateOfBirth", "birthdate", "dob"])
      )
      .find(Boolean);
    const gender = normalizeGender(genderRaw || "");
    const age = dobRaw ? ageBand(dobRaw) : "Unknown";
    genderMap.set(gender, (genderMap.get(gender) || 0) + 1);
    ageMap.set(age, (ageMap.get(age) || 0) + 1);
  }

  const liveNow = liveSessions.length;
  const authenticatedLive = liveSessions.filter((s) => s.authenticated).length;

  return {
    generatedAt: new Date().toISOString(),
    range,
    live: {
      online: liveNow,
      authenticated: authenticatedLive,
      guests: liveNow - authenticatedLive,
      sessions: liveSessions.map((session) => ({
        id: session.sessionKey,
        userName: session.userName || (session.authenticated ? "Signed in" : "Guest"),
        userEmail: session.userEmail || "",
        path: session.currentPath,
        device: session.device,
        browser: session.browser,
        os: session.os,
        country: session.country || "—",
        city: session.city || "",
        lastSeenAt: session.lastSeenAt,
        pageViews: session.pageViews,
      })),
    },
    overview: {
      totalUsers,
      newUsers,
      sessions: sessionsInRange,
      uniqueVisitors: uniqueSessions.length,
      pageViews: pageViewsInRange,
      infotainmentViews,
      liveNow,
    },
    demographics: {
      verifiedEmails,
      verifiedPhones,
      googleUsers,
      passwordUsers: Math.max(totalUsers - googleUsers, 0),
      profileTypes: toRows(profileTypes, "No profile"),
      profileStatuses: toRows(profileStatuses),
      themes: toRows(themes),
      waitlistTotal,
      waitlistInterest: toRows(waitlistInterest),
      listingStates: toRows(listingStates, "Unspecified"),
      stayStates: toRows(stayStates, "Unspecified"),
      studentInstitutions: toRows(studentInstitutions),
      gender: [...genderMap.entries()]
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count),
      ageBands: [...ageMap.entries()]
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count),
      kycIdentitySample: seenUsers.size,
    },
    infotainment: {
      views: infotainmentViews,
      publishedStories: blogPublished,
      publishedFaqs: faqPublished,
      topStories: topStories.map(
        (row: { _id: string; count: number; title?: string }) => ({
          slug: row._id,
          title: storyTitles.get(row._id) || row.title || row._id,
          count: row.count,
        })
      ),
      channels: toRows(channelRows),
    },
    sessions: {
      total: sessionsInRange,
      devices: toRows(deviceRows),
      browsers: toRows(browserRows),
      systems: toRows(osRows),
      countries: toRows(countryRows, "Unknown"),
      recent: recentSessions.map((session) => ({
        id: session.sessionKey,
        userName: session.userName || (session.authenticated ? "Signed in" : "Guest"),
        userEmail: session.userEmail || "",
        landingPath: session.landingPath,
        currentPath: session.currentPath,
        device: session.device,
        browser: session.browser,
        os: session.os,
        country: session.country || "—",
        city: session.city || "",
        pageViews: session.pageViews,
        startedAt: session.startedAt,
        lastSeenAt: session.lastSeenAt,
        authenticated: session.authenticated,
      })),
    },
    records: {
      listingsTotal,
      listingsVerified,
      staysPublished,
      stayBookings,
      paymentsCompleted,
      kycPending,
      blogPublished,
      faqPublished,
      waitlistTotal,
      auditDay,
      topPages: toRows(topPages),
      signupSeries: signupSeries.map((row: { _id: string; count: number }) => ({
        date: row._id,
        count: row.count,
      })),
      pageViewSeries: pageViewSeries.map(
        (row: { _id: string; count: number }) => ({
          date: row._id,
          count: row.count,
        })
      ),
      recentSignups: recentSignups.map((user) => ({
        id: String(user._id),
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified !== false,
        phoneVerified: !!user.phoneVerified,
        google: !!user.googleId,
        createdAt: user.createdAt,
      })),
    },
  };
}

export function csvEscape(value: unknown) {
  const text = value == null ? "" : String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

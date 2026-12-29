import { randomBytes } from "crypto";
import { connectDB } from "@/lib/db";
import { sendBrandedMail } from "@/lib/mail";
import { escapeHtml } from "@/lib/email-templates";
import { CsatInvite } from "@/models/CsatInvite";
import { CsatResponse } from "@/models/CsatResponse";
import {
  CsatSurvey,
  type CsatAudience,
  type CsatTrigger,
  type ICsatSurvey,
} from "@/models/CsatSurvey";
import { Lease } from "@/models/Lease";
import { Listing } from "@/models/Listing";
import { Profile } from "@/models/Profile";
import { Review } from "@/models/Review";
import { StayBooking } from "@/models/StayBooking";
import { StayMember } from "@/models/StayMember";
import { StayProperty } from "@/models/StayProperty";
import { StayReview } from "@/models/StayReview";
import { User } from "@/models/User";

const DEFAULT_SURVEYS: Array<Partial<ICsatSurvey> & { key: string }> = [
  {
    key: "signup",
    title: "Welcome feedback",
    question: "How satisfied are you with signing up for House In Hands?",
    trigger: "signup",
    audience: "all",
    channels: ["in_app", "email"],
    timing: "instant",
    oneTime: true,
    builtIn: true,
  },
  {
    key: "first-listing",
    title: "First property upload",
    question: "How satisfied are you with uploading your first property?",
    trigger: "first_listing",
    audience: "all",
    channels: ["in_app", "email"],
    timing: "instant",
    oneTime: true,
    builtIn: true,
  },
  {
    key: "first-occupancy-tenant",
    title: "First occupancy · tenant",
    question: "How satisfied are you with moving in through House In Hands?",
    trigger: "first_occupancy_tenant",
    audience: "all",
    channels: ["in_app", "email"],
    timing: "instant",
    oneTime: true,
    builtIn: true,
  },
  {
    key: "first-occupancy-landlord",
    title: "First occupancy · landlord",
    question: "How satisfied are you with your first occupied property?",
    trigger: "first_occupancy_landlord",
    audience: "all",
    channels: ["in_app", "email"],
    timing: "instant",
    oneTime: true,
    builtIn: true,
  },
  {
    key: "first-occupancy-stay-host",
    title: "First occupancy · hotel / shortlet",
    question: "How satisfied are you with your first stay occupancy?",
    trigger: "first_occupancy_stay_host",
    audience: "stay_host",
    channels: ["in_app", "email"],
    timing: "instant",
    oneTime: true,
    builtIn: true,
  },
  {
    key: "first-occupancy-stay-guest",
    title: "First occupancy · occupant",
    question: "How satisfied are you with your first stay on House In Hands?",
    trigger: "first_occupancy_stay_guest",
    audience: "stay_guest",
    channels: ["in_app", "email"],
    timing: "instant",
    oneTime: true,
    builtIn: true,
  },
  {
    key: "app-experience",
    title: "App review and experience",
    question: "How satisfied are you with the House In Hands app experience?",
    trigger: "app_experience",
    audience: "all",
    channels: ["in_app", "email"],
    timing: "delay",
    delayMinutes: 60,
    oneTime: true,
    builtIn: true,
  },
];

function appUrl() {
  return (process.env.AUTH_URL || "http://localhost:3000").replace(/\/$/, "");
}

export async function ensureDefaultCsatSurveys() {
  await connectDB();
  for (const survey of DEFAULT_SURVEYS) {
    await CsatSurvey.updateOne(
      { key: survey.key },
      {
        $setOnInsert: {
          followUpPrompt: "What should we improve?",
          delayMinutes: survey.delayMinutes || 0,
          durationDays: 14,
          active: true,
          ...survey,
        },
      },
      { upsert: true }
    );
  }
}

async function userMatchesAudience(userId: string, audience: CsatAudience) {
  if (audience === "all") return true;
  if (audience === "stay_host") {
    return Boolean(await StayMember.exists({ userId, status: "active" }));
  }
  if (audience === "stay_guest") return true;
  return Boolean(await Profile.exists({ userId, type: audience }));
}

function surveyIsLive(survey: ICsatSurvey, now = new Date()) {
  if (!survey.active) return false;
  if (survey.startsAt && survey.startsAt > now) return false;
  if (survey.endsAt && survey.endsAt < now) return false;
  return true;
}

async function sendCsatEmail(inviteId: string) {
  const invite = await CsatInvite.findById(inviteId);
  if (!invite || invite.emailSentAt) return;
  const [survey, user] = await Promise.all([
    CsatSurvey.findById(invite.surveyId).lean(),
    User.findById(invite.userId).select("email name emailNotifications").lean(),
  ]);
  if (!survey || !user?.email || user.emailNotifications === false) return;

  const link = `${appUrl()}/csat/${invite.token}`;
  const scoreLinks = [1, 2, 3, 4, 5]
    .map(
      (score) =>
        `<a href="${link}?score=${score}" style="display:inline-block;margin:0 6px 8px 0;padding:10px 14px;border-radius:8px;background:#0b1f3a;color:#f4e9d8;text-decoration:none;font-weight:600;">${score}</a>`
    )
    .join("");

  await sendBrandedMail({
    to: user.email,
    subject: survey.title,
    htmlBody: `
      <p>Hello ${escapeHtml(user.name || "there")},</p>
      <p>${escapeHtml(survey.question)}</p>
      <p>Tap a score from 1 (poor) to 5 (excellent):</p>
      <p>${scoreLinks}</p>
      <p><a href="${link}">Open the feedback form</a></p>
    `,
  });
  invite.emailSentAt = new Date();
  await invite.save();
}

export async function triggerCsat(input: {
  userId: string;
  trigger: CsatTrigger;
  context?: Record<string, string>;
}) {
  if (!input.userId) return;
  await ensureDefaultCsatSurveys();
  const now = new Date();
  const surveys = await CsatSurvey.find({
    trigger: input.trigger,
    active: true,
  });

  for (const survey of surveys) {
    if (!surveyIsLive(survey, now)) continue;
    if (!(await userMatchesAudience(input.userId, survey.audience))) continue;

    const openInvite = await CsatInvite.findOne({
      surveyId: survey._id,
      userId: input.userId,
      status: { $in: ["pending", "shown"] },
    });
    if (openInvite) continue;

    if (survey.oneTime || survey.timing === "one_time") {
      const existing = await CsatInvite.findOne({
        surveyId: survey._id,
        userId: input.userId,
      });
      if (existing) continue;
    }

    const delayMinutes =
      survey.timing === "delay" ? survey.delayMinutes || 0 : 0;
    const availableAt = new Date(now.getTime() + delayMinutes * 60 * 1000);
    const expiresAt = new Date(
      availableAt.getTime() + (survey.durationDays || 14) * 24 * 60 * 60 * 1000
    );

    const invite = await CsatInvite.create({
      surveyId: survey._id,
      userId: input.userId,
      trigger: survey.trigger,
      token: randomBytes(24).toString("hex"),
      status: "pending",
      context: input.context || {},
      availableAt,
      expiresAt,
    });

    if (survey.channels?.includes("email") && delayMinutes === 0) {
      try {
        await sendCsatEmail(String(invite._id));
      } catch (err) {
        console.error("CSAT email failed:", err);
      }
    }
  }
}

export async function triggerCsatSafe(
  input: Parameters<typeof triggerCsat>[0]
) {
  try {
    await triggerCsat(input);
  } catch (err) {
    console.error("CSAT trigger failed:", err);
  }
}

export async function maybeTriggerLifecycleCsats(userId: string) {
  await ensureDefaultCsatSurveys();
  const user = await User.findById(userId).select("createdAt").lean();
  if (!user) return;

  await triggerCsat({ userId, trigger: "signup" });

  const ageMs = Date.now() - new Date(user.createdAt).getTime();
  const [listingReviews, stayReviews] = await Promise.all([
    Review.countDocuments({ reviewerUserId: userId }),
    StayReview.countDocuments({ guestUserId: userId }),
  ]);
  if (listingReviews + stayReviews > 0 || ageMs >= 24 * 60 * 60 * 1000) {
    await triggerCsat({ userId, trigger: "app_experience" });
  }

  await triggerCsat({ userId, trigger: "custom" });
}

const OCCUPIED_STAY_STATUSES = ["confirmed", "checked_in", "checked_out"] as const;

export async function maybeTriggerFirstListingCsat(userId: string) {
  try {
    const [listings, stays] = await Promise.all([
      Listing.countDocuments({ ownerUserId: userId }),
      StayProperty.countDocuments({ ownerUserId: userId }),
    ]);
    if (listings + stays === 1) {
      await triggerCsatSafe({
        userId,
        trigger: "first_listing",
        context: { source: listings === 1 ? "listing" : "stay" },
      });
    }
  } catch (err) {
    console.error("CSAT first listing check failed:", err);
  }
}

export async function maybeTriggerLeaseOccupancyCsat(input: {
  tenantUserId?: string | null;
  landlordUserId?: string | null;
  tenantProfileId?: string;
  landlordProfileId?: string;
}) {
  try {
  if (input.tenantUserId && input.tenantProfileId) {
    const tenantCount = await Lease.countDocuments({
      tenantProfileId: input.tenantProfileId,
      status: { $in: ["active", "terminated", "expired"] },
    });
    if (tenantCount === 1) {
      await triggerCsatSafe({
        userId: input.tenantUserId,
        trigger: "first_occupancy_tenant",
      });
    }
  }
  if (input.landlordUserId && input.landlordProfileId) {
    const landlordCount = await Lease.countDocuments({
      landlordProfileId: input.landlordProfileId,
      status: { $in: ["active", "terminated", "expired"] },
    });
    if (landlordCount === 1) {
      await triggerCsatSafe({
        userId: input.landlordUserId,
        trigger: "first_occupancy_landlord",
      });
    }
  }
  } catch (err) {
    console.error("CSAT lease occupancy check failed:", err);
  }
}

export async function maybeTriggerStayOccupancyCsat(input: {
  guestUserId?: string | null;
  ownerUserId?: string | null;
  propertyId?: string | null;
}) {
  try {
  if (input.guestUserId) {
    const guestCount = await StayBooking.countDocuments({
      guestUserId: input.guestUserId,
      status: { $in: OCCUPIED_STAY_STATUSES },
    });
    if (guestCount === 1) {
      await triggerCsatSafe({
        userId: input.guestUserId,
        trigger: "first_occupancy_stay_guest",
      });
    }
  }
  if (input.ownerUserId) {
    const propertyIds = (
      await StayProperty.find({ ownerUserId: input.ownerUserId })
        .select("_id")
        .lean()
    ).map((p) => p._id);
    const hostCount = await StayBooking.countDocuments({
      propertyId: { $in: propertyIds },
      status: { $in: OCCUPIED_STAY_STATUSES },
    });
    if (hostCount === 1) {
      await triggerCsatSafe({
        userId: input.ownerUserId,
        trigger: "first_occupancy_stay_host",
      });
    }
  }
  } catch (err) {
    console.error("CSAT stay occupancy check failed:", err);
  }
}

export async function getPendingCsatForUser(userId: string) {
  await maybeTriggerLifecycleCsats(userId);
  const now = new Date();
  await CsatInvite.updateMany(
    {
      userId,
      status: { $in: ["pending", "shown"] },
      expiresAt: { $lt: now },
    },
    { $set: { status: "expired" } }
  );

  const invite = await CsatInvite.findOne({
    userId,
    status: { $in: ["pending", "shown"] },
    availableAt: { $lte: now },
    expiresAt: { $gte: now },
  }).sort({ availableAt: 1 });

  if (!invite) return null;
  const survey = await CsatSurvey.findById(invite.surveyId).lean();
  if (!survey || !survey.channels?.includes("in_app") || !surveyIsLive(survey, now)) {
    return null;
  }

  if (survey.channels.includes("email") && !invite.emailSentAt) {
    try {
      await sendCsatEmail(String(invite._id));
    } catch (err) {
      console.error("CSAT delayed email failed:", err);
    }
  }

  if (invite.status === "pending") {
    invite.status = "shown";
    invite.shownAt = now;
    await invite.save();
  }

  return {
    inviteId: String(invite._id),
    token: invite.token,
    title: survey.title,
    question: survey.question,
    followUpPrompt: survey.followUpPrompt,
  };
}

export async function submitCsatByToken(input: {
  token: string;
  score: number;
  comment?: string;
  channel: "in_app" | "email";
  userId?: string;
}) {
  await connectDB();
  const invite = await CsatInvite.findOne({ token: input.token });
  if (!invite) return { ok: false as const, error: "This feedback link is invalid." };
  if (input.userId && String(invite.userId) !== input.userId) {
    return { ok: false as const, error: "This feedback link belongs to another account." };
  }
  if (invite.status === "completed") {
    return { ok: false as const, error: "Feedback already submitted." };
  }
  if (invite.expiresAt < new Date()) {
    invite.status = "expired";
    await invite.save();
    return { ok: false as const, error: "This feedback request has expired." };
  }

  await CsatResponse.create({
    surveyId: invite.surveyId,
    inviteId: invite._id,
    userId: invite.userId,
    score: input.score,
    comment: input.comment || "",
    channel: input.channel,
  });
  invite.status = "completed";
  invite.completedAt = new Date();
  await invite.save();
  return { ok: true as const };
}

export async function dismissCsatInvite(userId: string, inviteId: string) {
  const invite = await CsatInvite.findOne({ _id: inviteId, userId });
  if (!invite || invite.status === "completed") return false;
  invite.status = "dismissed";
  await invite.save();
  return true;
}

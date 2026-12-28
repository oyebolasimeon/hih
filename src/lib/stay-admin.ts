import mongoose from "mongoose";
import { notifyUser } from "@/lib/profile-context";
import { StayBooking } from "@/models/StayBooking";
import { StayMember } from "@/models/StayMember";
import { StayProperty } from "@/models/StayProperty";
import { User } from "@/models/User";

export const STAY_PUBLIC_FILTER = {
  status: "published" as const,
  unavailable: { $ne: true },
};

export function isStayPubliclyListed(property: {
  status?: string;
  unavailable?: boolean;
}) {
  return property.status === "published" && !property.unavailable;
}

export async function staySalesSummary(propertyIds: mongoose.Types.ObjectId[]) {
  if (!propertyIds.length) {
    return {
      bookings: 0,
      salesTotal: 0,
      netTotal: 0,
      feeTotal: 0,
      cautionTotal: 0,
    };
  }
  const rows = await StayBooking.aggregate<{
    bookings: number;
    salesTotal: number;
    netTotal: number;
    feeTotal: number;
    cautionTotal: number;
  }>([
    {
      $match: {
        propertyId: { $in: propertyIds },
        status: { $in: ["confirmed", "checked_in", "checked_out"] },
      },
    },
    {
      $group: {
        _id: null,
        bookings: { $sum: 1 },
        salesTotal: { $sum: "$grossAmount" },
        netTotal: { $sum: "$netAmount" },
        feeTotal: { $sum: "$platformFeeAmount" },
        cautionTotal: { $sum: "$cautionFee" },
      },
    },
  ]);
  return (
    rows[0] || {
      bookings: 0,
      salesTotal: 0,
      netTotal: 0,
      feeTotal: 0,
      cautionTotal: 0,
    }
  );
}

export async function businessStayFilter(property: {
  _id: mongoose.Types.ObjectId;
  parentId?: mongoose.Types.ObjectId;
  ownerProfileId: mongoose.Types.ObjectId;
}) {
  const rootId = property.parentId || property._id;
  return {
    ownerProfileId: property.ownerProfileId,
    $or: [{ _id: rootId }, { parentId: rootId }],
  };
}

export async function businessEmailsForStay(property: {
  _id: mongoose.Types.ObjectId;
  parentId?: mongoose.Types.ObjectId;
  ownerUserId: mongoose.Types.ObjectId;
  ownerProfileId: mongoose.Types.ObjectId;
}) {
  const owner = await User.findById(property.ownerUserId).select("email name").lean();
  const filter = await businessStayFilter(property);
  const stays = await StayProperty.find(filter).select("_id").lean();
  const members = await StayMember.find({
    propertyId: { $in: stays.map((row) => row._id) },
    status: "active",
  })
    .select("email userId")
    .lean();
  const emails = new Set<string>();
  if (owner?.email) emails.add(owner.email.toLowerCase());
  for (const member of members) {
    if (member.email) emails.add(member.email.toLowerCase());
  }
  return {
    owner,
    emails: [...emails],
    stayIds: stays.map((row) => row._id),
  };
}

export async function notifyStayBusiness(input: {
  property: {
    _id: mongoose.Types.ObjectId;
    parentId?: mongoose.Types.ObjectId;
    ownerUserId: mongoose.Types.ObjectId;
    ownerProfileId: mongoose.Types.ObjectId;
    name: string;
  };
  type: string;
  title: string;
  body: string;
  subject: string;
}) {
  const { owner, emails } = await businessEmailsForStay(input.property);
  const users = await User.find({ email: { $in: emails } }).select("_id email").lean();
  const notified = new Set<string>();
  for (const user of users) {
    notified.add(String(user._id));
    await notifyUser({
      userId: String(user._id),
      type: input.type,
      title: input.title,
      body: input.body,
      link: "/portal/stays",
      email: { to: user.email, subject: input.subject },
    });
  }
  if (owner && !notified.has(String(input.property.ownerUserId))) {
    await notifyUser({
      userId: String(input.property.ownerUserId),
      type: input.type,
      title: input.title,
      body: input.body,
      link: "/portal/stays",
      email: owner.email ? { to: owner.email, subject: input.subject } : undefined,
    });
  }
}

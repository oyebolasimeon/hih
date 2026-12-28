import { NextResponse } from "next/server";
import { z } from "zod";
import mongoose from "mongoose";
import { assertAdmin } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { actorFromUser, writeAudit } from "@/lib/audit";
import { notifyUser, getActiveProfile } from "@/lib/profile-context";
import { creditStayWalletBalance } from "@/lib/stay-wallet";
import { User } from "@/models/User";
import { StayBooking } from "@/models/StayBooking";
import { StayProperty } from "@/models/StayProperty";

const schema = z.object({
  email: z.string().trim().email().optional(),
  userId: z.string().min(1).optional(),
  amount: z.number().positive().max(50_000_000),
  reason: z.string().trim().min(4).max(2000),
  bookingId: z.string().optional(),
  propertyId: z.string().optional(),
});

export async function POST(req: Request) {
  const { user, response } = await assertAdmin("stays:write");
  if (response || !user) return response!;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success || (!parsed.data.email && !parsed.data.userId)) {
    return NextResponse.json({ error: "Guest email, amount, and reason are required." }, { status: 400 });
  }

  await connectDB();
  const target = parsed.data.userId
    ? await User.findById(parsed.data.userId)
    : await User.findOne({ email: parsed.data.email!.toLowerCase() });
  if (!target) {
    return NextResponse.json({ error: "No House In Hands user exists with that email." }, { status: 404 });
  }

  const { profile } = await getActiveProfile(String(target._id));
  if (!profile) {
    return NextResponse.json({ error: "That user needs a profile before a wallet credit." }, { status: 409 });
  }

  let propertyName = "";
  if (parsed.data.bookingId && mongoose.Types.ObjectId.isValid(parsed.data.bookingId)) {
    const booking = await StayBooking.findById(parsed.data.bookingId).select("propertyName guestUserId");
    if (booking) propertyName = booking.propertyName;
  } else if (parsed.data.propertyId && mongoose.Types.ObjectId.isValid(parsed.data.propertyId)) {
    const property = await StayProperty.findById(parsed.data.propertyId).select("name");
    if (property) propertyName = property.name;
  }

  const tx = await creditStayWalletBalance({
    profileId: profile._id,
    amount: parsed.data.amount,
    currency: "NGN",
    type: "adjustment",
    description: `HIH stay compensation · ${propertyName || "guest credit"} · ${parsed.data.reason}`,
    metadata: {
      reason: parsed.data.reason,
      bookingId: parsed.data.bookingId || null,
      propertyId: parsed.data.propertyId || null,
      adminId: user.id,
    },
  });

  await notifyUser({
    userId: String(target._id),
    type: "stay.compensation",
    title: "Wallet compensation credited",
    body: `House In Hands credited NGN ${parsed.data.amount.toLocaleString()} to your wallet. Reason: ${parsed.data.reason}`,
    link: "/portal/wallet",
    email: { to: target.email, subject: "House In Hands credited your wallet" },
  });

  await writeAudit({
    action: "stay.compensation_credit",
    summary: `Credited NGN ${parsed.data.amount.toLocaleString()} to ${target.email}: ${parsed.data.reason}`,
    actor: actorFromUser(user),
    entityType: "user",
    entityId: String(target._id),
    metadata: {
      amount: parsed.data.amount,
      reason: parsed.data.reason,
      bookingId: parsed.data.bookingId || null,
      propertyId: parsed.data.propertyId || null,
      walletTxId: tx ? String(tx._id) : null,
    },
    request: req,
  });

  return NextResponse.json({
    ok: true,
    amount: parsed.data.amount,
    email: target.email,
  });
}

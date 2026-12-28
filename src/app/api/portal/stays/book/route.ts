import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { z } from "zod";
import mongoose from "mongoose";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { actorFromUser, writeAudit } from "@/lib/audit";
import { paystackInitialize } from "@/lib/paystack";
import { getAppBaseUrl } from "@/lib/app-url";
import { nightsBetween, parseStayDay } from "@/lib/stay-dates";
import { isStayRangeOpen } from "@/lib/stay-availability";
import { computeStayQuote, extractInclusiveVat, resolveStayFee } from "@/lib/stay-fees";
import { getStayVatPercent } from "@/lib/stay-ledger";
import { getActiveProfile } from "@/lib/profile-context";
import { StayProperty } from "@/models/StayProperty";
import { StayUnit } from "@/models/StayUnit";
import { StayBooking } from "@/models/StayBooking";
import { Payment } from "@/models/Payment";
import { STAY_PUBLIC_FILTER } from "@/lib/stay-admin";
import { User } from "@/models/User";

const schema = z.object({
  propertyId: z.string().min(1),
  unitId: z.string().optional(),
  checkIn: z.string().min(8),
  checkOut: z.string().min(8),
  notes: z.string().trim().max(500).optional(),
});

export async function POST(req: Request) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid booking." }, { status: 400 });
  }
  if (!mongoose.Types.ObjectId.isValid(parsed.data.propertyId)) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }

  const checkIn = parseStayDay(parsed.data.checkIn);
  const checkOut = parseStayDay(parsed.data.checkOut);
  if (!checkIn || !checkOut || checkOut <= checkIn) {
    return NextResponse.json({ error: "Choose a valid check-in and check-out." }, { status: 400 });
  }
  const nights = nightsBetween(checkIn, checkOut);
  if (nights < 1 || nights > 90) {
    return NextResponse.json({ error: "Stays must be between 1 and 90 nights." }, { status: 400 });
  }

  await connectDB();
  const property = await StayProperty.findOne({
    _id: parsed.data.propertyId,
    ...STAY_PUBLIC_FILTER,
  });
  if (!property) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }

  let unit = null;
  let nightlyAmount = property.nightlyAmount || 0;
  let unitName = property.name;
  if (property.kind === "hotel") {
    if (!parsed.data.unitId || !mongoose.Types.ObjectId.isValid(parsed.data.unitId)) {
      return NextResponse.json({ error: "Choose a room." }, { status: 400 });
    }
    unit = await StayUnit.findOne({
      _id: parsed.data.unitId,
      propertyId: property._id,
      status: "available",
    });
    if (!unit) {
      return NextResponse.json({ error: "Room is not available." }, { status: 404 });
    }
    nightlyAmount = unit.nightlyAmount;
    unitName = unit.name;
  }

  const open = await isStayRangeOpen({
    propertyId: property._id,
    unitId: unit?._id || null,
    checkIn,
    checkOut,
  });
  if (!open) {
    return NextResponse.json(
      { error: "Those dates are not open for this stay." },
      { status: 409 }
    );
  }

  const parent = property.parentId
    ? await StayProperty.findById(property.parentId).select("feeMode feePercent feeCap")
    : null;
  const fee = resolveStayFee({
    feeMode: property.feeMode,
    feePercent: property.feePercent,
    feeCap: property.feeCap,
    parentFee: parent,
  });
  const quote = computeStayQuote({
    nights,
    nightlyAmount,
    cautionFee: property.cautionFee || 0,
    ...fee,
  });

  const dbUser = await User.findById(user.id).select("email name phone").lean();
  const email = dbUser?.email || user.email;
  if (!email) {
    return NextResponse.json({ error: "Account email required." }, { status: 400 });
  }
  const { profile } = await getActiveProfile(user.id);
  const vatRate = await getStayVatPercent();

  const booking = await StayBooking.create({
    propertyId: property._id,
    unitId: unit?._id,
    guestUserId: user.id,
    channel: "hih",
    guestProfileId: profile?._id,
    kind: property.kind,
    propertyName: property.name,
    unitName,
    checkIn,
    checkOut,
    nights: quote.nights,
    nightlyAmount,
    cautionFee: quote.cautionFee,
    stayTotal: quote.stayTotal,
    vatRate,
    vatAmount: extractInclusiveVat(quote.stayTotal, vatRate),
    grossAmount: quote.grossAmount,
    feeMode: fee.feeMode,
    feePercent: fee.feePercent,
    feeCap: fee.feeCap,
    platformFeeAmount: quote.platformFeeAmount,
    netAmount: quote.netAmount,
    currency: "NGN",
    status: "pending_payment",
    guestName: dbUser?.name || user.name || "",
    guestEmail: email,
    guestPhone: dbUser?.phone || "",
    notes: parsed.data.notes || "",
  });

  const reference = `hih_${randomBytes(12).toString("hex")}`;
  const payment = await Payment.create({
    stayBookingId: booking._id,
    stayPropertyId: property._id,
    payerUserId: user.id,
    payerProfileId: profile?._id,
    payeeProfileId: property.ownerProfileId,
    amount: quote.grossAmount,
    grossAmount: quote.grossAmount,
    platformFeeAmount: quote.platformFeeAmount,
    netPayeeAmount: quote.netAmount,
    currency: "NGN",
    status: "pending",
    provider: "paystack",
    purpose: "stay_booking",
    source: "paystack",
    providerRef: reference,
  });
  booking.paymentId = payment._id;
  await booking.save();

  const callbackUrl = `${getAppBaseUrl()}/portal/bookings?paid=1`;
  try {
    const init = await paystackInitialize({
      email,
      amountKobo: Math.round(quote.grossAmount * 100),
      reference,
      callbackUrl,
      metadata: {
        paymentId: String(payment._id),
        stayBookingId: String(booking._id),
        userId: user.id,
      },
    });
    await writeAudit({
      action: "stay.booking_initialize",
      summary: `Stay booking ${booking._id} payment started`,
      actor: actorFromUser(user),
      entityType: "stay_booking",
      entityId: String(booking._id),
      request: req,
    });
    return NextResponse.json({
      bookingId: String(booking._id),
      paymentId: String(payment._id),
      quote,
      authorizationUrl: init.authorization_url,
      reference,
    });
  } catch (err) {
    booking.status = "cancelled";
    await booking.save();
    payment.status = "failed";
    await payment.save();
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not start payment." },
      { status: 502 }
    );
  }
}

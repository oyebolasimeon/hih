import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { nightsBetween, parseStayDay } from "@/lib/stay-dates";
import { isStayRangeOpen } from "@/lib/stay-availability";
import { computeStayQuote, extractInclusiveVat, resolveStayFee } from "@/lib/stay-fees";
import { getStayVatPercent } from "@/lib/stay-ledger";
import { StayProperty } from "@/models/StayProperty";
import { StayUnit } from "@/models/StayUnit";
import { STAY_PUBLIC_FILTER } from "@/lib/stay-admin";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const propertyId = url.searchParams.get("propertyId") || "";
  const unitId = url.searchParams.get("unitId") || "";
  const checkIn = parseStayDay(url.searchParams.get("checkIn") || "");
  const checkOut = parseStayDay(url.searchParams.get("checkOut") || "");
  if (!mongoose.Types.ObjectId.isValid(propertyId) || !checkIn || !checkOut || checkOut <= checkIn) {
    return NextResponse.json({ error: "Invalid quote request." }, { status: 400 });
  }

  await connectDB();
  const property = await StayProperty.findOne({ _id: propertyId, ...STAY_PUBLIC_FILTER });
  if (!property) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }

  let nightlyAmount = property.nightlyAmount || 0;
  let unitObjectId = null;
  if (property.kind === "hotel") {
    if (!mongoose.Types.ObjectId.isValid(unitId)) {
      return NextResponse.json({ error: "Choose a room." }, { status: 400 });
    }
    const unit = await StayUnit.findOne({
      _id: unitId,
      propertyId: property._id,
      status: "available",
    });
    if (!unit) {
      return NextResponse.json({ error: "Room not found." }, { status: 404 });
    }
    nightlyAmount = unit.nightlyAmount;
    unitObjectId = unit._id;
  }

  const nights = nightsBetween(checkIn, checkOut);
  const open = await isStayRangeOpen({
    propertyId: property._id,
    unitId: unitObjectId,
    checkIn,
    checkOut,
  });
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

  const vatRate = await getStayVatPercent();
  return NextResponse.json({
    open,
    quote: {
      ...quote,
      vatRate,
      vatAmount: extractInclusiveVat(quote.stayTotal, vatRate),
    },
    nightlyAmount,
  });
}

import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { serializeStayProperty, serializeStayUnit } from "@/lib/stay-serialize";
import { StayProperty } from "@/models/StayProperty";
import { StayUnit } from "@/models/StayUnit";
import { StayReview } from "@/models/StayReview";
import { STAY_PUBLIC_FILTER } from "@/lib/stay-admin";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }
  await connectDB();
  const property = await StayProperty.findOne({ _id: id, ...STAY_PUBLIC_FILTER });
  if (!property) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }
  const [units, reviews] = await Promise.all([
    property.kind === "hotel"
      ? StayUnit.find({ propertyId: property._id, status: "available" }).sort({
          nightlyAmount: 1,
        })
      : Promise.resolve([]),
    StayReview.find({ propertyId: property._id }).sort({ createdAt: -1 }).limit(20).lean(),
  ]);

  return NextResponse.json({
    stay: serializeStayProperty(property),
    units: units.map(serializeStayUnit),
    reviews: reviews.map((row) => ({
      id: String(row._id),
      guestName: row.guestName,
      rating: row.rating,
      comment: row.comment,
      createdAt: row.createdAt,
    })),
  });
}

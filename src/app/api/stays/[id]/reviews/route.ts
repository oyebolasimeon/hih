import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { StayProperty } from "@/models/StayProperty";
import { StayReview } from "@/models/StayReview";
import { STAY_PUBLIC_FILTER } from "@/lib/stay-admin";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }
  await connectDB();
  const property = await StayProperty.findOne({ _id: id, ...STAY_PUBLIC_FILTER })
    .select("ratingAverage ratingCount")
    .lean();
  if (!property) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }
  const reviews = await StayReview.find({ propertyId: id })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  return NextResponse.json({
    ratingAverage: property.ratingAverage || 0,
    ratingCount: property.ratingCount || 0,
    reviews: reviews.map((row) => ({
      id: String(row._id),
      guestName: row.guestName,
      rating: row.rating,
      comment: row.comment,
      createdAt: row.createdAt,
    })),
  });
}

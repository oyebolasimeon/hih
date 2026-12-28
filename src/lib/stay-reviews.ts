import mongoose from "mongoose";
import { StayReview } from "@/models/StayReview";
import { StayProperty } from "@/models/StayProperty";

export async function refreshStayRating(propertyId: mongoose.Types.ObjectId) {
  const rows = await StayReview.find({ propertyId }).select("rating").lean();
  const ratingCount = rows.length;
  const ratingAverage =
    ratingCount > 0
      ? Math.round((rows.reduce((sum, row) => sum + row.rating, 0) / ratingCount) * 10) / 10
      : 0;
  await StayProperty.findByIdAndUpdate(propertyId, { ratingAverage, ratingCount });
  return { ratingAverage, ratingCount };
}

import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { serializeStayProperty, serializeStayUnit } from "@/lib/stay-serialize";
import { StayProperty } from "@/models/StayProperty";
import { StayUnit } from "@/models/StayUnit";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }
  await connectDB();
  const property = await StayProperty.findOne({ _id: id, status: "published" });
  if (!property) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }
  const units =
    property.kind === "hotel"
      ? await StayUnit.find({ propertyId: property._id, status: "available" }).sort({
          nightlyAmount: 1,
        })
      : [];

  return NextResponse.json({
    stay: serializeStayProperty(property),
    units: units.map(serializeStayUnit),
  });
}

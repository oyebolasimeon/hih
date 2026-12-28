import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { parseStayDay } from "@/lib/stay-dates";
import { stayOccupiedNights } from "@/lib/stay-availability";
import { StayProperty } from "@/models/StayProperty";
import { STAY_PUBLIC_FILTER } from "@/lib/stay-admin";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }
  const url = new URL(req.url);
  const unitId = url.searchParams.get("unitId") || "";
  const from = parseStayDay(url.searchParams.get("from") || new Date().toISOString());
  const toParam = url.searchParams.get("to");
  const to = parseStayDay(
    toParam || new Date(Date.now() + 90 * 86_400_000).toISOString()
  );
  if (!from || !to || to <= from) {
    return NextResponse.json({ error: "Invalid date range." }, { status: 400 });
  }

  await connectDB();
  const property = await StayProperty.findOne({ _id: id, ...STAY_PUBLIC_FILTER });
  if (!property) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }

  const occupied = await stayOccupiedNights({
    propertyId: property._id,
    unitId:
      unitId && mongoose.Types.ObjectId.isValid(unitId)
        ? new mongoose.Types.ObjectId(unitId)
        : property.kind === "shortlet"
          ? null
          : undefined,
    from,
    to,
  });

  return NextResponse.json({ occupied });
}

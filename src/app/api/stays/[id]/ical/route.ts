import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { buildStayIcal, ensureStayChannelSetup } from "@/lib/stay-channels";
import { StayProperty } from "@/models/StayProperty";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }
  const url = new URL(req.url);
  const token = url.searchParams.get("token") || "";
  const unitId = url.searchParams.get("unitId") || "";

  await connectDB();
  const property = await StayProperty.findById(id);
  if (!property) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }
  await ensureStayChannelSetup(property);
  if (!token || token !== property.icalExportToken) {
    return NextResponse.json({ error: "Calendar not found." }, { status: 404 });
  }

  const ics = await buildStayIcal({
    propertyId: property._id,
    propertyName: property.name,
    unitId:
      unitId && mongoose.Types.ObjectId.isValid(unitId)
        ? new mongoose.Types.ObjectId(unitId)
        : null,
  });

  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${property.name.replace(/[^\w.-]+/g, "-")}.ics"`,
      "Cache-Control": "private, max-age=300",
    },
  });
}

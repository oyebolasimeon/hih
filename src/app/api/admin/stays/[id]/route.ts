import { NextResponse } from "next/server";
import { z } from "zod";
import mongoose from "mongoose";
import { assertAdmin } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { actorFromUser, writeAudit } from "@/lib/audit";
import { serializeStayProperty } from "@/lib/stay-serialize";
import { StayProperty } from "@/models/StayProperty";

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  status: z.enum(["draft", "published", "suspended"]).optional(),
  feeMode: z.enum(["percent", "capped"]).optional(),
  feePercent: z.number().min(0).max(100).optional(),
  feeCap: z.number().min(0).optional(),
  name: z.string().trim().min(2).max(160).optional(),
});

export async function PATCH(req: Request, ctx: Ctx) {
  const { user, response } = await assertAdmin("stays:write");
  if (response || !user) return response!;
  const { id } = await ctx.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }
  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update." }, { status: 400 });
  }

  await connectDB();
  const property = await StayProperty.findById(id);
  if (!property) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }

  if (parsed.data.name) property.name = parsed.data.name;
  if (parsed.data.feeMode) property.feeMode = parsed.data.feeMode;
  if (parsed.data.feePercent != null) property.feePercent = parsed.data.feePercent;
  if (parsed.data.feeCap != null) property.feeCap = parsed.data.feeCap;
  if (parsed.data.status) {
    property.status = parsed.data.status;
    if (parsed.data.status === "published" && !property.publishedAt) {
      property.publishedAt = new Date();
    }
  }
  await property.save();

  await writeAudit({
    action: "stay.admin_updated",
    summary: `Updated stay ${property.name}`,
    actor: actorFromUser(user),
    entityType: "stay",
    entityId: String(property._id),
    metadata: parsed.data,
    request: req,
  });

  return NextResponse.json({ stay: serializeStayProperty(property) });
}

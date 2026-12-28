import { NextResponse } from "next/server";
import { z } from "zod";
import mongoose from "mongoose";
import { assertAdmin } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { actorFromUser, writeAudit } from "@/lib/audit";
import { businessStayFilter, notifyStayBusiness } from "@/lib/stay-admin";
import { StayProperty } from "@/models/StayProperty";
import { Profile } from "@/models/Profile";

const schema = z.object({
  stayId: z.string().min(1),
  action: z.enum([
    "suspend_business",
    "restore_business",
    "unavailable_all",
    "available_all",
  ]),
  reason: z.string().trim().min(4).max(2000),
});

export async function POST(req: Request) {
  const { user, response } = await assertAdmin("stays:write");
  if (response || !user) return response!;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success || !mongoose.Types.ObjectId.isValid(parsed.data.stayId)) {
    return NextResponse.json({ error: "Invalid business action." }, { status: 400 });
  }

  await connectDB();
  const property = await StayProperty.findById(parsed.data.stayId);
  if (!property) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }
  const filter = await businessStayFilter(property);
  const stays = await StayProperty.find(filter);
  const reason = parsed.data.reason;

  if (parsed.data.action === "suspend_business") {
    await Profile.findByIdAndUpdate(property.ownerProfileId, { status: "suspended" });
    for (const stay of stays) {
      stay.status = "suspended";
      stay.statusReason = reason;
      await stay.save();
    }
    await notifyStayBusiness({
      property,
      type: "stay.business_suspended",
      title: "Stay business suspended",
      body: `House In Hands suspended this hotel/shortlet business. Reason: ${reason}`,
      subject: "House In Hands suspended your stay business",
    });
  }

  if (parsed.data.action === "restore_business") {
    const profile = await Profile.findById(property.ownerProfileId);
    if (profile?.status === "suspended") {
      profile.status = "verified";
      await profile.save();
    }
    for (const stay of stays) {
      stay.status = stay.publishedAt ? "published" : "draft";
      stay.statusReason = reason;
      await stay.save();
    }
    await notifyStayBusiness({
      property,
      type: "stay.business_restored",
      title: "Stay business restored",
      body: `House In Hands restored this hotel/shortlet business. Note: ${reason}`,
      subject: "House In Hands restored your stay business",
    });
  }

  if (parsed.data.action === "unavailable_all") {
    for (const stay of stays) {
      stay.unavailable = true;
      stay.unavailableReason = reason;
      await stay.save();
    }
    await notifyStayBusiness({
      property,
      type: "stay.business_unavailable",
      title: "All stay properties unavailable",
      body: `House In Hands made every property in this business unavailable. Reason: ${reason}`,
      subject: "House In Hands made your stay properties unavailable",
    });
  }

  if (parsed.data.action === "available_all") {
    for (const stay of stays) {
      stay.unavailable = false;
      stay.unavailableReason = "";
      await stay.save();
    }
    await notifyStayBusiness({
      property,
      type: "stay.business_available",
      title: "Stay properties available again",
      body: `House In Hands made the properties in this business available again. Note: ${reason}`,
      subject: "House In Hands restored availability for your stay properties",
    });
  }

  await writeAudit({
    action: `stay.${parsed.data.action}`,
    summary: `${parsed.data.action} for ${property.name}: ${reason}`,
    actor: actorFromUser(user),
    entityType: "stay",
    entityId: String(property._id),
    metadata: { reason, stayCount: stays.length },
    request: req,
  });

  return NextResponse.json({ ok: true, updated: stays.length });
}

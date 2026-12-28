import { NextResponse } from "next/server";
import { z } from "zod";
import mongoose from "mongoose";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { stayAiIsActive } from "@/lib/stay-fees";
import { completeChat } from "@/lib/chat/openai-chat";
import { getAppBaseUrl } from "@/lib/app-url";
import { StayProperty } from "@/models/StayProperty";
import { StayUnit } from "@/models/StayUnit";
import { StayThread } from "@/models/StayThread";
import { StayMessage } from "@/models/StayMessage";

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({
  message: z.string().trim().min(1).max(2000),
});

export async function POST(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Message is required." }, { status: 400 });
  }
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }

  await connectDB();
  const property = await StayProperty.findOne({ _id: id, status: "published", unavailable: { $ne: true } });
  if (!property) {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }
  if (!stayAiIsActive(property)) {
    return NextResponse.json(
      {
        error:
          "AI support is not active for this stay. Send a message to the host instead.",
      },
      { status: 409 }
    );
  }

  const units =
    property.kind === "hotel"
      ? await StayUnit.find({ propertyId: property._id, status: "available" })
          .select("name roomType nightlyAmount amenities services checkInTime checkOutTime")
          .lean()
      : [];

  const base = getAppBaseUrl();
  const facts = [
    `Stay: ${property.name} (${property.kind})`,
    `URL: ${base}/stays/${property._id}`,
    `Description: ${property.description || "n/a"}`,
    `Address: ${property.location?.address || ""} ${property.location?.location || ""} ${property.location?.landmark || ""} ${property.location?.lga || ""} ${property.location?.state || ""}`,
    `Check-in ${property.checkInTime}, check-out ${property.checkOutTime}, grace ${property.graceMinutes} minutes`,
    `Amenities: ${(property.amenities || []).join(", ") || "n/a"}`,
    `Rules: ${property.rules || "n/a"}`,
    property.kind === "shortlet"
      ? `Shortlet: ${property.roomsCount || "?"} rooms, ${property.beds || "?"} beds, ${property.bathrooms || "?"} bathrooms, ₦${property.nightlyAmount || 0}/night, caution ₦${property.cautionFee || 0}, light ${property.lightAvailability || "n/a"}, security ${property.security || "n/a"}, parking ${property.parking || "n/a"}`
      : `Hotel rooms: ${units
          .map(
            (u) =>
              `${u.name} (${u.roomType}) ₦${u.nightlyAmount}/night; amenities ${(u.amenities || []).join(", ")}; services ${(u.services || []).join(", ")}`
          )
          .join(" | ")}`,
    `Custom: ${(property.customFields || []).map((f: { label: string; value: string }) => `${f.label}: ${f.value}`).join("; ")}`,
  ].join("\n");

  const result = await completeChat({
    messages: [
      {
        role: "system",
        content: `You are guest support for one House In Hands stay. Answer only from STAY_FACTS. If a fact is missing, say the host can confirm. Never invent prices, availability, URLs, or policies. Use only this stay URL if you share a link: ${base}/stays/${property._id}. Keep answers short.\n\nSTAY_FACTS:\n${facts}`,
      },
      { role: "user", content: parsed.data.message },
    ],
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 502 });
  }

  const thread = await StayThread.findOneAndUpdate(
    { propertyId: property._id, guestUserId: user.id },
    {
      propertyId: property._id,
      guestUserId: user.id,
      lastMessageAt: new Date(),
      lastPreview: result.text.slice(0, 140),
    },
    { upsert: true, new: true }
  );
  await StayMessage.create({
    threadId: thread._id,
    propertyId: property._id,
    authorUserId: user.id,
    authorKind: "guest",
    body: parsed.data.message,
  });
  await StayMessage.create({
    threadId: thread._id,
    propertyId: property._id,
    authorKind: "ai",
    body: result.text,
  });

  return NextResponse.json({ reply: result.text });
}

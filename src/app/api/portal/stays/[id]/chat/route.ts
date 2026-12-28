import { NextResponse } from "next/server";
import { z } from "zod";
import mongoose from "mongoose";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { getStayAccess, hasStayPermission } from "@/lib/stay-access";
import { notifyUser } from "@/lib/profile-context";
import { StayProperty } from "@/models/StayProperty";
import { StayThread } from "@/models/StayThread";
import { StayMessage } from "@/models/StayMessage";
import { User } from "@/models/User";

type Ctx = { params: Promise<{ id: string }> };

async function loadProperty(id: string) {
  if (!mongoose.Types.ObjectId.isValid(id)) return null;
  return StayProperty.findById(id);
}

export async function GET(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  await connectDB();
  const property = await loadProperty(id);
  if (!property) return NextResponse.json({ error: "Stay not found." }, { status: 404 });

  const access = await getStayAccess(user.id, id);
  const url = new URL(req.url);
  const guestUserId = url.searchParams.get("guestUserId") || "";

  if (access && hasStayPermission(access, "manage_chat") && !guestUserId) {
    const threads = await StayThread.find({ propertyId: property._id })
      .sort({ lastMessageAt: -1 })
      .limit(80)
      .lean();
    const guests = await User.find({
      _id: { $in: threads.map((t) => t.guestUserId) },
    })
      .select("name email")
      .lean();
    const guestMap = new Map(guests.map((g) => [String(g._id), g]));
    return NextResponse.json({
      threads: threads.map((t) => ({
        id: String(t._id),
        guestUserId: String(t.guestUserId),
        guestName: guestMap.get(String(t.guestUserId))?.name || "Guest",
        guestEmail: guestMap.get(String(t.guestUserId))?.email || "",
        lastPreview: t.lastPreview,
        lastMessageAt: t.lastMessageAt,
      })),
    });
  }

  const threadGuestId =
    access && guestUserId && mongoose.Types.ObjectId.isValid(guestUserId)
      ? guestUserId
      : user.id;
  if (threadGuestId !== user.id && !hasStayPermission(access, "manage_chat")) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const thread = await StayThread.findOne({
    propertyId: property._id,
    guestUserId: threadGuestId,
  });
  const messages = thread
    ? await StayMessage.find({ threadId: thread._id }).sort({ createdAt: 1 }).limit(200)
    : [];

  return NextResponse.json({
    threadId: thread ? String(thread._id) : null,
    messages: messages.map((m) => ({
      id: String(m._id),
      authorKind: m.authorKind,
      body: m.body,
      createdAt: m.createdAt,
    })),
  });
}

const postSchema = z.object({
  body: z.string().trim().min(1).max(4000),
  guestUserId: z.string().optional(),
});

export async function POST(req: Request, ctx: Ctx) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Message is required." }, { status: 400 });
  }

  await connectDB();
  const property = await loadProperty(id);
  if (!property || property.status === "suspended") {
    return NextResponse.json({ error: "Stay not found." }, { status: 404 });
  }

  const access = await getStayAccess(user.id, id);
  const hostReply = Boolean(
    access &&
      hasStayPermission(access, "manage_chat") &&
      parsed.data.guestUserId &&
      parsed.data.guestUserId !== user.id
  );
  const guestUserId = hostReply ? parsed.data.guestUserId! : user.id;
  if (hostReply && !mongoose.Types.ObjectId.isValid(guestUserId)) {
    return NextResponse.json({ error: "Invalid guest." }, { status: 400 });
  }

  const thread = await StayThread.findOneAndUpdate(
    { propertyId: property._id, guestUserId },
    {
      propertyId: property._id,
      guestUserId,
      lastMessageAt: new Date(),
      lastPreview: parsed.data.body.slice(0, 140),
    },
    { upsert: true, new: true }
  );

  const message = await StayMessage.create({
    threadId: thread._id,
    propertyId: property._id,
    authorUserId: user.id,
    authorKind: hostReply ? "host" : "guest",
    body: parsed.data.body,
  });

  if (hostReply) {
    await notifyUser({
      userId: guestUserId,
      type: "stay.chat",
      title: `${property.name} replied`,
      body: parsed.data.body.slice(0, 140),
      link: `/stays/${property._id}`,
    });
  } else {
    await notifyUser({
      userId: String(property.ownerUserId),
      type: "stay.chat",
      title: `New message on ${property.name}`,
      body: parsed.data.body.slice(0, 140),
      link: "/portal/stays",
    });
  }

  return NextResponse.json({
    message: {
      id: String(message._id),
      authorKind: message.authorKind,
      body: message.body,
      createdAt: message.createdAt,
    },
  });
}

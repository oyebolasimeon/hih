import { randomBytes } from "crypto";
import { lookup } from "dns/promises";
import mongoose, { type HydratedDocument } from "mongoose";
import { getAppBaseUrl } from "@/lib/app-url";
import { nightsBetween, parseStayDay, stayDayIso } from "@/lib/stay-dates";
import { isStayRangeOpen } from "@/lib/stay-availability";
import { computeStayQuote, extractInclusiveVat, resolveStayFee } from "@/lib/stay-fees";
import { getStayVatPercent } from "@/lib/stay-ledger";
import { StayBooking, type StayBookingChannel } from "@/models/StayBooking";
import { StayCalendarBlock } from "@/models/StayCalendarBlock";
import { StayProperty, type IStayChannel, type IStayProperty, type StayChannelKey } from "@/models/StayProperty";
import { StayUnit } from "@/models/StayUnit";

export const STAY_CHANNEL_LABELS: Record<StayChannelKey, string> = {
  hih: "House In Hands",
  airbnb: "Airbnb",
  "booking.com": "Booking.com",
  expedia: "Expedia",
  google: "Google Hotels",
  walk_in: "Walk-in",
  other: "Other",
};

export const DEFAULT_STAY_CHANNELS: IStayChannel[] = [
  { key: "hih", name: "House In Hands", enabled: true },
  { key: "airbnb", name: "Airbnb", enabled: true },
  { key: "booking.com", name: "Booking.com", enabled: true },
  { key: "expedia", name: "Expedia", enabled: true },
  { key: "google", name: "Google Hotels", enabled: false },
  { key: "walk_in", name: "Walk-in", enabled: true },
];

export function stayChannelLabel(channel?: string | null) {
  if (!channel) return STAY_CHANNEL_LABELS.hih;
  return STAY_CHANNEL_LABELS[channel as StayChannelKey] || channel;
}

export async function ensureStayChannelSetup(
  property: HydratedDocument<IStayProperty>
) {
  let dirty = false;
  if (!property.channels?.length) {
    property.channels = DEFAULT_STAY_CHANNELS.map((row) => ({ ...row }));
    dirty = true;
  }
  if (!property.icalExportToken) {
    property.icalExportToken = randomBytes(18).toString("hex");
    dirty = true;
  }
  if (dirty) await property.save();
  return property;
}

export function stayIcalExportUrl(propertyId: string, token: string, unitId?: string) {
  const url = new URL(`${getAppBaseUrl()}/api/stays/${propertyId}/ical`);
  url.searchParams.set("token", token);
  if (unitId) url.searchParams.set("unitId", unitId);
  return url.toString();
}

function isPrivateIp(ip: string) {
  return (
    ip === "127.0.0.1" ||
    ip === "::1" ||
    ip.startsWith("10.") ||
    ip.startsWith("192.168.") ||
    ip.startsWith("169.254.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)
  );
}

export async function assertSafeIcalUrl(raw: string) {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("Enter a valid calendar URL.");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Calendar import URLs must use HTTPS.");
  }
  const host = parsed.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host === "0.0.0.0") {
    throw new Error("That calendar host is not allowed.");
  }
  const resolved = await lookup(host);
  if (isPrivateIp(resolved.address)) {
    throw new Error("That calendar host is not allowed.");
  }
  return parsed.toString();
}

function unfoldIcs(text: string) {
  return text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");
}

function parseIcsDate(value: string) {
  const raw = value.trim();
  if (/^\d{8}$/.test(raw)) {
    return parseStayDay(`${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`);
  }
  if (/^\d{8}T\d{6}Z?$/.test(raw)) {
    return parseStayDay(`${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`);
  }
  return parseStayDay(raw);
}

export function parseIcsEvents(ics: string) {
  const unfolded = unfoldIcs(ics);
  const blocks = unfolded.split("BEGIN:VEVENT").slice(1);
  const events: Array<{ uid: string; start: Date; end: Date; summary: string }> = [];
  for (const block of blocks) {
    const body = block.split("END:VEVENT")[0] || "";
    const lines = body.split("\n").map((line) => line.trim()).filter(Boolean);
    const fields: Record<string, string> = {};
    for (const line of lines) {
      const idx = line.indexOf(":");
      if (idx < 0) continue;
      const key = line.slice(0, idx).split(";")[0].toUpperCase();
      fields[key] = line.slice(idx + 1);
    }
    const start = fields.DTSTART ? parseIcsDate(fields.DTSTART) : null;
    let end = fields.DTEND ? parseIcsDate(fields.DTEND) : null;
    if (start && !end) {
      end = new Date(start.getTime() + 86_400_000);
    }
    if (!start || !end || end <= start) continue;
    events.push({
      uid: fields.UID || `${stayDayIso(start)}-${stayDayIso(end)}`,
      start,
      end,
      summary: fields.SUMMARY || "Imported reservation",
    });
  }
  return events;
}

function icsDate(date: Date) {
  return stayDayIso(date).replace(/-/g, "");
}

export async function buildStayIcal(input: {
  propertyId: mongoose.Types.ObjectId;
  propertyName: string;
  unitId?: mongoose.Types.ObjectId | null;
}) {
  const bookingFilter: Record<string, unknown> = {
    propertyId: input.propertyId,
    status: { $in: ["pending_payment", "confirmed", "checked_in"] },
  };
  const blockFilter: Record<string, unknown> = { propertyId: input.propertyId };
  if (input.unitId) {
    bookingFilter.unitId = input.unitId;
    blockFilter.$or = [{ unitId: input.unitId }, { unitId: { $exists: false } }, { unitId: null }];
  }
  const [bookings, blocks] = await Promise.all([
    StayBooking.find(bookingFilter).select("checkIn checkOut unitName").lean(),
    StayCalendarBlock.find(blockFilter).select("startDate endDate reason").lean(),
  ]);

  const events = [
    ...bookings.map((booking) => ({
      uid: `booking-${String(booking._id)}@houseinhands.com`,
      start: booking.checkIn,
      end: booking.checkOut,
      summary: `${input.propertyName} reserved`,
    })),
    ...blocks.map((block) => ({
      uid: `block-${String(block._id)}@houseinhands.com`,
      start: block.startDate,
      end: block.endDate,
      summary: block.reason || `${input.propertyName} blocked`,
    })),
  ];

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//House In Hands//Stay Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${input.propertyName.replace(/[,;]/g, " ")}`,
  ];
  for (const event of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.uid}`,
      `DTSTAMP:${icsDate(new Date())}T000000Z`,
      `DTSTART;VALUE=DATE:${icsDate(event.start)}`,
      `DTEND;VALUE=DATE:${icsDate(event.end)}`,
      `SUMMARY:${event.summary.replace(/[,;]/g, " ")}`,
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export async function syncStayChannelIcal(input: {
  property: HydratedDocument<IStayProperty>;
  channelKey: StayChannelKey;
  unitId?: string;
  userId: string;
}) {
  const channel = (input.property.channels || []).find((row) => row.key === input.channelKey);
  if (!channel?.icalImportUrl) {
    throw new Error("Add an iCal import URL for this channel first.");
  }
  const safeUrl = await assertSafeIcalUrl(channel.icalImportUrl);
  const res = await fetch(safeUrl, {
    headers: { Accept: "text/calendar, text/plain, */*" },
    redirect: "follow",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error("Could not download that channel calendar.");
  }
  const ics = await res.text();
  const events = parseIcsEvents(ics).slice(0, 400);
  const unitObjectId =
    input.unitId && mongoose.Types.ObjectId.isValid(input.unitId)
      ? new mongoose.Types.ObjectId(input.unitId)
      : undefined;

  await StayCalendarBlock.deleteMany({
    propertyId: input.property._id,
    source: "ical",
    channel: input.channelKey,
    ...(unitObjectId ? { unitId: unitObjectId } : {}),
  });

  if (events.length) {
    await StayCalendarBlock.insertMany(
      events.map((event) => ({
        propertyId: input.property._id,
        unitId: unitObjectId,
        startDate: event.start,
        endDate: event.end,
        reason: `${stayChannelLabel(input.channelKey)} · ${event.summary}`.slice(0, 200),
        source: "ical",
        channel: input.channelKey,
        externalUid: event.uid,
        createdByUserId: input.userId,
      }))
    );
  }

  channel.lastSyncedAt = new Date();
  await input.property.save();
  return { imported: events.length, lastSyncedAt: channel.lastSyncedAt };
}

export async function createStayChannelBooking(input: {
  property: HydratedDocument<IStayProperty>;
  unitId?: string;
  channel: StayBookingChannel;
  channelReservationId?: string;
  checkIn: Date;
  checkOut: Date;
  guestName: string;
  guestEmail?: string;
  guestPhone?: string;
  notes?: string;
  nightlyAmount?: number;
}) {
  if (input.channel === "hih") {
    throw new Error("House In Hands bookings are created when a guest pays on the platform.");
  }
  const nights = nightsBetween(input.checkIn, input.checkOut);
  if (nights < 1 || nights > 90) {
    throw new Error("Stays must be between 1 and 90 nights.");
  }

  let unit = null;
  let nightlyAmount = input.nightlyAmount ?? input.property.nightlyAmount ?? 0;
  let unitName = input.property.name;
  if (input.property.kind === "hotel") {
    if (!input.unitId || !mongoose.Types.ObjectId.isValid(input.unitId)) {
      throw new Error("Choose a room.");
    }
    unit = await StayUnit.findOne({
      _id: input.unitId,
      propertyId: input.property._id,
    });
    if (!unit) throw new Error("Room not found.");
    nightlyAmount = input.nightlyAmount ?? unit.nightlyAmount;
    unitName = unit.name;
  }

  const open = await isStayRangeOpen({
    propertyId: input.property._id,
    unitId: unit?._id || null,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
  });
  if (!open) throw new Error("Those dates are not open for this stay.");

  const parent = input.property.parentId
    ? await StayProperty.findById(input.property.parentId).select("feeMode feePercent feeCap")
    : null;
  const fee = resolveStayFee({
    feeMode: input.property.feeMode,
    feePercent: input.property.feePercent,
    feeCap: input.property.feeCap,
    parentFee: parent,
  });
  const quote = computeStayQuote({
    nights,
    nightlyAmount,
    cautionFee: 0,
    ...fee,
  });
  const vatRate = await getStayVatPercent();

  return StayBooking.create({
    propertyId: input.property._id,
    unitId: unit?._id,
    channel: input.channel,
    channelReservationId: input.channelReservationId || "",
    kind: input.property.kind,
    propertyName: input.property.name,
    unitName,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    nights: quote.nights,
    nightlyAmount,
    cautionFee: 0,
    stayTotal: quote.stayTotal,
    vatRate,
    vatAmount: extractInclusiveVat(quote.stayTotal, vatRate),
    grossAmount: quote.stayTotal,
    feeMode: fee.feeMode,
    feePercent: fee.feePercent,
    feeCap: fee.feeCap,
    platformFeeAmount: 0,
    netAmount: quote.stayTotal,
    currency: "NGN",
    status: "confirmed",
    guestName: input.guestName,
    guestEmail: input.guestEmail || "",
    guestPhone: input.guestPhone || "",
    notes: input.notes || "",
  });
}

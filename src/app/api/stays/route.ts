import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { serializeStayProperty } from "@/lib/stay-serialize";
import { StayProperty } from "@/models/StayProperty";
import { StayUnit } from "@/models/StayUnit";
import { STAY_PUBLIC_FILTER } from "@/lib/stay-admin";
import {
  DEFAULT_STAY_COUNTRY,
  normalizeStayCountry,
  stayRegionFilterValues,
} from "@/lib/geo";

export async function GET(req: Request) {
  await connectDB();
  const url = new URL(req.url);
  const kind = url.searchParams.get("kind") || "";
  const countryParam = (url.searchParams.get("country") || "").trim();
  const country = countryParam ? normalizeStayCountry(countryParam) : "";
  const countryPattern = country.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const state = url.searchParams.get("state") || "";
  const lga = url.searchParams.get("lga") || "";
  const q = (url.searchParams.get("q") || "").trim();
  const maxPrice = Number(url.searchParams.get("maxPrice") || "");

  const filter: Record<string, unknown> = { ...STAY_PUBLIC_FILTER };
  const and: Record<string, unknown>[] = [];
  if (kind === "hotel" || kind === "shortlet") filter.kind = kind;
  if (country) {
    and.push(
      country === DEFAULT_STAY_COUNTRY
        ? {
            $or: [
              { "location.country": new RegExp(`^${countryPattern}$`, "i") },
              { "location.country": { $in: [null, ""] } },
              { "location.country": { $exists: false } },
            ],
          }
        : { "location.country": new RegExp(`^${countryPattern}$`, "i") }
    );
  }
  if (state) {
    const values = stayRegionFilterValues(state);
    and.push({
      $or: values.map((value) => ({
        "location.state": new RegExp(`^${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
      })),
    });
  }
  if (lga) filter["location.lga"] = new RegExp(lga, "i");
  if (q) {
    and.push({
      $or: [
        { name: new RegExp(q, "i") },
        { "location.location": new RegExp(q, "i") },
        { "location.landmark": new RegExp(q, "i") },
        { "location.address": new RegExp(q, "i") },
      ],
    });
  }
  if (and.length) filter.$and = and;

  const rows = await StayProperty.find(filter).sort({ publishedAt: -1, updatedAt: -1 }).limit(80);
  const hotelIds = rows.filter((r) => r.kind === "hotel").map((r) => r._id);
  const units = hotelIds.length
    ? await StayUnit.find({
        propertyId: { $in: hotelIds },
        status: "available",
      })
        .select("propertyId nightlyAmount")
        .lean()
    : [];

  const minByHotel = new Map<string, number>();
  for (const unit of units) {
    const key = String(unit.propertyId);
    const current = minByHotel.get(key);
    if (current == null || unit.nightlyAmount < current) {
      minByHotel.set(key, unit.nightlyAmount);
    }
  }

  const stays = rows
    .map((row) => {
      const fromPrice =
        row.kind === "hotel"
          ? minByHotel.get(String(row._id)) ?? row.nightlyAmount ?? null
          : row.nightlyAmount ?? null;
      return serializeStayProperty(row, { fromPrice });
    })
    .filter((stay) => {
      if (!Number.isFinite(maxPrice) || maxPrice <= 0) return true;
      const fromPrice = (stay as { fromPrice?: number | null }).fromPrice;
      return typeof fromPrice === "number" ? fromPrice <= maxPrice : true;
    });

  return NextResponse.json({ stays });
}

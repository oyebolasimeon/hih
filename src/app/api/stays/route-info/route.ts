import { NextResponse } from "next/server";
import {
  formatDistanceKm,
  formatDurationMinutes,
  haversineKm,
  isStayCoords,
} from "@/lib/stay-route";

async function geocodeAddress(address: string) {
  const query = address.trim();
  if (!query) return null;
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1");
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "HouseInHands/1.0 (https://www.houseinhands.com)",
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const rows = (await res.json()) as Array<{ lat?: string; lon?: string }>;
  const lat = Number(rows[0]?.lat);
  const lng = Number(rows[0]?.lon);
  if (!isStayCoords(lat, lng)) return null;
  return { lat, lng };
}

async function drivingRoute(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
) {
  const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    routes?: Array<{ distance?: number; duration?: number }>;
  };
  const route = data.routes?.[0];
  if (!route?.distance || !route.duration) return null;
  return {
    distanceKm: route.distance / 1000,
    durationMin: route.duration / 60,
  };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const fromLat = Number(url.searchParams.get("fromLat"));
  const fromLng = Number(url.searchParams.get("fromLng"));
  const toLat = Number(url.searchParams.get("toLat"));
  const toLng = Number(url.searchParams.get("toLng"));
  const address = (url.searchParams.get("address") || "").trim();

  if (!isStayCoords(fromLat, fromLng)) {
    return NextResponse.json({ error: "Current location is required." }, { status: 400 });
  }

  let destination = isStayCoords(toLat, toLng) ? { lat: toLat, lng: toLng } : null;
  if (!destination && address) {
    destination = await geocodeAddress(address);
  }
  if (!destination) {
    return NextResponse.json({ error: "Stay location is not available." }, { status: 404 });
  }

  const from = { lat: fromLat, lng: fromLng };
  const straightKm = haversineKm(from, destination);
  let distanceKm = straightKm;
  let durationMin = (straightKm / 35) * 60;
  let mode: "driving" | "straight" = "straight";

  try {
    const driving = await drivingRoute(from, destination);
    if (driving) {
      distanceKm = driving.distanceKm;
      durationMin = driving.durationMin;
      mode = "driving";
    }
  } catch {
    /* keep straight-line estimate */
  }

  return NextResponse.json({
    destination,
    distanceKm,
    durationMin,
    distanceLabel: formatDistanceKm(distanceKm),
    durationLabel: formatDurationMinutes(durationMin),
    straightDistanceLabel: formatDistanceKm(straightKm),
    mode,
  });
}

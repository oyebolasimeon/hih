export type StayCoords = { lat: number; lng: number };

export function isStayCoords(lat?: number | null, lng?: number | null): lat is number {
  return (
    typeof lat === "number" &&
    Number.isFinite(lat) &&
    typeof lng === "number" &&
    Number.isFinite(lng)
  );
}

export function haversineKm(from: StayCoords, to: StayCoords) {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistanceKm(km: number) {
  if (!Number.isFinite(km) || km < 0) return "";
  if (km < 1) return `${Math.max(1, Math.round(km * 1000))} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

export function formatDurationMinutes(minutes: number) {
  if (!Number.isFinite(minutes) || minutes < 0) return "";
  const rounded = Math.max(1, Math.round(minutes));
  if (rounded < 60) return `${rounded} min`;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}

export function stayDestinationQuery(input: {
  lat?: number | null;
  lng?: number | null;
  address?: string;
}) {
  if (isStayCoords(input.lat, input.lng)) return `${input.lat},${input.lng}`;
  return (input.address || "").trim();
}

export function googleDirectionsUrl(input: {
  destination: string;
  origin?: StayCoords | null;
  travelMode?: "driving" | "walking" | "transit";
}) {
  if (!input.destination) return "";
  const params = new URLSearchParams({
    api: "1",
    destination: input.destination,
    travelmode: input.travelMode || "driving",
  });
  if (input.origin) {
    params.set("origin", `${input.origin.lat},${input.origin.lng}`);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function googleMapsEmbedUrl(input: {
  destination: string;
  origin?: StayCoords | null;
}) {
  if (!input.destination) return "";
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY?.trim();
  if (input.origin) {
    const params = new URLSearchParams({
      saddr: `${input.origin.lat},${input.origin.lng}`,
      daddr: input.destination,
      output: "embed",
    });
    return `https://maps.google.com/maps?${params.toString()}`;
  }
  if (key) {
    const params = new URLSearchParams({
      key,
      q: input.destination,
      zoom: "15",
    });
    return `https://www.google.com/maps/embed/v1/place?${params.toString()}`;
  }
  const params = new URLSearchParams({
    q: input.destination,
    z: "15",
    output: "embed",
  });
  return `https://maps.google.com/maps?${params.toString()}`;
}

export function googlePlaceUrl(destination: string) {
  if (!destination) return "";
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destination)}`;
}

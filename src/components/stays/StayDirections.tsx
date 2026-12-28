"use client";

import { useEffect, useMemo, useState } from "react";
import {
  formatDistanceKm,
  googleDirectionsUrl,
  googleMapsEmbedUrl,
  googlePlaceUrl,
  haversineKm,
  isStayCoords,
  stayDestinationQuery,
  type StayCoords,
} from "@/lib/stay-route";

type RouteInfo = {
  destination: StayCoords;
  distanceLabel: string;
  durationLabel: string;
  straightDistanceLabel: string;
  mode: "driving" | "straight";
};

export default function StayDirections({
  name,
  lat,
  lng,
  address,
}: {
  name: string;
  lat?: number | null;
  lng?: number | null;
  address?: string;
}) {
  const [origin, setOrigin] = useState<StayCoords | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [route, setRoute] = useState<RouteInfo | null>(null);
  const destinationQuery = stayDestinationQuery({ lat, lng, address });
  const destinationCoords =
    typeof lat === "number" && typeof lng === "number"
      ? { lat, lng }
      : route?.destination || null;

  const mapsHref = useMemo(
    () =>
      googleDirectionsUrl({
        destination: destinationQuery,
        origin,
      }),
    [destinationQuery, origin]
  );
  const embedSrc = googleMapsEmbedUrl({
    destination: destinationQuery,
    origin,
  });

  function requestLocation() {
    if (!navigator.geolocation) {
      setLocationError("This browser cannot share your current location.");
      return;
    }
    setLocating(true);
    setLocationError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      () => {
        setLocating(false);
        setLocationError("Allow location access to see distance and directions from where you are.");
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  useEffect(() => {
    requestLocation();
    // Ask once when the stay page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!origin || !destinationQuery) return;
    const params = new URLSearchParams({
      fromLat: String(origin.lat),
      fromLng: String(origin.lng),
      address: address || "",
    });
    if (isStayCoords(lat, lng)) {
      params.set("toLat", String(lat));
      params.set("toLng", String(lng));
    }
    fetch(`/api/stays/route-info?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.distanceLabel) setRoute(data);
      })
      .catch(() => setRoute(null));
  }, [origin, destinationQuery, lat, lng, address]);

  if (!destinationQuery) return null;

  const straightLabel =
    origin && destinationCoords
      ? formatDistanceKm(haversineKm(origin, destinationCoords))
      : "";

  return (
    <section className="app-card overflow-hidden">
      <div className="space-y-2 p-4">
        <h2 className="font-semibold">Map and directions</h2>
        <p className="text-sm text-muted">
          Directions start from your current location and go to {name}.
        </p>
        {route ? (
          <p className="text-sm font-semibold">
            {route.distanceLabel} away
            {route.durationLabel ? ` · about ${route.durationLabel} drive` : ""}
            {route.mode === "driving" && route.straightDistanceLabel
              ? ` · ${route.straightDistanceLabel} straight line`
              : ""}
          </p>
        ) : straightLabel ? (
          <p className="text-sm font-semibold">{straightLabel} away in a straight line</p>
        ) : locating ? (
          <p className="text-sm text-muted">Finding your current location…</p>
        ) : null}
        {locationError ? <p className="text-sm text-muted">{locationError}</p> : null}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="app-btn-secondary" onClick={requestLocation}>
            {locating ? "Locating…" : "Use my current location"}
          </button>
          {mapsHref ? (
            <a href={mapsHref} target="_blank" rel="noreferrer" className="app-btn-primary">
              Get directions
            </a>
          ) : null}
          <a
            href={googlePlaceUrl(destinationQuery)}
            target="_blank"
            rel="noreferrer"
            className="app-btn-secondary"
          >
            Open in Google Maps
          </a>
        </div>
      </div>
      {embedSrc ? (
        <iframe
          title={`Map and directions to ${name}`}
          src={embedSrc}
          className="h-72 w-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
        />
      ) : null}
    </section>
  );
}

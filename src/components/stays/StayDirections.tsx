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

function PinIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

function RouteIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="18" cy="18" r="2.5" />
      <path d="M8.5 7.5c4 0 3 9 7 9" />
    </svg>
  );
}

function MapIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4z" />
      <path d="M9 4v13M15 6.5v13" />
    </svg>
  );
}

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
      <div className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal">
              Getting there
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold">Map and directions</h2>
            <p className="mt-2 max-w-xl text-sm text-muted">
              Directions start from your current location and go to {name}.
            </p>
          </div>
          {route ? (
            <div className="flex flex-wrap gap-2">
              <span className="stay-chip">{route.distanceLabel} away</span>
              {route.durationLabel ? (
                <span className="stay-chip">About {route.durationLabel} drive</span>
              ) : null}
              {route.mode === "driving" && route.straightDistanceLabel ? (
                <span className="stay-chip">{route.straightDistanceLabel} straight line</span>
              ) : null}
            </div>
          ) : straightLabel ? (
            <span className="stay-chip">{straightLabel} away in a straight line</span>
          ) : locating ? (
            <span className="stay-chip">Finding your location…</span>
          ) : null}
        </div>

        {locationError ? (
          <p className="rounded-lg border border-border bg-surface-dark/40 px-3 py-2 text-sm text-muted">
            {locationError}
          </p>
        ) : null}

        <div className="grid gap-2 sm:grid-cols-3">
          <button type="button" className="app-btn app-btn-secondary w-full" onClick={requestLocation}>
            <PinIcon />
            {locating ? "Locating…" : "Use my current location"}
          </button>
          {mapsHref ? (
            <a
              href={mapsHref}
              target="_blank"
              rel="noreferrer"
              className="app-btn app-btn-primary w-full"
            >
              <RouteIcon />
              Get directions
            </a>
          ) : null}
          <a
            href={googlePlaceUrl(destinationQuery)}
            target="_blank"
            rel="noreferrer"
            className="app-btn app-btn-secondary w-full"
          >
            <MapIcon />
            Open in Google Maps
          </a>
        </div>
      </div>
      {embedSrc ? (
        <iframe
          title={`Map and directions to ${name}`}
          src={embedSrc}
          className="h-80 w-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
        />
      ) : null}
    </section>
  );
}

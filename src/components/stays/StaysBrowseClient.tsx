"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import EmptyState from "@/components/ui/EmptyState";
import Select from "@/components/ui/Select";
import {
  DEFAULT_STAY_COUNTRY,
  stayCountryOptions,
  stayRegionLabel,
  stayRegionOptions,
  stayRegionPlural,
} from "@/lib/geo";
import {
  formatDistanceKm,
  googleDirectionsUrl,
  haversineKm,
  stayDestinationQuery,
  type StayCoords,
} from "@/lib/stay-route";

type StayCard = {
  id: string;
  kind: "hotel" | "shortlet";
  name: string;
  description: string;
  images: { url: string }[];
  location: {
    location?: string;
    country?: string;
    state?: string;
    lga?: string;
    landmark?: string;
    address?: string;
    lat?: number;
    lng?: number;
  };
  fromPrice?: number | null;
  nightlyAmount?: number | null;
  ratingAverage?: number;
  ratingCount?: number;
};

function naira(amount?: number | null) {
  if (amount == null) return "Price on request";
  return `₦${amount.toLocaleString()} / night`;
}

export default function StaysBrowseClient() {
  const [kind, setKind] = useState("");
  const [country, setCountry] = useState(DEFAULT_STAY_COUNTRY);
  const [state, setState] = useState("");
  const [q, setQ] = useState("");
  const [stays, setStays] = useState<StayCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [origin, setOrigin] = useState<StayCoords | null>(null);
  const [locating, setLocating] = useState(false);
  const regionLabel = stayRegionLabel(country);

  function requestLocation() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  useEffect(() => {
    requestLocation();
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (kind) params.set("kind", kind);
    if (country) params.set("country", country);
    if (state) params.set("state", state);
    if (q) params.set("q", q);
    setLoading(true);
    fetch(`/api/stays?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => setStays(data.stays || []))
      .finally(() => setLoading(false));
  }, [kind, country, state, q]);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select
          value={kind}
          onChange={setKind}
          options={[
            { value: "", label: "Hotels and shortlets" },
            { value: "hotel", label: "Hotels" },
            { value: "shortlet", label: "Shortlets" },
          ]}
        />
        <Select
          value={country}
          onChange={(next) => {
            setCountry(next);
            setState("");
          }}
          options={stayCountryOptions()}
          placeholder="Country"
        />
        <Select
          value={state}
          onChange={setState}
          options={[{ value: "", label: `All ${stayRegionPlural(country)}` }, ...stayRegionOptions(country)]}
          placeholder={regionLabel}
        />
        <input
          className="app-input"
          placeholder="Search name, area, landmark"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="app-btn-secondary" onClick={requestLocation}>
          {locating ? "Finding your location…" : origin ? "Location on" : "Use my current location"}
        </button>
        <p className="text-sm text-muted">
          {origin
            ? "Each stay shows how far it is from you, with directions from your current location."
            : "Share your location to see distance and directions to each stay."}
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-muted">Loading stays…</p>
      ) : stays.length === 0 ? (
        <EmptyState
          title="No stays published yet"
          description="Hotels and shortlets appear here after House In Hands publishes them."
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {stays.map((stay) => {
            const destination = stayDestinationQuery({
              lat: stay.location?.lat,
              lng: stay.location?.lng,
              address: [
                stay.location?.address,
                stay.location?.location,
                stay.location?.lga,
                stay.location?.state,
                stay.location?.country,
              ]
                .filter(Boolean)
                .join(", "),
            });
            const distanceLabel =
              origin &&
              typeof stay.location?.lat === "number" &&
              typeof stay.location?.lng === "number"
                ? formatDistanceKm(
                    haversineKm(origin, { lat: stay.location.lat, lng: stay.location.lng })
                  )
                : "";
            const directionsHref = googleDirectionsUrl({
              destination,
              origin,
            });
            return (
            <div key={stay.id} className="app-card overflow-hidden">
            <Link href={`/stays/${stay.id}`} className="block">
              <div className="h-44 bg-navy/10">
                {stay.images?.[0]?.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={stay.images[0].url}
                    alt={stay.name}
                    className="h-full w-full object-cover"
                  />
                ) : null}
              </div>
              <div className="p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-teal">
                  {stay.kind}
                </p>
                <h2 className="mt-1 font-display text-xl font-semibold">{stay.name}</h2>
                <p className="mt-1 text-sm text-muted">
                  {[
                    stay.location?.location,
                    stay.location?.lga,
                    stay.location?.state,
                    stay.location?.country,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                <p className="mt-2 text-sm">
                  {stay.ratingCount
                    ? `${stay.ratingAverage?.toFixed(1)} / 5 · ${stay.ratingCount} review${stay.ratingCount === 1 ? "" : "s"}`
                    : "No reviews yet"}
                </p>
                <p className="mt-3 text-sm font-semibold">
                  {naira(stay.fromPrice ?? stay.nightlyAmount)}
                </p>
                {distanceLabel ? (
                  <p className="mt-1 text-sm text-muted">{distanceLabel} from you</p>
                ) : null}
              </div>
            </Link>
            {directionsHref ? (
              <div className="border-t border-sand px-4 py-3">
                <a
                  href={directionsHref}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-semibold text-teal"
                >
                  Directions from my location
                </a>
              </div>
            ) : null}
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

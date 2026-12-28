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
      <div className="app-card space-y-4 p-4 shadow-[0_18px_40px_color-mix(in_srgb,var(--navy)_18%,transparent)] sm:p-5">
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Select
            className="min-w-0"
            value={kind}
            onChange={setKind}
            options={[
              { value: "", label: "Hotels and shortlets" },
              { value: "hotel", label: "Hotels" },
              { value: "shortlet", label: "Shortlets" },
            ]}
          />
          <Select
            className="min-w-0"
            value={country}
            onChange={(next) => {
              setCountry(next);
              setState("");
            }}
            options={stayCountryOptions()}
            placeholder="Country"
          />
          <Select
            className="min-w-0"
            value={state}
            onChange={setState}
            options={[{ value: "", label: `All ${stayRegionPlural(country)}` }, ...stayRegionOptions(country)]}
            placeholder={regionLabel}
          />
          <input
            className="app-input min-w-0"
            placeholder="Search name, area, landmark"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted">
            {origin
              ? "Each stay shows how far it is from you, with directions from your current location."
              : "Share your location to see distance and directions to each stay."}
          </p>
          <button type="button" className="app-btn app-btn-secondary shrink-0" onClick={requestLocation}>
            {locating ? "Finding your location…" : origin ? "Location on" : "Use my current location"}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="app-card h-80 animate-pulse bg-surface-dark/40" />
          ))}
        </div>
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
              <article key={stay.id} className="app-card app-card-interactive overflow-hidden">
                <Link href={`/stays/${stay.id}`} className="block">
                  <div className="relative h-52 bg-navy">
                    {stay.images?.[0]?.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={stay.images[0].url}
                        alt={stay.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-end bg-gradient-to-br from-navy via-navy-deep to-teal/30 p-4">
                        <p className="font-display text-2xl text-sand">{stay.name}</p>
                      </div>
                    )}
                    <span className="absolute left-3 top-3 rounded-full bg-navy/80 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-teal">
                      {stay.kind}
                    </span>
                    <span className="absolute bottom-3 right-3 rounded-full bg-navy/85 px-3 py-1 text-xs font-semibold text-sand">
                      {naira(stay.fromPrice ?? stay.nightlyAmount)}
                    </span>
                  </div>
                  <div className="space-y-2 p-4">
                    <h2 className="font-display text-xl font-semibold">{stay.name}</h2>
                    <p className="text-sm text-muted">
                      {[
                        stay.location?.location,
                        stay.location?.lga,
                        stay.location?.state,
                        stay.location?.country,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="stay-chip">
                        {stay.ratingCount
                          ? `${stay.ratingAverage?.toFixed(1)} / 5 · ${stay.ratingCount} review${stay.ratingCount === 1 ? "" : "s"}`
                          : "New stay"}
                      </span>
                      {distanceLabel ? <span className="stay-chip">{distanceLabel} from you</span> : null}
                    </div>
                  </div>
                </Link>
                <div className="grid grid-cols-2 gap-2 border-t border-border p-4">
                  <Link href={`/stays/${stay.id}`} className="app-btn app-btn-primary w-full">
                    View stay
                  </Link>
                  {directionsHref ? (
                    <a
                      href={directionsHref}
                      target="_blank"
                      rel="noreferrer"
                      className="app-btn app-btn-secondary w-full"
                    >
                      Directions
                    </a>
                  ) : (
                    <span />
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

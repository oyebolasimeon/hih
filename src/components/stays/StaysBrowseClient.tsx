"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import EmptyState from "@/components/ui/EmptyState";
import Select from "@/components/ui/Select";

type StayCard = {
  id: string;
  kind: "hotel" | "shortlet";
  name: string;
  description: string;
  images: { url: string }[];
  location: { location?: string; state?: string; lga?: string; landmark?: string };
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
  const [state, setState] = useState("");
  const [q, setQ] = useState("");
  const [stays, setStays] = useState<StayCard[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const params = new URLSearchParams();
    if (kind) params.set("kind", kind);
    if (state) params.set("state", state);
    if (q) params.set("q", q);
    setLoading(true);
    fetch(`/api/stays?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => setStays(data.stays || []))
      .finally(() => setLoading(false));
  }, [kind, state, q]);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <Select
          value={kind}
          onChange={setKind}
          options={[
            { value: "", label: "Hotels and shortlets" },
            { value: "hotel", label: "Hotels" },
            { value: "shortlet", label: "Shortlets" },
          ]}
        />
        <input
          className="app-input"
          placeholder="State"
          value={state}
          onChange={(e) => setState(e.target.value)}
        />
        <input
          className="app-input"
          placeholder="Search name, area, landmark"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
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
          {stays.map((stay) => (
            <Link key={stay.id} href={`/stays/${stay.id}`} className="app-card overflow-hidden">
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
                  {[stay.location?.location, stay.location?.lga, stay.location?.state]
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
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

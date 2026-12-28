"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import DateField from "@/components/ui/DateField";
import Select from "@/components/ui/Select";
import EmptyState from "@/components/ui/EmptyState";
import StayDirections from "@/components/stays/StayDirections";

type Stay = {
  id: string;
  kind: "hotel" | "shortlet";
  name: string;
  description: string;
  images: { url: string }[];
  amenities: string[];
  rules: string;
  customFields: { label: string; value: string }[];
  location: {
    address?: string;
    location?: string;
    landmark?: string;
    country?: string;
    state?: string;
    lga?: string;
    lat?: number;
    lng?: number;
  };
  directionsUrl?: string;
  checkInTime: string;
  checkOutTime: string;
  graceMinutes: number;
  nightlyAmount?: number | null;
  cautionFee?: number;
  roomsCount?: number | null;
  beds?: number | null;
  tvs?: number | null;
  bathrooms?: number | null;
  lightAvailability?: string;
  security?: string;
  parking?: string;
  totalRooms?: number | null;
  aiSupportActive?: boolean;
  ratingAverage?: number;
  ratingCount?: number;
};

type Unit = {
  id: string;
  name: string;
  roomType: string;
  nightlyAmount: number;
  description: string;
  amenities: string[];
  services: string[];
  images: { url: string }[];
};

type Quote = {
  nights: number;
  stayTotal: number;
  cautionFee: number;
  grossAmount: number;
  vatAmount?: number;
  vatRate?: number;
};

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export default function StayDetailClient({ stayId }: { stayId: string }) {
  const { data: session } = useSession();
  const [stay, setStay] = useState<Stay | null>(null);
  const [missing, setMissing] = useState(false);
  const [units, setUnits] = useState<Unit[]>([]);
  const [unitId, setUnitId] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [occupied, setOccupied] = useState<string[]>([]);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [open, setOpen] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [chat, setChat] = useState("");
  const [messages, setMessages] = useState<{ authorKind: string; body: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [reviews, setReviews] = useState<
    Array<{ id: string; guestName: string; rating: number; comment: string }>
  >([]);

  useEffect(() => {
    fetch(`/api/stays/${stayId}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data.stay) {
          setMissing(true);
          return;
        }
        setStay(data.stay);
        setUnits(data.units || []);
        setReviews(data.reviews || []);
        if (data.units?.[0]?.id) setUnitId(data.units[0].id);
      })
      .catch(() => setMissing(true));
    fetch(`/api/stays/${stayId}/availability`)
      .then((res) => res.json())
      .then((data) => setOccupied(data.occupied || []));
  }, [stayId]);

  useEffect(() => {
    if (!session?.user) return;
    fetch(`/api/portal/stays/${stayId}/chat`)
      .then((res) => res.json())
      .then((data) => setMessages(data.messages || []));
  }, [session?.user, stayId]);

  useEffect(() => {
    if (!checkIn || !checkOut || !stay) return;
    if (stay.kind === "hotel" && !unitId) return;
    const params = new URLSearchParams({
      propertyId: stayId,
      checkIn,
      checkOut,
    });
    if (unitId) params.set("unitId", unitId);
    fetch(`/api/portal/stays/quote?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        setQuote(data.quote || null);
        setOpen(Boolean(data.open));
      });
  }, [checkIn, checkOut, unitId, stay, stayId]);

  const selectedUnit = useMemo(
    () => units.find((unit) => unit.id === unitId) || null,
    [units, unitId]
  );

  async function book() {
    setError("");
    if (!session?.user) {
      window.location.href = `/login?callbackUrl=${encodeURIComponent(`/stays/${stayId}`)}`;
      return;
    }
    setBusy(true);
    const res = await fetch("/api/portal/stays/book", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ propertyId: stayId, unitId, checkIn, checkOut }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Could not start booking.");
      return;
    }
    window.location.href = data.authorizationUrl;
  }

  async function sendChat(useAi: boolean) {
    if (!chat.trim()) return;
    if (!session?.user) {
      window.location.href = `/login?callbackUrl=${encodeURIComponent(`/stays/${stayId}`)}`;
      return;
    }
    setBusy(true);
    const res = await fetch(
      useAi ? `/api/portal/stays/${stayId}/ai-chat` : `/api/portal/stays/${stayId}/chat`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(useAi ? { message: chat } : { body: chat }),
      }
    );
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Could not send message.");
      return;
    }
    setChat("");
    const refreshed = await fetch(`/api/portal/stays/${stayId}/chat`).then((r) => r.json());
    setMessages(refreshed.messages || []);
  }

  if (missing) {
    return (
      <EmptyState
        title="Stay not found"
        description="This hotel or shortlet is not published, or the link is invalid."
      >
        <Link href="/stays" className="app-btn app-btn-primary">
          Back to stays
        </Link>
      </EmptyState>
    );
  }

  if (!stay) {
    return <div className="app-card h-72 animate-pulse bg-surface-dark/40" />;
  }

  const locationLine = [
    stay.location.address,
    stay.location.location,
    stay.location.landmark,
    stay.location.lga,
    stay.location.state,
    stay.location.country,
  ]
    .filter(Boolean)
    .join(" · ");

  const facts =
    stay.kind === "shortlet"
      ? [
          { label: "Rooms", value: String(stay.roomsCount || 0) },
          { label: "Beds", value: String(stay.beds || 0) },
          { label: "Baths", value: String(stay.bathrooms || 0) },
          { label: "TVs", value: String(stay.tvs || 0) },
        ]
      : [{ label: "Rooms", value: String(stay.totalRooms || units.length) }];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/stays" className="text-sm font-semibold text-teal">
            ← Back to stays
          </Link>
          <p className="mt-3 text-xs font-semibold uppercase tracking-[0.14em] text-teal">
            {stay.kind}
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">{stay.name}</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="stay-chip">
              {stay.ratingCount
                ? `${stay.ratingAverage?.toFixed(1)} / 5 · ${stay.ratingCount} review${stay.ratingCount === 1 ? "" : "s"}`
                : "No guest reviews yet"}
            </span>
            <span className="stay-chip">
              Check-in {stay.checkInTime} · Check-out {stay.checkOutTime}
            </span>
          </div>
          <p className="mt-3 text-sm text-muted">{locationLine}</p>
        </div>
        <p className="font-display text-2xl font-semibold text-teal">
          ₦{(stay.nightlyAmount || selectedUnit?.nightlyAmount || 0).toLocaleString()}
          <span className="ml-1 text-sm font-medium text-muted">/ night</span>
        </p>
      </div>

      {stay.images?.length ? (
        <div className="grid gap-3 overflow-hidden rounded-xl sm:grid-cols-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={stay.images[0].url}
            alt={stay.name}
            className="h-64 w-full object-cover sm:col-span-2 sm:row-span-2 sm:h-full"
          />
          {stay.images.slice(1, 5).map((image) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={image.url}
              src={image.url}
              alt={stay.name}
              className="hidden h-40 w-full object-cover sm:block"
            />
          ))}
        </div>
      ) : (
        <div className="flex h-52 items-end rounded-xl bg-gradient-to-br from-navy via-navy-deep to-teal/25 p-6">
          <p className="font-display text-3xl text-sand">{stay.name}</p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_0.8fr]">
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {facts.map((fact) => (
              <div key={fact.label} className="app-card p-4">
                <p className="text-xs uppercase tracking-[0.12em] text-muted">{fact.label}</p>
                <p className="mt-1 font-display text-2xl font-semibold">{fact.value}</p>
              </div>
            ))}
          </div>

          <div className="app-card p-5">
            <h2 className="font-display text-xl font-semibold">About this stay</h2>
            <p className="mt-3 text-sm leading-relaxed">{stay.description}</p>
            {stay.kind === "shortlet" ? (
              <p className="mt-3 text-sm text-muted">
                Light: {stay.lightAvailability || "—"} · Security: {stay.security || "—"} ·
                Parking: {stay.parking || "—"}
              </p>
            ) : null}
            {stay.cautionFee ? (
              <p className="mt-2 text-sm">Caution fee: ₦{stay.cautionFee.toLocaleString()}</p>
            ) : null}
          </div>

          {stay.amenities?.length ? (
            <div className="app-card p-5">
              <h2 className="font-display text-xl font-semibold">Amenities</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {stay.amenities.map((amenity) => (
                  <span key={amenity} className="stay-chip">
                    {amenity}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {stay.customFields?.length ? (
            <ul className="app-card space-y-2 p-5 text-sm text-muted">
              {stay.customFields.map((field) => (
                <li key={field.label}>
                  <span className="font-semibold text-foreground">{field.label}: </span>
                  {field.value}
                </li>
              ))}
            </ul>
          ) : null}

          <StayDirections
            name={stay.name}
            lat={stay.location.lat}
            lng={stay.location.lng}
            address={[
              stay.location.address,
              stay.location.location,
              stay.location.landmark,
              stay.location.lga,
              stay.location.state,
              stay.location.country,
            ]
              .filter(Boolean)
              .join(", ")}
          />

          {stay.rules ? (
            <div className="app-card p-5">
              <h2 className="font-display text-xl font-semibold">Rules and regulations</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{stay.rules}</p>
              <p className="mt-3 text-sm text-muted">
                Grace period {stay.graceMinutes} minutes after check-out.
              </p>
            </div>
          ) : null}

          {stay.kind === "hotel" ? (
            <div className="space-y-3">
              <h2 className="font-display text-xl font-semibold">Rooms</h2>
              {units.map((unit) => (
                <button
                  key={unit.id}
                  type="button"
                  onClick={() => setUnitId(unit.id)}
                  className={`app-card w-full p-4 text-left ${
                    unitId === unit.id ? "ring-2 ring-teal" : ""
                  }`}
                >
                  <p className="font-semibold">
                    {unit.name} · {unit.roomType}
                  </p>
                  <p className="text-sm text-muted">₦{unit.nightlyAmount.toLocaleString()} / night</p>
                  {unit.services?.length ? (
                    <p className="mt-1 text-xs text-muted">Services: {unit.services.join(", ")}</p>
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}

          <div className="app-card p-5">
            <h2 className="font-display text-xl font-semibold">Guest reviews</h2>
            {reviews.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No public reviews yet.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {reviews.map((review) => (
                  <div key={review.id} className="rounded-lg border border-border p-3">
                    <p className="text-sm font-semibold">
                      {review.guestName} · {review.rating}/5
                    </p>
                    {review.comment ? (
                      <p className="text-sm text-muted">{review.comment}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="app-card p-5">
            <h2 className="font-display text-xl font-semibold">Ask the host</h2>
            <div className="mt-3 max-h-56 space-y-2 overflow-y-auto text-sm">
              {messages.map((message, index) => (
                <p key={`${message.body}-${index}`} className="rounded-lg bg-surface-dark/50 px-3 py-2">
                  <span className="font-semibold capitalize">{message.authorKind}: </span>
                  {message.body}
                </p>
              ))}
            </div>
            <textarea
              className="app-input mt-3 min-h-20"
              value={chat}
              onChange={(e) => setChat(e.target.value)}
              placeholder="Ask about the stay, check-in, or facilities"
            />
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                className="app-btn app-btn-primary w-full"
                onClick={() => sendChat(false)}
                disabled={busy}
              >
                Message host
              </button>
              {stay.aiSupportActive ? (
                <button
                  type="button"
                  className="app-btn app-btn-secondary w-full"
                  onClick={() => sendChat(true)}
                  disabled={busy}
                >
                  Ask AI support
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <aside className="app-card sticky top-24 h-fit space-y-4 p-5 shadow-[0_18px_40px_color-mix(in_srgb,var(--navy)_16%,transparent)]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal">
              Reserve
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold">Book this stay</h2>
          </div>
          {stay.kind === "hotel" ? (
            <Select
              label="Room"
              value={unitId}
              onChange={setUnitId}
              options={units.map((unit) => ({
                value: unit.id,
                label: `${unit.name} · ₦${unit.nightlyAmount.toLocaleString()}`,
              }))}
            />
          ) : (
            <p className="text-sm font-semibold">
              ₦{(stay.nightlyAmount || 0).toLocaleString()} / night
            </p>
          )}
          <div className="space-y-3">
            <DateField label="Check-in" value={checkIn} onChange={setCheckIn} min={todayIso()} />
            <DateField
              label="Check-out"
              value={checkOut}
              onChange={setCheckOut}
              min={checkIn || todayIso()}
            />
          </div>
          {occupied.length ? (
            <p className="text-xs text-muted">
              Closed nights include {occupied.slice(0, 8).join(", ")}
              {occupied.length > 8 ? "…" : ""}
            </p>
          ) : (
            <p className="text-xs text-muted">Calendar is open unless a date is listed as closed.</p>
          )}
          {quote ? (
            <div className="space-y-1 rounded-lg border border-border p-3 text-sm">
              <p>
                {quote.nights} night(s) · ₦{quote.stayTotal.toLocaleString()}
              </p>
              {quote.cautionFee ? <p>Caution: ₦{quote.cautionFee.toLocaleString()}</p> : null}
              {quote.vatAmount ? (
                <p>
                  Includes VAT {quote.vatRate}%: ₦{quote.vatAmount.toLocaleString()}
                </p>
              ) : null}
              <p className="font-semibold">Total payable: ₦{quote.grossAmount.toLocaleString()}</p>
              {open === false ? <p className="text-red-600">Those dates are not open.</p> : null}
            </div>
          ) : null}
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <button
            type="button"
            className="app-btn app-btn-primary w-full"
            disabled={busy || !checkIn || !checkOut || open === false}
            onClick={book}
          >
            {session?.user ? "Pay and book" : "Sign in to book"}
          </button>
          {selectedUnit?.description ? (
            <p className="text-xs text-muted">{selectedUnit.description}</p>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

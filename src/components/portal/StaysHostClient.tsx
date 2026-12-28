"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import EmptyState from "@/components/ui/EmptyState";
import DateField from "@/components/ui/DateField";
import Select from "@/components/ui/Select";
import { STAY_PERMISSIONS } from "@/lib/stay-permissions";
import {
  DEFAULT_STAY_COUNTRY,
  stayCountryOptions,
  stayRegionLabel,
  stayRegionOptions,
} from "@/lib/geo";

type Stay = {
  id: string;
  kind: "hotel" | "shortlet";
  name: string;
  description: string;
  status: string;
  parentId: string | null;
  isOwner?: boolean;
  permissions?: string[];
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
  amenities: string[];
  rules: string;
  images: { url: string; publicId?: string }[];
  logoUrl?: string;
  businessInfo?: {
    legalName?: string;
    cacNumber?: string;
    businessAddress?: string;
    authorizedRepName?: string;
    phone?: string;
  };
  channels?: Array<{
    key: string;
    name: string;
    enabled: boolean;
    listingUrl?: string;
    icalImportUrl?: string;
    lastSyncedAt?: string | null;
  }>;
  icalExportUrl?: string;
  customFields: { label: string; value: string }[];
  checkInTime: string;
  checkOutTime: string;
  graceMinutes: number;
  totalRooms?: number | null;
  nightlyAmount?: number | null;
  cautionFee?: number;
  roomsCount?: number | null;
  beds?: number | null;
  tvs?: number | null;
  bathrooms?: number | null;
  lightAvailability?: string;
  security?: string;
  parking?: string;
  aiSupportActive?: boolean;
};

type Unit = {
  id: string;
  name: string;
  roomType: string;
  nightlyAmount: number;
  status: string;
};

const TABS = [
  "details",
  "rooms",
  "calendar",
  "channels",
  "bookings",
  "chat",
  "team",
  "books",
  "ledger",
  "wallet",
  "ai",
] as const;

export default function StaysHostClient() {
  const searchParams = useSearchParams();
  const [stays, setStays] = useState<Stay[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [stay, setStay] = useState<Stay | null>(null);
  const [units, setUnits] = useState<Unit[]>([]);
  const [subsidiaries, setSubsidiaries] = useState<Stay[]>([]);
  const [tab, setTab] = useState<(typeof TABS)[number]>("details");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadList() {
    const res = await fetch("/api/portal/stays");
    const data = await res.json();
    const rows = data.stays || [];
    setStays(rows);
    if (!selectedId && rows[0]?.id) setSelectedId(rows[0].id);
  }

  async function loadStay(id: string) {
    const res = await fetch(`/api/portal/stays/${id}`);
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not load stay.");
      return;
    }
    setStay(data.stay);
    setUnits(data.units || []);
    setSubsidiaries(data.subsidiaries || []);
  }

  useEffect(() => {
    const reference = searchParams.get("reference") || searchParams.get("mock_ref") || "";
    if (searchParams.get("ai") && reference) {
      fetch(`/api/portal/payments/verify?reference=${encodeURIComponent(reference)}`).finally(
        () => loadList()
      );
      return;
    }
    loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    if (selectedId) loadStay(selectedId);
  }, [selectedId]);

  if (!stays.length) {
    return (
      <EmptyState
        title="No stay account yet"
        description="House In Hands admin creates the main hotel or shortlet account and assigns you as owner. Invited team members will see assigned properties here."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {stays.map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => setSelectedId(row.id)}
            className={`rounded-sm border px-3 py-1.5 text-sm ${
              selectedId === row.id ? "border-teal text-teal" : "border-sand"
            }`}
          >
            {row.name}
            {row.parentId ? " · subsidiary" : ""}
          </button>
        ))}
      </div>

      {stay ? (
        <>
          <div className="flex flex-wrap gap-2">
            {TABS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setTab(item)}
                className={`rounded-sm px-3 py-1.5 text-sm capitalize ${
                  tab === item ? "bg-teal text-white" : "bg-sand/70"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
          {message ? <p className="text-sm text-teal">{message}</p> : null}
          {error ? <p className="text-sm text-red-600">{error}</p> : null}

          {tab === "details" ? (
            <StayDetailsForm
              stay={stay}
              subsidiaries={subsidiaries}
              onSaved={() => {
                setMessage("Stay details saved.");
                loadStay(stay.id);
                loadList();
              }}
              onError={setError}
            />
          ) : null}
          {tab === "rooms" ? (
            <RoomsPanel stay={stay} units={units} onChanged={() => loadStay(stay.id)} />
          ) : null}
          {tab === "calendar" ? <CalendarPanel stay={stay} units={units} /> : null}
          {tab === "channels" ? (
            <ChannelsPanel stay={stay} units={units} onChanged={() => loadStay(stay.id)} />
          ) : null}
          {tab === "bookings" ? <BookingsPanel stayId={stay.id} /> : null}
          {tab === "chat" ? <ChatPanel stayId={stay.id} /> : null}
          {tab === "team" ? (
            <TeamPanel stay={stay} subsidiaries={subsidiaries} />
          ) : null}
          {tab === "books" ? <BooksPanel stayId={stay.id} /> : null}
          {tab === "ledger" ? <LedgerPanel stayId={stay.id} /> : null}
          {tab === "wallet" ? <WalletPanel stay={stay} /> : null}
          {tab === "ai" ? <AiPanel stayId={stay.id} /> : null}
        </>
      ) : null}
    </div>
  );
}

function StayDetailsForm({
  stay,
  subsidiaries,
  onSaved,
  onError,
}: {
  stay: Stay;
  subsidiaries: Stay[];
  onSaved: () => void;
  onError: (value: string) => void;
}) {
  const [form, setForm] = useState(stay);
  const [subName, setSubName] = useState("");
  const [subKind, setSubKind] = useState<"hotel" | "shortlet">(stay.kind);

  useEffect(() => setForm(stay), [stay]);

  async function save() {
    const res = await fetch(`/api/portal/stays/${stay.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name,
        description: form.description,
        location: form.location,
        amenities: form.amenities,
        rules: form.rules,
        images: form.images,
        customFields: form.customFields,
        checkInTime: form.checkInTime,
        checkOutTime: form.checkOutTime,
        graceMinutes: Number(form.graceMinutes),
        totalRooms: form.totalRooms != null ? Number(form.totalRooms) : undefined,
        nightlyAmount: form.nightlyAmount != null ? Number(form.nightlyAmount) : undefined,
        cautionFee: form.cautionFee != null ? Number(form.cautionFee) : undefined,
        logoUrl: form.logoUrl || "",
        roomsCount: form.roomsCount != null ? Number(form.roomsCount) : undefined,
        beds: form.beds != null ? Number(form.beds) : undefined,
        tvs: form.tvs != null ? Number(form.tvs) : undefined,
        bathrooms: form.bathrooms != null ? Number(form.bathrooms) : undefined,
        lightAvailability: form.lightAvailability,
        security: form.security,
        parking: form.parking,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onError(data.error || "Could not save.");
      return;
    }
    onSaved();
  }

  async function upload(file: File) {
    const body = new FormData();
    body.append("file", file);
    const res = await fetch("/api/portal/stays/upload", { method: "POST", body });
    const data = await res.json();
    if (!res.ok) {
      onError(data.error || "Upload failed.");
      return;
    }
    setForm((current) => ({
      ...current,
      images: [...(current.images || []), { url: data.url, publicId: data.publicId }],
    }));
  }

  async function uploadLogo(file: File) {
    const body = new FormData();
    body.append("file", file);
    const res = await fetch("/api/portal/stays/upload", { method: "POST", body });
    const data = await res.json();
    if (!res.ok) {
      onError(data.error || "Logo upload failed.");
      return;
    }
    setForm((current) => ({ ...current, logoUrl: data.url }));
  }

  function useCurrentLocation() {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((current) => ({
          ...current,
          location: {
            ...current.location,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          },
        }));
      },
      () => onError("Could not read current location.")
    );
  }

  async function createSubsidiary() {
    const res = await fetch(`/api/portal/stays/${stay.id}/subsidiaries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: subKind, name: subName }),
    });
    const data = await res.json();
    if (!res.ok) {
      onError(data.error || "Could not create subsidiary.");
      return;
    }
    setSubName("");
    onSaved();
  }

  return (
    <div className="space-y-4">
      <div className="app-card grid gap-3 p-4 sm:grid-cols-2">
        <input className="app-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input className="app-input" value={form.location.address || ""} placeholder="Address" onChange={(e) => setForm({ ...form, location: { ...form.location, address: e.target.value } })} />
        <input className="app-input" value={form.location.location || ""} placeholder="Location / area" onChange={(e) => setForm({ ...form, location: { ...form.location, location: e.target.value } })} />
        <input className="app-input" value={form.location.landmark || ""} placeholder="Landmark" onChange={(e) => setForm({ ...form, location: { ...form.location, landmark: e.target.value } })} />
        <Select
          value={form.location.country || DEFAULT_STAY_COUNTRY}
          onChange={(country) =>
            setForm({
              ...form,
              location: { ...form.location, country, state: "" },
            })
          }
          options={stayCountryOptions()}
          placeholder="Country"
        />
        <Select
          value={form.location.state || ""}
          onChange={(state) => setForm({ ...form, location: { ...form.location, state } })}
          options={stayRegionOptions(form.location.country || DEFAULT_STAY_COUNTRY, form.location.state)}
          placeholder={stayRegionLabel(form.location.country || DEFAULT_STAY_COUNTRY)}
        />
        <input className="app-input" value={form.location.lga || ""} placeholder="Local government" onChange={(e) => setForm({ ...form, location: { ...form.location, lga: e.target.value } })} />
        <input className="app-input" value={form.location.lat ?? ""} placeholder="Latitude" onChange={(e) => setForm({ ...form, location: { ...form.location, lat: Number(e.target.value) } })} />
        <input className="app-input" value={form.location.lng ?? ""} placeholder="Longitude" onChange={(e) => setForm({ ...form, location: { ...form.location, lng: Number(e.target.value) } })} />
        <button type="button" className="app-btn app-btn-secondary" onClick={useCurrentLocation}>
          Update to current location
        </button>
        <textarea className="app-input sm:col-span-2 min-h-24" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Description" />
        <textarea className="app-input sm:col-span-2 min-h-20" value={form.rules} onChange={(e) => setForm({ ...form, rules: e.target.value })} placeholder="Rules and regulations" />
        <input className="app-input" value={(form.amenities || []).join(", ")} placeholder="Properties / amenities, comma separated" onChange={(e) => setForm({ ...form, amenities: e.target.value.split(",").map((v) => v.trim()).filter(Boolean) })} />
        <input className="app-input" value={form.checkInTime} onChange={(e) => setForm({ ...form, checkInTime: e.target.value })} placeholder="Check-in" />
        <input className="app-input" value={form.checkOutTime} onChange={(e) => setForm({ ...form, checkOutTime: e.target.value })} placeholder="Check-out" />
        <input className="app-input" type="number" value={form.graceMinutes} onChange={(e) => setForm({ ...form, graceMinutes: Number(e.target.value) })} placeholder="Grace minutes" />
        {stay.kind === "hotel" ? (
          <>
            <input className="app-input" type="number" value={form.totalRooms ?? ""} onChange={(e) => setForm({ ...form, totalRooms: Number(e.target.value) })} placeholder="Total rooms" />
            <input className="app-input" type="number" value={form.cautionFee ?? ""} onChange={(e) => setForm({ ...form, cautionFee: Number(e.target.value) })} placeholder="Caution fee" />
          </>
        ) : (
          <>
            <input className="app-input" type="number" value={form.nightlyAmount ?? ""} onChange={(e) => setForm({ ...form, nightlyAmount: Number(e.target.value) })} placeholder="Amount per night" />
            <input className="app-input" type="number" value={form.cautionFee ?? ""} onChange={(e) => setForm({ ...form, cautionFee: Number(e.target.value) })} placeholder="Caution fee" />
            <input className="app-input" type="number" value={form.roomsCount ?? ""} onChange={(e) => setForm({ ...form, roomsCount: Number(e.target.value) })} placeholder="Number of rooms" />
            <input className="app-input" type="number" value={form.beds ?? ""} onChange={(e) => setForm({ ...form, beds: Number(e.target.value) })} placeholder="Beds" />
            <input className="app-input" type="number" value={form.tvs ?? ""} onChange={(e) => setForm({ ...form, tvs: Number(e.target.value) })} placeholder="TVs" />
            <input className="app-input" type="number" value={form.bathrooms ?? ""} onChange={(e) => setForm({ ...form, bathrooms: Number(e.target.value) })} placeholder="Bathrooms" />
            <input className="app-input" value={form.lightAvailability || ""} onChange={(e) => setForm({ ...form, lightAvailability: e.target.value })} placeholder="Light availability" />
            <input className="app-input" value={form.security || ""} onChange={(e) => setForm({ ...form, security: e.target.value })} placeholder="Security" />
            <input className="app-input" value={form.parking || ""} onChange={(e) => setForm({ ...form, parking: e.target.value })} placeholder="Parking" />
          </>
        )}
        <input className="app-input sm:col-span-2" value={(form.customFields || []).map((f) => `${f.label}: ${f.value}`).join(" | ")} placeholder="Custom fields as Label: Value | Label: Value" onChange={(e) => setForm({ ...form, customFields: e.target.value.split("|").map((part) => { const [label, ...rest] = part.split(":"); return { label: (label || "").trim(), value: rest.join(":").trim() }; }).filter((f) => f.label) })} />
        <label className="text-sm sm:col-span-2">
          Business logo for receipts
          <input
            className="mt-1 block"
            type="file"
            accept="image/*"
            onChange={(e) => e.target.files?.[0] && uploadLogo(e.target.files[0])}
          />
        </label>
        {form.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={form.logoUrl} alt="Business logo" className="h-16 w-16 rounded-sm object-contain" />
        ) : (
          <p className="text-sm text-muted">Receipts use the first property photo until a logo is uploaded.</p>
        )}
        {stay.businessInfo?.legalName || stay.businessInfo?.cacNumber ? (
          <p className="sm:col-span-2 text-sm text-muted">
            Receipts show {stay.businessInfo.legalName || stay.name}
            {stay.businessInfo.cacNumber ? ` · CAC ${stay.businessInfo.cacNumber}` : ""}
            {stay.businessInfo.phone ? ` · ${stay.businessInfo.phone}` : ""}
          </p>
        ) : null}
        <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <div className="sm:col-span-2 flex flex-wrap gap-2">
          {(form.images || []).map((image) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={image.url} src={image.url} alt="" className="h-16 w-16 rounded-sm object-cover" />
          ))}
        </div>
        <button type="button" className="app-btn app-btn-primary" onClick={save}>
          Save details
        </button>
      </div>

      {stay.isOwner && !stay.parentId ? (
        <div className="app-card space-y-3 p-4">
          <h3 className="font-semibold">Subsidiaries</h3>
          {subsidiaries.map((child) => (
            <p key={child.id} className="text-sm">
              {child.name} · {child.kind} · {child.status}
            </p>
          ))}
          <div className="grid gap-2 sm:grid-cols-3">
            <input className="app-input" value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="Subsidiary name" />
            <Select
              value={subKind}
              onChange={(value) => setSubKind(value as "hotel" | "shortlet")}
              options={[
                { value: "hotel", label: "Hotel" },
                { value: "shortlet", label: "Shortlet" },
              ]}
            />
            <button type="button" className="app-btn app-btn-secondary" onClick={createSubsidiary}>
              Add subsidiary
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function RoomsPanel({
  stay,
  units,
  onChanged,
}: {
  stay: Stay;
  units: Unit[];
  onChanged: () => void;
}) {
  const [name, setName] = useState("");
  const [roomType, setRoomType] = useState("Standard");
  const [nightlyAmount, setNightlyAmount] = useState("");
  const [description, setDescription] = useState("");
  const [amenities, setAmenities] = useState("");
  const [services, setServices] = useState("");
  const [rules, setRules] = useState("");
  if (stay.kind !== "hotel") {
    return <p className="text-sm text-muted">Shortlets are booked as a whole property. Use Details for nightly rate and caution.</p>;
  }
  async function addRoom() {
    await fetch(`/api/portal/stays/${stay.id}/units`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        roomType,
        nightlyAmount: Number(nightlyAmount),
        description,
        amenities: amenities.split(",").map((v) => v.trim()).filter(Boolean),
        services: services.split(",").map((v) => v.trim()).filter(Boolean),
        rules,
      }),
    });
    setName("");
    setNightlyAmount("");
    setDescription("");
    onChanged();
  }
  return (
    <div className="space-y-3">
      <div className="app-card grid gap-2 p-4 sm:grid-cols-2">
        <input className="app-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Room name" />
        <input className="app-input" value={roomType} onChange={(e) => setRoomType(e.target.value)} placeholder="Type" />
        <input className="app-input" value={nightlyAmount} onChange={(e) => setNightlyAmount(e.target.value)} placeholder="Amount per night" />
        <input className="app-input" value={amenities} onChange={(e) => setAmenities(e.target.value)} placeholder="Properties in room, comma separated" />
        <input className="app-input" value={services} onChange={(e) => setServices(e.target.value)} placeholder="Services rendered, comma separated" />
        <input className="app-input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Room description" />
        <textarea className="app-input sm:col-span-2 min-h-16" value={rules} onChange={(e) => setRules(e.target.value)} placeholder="Room rules" />
        <button type="button" className="app-btn app-btn-primary" onClick={addRoom}>
          Add room
        </button>
      </div>
      {units.map((unit) => (
        <div key={unit.id} className="app-card p-4 text-sm">
          {unit.name} · {unit.roomType} · ₦{unit.nightlyAmount.toLocaleString()} · {unit.status}
        </div>
      ))}
    </div>
  );
}

function CalendarPanel({ stay, units }: { stay: Stay; units: Unit[] }) {
  const [unitId, setUnitId] = useState(units[0]?.id || "");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [occupied, setOccupied] = useState<string[]>([]);

  async function load() {
    const params = new URLSearchParams();
    if (unitId) params.set("unitId", unitId);
    const res = await fetch(`/api/portal/stays/${stay.id}/calendar?${params.toString()}`);
    const data = await res.json();
    setOccupied(data.occupied || []);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stay.id, unitId]);

  async function block() {
    await fetch(`/api/portal/stays/${stay.id}/calendar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ unitId, startDate, endDate, reason: "Blocked by host" }),
    });
    load();
  }

  return (
    <div className="app-card space-y-3 p-4">
      {stay.kind === "hotel" ? (
        <Select
          value={unitId}
          onChange={setUnitId}
          options={units.map((unit) => ({ value: unit.id, label: unit.name }))}
        />
      ) : null}
      <p className="text-sm text-muted">
        Closed nights: {occupied.length ? occupied.join(", ") : "none in the next 90 days"}
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        <DateField label="Block from" value={startDate} onChange={setStartDate} />
        <DateField label="Block until" value={endDate} onChange={setEndDate} />
        <button type="button" className="app-btn app-btn-secondary self-end" onClick={block}>
          Block dates
        </button>
      </div>
    </div>
  );
}

function BookingsPanel({ stayId }: { stayId: string }) {
  const [rows, setRows] = useState<Array<Record<string, string | number | null>>>([]);
  const [activeId, setActiveId] = useState("");
  const [itemsText, setItemsText] = useState("Bed:1:good\nTV:1:good\nKeys:1:good");
  const [signedName, setSignedName] = useState("");
  const [percent, setPercent] = useState("50");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    const res = await fetch(`/api/portal/stays/${stayId}/bookings`);
    const data = await res.json();
    setRows(data.bookings || []);
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stayId]);

  function parseItems() {
    return itemsText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [name, quantity, condition] = line.split(":");
        return {
          name: (name || "").trim(),
          quantity: Number(quantity || 1),
          condition: (condition || "good").trim(),
          notes: "",
        };
      });
  }

  async function saveInventory(bookingId: string, phase: "check_in" | "check_out") {
    const res = await fetch(`/api/portal/stays/bookings/${bookingId}/inventory`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phase, items: parseItems(), signedName }),
    });
    const data = await res.json();
    setMessage(res.ok ? "Inventory listed and signed. Waiting for the guest to confirm." : data.error);
    if (res.ok) load();
  }

  async function cautionAction(bookingId: string, action: string, extra?: Record<string, unknown>) {
    const res = await fetch(`/api/portal/stays/bookings/${bookingId}/caution`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, note, ...extra }),
    });
    const data = await res.json();
    setMessage(res.ok ? "Caution update saved." : data.error);
    if (res.ok) load();
  }

  async function uploadEvidence(bookingId: string, file: File) {
    const body = new FormData();
    body.append("file", file);
    const uploaded = await fetch(`/api/portal/stays/bookings/${bookingId}/upload`, {
      method: "POST",
      body,
    }).then((r) => r.json());
    if (!uploaded.url) {
      setMessage(uploaded.error || "Upload failed.");
      return;
    }
    await cautionAction(bookingId, "add_evidence", { evidenceUrl: uploaded.url });
  }

  return (
    <div className="space-y-2">
      {message ? <p className="text-sm text-teal">{message}</p> : null}
      {rows.map((row) => (
        <div key={String(row.id)} className="app-card p-4 text-sm">
          <button type="button" className="text-left" onClick={() => setActiveId(String(row.id))}>
            {String(row.guestName)} · {String(row.unitName)} · {String(row.checkIn).slice(0, 10)} →{" "}
            {String(row.checkOut).slice(0, 10)} · {String(row.status)} · {String(row.channel || "hih")} · ₦
            {Number(row.grossAmount).toLocaleString()}
          </button>
          {row.paymentId ? (
            <p className="mt-2">
              <a
                href={`/api/portal/payments/${String(row.paymentId)}/receipt/pdf`}
                className="text-teal underline"
              >
                Download receipt {row.receiptNumber ? String(row.receiptNumber) : ""}
              </a>
            </p>
          ) : null}
          {activeId === String(row.id) ? (
            <div className="mt-3 space-y-2">
              <textarea className="app-input min-h-20" value={itemsText} onChange={(e) => setItemsText(e.target.value)} />
              <input className="app-input" placeholder="Host full name to sign" value={signedName} onChange={(e) => setSignedName(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                <button type="button" className="app-btn app-btn-secondary" onClick={() => saveInventory(String(row.id), "check_in")}>
                  Sign check-in inventory
                </button>
                <button type="button" className="app-btn app-btn-secondary" onClick={() => saveInventory(String(row.id), "check_out")}>
                  Sign check-out inventory
                </button>
              </div>
              {Number(row.cautionFee) > 0 ? (
                <div className="space-y-2">
                  <textarea className="app-input min-h-16" placeholder="Caution note" value={note} onChange={(e) => setNote(e.target.value)} />
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="app-btn app-btn-primary" onClick={() => cautionAction(String(row.id), "mark_eligible")}>
                      Mark eligible for full refund
                    </button>
                    <button type="button" className="app-btn app-btn-secondary" onClick={() => cautionAction(String(row.id), "open_dispute")}>
                      Not eligible · open dispute
                    </button>
                    <input className="app-input w-24" value={percent} onChange={(e) => setPercent(e.target.value)} />
                    <button type="button" className="app-btn app-btn-secondary" onClick={() => cautionAction(String(row.id), "propose_percent", { percent: Number(percent) })}>
                      Propose refund %
                    </button>
                    <button type="button" className="app-btn app-btn-secondary" onClick={() => cautionAction(String(row.id), "consent")}>
                      Consent
                    </button>
                    <button type="button" className="app-btn app-btn-secondary" onClick={() => cautionAction(String(row.id), "escalate")}>
                      Escalate to HIH
                    </button>
                    <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && uploadEvidence(String(row.id), e.target.files[0])} />
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function LedgerPanel({ stayId }: { stayId: string }) {
  const [data, setData] = useState<{
    chartOfAccounts: Array<{ code: string; name: string; type: string }>;
    trialBalance: Array<{ code: string; name: string; debit: number; credit: number; balance: number }>;
    profitAndLoss: { income: number; expenses: number; netProfit: number };
    balanceSheet: { assets: number; liabilities: number; equity: number; balanced: boolean };
    audit: { booksBalance: boolean; statement: string; journalCount: number };
    vatReturn: { taxableSales: number; outputVat: number; netVatPayable: number; status: string };
    journals: Array<{ description: string; lines: Array<{ accountCode: string; debit: number; credit: number }> }>;
  } | null>(null);

  async function load() {
    const res = await fetch(`/api/portal/stays/${stayId}/ledger`);
    setData(await res.json());
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stayId]);

  async function fileVat() {
    await fetch(`/api/portal/stays/${stayId}/ledger`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    load();
  }

  if (!data?.trialBalance) return <p className="text-sm text-muted">Loading ledger…</p>;
  return (
    <div className="space-y-4">
      <div className="app-card p-4 text-sm">
        <h3 className="font-semibold">Audit statement</h3>
        <p className="mt-1">{data.audit.statement}</p>
        <p>Journals: {data.audit.journalCount}</p>
      </div>
      <div className="app-card p-4 text-sm">
        <h3 className="font-semibold">Chart of accounts</h3>
        {data.chartOfAccounts.map((row) => (
          <p key={row.code}>
            {row.code} · {row.name} · {row.type}
          </p>
        ))}
      </div>
      <div className="app-card p-4 text-sm">
        <h3 className="font-semibold">Trial balance</h3>
        {data.trialBalance.map((row) => (
          <p key={row.code}>
            {row.code} {row.name} · Dr ₦{row.debit.toLocaleString()} · Cr ₦{row.credit.toLocaleString()} · Bal ₦{row.balance.toLocaleString()}
          </p>
        ))}
      </div>
      <div className="app-card p-4 text-sm">
        <h3 className="font-semibold">Profit and loss</h3>
        <p>Income ₦{data.profitAndLoss.income.toLocaleString()}</p>
        <p>Expenses ₦{data.profitAndLoss.expenses.toLocaleString()}</p>
        <p>Net profit ₦{data.profitAndLoss.netProfit.toLocaleString()}</p>
      </div>
      <div className="app-card p-4 text-sm">
        <h3 className="font-semibold">Balance sheet</h3>
        <p>Assets ₦{data.balanceSheet.assets.toLocaleString()}</p>
        <p>Liabilities ₦{data.balanceSheet.liabilities.toLocaleString()}</p>
        <p>Equity ₦{data.balanceSheet.equity.toLocaleString()}</p>
        <p>{data.balanceSheet.balanced ? "Balance sheet balances." : "Balance sheet is out of balance."}</p>
      </div>
      <div className="app-card p-4 text-sm">
        <h3 className="font-semibold">VAT return</h3>
        <p>Taxable sales ₦{Number(data.vatReturn?.taxableSales || 0).toLocaleString()}</p>
        <p>Output VAT ₦{Number(data.vatReturn?.outputVat || 0).toLocaleString()}</p>
        <p>Net VAT payable ₦{Number(data.vatReturn?.netVatPayable || 0).toLocaleString()}</p>
        <p>Status: {data.vatReturn?.status || "draft"}</p>
        <button type="button" className="app-btn app-btn-primary mt-2" onClick={fileVat}>
          File VAT return
        </button>
      </div>
    </div>
  );
}

function ChatPanel({ stayId }: { stayId: string }) {
  const [threads, setThreads] = useState<Array<{ guestUserId: string; guestName: string; lastPreview: string }>>([]);
  const [guestUserId, setGuestUserId] = useState("");
  const [messages, setMessages] = useState<Array<{ authorKind: string; body: string }>>([]);
  const [body, setBody] = useState("");

  useEffect(() => {
    fetch(`/api/portal/stays/${stayId}/chat`)
      .then((res) => res.json())
      .then((data) => setThreads(data.threads || []));
  }, [stayId]);

  async function openThread(id: string) {
    setGuestUserId(id);
    const res = await fetch(`/api/portal/stays/${stayId}/chat?guestUserId=${id}`);
    const data = await res.json();
    setMessages(data.messages || []);
  }

  async function reply() {
    await fetch(`/api/portal/stays/${stayId}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body, guestUserId }),
    });
    setBody("");
    openThread(guestUserId);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
      <div className="space-y-2">
        {threads.map((thread) => (
          <button key={thread.guestUserId} type="button" className="app-card w-full p-3 text-left text-sm" onClick={() => openThread(thread.guestUserId)}>
            <p className="font-semibold">{thread.guestName}</p>
            <p className="text-muted">{thread.lastPreview}</p>
          </button>
        ))}
      </div>
      <div className="app-card p-4">
        {messages.map((message, index) => (
          <p key={`${message.body}-${index}`} className="text-sm">
            <span className="font-semibold capitalize">{message.authorKind}: </span>
            {message.body}
          </p>
        ))}
        {guestUserId ? (
          <>
            <textarea className="app-input mt-3 min-h-20" value={body} onChange={(e) => setBody(e.target.value)} />
            <button type="button" className="app-btn app-btn-primary mt-2" onClick={reply}>
              Reply
            </button>
          </>
        ) : (
          <p className="text-sm text-muted">Select a guest conversation.</p>
        )}
      </div>
    </div>
  );
}

function TeamPanel({ stay, subsidiaries }: { stay: Stay; subsidiaries: Stay[] }) {
  const [email, setEmail] = useState("");
  const [propertyId, setPropertyId] = useState(stay.id);
  const [members, setMembers] = useState<Array<{ email: string; propertyId: string; status: string }>>([]);
  const options = useMemo(
    () => [{ id: stay.id, name: stay.name }, ...subsidiaries.map((s) => ({ id: s.id, name: s.name }))],
    [stay, subsidiaries]
  );

  async function load() {
    const res = await fetch(`/api/portal/stays/${stay.id}/team`);
    const data = await res.json();
    setMembers(data.members || []);
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stay.id]);

  async function invite() {
    await fetch(`/api/portal/stays/${stay.id}/team`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        propertyIds: [propertyId],
        permissions: [...STAY_PERMISSIONS],
      }),
    });
    setEmail("");
    load();
  }

  return (
    <div className="space-y-3">
      <div className="app-card grid gap-2 p-4 sm:grid-cols-3">
        <input className="app-input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Team member email" />
        <Select
          value={propertyId}
          onChange={setPropertyId}
          options={options.map((row) => ({ value: row.id, label: row.name }))}
        />
        <button type="button" className="app-btn app-btn-primary" onClick={invite}>
          Invite
        </button>
      </div>
      {members.map((member) => (
        <p key={`${member.email}-${member.propertyId}`} className="text-sm">
          {member.email} · {member.status}
        </p>
      ))}
    </div>
  );
}

function BooksPanel({ stayId }: { stayId: string }) {
  const [data, setData] = useState<{
    sales: Array<{ id: string; guestName: string; grossAmount: number; netAmount: number; receiptNumber?: string | null; paymentId?: string | null; channel?: string }>;
    customers: Array<{ email: string; stays: number; spent: number }>;
    receipts: Array<{ receiptNumber: string; amount: number; paymentId?: string | null }>;
    ledger: Array<{ description: string; amount: number; direction: string }>;
    balanceSheet: Record<string, number | string | null>;
  } | null>(null);
  useEffect(() => {
    fetch(`/api/portal/stays/${stayId}/accounting`)
      .then((res) => res.json())
      .then(setData);
  }, [stayId]);
  if (!data?.balanceSheet) return <p className="text-sm text-muted">Loading books…</p>;
  return (
    <div className="space-y-4">
      <div className="app-card grid gap-2 p-4 sm:grid-cols-3 text-sm">
        <p>Available: ₦{Number(data.balanceSheet.availableBalance || 0).toLocaleString()}</p>
        <p>Sales: ₦{Number(data.balanceSheet.salesTotal || 0).toLocaleString()}</p>
        <p>Net: ₦{Number(data.balanceSheet.netTotal || 0).toLocaleString()}</p>
        <p>HIH fees: ₦{Number(data.balanceSheet.feeTotal || 0).toLocaleString()}</p>
        <p>Caution collected: ₦{Number(data.balanceSheet.cautionTotal || 0).toLocaleString()}</p>
        <p>Withdrawn: ₦{Number(data.balanceSheet.totalWithdrawn || 0).toLocaleString()}</p>
      </div>
      <div className="app-card p-4">
        <h3 className="font-semibold">Sales records</h3>
        {data.sales.map((row) => (
          <p key={row.id} className="text-sm">
            {row.guestName} · ₦{row.grossAmount.toLocaleString()} · net ₦{row.netAmount.toLocaleString()} · {row.channel || "hih"} ·{" "}
            {row.paymentId ? (
              <a className="text-teal underline" href={`/api/portal/payments/${row.paymentId}/receipt/pdf`}>
                {row.receiptNumber || "receipt"}
              </a>
            ) : (
              row.receiptNumber || "no receipt"
            )}
          </p>
        ))}
      </div>
      <div className="app-card p-4">
        <h3 className="font-semibold">Customer records</h3>
        {data.customers.map((row) => (
          <p key={row.email} className="text-sm">
            {row.email} · {row.stays} stay(s) · ₦{row.spent.toLocaleString()}
          </p>
        ))}
      </div>
      <div className="app-card p-4">
        <h3 className="font-semibold">Accounting record</h3>
        {data.ledger.map((row, index) => (
          <p key={`${row.description}-${index}`} className="text-sm">
            {row.direction} · ₦{row.amount.toLocaleString()} · {row.description}
          </p>
        ))}
      </div>
    </div>
  );
}

function ChannelsPanel({
  stay,
  units,
  onChanged,
}: {
  stay: Stay;
  units: Unit[];
  onChanged: () => void;
}) {
  const [channels, setChannels] = useState(stay.channels || []);
  const [icalExportUrl, setIcalExportUrl] = useState(stay.icalExportUrl || "");
  const [bookings, setBookings] = useState<Array<Record<string, string | number | null>>>([]);
  const [message, setMessage] = useState("");
  const [unitId, setUnitId] = useState(units[0]?.id || "");
  const [channel, setChannel] = useState("airbnb");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [reservationId, setReservationId] = useState("");

  async function load() {
    const res = await fetch(`/api/portal/stays/${stay.id}/channels`);
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || "Could not load channels.");
      return;
    }
    setChannels(data.channels || []);
    setIcalExportUrl(data.icalExportUrl || "");
    setBookings(data.bookings || []);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stay.id]);

  async function save() {
    const res = await fetch(`/api/portal/stays/${stay.id}/channels`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channels }),
    });
    const data = await res.json();
    setMessage(res.ok ? "Channels saved." : data.error);
    if (res.ok) {
      setIcalExportUrl(data.icalExportUrl || icalExportUrl);
      onChanged();
    }
  }

  async function sync(channelKey: string) {
    const res = await fetch(`/api/portal/stays/${stay.id}/channels`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "sync", channel: channelKey, unitId: unitId || undefined }),
    });
    const data = await res.json();
    setMessage(res.ok ? `Imported ${data.imported} blocked date range(s).` : data.error);
    if (res.ok) load();
  }

  async function addBooking() {
    const res = await fetch(`/api/portal/stays/${stay.id}/channels`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_booking",
        channel,
        unitId: unitId || undefined,
        checkIn,
        checkOut,
        guestName,
        guestEmail,
        channelReservationId: reservationId,
      }),
    });
    const data = await res.json();
    setMessage(res.ok ? "Channel booking saved and dates locked." : data.error);
    if (res.ok) {
      setGuestName("");
      setReservationId("");
      load();
    }
  }

  async function cancelBooking(bookingId: string) {
    const res = await fetch(`/api/portal/stays/${stay.id}/channels`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel_booking", bookingId }),
    });
    const data = await res.json();
    setMessage(res.ok ? "Channel booking cancelled." : data.error);
    if (res.ok) load();
  }

  return (
    <div className="space-y-4">
      {message ? <p className="text-sm text-teal">{message}</p> : null}
      <div className="app-card space-y-3 p-4">
        <h3 className="font-semibold">Channel manager</h3>
        <p className="text-sm text-muted">
          Connect Airbnb, Booking.com, Expedia, walk-in, and other calendars. Export this House In Hands
          calendar so other channels stay blocked when a guest books here.
        </p>
        {icalExportUrl ? (
          <p className="break-all text-sm">
            iCal export:{" "}
            <a className="text-teal underline" href={icalExportUrl}>
              {icalExportUrl}
            </a>
          </p>
        ) : null}
        {stay.kind === "hotel" ? (
          <Select
            value={unitId}
            onChange={setUnitId}
            options={units.map((unit) => ({ value: unit.id, label: unit.name }))}
          />
        ) : null}
        {channels.map((row, index) => (
          <div key={row.key} className="grid gap-2 rounded-sm border border-sand p-3 sm:grid-cols-2">
            <p className="font-medium sm:col-span-2">
              {row.name} {row.enabled ? "" : "· paused"}
            </p>
            <label className="text-sm">
              <input
                type="checkbox"
                checked={row.enabled}
                onChange={(e) =>
                  setChannels((current) =>
                    current.map((item, i) => (i === index ? { ...item, enabled: e.target.checked } : item))
                  )
                }
              />{" "}
              Enabled
            </label>
            <input
              className="app-input"
              placeholder="Listing URL"
              value={row.listingUrl || ""}
              onChange={(e) =>
                setChannels((current) =>
                  current.map((item, i) => (i === index ? { ...item, listingUrl: e.target.value } : item))
                )
              }
            />
            {row.key !== "hih" && row.key !== "walk_in" ? (
              <>
                <input
                  className="app-input sm:col-span-2"
                  placeholder="iCal import URL"
                  value={row.icalImportUrl || ""}
                  onChange={(e) =>
                    setChannels((current) =>
                      current.map((item, i) =>
                        i === index ? { ...item, icalImportUrl: e.target.value } : item
                      )
                    )
                  }
                />
                <button type="button" className="app-btn app-btn-secondary" onClick={() => sync(row.key)}>
                  Sync calendar
                </button>
                <p className="text-xs text-muted self-center">
                  {row.lastSyncedAt ? `Last synced ${String(row.lastSyncedAt).slice(0, 16)}` : "Not synced yet"}
                </p>
              </>
            ) : null}
          </div>
        ))}
        <button type="button" className="app-btn app-btn-primary" onClick={save}>
          Save channels
        </button>
      </div>

      <div className="app-card grid gap-2 p-4 sm:grid-cols-2">
        <h3 className="font-semibold sm:col-span-2">Add a channel or walk-in booking</h3>
        <Select
          value={channel}
          onChange={setChannel}
          options={[
            { value: "airbnb", label: "Airbnb" },
            { value: "booking.com", label: "Booking.com" },
            { value: "expedia", label: "Expedia" },
            { value: "google", label: "Google Hotels" },
            { value: "walk_in", label: "Walk-in" },
            { value: "other", label: "Other" },
          ]}
        />
        <input className="app-input" value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Guest name" />
        <input className="app-input" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} placeholder="Guest email" />
        <input className="app-input" value={reservationId} onChange={(e) => setReservationId(e.target.value)} placeholder="Channel reservation ID" />
        <DateField label="Check-in" value={checkIn} onChange={setCheckIn} />
        <DateField label="Check-out" value={checkOut} onChange={setCheckOut} />
        <button type="button" className="app-btn app-btn-primary" onClick={addBooking}>
          Lock dates for this booking
        </button>
      </div>

      <div className="app-card space-y-2 p-4">
        <h3 className="font-semibold">Channel bookings</h3>
        {bookings.length === 0 ? <p className="text-sm text-muted">No channel bookings yet.</p> : null}
        {bookings.map((row) => (
          <div key={String(row.id)} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p>
              {String(row.guestName)} · {String(row.channel)} · {String(row.checkIn).slice(0, 10)} →{" "}
              {String(row.checkOut).slice(0, 10)} · {String(row.status)}
            </p>
            {row.status !== "cancelled" ? (
              <button type="button" className="app-btn app-btn-secondary" onClick={() => cancelBooking(String(row.id))}>
                Cancel
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function WalletPanel({ stay }: { stay: Stay }) {
  const [banks, setBanks] = useState<Array<{ code: string; name: string }>>([]);
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [amount, setAmount] = useState("");
  const [legalName, setLegalName] = useState("");
  const [cacNumber, setCacNumber] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    fetch("/api/portal/wallet/bank")
      .then((res) => res.json())
      .then((data) => setBanks(data.banks || []));
  }, []);

  async function submitBank() {
    const bank = banks.find((row) => row.code === bankCode);
    const res = await fetch(`/api/portal/stays/${stay.id}/bank`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bankCode,
        bankName: bank?.name || "",
        accountNumber,
        accountName,
      }),
    });
    const data = await res.json();
    setNote(res.ok ? "Bank update submitted for House In Hands review." : data.error);
  }

  async function submitBusiness() {
    const res = await fetch(`/api/portal/stays/${stay.id}/business`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ legalName, cacNumber }),
    });
    const data = await res.json();
    setNote(res.ok ? "Business information submitted for review." : data.error);
  }

  async function withdraw() {
    const res = await fetch(`/api/portal/stays/${stay.id}/withdraw`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: Number(amount) }),
    });
    const data = await res.json();
    setNote(res.ok ? data.message || "Withdrawal requested." : data.error);
  }

  return (
    <div className="space-y-4">
      <div className="app-card grid gap-2 p-4 sm:grid-cols-2">
        <Select
          value={bankCode}
          onChange={setBankCode}
          options={banks.map((bank) => ({ value: bank.code, label: bank.name }))}
          placeholder="Bank"
        />
        <input className="app-input" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder="Account number" />
        <input className="app-input" value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder="Account name" />
        <button type="button" className="app-btn app-btn-secondary" onClick={submitBank}>
          Submit bank for review
        </button>
      </div>
      <div className="app-card grid gap-2 p-4 sm:grid-cols-2">
        <input className="app-input" value={legalName} onChange={(e) => setLegalName(e.target.value)} placeholder="Legal business name" />
        <input className="app-input" value={cacNumber} onChange={(e) => setCacNumber(e.target.value)} placeholder="CAC number" />
        <button type="button" className="app-btn app-btn-secondary" onClick={submitBusiness}>
          Submit business info for review
        </button>
      </div>
      <div className="app-card grid gap-2 p-4 sm:grid-cols-2">
        <input className="app-input" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Withdraw amount" />
        <button type="button" className="app-btn app-btn-primary" onClick={withdraw}>
          Withdraw to saved bank
        </button>
      </div>
      {note ? <p className="text-sm text-teal">{note}</p> : null}
    </div>
  );
}

function AiPanel({ stayId }: { stayId: string }) {
  const [info, setInfo] = useState<{ active: boolean; until?: string | null; monthlyFee: number } | null>(null);
  useEffect(() => {
    fetch(`/api/portal/stays/${stayId}/ai`)
      .then((res) => res.json())
      .then(setInfo);
  }, [stayId]);
  async function subscribe() {
    const res = await fetch(`/api/portal/stays/${stayId}/ai`, { method: "POST" });
    const data = await res.json();
    if (data.authorizationUrl) window.location.href = data.authorizationUrl;
  }
  if (!info) return <p className="text-sm text-muted">Loading AI subscription…</p>;
  return (
    <div className="app-card p-4">
      <p className="text-sm">
        {info.active
          ? `AI guest support is active until ${String(info.until).slice(0, 10)}.`
          : "AI guest support is not active."}
      </p>
      <p className="mt-2 text-sm text-muted">Monthly fee: ₦{info.monthlyFee.toLocaleString()}</p>
      <button type="button" className="app-btn app-btn-primary mt-3" onClick={subscribe}>
        Subscribe / renew AI support
      </button>
    </div>
  );
}

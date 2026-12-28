"use client";

import { useEffect, useState } from "react";
import Select from "@/components/ui/Select";
import { useSession } from "next-auth/react";
import { hasPermission } from "@/lib/rbac";
import {
  DEFAULT_STAY_COUNTRY,
  stayCountryOptions,
  stayRegionLabel,
  stayRegionOptions,
} from "@/lib/geo";

type Stay = {
  id: string;
  kind: string;
  name: string;
  status: string;
  feeMode: string;
  feePercent: number;
  feeCap: number;
  ownerEmail?: string;
  ownerName?: string;
  ownerProfileId?: string;
  ownerProfileStatus?: string;
  parentId?: string | null;
  unavailable?: boolean;
  salesTotal?: number;
  netTotal?: number;
  feeTotal?: number;
  bookings?: number;
  description?: string;
  cautionFee?: number;
  nightlyAmount?: number | null;
  businessInfo?: {
    legalName?: string;
    cacNumber?: string;
    businessAddress?: string;
    authorizedRepName?: string;
    phone?: string;
  };
  location?: { address?: string; state?: string; lga?: string };
};

type Business = {
  ownerProfileId: string;
  ownerName: string;
  ownerEmail: string;
  ownerProfileStatus: string;
  propertyCount: number;
  salesTotal: number;
  netTotal: number;
  feeTotal: number;
  properties: Stay[];
};

type StayDetail = {
  stay: Stay;
  units: Array<{ id: string; name: string; roomType: string; nightlyAmount: number; status: string }>;
  members: Array<{ email: string; role: string; status: string }>;
  bookings: Array<{
    id: string;
    guestName: string;
    guestEmail: string;
    unitName: string;
    status: string;
    grossAmount: number;
    netAmount: number;
    checkIn: string;
    checkOut: string;
  }>;
  reviews: Array<{ id: string; guestName: string; rating: number; comment: string }>;
  messages: Array<{ authorKind: string; body: string }>;
  cautions: Array<{ id: string; status: string; cautionAmount: number }>;
  audits: Array<{ action: string; summary: string; createdAt: string }>;
  sales: { bookings: number; salesTotal: number; netTotal: number; feeTotal: number; cautionTotal: number };
  wallet: { availableBalance: number; lockedBalance: number; totalCredited: number; totalWithdrawn: number };
};

type Change = {
  id: string;
  kind: string;
  status: string;
  propertyName: string;
  ownerEmail: string;
  payload: Record<string, unknown>;
};

type CautionCase = {
  id: string;
  propertyName: string;
  guestName: string;
  cautionAmount: number;
  status: string;
  hostNote?: string;
  guestNote?: string;
  proposedPercent?: number | null;
  evidence?: Array<{ url: string; note: string }>;
  inventories?: Array<{
    phase: string;
    items: Array<{ name: string; quantity: number; condition: string }>;
    hostSignature?: { signedName: string };
    guestSignature?: { signedName: string };
  }>;
};

export default function AdminStaysClient() {
  const { data: session } = useSession();
  const canWrite = hasPermission(session?.user?.permissions, "stays:write");
  const [stays, setStays] = useState<Stay[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [totals, setTotals] = useState({ bookings: 0, salesTotal: 0, netTotal: 0, feeTotal: 0 });
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState<StayDetail | null>(null);
  const [reason, setReason] = useState("");
  const [creditEmail, setCreditEmail] = useState("");
  const [creditAmount, setCreditAmount] = useState("");
  const [creditReason, setCreditReason] = useState("");
  const [edit, setEdit] = useState({
    name: "",
    description: "",
    legalName: "",
    cacNumber: "",
    businessAddress: "",
    authorizedRepName: "",
    phone: "",
    feePercent: "",
    feeCap: "",
  });
  const [changes, setChanges] = useState<Change[]>([]);
  const [aiFee, setAiFee] = useState("15000");
  const [vatPercent, setVatPercent] = useState("7.5");
  const [cautions, setCautions] = useState<CautionCase[]>([]);
  const [refundPercent, setRefundPercent] = useState("50");
  const [decisionNote, setDecisionNote] = useState("");
  const [form, setForm] = useState({
    ownerEmail: "",
    kind: "hotel",
    name: "",
    country: DEFAULT_STAY_COUNTRY,
    state: "",
    lga: "",
    address: "",
    feeMode: "percent",
    feePercent: "10",
    feeCap: "5000",
  });
  const [note, setNote] = useState("");

  async function load() {
    const [staysRes, changesRes, settingsRes, cautionsRes] = await Promise.all([
      fetch("/api/admin/stays"),
      fetch("/api/admin/stays/changes?status=pending"),
      fetch("/api/admin/stays/settings"),
      fetch("/api/admin/stays/cautions?status=escalated"),
    ]);
    const staysData = await staysRes.json();
    const changesData = await changesRes.json();
    const settingsData = await settingsRes.json();
    const cautionsData = await cautionsRes.json();
    setStays(staysData.stays || []);
    setBusinesses(staysData.businesses || []);
    if (staysData.totals) setTotals(staysData.totals);
    setChanges(changesData.requests || []);
    setCautions(cautionsData.cases || []);
    if (settingsData.stayAiMonthlyFee) setAiFee(String(settingsData.stayAiMonthlyFee));
    if (settingsData.stayVatPercent != null) setVatPercent(String(settingsData.stayVatPercent));
  }

  useEffect(() => {
    load();
  }, []);

  async function createStay() {
    const res = await fetch("/api/admin/stays", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        feePercent: Number(form.feePercent),
        feeCap: Number(form.feeCap),
        publish: false,
      }),
    });
    const data = await res.json();
    setNote(res.ok ? "Stay account created." : data.error);
    if (res.ok) load();
  }

  async function patchStay(id: string, body: Record<string, unknown>) {
    const res = await fetch(`/api/admin/stays/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    setNote(res.ok ? "Stay updated." : data.error);
    if (res.ok) {
      load();
      if (selectedId === id) openStay(id);
    }
  }

  async function openStay(id: string) {
    setSelectedId(id);
    const res = await fetch(`/api/admin/stays/${id}`);
    const data = await res.json();
    if (!res.ok) {
      setNote(data.error || "Could not load stay activity.");
      return;
    }
    setDetail(data);
    setEdit({
      name: data.stay?.name || "",
      description: data.stay?.description || "",
      legalName: data.stay?.businessInfo?.legalName || "",
      cacNumber: data.stay?.businessInfo?.cacNumber || "",
      businessAddress: data.stay?.businessInfo?.businessAddress || "",
      authorizedRepName: data.stay?.businessInfo?.authorizedRepName || "",
      phone: data.stay?.businessInfo?.phone || "",
      feePercent: String(data.stay?.feePercent ?? ""),
      feeCap: String(data.stay?.feeCap ?? ""),
    });
  }

  async function businessAction(stayId: string, action: string) {
    const res = await fetch("/api/admin/stays/business", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stayId, action, reason }),
    });
    const data = await res.json();
    setNote(res.ok ? "Business update emailed to the stay team." : data.error);
    if (res.ok) {
      load();
      if (selectedId) openStay(selectedId);
    }
  }

  async function creditGuest() {
    const res = await fetch("/api/admin/stays/credit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: creditEmail,
        amount: Number(creditAmount),
        reason: creditReason,
        propertyId: selectedId || undefined,
      }),
    });
    const data = await res.json();
    setNote(res.ok ? `Credited ₦${Number(creditAmount).toLocaleString()} to ${data.email}.` : data.error);
  }

  async function review(id: string, decision: "approve" | "reject") {
    await fetch("/api/admin/stays/changes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, decision }),
    });
    load();
  }

  async function saveAiFee() {
    await fetch("/api/admin/stays/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stayAiMonthlyFee: Number(aiFee) }),
    });
    setNote("AI subscription fee saved.");
  }

  async function saveVat() {
    await fetch("/api/admin/stays/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stayVatPercent: Number(vatPercent) }),
    });
    setNote("Stay VAT rate saved.");
  }

  async function decideCaution(id: string) {
    const res = await fetch("/api/admin/stays/cautions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        refundPercent: Number(refundPercent),
        note: decisionNote,
      }),
    });
    const data = await res.json();
    setNote(res.ok ? "Caution decision disbursed." : data.error);
    if (res.ok) load();
  }

  return (
    <div className="space-y-6">
      {note ? <p className="text-sm text-teal">{note}</p> : null}
      {canWrite ? (
        <div className="app-card grid gap-3 p-4 sm:grid-cols-2">
          <input className="app-input" placeholder="Owner email" value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} />
          <Select
            value={form.kind}
            onChange={(kind) => setForm({ ...form, kind })}
            options={[
              { value: "hotel", label: "Hotel" },
              { value: "shortlet", label: "Shortlet" },
            ]}
          />
          <input className="app-input" placeholder="Stay name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="app-input" placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <Select
            value={form.country}
            onChange={(country) => setForm({ ...form, country, state: "" })}
            options={stayCountryOptions()}
            placeholder="Country"
          />
          <Select
            value={form.state}
            onChange={(state) => setForm({ ...form, state })}
            options={stayRegionOptions(form.country)}
            placeholder={stayRegionLabel(form.country)}
          />
          <input className="app-input" placeholder="LGA" value={form.lga} onChange={(e) => setForm({ ...form, lga: e.target.value })} />
          <Select
            value={form.feeMode}
            onChange={(feeMode) => setForm({ ...form, feeMode })}
            options={[
              { value: "percent", label: "Percentage commission" },
              { value: "capped", label: "Capped / fixed amount" },
            ]}
          />
          <input className="app-input" placeholder="Fee percent" value={form.feePercent} onChange={(e) => setForm({ ...form, feePercent: e.target.value })} />
          <input className="app-input" placeholder="Fee cap / fixed amount" value={form.feeCap} onChange={(e) => setForm({ ...form, feeCap: e.target.value })} />
          <button type="button" className="app-btn app-btn-primary" onClick={createStay}>
            Create main stay account
          </button>
        </div>
      ) : null}

      <div className="app-card p-4">
        <h2 className="font-semibold">AI support monthly fee</h2>
        <div className="mt-3 flex gap-2">
          <input className="app-input" value={aiFee} onChange={(e) => setAiFee(e.target.value)} />
          {canWrite ? (
            <button type="button" className="app-btn app-btn-secondary" onClick={saveAiFee}>
              Save fee
            </button>
          ) : null}
        </div>
      </div>

      <div className="app-card p-4">
        <h2 className="font-semibold">Stay VAT percent</h2>
        <p className="mt-1 text-sm text-muted">Stay prices are VAT-inclusive. VAT is extracted from the stay total, not from caution.</p>
        <div className="mt-3 flex gap-2">
          <input className="app-input" value={vatPercent} onChange={(e) => setVatPercent(e.target.value)} />
          {canWrite ? (
            <button type="button" className="app-btn app-btn-secondary" onClick={saveVat}>
              Save VAT
            </button>
          ) : null}
        </div>
      </div>

      <div className="app-card grid gap-2 p-4 sm:grid-cols-4 text-sm">
        <p>Bookings: {totals.bookings}</p>
        <p>Sales: ₦{Number(totals.salesTotal || 0).toLocaleString()}</p>
        <p>Operator net: ₦{Number(totals.netTotal || 0).toLocaleString()}</p>
        <p>HIH fees: ₦{Number(totals.feeTotal || 0).toLocaleString()}</p>
      </div>

      {canWrite ? (
        <div className="app-card grid gap-3 p-4 sm:grid-cols-2">
          <h2 className="font-semibold sm:col-span-2">Credit a guest wallet</h2>
          <input className="app-input" placeholder="Guest email" value={creditEmail} onChange={(e) => setCreditEmail(e.target.value)} />
          <input className="app-input" placeholder="Amount (NGN)" value={creditAmount} onChange={(e) => setCreditAmount(e.target.value)} />
          <input className="app-input sm:col-span-2" placeholder="Reason, e.g. bad stay experience" value={creditReason} onChange={(e) => setCreditReason(e.target.value)} />
          <button type="button" className="app-btn app-btn-primary" onClick={creditGuest}>
            Credit compensation
          </button>
        </div>
      ) : null}

      <div className="app-card p-4">
        <h2 className="font-semibold">Reason for suspend or unavailable actions</h2>
        <textarea className="app-input mt-3 min-h-16" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="This reason is emailed to the business owner and team." />
      </div>

      <div className="space-y-3">
        {businesses.map((business) => (
          <div key={business.ownerProfileId} className="app-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{business.ownerName || business.ownerEmail}</p>
                <p className="text-sm text-muted">
                  {business.ownerEmail} · profile {business.ownerProfileStatus || "—"} · {business.propertyCount} propert
                  {business.propertyCount === 1 ? "y" : "ies"}
                </p>
                <p className="text-sm">
                  Sales ₦{business.salesTotal.toLocaleString()} · net ₦{business.netTotal.toLocaleString()} · HIH ₦
                  {business.feeTotal.toLocaleString()}
                </p>
              </div>
              {canWrite && business.properties[0] ? (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="app-btn app-btn-secondary" onClick={() => businessAction(business.properties[0].id, "suspend_business")}>
                    Suspend business
                  </button>
                  <button type="button" className="app-btn app-btn-secondary" onClick={() => businessAction(business.properties[0].id, "restore_business")}>
                    Restore business
                  </button>
                  <button type="button" className="app-btn app-btn-secondary" onClick={() => businessAction(business.properties[0].id, "unavailable_all")}>
                    Make all unavailable
                  </button>
                  <button type="button" className="app-btn app-btn-secondary" onClick={() => businessAction(business.properties[0].id, "available_all")}>
                    Make all available
                  </button>
                </div>
              ) : null}
            </div>
            <div className="mt-3 space-y-2">
              {business.properties.map((stay) => (
                <div key={stay.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-sand pt-3">
                  <button type="button" className="text-left" onClick={() => openStay(stay.id)}>
                    <p className="font-semibold">
                      {stay.name} · {stay.kind}
                      {stay.parentId ? " · subsidiary" : ""}
                    </p>
                    <p className="text-sm text-muted">
                      {stay.status}
                      {stay.unavailable ? " · unavailable" : ""} · {stay.bookings || 0} booking(s) · sales ₦
                      {Number(stay.salesTotal || 0).toLocaleString()}
                    </p>
                  </button>
                  {canWrite ? (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className="app-btn app-btn-secondary" onClick={() => patchStay(stay.id, { status: "published" })}>
                        Publish
                      </button>
                      <button type="button" className="app-btn app-btn-secondary" onClick={() => patchStay(stay.id, { status: "suspended", reason })}>
                        Suspend
                      </button>
                      <button type="button" className="app-btn app-btn-secondary" onClick={() => patchStay(stay.id, { unavailable: true, reason })}>
                        Make unavailable
                      </button>
                      <button type="button" className="app-btn app-btn-secondary" onClick={() => patchStay(stay.id, { unavailable: false })}>
                        Make available
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ))}
        {stays.length === 0 ? <p className="text-sm text-muted">No stay accounts yet.</p> : null}
      </div>

      {detail ? (
        <div className="app-card space-y-4 p-4">
          <h2 className="font-semibold">Activity · {detail.stay.name}</h2>
          <p className="text-sm text-muted">
            {detail.stay.ownerEmail} · {detail.stay.status}
            {detail.stay.unavailable ? " · unavailable" : ""}
          </p>
          <div className="grid gap-2 text-sm sm:grid-cols-4">
            <p>Sales ₦{detail.sales.salesTotal.toLocaleString()}</p>
            <p>Net ₦{detail.sales.netTotal.toLocaleString()}</p>
            <p>HIH fees ₦{detail.sales.feeTotal.toLocaleString()}</p>
            <p>Wallet ₦{detail.wallet.availableBalance.toLocaleString()}</p>
          </div>
          {canWrite ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <input className="app-input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Property name" />
              <input className="app-input" value={edit.legalName} onChange={(e) => setEdit({ ...edit, legalName: e.target.value })} placeholder="Legal business name" />
              <input className="app-input" value={edit.cacNumber} onChange={(e) => setEdit({ ...edit, cacNumber: e.target.value })} placeholder="CAC number" />
              <input className="app-input" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} placeholder="Business phone" />
              <input className="app-input" value={edit.authorizedRepName} onChange={(e) => setEdit({ ...edit, authorizedRepName: e.target.value })} placeholder="Authorised representative" />
              <input className="app-input" value={edit.businessAddress} onChange={(e) => setEdit({ ...edit, businessAddress: e.target.value })} placeholder="Business address" />
              <input className="app-input" value={edit.feePercent} onChange={(e) => setEdit({ ...edit, feePercent: e.target.value })} placeholder="Fee percent" />
              <input className="app-input" value={edit.feeCap} onChange={(e) => setEdit({ ...edit, feeCap: e.target.value })} placeholder="Fee cap" />
              <textarea className="app-input sm:col-span-2 min-h-20" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} placeholder="Description" />
              <button
                type="button"
                className="app-btn app-btn-primary"
                onClick={() =>
                  patchStay(detail.stay.id, {
                    name: edit.name,
                    description: edit.description,
                    feePercent: Number(edit.feePercent),
                    feeCap: Number(edit.feeCap),
                    businessInfo: {
                      legalName: edit.legalName,
                      cacNumber: edit.cacNumber,
                      businessAddress: edit.businessAddress,
                      authorizedRepName: edit.authorizedRepName,
                      phone: edit.phone,
                    },
                  })
                }
              >
                Save business profile
              </button>
            </div>
          ) : null}
          <div>
            <h3 className="font-semibold">Rooms</h3>
            {detail.units.map((unit) => (
              <p key={unit.id} className="text-sm">
                {unit.name} · {unit.roomType} · ₦{unit.nightlyAmount.toLocaleString()} · {unit.status}
              </p>
            ))}
          </div>
          <div>
            <h3 className="font-semibold">Team</h3>
            {detail.members.map((member) => (
              <p key={`${member.email}-${member.role}`} className="text-sm">
                {member.email} · {member.role} · {member.status}
              </p>
            ))}
          </div>
          <div>
            <h3 className="font-semibold">Bookings and sales</h3>
            {detail.bookings.map((booking) => (
              <p key={booking.id} className="text-sm">
                {booking.guestName} · {booking.guestEmail} · {booking.unitName} · {String(booking.checkIn).slice(0, 10)} →{" "}
                {String(booking.checkOut).slice(0, 10)} · {booking.status} · ₦{booking.grossAmount.toLocaleString()} · net ₦
                {booking.netAmount.toLocaleString()}
              </p>
            ))}
          </div>
          <div>
            <h3 className="font-semibold">Reviews</h3>
            {detail.reviews.map((review) => (
              <p key={review.id} className="text-sm">
                {review.guestName} · {review.rating}/5 · {review.comment}
              </p>
            ))}
          </div>
          <div>
            <h3 className="font-semibold">Recent chat</h3>
            {detail.messages.map((message, index) => (
              <p key={`${message.body}-${index}`} className="text-sm">
                {message.authorKind}: {message.body}
              </p>
            ))}
          </div>
          <div>
            <h3 className="font-semibold">Caution cases</h3>
            {detail.cautions.map((row) => (
              <p key={row.id} className="text-sm">
                {row.status} · ₦{row.cautionAmount.toLocaleString()}
              </p>
            ))}
          </div>
          <div>
            <h3 className="font-semibold">Audit</h3>
            {detail.audits.map((row, index) => (
              <p key={`${row.action}-${index}`} className="text-sm">
                {row.summary}
              </p>
            ))}
          </div>
        </div>
      ) : null}

      <div className="app-card p-4">
        <h2 className="font-semibold">Escalated caution disputes</h2>
        {cautions.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No escalated caution cases.</p>
        ) : (
          cautions.map((row) => (
            <div key={row.id} className="mt-3 border-t border-sand pt-3 text-sm">
              <p className="font-semibold">
                {row.propertyName} · {row.guestName} · ₦{row.cautionAmount.toLocaleString()}
              </p>
              <p className="text-muted">Host: {row.hostNote || "—"}</p>
              <p className="text-muted">Guest: {row.guestNote || "—"}</p>
              {row.proposedPercent != null ? <p>Last proposed refund: {row.proposedPercent}%</p> : null}
              {(row.inventories || []).map((check) => (
                <p key={check.phase} className="text-muted">
                  {check.phase}: {check.items.map((item) => `${item.name} (${item.condition})`).join(", ")} · host {check.hostSignature?.signedName || "unsigned"} · guest {check.guestSignature?.signedName || "unsigned"}
                </p>
              ))}
              {(row.evidence || []).length ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {row.evidence?.map((item) => (
                    <a key={item.url} href={item.url} target="_blank" rel="noreferrer" className="text-teal">
                      Damage proof
                    </a>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-muted">Waiting for the operator to upload proof of damage.</p>
              )}
              {canWrite ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  <input className="app-input w-24" value={refundPercent} onChange={(e) => setRefundPercent(e.target.value)} />
                  <input className="app-input" placeholder="Decision note" value={decisionNote} onChange={(e) => setDecisionNote(e.target.value)} />
                  <button type="button" className="app-btn app-btn-primary" onClick={() => decideCaution(row.id)}>
                    Decide and disburse
                  </button>
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>

      <div className="app-card p-4">
        <h2 className="font-semibold">Pending bank and business reviews</h2>
        {changes.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No pending reviews.</p>
        ) : (
          changes.map((change) => (
            <div key={change.id} className="mt-3 border-t border-sand pt-3 text-sm">
              <p>
                {change.propertyName} · {change.kind} · {change.ownerEmail}
              </p>
              <pre className="mt-1 overflow-x-auto text-xs text-muted">
                {JSON.stringify(change.payload, null, 2)}
              </pre>
              {canWrite ? (
                <div className="mt-2 flex gap-2">
                  <button type="button" className="app-btn app-btn-primary" onClick={() => review(change.id, "approve")}>
                    Approve
                  </button>
                  <button type="button" className="app-btn app-btn-secondary" onClick={() => review(change.id, "reject")}>
                    Reject
                  </button>
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

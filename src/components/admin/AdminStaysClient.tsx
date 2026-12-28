"use client";

import { useEffect, useState } from "react";
import Select from "@/components/ui/Select";
import { useSession } from "next-auth/react";
import { hasPermission } from "@/lib/rbac";

type Stay = {
  id: string;
  kind: string;
  name: string;
  status: string;
  feeMode: string;
  feePercent: number;
  feeCap: number;
  ownerEmail?: string;
  parentId?: string | null;
};

type Change = {
  id: string;
  kind: string;
  status: string;
  propertyName: string;
  ownerEmail: string;
  payload: Record<string, unknown>;
};

export default function AdminStaysClient() {
  const { data: session } = useSession();
  const canWrite = hasPermission(session?.user?.permissions, "stays:write");
  const [stays, setStays] = useState<Stay[]>([]);
  const [changes, setChanges] = useState<Change[]>([]);
  const [aiFee, setAiFee] = useState("15000");
  const [form, setForm] = useState({
    ownerEmail: "",
    kind: "hotel",
    name: "",
    state: "",
    lga: "",
    address: "",
    feeMode: "percent",
    feePercent: "10",
    feeCap: "5000",
  });
  const [note, setNote] = useState("");

  async function load() {
    const [staysRes, changesRes, settingsRes] = await Promise.all([
      fetch("/api/admin/stays"),
      fetch("/api/admin/stays/changes?status=pending"),
      fetch("/api/admin/stays/settings"),
    ]);
    const staysData = await staysRes.json();
    const changesData = await changesRes.json();
    const settingsData = await settingsRes.json();
    setStays(staysData.stays || []);
    setChanges(changesData.requests || []);
    if (settingsData.stayAiMonthlyFee) setAiFee(String(settingsData.stayAiMonthlyFee));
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
    await fetch(`/api/admin/stays/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    load();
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
          <input className="app-input" placeholder="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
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
          <button type="button" className="app-btn-primary" onClick={createStay}>
            Create main stay account
          </button>
        </div>
      ) : null}

      <div className="app-card p-4">
        <h2 className="font-semibold">AI support monthly fee</h2>
        <div className="mt-3 flex gap-2">
          <input className="app-input" value={aiFee} onChange={(e) => setAiFee(e.target.value)} />
          {canWrite ? (
            <button type="button" className="app-btn-secondary" onClick={saveAiFee}>
              Save fee
            </button>
          ) : null}
        </div>
      </div>

      <div className="space-y-2">
        {stays.map((stay) => (
          <div key={stay.id} className="app-card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold">
                {stay.name} · {stay.kind}
                {stay.parentId ? " · subsidiary" : ""}
              </p>
              <p className="text-sm text-muted">
                {stay.ownerEmail} · {stay.status} ·{" "}
                {stay.feeMode === "percent" ? `${stay.feePercent}%` : `₦${stay.feeCap.toLocaleString()} cap`}
              </p>
            </div>
            {canWrite ? (
              <div className="flex gap-2">
                <button type="button" className="app-btn-secondary" onClick={() => patchStay(stay.id, { status: "published" })}>
                  Publish
                </button>
                <button type="button" className="app-btn-secondary" onClick={() => patchStay(stay.id, { status: "suspended" })}>
                  Suspend
                </button>
              </div>
            ) : null}
          </div>
        ))}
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
                  <button type="button" className="app-btn-primary" onClick={() => review(change.id, "approve")}>
                    Approve
                  </button>
                  <button type="button" className="app-btn-secondary" onClick={() => review(change.id, "reject")}>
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

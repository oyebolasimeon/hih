"use client";

import { useCallback, useEffect, useState } from "react";
import Select from "@/components/ui/Select";
import EmptyState from "@/components/ui/EmptyState";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useSession } from "next-auth/react";
import { hasPermission } from "@/lib/rbac";

type Submission = {
  id: string;
  profileType: string;
  status: string;
  provider?: string;
  requiresManualReview: boolean;
  declaredName?: string;
  ninMasked?: string;
  bvnMasked?: string;
  selfieUrl?: string;
  idDocumentUrl?: string;
  documents: { kind: string; url: string; filename?: string }[];
  checks: {
    type: string;
    status: string;
    provider?: string;
    message?: string;
    confidence?: number;
    faceMatched?: boolean;
    nameMatched?: boolean;
  }[];
  aiRecommendation?: string | null;
  aiConfidence?: number | null;
  failureReason?: string;
  userName: string;
  userEmail: string;
  createdAt: string;
};

export default function AdminKycClient() {
  const { data: session } = useSession();
  const canWrite = hasPermission(session?.user?.permissions, "kyc:write");
  const [filter, setFilter] = useState("pending");
  const [rows, setRows] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");
  const [settings, setSettings] = useState({
    preferred: "youverify",
    fallback: "ai",
    aiAutoApproveMin: 0.92,
    aiAutoRejectMax: 0.28,
  });
  const [settingsNote, setSettingsNote] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [youVerifyConfigured, setYouVerifyConfigured] = useState(false);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/admin/kyc/settings");
      const data = await res.json();
      if (res.ok && data.settings) {
        setSettings(data.settings);
        setYouVerifyConfigured(Boolean(data.youVerifyConfigured));
      }
    })();
  }, []);

  async function saveSettings() {
    setSavingSettings(true);
    setSettingsNote("");
    setError("");
    const res = await fetch("/api/admin/kyc/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...settings,
        aiAutoApproveMin: Number(settings.aiAutoApproveMin),
        aiAutoRejectMax: Number(settings.aiAutoRejectMax),
      }),
    });
    const data = await res.json();
    setSavingSettings(false);
    if (!res.ok) {
      setError(data.error || "Could not save provider settings.");
      return;
    }
    setSettings(data.settings);
    setSettingsNote("Verification providers saved.");
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const qs =
      filter === "manual"
        ? "manual=1"
        : filter === "all"
          ? "status=all"
          : `status=${filter}`;
    const res = await fetch(`/api/admin/kyc?${qs}`);
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error || "Unable to load KYC queue.");
      return;
    }
    setRows(data.submissions || []);
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function review(id: string, decision: "approve" | "reject") {
    setBusyId(id);
    setError("");
    const res = await fetch("/api/admin/kyc", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        submissionId: id,
        decision,
        notes: notes[id] || undefined,
      }),
    });
    const data = await res.json();
    setBusyId("");
    if (!res.ok) {
      setError(data.error || "Review failed.");
      return;
    }
    await load();
  }

  return (
    <div className="space-y-4">
      <section className="app-card p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="font-semibold">Verification providers</h2>
          <p className="text-sm text-muted mt-1 max-w-2xl">
            The preferred provider runs first. YouVerify approves or rejects
            immediately. AI approves only at or above the confidence threshold
            and rejects only at or below the reject threshold. Anything in
            between, or a provider outage, uses the fallback, then admin review.
          </p>
          {!youVerifyConfigured ? (
            <p className="text-xs text-brand-dark mt-2">
              YouVerify key is not set on this server. Choosing it will fall
              through to the fallback.
            </p>
          ) : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-sm font-medium mb-1.5">
              Preferred
            </label>
            <Select
              value={settings.preferred}
              onChange={(value) =>
                setSettings((s) => ({
                  ...s,
                  preferred: value,
                  fallback: s.fallback === value ? "none" : s.fallback,
                }))
              }
              options={[
                { value: "youverify", label: "YouVerify (instant)" },
                { value: "ai", label: "AI (confidence)" },
              ]}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Fallback</label>
            <Select
              value={settings.fallback}
              onChange={(value) =>
                setSettings((s) => ({ ...s, fallback: value }))
              }
              options={[
                { value: "none", label: "None — admin review" },
                { value: "youverify", label: "YouVerify (instant)" },
                { value: "ai", label: "AI (confidence)" },
              ].filter((o) => o.value === "none" || o.value !== settings.preferred)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">
              AI auto-approve threshold (%)
            </label>
            <input
              className="app-input w-full"
              type="number"
              min={50}
              max={100}
              value={Math.round(settings.aiAutoApproveMin * 100)}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  aiAutoApproveMin: Number(e.target.value) / 100,
                }))
              }
            />
            <p className="text-[11px] text-muted mt-1">
              Approve instantly at or above this confidence
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">
              AI auto-reject
            </label>
            <input
              className="app-input w-full"
              type="number"
              min={0}
              max={70}
              value={Math.round(settings.aiAutoRejectMax * 100)}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  aiAutoRejectMax: Number(e.target.value) / 100,
                }))
              }
            />
            <p className="text-[11px] text-muted mt-1">Percent, e.g. 28</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {canWrite ? (
            <button
              type="button"
              className="app-btn app-btn-primary text-xs"
              disabled={savingSettings}
              onClick={() => void saveSettings()}
            >
              {savingSettings ? "Saving…" : "Save providers"}
            </button>
          ) : (
            <p className="text-xs text-muted">You can view these settings only.</p>
          )}
          {settingsNote ? (
            <p className="text-xs text-foreground">{settingsNote}</p>
          ) : null}
        </div>
      </section>

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-56">
          <label className="block text-sm font-medium mb-1.5">Filter</label>
          <Select
            value={filter}
            onChange={setFilter}
            options={[
              { value: "pending", label: "Pending" },
              { value: "manual", label: "Needs manual review" },
              { value: "approved", label: "Approved" },
              { value: "rejected", label: "Rejected" },
              { value: "failed", label: "Failed (clear mismatch)" },
              { value: "all", label: "All" },
            ]}
          />
        </div>
        <button
          type="button"
          className="app-btn app-btn-secondary text-xs"
          onClick={() => void load()}
        >
          Refresh
        </button>
      </div>

      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      {loading ? (
        <TableSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No submissions"
          description="Nothing in this filter. New identity submissions will appear here for AI-assisted or manual review."
        />
      ) : (
        <ul className="space-y-3">
          {rows.map((s) => (
            <li key={s.id} className="app-card p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold capitalize">
                    {s.profileType.replace("_", " ")} · {s.status}
                  </p>
                  <p className="text-sm text-muted">
                    {s.userName} · {s.userEmail}
                  </p>
                  <p className="text-xs text-muted mt-1">
                    {new Date(s.createdAt).toLocaleString()}
                    {s.declaredName ? ` · Declared: ${s.declaredName}` : ""}
                    {s.ninMasked ? ` · NIN ${s.ninMasked}` : ""}
                  </p>
                  {s.aiRecommendation ? (
                    <p className="text-xs text-muted mt-1">
                      AI: {s.aiRecommendation}
                      {s.aiConfidence != null
                        ? ` · ${(s.aiConfidence * 100).toFixed(0)}% confidence`
                        : ""}
                    </p>
                  ) : null}
                </div>
                {s.requiresManualReview ? (
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-brand">
                    Manual review
                  </span>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-3 items-start">
                {s.selfieUrl ? (
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-muted mb-1">
                      Selfie
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={s.selfieUrl}
                      alt="Selfie"
                      className="h-24 w-24 rounded object-cover border border-border"
                    />
                  </div>
                ) : null}
                {s.idDocumentUrl ? (
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-muted mb-1">
                      ID document
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={s.idDocumentUrl}
                      alt="ID document"
                      className="h-24 w-36 rounded object-cover border border-border"
                    />
                  </div>
                ) : null}
                <ul className="text-xs text-muted space-y-1 flex-1 min-w-[200px]">
                  {s.checks.map((c, i) => (
                    <li key={`${c.type}-${c.provider || i}`}>
                      <span className="text-foreground font-medium">
                        {c.provider === "youverify"
                          ? "YouVerify"
                          : c.provider === "hih"
                            ? "AI"
                            : c.provider === "manual"
                              ? "Admin"
                              : c.provider || "Check"}
                        {" · "}
                        {c.type}
                      </span>
                      : {c.status}
                      {c.faceMatched != null
                        ? c.faceMatched
                          ? " · face match"
                          : " · face mismatch"
                        : ""}
                      {c.nameMatched != null
                        ? c.nameMatched
                          ? " · name match"
                          : " · name mismatch"
                        : ""}
                      {c.confidence != null
                        ? ` · ${(c.confidence * 100).toFixed(0)}%`
                        : ""}
                      {c.message ? ` — ${c.message}` : ""}
                    </li>
                  ))}
                </ul>
              </div>

              {s.documents?.length ? (
                <div className="text-xs space-y-1">
                  {s.documents.map((d) => (
                    <a
                      key={d.url}
                      href={d.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-brand-dark underline mr-3"
                    >
                      {d.kind}
                      {d.filename ? `: ${d.filename}` : ""}
                    </a>
                  ))}
                </div>
              ) : null}

              {s.failureReason ? (
                <p className="text-xs text-danger">{s.failureReason}</p>
              ) : null}

              {canWrite && s.status === "pending" ? (
                <div className="space-y-2 border-t border-border pt-3">
                  <textarea
                    className="app-input w-full text-sm min-h-[72px]"
                    placeholder="Reviewer notes (optional)"
                    value={notes[s.id] || ""}
                    onChange={(e) =>
                      setNotes((prev) => ({ ...prev, [s.id]: e.target.value }))
                    }
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === s.id}
                      className="app-btn app-btn-primary text-xs"
                      onClick={() => void review(s.id, "approve")}
                    >
                      Approve profile
                    </button>
                    <button
                      type="button"
                      disabled={busyId === s.id}
                      className="app-btn app-btn-secondary text-xs"
                      onClick={() => void review(s.id, "reject")}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

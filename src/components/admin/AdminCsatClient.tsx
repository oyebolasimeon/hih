"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Select from "@/components/ui/Select";
import Checkbox from "@/components/ui/Checkbox";
import EmptyState from "@/components/ui/EmptyState";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { Reveal } from "@/components/motion/Motion";

type Survey = {
  id: string;
  key: string;
  title: string;
  question: string;
  followUpPrompt: string;
  trigger: string;
  audience: string;
  channels: Array<"in_app" | "email">;
  timing: string;
  delayMinutes: number;
  durationDays: number;
  oneTime: boolean;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
  builtIn: boolean;
  responses: number;
  average: number;
};

type ResponseRow = {
  id: string;
  score: number;
  comment: string;
  channel: string;
  createdAt: string;
  userName: string;
  userEmail: string;
};

const TRIGGER_OPTIONS = [
  { value: "signup", label: "After signup" },
  { value: "first_listing", label: "First property upload" },
  { value: "first_occupancy_tenant", label: "First occupancy · tenant" },
  { value: "first_occupancy_landlord", label: "First occupancy · landlord" },
  { value: "first_occupancy_stay_host", label: "First occupancy · hotel / shortlet" },
  { value: "first_occupancy_stay_guest", label: "First occupancy · occupant" },
  { value: "app_experience", label: "App review and experience" },
  { value: "custom", label: "Custom · show in portal" },
];

const AUDIENCE_OPTIONS = [
  { value: "all", label: "Everyone" },
  { value: "tenant", label: "Tenants" },
  { value: "student", label: "Students" },
  { value: "landlord", label: "Landlords" },
  { value: "estate_manager", label: "Estate managers" },
  { value: "stay_host", label: "Hotel / shortlet hosts" },
  { value: "stay_guest", label: "Stay occupants" },
];

const TIMING_OPTIONS = [
  { value: "instant", label: "Instant" },
  { value: "delay", label: "Delay" },
  { value: "stage", label: "Stage" },
  { value: "duration", label: "Duration" },
  { value: "one_time", label: "One time" },
];

const emptyForm = {
  title: "",
  question: "",
  followUpPrompt: "What should we improve?",
  trigger: "custom",
  audience: "all",
  inApp: true,
  email: true,
  timing: "instant",
  delayMinutes: 60,
  durationDays: 14,
  oneTime: true,
  active: true,
};

export default function AdminCsatClient({ canWrite }: { canWrite: boolean }) {
  const [surveys, setSurveys] = useState<Survey[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [responses, setResponses] = useState<ResponseRow[]>([]);
  const selectedIdRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/csat");
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not load CSATs.");
        return;
      }
      setSurveys(data.surveys || []);
      setError("");
    } catch {
      setError("Could not load CSATs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createSurvey(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/admin/csat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title,
          question: form.question,
          followUpPrompt: form.followUpPrompt,
          trigger: form.trigger,
          audience: form.audience,
          channels: [
            ...(form.inApp ? ["in_app"] : []),
            ...(form.email ? ["email"] : []),
          ],
          timing: form.timing,
          delayMinutes: Number(form.delayMinutes) || 0,
          durationDays: Number(form.durationDays) || 14,
          oneTime: form.oneTime || form.timing === "one_time",
          active: form.active,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create CSAT.");
        return;
      }
      setForm(emptyForm);
      await load();
    } catch {
      setError("Could not create CSAT.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(survey: Survey) {
    if (!canWrite) return;
    await fetch(`/api/admin/csat/${survey.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !survey.active }),
    });
    await load();
  }

  async function openResponses(id: string) {
    selectedIdRef.current = id;
    setSelectedId(id);
    setResponses([]);
    const res = await fetch(`/api/admin/csat/${id}`);
    const data = await res.json();
    if (selectedIdRef.current !== id) return;
    setResponses(data.responses || []);
  }

  return (
    <div className="space-y-8">
      <Reveal>
        <h1 className="font-display text-2xl font-bold">CSAT feedback</h1>
        <p className="mt-1 text-sm text-muted">
          Collect satisfaction scores after signup, first property upload, first
          occupancy, and app experience. Create extra surveys and choose when they
          appear.
        </p>
      </Reveal>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      {canWrite ? (
        <form onSubmit={(e) => void createSurvey(e)} className="app-card space-y-4 p-5">
          <h2 className="text-lg font-semibold">Create a CSAT</h2>
          <label className="block text-sm">
            Title
            <input
              className="app-input mt-1"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
              minLength={3}
            />
          </label>
          <label className="block text-sm">
            Question
            <input
              className="app-input mt-1"
              value={form.question}
              onChange={(e) => setForm({ ...form, question: e.target.value })}
              required
              minLength={8}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="When to show"
              value={form.trigger}
              onChange={(trigger) => setForm({ ...form, trigger })}
              options={TRIGGER_OPTIONS}
            />
            <Select
              label="Audience"
              value={form.audience}
              onChange={(audience) => setForm({ ...form, audience })}
              options={AUDIENCE_OPTIONS}
            />
            <Select
              label="Timing"
              value={form.timing}
              onChange={(timing) =>
                setForm({
                  ...form,
                  timing,
                  oneTime: timing === "one_time" ? true : form.oneTime,
                })
              }
              options={TIMING_OPTIONS}
            />
            <label className="block text-sm">
              Delay (minutes)
              <input
                type="number"
                min={0}
                className="app-input mt-1"
                value={form.delayMinutes}
                onChange={(e) =>
                  setForm({ ...form, delayMinutes: Number(e.target.value) })
                }
              />
            </label>
            <label className="block text-sm">
              Duration (days)
              <input
                type="number"
                min={1}
                className="app-input mt-1"
                value={form.durationDays}
                onChange={(e) =>
                  setForm({ ...form, durationDays: Number(e.target.value) })
                }
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-4">
            <Checkbox
              label="In-app"
              checked={form.inApp}
              onChange={(inApp) => setForm({ ...form, inApp })}
            />
            <Checkbox
              label="Email"
              checked={form.email}
              onChange={(email) => setForm({ ...form, email })}
            />
            <Checkbox
              label="One time per user"
              checked={form.oneTime}
              onChange={(oneTime) => setForm({ ...form, oneTime })}
            />
            <Checkbox
              label="Active"
              checked={form.active}
              onChange={(active) => setForm({ ...form, active })}
            />
          </div>
          <button type="submit" className="app-btn app-btn-primary" disabled={saving}>
            {saving ? "Saving…" : "Create CSAT"}
          </button>
        </form>
      ) : null}

      {loading ? (
        <TableSkeleton />
      ) : surveys.length === 0 ? (
        <EmptyState title="No CSATs yet" description="Default surveys appear after the first load." />
      ) : (
        <div className="space-y-3">
          {surveys.map((survey) => (
            <div key={survey.id} className="app-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{survey.title}</p>
                  <p className="mt-1 text-sm text-muted">{survey.question}</p>
                  <p className="mt-2 text-xs text-muted">
                    {survey.trigger.replaceAll("_", " ")} · {survey.timing} ·{" "}
                    {survey.channels.join(" + ")} · {survey.durationDays} days
                    {survey.oneTime ? " · one time" : ""}
                    {survey.builtIn ? " · default" : ""}
                  </p>
                </div>
                <div className="text-right text-sm">
                  <p className="font-semibold">
                    {survey.average ? survey.average.toFixed(2) : "—"} avg
                  </p>
                  <p className="text-muted">{survey.responses} responses</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="app-btn app-btn-secondary text-xs"
                  onClick={() => void openResponses(survey.id)}
                >
                  View responses
                </button>
                {canWrite ? (
                  <button
                    type="button"
                    className="app-btn app-btn-secondary text-xs"
                    onClick={() => void toggleActive(survey)}
                  >
                    {survey.active ? "Pause" : "Activate"}
                  </button>
                ) : null}
              </div>
              {selectedId === survey.id ? (
                <div className="mt-4 space-y-2 border-t border-border pt-3">
                  {responses.length === 0 ? (
                    <p className="text-sm text-muted">No responses yet.</p>
                  ) : (
                    responses.map((row) => (
                      <div key={row.id} className="text-sm">
                        <p className="font-medium">
                          {row.score}/5 · {row.userName} · {row.channel}
                        </p>
                        <p className="text-muted">{row.userEmail}</p>
                        {row.comment ? <p className="mt-1">{row.comment}</p> : null}
                      </div>
                    ))
                  )}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import BrandMark from "@/components/BrandMark";

type CsatPayload = {
  title: string;
  question: string;
  followUpPrompt: string;
  status: string;
  expired: boolean;
  completed: boolean;
};

export default function CsatPublicForm({
  token,
  initialScore,
}: {
  token: string;
  initialScore: number | null;
}) {
  const [csat, setCsat] = useState<CsatPayload | null>(null);
  const [loadError, setLoadError] = useState("");
  const [score, setScore] = useState<number | null>(initialScore);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch(`/api/public/csat/${token}`);
        const data = await res.json();
        if (!res.ok) {
          setLoadError(data.error || "This feedback link is invalid.");
          return;
        }
        setCsat(data.csat);
        if (data.csat?.completed) setDone(true);
      } catch {
        setLoadError("This feedback link is invalid.");
      }
    })();
  }, [token]);

  async function submit() {
    if (!score) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/public/csat/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ score, comment }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save feedback.");
        return;
      }
      setDone(true);
    } catch {
      setError("Could not save feedback.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-navy px-4 py-10">
      <div className="w-full max-w-lg overflow-hidden rounded-sm border border-navy/10 bg-sand shadow-2xl">
        <div className="bg-navy px-5 py-4 text-sand">
          <BrandMark href="/" size="sm" invert />
          <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold">
            House In Hands · Feedback
          </p>
          <h1 className="mt-2 font-display text-xl font-bold">
            {csat?.title || "Share your feedback"}
          </h1>
        </div>
        <div className="px-5 py-5">
          {loadError ? (
            <p className="text-sm text-navy">{loadError}</p>
          ) : done ? (
            <p className="text-sm text-navy">Thank you. Your feedback is saved.</p>
          ) : csat?.expired ? (
            <p className="text-sm text-navy">This feedback request has expired.</p>
          ) : csat ? (
            <>
              <p className="text-sm leading-relaxed text-navy/80">{csat.question}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setScore(value)}
                    className={`h-11 w-11 rounded-md border text-sm font-semibold ${
                      score === value
                        ? "border-navy bg-navy text-sand"
                        : "border-navy/20 bg-white text-navy"
                    }`}
                    aria-pressed={score === value}
                    aria-label={`Score ${value}`}
                  >
                    {value}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-navy/60">1 is poor, 5 is excellent.</p>
              <label className="mt-4 block text-sm font-medium text-navy">
                {csat.followUpPrompt}
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={3}
                  maxLength={2000}
                  className="mt-2 w-full rounded-md border border-navy/15 bg-white px-3 py-2 text-sm text-navy"
                />
              </label>
              {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
              <button
                type="button"
                disabled={!score || saving}
                onClick={() => void submit()}
                className="site-btn site-btn-teal mt-4 text-sm disabled:opacity-50"
              >
                {saving ? "Sending…" : "Send feedback"}
              </button>
            </>
          ) : (
            <p className="text-sm text-navy">Loading feedback form…</p>
          )}
          <p className="mt-6 text-xs text-navy/60">
            <Link href="/" className="underline">
              Back to House In Hands
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}

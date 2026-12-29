"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

type PendingCsat = {
  inviteId: string;
  token: string;
  title: string;
  question: string;
  followUpPrompt: string;
};

export default function CsatPrompt() {
  const reduce = useReducedMotion();
  const [csat, setCsat] = useState<PendingCsat | null>(null);
  const [score, setScore] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch("/api/portal/csat/pending");
          const data = await res.json();
          if (!cancelled && data.csat?.token) setCsat(data.csat);
        } catch {
          /* ignore */
        }
      })();
    }, 900);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const close = useCallback(async () => {
    if (!csat) return;
    const inviteId = csat.inviteId;
    setCsat(null);
    try {
      await fetch("/api/portal/csat/dismiss", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteId }),
      });
    } catch {
      /* ignore */
    }
  }, [csat]);

  async function submit() {
    if (!csat || !score) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/portal/csat/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: csat.token, score, comment }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save feedback.");
        return;
      }
      setCsat(null);
    } catch {
      setError("Could not save feedback.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AnimatePresence>
      {csat ? (
        <motion.div
          className="fixed inset-0 z-[110] flex items-end justify-center p-4 sm:items-center"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="hih-csat-title"
        >
          <button
            type="button"
            className="absolute inset-0 bg-navy/70 backdrop-blur-sm"
            aria-label="Dismiss feedback"
            onClick={() => void close()}
          />
          <motion.div
            className="relative z-10 w-full max-w-lg overflow-hidden rounded-sm border border-navy/10 bg-sand shadow-2xl"
            initial={reduce ? false : { opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0, y: 16 }}
          >
            <div className="bg-navy px-5 py-4 text-sand">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold">
                House In Hands · Feedback
              </p>
              <h2 id="hih-csat-title" className="mt-2 font-display text-xl font-bold">
                {csat.title}
              </h2>
            </div>
            <div className="px-5 py-5">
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
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-navy/10 px-5 py-4">
              <button
                type="button"
                onClick={() => void close()}
                className="site-btn site-btn-outline text-sm"
              >
                Not now
              </button>
              <button
                type="button"
                disabled={!score || saving}
                onClick={() => void submit()}
                className="site-btn site-btn-teal text-sm disabled:opacity-50"
              >
                {saving ? "Sending…" : "Send feedback"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

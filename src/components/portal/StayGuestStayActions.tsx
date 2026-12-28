"use client";

import { useEffect, useState } from "react";

type Inventory = {
  items: Array<{ name: string; quantity: number; condition: string; notes?: string }>;
  hostSignature?: { signedName: string };
  guestSignature?: { signedName: string };
};

type Caution = {
  status: string;
  cautionAmount: number;
  proposedPercent?: number | null;
  hostConsentAt?: string | null;
  guestConsentAt?: string | null;
  refundAmount?: number;
};

export default function StayGuestStayActions({
  bookingId,
  status,
  reviewed,
  cautionFee,
}: {
  bookingId: string;
  status: string;
  reviewed?: boolean;
  cautionFee: number;
}) {
  const [phase, setPhase] = useState<"check_in" | "check_out">(
    status === "checked_in" ? "check_out" : "check_in"
  );
  const [inventory, setInventory] = useState<Inventory | null>(null);
  const [caution, setCaution] = useState<Caution | null>(null);
  const [signedName, setSignedName] = useState("");
  const [rating, setRating] = useState("5");
  const [comment, setComment] = useState("");
  const [percent, setPercent] = useState("50");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    const [inv, cau] = await Promise.all([
      fetch(`/api/portal/stays/bookings/${bookingId}/inventory?phase=${phase}`).then((r) => r.json()),
      fetch(`/api/portal/stays/bookings/${bookingId}/caution`).then((r) => r.json()),
    ]);
    setInventory(inv.check || null);
    setCaution(cau.caution || null);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId, phase, status]);

  async function confirmInventory() {
    const res = await fetch(`/api/portal/stays/bookings/${bookingId}/inventory`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phase, signedName, confirmedMatch: true }),
    });
    const data = await res.json();
    setMessage(res.ok ? "Inventory confirmed and signed." : data.error);
    load();
  }

  async function cautionAction(action: string, extra?: Record<string, unknown>) {
    const res = await fetch(`/api/portal/stays/bookings/${bookingId}/caution`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, note, ...extra }),
    });
    const data = await res.json();
    setMessage(res.ok ? "Caution update saved." : data.error);
    if (data.caution) setCaution(data.caution);
  }

  async function submitReview() {
    const res = await fetch("/api/portal/stays/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingId, rating: Number(rating), comment }),
    });
    const data = await res.json();
    setMessage(res.ok ? "Review published." : data.error);
  }

  return (
    <div className="mt-4 space-y-3 border-t border-sand pt-3 text-sm">
      {message ? <p className="text-teal">{message}</p> : null}
      {(status === "confirmed" || status === "checked_in") && (
        <div className="space-y-2">
          <p className="font-semibold">
            {phase === "check_in" ? "Check-in inventory" : "Check-out inventory"}
          </p>
          {inventory?.items?.length ? (
            <ul className="text-muted">
              {inventory.items.map((item) => (
                <li key={item.name}>
                  {item.name} · {item.quantity} · {item.condition}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">Waiting for the host to list and sign inventory.</p>
          )}
          {inventory?.hostSignature && !inventory.guestSignature ? (
            <div className="flex flex-wrap gap-2">
              <input
                className="app-input"
                placeholder="Type your full name to sign"
                value={signedName}
                onChange={(e) => setSignedName(e.target.value)}
              />
              <button type="button" className="app-btn app-btn-primary" onClick={confirmInventory}>
                Confirm inventory and sign
              </button>
            </div>
          ) : null}
          {inventory?.guestSignature ? (
            <p className="text-muted">You signed as {inventory.guestSignature.signedName}.</p>
          ) : null}
        </div>
      )}

      {cautionFee > 0 && status === "checked_out" ? (
        <div className="space-y-2">
          <p className="font-semibold">Caution · ₦{cautionFee.toLocaleString()}</p>
          <p className="text-muted">Status: {caution?.status || "held"}</p>
          {caution?.proposedPercent != null ? (
            <p>Proposed guest refund: {caution.proposedPercent}%</p>
          ) : null}
          {caution?.status === "held" ? (
            <p className="text-muted">Waiting for the host to mark a full refund or open a review.</p>
          ) : null}
          {caution?.status === "refunded" || caution?.status === "settled" ? (
            <p>Refund processed: ₦{(caution.refundAmount || 0).toLocaleString()}</p>
          ) : null}
          {caution?.status === "negotiating" || caution?.status === "awaiting_consent" ? (
            <>
              <textarea
                className="app-input min-h-16"
                placeholder="Note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <input
                  className="app-input w-24"
                  value={percent}
                  onChange={(e) => setPercent(e.target.value)}
                />
                <button
                  type="button"
                  className="app-btn app-btn-secondary"
                  onClick={() => cautionAction("propose_percent", { percent: Number(percent) })}
                >
                  Propose refund %
                </button>
                <button type="button" className="app-btn app-btn-secondary" onClick={() => cautionAction("consent")}>
                  Consent to proposed %
                </button>
                <button type="button" className="app-btn app-btn-secondary" onClick={() => cautionAction("escalate")}>
                  Escalate to House In Hands
                </button>
              </div>
            </>
          ) : null}
          {caution?.status === "escalated" ? (
            <p className="text-muted">House In Hands is reviewing proof of damage.</p>
          ) : null}
        </div>
      ) : null}

      {status === "checked_out" && !reviewed ? (
        <div className="space-y-2">
          <p className="font-semibold">Review this stay</p>
          <select className="app-input" value={rating} onChange={(e) => setRating(e.target.value)}>
            {[5, 4, 3, 2, 1].map((value) => (
              <option key={value} value={value}>
                {value} star{value === 1 ? "" : "s"}
              </option>
            ))}
          </select>
          <textarea
            className="app-input min-h-16"
            placeholder="Public review"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <button type="button" className="app-btn app-btn-primary" onClick={submitReview}>
            Publish review
          </button>
        </div>
      ) : null}
    </div>
  );
}

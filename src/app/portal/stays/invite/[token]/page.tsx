"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";

export default function StayInvitePage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function accept() {
    setBusy(true);
    const res = await fetch(`/api/portal/stays/invite/${params.token}`, { method: "POST" });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Could not accept invite.");
      return;
    }
    router.push("/portal/stays");
  }

  return (
    <div className="app-card max-w-lg p-6">
      <h1 className="font-display text-2xl font-semibold">Stay team invitation</h1>
      <p className="mt-2 text-sm text-muted">
        Accept this invitation to manage the hotel or shortlet you were added to.
      </p>
      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
      <button type="button" className="app-btn app-btn-primary mt-4" onClick={accept} disabled={busy}>
        Accept invitation
      </button>
    </div>
  );
}

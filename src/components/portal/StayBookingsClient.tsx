"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import EmptyState from "@/components/ui/EmptyState";
import StayGuestStayActions from "@/components/portal/StayGuestStayActions";

type Booking = {
  id: string;
  propertyId: string;
  propertyName: string;
  unitName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  grossAmount: number;
  status: string;
  receiptNumber?: string | null;
  paymentId?: string | null;
  cautionFee: number;
  reviewed?: boolean;
};

export default function StayBookingsClient() {
  const searchParams = useSearchParams();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  async function load() {
    const res = await fetch("/api/portal/stays/bookings");
    const data = await res.json();
    setBookings(data.bookings || []);
    setLoading(false);
  }

  useEffect(() => {
    const reference =
      searchParams.get("reference") || searchParams.get("mock_ref") || "";
    if (searchParams.get("paid") && reference) {
      fetch(`/api/portal/payments/verify?reference=${encodeURIComponent(reference)}`)
        .then((res) => res.json())
        .then((data) => {
          setNotice(
            data.payment?.status === "successful" || data.payment?.receiptNumber
              ? "Payment confirmed. Your stay is booked."
              : data.error || "Payment is being confirmed."
          );
        })
        .finally(() => load());
      return;
    }
    load();
  }, [searchParams]);

  if (loading) return <p className="text-sm text-muted">Loading bookings…</p>;

  return (
    <div className="space-y-4">
      {notice ? <p className="text-sm text-teal">{notice}</p> : null}
      {bookings.length === 0 ? (
        <EmptyState
          title="No stay bookings yet"
          description="Browse hotels and shortlets, pick dates, and pay to confirm a stay."
        >
          <Link href="/stays" className="app-btn-primary">
            Browse stays
          </Link>
        </EmptyState>
      ) : (
        bookings.map((booking) => (
          <div key={booking.id} className="app-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">{booking.propertyName}</h2>
                <p className="text-sm text-muted">
                  {booking.unitName} · {String(booking.checkIn).slice(0, 10)} →{" "}
                  {String(booking.checkOut).slice(0, 10)} · {booking.nights} night(s)
                </p>
                <p className="mt-1 text-sm">
                  ₦{booking.grossAmount.toLocaleString()} · {booking.status.replace("_", " ")}
                </p>
                {booking.receiptNumber ? (
                  <p className="text-xs text-muted">Receipt {booking.receiptNumber}</p>
                ) : null}
              </div>
              <Link href={`/stays/${booking.propertyId}`} className="app-btn-primary">
                Book again
              </Link>
            </div>
            <StayGuestStayActions
              bookingId={booking.id}
              status={booking.status}
              reviewed={booking.reviewed}
              cautionFee={booking.cautionFee || 0}
            />
          </div>
        ))
      )}
    </div>
  );
}

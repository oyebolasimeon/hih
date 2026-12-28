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
  channel?: string;
};

type ReceiptView = {
  receiptNumber: string | null;
  paymentId: string;
  purposeLabel: string;
  receiptPdfUrl: string | null;
  paidAt: string | null;
  currency: string;
  breakdown: Array<{ label: string; amount: number; kind: string }>;
  payer: { name: string } | null;
  payee: { name: string } | null;
  hihLogoUrl?: string;
  business: {
    name: string;
    legalName?: string;
    cacNumber?: string;
    businessAddress?: string;
    authorizedRepName?: string;
    phone?: string;
    logoUrl?: string;
  } | null;
  stay: {
    propertyName: string;
    unitName: string;
    checkIn: string;
    checkOut: string;
    nights: number;
    guestName: string;
    channelLabel: string;
    address: string;
  } | null;
};

export default function StayBookingsClient() {
  const searchParams = useSearchParams();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [receipt, setReceipt] = useState<ReceiptView | null>(null);
  const [receiptError, setReceiptError] = useState("");
  const receiptId = searchParams.get("receipt");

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

  useEffect(() => {
    if (!receiptId) {
      setReceipt(null);
      setReceiptError("");
      return;
    }
    fetch(`/api/portal/payments/${receiptId}/receipt`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          setReceipt(null);
          setReceiptError(data.error || "Could not load receipt.");
          return;
        }
        setReceipt(data.receipt);
        setReceiptError("");
      })
      .catch(() => setReceiptError("Could not load receipt."));
  }, [receiptId]);

  if (loading) return <p className="text-sm text-muted">Loading bookings…</p>;

  return (
    <div className="space-y-4">
      {notice ? <p className="text-sm text-teal">{notice}</p> : null}
      {receiptError ? <p className="text-sm text-red-600">{receiptError}</p> : null}
      {receipt ? (
        <section className="app-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={receipt.hihLogoUrl || "/logo.png"} alt="House In Hand" className="h-11 w-11 rounded-md object-contain" />
              {receipt.business?.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={receipt.business.logoUrl} alt={receipt.business.name} className="h-11 w-11 rounded-md object-contain" />
              ) : null}
              <div>
                <p className="text-xs uppercase tracking-wider text-muted">Payment receipt</p>
                <h2 className="font-semibold">{receipt.receiptNumber || "Receipt"}</h2>
              </div>
            </div>
            {receipt.receiptPdfUrl ? (
              <a href={receipt.receiptPdfUrl} className="app-btn app-btn-primary">
                Download PDF
              </a>
            ) : null}
          </div>
          {receipt.business ? (
            <div className="rounded-sm border border-sand p-3 text-sm">
              <p className="text-xs uppercase tracking-wider text-muted">Business</p>
              <p className="font-semibold">{receipt.business.name}</p>
              {receipt.business.legalName ? <p>Legal name: {receipt.business.legalName}</p> : null}
              {receipt.business.cacNumber ? <p>CAC: {receipt.business.cacNumber}</p> : null}
              {receipt.business.businessAddress ? <p>{receipt.business.businessAddress}</p> : null}
              {receipt.business.phone ? <p>Phone: {receipt.business.phone}</p> : null}
              {receipt.business.authorizedRepName ? (
                <p>Authorised representative: {receipt.business.authorizedRepName}</p>
              ) : null}
            </div>
          ) : null}
          {receipt.stay ? (
            <div className="text-sm">
              <p className="font-semibold">
                {receipt.stay.propertyName}
                {receipt.stay.unitName ? ` · ${receipt.stay.unitName}` : ""}
              </p>
              <p className="text-muted">
                {receipt.stay.checkIn} → {receipt.stay.checkOut} · {receipt.stay.nights} night(s)
              </p>
              {receipt.stay.address ? <p className="text-muted">{receipt.stay.address}</p> : null}
              <p>Guest: {receipt.stay.guestName}</p>
              <p>Channel: {receipt.stay.channelLabel}</p>
            </div>
          ) : null}
          <ul className="divide-y divide-sand text-sm">
            {receipt.breakdown.map((line) => (
              <li key={line.label} className="flex justify-between py-2">
                <span className={line.kind === "total" ? "font-semibold" : "text-muted"}>{line.label}</span>
                <span>
                  {receipt.currency} {line.amount.toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {bookings.length === 0 ? (
        <EmptyState
          title="No stay bookings yet"
          description="Browse hotels and shortlets, pick dates, and pay to confirm a stay."
        >
          <Link href="/stays" className="app-btn app-btn-primary">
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
                {booking.channel && booking.channel !== "hih" ? (
                  <p className="text-xs text-muted">Channel {booking.channel}</p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {booking.paymentId ? (
                  <>
                    <Link href={`/portal/bookings?receipt=${booking.paymentId}`} className="app-btn app-btn-secondary">
                      View receipt
                    </Link>
                    <a
                      href={`/api/portal/payments/${booking.paymentId}/receipt/pdf`}
                      className="app-btn app-btn-secondary"
                    >
                      Download PDF
                    </a>
                  </>
                ) : null}
                <Link href={`/stays/${booking.propertyId}`} className="app-btn app-btn-primary">
                  Book again
                </Link>
              </div>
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

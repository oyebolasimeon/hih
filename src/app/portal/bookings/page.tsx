import { Suspense } from "react";
import StayBookingsClient from "@/components/portal/StayBookingsClient";
import { TableSkeleton } from "@/components/ui/Skeleton";

export default function PortalBookingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-display font-semibold">My bookings</h1>
        <p className="mt-1 text-sm text-muted">
          Hotel and shortlet stays you booked, with receipts and the option to book again.
        </p>
      </div>
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <StayBookingsClient />
      </Suspense>
    </div>
  );
}

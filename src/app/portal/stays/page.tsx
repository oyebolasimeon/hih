import { Suspense } from "react";
import StaysHostClient from "@/components/portal/StaysHostClient";
import { TableSkeleton } from "@/components/ui/Skeleton";

export default function PortalStaysPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-display font-semibold">Stays</h1>
        <p className="mt-1 text-sm text-muted">
          Manage hotels and shortlets, rooms, calendars, guests, team, books, and payouts.
        </p>
      </div>
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <StaysHostClient />
      </Suspense>
    </div>
  );
}

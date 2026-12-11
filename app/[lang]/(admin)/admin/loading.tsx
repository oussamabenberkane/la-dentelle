"use client";

import { useT } from "@/lib/i18n/client";
import { PanelSkeleton, Skeleton } from "@/components/admin/ui/States";

/** Shown while any admin screen reads its data (also the Suspense boundary the Cache Components rules require). */
export default function AdminLoading() {
  const tr = useT();
  return (
    <div role="status" aria-busy="true" aria-label={tr("Chargement")}>
      <Skeleton className="h-7 w-56" />
      <Skeleton className="mt-2 h-4 w-80 max-w-full" />
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <PanelSkeleton className="lg:col-span-2" rows={5} />
        <PanelSkeleton rows={3} />
      </div>
    </div>
  );
}

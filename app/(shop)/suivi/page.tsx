import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/States";
import { TrackingData } from "@/components/tracking/TrackingData";
import { PageTransition } from "@/components/layout/PageTransition";

export const metadata: Metadata = { title: "Suivi en direct", robots: { index: false } };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default function TrackingPage({ searchParams }: PageProps<"/suivi">) {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton />}>
        {searchParams.then((sp) => (
          <TrackingData id={first(sp.id)} token={first(sp.t)} />
        ))}
      </Suspense>
    </PageTransition>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { ConfirmationData } from "@/components/checkout/ConfirmationData";
import { PageSkeleton } from "@/components/ui/States";
import { PageTransition } from "@/components/layout/PageTransition";

export const metadata: Metadata = { title: "Commande confirmée" };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default function ConfirmationPage({ searchParams }: PageProps<"/commande/confirmation">) {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton />}>
        {searchParams.then((sp) => (
          <ConfirmationData id={first(sp.id)} token={first(sp.t)} />
        ))}
      </Suspense>
    </PageTransition>
  );
}

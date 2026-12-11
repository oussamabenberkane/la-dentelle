import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutData } from "@/components/checkout/CheckoutData";
import { PageTransition } from "@/components/layout/PageTransition";
import { PageSkeleton } from "@/components/ui/States";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Commande") };
}

export default function CheckoutPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton />}>
        <CheckoutData />
      </Suspense>
    </PageTransition>
  );
}

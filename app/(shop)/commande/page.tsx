import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutData } from "@/components/checkout/CheckoutData";
import { PageTransition } from "@/components/layout/PageTransition";
import { PageSkeleton } from "@/components/ui/States";

export const metadata: Metadata = { title: "Finalisation de commande" };

export default function CheckoutPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton />}>
        <CheckoutData />
      </Suspense>
    </PageTransition>
  );
}

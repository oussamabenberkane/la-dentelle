import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { OrdersData } from "@/components/account/OrdersData";
import { PageTransition } from "@/components/layout/PageTransition";
import { PageSkeleton } from "@/components/ui/States";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Mes commandes"), robots: { index: false } };
}

export default function OrdersPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton />}>
        <OrdersData />
      </Suspense>
    </PageTransition>
  );
}

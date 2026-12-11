import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { CartView } from "@/components/cart/CartView";
import { PageTransition } from "@/components/layout/PageTransition";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Panier") };
}

export default function CartPage() {
  return (
    <PageTransition>
      <CartView />
    </PageTransition>
  );
}

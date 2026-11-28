import type { Metadata } from "next";
import { FavoritesView } from "@/components/favorites/FavoritesView";
import { PageTransition } from "@/components/layout/PageTransition";
import { getCatalogue } from "@/lib/server/catalogue/queries";

export const metadata: Metadata = { title: "Mes favoris" };

export default async function FavoritesPage() {
  const { products } = await getCatalogue();
  return (
    <PageTransition>
      <FavoritesView products={products} />
    </PageTransition>
  );
}

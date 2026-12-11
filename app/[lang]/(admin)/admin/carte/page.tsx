import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { pageGate } from "@/components/admin/guard";
import { AvailabilityBoardView } from "@/components/admin/views/AvailabilityBoardView";
import { ProductsView } from "@/components/admin/views/ProductsView";
import { can } from "@/lib/server/auth/dal";
import { getAdminCatalogue, getAvailabilityBoard } from "@/lib/server/catalogue/admin-queries";
import { getCatalogue } from "@/lib/server/catalogue/queries";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Carte") };
}

export default async function CartePage() {
  // `catalogue:availability` is held by every role that can see the menu; editors get the full screen.
  const gate = await pageGate("catalogue:availability", "/admin/carte");
  if (!gate.ok) return gate.element;

  if (can(gate.viewer, "catalogue:write")) {
    const { products, categories } = await getAdminCatalogue();
    return <ProductsView products={products} categories={categories} />;
  }
  const [items, catalogue] = await Promise.all([getAvailabilityBoard(), getCatalogue()]);
  return <AvailabilityBoardView items={items} categories={catalogue.categories.map((c) => ({ id: c.id, name: c.name }))} />;
}

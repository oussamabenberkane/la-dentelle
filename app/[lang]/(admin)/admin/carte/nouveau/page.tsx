import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { pageGate } from "@/components/admin/guard";
import { ProductEditor } from "@/components/admin/views/ProductEditor";
import { getAdminCatalogue } from "@/lib/server/catalogue/admin-queries";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Nouveau plat") };
}

export default async function NewProductPage() {
  const gate = await pageGate("catalogue:write", "/admin/carte/nouveau");
  if (!gate.ok) return gate.element;
  const catalogue = await getAdminCatalogue();
  return <ProductEditor product={null} categories={catalogue.categories} labels={catalogue.labels} />;
}

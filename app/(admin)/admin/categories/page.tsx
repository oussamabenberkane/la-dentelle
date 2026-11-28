import type { Metadata } from "next";
import { pageGate } from "@/components/admin/guard";
import { CategoriesView } from "@/components/admin/views/CategoriesView";
import { getAdminCatalogue } from "@/lib/server/catalogue/admin-queries";

export const metadata: Metadata = { title: "Catégories et labels" };

export default async function CategoriesPage() {
  const gate = await pageGate("catalogue:write", "/admin/categories");
  if (!gate.ok) return gate.element;
  const { categories, labels } = await getAdminCatalogue();
  return <CategoriesView categories={categories} labels={labels} />;
}

import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageGate } from "@/components/admin/guard";
import { ProductEditor } from "@/components/admin/views/ProductEditor";
import { getAdminCatalogue, getAdminProduct } from "@/lib/server/catalogue/admin-queries";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Modifier un plat") };
}

/** Dynamic `[id]` route without `generateStaticParams`: blocks on the server (blocking-prerender-client-hook, CR-5). */
export const instant = false;

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const gate = await pageGate("catalogue:write", `/admin/carte/${id}`);
  if (!gate.ok) return gate.element;
  const [product, catalogue] = await Promise.all([getAdminProduct(id), getAdminCatalogue()]);
  if (!product) notFound();
  return <ProductEditor key={`${product.id}-${product.updatedAt}`} product={product} categories={catalogue.categories} labels={catalogue.labels} />;
}

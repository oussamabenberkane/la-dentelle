import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { pageGate } from "@/components/admin/guard";
import { ContentView } from "@/components/admin/views/ContentView";
import { getCatalogue } from "@/lib/server/catalogue/queries";
import { getAdminHomeContent } from "@/lib/server/content/admin-queries";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Contenu de l'accueil") };
}

export default async function ContentPage() {
  const gate = await pageGate("content:write", "/admin/contenu");
  if (!gate.ok) return gate.element;
  const [content, catalogue] = await Promise.all([getAdminHomeContent(), getCatalogue()]);
  return <ContentView content={content} products={catalogue.products.map((p) => ({ slug: p.slug, name: p.name }))} />;
}

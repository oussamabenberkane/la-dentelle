import type { Metadata } from "next";
import { pageGate } from "@/components/admin/guard";
import { PromosView } from "@/components/admin/views/PromosView";
import { getWelcomePromoConfig, listPromos } from "@/lib/server/promos/admin-queries";

export const metadata: Metadata = { title: "Codes promo" };

export default async function PromosPage() {
  const gate = await pageGate("promos:write", "/admin/promos");
  if (!gate.ok) return gate.element;
  const [promos, welcome] = await Promise.all([listPromos(), getWelcomePromoConfig()]);
  return <PromosView promos={promos} welcome={welcome} />;
}

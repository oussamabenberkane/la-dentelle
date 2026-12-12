import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageGate } from "@/components/admin/guard";
import { ClientDetailView } from "@/components/admin/clients/ClientDetailView";
import { getLocale, getT } from "@/lib/i18n/server";
import { getCustomerDetail } from "@/lib/server/account/admin-queries";
import { can } from "@/lib/server/auth/dal";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Fiche client") };
}

/** Dynamic `[id]` route without `generateStaticParams`: blocks on the server (blocking-prerender-client-hook, CR-5). */
export const instant = false;

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  // Reading the locale first makes the route dynamic before the session is read (as these pages did before).
  await getLocale();
  const { id } = await params;
  const gate = await pageGate("customers:read", `/admin/clients/${id}`);
  if (!gate.ok) return gate.element;
  const c = await getCustomerDetail(id);
  if (!c) notFound();
  return <ClientDetailView c={c} canWrite={can(gate.viewer, "customers:write")} canOrders={can(gate.viewer, "orders:read")} />;
}

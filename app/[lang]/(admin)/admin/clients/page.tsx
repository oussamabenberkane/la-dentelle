import type { Metadata } from "next";
import { Suspense } from "react";
import { pageGate } from "@/components/admin/guard";
import { ClientsView } from "@/components/admin/clients/ClientsView";
import { PanelSkeleton } from "@/components/admin/ui/States";
import { parseCustomerSort } from "@/lib/contracts/customers";
import { getLocale, getT } from "@/lib/i18n/server";
import { getCustomerDetail, getCustomerSummary, listCustomers, listTopCustomers } from "@/lib/server/account/admin-queries";
import { can } from "@/lib/server/auth/dal";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Clients") };
}

type Search = { q?: string; page?: string; sort?: string; segment?: string; id?: string };

/** The shell is static; everything that reads the request (session, search params) streams in behind this boundary, so selecting a client in the list navigates without blocking. */
export default function ClientsPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <Suspense fallback={<PanelSkeleton rows={8} />}>
      <ClientsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ClientsContent({ searchParams }: { searchParams: Promise<Search> }) {
  // Reading the locale first makes the route dynamic before the session is read (as these pages did before).
  await getLocale();
  const gate = await pageGate("customers:read", "/admin/clients");
  if (!gate.ok) return gate.element;
  const params = await searchParams;
  const q = params.q?.trim().slice(0, 80) || undefined;
  const page = Math.max(1, Math.min(10_000, Number.parseInt(params.page ?? "1", 10) || 1));
  const sort = parseCustomerSort(params.sort);
  const lapsedOnly = params.segment === "lapsed";
  const id = params.id?.slice(0, 64);
  const showTop = !q && !lapsedOnly && page === 1;

  const [list, summary, top, selected] = await Promise.all([
    listCustomers({ q, page, sort, lapsedOnly }),
    getCustomerSummary(),
    showTop ? listTopCustomers(3) : Promise.resolve(null),
    id ? getCustomerDetail(id) : Promise.resolve(null),
  ]);

  return (
    <ClientsView
      list={list}
      summary={summary}
      top={top}
      selected={selected}
      q={q}
      sort={sort}
      lapsedOnly={lapsedOnly}
      canExport={can(gate.viewer, "exports:read")}
      canWrite={can(gate.viewer, "customers:write")}
      canOrders={can(gate.viewer, "orders:read")}
    />
  );
}

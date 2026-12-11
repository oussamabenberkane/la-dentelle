import { getFormat, getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import Link from "next/link";
import { pageGate } from "@/components/admin/guard";
import { BtnAnchor } from "@/components/admin/ui/Btn";
import { PageHeader, Toolbar } from "@/components/admin/ui/Layout";
import { PageLinks } from "@/components/admin/ui/Pagination";
import { UrlSearch } from "@/components/admin/ui/Search";
import { EmptyState } from "@/components/admin/ui/States";
import { can } from "@/lib/server/auth/dal";
import { listCustomers } from "@/lib/server/account/admin-queries";
import { formatPhone } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Clients") };
}

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const tr = await getT();
  const fmt = await getFormat();
  const gate = await pageGate("customers:read", "/admin/clients");
  if (!gate.ok) return gate.element;
  const { q, page: rawPage } = await searchParams;
  const page = Math.max(1, Math.min(10_000, Number.parseInt(rawPage ?? "1", 10) || 1));
  const { customers, total, pageSize } = await listCustomers({ q: q?.slice(0, 80), page });

  return (
    <>
      <PageHeader
        title={tr("Clients")}
        description={tr("Comptes clients et leur activité. Les coordonnées sont en lecture seule.")}
        actions={
          can(gate.viewer, "exports:read") && (
            <BtnAnchor href="/api/admin/exports/customers.csv" download icon="download">
              {tr("Exporter les clients")}
            </BtnAnchor>
          )
        }
      />
      <Toolbar>
        <UrlSearch label={tr("Rechercher un client")} placeholder={tr("Nom, email ou téléphone")} />
      </Toolbar>

      {customers.length === 0 ? (
        <EmptyState
          icon="group"
          title={q ? tr("Aucun client ne correspond") : tr("Aucun client pour le moment")}
          description={q ? tr("Vérifiez l'orthographe, ou cherchez par email ou par numéro de téléphone.") : tr("Les comptes apparaissent ici dès la première inscription depuis la boutique.")}
          action={q ? <Link href="/admin/clients" className="font-bold text-primary underline">{tr("Effacer la recherche")}</Link> : undefined}
        />
      ) : (
        <>
          <div className="max-md:hidden overflow-hidden rounded-xl border border-outline-variant/50 bg-surface-container-lowest">
            <table className="w-full text-start text-body-sm">
              <caption className="sr-only">{tr("Clients")}</caption>
              <thead className="bg-surface-container-low text-on-surface-variant">
                <tr>
                  <th scope="col" className="h-10 px-3 font-bold">{tr("Client")}</th>
                  <th scope="col" className="px-3 font-bold max-lg:hidden">{tr("Contact")}</th>
                  <th scope="col" className="px-3 text-end font-bold">{tr("Commandes")}</th>
                  <th scope="col" className="px-3 text-end font-bold max-lg:hidden">{tr("Total livré")}</th>
                  <th scope="col" className="px-3 font-bold">{tr("Dernière commande")}</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id} className="h-(--adm-row-h) border-t border-outline-variant/40 hover:bg-surface-container-low/70">
                    <th scope="row" className="px-3 text-start font-bold">
                      <Link href={`/admin/clients/${c.id}`} className="block min-h-(--adm-ctl-h-sm) content-center text-primary hover:underline">
                        {c.firstName} {c.lastName}
                      </Link>
                    </th>
                    <td className="px-3 text-on-surface-variant max-lg:hidden">
                      <span className="block">{c.email}</span>
                      <span className="tabular block">{c.phone ? formatPhone(c.phone) : tr("Pas de téléphone")}</span>
                    </td>
                    <td className="tabular px-3 text-end">{c.orderCount}</td>
                    <td className="tabular whitespace-nowrap px-3 text-end max-lg:hidden">{fmt.price(c.deliveredTotal)}</td>
                    <td className="px-3 text-on-surface-variant">{c.lastOrderAt ? fmt.date(c.lastOrderAt) : tr("Jamais")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="divide-y divide-outline-variant/40 rounded-xl border border-outline-variant/50 bg-surface-container-lowest md:hidden" aria-label={tr("Clients")}>
            {customers.map((c) => (
              <li key={c.id}>
                <Link href={`/admin/clients/${c.id}`} className="block min-h-(--adm-row-h) px-3 py-3">
                  <span className="block text-body-md font-bold text-primary">{c.firstName} {c.lastName}</span>
                  <span className="block truncate text-body-sm text-on-surface-variant">{c.email}</span>
                  <span className="tabular mt-0.5 block text-body-sm text-on-surface-variant">
                    {c.orderCount} {c.orderCount > 1 ? tr("commandes") : tr("commande")}, {fmt.price(c.deliveredTotal)}{" "}{tr("livrés")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <PageLinks page={page} pageSize={pageSize} total={total} basePath="/admin/clients" params={{ q }} />
        </>
      )}
    </>
  );
}

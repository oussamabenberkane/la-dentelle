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
import { formatDate, formatPhone, formatPrice } from "@/lib/format";

export const metadata: Metadata = { title: "Clients" };

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const gate = await pageGate("customers:read", "/admin/clients");
  if (!gate.ok) return gate.element;
  const { q, page: rawPage } = await searchParams;
  const page = Math.max(1, Math.min(10_000, Number.parseInt(rawPage ?? "1", 10) || 1));
  const { customers, total, pageSize } = await listCustomers({ q: q?.slice(0, 80), page });

  return (
    <>
      <PageHeader
        title="Clients"
        description="Comptes clients et leur activité. Les coordonnées sont en lecture seule."
        actions={
          can(gate.viewer, "exports:read") && (
            <BtnAnchor href="/api/admin/exports/customers.csv" download icon="download">
              Exporter les clients
            </BtnAnchor>
          )
        }
      />
      <Toolbar>
        <UrlSearch label="Rechercher un client" placeholder="Nom, email ou téléphone" />
      </Toolbar>

      {customers.length === 0 ? (
        <EmptyState
          icon="group"
          title={q ? "Aucun client ne correspond" : "Aucun client pour le moment"}
          description={q ? "Vérifiez l'orthographe, ou cherchez par email ou par numéro de téléphone." : "Les comptes apparaissent ici dès la première inscription depuis la boutique."}
          action={q ? <Link href="/admin/clients" className="font-bold text-primary underline">Effacer la recherche</Link> : undefined}
        />
      ) : (
        <>
          <div className="max-md:hidden overflow-hidden rounded-xl border border-outline-variant/50 bg-surface-container-lowest">
            <table className="w-full text-left text-body-sm">
              <caption className="sr-only">Clients</caption>
              <thead className="bg-surface-container-low text-on-surface-variant">
                <tr>
                  <th scope="col" className="h-10 px-3 font-bold">Client</th>
                  <th scope="col" className="px-3 font-bold max-lg:hidden">Contact</th>
                  <th scope="col" className="px-3 text-right font-bold">Commandes</th>
                  <th scope="col" className="px-3 text-right font-bold max-lg:hidden">Total livré</th>
                  <th scope="col" className="px-3 font-bold">Dernière commande</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id} className="h-(--adm-row-h) border-t border-outline-variant/40 hover:bg-surface-container-low/70">
                    <th scope="row" className="px-3 text-left font-bold">
                      <Link href={`/admin/clients/${c.id}`} className="block min-h-(--adm-ctl-h-sm) content-center text-primary hover:underline">
                        {c.firstName} {c.lastName}
                      </Link>
                    </th>
                    <td className="px-3 text-on-surface-variant max-lg:hidden">
                      <span className="block">{c.email}</span>
                      <span className="tabular block">{c.phone ? formatPhone(c.phone) : "Pas de téléphone"}</span>
                    </td>
                    <td className="tabular px-3 text-right">{c.orderCount}</td>
                    <td className="tabular whitespace-nowrap px-3 text-right max-lg:hidden">{formatPrice(c.deliveredTotal)}</td>
                    <td className="px-3 text-on-surface-variant">{c.lastOrderAt ? formatDate(c.lastOrderAt) : "Jamais"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="divide-y divide-outline-variant/40 rounded-xl border border-outline-variant/50 bg-surface-container-lowest md:hidden" aria-label="Clients">
            {customers.map((c) => (
              <li key={c.id}>
                <Link href={`/admin/clients/${c.id}`} className="block min-h-(--adm-row-h) px-3 py-3">
                  <span className="block text-body-md font-bold text-primary">{c.firstName} {c.lastName}</span>
                  <span className="block truncate text-body-sm text-on-surface-variant">{c.email}</span>
                  <span className="tabular mt-0.5 block text-body-sm text-on-surface-variant">
                    {c.orderCount} {c.orderCount > 1 ? "commandes" : "commande"}, {formatPrice(c.deliveredTotal)} livrés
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

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageGate } from "@/components/admin/guard";
import { PageHeader, Panel } from "@/components/admin/ui/Layout";
import { BackLink } from "@/components/admin/ui/States";
import { Badge } from "@/components/admin/ui/StatusBadge";
import { StatusBadge } from "@/components/admin/ui/StatusBadge";
import { BtnLink } from "@/components/admin/ui/Btn";
import { getCustomerDetail } from "@/lib/server/account/admin-queries";
import { can } from "@/lib/server/auth/dal";
import { formatDate, formatPhone, formatPrice, formatTime } from "@/lib/format";

export const metadata: Metadata = { title: "Fiche client" };

/** Dynamic `[id]` route without `generateStaticParams`: blocks on the server (blocking-prerender-client-hook, CR-5). */
export const instant = false;

const PROVIDER: Record<string, string> = { credential: "Email et mot de passe", google: "Google", facebook: "Facebook" };

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const gate = await pageGate("customers:read", `/admin/clients/${id}`);
  if (!gate.ok) return gate.element;
  const c = await getCustomerDetail(id);
  if (!c) notFound();
  const canOrders = can(gate.viewer, "orders:read");

  return (
    <>
      <PageHeader back={<BackLink href="/admin/clients">Clients</BackLink>} title={`${c.firstName} ${c.lastName}`} description={`Client depuis le ${formatDate(c.memberSince)}.`} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title="Coordonnées">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-body-sm">
            <dt className="text-on-surface-variant">Email</dt>
            <dd className="break-all font-bold"><a className="text-primary hover:underline" href={`mailto:${c.email}`}>{c.email}</a></dd>
            <dt className="text-on-surface-variant">Téléphone</dt>
            <dd className="tabular font-bold">{c.phone ? <a className="text-primary hover:underline" href={`tel:+213${c.phone}`}>{formatPhone(c.phone)}</a> : "Non renseigné"}</dd>
            <dt className="text-on-surface-variant">Connexion</dt>
            <dd className="flex flex-wrap gap-1">{c.providers.length ? c.providers.map((p) => <Badge key={p}>{PROVIDER[p] ?? p}</Badge>) : "—"}</dd>
            <dt className="text-on-surface-variant">Consentement</dt>
            <dd>{c.consentAt ? `Donné le ${formatDate(c.consentAt)}` : "Non enregistré (inscription sociale)"}</dd>
          </dl>
          <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg bg-outline-variant/50 *:bg-surface-container-lowest">
            <p className="px-3 py-2 text-body-sm text-on-surface-variant">Commandes<span className="tabular block text-headline-sm font-bold text-on-surface">{c.orderCount}</span></p>
            <p className="px-3 py-2 text-body-sm text-on-surface-variant">Total livré<span className="tabular block whitespace-nowrap text-headline-sm font-bold text-on-surface">{formatPrice(c.deliveredTotal)}</span></p>
          </div>
        </Panel>

        <Panel title="Adresses" description={`${c.addresses.length} enregistrée(s)`}>
          {c.addresses.length === 0 ? (
            <p className="text-body-sm text-on-surface-variant">Aucune adresse enregistrée.</p>
          ) : (
            <ul className="space-y-3">
              {c.addresses.map((a, i) => (
                <li key={i} className="text-body-sm">
                  <p className="flex flex-wrap items-center gap-2 font-bold text-on-surface">
                    {a.label}
                    {a.isDefault && <Badge tone="primary">Par défaut</Badge>}
                  </p>
                  <p className="text-on-surface-variant">{[a.street, a.building].filter(Boolean).join(", ")}</p>
                  <p className="text-on-surface-variant">{a.zoneName}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Dernières commandes" bodyClassName="p-0" className="lg:col-span-3">
          {c.recentOrders.length === 0 ? (
            <p className="p-4 text-body-sm text-on-surface-variant">Ce client n&apos;a pas encore commandé.</p>
          ) : (
            <table className="w-full text-left text-body-sm">
              <caption className="sr-only">Dernières commandes du client</caption>
              <thead className="text-on-surface-variant">
                <tr>
                  <th scope="col" className="px-4 py-2 font-bold">Commande</th>
                  <th scope="col" className="px-3 py-2 font-bold">Date</th>
                  <th scope="col" className="px-3 py-2 font-bold">État</th>
                  <th scope="col" className="px-4 py-2 text-right font-bold">Total</th>
                </tr>
              </thead>
              <tbody>
                {c.recentOrders.map((o) => (
                  <tr key={o.id} className="border-t border-outline-variant/40">
                    <th scope="row" className="px-4 py-2 font-bold">
                      {canOrders ? <BtnLink href={`/admin/commandes?id=${o.id}`} size="sm" variant="ghost" className="-ml-2.5">{o.id}</BtnLink> : o.id}
                    </th>
                    <td className="tabular px-3 py-2 text-on-surface-variant">{formatDate(o.createdAt)} à {formatTime(o.createdAt)}</td>
                    <td className="px-3 py-2"><StatusBadge status={o.status} /></td>
                    <td className="tabular whitespace-nowrap px-4 py-2 text-right font-bold">{formatPrice(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </>
  );
}

import { getFormat, getT } from "@/lib/i18n/server";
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
import { formatPhone, formatTime } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Fiche client") };
}

/** Dynamic `[id]` route without `generateStaticParams`: blocks on the server (blocking-prerender-client-hook, CR-5). */
export const instant = false;

const PROVIDER: Record<string, string> = { credential: "Email et mot de passe", google: "Google" };

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const tr = await getT();
  const fmt = await getFormat();
  const { id } = await params;
  const gate = await pageGate("customers:read", `/admin/clients/${id}`);
  if (!gate.ok) return gate.element;
  const c = await getCustomerDetail(id);
  if (!c) notFound();
  const canOrders = can(gate.viewer, "orders:read");

  return (
    <>
      <PageHeader back={<BackLink href="/admin/clients">{tr("Clients")}</BackLink>} title={`${c.firstName} ${c.lastName}`} description={tr("Client depuis le {v0}.", { v0: fmt.date(c.memberSince) })} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title={tr("Coordonnées")}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-body-sm">
            <dt className="text-on-surface-variant">{tr("Email")}</dt>
            <dd className="break-all font-bold"><a className="text-primary hover:underline" href={`mailto:${c.email}`}>{c.email}</a></dd>
            <dt className="text-on-surface-variant">{tr("Téléphone")}</dt>
            <dd className="tabular font-bold">{c.phone ? <a className="text-primary hover:underline" href={`tel:+213${c.phone}`}>{formatPhone(c.phone)}</a> : tr("Non renseigné")}</dd>
            <dt className="text-on-surface-variant">{tr("Connexion")}</dt>
            <dd className="flex flex-wrap gap-1">{c.providers.length ? c.providers.map((p) => <Badge key={p}>{PROVIDER[p] ?? p}</Badge>) : "—"}</dd>
            <dt className="text-on-surface-variant">{tr("Consentement")}</dt>
            <dd>{c.consentAt ? tr("Donné le {v0}", { v0: fmt.date(c.consentAt) }) : tr("Non enregistré (inscription sociale)")}</dd>
          </dl>
          <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg bg-outline-variant/50 *:bg-surface-container-lowest">
            <p className="px-3 py-2 text-body-sm text-on-surface-variant">{tr("Commandes")}<span className="tabular block text-headline-sm font-bold text-on-surface">{c.orderCount}</span></p>
            <p className="px-3 py-2 text-body-sm text-on-surface-variant">{tr("Total livré")}<span className="tabular block whitespace-nowrap text-headline-sm font-bold text-on-surface">{fmt.price(c.deliveredTotal)}</span></p>
          </div>
        </Panel>

        <Panel title={tr("Adresses")} description={tr("{length} enregistrée(s)", { length: c.addresses.length })}>
          {c.addresses.length === 0 ? (
            <p className="text-body-sm text-on-surface-variant">{tr("Aucune adresse enregistrée.")}</p>
          ) : (
            <ul className="space-y-3">
              {c.addresses.map((a, i) => (
                <li key={i} className="text-body-sm">
                  <p className="flex flex-wrap items-center gap-2 font-bold text-on-surface">
                    {a.label}
                    {a.isDefault && <Badge tone="primary">{tr("Par défaut")}</Badge>}
                  </p>
                  <p className="text-on-surface-variant">{[a.street, a.building].filter(Boolean).join(", ")}</p>
                  <p className="text-on-surface-variant">{a.area}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={tr("Dernières commandes")} bodyClassName="p-0" className="lg:col-span-3">
          {c.recentOrders.length === 0 ? (
            <p className="p-4 text-body-sm text-on-surface-variant">{tr("Ce client n'a pas encore commandé.")}</p>
          ) : (
            <table className="w-full text-start text-body-sm">
              <caption className="sr-only">{tr("Dernières commandes du client")}</caption>
              <thead className="text-on-surface-variant">
                <tr>
                  <th scope="col" className="px-4 py-2 font-bold">{tr("Commande")}</th>
                  <th scope="col" className="px-3 py-2 font-bold">{tr("Date")}</th>
                  <th scope="col" className="px-3 py-2 font-bold">{tr("État")}</th>
                  <th scope="col" className="px-4 py-2 text-end font-bold">{tr("Total")}</th>
                </tr>
              </thead>
              <tbody>
                {c.recentOrders.map((o) => (
                  <tr key={o.id} className="border-t border-outline-variant/40">
                    <th scope="row" className="px-4 py-2 font-bold">
                      {canOrders ? <BtnLink href={`/admin/commandes?id=${o.id}`} size="sm" variant="ghost" className="-ms-2.5">{o.id}</BtnLink> : o.id}
                    </th>
                    <td className="tabular px-3 py-2 text-on-surface-variant">{fmt.date(o.createdAt)} à {formatTime(o.createdAt)}</td>
                    <td className="px-3 py-2"><StatusBadge status={o.status} /></td>
                    <td className="tabular whitespace-nowrap px-4 py-2 text-end font-bold">{fmt.price(o.total)}</td>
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

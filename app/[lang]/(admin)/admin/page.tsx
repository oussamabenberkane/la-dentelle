import { getFormat, getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { DailyOrdersChart, ShareBar, StatusBreakdown } from "@/components/admin/views/DashboardParts";
import { pageGate } from "@/components/admin/guard";
import { BtnAnchor, BtnLink } from "@/components/admin/ui/Btn";
import { PageHeader, Panel, Stat } from "@/components/admin/ui/Layout";
import { SegmentedLinks } from "@/components/admin/ui/SegmentedControl";
import { EmptyState } from "@/components/admin/ui/States";
import { Icon } from "@/components/ui/Icon";
import { can } from "@/lib/server/auth/dal";
import { getDashboardKpis } from "@/lib/server/reports/kpis";
import { DASHBOARD_RANGES, DASHBOARD_RANGE_LABEL, DashboardRangeSchema } from "@/lib/contracts/reports";
import { formatNumber } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Tableau de bord") };
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const tr = await getT();
  const fmt = await getFormat();
  // Kitchen and couriers have no figures: send them to their own screen instead of an error.
  const gate = await pageGate("reports:read", "/admin", { redirectDenied: true });
  if (!gate.ok) return gate.element;
  const { range: rawRange } = await searchParams;
  const parsed = DashboardRangeSchema.safeParse(rawRange);
  const range = parsed.success ? parsed.data : "today";
  const kpis = await getDashboardKpis(range);
  const canOrders = can(gate.viewer, "orders:read");
  const canExport = can(gate.viewer, "exports:read");
  const pending = kpis.byStatus.en_attente ?? 0;

  return (
    <>
      <PageHeader
        title={tr("Tableau de bord")}
        description={tr("Commandes passées sur la période, chiffre d'affaires sur les commandes livrées.")}
        actions={
          <>
            <SegmentedLinks
              aria-label={tr("Période")}
              activeValue={range}
              options={DASHBOARD_RANGES.map((r) => ({ value: r, label: DASHBOARD_RANGE_LABEL[r], href: r === "today" ? "/admin" : `/admin?range=${r}` }))}
            />
            {canExport && (
              <BtnAnchor href={`/api/admin/exports/orders.csv?from=${kpis.from}&to=${kpis.to}`} download icon="download">
                {tr("Exporter les commandes")}
              </BtnAnchor>
            )}
          </>
        }
      />

      {canOrders && range === "today" && (
        <div
          role="status"
          className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${pending > 0 ? "border-secondary/40 bg-secondary-container/40" : "border-outline-variant/50 bg-surface-container-lowest"}`}
        >
          <p className="flex items-center gap-2 text-body-md font-bold text-on-surface">
            <Icon name={pending > 0 ? "schedule" : "check_circle"} size={20} className={pending > 0 ? "text-secondary" : "text-primary"} />
            {pending > 0 ? tr("{pending} {v1} votre réponse", { pending: pending, v1: pending > 1 ? "commandes attendent" : "commande attend" }) : tr("Aucune commande en attente de réponse")}
          </p>
          <BtnLink href="/admin/commandes" variant={pending > 0 ? "primary" : "secondary"} icon="receipt_long">
            {tr("Ouvrir les commandes")}
          </BtnLink>
        </div>
      )}

      <section aria-label={tr("Chiffres clés")} className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-outline-variant/50 bg-outline-variant/50 *:bg-surface-container-lowest md:grid-cols-5">
        <Stat label={tr("Chiffre d'affaires")} emphasis value={fmt.price(kpis.revenue)} note={`${kpis.deliveredCount} ${tr(kpis.deliveredCount > 1 ? "livrées" : "livrée")}`} className="col-span-2 md:col-span-1" />
        <Stat label={tr("Commandes")} value={formatNumber(kpis.orderCount)} note={kpis.refusedCount + kpis.cancelledCount > 0 ? tr("{refusedCount} refusée(s), {cancelledCount} annulée(s)", { refusedCount: kpis.refusedCount, cancelledCount: kpis.cancelledCount }) : tr("Aucune refusée ni annulée")} />
        <Stat label={tr("Panier moyen")} value={kpis.deliveredCount ? fmt.price(kpis.averageBasket) : "—"} />
        <Stat label={tr("Délai moyen")} value={kpis.averageDeliveryMinutes === null ? "—" : `${formatNumber(kpis.averageDeliveryMinutes)} min`} note={tr("De la commande à la livraison")} />
        <Stat label={tr("Nouveaux clients")} value={formatNumber(kpis.newCustomers)} />
      </section>

      {kpis.orderCount === 0 ? (
        <EmptyState
          icon="receipt_long"
          title={tr("Aucune commande sur cette période")}
          description={tr("Les chiffres apparaissent dès la première commande. Essayez une période plus longue ou vérifiez que la boutique est ouverte.")}
          action={
            <>
              {range !== "30d" && (
                <BtnLink href="/admin?range=30d" variant="secondary">
                  {tr("Voir 30 jours")}
                </BtnLink>
              )}
              <BtnLink href="/admin/reglages" variant="secondary" icon="settings">
                {tr("Horaires et pause")}
              </BtnLink>
            </>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          {kpis.series.length > 1 && (
            <Panel title={tr("Commandes par jour")} className="lg:col-span-3">
              <DailyOrdersChart series={kpis.series} />
            </Panel>
          )}
          <Panel title={tr("Commandes par statut")} className={kpis.series.length > 1 ? "lg:col-span-2" : "lg:col-span-5"}>
            <StatusBreakdown byStatus={kpis.byStatus} total={kpis.orderCount} />
          </Panel>

          <Panel title={tr("Plats les plus commandés")} className="lg:col-span-3" bodyClassName="p-0">
            {kpis.topProducts.length === 0 ? (
              <p className="p-4 text-body-sm text-on-surface-variant">{tr("Aucun plat vendu sur cette période.")}</p>
            ) : (
              <table className="w-full text-start text-body-sm">
                <caption className="sr-only">{tr("Plats les plus commandés")}</caption>
                <thead>
                  <tr className="text-on-surface-variant">
                    <th scope="col" className="px-4 py-2 font-bold">{tr("Plat")}</th>
                    <th scope="col" className="w-1/4 px-2 py-2 font-bold max-sm:hidden"><span className="sr-only">{tr("Part")}</span></th>
                    <th scope="col" className="px-2 py-2 text-end font-bold">{tr("Quantité")}</th>
                    <th scope="col" className="px-4 py-2 text-end font-bold">{tr("Montant")}</th>
                  </tr>
                </thead>
                <tbody>
                  {kpis.topProducts.map((p) => (
                    <tr key={p.slug} className="border-t border-outline-variant/40">
                      <th scope="row" className="px-4 py-2 font-bold text-on-surface">{p.name}</th>
                      <td className="px-2 py-2 max-sm:hidden"><ShareBar value={p.units} max={kpis.topProducts[0].units} label={tr("{units} vendus", { units: p.units })} /></td>
                      <td className="tabular px-2 py-2 text-end">{formatNumber(p.units)}</td>
                      <td className="tabular whitespace-nowrap px-4 py-2 text-end">{fmt.price(p.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>

          <Panel title={tr("Commandes par quartier")} className="lg:col-span-2" bodyClassName="p-0">
            {kpis.byArea.length === 0 ? (
              <p className="p-4 text-body-sm text-on-surface-variant">{tr("Aucune commande localisée.")}</p>
            ) : (
              <table className="w-full text-start text-body-sm">
                <caption className="sr-only">{tr("Commandes par quartier")}</caption>
                <thead>
                  <tr className="text-on-surface-variant">
                    <th scope="col" className="px-4 py-2 font-bold">{tr("Quartier")}</th>
                    <th scope="col" className="px-2 py-2 text-end font-bold">{tr("Commandes")}</th>
                    <th scope="col" className="px-4 py-2 text-end font-bold">{tr("Montant")}</th>
                  </tr>
                </thead>
                <tbody>
                  {kpis.byArea.map((z) => (
                    <tr key={z.area} className="border-t border-outline-variant/40">
                      <th scope="row" className="px-4 py-2 font-bold text-on-surface">{z.area}</th>
                      <td className="tabular px-2 py-2 text-end">{formatNumber(z.orders)}</td>
                      <td className="tabular whitespace-nowrap px-4 py-2 text-end">{fmt.price(z.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </div>
      )}

    </>
  );
}

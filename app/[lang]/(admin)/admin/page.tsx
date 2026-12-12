import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { CountUp, DailyOrdersChart, RankedTable, StatusBreakdown } from "@/components/admin/views/DashboardParts";
import { pageGate } from "@/components/admin/guard";
import { BtnAnchor, BtnLink } from "@/components/admin/ui/Btn";
import { PageHeader, Panel, Stat } from "@/components/admin/ui/Layout";
import { SegmentedLinks } from "@/components/admin/ui/SegmentedControl";
import { EmptyState } from "@/components/admin/ui/States";
import { Icon } from "@/components/ui/Icon";
import { can } from "@/lib/server/auth/dal";
import { getDashboardKpis } from "@/lib/server/reports/kpis";
import { DASHBOARD_RANGES, DASHBOARD_RANGE_LABEL, DashboardRangeSchema } from "@/lib/contracts/reports";
import type { CSSProperties } from "react";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Tableau de bord") };
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const tr = await getT();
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
  const hasSeries = kpis.series.length > 1;
  const delay = (ms: number) => ({ "--d": ms }) as CSSProperties;

  return (
    <>
      <PageHeader
        className="mb-3"
        title={tr("Tableau de bord")}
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
          style={delay(0)}
          className={`dash-in mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border px-4 py-2 ${pending > 0 ? "border-secondary/40 bg-secondary-container/40" : "border-outline-variant/50 bg-surface-container-lowest"}`}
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

      <section aria-label={tr("Chiffres clés")} style={delay(60)} className="dash-in mb-3 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-outline-variant/50 bg-outline-variant/50 *:bg-surface-container-lowest md:grid-cols-5">
        <Stat label={tr("Chiffre d'affaires")} emphasis value={<CountUp kind="price" value={kpis.revenue} />} note={`${kpis.deliveredCount} ${tr(kpis.deliveredCount > 1 ? "livrées" : "livrée")}`} className="col-span-2 py-2.5 md:col-span-1" />
        <Stat label={tr("Commandes")} value={<CountUp value={kpis.orderCount} />} note={kpis.refusedCount + kpis.cancelledCount > 0 ? tr("{refusedCount} refusée(s), {cancelledCount} annulée(s)", { refusedCount: kpis.refusedCount, cancelledCount: kpis.cancelledCount }) : tr("Aucune refusée ni annulée")} className="py-2.5" />
        <Stat label={tr("Panier moyen")} value={kpis.deliveredCount ? <CountUp kind="price" value={kpis.averageBasket} /> : "—"} className="py-2.5" />
        <Stat label={tr("Délai moyen")} value={kpis.averageDeliveryMinutes === null ? "—" : <CountUp kind="minutes" value={kpis.averageDeliveryMinutes} />} note={tr("De la commande à la livraison")} className="py-2.5" />
        <Stat label={tr("Nouveaux clients")} value={<CountUp value={kpis.newCustomers} />} className="py-2.5" />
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
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          {hasSeries && (
            <Panel title={tr("Commandes par jour")} className="dash-in lg:col-span-7" style={delay(120)}>
              <DailyOrdersChart series={kpis.series} />
            </Panel>
          )}
          <Panel title={tr("Commandes par statut")} className="dash-in lg:col-span-5" bodyClassName="@container" style={delay(hasSeries ? 180 : 120)}>
            <StatusBreakdown byStatus={kpis.byStatus} total={kpis.orderCount} />
          </Panel>

          <Panel title={tr("Plats les plus commandés")} className="dash-in lg:col-span-7" bodyClassName="p-0" style={delay(hasSeries ? 240 : 180)}>
            <RankedTable
              caption={tr("Plats les plus commandés")}
              nameLabel={tr("Plat")}
              countLabel={tr("Quantité")}
              amountLabel={tr("Montant")}
              empty={tr("Aucun plat vendu sur cette période.")}
              rows={kpis.topProducts.map((p) => ({ key: p.slug, name: p.name, count: p.units, amount: p.revenue }))}
            />
          </Panel>

          <Panel title={tr("Commandes par quartier")} className={`dash-in ${hasSeries ? "lg:col-span-5" : "lg:col-span-12"}`} bodyClassName="p-0" style={delay(hasSeries ? 300 : 240)}>
            <RankedTable
              caption={tr("Commandes par quartier")}
              nameLabel={tr("Quartier")}
              countLabel={tr("Commandes")}
              amountLabel={tr("Montant livré")}
              empty={tr("Aucune commande localisée.")}
              rows={kpis.byArea.map((z) => ({ key: z.area, name: z.area, count: z.orders, amount: z.revenue }))}
            />
          </Panel>
        </div>
      )}
    </>
  );
}

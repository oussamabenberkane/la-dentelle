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
  const lost = kpis.refusedCount + kpis.cancelledCount;

  return (
    <>
      <PageHeader
        title={tr("Tableau de bord")}
        actions={
          <>
            <SegmentedLinks
              aria-label={tr("Période")}
              activeValue={range}
              options={DASHBOARD_RANGES.map((r) => ({ value: r, label: DASHBOARD_RANGE_LABEL[r], href: r === "today" ? "/admin" : `/admin?range=${r}` }))}
            />
            {canExport && (
              <BtnAnchor href={`/api/admin/exports/orders.csv?from=${kpis.from}&to=${kpis.to}`} download icon="download" aria-label={tr("Exporter les commandes")} className="max-sm:size-(--adm-ctl-h) max-sm:gap-0 max-sm:px-0">
                <span className="max-sm:sr-only">{tr("Exporter")}</span>
              </BtnAnchor>
            )}
          </>
        }
      />

      {/* What needs a person right now comes before any figure. */}
      {canOrders && range === "today" && pending > 0 && (
        <div
          role="status"
          style={delay(0)}
          className="dash-in mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-(--adm-radius-panel) bg-secondary-container px-4 py-3 sm:px-5"
        >
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-container-lowest/70 text-secondary">
            <Icon name="schedule" size={22} />
          </span>
          <p className="min-w-0 flex-1 text-body-md font-semibold text-on-secondary-fixed">
            {tr("{pending} {v1} votre réponse", { pending: pending, v1: pending > 1 ? "commandes attendent" : "commande attend" })}
          </p>
          <BtnLink href="/admin/commandes" variant="primary" icon="receipt_long" className="max-sm:w-full">
            {tr("Ouvrir les commandes")}
          </BtnLink>
        </div>
      )}

      <section aria-label={tr("Chiffres clés")} className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* The ledger: the period's takings, set large. */}
        <div style={delay(40)} className="dash-in relative flex min-h-44 flex-col justify-between overflow-hidden rounded-(--adm-radius-panel) bg-(--adm-lime) p-5 sm:p-6 lg:col-span-5">
          <span aria-hidden className="pointer-events-none absolute -end-16 -top-20 size-56 rounded-full border border-dashed border-(--adm-moss)/25" />
          <span aria-hidden className="pointer-events-none absolute -end-6 -top-10 size-36 rounded-full border border-dashed border-(--adm-moss)/20" />
          <p className="relative text-label-lg font-semibold text-on-primary-fixed">{tr("Chiffre d'affaires")}</p>
          <div className="relative mt-6">
            <p className="adm-figure text-[clamp(2.25rem,9vw,3.5rem)] text-on-primary-fixed">
              <CountUp kind="price" value={kpis.revenue} />
            </p>
            <p className="mt-2 text-body-sm font-medium text-on-primary-fixed/80">
              {kpis.deliveredCount} {tr(kpis.deliveredCount > 1 ? "commandes livrées" : "commande livrée")}
            </p>
          </div>
        </div>

        <div style={delay(90)} className="dash-in adm-panel grid grid-cols-2 lg:col-span-7">
          <Stat
            label={tr("Commandes")}
            value={<CountUp value={kpis.orderCount} />}
            note={lost > 0 ? tr("{refusedCount} refusée(s), {cancelledCount} annulée(s)", { refusedCount: kpis.refusedCount, cancelledCount: kpis.cancelledCount }) : tr("Aucune refusée ni annulée")}
            className="border-e border-b border-outline-variant"
          />
          <Stat label={tr("Panier moyen")} value={kpis.deliveredCount ? <CountUp kind="price" value={kpis.averageBasket} /> : "—"} className="border-b border-outline-variant" />
          <Stat
            label={tr("Délai moyen")}
            value={kpis.averageDeliveryMinutes === null ? "—" : <CountUp kind="minutes" value={kpis.averageDeliveryMinutes} />}
            note={tr("De la commande à la livraison")}
            className="border-e border-outline-variant"
          />
          <Stat label={tr("Nouveaux clients")} value={<CountUp value={kpis.newCustomers} />}  />
        </div>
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
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
          {hasSeries && (
            <Panel title={tr("Commandes par jour")} className="dash-in lg:col-span-7" style={delay(140)}>
              <DailyOrdersChart series={kpis.series} />
            </Panel>
          )}
          <Panel title={tr("Commandes par statut")} className={`dash-in ${hasSeries ? "lg:col-span-5" : "lg:col-span-12"}`} bodyClassName="@container" style={delay(hasSeries ? 190 : 140)}>
            <StatusBreakdown byStatus={kpis.byStatus} total={kpis.orderCount} />
          </Panel>

          <Panel title={tr("Plats les plus commandés")} className="dash-in lg:col-span-7" flush style={delay(hasSeries ? 240 : 190)}>
            <RankedTable
              caption={tr("Plats les plus commandés")}
              nameLabel={tr("Plat")}
              countLabel={tr("Quantité")}
              amountLabel={tr("Montant")}
              empty={tr("Aucun plat vendu sur cette période.")}
              rows={kpis.topProducts.map((p) => ({ key: p.slug, name: p.name, count: p.units, amount: p.revenue }))}
            />
          </Panel>

          <Panel title={tr("Commandes par quartier")} className="dash-in lg:col-span-5" flush style={delay(hasSeries ? 290 : 240)}>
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

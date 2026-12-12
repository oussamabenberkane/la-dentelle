"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { useFormat, useT } from "@/lib/i18n/client";
import { Icon } from "@/components/ui/Icon";
import { Select } from "@/components/ui/Select";
import { Avatar } from "@/components/admin/ui/Avatar";
import { Btn } from "@/components/admin/ui/Btn";
import { PageHeader } from "@/components/admin/ui/Layout";
import { SearchField } from "@/components/admin/ui/Search";
import { SegmentedControl } from "@/components/admin/ui/SegmentedControl";
import { EmptyState, ErrorState, Skeleton } from "@/components/admin/ui/States";
import { StatusBadge } from "@/components/admin/ui/StatusBadge";
import { cn } from "@/lib/cn";
import type { OrderStatus } from "@/lib/contracts/enums";
import type { BoardOrderDTO, OrderBoardDTO } from "@/lib/contracts/orders";
import { AgeChip } from "./OrderCard";
import { urgencyOf } from "./urgency";
import { useLocalPref } from "./use-local-pref";
import { useNow } from "./use-now";
import { useOrderFeed } from "./use-order-feed";

/** Orders that belong on this screen: accepted, not yet delivered. */
const DELIVERY_STATUSES = ["en_route", "prete", "preparation", "confirmee"] as const satisfies readonly OrderStatus[];
type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

const STATUS_CHIP_LABEL: Record<DeliveryStatus, string> = {
  en_route: "En livraison",
  prete: "Prêtes",
  preparation: "En cuisine",
  confirmee: "Confirmées",
};

type GroupBy = "statut" | "livreur" | "quartier" | "aucun";
type Display = "cartes" | "liste";
type SortBy = "anciennes" | "recentes";

const NO_COURIER = "none";
const K_GROUP = "ld_deliv_group";
const K_DISPLAY = "ld_deliv_display";
const K_SORT = "ld_deliv_sort";
const K_HIDDEN = "ld_deliv_hidden";
const K_COLLAPSED = "ld_deliv_collapsed";

/** A set of strings kept in `localStorage` as JSON (hydration-safe through `useLocalPref`). */
function useSetPref(key: string): [Set<string>, (value: string) => void, () => void] {
  const [raw, setRaw] = useLocalPref(key, "[]");
  const set = useMemo(() => {
    try {
      const parsed: unknown = JSON.parse(raw);
      return new Set(Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : []);
    } catch {
      return new Set<string>();
    }
  }, [raw]);
  const toggle = (value: string) => {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    setRaw(JSON.stringify([...next]));
  };
  return [set, toggle, () => setRaw("[]")];
}

interface Group {
  key: string;
  title: string;
  /** Needs a person now (a failed handover, a ready order with nobody to carry it). */
  alert?: boolean;
  courier?: { id: string; displayName: string };
  orders: BoardOrderDTO[];
}

const needsAttention = (o: BoardOrderDTO) => Boolean(o.deliveryIssue) || (o.status === "prete" && !o.courier);

/** Pill toggle for the filter rows. `on` means the thing is shown / selected. */
function Chip({ on, onClick, count, children, icon, tone }: { on: boolean; onClick: () => void; count?: number; children: ReactNode; icon?: ReactNode; tone?: "alert" }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-(--adm-ctl-h) shrink-0 items-center gap-2 whitespace-nowrap rounded-full border py-1 ps-3.5 text-label-lg font-semibold touch-manipulation transition-colors",
        count === undefined ? "pe-3.5" : "pe-1.5",
        on
          ? tone === "alert"
            ? "border-error bg-error-container text-on-error-container"
            : "border-primary-container bg-primary-container text-on-primary"
          : "border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface",
      )}
    >
      {icon}
      {children}
      {count !== undefined && (
        <span className={cn("tabular grid min-w-6 place-items-center rounded-full px-1.5 text-label-md", on ? (tone === "alert" ? "bg-surface-container-lowest/70 text-on-error-container" : "bg-(--adm-lime) text-on-surface") : "bg-surface-container-high text-on-surface-variant")}>
          {count}
        </span>
      )}
    </button>
  );
}

function ChipRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="-mx-3 flex min-w-0 items-center gap-2 overflow-x-auto px-3 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
      {children}
    </div>
  );
}

export function AdminDeliveriesView({ initial }: { initial: OrderBoardDTO | null }) {
  const tr = useT();
  const fmt = useFormat();
  const { board, status } = useOrderFeed({ initial });
  const now = useNow(30_000);

  const [groupBy, setGroupBy] = useLocalPref(K_GROUP, "statut");
  const [display, setDisplay] = useLocalPref(K_DISPLAY, "cartes");
  const [sortBy, setSortBy] = useLocalPref(K_SORT, "anciennes");
  const [hidden, toggleHidden, clearHidden] = useSetPref(K_HIDDEN);
  const [collapsed, toggleCollapsed, clearCollapsed] = useSetPref(K_COLLAPSED);
  const [query, setQuery] = useState("");
  const [courierSel, setCourierSel] = useState<Set<string>>(new Set());
  const [onlyAttention, setOnlyAttention] = useState(false);
  /** Phones: the chip rows sit behind a "Filtres" button (from `sm` they are always shown). */
  const [filtersOpen, setFiltersOpen] = useState(false);

  const group = (["statut", "livreur", "quartier", "aucun"] as const).find((g) => g === groupBy) ?? "statut";
  const view: Display = display === "liste" ? "liste" : "cartes";
  const sort: SortBy = sortBy === "recentes" ? "recentes" : "anciennes";

  const all = useMemo(() => (board?.orders ?? []).filter((o): o is BoardOrderDTO & { status: DeliveryStatus } => (DELIVERY_STATUSES as readonly OrderStatus[]).includes(o.status)), [board]);

  const statusCounts = useMemo(() => {
    const c = new Map<DeliveryStatus, number>();
    for (const o of all) c.set(o.status, (c.get(o.status) ?? 0) + 1);
    return c;
  }, [all]);

  const couriers = useMemo(() => {
    const m = new Map<string, { id: string; displayName: string; n: number }>();
    for (const o of all) if (o.courier) m.set(o.courier.id, { ...o.courier, n: (m.get(o.courier.id)?.n ?? 0) + 1 });
    return [...m.values()].sort((a, b) => b.n - a.n || a.displayName.localeCompare(b.displayName, "fr"));
  }, [all]);
  const unassigned = all.filter((o) => !o.courier).length;
  const attentionCount = all.filter(needsAttention).length;

  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const visible = useMemo(() => {
    const list = all.filter((o) => {
      if (hidden.has(o.status)) return false;
      if (courierSel.size > 0 && !courierSel.has(o.courier?.id ?? NO_COURIER)) return false;
      if (onlyAttention && !needsAttention(o)) return false;
      if (!q) return true;
      return o.id.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q) || o.area.toLowerCase().includes(q) || (o.courier?.displayName.toLowerCase().includes(q) ?? false) || (digits.length >= 3 && o.phone.replace(/\D/g, "").includes(digits));
    });
    return list.sort((a, b) => (sort === "anciennes" ? a.createdAt - b.createdAt : b.createdAt - a.createdAt));
  }, [all, hidden, courierSel, onlyAttention, q, digits, sort]);

  const groups = useMemo<Group[]>(() => {
    if (group === "aucun") return visible.length ? [{ key: "all", title: "", orders: visible }] : [];
    const out: Group[] = [];
    if (group === "statut") {
      const attention = visible.filter(needsAttention);
      const rest = visible.filter((o) => !needsAttention(o));
      out.push(
        { key: "attention", title: "À traiter", alert: true, orders: attention },
        { key: "en_route", title: "En livraison", orders: rest.filter((o) => o.status === "en_route") },
        { key: "prete", title: "À récupérer au restaurant", orders: rest.filter((o) => o.status === "prete") },
        { key: "soon", title: "Bientôt prêtes", orders: rest.filter((o) => o.status === "preparation" || o.status === "confirmee") },
      );
    } else if (group === "livreur") {
      const none = visible.filter((o) => !o.courier);
      out.push({ key: NO_COURIER, title: "Sans livreur", alert: none.some((o) => o.status === "prete"), orders: none });
      for (const c of couriers) out.push({ key: c.id, title: c.displayName, courier: c, orders: visible.filter((o) => o.courier?.id === c.id) });
    } else {
      const areas = new Map<string, BoardOrderDTO[]>();
      for (const o of visible) areas.set(o.area || "—", [...(areas.get(o.area || "—") ?? []), o]);
      for (const [area, orders] of [...areas].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "fr"))) out.push({ key: area, title: area, orders });
    }
    return out.filter((g) => g.orders.length > 0);
  }, [visible, group, couriers]);

  const filtersActive = Boolean(q) || hidden.size > 0 || courierSel.size > 0 || onlyAttention;
  const activeFilterCount = hidden.size + courierSel.size + (onlyAttention ? 1 : 0);
  const reset = () => {
    setQuery("");
    clearHidden();
    setCourierSel(new Set());
    setOnlyAttention(false);
  };
  const toggleCourier = (id: string) =>
    setCourierSel((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const collapsibleKeys = groups.filter((g) => group !== "aucun").map((g) => `${group}:${g.key}`);
  const allCollapsed = collapsibleKeys.length > 0 && collapsibleKeys.every((k) => collapsed.has(k));
  const setAllCollapsed = (value: boolean) => {
    clearCollapsed();
    if (value) for (const k of collapsibleKeys) toggleCollapsed(k);
  };

  const groupOptions = [
    { value: "statut", label: tr("Regrouper : statut") },
    { value: "livreur", label: tr("Regrouper : livreur") },
    { value: "quartier", label: tr("Regrouper : quartier") },
    { value: "aucun", label: tr("Sans regroupement") },
  ];

  return (
    <div>
      <PageHeader title={tr("Livraisons")} count={all.length} />

      {status === "expired" ? (
        <ErrorState title={tr("Session expirée")} message={tr("Reconnectez-vous pour retrouver vos livraisons.")} />
      ) : status === "loading" && !board ? (
        <div role="status" aria-busy="true" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="hidden h-32 rounded-2xl xl:block" />
        </div>
      ) : all.length === 0 ? (
        <EmptyState icon="two_wheeler" title={tr("Aucune livraison pour le moment")} />
      ) : (
        <>
          {attentionCount > 0 && !onlyAttention && (
            <div role="status" className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-error-container px-4 py-3 text-on-error-container">
              <Icon name="error" size={22} className="shrink-0" />
              <p className="min-w-0 flex-1 text-body-md font-semibold">
                {attentionCount > 1 ? tr("{n} livraisons demandent votre attention", { n: attentionCount }) : tr("1 livraison demande votre attention")}
              </p>
              <Btn size="sm" variant="secondary" onClick={() => setOnlyAttention(true)}>
                {tr("Les voir seules")}
              </Btn>
            </div>
          )}

          {/* Controls: find, regroup, and choose what to show */}
          <div className="adm-panel mb-5 grid gap-3 p-3 sm:p-4">
            <div className="flex flex-wrap items-center gap-2">
              <SearchField value={query} onChange={setQuery} label={tr("Rechercher une livraison")} placeholder={tr("N°, client, quartier, livreur")} className="min-w-0 basis-full sm:basis-64 sm:max-w-none sm:flex-1" />
              <Select aria-label={tr("Regrouper les livraisons")} value={group} onChange={setGroupBy} options={groupOptions} className="w-full min-[480px]:w-56 min-[480px]:flex-none" />
              <Select
                aria-label={tr("Trier les livraisons")}
                value={sort}
                onChange={setSortBy}
                options={[
                  { value: "anciennes", label: tr("Plus anciennes d'abord") },
                  { value: "recentes", label: tr("Plus récentes d'abord") },
                ]}
                className="w-full min-[480px]:w-52 min-[480px]:flex-none"
              />
              <SegmentedControl<Display>
                aria-label="Affichage"
                value={view}
                onChange={setDisplay}
                options={[
                  { value: "cartes", label: "Cartes" },
                  { value: "liste", label: "Liste" },
                ]}
              />
            </div>

            <button
              type="button"
              aria-expanded={filtersOpen}
              aria-controls="deliv-filters"
              onClick={() => setFiltersOpen((v) => !v)}
              className="inline-flex min-h-(--adm-ctl-h) items-center justify-between gap-2 rounded-full border border-outline-variant px-4 text-label-lg font-semibold text-on-surface sm:hidden"
            >
              <span className="inline-flex items-center gap-2">
                <Icon name="filter_list" size={18} />
                {tr("Filtres")}
                {activeFilterCount > 0 && <span className="tabular grid min-w-6 place-items-center rounded-full bg-(--adm-lime) px-1.5 text-label-md">{activeFilterCount}</span>}
              </span>
              <Icon name="expand_more" size={18} className={cn("transition-transform", filtersOpen && "rotate-180")} />
            </button>

            <div id="deliv-filters" className={cn("gap-2.5 border-t border-outline-variant pt-3 sm:grid", filtersOpen ? "grid" : "hidden")}>
              <ChipRow label={tr("Statuts affichés")}>
                {DELIVERY_STATUSES.map((s) => (
                  <Chip key={s} on={!hidden.has(s)} count={statusCounts.get(s) ?? 0} onClick={() => toggleHidden(s)}>
                    {tr(STATUS_CHIP_LABEL[s])}
                  </Chip>
                ))}
                {attentionCount > 0 && (
                  <Chip tone="alert" on={onlyAttention} count={attentionCount} onClick={() => setOnlyAttention((v) => !v)} icon={<Icon name="error" size={16} />}>
                    {tr("À traiter")}
                  </Chip>
                )}
              </ChipRow>
              <ChipRow label={tr("Livreurs affichés")}>
                {couriers.map((c) => (
                  <Chip key={c.id} on={courierSel.has(c.id)} count={c.n} onClick={() => toggleCourier(c.id)} icon={<Avatar name={c.displayName} id={c.id} size="sm" className="-ms-2 size-6 text-label-sm" />}>
                    {c.displayName}
                  </Chip>
                ))}
                {unassigned > 0 && (
                  <Chip on={courierSel.has(NO_COURIER)} count={unassigned} onClick={() => toggleCourier(NO_COURIER)}>
                    {tr("Sans livreur")}
                  </Chip>
                )}
              </ChipRow>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-body-sm text-on-surface-variant" aria-live="polite">
              <span className="tabular">
                {filtersActive ? tr("{shown} sur {total} livraisons", { shown: visible.length, total: all.length }) : tr("{total} livraisons", { total: all.length })}
              </span>
              <span className="flex flex-wrap items-center gap-1">
                {collapsibleKeys.length > 1 && (
                  <Btn size="sm" variant="ghost" icon={allCollapsed ? "expand_more" : "expand_less"} onClick={() => setAllCollapsed(!allCollapsed)}>
                    {allCollapsed ? tr("Tout déplier") : tr("Tout replier")}
                  </Btn>
                )}
                {filtersActive && (
                  <Btn size="sm" variant="ghost" icon="close" onClick={reset}>
                    {tr("Tout afficher")}
                  </Btn>
                )}
              </span>
            </div>
          </div>

          {groups.length === 0 ? (
            <EmptyState
              icon="search_off"
              title={tr("Aucune livraison ne correspond")}
              action={
                <Btn variant="secondary" icon="close" onClick={reset}>
                  {tr("Tout afficher")}
                </Btn>
              }
            />
          ) : (
            <div className="grid gap-7">
              {groups.map((g) => {
                const ckey = `${group}:${g.key}`;
                const closed = group !== "aucun" && collapsed.has(ckey);
                const bodyId = `deliv-${g.key.replace(/\W/g, "")}`;
                return (
                  <section key={g.key} aria-label={g.title ? tr(g.title) : tr("Livraisons")} className="grid gap-3">
                    {group !== "aucun" && (
                      <h2>
                        <button
                          type="button"
                          aria-expanded={!closed}
                          aria-controls={bodyId}
                          onClick={() => toggleCollapsed(ckey)}
                          className={cn(
                            "-ms-2 inline-flex min-h-(--adm-ctl-h) items-center gap-2.5 rounded-full ps-2 pe-3 text-label-lg font-semibold transition-colors hover:bg-surface-container-high",
                            g.alert ? "text-on-error-container" : "text-on-surface",
                          )}
                        >
                          <Icon name="expand_more" size={20} className={cn("shrink-0 text-on-surface-variant transition-transform", closed && "-rotate-90 rtl:rotate-90")} />
                          {g.courier ? <Avatar name={g.courier.displayName} id={g.courier.id} size="sm" /> : g.alert ? <Icon name="error" size={20} className="text-error" /> : null}
                          <span dir={g.courier ? "auto" : undefined} className="min-w-0 truncate">{g.courier ? g.title : tr(g.title)}</span>
                          <span className={cn("tabular grid min-w-6 place-items-center rounded-full px-1.5 text-label-md", g.alert ? "bg-error-container text-on-error-container" : "bg-(--adm-lime) text-on-surface")}>{g.orders.length}</span>
                        </button>
                      </h2>
                    )}
                    <div id={bodyId} hidden={closed}>
                      {view === "cartes" ? (
                        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                          {g.orders.map((o) => (
                            <li key={o.id}>
                              <DeliveryCard order={o} now={now} showCourier={group !== "livreur"} />
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <DeliveryList orders={g.orders} now={now} fmtPrice={fmt.price} showCourier={group !== "livreur"} />
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function DeliveryCard({ order, now, showCourier }: { order: BoardOrderDTO; now: number; showCourier: boolean }) {
  const tr = useT();
  const fmt = useFormat();
  const urgency = urgencyOf(order.status, order.createdAt, now);
  return (
    <Link href={`/admin/commandes/${encodeURIComponent(order.id)}`} className="adm-panel grid h-full content-start gap-3 p-4 transition-colors hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary">
      <div className="flex items-center justify-between gap-3">
        <span className="tabular text-headline-sm font-bold tracking-tight text-on-surface">{order.id}</span>
        <StatusBadge status={order.status} />
      </div>
      <div className="grid gap-1.5 text-body-sm">
        <p className="flex min-w-0 items-center gap-2 text-on-surface">
          <Icon name="person" size={18} className="shrink-0 text-on-surface-variant" />
          <span dir="auto" className="min-w-0 truncate">{order.customerName}</span>
        </p>
        <p className="flex min-w-0 items-center gap-2 text-on-surface">
          <Icon name="location_on" size={18} className="shrink-0 text-on-surface-variant" />
          <span dir="auto" className="min-w-0 truncate">{order.area}</span>
        </p>
        {showCourier && (
          <p className={cn("flex min-w-0 items-center gap-2", order.courier ? "text-on-surface-variant" : "font-semibold text-on-surface-variant")}>
            <Icon name="two_wheeler" size={18} className="shrink-0" />
            <span dir="auto" className="min-w-0 truncate">{order.courier ? order.courier.displayName : tr("Pas de livreur")}</span>
          </p>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-outline-variant pt-3">
        <AgeChip order={order} now={now} urgency={urgency} quiet />
        <span className="tabular whitespace-nowrap text-body-md font-semibold text-on-surface">{fmt.price(order.total)}</span>
      </div>
      {order.deliveryIssue && (
        <p className="flex items-start gap-1.5 rounded-xl bg-error-container px-3 py-2 text-body-sm font-semibold text-on-error-container">
          <Icon name="error" size={16} className="mt-0.5 shrink-0" />
          {order.deliveryIssue.reason}
        </p>
      )}
    </Link>
  );
}

/** Dense one-line rows (two lines on a phone), with column titles from `md`. */
function DeliveryList({ orders, now, fmtPrice, showCourier }: { orders: BoardOrderDTO[]; now: number; fmtPrice: (n: number) => string; showCourier: boolean }) {
  const tr = useT();
  const cols = showCourier ? "md:grid-cols-[6.5rem_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_7.5rem_6.5rem_5.5rem]" : "md:grid-cols-[6.5rem_minmax(0,1.2fr)_minmax(0,1fr)_7.5rem_6.5rem_5.5rem]";
  return (
    <div className="adm-panel overflow-hidden">
      <div aria-hidden className={cn("hidden border-b border-outline-variant px-4 py-2.5 text-label-md font-semibold text-on-surface-variant md:grid md:items-center md:gap-3", cols)}>
        <span>{tr("N°")}</span>
        <span>{tr("Client")}</span>
        <span>{tr("Quartier")}</span>
        {showCourier && <span>{tr("Livreur")}</span>}
        <span>{tr("Statut")}</span>
        <span className="text-end">{tr("Délai")}</span>
        <span className="text-end">{tr("Total")}</span>
      </div>
      <ul className="divide-y divide-outline-variant/70">
        {orders.map((o) => {
          const urgency = urgencyOf(o.status, o.createdAt, now);
          return (
            <li key={o.id}>
              <Link
                href={`/admin/commandes/${encodeURIComponent(o.id)}`}
                className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-4 py-3 transition-colors hover:bg-surface-container-low focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary md:gap-y-0", cols)}
              >
                <span className="tabular text-body-md font-semibold text-on-surface">{o.id}</span>
                <span className="order-last col-span-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-body-sm text-on-surface-variant md:contents">
                  <span dir="auto" className="min-w-0 truncate text-on-surface md:text-body-md">{o.customerName}</span>
                  <span dir="auto" className="min-w-0 truncate">{o.area}</span>
                  {showCourier && <span dir="auto" className="min-w-0 truncate">{o.courier ? o.courier.displayName : tr("Pas de livreur")}</span>}
                </span>
                <span className="flex items-center justify-end gap-2 md:contents">
                  <StatusBadge status={o.status} className="justify-self-start" />
                  <span className="hidden justify-self-end md:block">
                    <AgeChip order={o} now={now} urgency={urgency} quiet />
                  </span>
                  <span className="tabular hidden whitespace-nowrap text-end text-body-md font-semibold text-on-surface md:block">{fmtPrice(o.total)}</span>
                </span>
                {o.deliveryIssue && (
                  <span className="order-last col-span-2 flex items-start gap-1.5 rounded-xl bg-error-container px-3 py-1.5 text-body-sm font-semibold text-on-error-container md:col-span-full">
                    <Icon name="error" size={16} className="mt-0.5 shrink-0" />
                    {o.deliveryIssue.reason}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

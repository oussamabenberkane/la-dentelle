"use client";

import { useT } from "@/lib/i18n/client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { setOrderingPaused } from "@/app/actions/admin/settings";
import { Icon } from "@/components/ui/Icon";
import { Btn, BtnLink } from "@/components/admin/ui/Btn";
import { Dialog } from "@/components/admin/ui/Dialog";
import { FormError, InputField } from "@/components/admin/ui/Fields";
import { SearchField } from "@/components/admin/ui/Search";
import { EmptyState, ErrorState, Skeleton } from "@/components/admin/ui/States";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/admin/ui/Switch";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";
import { cn } from "@/lib/cn";
import type { OrderStatus } from "@/lib/contracts/enums";
import { ACTIVE_STATUSES, ORDER_STATUS_SHORT } from "@/lib/contracts/order-status";
import { StatusBadge } from "@/components/admin/ui/StatusBadge";
import type { BoardOrderDTO, OrderBoardDTO } from "@/lib/contracts/orders";
import type { AssignableCourierDTO } from "@/lib/server/orders/admin-queries";
import { asOrderId, LS_WAKE } from "./constants";
import { OrderListItem, OrderRow } from "./OrderCard";
import { OrderPanelBody } from "./OrderDetailView";
import { OrderActions, type OpsViewer } from "./OrderActions";
import "./ops.css";
import { useLocalPref } from "./use-local-pref";
import { useNow } from "./use-now";
import { useOrderAlerts } from "./use-order-alerts";
import { useOrderFeed } from "./use-order-feed";
import { useClientFlag, useWakeLock } from "./use-wake-lock";
import { AlertControls, LiveStatus } from "./OrderToolbar";

type Filter = "all" | (typeof ACTIVE_STATUSES)[number];

/** Pause switch: pausing asks for an optional customer message, resuming is one tap. */
function PauseSwitch({ paused: initial }: { paused: boolean }) {
  const tr = useT();
  const [paused, setPaused] = useState(initial);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const action = useAdminAction();

  const apply = (next: boolean) =>
    action.run(() => setOrderingPaused({ paused: next, message: next ? message.trim() || null : null }), {
      done: next ? "Commandes mises en pause" : "Commandes reprises",
      onSuccess: () => {
        setPaused(next);
        setOpen(false);
      },
    });

  return (
    <>
      <Switch
        checked={!paused}
        pending={action.pending && !open}
        label={tr("Commandes en ligne")}
        description={paused ? tr("En pause") : tr("Ouvertes")}
        onChange={(next) => {
          action.clear();
          if (next) void apply(false);
          else {
            setMessage("");
            setOpen(true);
          }
        }}
        className="adm-panel min-w-0 flex-1 px-4 py-1.5 sm:min-w-56 sm:flex-none"
      />
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        busy={action.pending}
        title={tr("Mettre les commandes en pause ?")}
        description={tr("Les clients ne peuvent plus commander. Les commandes déjà reçues continuent.")}
        size="sm"
        footer={
          <>
            <Btn variant="secondary" onClick={() => setOpen(false)} disabled={action.pending}>
              {tr("Annuler")}
            </Btn>
            <Btn variant="primary" icon="pause" className="min-h-12" loading={action.pending} onClick={() => apply(true)}>
              {tr("Mettre en pause")}
            </Btn>
          </>
        }
      >
        <InputField
          label={tr("Message affiché aux clients")}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={200}
          placeholder={tr("Ex. Fort rush en cuisine, reprise dans 20 minutes.")}
          hint={tr("Facultatif. Sans message, le texte par défaut est utilisé.")}
          error={action.fieldErrors.message}
          data-autofocus=""
        />
        <FormError message={action.formError && !action.fieldErrors.message ? action.formError : null} className="mt-3" />
      </Dialog>
    </>
  );
}

const toggleBtn = "min-h-12";

type Sort = "anciennes" | "recentes";

/** `lg` and up: the side panel exists. The server snapshot is "narrow" (the sheet only mounts when opened). */
function useIsWide(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(min-width: 64rem)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia("(min-width: 64rem)").matches,
    () => false,
  );
}

/**
 * Keeps the side panel inside the window: its height is what is left below its top edge (so "Accepter" is in
 * view even while the alert banner pushes the board down), and once the page has scrolled it follows the sticky position.
 */
function useFitViewport(active: boolean) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    const fit = () => {
      const top = Math.max(el.getBoundingClientRect().top, 16);
      el.style.maxHeight = `${Math.max(384, window.innerHeight - top - 16)}px`;
    };
    fit();
    window.addEventListener("scroll", fit, { passive: true });
    window.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("scroll", fit);
      window.removeEventListener("resize", fit);
    };
  });
  return ref;
}

/** The panel's header: "Commande LD-…" with its status; the close button only exists beside the table (the sheet has its own). */
function PanelHeading({
  order,
  alerting,
  onAcknowledge,
  onClose,
  bare,
}: {
  order: BoardOrderDTO;
  alerting: boolean;
  onAcknowledge: () => void;
  onClose?: () => void;
  bare?: boolean;
}) {
  const tr = useT();
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
        {!bare && <h2 className="tabular text-headline-sm font-bold tracking-tight text-on-surface">{tr("Commande {id}", { id: order.id })}</h2>}
        <StatusBadge status={order.status} long className="min-h-8 px-3 text-label-lg" />
        {alerting && (
          <Btn variant="secondary" size="sm" icon="visibility" className="pointer-coarse:min-h-11" onClick={onAcknowledge}>
            {tr("Vu")}
          </Btn>
        )}
      </div>
      {onClose && (
        <button
          type="button"
          aria-label={tr("Fermer le détail")}
          onClick={onClose}
          className="-me-1.5 grid size-10 shrink-0 place-items-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface pointer-coarse:size-11"
        >
          <Icon name="close" size={22} />
        </button>
      )}
    </div>
  );
}

/**
 * The live board: polls the feed, rings for new orders, lists the active orders in a table with the selected
 * order's detail beside it (a sheet below `lg`). Docs: docs/design/admin-ops.md §2.
 */
export function OrderBoard({
  initial,
  viewer,
  couriers,
  pause,
}: {
  initial: OrderBoardDTO | null;
  viewer: OpsViewer;
  couriers: readonly AssignableCourierDTO[];
  /** Null when the viewer cannot pause ordering. */
  pause: { paused: boolean } | null;
}) {
  const tr = useT();
  const alerts = useOrderAlerts();
  const { board, status, lastOkAt, refresh, patchOrder } = useOrderFeed({ initial, onBoard: alerts.ingest });
  const hasPending = (board?.orders ?? []).some((o) => o.status === "en_attente");
  const now = useNow(hasPending ? 1000 : 10_000);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [noCourier, setNoCourier] = useState(false);
  const [sort, setSort] = useState<Sort>("recentes");
  /** null = nothing chosen yet: the oldest pending order is shown. "" = the panel was closed. Once chosen, it stays until it leaves the board. */
  const [picked, setPicked] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [wake, setWake] = useLocalPref(LS_WAKE, "auto");
  const touch = useClientFlag(() => window.matchMedia("(pointer: coarse)").matches);
  const wakeWanted = wake === "on" || (wake === "auto" && touch);
  const wakeLock = useWakeLock(wakeWanted);
  const wide = useIsWide();
  const tbody = useRef<HTMLTableSectionElement>(null);
  const panelRef = useFitViewport(wide);

  const orders = useMemo(() => board?.orders ?? [], [board]);
  const alertSet = useMemo(() => new Set(alerts.alertIds), [alerts.alertIds]);
  const canAssign = viewer.permissions.includes("orders:assign");

  const q = query.trim().toLowerCase();
  const visible = useMemo(() => {
    const list = orders.filter((o) => {
      if (filter !== "all" && o.status !== filter) return false;
      if (noCourier && o.courier) return false;
      if (!q) return true;
      const digits = q.replace(/\D/g, "");
      return o.id.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q) || (digits.length >= 3 && o.phone.replace(/\D/g, "").includes(digits));
    });
    // Pending orders stay on top whichever way the rest is sorted: they are the ones waiting for a decision.
    const rank = (o: BoardOrderDTO) => (o.status === "en_attente" ? 0 : 1);
    return list.sort((a, b) => rank(a) - rank(b) || (sort === "anciennes" ? a.createdAt - b.createdAt : b.createdAt - a.createdAt));
  }, [orders, filter, noCourier, q, sort]);
  const counts = useMemo(() => {
    const c = new Map<OrderStatus, number>();
    for (const o of orders) c.set(o.status, (c.get(o.status) ?? 0) + 1);
    return c;
  }, [orders]);

  // Selection is looked up in the whole board, so a filter or a search never empties the panel.
  const selected = useMemo(() => {
    if (picked === "") return null;
    if (picked) return orders.find((o) => o.id === picked) ?? null;
    const pending = orders.filter((o) => o.status === "en_attente").sort((a, b) => a.createdAt - b.createdAt);
    return pending[0] ?? visible[0] ?? null;
  }, [orders, picked, visible]);
  const tabStopId = visible.some((o) => o.id === selected?.id) ? selected?.id : visible[0]?.id;

  const hasMatches = visible.length > 0;
  const outsideId = q ? asOrderId(query) : null;

  const onChanged = (id: string, patch?: Partial<BoardOrderDTO>) => {
    if (patch) patchOrder(id, patch);
    refresh();
  };
  const sinceOk = lastOkAt && now ? Math.max(0, Math.round((now - lastOkAt) / 1000)) : null;

  const onRowKey = (e: KeyboardEvent<HTMLTableRowElement>, id: string) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setPicked(id);
      return;
    }
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = visible.findIndex((o) => o.id === id);
    const next = visible[Math.min(visible.length - 1, Math.max(0, i + step))];
    if (!next) return;
    setPicked(next.id);
    tbody.current?.querySelector<HTMLElement>(`[data-order="${next.id}"]`)?.focus();
  };

  const actions = selected && (
    <OrderActions
      order={selected}
      viewer={viewer}
      couriers={couriers}
      detail
      bar
      onChanged={onChanged}
      onSettled={(id) => alerts.acknowledge([id])}
    />
  );

  return (
    <div>
      {/* Phone: the title shares its row with the live dot and alert icons, the pause switch gets the full row below.
          From `sm` up everything sits on one wrapping row. */}
      <header className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-3 sm:mb-6">
        <div className="me-auto flex min-w-0 items-center gap-1.5">
          <h1 className="adm-page-title text-on-surface">{tr("Commandes")}</h1>
          {status !== "expired" && <LiveStatus status={status} sinceOk={sinceOk} />}
        </div>
        {status !== "expired" && <AlertControls alerts={alerts} wake={{ wakeLock, wanted: wakeWanted, set: setWake }} />}
        {(pause || viewer.permissions.includes("catalogue:availability")) && (
          <div className="flex w-full items-stretch gap-2 sm:w-auto">
            {pause && <PauseSwitch paused={pause.paused} />}
            {viewer.permissions.includes("catalogue:availability") && (
              <BtnLink href="/admin/carte" variant="secondary" icon="no_meals" title={tr("Plats épuisés")} className={cn(toggleBtn, "min-w-18 flex-col gap-0.5 px-2 text-label-sm sm:min-w-0 sm:flex-row sm:gap-1.5 sm:px-3.5 sm:text-label-lg")}>
                {tr("Plats épuisés")}
              </BtnLink>
            )}
          </div>
        )}
      </header>

      {status === "reconnecting" && (
        <p role="status" className="mb-3 flex items-start gap-2 rounded-2xl bg-secondary-container px-4 py-3 text-body-sm text-on-secondary-fixed">
          <Icon name="wifi_off" size={18} className="mt-0.5 shrink-0" />
          <span>
            <strong>{tr("Connexion perdue.")}</strong>{" "}{tr("Les commandes affichées peuvent ne plus être à jour. Nouvel essai automatique, vous n'avez rien à faire.")}
          </span>
        </p>
      )}

      {alerts.alertIds.length > 0 && (
        <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary-container px-4 py-3 text-on-secondary-fixed">
          <p className="flex items-center gap-2 text-body-lg font-bold">
            <Icon name="notifications_active" size={24} />
            {alerts.alertIds.length > 1 ? tr("{length} nouvelles commandes", { length: alerts.alertIds.length }) : tr("Nouvelle commande")}
          </p>
          <Btn variant="primary" icon="visibility" className="min-h-12 px-6" onClick={() => alerts.acknowledge(alerts.alertIds)}>
            {tr("Vu")}
          </Btn>
        </div>
      )}

      {status === "expired" ? (
        <ErrorState
          title={tr("Session expirée")}
          message={tr("Votre connexion a pris fin. Connectez-vous de nouveau pour retrouver les commandes en direct.")}
          action={
            <BtnLink href="/admin/connexion?next=%2Fadmin%2Fcommandes" variant="primary" icon="login">
              {tr("Se reconnecter")}
            </BtnLink>
          }
        />
      ) : status === "loading" && !board ? (
        <div role="status" aria-busy="true" aria-label={tr("Chargement des commandes")} className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="hidden h-96 rounded-2xl lg:block" />
        </div>
      ) : (
        <>
         <div className={cn("grid items-start gap-4", orders.length > 0 && hasMatches && "lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_24rem] min-[90rem]:grid-cols-[minmax(0,1fr)_30rem]")}>
          <div className="min-w-0">
          {/* The bar answers to its own column, not the screen: from `lg` up the seven chips do not fit
              (beside the side panel), they are a status select; one row when the column allows, two below 44rem. */}
          <div className="@container mb-3 grid gap-2.5 sm:mb-4 sm:gap-3" role="search">
            <div className="-mx-3.5 flex snap-x gap-2 overflow-x-auto adm-noscrollbar scroll-px-3.5 px-3.5 pb-1 pt-0.5 [scrollbar-width:none] min-[400px]:-mx-4 min-[400px]:scroll-px-4 min-[400px]:px-4 sm:-mx-1 sm:px-1 lg:hidden" role="group" aria-label={tr("Filtrer par statut")}>
              {([["all", "Toutes", orders.length], ...ACTIVE_STATUSES.map((s) => [s, ORDER_STATUS_SHORT[s], counts.get(s) ?? 0] as const)] as const).map(([value, label, n]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value as Filter)}
                  className={cn(
                    "inline-flex min-h-10 shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-full border py-1 ps-4 pe-1.5 text-body-sm font-semibold touch-manipulation transition-colors pointer-coarse:min-h-11 lg:ps-3",
                    filter === value ? "border-primary-container bg-primary-container text-on-primary" : "border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low",
                  )}
                >
                  {tr(label)}
                  <span className={cn("tabular grid min-w-7 place-items-center rounded-full px-1.5 py-0.5 text-label-md", filter === value ? "bg-(--adm-lime) text-on-surface" : "bg-surface-container-high text-on-surface-variant")}>{n}</span>
                </button>
              ))}
              {canAssign && (
                <>
                  <span aria-hidden className="my-2 w-px shrink-0 bg-outline-variant" />
                  <button
                    type="button"
                    aria-pressed={noCourier}
                    onClick={() => setNoCourier((v) => !v)}
                    className={cn(
                      "inline-flex min-h-10 shrink-0 snap-start items-center gap-1.5 whitespace-nowrap rounded-full border px-4 py-1 text-body-sm font-semibold touch-manipulation transition-colors pointer-coarse:min-h-11 lg:px-3",
                      noCourier ? "border-primary-container bg-primary-container text-on-primary" : "border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low",
                    )}
                  >
                    {noCourier && <Icon name="check" size={18} />}
                    {tr("Sans livreur")}
                  </button>
                </>
              )}
            </div>
            <div className="flex items-center gap-2 lg:@max-[44rem]:grid lg:@max-[44rem]:grid-cols-[minmax(0,1fr)_auto]">
              <Select
                aria-label={tr("Filtrer par statut")}
                value={filter}
                onChange={(v) => setFilter(v as Filter)}
                options={[
                  { value: "all", label: `${tr("Toutes")} (${orders.length})` },
                  ...ACTIVE_STATUSES.map((s) => ({ value: s, label: `${tr(ORDER_STATUS_SHORT[s])} (${counts.get(s) ?? 0})` })),
                ]}
                className="hidden w-48 shrink-0 lg:block lg:@max-[44rem]:order-1 lg:@max-[44rem]:w-full"
              />
              <SearchField
                value={query}
                onChange={setQuery}
                label={tr("Rechercher une commande")}
                placeholder={tr("Rechercher")}
                className="min-w-0! sm:max-w-80 lg:@max-[44rem]:order-3 lg:@max-[44rem]:max-w-none"
              />
              <Select
                aria-label={tr("Trier les commandes")}
                value={sort}
                onChange={(v) => setSort(v as Sort)}
                options={[
                  { value: "recentes", label: tr("Récentes") },
                  { value: "anciennes", label: tr("Anciennes") },
                ]}
                className="w-32 shrink-0 sm:w-40 lg:@max-[44rem]:order-4"
              />
              {canAssign && (
                <button
                  type="button"
                  aria-pressed={noCourier}
                  onClick={() => setNoCourier((v) => !v)}
                  className={cn(
                    "hidden h-(--adm-ctl-h) shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-body-sm font-semibold touch-manipulation transition-colors lg:inline-flex lg:@max-[44rem]:order-2 lg:@max-[44rem]:justify-center",
                    noCourier ? "border-primary-container bg-primary-container text-on-primary" : "border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low",
                  )}
                >
                  {noCourier && <Icon name="check" size={18} />}
                  {tr("Sans livreur")}
                </button>
              )}
            </div>
          </div>

          {orders.length === 0 ? (
            <EmptyState
              icon="receipt_long"
              title={tr("Aucune commande en cours")}
              description={tr("Les nouvelles commandes apparaissent ici toutes seules, avec un signal sonore si le son est activé.")}
              action={
                alerts.sound === "off" ? (
                  <Btn variant="primary" icon="volume_up" onClick={alerts.enableSound}>
                    {tr("Activer le son")}
                  </Btn>
                ) : undefined
              }
            />
          ) : !hasMatches ? (
            <EmptyState
              icon="search_off"
              title={tr("Aucune commande ne correspond")}
              description={outsideId ? tr("{outsideId} n'est pas sur le tableau : il est peut-être déjà terminé.", { outsideId: outsideId }) : tr("Changez le filtre ou la recherche.")}
              action={
                <>
                  {outsideId && (
                    <BtnLink href={`/admin/commandes/${outsideId}`} variant="primary" icon="receipt_long">
                      {tr("Ouvrir")}{" "}{outsideId}
                    </BtnLink>
                  )}
                  <Btn
                    variant="secondary"
                    onClick={() => {
                      setFilter("all");
                      setQuery("");
                      setNoCourier(false);
                    }}
                  >
                    {tr("Tout afficher")}
                  </Btn>
                </>
              }
            />
          ) : (
            <>
                <div className="adm-panel hidden overflow-hidden lg:block">
                  <table role="grid" aria-label={tr("Commandes en cours")} className="w-full border-separate border-spacing-0 text-start">
                    <thead className="text-label-md text-on-surface-variant">
                      <tr>
                        <th scope="col" className="border-b border-outline-variant px-3 py-3 ps-5 text-start font-semibold">{tr("N°")}</th>
                        <th scope="col" className="hidden border-b border-outline-variant px-3 py-3 text-start font-semibold min-[90rem]:table-cell">{tr("Client")}</th>
                        <th scope="col" className="hidden border-b border-outline-variant px-3 py-3 text-end font-semibold xl:table-cell">{tr("Total")}</th>
                        <th scope="col" className="border-b border-outline-variant px-3 py-3 text-start font-semibold">{tr("Statut")}</th>
                        <th scope="col" className="border-b border-outline-variant px-3 py-3 pe-4 text-end font-semibold">{tr("Délai")}</th>
                      </tr>
                    </thead>
                    <tbody ref={tbody}>
                      {visible.map((o) => (
                        <OrderRow
                          key={o.id}
                          order={o}
                          now={now}
                          alerting={alertSet.has(o.id)}
                          selected={o.id === selected?.id}
                          tabStop={o.id === tabStopId}
                          onSelect={setPicked}
                          onKeyDown={onRowKey}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul aria-label={tr("Commandes en cours")} className="grid gap-2 lg:hidden">
                  {visible.map((o) => (
                    <OrderListItem
                      key={o.id}
                      order={o}
                      now={now}
                      alerting={alertSet.has(o.id)}
                      onOpen={(id) => {
                        setPicked(id);
                        setSheetOpen(true);
                      }}
                    />
                  ))}
                </ul>
            </>
          )}
          </div>

              {wide && hasMatches && orders.length > 0 && (
                <aside ref={panelRef} aria-label={tr("Détail de la commande")} className="adm-panel sticky top-4 flex min-w-0 flex-col overflow-hidden">
                  {selected ? (
                    <>
                      <div className="px-4 pb-1 pt-4">
                        <PanelHeading order={selected} alerting={alertSet.has(selected.id)} onAcknowledge={() => alerts.acknowledge([selected.id])} onClose={() => setPicked("")} />
                      </div>
                      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
                        <OrderPanelBody order={selected} />
                      </div>
                      <div className="border-t border-outline-variant px-4 py-3">{actions}</div>
                    </>
                  ) : (
                    <p className="px-4 py-10 text-center text-body-md text-on-surface-variant">{tr("Choisissez une commande pour voir son détail.")}</p>
                  )}
                </aside>
              )}
         </div>

          {!wide && (
            <Dialog
              open={sheetOpen && Boolean(selected)}
              onClose={() => setSheetOpen(false)}
              title={selected ? tr("Commande {id}", { id: selected.id }) : ""}
              description={selected && <PanelHeading bare order={selected} alerting={alertSet.has(selected.id)} onAcknowledge={() => alerts.acknowledge([selected.id])} />}
              footer={actions}
            >
              {selected && <OrderPanelBody order={selected} />}
            </Dialog>
          )}

          {viewer.permissions.includes("orders:read") && (
            <p className="mt-6 text-body-sm leading-6 text-on-surface-variant">
              {tr("Une commande terminée ? Tapez son numéro dans la recherche pour l'ouvrir, ou")}{" "}
              <Link href="/admin/clients" className="font-semibold text-on-surface underline decoration-outline-variant underline-offset-4 hover:decoration-primary">
                {tr("cherchez le client")}
              </Link>
              .
            </p>
          )}
        </>
      )}
    </div>
  );
}

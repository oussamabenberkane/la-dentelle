"use client";

import { useT } from "@/lib/i18n/client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { setOrderingPaused } from "@/app/actions/admin/settings";
import { Icon } from "@/components/ui/Icon";
import { Btn, BtnLink } from "@/components/admin/ui/Btn";
import { Dialog } from "@/components/admin/ui/Dialog";
import { CheckField, FormError, InputField } from "@/components/admin/ui/Fields";
import { PageHeader } from "@/components/admin/ui/Layout";
import { SearchField } from "@/components/admin/ui/Search";
import { EmptyState, ErrorState, Skeleton } from "@/components/admin/ui/States";
import { Switch } from "@/components/admin/ui/Switch";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";
import { cn } from "@/lib/cn";
import type { OrderStatus } from "@/lib/contracts/enums";
import { ACTIVE_STATUSES, ORDER_STATUS_SHORT } from "@/lib/contracts/order-status";
import type { BoardOrderDTO, OrderBoardDTO } from "@/lib/contracts/orders";
import type { AssignableCourierDTO } from "@/lib/server/orders/admin-queries";
import { asOrderId, LS_WAKE } from "./constants";
import { OrderCard } from "./OrderCard";
import type { OpsViewer } from "./OrderActions";
import "./ops.css";
import { useLocalPref } from "./use-local-pref";
import { useNow } from "./use-now";
import { useOrderAlerts } from "./use-order-alerts";
import { useOrderFeed } from "./use-order-feed";
import { useClientFlag, useWakeLock } from "./use-wake-lock";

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
        className="min-w-52 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 py-1"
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

/**
 * The live board: polls the feed, rings for new orders, groups the active orders by status
 * (docs/design/admin-ops.md §2, option C).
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
  const [wake, setWake] = useLocalPref(LS_WAKE, "auto");
  const touch = useClientFlag(() => window.matchMedia("(pointer: coarse)").matches);
  const wakeWanted = wake === "on" || (wake === "auto" && touch);
  const wakeLock = useWakeLock(wakeWanted);

  const orders = useMemo(() => board?.orders ?? [], [board]);
  const alertSet = useMemo(() => new Set(alerts.alertIds), [alerts.alertIds]);
  const canAssign = viewer.permissions.includes("orders:assign");

  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      orders.filter((o) => {
        if (filter !== "all" && o.status !== filter) return false;
        if (noCourier && o.courier) return false;
        if (!q) return true;
        const digits = q.replace(/\D/g, "");
        return o.id.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q) || (digits.length >= 3 && o.phone.replace(/\D/g, "").includes(digits));
      }),
    [orders, filter, noCourier, q],
  );
  const counts = useMemo(() => {
    const c = new Map<OrderStatus, number>();
    for (const o of orders) c.set(o.status, (c.get(o.status) ?? 0) + 1);
    return c;
  }, [orders]);

  const bands = ACTIVE_STATUSES.map((s) => ({ status: s, items: visible.filter((o) => o.status === s) })).filter((b) => b.items.length > 0);
  const outsideId = q ? asOrderId(query) : null;

  const onChanged = (id: string, patch?: Partial<BoardOrderDTO>) => {
    if (patch) patchOrder(id, patch);
    refresh();
  };
  const sinceOk = lastOkAt && now ? Math.max(0, Math.round((now - lastOkAt) / 1000)) : null;

  return (
    <div>
      <PageHeader
        title={tr("Commandes")}
        description={board ? tr("{length} en cours", { length: orders.length }) : tr("Chargement des commandes")}
        actions={
          <>
            {pause && <PauseSwitch paused={pause.paused} />}
            {viewer.permissions.includes("catalogue:availability") && (
              <BtnLink href="/admin/carte" variant="secondary" icon="no_meals" className={toggleBtn}>
                {tr("Plats épuisés")}
              </BtnLink>
            )}
          </>
        }
      />

      {/* Alert controls: three explicit, per-device choices; sound off is always visible. */}
      <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label={tr("Alertes de nouvelle commande")}>
        {alerts.sound === "off" ? (
          <Btn variant="secondary" icon="volume_off" className={toggleBtn} onClick={alerts.enableSound}>
            {tr("Activer le son")}
          </Btn>
        ) : alerts.sound === "blocked" ? (
          <Btn variant="primary" icon="volume_up" className={cn(toggleBtn, "bg-secondary-container text-on-secondary-fixed hover:bg-secondary-fixed")} onClick={alerts.enableSound}>
            {tr("Son bloqué : touchez pour réactiver")}
          </Btn>
        ) : (
          <Btn variant="secondary" icon="volume_up" className={toggleBtn} aria-pressed onClick={alerts.disableSound}>
            {tr("Son activé")}
          </Btn>
        )}
        {alerts.notifPermission === "default" && (
          <Btn variant="secondary" icon="notifications" className={toggleBtn} onClick={alerts.requestNotifications}>
            {tr("Activer les notifications")}
          </Btn>
        )}
        {alerts.notifPermission === "granted" && (
          <span className="inline-flex min-h-12 items-center gap-1.5 px-2 text-label-md font-bold text-on-surface-variant">
            <Icon name="notifications_active" size={18} className="text-primary" />
            {tr("Notifications activées")}
          </span>
        )}
        {alerts.notifPermission === "denied" && (
          <span className="inline-flex min-h-12 items-center gap-1.5 px-2 text-label-md font-bold text-on-surface-variant" title={tr("Autorisez les notifications dans les réglages du navigateur pour ce site.")}>
            <Icon name="notifications_off" size={18} />
            {tr("Notifications bloquées par le navigateur")}
          </span>
        )}
        {wakeLock.supported && (
          <Btn
            variant="secondary"
            icon="brightness_high"
            className={toggleBtn}
            aria-pressed={wakeLock.held}
            onClick={() => setWake(wakeWanted ? "off" : "on")}
          >
            {wakeLock.held ? tr("Écran toujours allumé") : tr("Garder l'écran allumé")}
          </Btn>
        )}
        <span className="ms-auto inline-flex items-center gap-1.5 text-body-sm text-on-surface-variant" role="status" aria-live="polite">
          {status === "live" && (
            <>
              <span className="size-2 rounded-full bg-primary-container" aria-hidden />
              {tr("En direct")}
              {sinceOk !== null && <span className="tabular" suppressHydrationWarning>{tr(" : mis à jour il y a {sinceOk} s", { sinceOk: sinceOk })}</span>}
            </>
          )}
          {status === "loading" && "Chargement…"}
          {status === "reconnecting" && (
            <>
              <Icon name="wifi_off" size={16} className="text-secondary" />
              {tr("Reconnexion…")}
            </>
          )}
        </span>
      </div>

      {status === "reconnecting" && (
        <p role="status" className="mb-3 flex items-start gap-2 rounded-xl bg-secondary-container px-3.5 py-2.5 text-body-sm text-on-secondary-fixed">
          <Icon name="wifi_off" size={18} className="mt-0.5 shrink-0" />
          <span>
            <strong>{tr("Connexion perdue.")}</strong>{" "}{tr("Les commandes affichées peuvent ne plus être à jour. Nouvel essai automatique, vous n'avez rien à faire.")}
          </span>
        </p>
      )}

      {alerts.alertIds.length > 0 && (
        <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-secondary-container px-4 py-3 text-on-secondary-fixed">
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
        <div role="status" aria-busy="true" aria-label={tr("Chargement des commandes")} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-72 rounded-xl" />
          ))}
        </div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2" role="search">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={tr("Filtrer par statut")}>
              {([["all", "Toutes", orders.length], ...ACTIVE_STATUSES.map((s) => [s, ORDER_STATUS_SHORT[s], counts.get(s) ?? 0] as const)] as const).map(([value, label, n]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value as Filter)}
                  className={cn(
                    "inline-flex min-h-(--adm-ctl-h) items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-label-lg font-bold touch-manipulation transition-colors",
                    filter === value ? "border-primary-container bg-primary-container text-on-primary" : "border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low",
                  )}
                >
                  {tr(label)}
                  <span className={cn("tabular rounded-full px-1.5 text-label-md", filter === value ? "bg-on-primary/20" : "bg-surface-container-high text-on-surface-variant")}>{n}</span>
                </button>
              ))}
            </div>
            <SearchField value={query} onChange={setQuery} label={tr("Rechercher une commande")} placeholder={tr("N° de commande, nom ou téléphone")} className="sm:max-w-72" />
            {canAssign && <CheckField label={tr("Sans livreur")} checked={noCourier} onChange={setNoCourier} />}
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
          ) : bands.length === 0 ? (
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
            <div className="grid gap-5">
              {bands.map((b) => (
                <section key={b.status} aria-label={`${tr(ORDER_STATUS_SHORT[b.status])} : ${b.items.length}`}>
                  <h2 className="mb-2 flex items-center gap-2 text-label-lg font-bold text-on-surface">
                    {tr(ORDER_STATUS_SHORT[b.status])}
                    <span className="tabular rounded-full bg-surface-container-high px-2 text-label-md text-on-surface-variant">{b.items.length}</span>
                  </h2>
                  <div className={cn("ops-grid", b.status === "en_attente" && "ops-grid-wide")}>
                    {b.items.map((o) => (
                      <OrderCard
                        key={o.id}
                        order={o}
                        now={now}
                        alerting={alertSet.has(o.id)}
                        viewer={viewer}
                        couriers={couriers}
                        onChanged={onChanged}
                        onSettled={(id) => alerts.acknowledge([id])}
                        onAcknowledge={(id) => alerts.acknowledge([id])}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
          {viewer.permissions.includes("orders:read") && (
            <p className="mt-6 text-body-sm text-on-surface-variant">
              {tr("Une commande terminée ? Tapez son numéro dans la recherche pour l'ouvrir, ou")}{" "}
              <Link href="/admin/clients" className="inline-flex min-h-11 items-center font-bold text-primary hover:underline">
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

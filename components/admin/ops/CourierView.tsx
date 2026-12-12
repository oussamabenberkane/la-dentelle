"use client";

import { useFormat, useT } from "@/lib/i18n/client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { pickUpOrder } from "@/app/actions/admin/orders";
import { reportDeliveryIssue, setMyAvailability } from "@/app/actions/courier";
import { Icon } from "@/components/ui/Icon";
import { Btn, BtnAnchor, BtnLink } from "@/components/admin/ui/Btn";
import { FormError } from "@/components/admin/ui/Fields";
import { PageHeader } from "@/components/admin/ui/Layout";
import { BackLink, EmptyState, ErrorState, Skeleton } from "@/components/admin/ui/States";
import { StatusBadge } from "@/components/admin/ui/StatusBadge";
import { Switch } from "@/components/admin/ui/Switch";
import { SwipeConfirm } from "@/components/admin/ui/SwipeConfirm";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";
import { cn } from "@/lib/cn";
import type { BoardOrderDTO, CourierTodayDTO, OrderBoardDTO } from "@/lib/contracts/orders";
import { formatPhone } from "@/lib/format";
import { IssueDialog, MessageDialog } from "./CourierDialogs";
import { distanceM, formatDistance, mapsLink, STALE_FIX_MS, telHref, WEAK_ACCURACY_M } from "./constants";
import { DeliverDialog } from "./DeliverDialog";
import "./ops.css";
import { useNow } from "./use-now";
import { useOrderFeed } from "./use-order-feed";
import { usePositionSharing } from "./use-position-sharing";

const ago = (ts: number | null, now: number) => (ts && now ? `il y a ${Math.max(0, Math.round((now - ts) / 1000))} s` : null);

function SharePanel({ sharing, now, hasEnRoute }: { sharing: ReturnType<typeof usePositionSharing>; now: number; hasEnRoute: boolean }) {
  const tr = useT();
  const { state } = sharing;
  const stale = state === "active" && sharing.lastFixAt !== null && now > 0 && now - sharing.lastFixAt > STALE_FIX_MS;
  const weak = sharing.accuracy !== null && sharing.accuracy > WEAK_ACCURACY_M;
  if (!hasEnRoute && state === "idle") return null;
  const error = state === "denied" || state === "unsupported" || state === "ended";
  const running = state === "starting" || state === "active";
  const title = state === "denied" ? tr("Localisation refusée")
    : state === "unsupported" ? tr("Position non disponible")
    : state === "ended" ? tr("Partage interrompu")
    : state === "idle" ? tr("Position non partagée")
    : state === "starting" ? tr("Recherche du signal GPS…")
    : tr("Partage de position actif");

  return (
    <section aria-label={tr("Partage de position")} className={cn("mb-5 overflow-hidden rounded-xl border bg-surface-container-lowest", error ? "border-error/40" : running ? "border-primary-container" : "border-outline-variant")}>
      <div className="flex items-start gap-3 p-3.5 sm:items-center sm:p-4">
        <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-lg", error ? "bg-error-container text-error" : running ? "bg-primary-container text-on-primary-container" : "bg-secondary-container text-on-secondary-fixed")}>
          <Icon name={error || state === "idle" ? "gps_off" : "gps_fixed"} size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p aria-live="polite" className="text-label-lg font-bold text-on-surface">{title}</p>
          {state === "idle" && <p className="mt-0.5 text-body-sm text-on-surface-variant">{tr("Le client ne voit pas votre trajet. Partagez votre position pendant la livraison.")}</p>}
          {state === "denied" && <p role="alert" className="mt-0.5 text-body-sm text-on-surface-variant">{tr("Le client ne peut pas vous suivre. Autorisez la localisation pour ce site dans les réglages du navigateur (icône à gauche de l'adresse), puis touchez « Réessayer ».")}</p>}
          {state === "unsupported" && <p role="alert" className="mt-0.5 text-body-sm text-on-surface-variant">{tr("Ce navigateur ne permet pas le partage de position. Ouvrez cette page dans Chrome ou Safari.")}</p>}
          {state === "ended" && sharing.problem && <p role="alert" className="mt-0.5 text-body-sm text-on-surface-variant">{sharing.problem}</p>}
          {running && (
            <p className="tabular mt-0.5 text-body-sm text-on-surface-variant" suppressHydrationWarning>
              {sharing.accuracy !== null && <>{tr("Précision ±")}{sharing.accuracy} m. </>}
              {ago(sharing.lastSentAt, now) ? tr("Envoyée {v0}.", { v0: ago(sharing.lastSentAt, now) ?? "" }) : state === "active" ? tr("Première position en cours d'envoi.") : ""}
            </p>
          )}
        </div>
        {running && <Btn variant="secondary" size="sm" className="hidden min-h-10 shrink-0 sm:inline-flex" onClick={sharing.stop}>{tr("Arrêter")}</Btn>}
      </div>
      {(state === "idle" || state === "denied" || running) && (
        <div className={cn("border-t border-outline-variant/50 px-3.5 py-2.5 sm:px-4", running && "sm:hidden")}>
          {running ? (
            <Btn variant="secondary" className="min-h-11 w-full" onClick={sharing.stop}>{tr("Arrêter")}</Btn>
          ) : (
            <Btn variant={state === "denied" ? "danger" : "primary"} icon={state === "denied" ? "refresh" : "gps_fixed"} className="min-h-11 w-full sm:w-auto" onClick={sharing.start}>
              {state === "denied" ? tr("Réessayer") : tr("Partager ma position")}
            </Btn>
          )}
        </div>
      )}
      {running && (sharing.queued || weak || stale || sharing.problem || (!sharing.wakeHeld && state === "active")) && (
        <div role="status" className="grid gap-1 border-t border-outline-variant/50 bg-surface-container-low px-3.5 py-2.5 text-body-sm text-on-surface sm:px-4">
          {sharing.queued && <p className="flex items-start gap-1.5"><Icon name="wifi_off" size={16} className="mt-0.5 shrink-0" />{tr("Hors ligne : la dernière position sera envoyée dès le retour du réseau.")}</p>}
          {weak && <p>{tr("Signal GPS faible. Sortez à l'air libre si possible.")}</p>}
          {stale && <p>{tr("Position interrompue. Gardez cet écran ouvert et allumé pendant la livraison.")}</p>}
          {sharing.problem && <p>{sharing.problem}</p>}
          {!sharing.wakeHeld && state === "active" && <p>{tr("Gardez cet écran ouvert : le partage s'arrête quand le téléphone se verrouille.")}</p>}
        </div>
      )}
    </section>
  );
}

function DeliveryCard({
  order,
  linkToDetail,
  busyId,
  onPickUp,
  onDeliver,
  onMessage,
  onIssue,
  onIssueSolved,
  error,
  next,
  distance,
}: {
  order: BoardOrderDTO;
  linkToDetail: boolean;
  busyId: string | null;
  onPickUp: (id: string) => void;
  onDeliver: (id: string) => void;
  onMessage: (id: string) => void;
  onIssue: (id: string) => void;
  onIssueSolved: (id: string) => void;
  error: string | null;
  /** Suggested next stop (nearest en-route order to the courier). */
  next: boolean;
  /** Straight-line distance in metres, when the courier's position is known. */
  distance: number | null;
}) {
  const tr = useT();
  const area = order.area || "Point sur la carte";
  const dim = order.status === "confirmee" || order.status === "preparation";
  return (
    <article aria-labelledby={`d-${order.id}`} className={cn("rounded-xl border bg-surface-container-lowest p-4", next ? "border-2 border-primary-container" : order.status === "en_route" ? "border-primary-container" : "border-outline-variant/50")}>
      {next && (
        <p className="-mt-1 mb-2 flex items-center gap-1.5 text-label-lg font-bold text-primary">
          <Icon name="near_me" size={18} />
          {tr("Prochaine étape")}
          {distance !== null && <span className="tabular font-normal text-on-surface-variant">{tr("à {distance}", { distance: formatDistance(distance) })}</span>}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`d-${order.id}`} className="tabular text-headline-sm font-bold text-on-surface">
          {linkToDetail ? (
            <Link href={`/admin/livraisons/${encodeURIComponent(order.id)}`} className="hover:underline">
              {order.id}
            </Link>
          ) : (
            order.id
          )}
        </h2>
        <StatusBadge status={order.status} />
      </div>

      <p className="mt-2 text-body-md font-bold text-on-surface">
        {area}
        {!next && distance !== null && <span className="tabular ms-2 text-body-sm font-normal text-on-surface-variant">{formatDistance(distance)}</span>}
      </p>
      <p className="text-body-md text-on-surface">{order.street}</p>
      {order.building && <p className="text-body-md text-on-surface">{order.building}</p>}
      {order.instructions && (
        <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-surface-container-low px-2.5 py-1.5 text-body-sm text-on-surface">
          <Icon name="info" size={16} className="mt-0.5 shrink-0 text-secondary" />
          {order.instructions}
        </p>
      )}

      <p className="mt-2 text-body-sm text-on-surface-variant">
        {order.itemCount}{" "}{tr("article")}{order.itemCount > 1 ? "s" : ""} : {order.lines.map((l) => `${l.quantity} × ${l.name}`).join(", ")}
      </p>
      <p className="mt-1 text-body-sm text-on-surface">
        {order.customerName}, <span className="tabular">{formatPhone(order.phone)}</span>
      </p>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <BtnAnchor href={telHref(order.phone)} variant="secondary" icon="call" className="min-h-12">
          {tr("Appeler")}
          <span className="sr-only">{" "}{tr("le client")}{" "}{order.customerName}</span>
        </BtnAnchor>
        <Btn variant="secondary" icon="chat" className="min-h-12" onClick={() => onMessage(order.id)}>
          {tr("Écrire")}
          <span className="sr-only">{" "}{tr("au client")}{" "}{order.customerName}</span>
        </Btn>
        <BtnAnchor href={mapsLink(order)} target="_blank" rel="noopener noreferrer" variant="secondary" icon="directions" className="min-h-12">
          {tr("Itinéraire")}
          <span className="sr-only">{" "}{tr("vers")}{" "}{area}</span>
        </BtnAnchor>
      </div>

      {order.status === "prete" && (
        <div className="mt-3">
          <SwipeConfirm label={tr("Glisser pour récupérer")} icon="local_shipping" busy={busyId === order.id} disabled={busyId !== null} onConfirm={() => onPickUp(order.id)} />
        </div>
      )}
      {order.status === "en_route" && (
        <>
          {order.deliveryIssue && (
            <div role="status" className="mt-3 rounded-lg bg-secondary-container px-3 py-2 text-body-sm text-on-secondary-fixed">
              <p className="flex items-center gap-1.5 font-bold">
                <Icon name="error" size={18} />
                {tr("Restaurant prévenu")}
              </p>
              <p className="mt-0.5">{order.deliveryIssue.reason}</p>
              <Btn variant="secondary" size="sm" className="mt-2 min-h-11" onClick={() => onIssueSolved(order.id)}>
                {tr("Problème réglé")}
              </Btn>
            </div>
          )}
          <Btn variant="primary" icon="done_all" className="mt-3 min-h-14 w-full text-label-lg" onClick={() => onDeliver(order.id)}>
            {tr("Livrée : saisir le code")}
          </Btn>
          {!order.deliveryIssue && (
            <Btn variant="ghost" icon="error" className="mt-1 min-h-11 w-full" onClick={() => onIssue(order.id)}>
              {tr("Un souci avec cette livraison ?")}
            </Btn>
          )}
        </>
      )}
      {dim && (
        <p className="mt-2 flex items-center gap-1.5 text-body-sm text-on-surface-variant">
          <Icon name="skillet" size={16} />
          {tr("La cuisine prépare cette commande. Vous serez prévenu quand elle sera prête.")}
        </p>
      )}
      <FormError message={error} className="mt-2" />
    </article>
  );
}

function AvailabilityBar({ available, onChange, pending }: { available: boolean; onChange: (next: boolean) => void; pending: boolean }) {
  const tr = useT();
  return (
    <div className={cn("mb-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3", available ? "border-primary-container bg-primary-fixed text-on-primary-fixed" : "border-outline-variant bg-surface-container-low text-on-surface")}>
      <div className="min-w-0">
        <p className="text-label-lg font-bold">{available ? tr("Disponible") : tr("Hors service")}</p>
        <p className="text-body-sm">{available ? tr("Le restaurant peut vous assigner des livraisons.") : tr("Le restaurant voit que vous ne prenez pas de livraison.")}</p>
      </div>
      <Switch checked={available} onChange={onChange} pending={pending} aria-label={tr("Disponible pour livrer")} />
    </div>
  );
}

function TodaySummary({ today }: { today: CourierTodayDTO }) {
  const tr = useT();
  const fmt = useFormat();
  return (
    <section aria-labelledby="today-title" className="mt-6 grid gap-3">
      <h2 id="today-title" className="text-label-lg font-bold text-on-surface">
        {tr("Terminées aujourd'hui")}
      </h2>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-surface-container-low px-4 py-3">
          <p className="tabular text-headline-md font-bold text-primary">{today.delivered}</p>
          <p className="text-body-sm text-on-surface-variant">{today.delivered > 1 ? tr("livraisons") : tr("livraison")}</p>
        </div>
        <div className="rounded-xl bg-surface-container-low px-4 py-3">
          <p className="tabular whitespace-nowrap text-headline-md font-bold text-primary">{today.avgMinutes !== null ? `${today.avgMinutes} min` : "–"}</p>
          <p className="text-body-sm text-on-surface-variant">{tr("par livraison en moyenne")}</p>
        </div>
      </div>
      {today.recent.length === 0 ? (
        <p className="text-body-sm text-on-surface-variant">{tr("Vos livraisons terminées apparaîtront ici.")}</p>
      ) : (
        <ul className="divide-y divide-outline-variant/50 rounded-xl border border-outline-variant/50 bg-surface-container-lowest">
          {today.recent.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <span className="min-w-0">
                <span className="tabular block text-label-lg font-bold text-on-surface">{r.id}</span>
                <span className="block truncate text-body-sm text-on-surface-variant">{r.area}</span>
              </span>
              <span className="tabular shrink-0 text-end text-body-sm text-on-surface-variant">
                {fmt.time(r.deliveredAt)}
                {r.minutes !== null && <span className="block">{r.minutes} min</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Courier screen (phone first). Lists the orders assigned to the signed-in staff member, starts GPS
 * sharing on pick-up and asks for the customer's handover code on delivery.
 * An admin sees only their own assigned runs here (the full board is `/admin/commandes`).
 */
export function CourierView({ initial, staffId, focusId, available: initialAvailable }: { initial: OrderBoardDTO | null; staffId: string; focusId?: string; available: boolean }) {
  const tr = useT();
  const { board, status, lastOkAt, refresh, patchOrder } = useOrderFeed({ initial });
  const now = useNow(1000);
  const [deliverId, setDeliverId] = useState<string | null>(null);
  const [deliverGen, setDeliverGen] = useState(0); // changes while the keypad is closed: the next opening starts clean
  const closeDeliver = () => {
    if (deliverId === null) return; // already closed (see OrderActions)
    setDeliverId(null);
    setTimeout(() => setDeliverGen((g) => g + 1), 300); // after it has closed
  };
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cardError, setCardError] = useState<{ id: string; message: string } | null>(null);
  const action = useAdminAction();
  const [available, setAvailable] = useState(initialAvailable);
  const [availPending, setAvailPending] = useState(false);
  const [messageId, setMessageId] = useState<string | null>(null);
  const [issueId, setIssueId] = useState<string | null>(null);

  const toggleAvailable = async (next: boolean) => {
    setAvailPending(true);
    const res = await action.run(() => setMyAvailability({ available: next }), { done: next ? "Vous êtes disponible" : "Vous êtes hors service", refresh: false });
    setAvailPending(false);
    if (res.ok) setAvailable(next);
  };
  const clearIssue = async (id: string) => {
    const res = await action.run(() => reportDeliveryIssue({ id, reason: null }), { done: "Problème réglé", refresh: false });
    if (res.ok) {
      patchOrder(id, { deliveryIssue: null });
      refresh();
    }
  };

  const mine = useMemo(
    () => (board?.orders ?? []).filter((o) => o.courier?.id === staffId && o.status !== "livree").filter((o) => !focusId || o.id === focusId),
    [board, staffId, focusId],
  );
  const enRouteAll = mine.filter((o) => o.status === "en_route");
  const ready = mine.filter((o) => o.status === "prete");
  const upcoming = mine.filter((o) => o.status === "confirmee" || o.status === "preparation");
  const sharing = usePositionSharing(useMemo(() => enRouteAll.map((o) => o.id), [enRouteAll]));
  // Nearest first once the courier's position is known (straight line: a suggestion, not a route).
  const distances = useMemo(() => {
    const here = sharing.position;
    return new Map(enRouteAll.map((o) => [o.id, here ? distanceM(here, o) : null] as const));
  }, [enRouteAll, sharing.position]);
  const enRoute = useMemo(
    () => (sharing.position ? [...enRouteAll].sort((a, b) => (distances.get(a.id) ?? 0) - (distances.get(b.id) ?? 0)) : enRouteAll),
    [enRouteAll, distances, sharing.position],
  );
  const nextId = enRoute.length > 1 && sharing.position ? enRoute[0].id : null;

  const pickUp = async (id: string) => {
    setBusyId(id);
    setCardError(null);
    const res = await action.run(() => pickUpOrder({ id }), { done: "Récupérée : bonne route", refresh: false });
    setBusyId(null);
    if (res.ok) {
      patchOrder(id, { status: "en_route" });
      refresh();
      sharing.start(); // asks for the location permission the first time
    } else {
      setCardError({ id, message: res.message });
    }
  };

  const sinceOk = lastOkAt && now ? Math.max(0, Math.round((now - lastOkAt) / 1000)) : null;
  const deliverOrderObj = deliverId ? mine.find((o) => o.id === deliverId) : undefined;
  const sections: { key: string; title: string; items: BoardOrderDTO[] }[] = [
    { key: "route", title: "En livraison", items: enRoute },
    { key: "ready", title: "À récupérer au restaurant", items: ready },
    { key: "soon", title: "Bientôt prêtes", items: upcoming },
  ];

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        back={focusId ? <BackLink href="/admin/livraisons">{tr("Mes livraisons")}</BackLink> : undefined}
        title={focusId ? tr("Livraison {focusId}", { focusId: focusId }) : tr("Mes livraisons")}
        description={
          <span role="status" aria-live="polite" className="inline-flex items-center gap-1.5">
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
        }
      />

      {status === "reconnecting" && (
        <p role="status" className="mb-4 flex items-start gap-2 rounded-xl bg-secondary-container px-3.5 py-2.5 text-body-sm text-on-secondary-fixed">
          <Icon name="wifi_off" size={18} className="mt-0.5 shrink-0" />
          <span>
            <strong>{tr("Pas de réseau.")}</strong>{" "}{tr("La liste peut ne plus être à jour. Nouvel essai automatique.")}
          </span>
        </p>
      )}

      {status === "expired" ? (
        <ErrorState
          title={tr("Session expirée")}
          message={tr("Reconnectez-vous pour retrouver vos livraisons.")}
          action={
            <BtnLink href="/admin/connexion?next=%2Fadmin%2Flivraisons" variant="primary" icon="login">
              {tr("Se reconnecter")}
            </BtnLink>
          }
        />
      ) : status === "loading" && !board ? (
        <div role="status" aria-busy="true" aria-label={tr("Chargement des livraisons")} className="grid gap-3">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-40 rounded-xl" />
        </div>
      ) : (
        <>
          <AvailabilityBar available={available} onChange={toggleAvailable} pending={availPending} />
          <SharePanel sharing={sharing} now={now} hasEnRoute={enRoute.length > 0} />
          {mine.length === 0 ? (
            <EmptyState
              icon="two_wheeler"
              title={focusId ? tr("Livraison introuvable") : tr("Aucune livraison pour le moment")}
              description={focusId ? tr("{focusId} n'est pas (ou plus) assignée à vous.", { focusId: focusId }) : tr("Les commandes qui vous sont assignées apparaissent ici toutes seules. Gardez cette page ouverte.")}
              action={
                focusId ? (
                  <BtnLink href="/admin/livraisons" variant="primary" icon="two_wheeler">
                    {tr("Mes livraisons")}
                  </BtnLink>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-5">
              {sections
                .filter((s) => s.items.length > 0)
                .map((s) => (
                  <section key={s.key} aria-label={`${tr(s.title)} : ${s.items.length}`} className="grid gap-3">
                    <h2 className="text-label-lg font-bold text-on-surface">
                      {tr(s.title)} <span className="tabular text-on-surface-variant">({s.items.length})</span>
                    </h2>
                    {s.items.map((o) => (
                      <DeliveryCard
                        key={o.id}
                        order={o}
                        linkToDetail={!focusId}
                        busyId={busyId}
                        onPickUp={pickUp}
                        onDeliver={setDeliverId}
                        onMessage={setMessageId}
                        onIssue={setIssueId}
                        onIssueSolved={clearIssue}
                        error={cardError?.id === o.id ? cardError.message : null}
                        next={o.id === nextId}
                        distance={o.status === "en_route" ? (distances.get(o.id) ?? null) : null}
                      />
                    ))}
                  </section>
                ))}
            </div>
          )}
          {!focusId && board?.courierToday && <TodaySummary today={board.courierToday} />}
        </>
      )}

      {(() => {
        const o = mine.find((x) => x.id === messageId);
        return o ? <MessageDialog open order={o} onClose={() => setMessageId(null)} /> : null;
      })()}
      <IssueDialog
        open={issueId !== null}
        orderId={issueId ?? ""}
        onClose={() => setIssueId(null)}
        onDone={(reason) => {
          if (issueId) patchOrder(issueId, { deliveryIssue: { reason, at: Date.now() } });
          setIssueId(null);
          refresh();
        }}
      />
      <DeliverDialog
        key={deliverGen}
        open={deliverId !== null}
        orderId={deliverId ?? ""}
        label={deliverOrderObj?.area}
        onClose={closeDeliver}
        onDelivered={() => {
          if (deliverId) patchOrder(deliverId, { status: "livree" });
          closeDeliver();
          refresh(); // sharing stops by itself once no en-route order is left
        }}
      />
    </div>
  );
}

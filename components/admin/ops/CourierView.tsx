"use client";

import { useFormat, useT } from "@/lib/i18n/client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { pickUpOrder } from "@/app/actions/admin/orders";
import { Icon } from "@/components/ui/Icon";
import { Btn, BtnAnchor, BtnLink } from "@/components/admin/ui/Btn";
import { FormError } from "@/components/admin/ui/Fields";
import { PageHeader } from "@/components/admin/ui/Layout";
import { BackLink, EmptyState, ErrorState, Skeleton } from "@/components/admin/ui/States";
import { StatusBadge } from "@/components/admin/ui/StatusBadge";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";
import { cn } from "@/lib/cn";
import type { BoardOrderDTO, OrderBoardDTO } from "@/lib/contracts/orders";
import { formatPhone } from "@/lib/format";
import { mapsLink, STALE_FIX_MS, telHref, WEAK_ACCURACY_M } from "./constants";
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

  if (state === "denied") {
    return (
      <div role="alert" className="mb-4 rounded-xl bg-error-container px-4 py-3 text-body-sm text-on-error-container">
        <p className="flex items-center gap-2 text-label-lg font-bold">
          <Icon name="gps_off" size={20} />
          {tr("Localisation refusée")}
        </p>
        <p className="mt-1">{tr("Le client ne peut pas vous suivre. Autorisez la localisation pour ce site dans les réglages du navigateur (icône à gauche de l'adresse), puis touchez « Réessayer ».")}</p>
        <Btn variant="danger" size="sm" className="mt-2 min-h-11" onClick={sharing.start}>
          {tr("Réessayer")}
        </Btn>
      </div>
    );
  }
  if (state === "unsupported") {
    return (
      <p role="alert" className="mb-4 flex items-start gap-2 rounded-xl bg-error-container px-4 py-3 text-body-sm text-on-error-container">
        <Icon name="gps_off" size={20} className="shrink-0" />
        {tr("Ce navigateur ne permet pas le partage de position. Ouvrez cette page dans Chrome ou Safari.")}
      </p>
    );
  }
  if (state === "ended" && sharing.problem) {
    return (
      <div role="alert" className="mb-4 rounded-xl bg-error-container px-4 py-3 text-body-sm text-on-error-container">
        {sharing.problem}
      </div>
    );
  }
  if (!hasEnRoute && state === "idle") return null;

  if (state === "idle") {
    return (
      <div className="mb-4 rounded-xl border border-secondary bg-secondary-container px-4 py-3 text-on-secondary-fixed">
        <p className="flex items-center gap-2 text-label-lg font-bold">
          <Icon name="gps_off" size={20} />
          {tr("Position non partagée")}
        </p>
        <p className="mt-1 text-body-sm">{tr("Le client ne voit pas votre trajet. Partagez votre position pendant la livraison.")}</p>
        <Btn variant="primary" icon="gps_fixed" className="mt-2 min-h-12 w-full" onClick={sharing.start}>
          {tr("Partager ma position")}
        </Btn>
      </div>
    );
  }

  return (
    <div role="status" aria-live="polite" className="sticky top-(--adm-sticky-top) z-10 mb-4 rounded-xl border border-primary-container bg-primary-fixed px-4 py-3 text-on-primary-fixed">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-label-lg font-bold">
          <span className="relative grid size-5 place-items-center">
            <Icon name="gps_fixed" size={20} />
          </span>
          {state === "starting" ? tr("Recherche du signal GPS…") : tr("Partage de position actif")}
        </p>
        <Btn variant="secondary" size="sm" className="min-h-11" onClick={sharing.stop}>
          {tr("Arrêter")}
        </Btn>
      </div>
      <p className="tabular mt-1 text-body-sm" suppressHydrationWarning>
        {sharing.accuracy !== null && <>{tr("Précision ±")}{sharing.accuracy} m. </>}
        {ago(sharing.lastSentAt, now) ? tr("Envoyée {v0}.", { v0: ago(sharing.lastSentAt, now) ?? "" }) : state === "active" ? tr("Première position en cours d'envoi.") : ""}
      </p>
      {sharing.queued && (
        <p className="mt-1.5 flex items-center gap-1.5 text-body-sm font-bold">
          <Icon name="wifi_off" size={16} />
          {tr("Hors ligne : la dernière position sera envoyée dès le retour du réseau.")}
        </p>
      )}
      {weak && <p className="mt-1.5 text-body-sm font-bold">{tr("Signal GPS faible. Sortez à l'air libre si possible.")}</p>}
      {stale && <p className="mt-1.5 text-body-sm font-bold">{tr("Position interrompue. Gardez cet écran ouvert et allumé pendant la livraison.")}</p>}
      {sharing.problem && <p className="mt-1.5 text-body-sm font-bold">{sharing.problem}</p>}
      {!sharing.wakeHeld && state === "active" && <p className="mt-1.5 text-body-sm">{tr("Gardez cet écran ouvert : le partage s'arrête quand le téléphone se verrouille.")}</p>}
    </div>
  );
}

function DeliveryCard({
  order,
  linkToDetail,
  busyId,
  onPickUp,
  onDeliver,
  error,
}: {
  order: BoardOrderDTO;
  linkToDetail: boolean;
  busyId: string | null;
  onPickUp: (id: string) => void;
  onDeliver: (id: string) => void;
  error: string | null;
}) {
  const tr = useT();
  const fmt = useFormat();
  const area = order.area || "Point sur la carte";
  const dim = order.status === "confirmee" || order.status === "preparation";
  return (
    <article aria-labelledby={`d-${order.id}`} className={cn("rounded-xl border bg-surface-container-lowest p-4", order.status === "en_route" ? "border-primary-container" : "border-outline-variant/50")}>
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

      <p className="mt-2 text-body-md font-bold text-on-surface">{area}</p>
      <p className="text-body-md text-on-surface">{order.street}</p>
      {order.building && <p className="text-body-md text-on-surface">{order.building}</p>}
      {order.instructions && (
        <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-surface-container-low px-2.5 py-1.5 text-body-sm text-on-surface">
          <Icon name="info" size={16} className="mt-0.5 shrink-0 text-secondary" />
          {order.instructions}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-lg bg-surface-container-low px-3 py-2">
        <p className="text-body-sm text-on-surface-variant">{tr("À encaisser")}</p>
        <p className="tabular whitespace-nowrap text-headline-sm font-bold text-primary">{fmt.price(order.total)}</p>
      </div>

      <p className="mt-2 text-body-sm text-on-surface-variant">
        {order.itemCount}{" "}{tr("article")}{order.itemCount > 1 ? "s" : ""} : {order.lines.map((l) => `${l.quantity} × ${l.name}`).join(", ")}
      </p>
      <p className="mt-1 text-body-sm text-on-surface">
        {order.customerName}, <span className="tabular">{formatPhone(order.phone)}</span>
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <BtnAnchor href={telHref(order.phone)} variant="secondary" icon="call" className="min-h-12">
          {tr("Appeler")}
          <span className="sr-only">{" "}{tr("le client")}{" "}{order.customerName}</span>
        </BtnAnchor>
        <BtnAnchor href={mapsLink(order)} target="_blank" rel="noopener noreferrer" variant="secondary" icon="directions" className="min-h-12">
          {tr("Itinéraire")}
          <span className="sr-only">{" "}{tr("vers")}{" "}{area}</span>
        </BtnAnchor>
      </div>

      {order.status === "prete" && (
        <Btn variant="primary" icon="local_shipping" className="mt-2 min-h-14 w-full text-label-lg" loading={busyId === order.id} disabled={busyId !== null} onClick={() => onPickUp(order.id)}>
          {tr("Récupérée")}
        </Btn>
      )}
      {order.status === "en_route" && (
        <Btn variant="primary" icon="done_all" className="mt-2 min-h-14 w-full text-label-lg" onClick={() => onDeliver(order.id)}>
          {tr("Livrée : saisir le code")}
        </Btn>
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

/**
 * Courier screen (phone first). Lists the orders assigned to the signed-in staff member, starts GPS
 * sharing on pick-up and asks for the customer's handover code on delivery.
 * An admin sees only their own assigned runs here (the full board is `/admin/commandes`).
 */
export function CourierView({ initial, staffId, focusId }: { initial: OrderBoardDTO | null; staffId: string; focusId?: string }) {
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

  const mine = useMemo(
    () => (board?.orders ?? []).filter((o) => o.courier?.id === staffId && o.status !== "livree").filter((o) => !focusId || o.id === focusId),
    [board, staffId, focusId],
  );
  const enRoute = mine.filter((o) => o.status === "en_route");
  const ready = mine.filter((o) => o.status === "prete");
  const upcoming = mine.filter((o) => o.status === "confirmee" || o.status === "preparation");
  const sharing = usePositionSharing(useMemo(() => enRoute.map((o) => o.id), [enRoute]));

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
                      <DeliveryCard key={o.id} order={o} linkToDetail={!focusId} busyId={busyId} onPickUp={pickUp} onDeliver={setDeliverId} error={cardError?.id === o.id ? cardError.message : null} />
                    ))}
                  </section>
                ))}
            </div>
          )}
        </>
      )}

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

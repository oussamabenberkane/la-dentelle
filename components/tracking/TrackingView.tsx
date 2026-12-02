"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { claimGuestOrder } from "@/app/actions/orders";
import { cn } from "@/lib/cn";
import { customerStepIndex, CUSTOMER_STEPS, isTerminalStatus } from "@/lib/contracts/order-status";
import type { OrderStatus } from "@/lib/contracts/enums";
import type { OrderDTO, TrackingDTO } from "@/lib/contracts/orders";
import { formatPrice, formatTime } from "@/lib/format";
import { telHref } from "@/lib/storefront/phone-links";
import { useSession } from "@/lib/store/session";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/States";
import { toast } from "@/components/ui/Toast";
import { reorder, useNow } from "@/components/orders/OrderParts";
import { useStorefront } from "@/components/providers/StorefrontProvider";
import { TrackingMap } from "./TrackingMap";

const POLL_MS = 7000;

const HEADLINE: Record<OrderStatus, { title: string; sub: string; icon: string }> = {
  en_attente: { title: "En attente de confirmation du restaurant", sub: "Nous vous prévenons dès qu'il accepte votre commande", icon: "schedule" },
  confirmee: { title: "Commande confirmée", sub: "Transmise à notre brigade d'Hydra", icon: "check_circle" },
  preparation: { title: "En préparation en cuisine", sub: "Nos maîtres-queux dressent vos plats", icon: "skillet" },
  prete: { title: "Votre commande est prête", sub: "Elle attend le livreur pour partir", icon: "inventory_2" },
  en_route: { title: "En route vers votre adresse", sub: "Sorti de notre atelier gastronomique", icon: "electric_moped" },
  livree: { title: "Commande livrée", sub: "Bon appétit et merci de votre confiance", icon: "done_all" },
  refusee: { title: "Commande refusée", sub: "Le restaurant n'a pas pu accepter cette commande", icon: "block" },
  annulee: { title: "Commande annulée", sub: "Cette commande a été annulée par le restaurant", icon: "block" },
};

/** Polls the tracking route every ~7 s while the tab is visible; pauses when hidden; backs off on failures. */
function useTrackingPoll(orderId: string, token: string | null, initial: TrackingDTO | null) {
  const [data, setData] = useState<TrackingDTO | null>(initial);
  const [failures, setFailures] = useState(0);
  const [gone, setGone] = useState(false);
  const terminal = data ? isTerminalStatus(data.status) : false;

  useEffect(() => {
    if (terminal) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let misses = 0;
    const url = `/api/orders/${encodeURIComponent(orderId)}/tracking${token ? `?t=${encodeURIComponent(token)}` : ""}`;

    const schedule = () => {
      if (cancelled) return;
      timer = setTimeout(tick, Math.min(30_000, POLL_MS * 2 ** Math.min(misses, 2)));
    };
    const tick = async () => {
      if (cancelled) return;
      if (document.hidden) return schedule();
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (cancelled) return;
        if (res.status === 404) return setGone(true);
        if (!res.ok) throw new Error(String(res.status));
        const dto = (await res.json()) as TrackingDTO;
        if (cancelled) return;
        misses = 0;
        setFailures(0);
        setData(dto);
        if (isTerminalStatus(dto.status)) return;
      } catch {
        if (cancelled) return;
        misses += 1;
        setFailures(misses);
      }
      schedule();
    };
    const onVisible = () => {
      if (!document.hidden) {
        clearTimeout(timer);
        void tick();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    schedule();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [orderId, token, terminal]);

  return { data, reconnecting: failures >= 2, gone };
}

function Timeline({ tracking }: { tracking: TrackingDTO }) {
  const idx = customerStepIndex(tracking.status);
  const delivered = tracking.status === "livree";
  return (
    <ol className="relative grid grid-cols-5 gap-2" aria-label="Progression de la commande">
      <span className="absolute left-[10%] right-[10%] top-6 h-[3px] rounded-full bg-surface-container-high" aria-hidden />
      <motion.span
        className="absolute left-[10%] right-[10%] top-6 h-[3px] origin-left rounded-full bg-primary"
        initial={{ scaleX: 0 }}
        animate={{ scaleX: delivered ? 1 : Math.max(0, idx) / (CUSTOMER_STEPS.length - 1) }}
        transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
        aria-hidden
      />
      {CUSTOMER_STEPS.map((s, i) => {
        const done = i < idx || delivered;
        const current = i === idx && !delivered;
        const at = tracking.steps.find((x) => x.status === s.status)?.at ?? null;
        return (
          <li key={s.status} className="relative flex flex-col items-center text-center" aria-current={current ? "step" : undefined} data-testid={`step-${s.status}`} data-state={done ? "done" : current ? "current" : "todo"}>
            <span className={cn("relative z-10 grid size-12 place-items-center rounded-full ring-4 ring-surface-container-lowest transition-colors", done ? "bg-primary text-on-primary" : current ? "bg-secondary-container text-on-secondary-fixed" : "bg-surface-container text-outline")}>
              {current && <span className="absolute inset-0 animate-ping rounded-full bg-secondary-container/40 motion-reduce:hidden" />}
              <Icon name={done && i === 0 ? "check" : s.icon} size={22} className="relative" />
            </span>
            <span className={cn("mt-3 text-label-md", done ? "text-on-surface" : current ? "text-secondary" : "text-on-surface-variant")}>{s.label}</span>
            <span className={cn("text-body-sm", current ? "font-bold text-secondary" : "text-on-surface-variant", !done && !current && "text-on-surface-variant")}>{at ? formatTime(at) : current ? "En cours" : "Bientôt"}</span>
          </li>
        );
      })}
    </ol>
  );
}

function HandoverCode({ code }: { code: string }) {
  return (
    <div className="flex items-center gap-4 rounded-3xl bg-surface-container p-5 md:rounded-2xl md:bg-surface-container-low">
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-secondary-container text-on-secondary-fixed">
        <Icon name="key" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-label-sm uppercase tracking-wider text-on-surface-variant">Code de remise sécurisé</p>
        <p className="text-body-sm text-on-surface">À énoncer lors de la remise en main propre</p>
      </div>
      <span className="rounded-xl bg-surface-container-lowest px-4 py-2 text-headline-md font-bold tracking-[0.2em] text-primary shadow-sm" data-testid="handover-code">
        {code}
      </span>
    </div>
  );
}

/** Customers talk to the restaurant, never to the courier's own phone. */
function RestaurantCard({ order, courier }: { order: OrderDTO; courier: TrackingDTO["courier"] }) {
  const { restaurant } = useStorefront();
  const phone = restaurant?.conciergePhone ?? restaurant?.phone;
  return (
    <div className="rounded-3xl bg-surface-container-lowest p-5 shadow-card md:rounded-2xl">
      {courier && (
        <div className="flex items-center gap-4 border-b border-outline-variant/20 pb-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-primary-fixed text-primary">
            <Icon name="electric_moped" size={28} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-headline-sm font-semibold text-on-surface">{courier.firstName}</p>
            <p className="truncate text-body-sm text-on-surface-variant">{courier.vehicle ? `${courier.vehicle} · ` : ""}Livreur La Dentelle</p>
          </div>
        </div>
      )}
      <div className={cn("grid gap-3", courier && "mt-4")}>
        {!courier && order.status !== "livree" && <p className="text-body-sm text-on-surface-variant">Une question sur votre commande ? Le restaurant vous répond.</p>}
        {phone && (
          <a href={telHref(phone)} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-primary text-label-lg text-on-primary hover:bg-primary-container">
            <Icon name="call" size={20} /> Appeler le restaurant
          </a>
        )}
      </div>
    </div>
  );
}

function OrderRecap({ order }: { order: OrderDTO }) {
  const [open, setOpen] = useState(false);
  const count = order.lines.reduce((n, l) => n + l.quantity, 0);
  return (
    <div className="rounded-3xl bg-surface-container-lowest p-5 shadow-card md:rounded-2xl">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-4 text-left">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-surface-container-low text-primary">
          <Icon name="receipt_long" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-label-lg text-on-surface">
            {count} création{count > 1 ? "s" : ""} gourmande{count > 1 ? "s" : ""}
          </span>
          <span className="block text-body-sm text-on-surface-variant">
            Total à régler en espèces : <strong className="text-primary">{formatPrice(order.total)}</strong>
          </span>
        </span>
        <span className="grid size-9 place-items-center rounded-full bg-surface-container-low">
          <Icon name="expand_more" className={cn("transition-transform", open && "rotate-180")} />
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <ul className="mt-4 divide-y divide-outline-variant/20 border-t border-outline-variant/20">
              {order.lines.map((l) => (
                <li key={l.slug} className="flex justify-between gap-3 py-2.5 text-body-sm">
                  <span>
                    <strong className="text-primary">{l.quantity}×</strong> {l.name}
                  </span>
                  <span className="whitespace-nowrap font-semibold">{formatPrice(l.lineTotal)}</span>
                </li>
              ))}
              {order.discount > 0 && (
                <li className="flex justify-between py-2.5 text-body-sm text-primary-container">
                  <span>Code {order.promoCode}</span>
                  <span className="font-bold">− {formatPrice(order.discount)}</span>
                </li>
              )}
              <li className="flex justify-between py-2.5 text-body-sm text-on-surface-variant">
                <span>Livraison</span>
                <span>{order.deliveryFee ? formatPrice(order.deliveryFee) : "Offerte"}</span>
              </li>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Marketing moment (a): the live map is an account perk. Calm, blurred, one line, one button. No courier data is in the DOM. */
function MapTeaser({ trackingPath, className }: { trackingPath: string; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden bg-surface-container-high", className)} data-testid="map-teaser">
      <Image src="/images/map-alger.png" alt="" fill sizes="900px" className="scale-110 object-cover opacity-80 blur-md saturate-[0.7]" aria-hidden />
      <div className="absolute inset-0 bg-surface/40" aria-hidden />
      <div className="absolute inset-0 grid place-items-center p-5">
        <div className="flex max-w-sm flex-col items-center gap-4 rounded-3xl bg-surface-container-lowest/95 p-6 text-center shadow-float">
          <span className="grid size-12 place-items-center rounded-full bg-secondary-container text-on-secondary-fixed">
            <Icon name="near_me" />
          </span>
          <p className="text-body-lg font-semibold text-on-surface">Créez un compte pour suivre votre livreur sur la carte</p>
          <ButtonLink href={`/connexion?mode=inscription&next=${encodeURIComponent(trackingPath)}`} variant="solid" size="lg">
            Créer un compte
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}

export function TrackingEmpty({ reason, signedIn }: { reason: "none" | "unknown"; signedIn: boolean }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <EmptyState
        icon="near_me"
        title={reason === "unknown" ? "Commande introuvable" : "Aucune commande à suivre"}
        description={
          reason === "unknown"
            ? "Ce lien n'est plus valable ou ne vous donne pas accès à cette commande. Si elle est rattachée à votre compte, retrouvez-la dans « Mes commandes »."
            : signedIn
              ? "Vos commandes en cours apparaîtront ici dès que vous en passez une."
              : "Utilisez le lien de suivi reçu après votre commande, ou connectez-vous pour retrouver vos commandes."
        }
        action={
          signedIn ? (
            <ButtonLink href="/menu" icon="restaurant_menu">
              Commander
            </ButtonLink>
          ) : (
            <ButtonLink href="/connexion?next=%2Fsuivi" icon="login">
              Se connecter
            </ButtonLink>
          )
        }
      />
      {reason === "unknown" && (
        <p className="mt-4 text-center">
          <Link href="/compte/commandes" className="text-label-lg text-primary hover:underline">
            Voir mes commandes
          </Link>
        </p>
      )}
    </div>
  );
}

export function TrackingView({ order, initial, token }: { order: OrderDTO; initial: TrackingDTO | null; token: string | null }) {
  const router = useRouter();
  const { viewer } = useSession();
  const { restaurant, products } = useStorefront();
  const { data, reconnecting, gone } = useTrackingPoll(order.id, token, initial);
  const now = useNow(15_000);

  // Signed in with a guest link: attach the order to the account (the link then stops working, the map unlocks).
  const claimed = useRef(false);
  useEffect(() => {
    if (!viewer || order.access !== "guest" || !token || claimed.current) return;
    claimed.current = true;
    void claimGuestOrder({ orderId: order.id, token }).then((res) => {
      if (res.ok) {
        toast({ title: "Commande rattachée à votre compte", description: "La carte en direct est maintenant disponible.", icon: "near_me" });
        router.replace(`/suivi?id=${encodeURIComponent(order.id)}`);
        router.refresh();
      }
    });
  }, [viewer, order.access, order.id, token, router]);

  if (gone || !data) return <TrackingEmpty reason="unknown" signedIn={!!viewer} />;

  const status = data.status;
  const head = HEADLINE[status];
  const closed = status === "refusee" || status === "annulee";
  const live = !closed && status !== "livree";
  const trackingPath = `/suivi?id=${encodeURIComponent(order.id)}${token ? `&t=${encodeURIComponent(token)}` : ""}`;
  const zoneShort = order.address.zoneName.split(" / ")[0];
  const fullAddress = [order.address.street, order.address.building, order.address.zoneName].filter(Boolean).join(", ");
  const remaining = data.etaAt && now > 0 && live ? Math.max(0, Math.round((data.etaAt - now) / 60_000)) : null;
  const reason = status === "refusee" ? data.refusalReason : status === "annulee" ? data.cancelReason : null;
  const phone = restaurant?.conciergePhone ?? restaurant?.phone;
  const available = new Set(products.filter((p) => p.availability === "available").map((p) => p.slug));
  const courierPoint = data.position && status === "en_route" && data.courier ? { lat: data.position.lat, lng: data.position.lng, label: data.courier.firstName } : null;

  const mapBlock = data.mapLocked ? (
    <MapTeaser trackingPath={trackingPath} className="h-[420px] md:h-[440px]" />
  ) : (
    <TrackingMap restaurant={data.restaurant} destination={data.destination} courier={courierPoint} className="h-[420px] md:h-[440px]">
      <div className="pointer-events-none absolute left-3 right-3 top-3 z-10 flex items-stretch gap-2">
        <div className="pointer-events-auto flex flex-1 items-center gap-3 rounded-full bg-surface-container-lowest/95 px-4 py-2.5 shadow-md backdrop-blur md:rounded-lg">
          <span className={cn("size-2.5 shrink-0 rounded-full", status === "en_route" ? "bg-secondary" : "bg-outline-variant")} />
          <span className="text-label-lg leading-tight text-on-surface">
            {status === "en_route" ? (data.position ? "Votre livreur est en chemin" : "Votre livreur vient de partir") : head.title}
          </span>
          {data.etaAt && (
            <span className="ml-auto whitespace-nowrap text-right text-[11px] leading-tight text-on-surface-variant">
              Arrivée estimée
              <span className="block text-label-lg text-on-surface">{formatTime(data.etaAt)}</span>
            </span>
          )}
        </div>
      </div>
    </TrackingMap>
  );

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 pb-10 pt-2 xs:px-margin md:px-6 md:py-8">
      <div aria-live="polite" className="sr-only">
        {head.title}
      </div>
      {reconnecting && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-xl bg-tertiary-fixed px-4 py-2.5 text-label-md font-bold text-on-tertiary-fixed-variant">
          <Icon name="refresh" size={18} className="animate-spin motion-reduce:animate-none" /> Reconnexion… les informations affichées peuvent dater de quelques instants.
        </p>
      )}

      {/* ---------- Desktop header card */}
      <div className="mb-8 hidden flex-wrap items-center justify-between gap-6 rounded-2xl bg-surface-container-lowest p-7 shadow-card md:flex">
        <div className="flex items-center gap-5">
          <span className="relative grid size-16 place-items-center rounded-2xl bg-primary text-primary-fixed">
            <Icon name={head.icon} size={30} />
            {live && <span className="absolute -bottom-1 -right-1 size-4 rounded-full bg-secondary ring-2 ring-white" />}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-full bg-surface-container px-3 py-0.5 text-label-md text-on-surface">CMD #{order.id}</span>
              <span className="text-label-sm uppercase tracking-wider text-secondary">Hydra → {zoneShort}</span>
            </div>
            <h1 className="mt-1 max-w-xl text-headline-lg font-bold text-primary" data-testid="tracking-title">
              {head.title}
            </h1>
            <p className="text-body-sm text-on-surface-variant">Destination : {fullAddress}</p>
          </div>
        </div>
        {live && (
          <div className="flex gap-3">
            <div className="rounded-xl border border-outline-variant/30 bg-surface-container-low px-5 py-3">
              <p className="text-label-sm uppercase tracking-wider text-on-surface-variant">Heure estimée</p>
              <p className="text-headline-md font-bold text-primary">{data.etaAt ? formatTime(data.etaAt) : "À confirmer"}</p>
            </div>
            {remaining !== null && (
              <div className="rounded-xl bg-primary px-5 py-3 text-on-primary">
                <p className="text-label-sm uppercase tracking-wider text-primary-fixed">Délai restant</p>
                <p className="text-headline-md font-bold" data-testid="remaining-minutes">
                  {remaining} <span className="text-label-md font-normal">min</span>
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {closed && (
        <section role="status" className="mb-5 rounded-3xl bg-error-container p-5 text-on-error-container md:mb-8 md:rounded-2xl md:p-7">
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-surface-container-lowest text-error">
              <Icon name="block" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-headline-sm font-bold">{head.title}</h2>
              <p className="mt-1 text-body-md">{reason ? <>Motif : « {reason} »</> : head.sub}</p>
              <p className="mt-1 text-body-sm">Vous n&apos;avez rien à régler. Vous pouvez repasser commande ou appeler le restaurant.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <ButtonLink href="/menu" variant="solid" icon="restaurant_menu">
                  Commander à nouveau
                </ButtonLink>
                {phone && (
                  <a href={telHref(phone)} className="inline-flex h-11 items-center gap-2 rounded-xl bg-surface-container-lowest px-5 text-label-lg font-bold text-primary">
                    <Icon name="call" size={19} /> Appeler le restaurant
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 items-start gap-5 md:gap-8 lg:grid-cols-12">
        <div className="flex flex-col gap-5 md:gap-8 lg:col-span-8">
          {!closed && <div className="overflow-hidden rounded-[28px] shadow-card md:rounded-2xl">{mapBlock}</div>}

          {/* Mobile status card */}
          <div className="rounded-3xl bg-surface-container-lowest p-5 shadow-card md:hidden">
            <div className="flex items-start gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary-fixed text-primary">
                <Icon name={head.icon} />
              </span>
              <div className="min-w-0 flex-1">
                <h1 className="text-headline-sm font-semibold text-on-surface" data-testid="tracking-title-mobile">
                  {head.title}
                </h1>
                <p className="text-body-sm text-on-surface-variant">{head.sub}</p>
                {live && (
                  <p className="mt-1 text-body-sm text-on-surface-variant">
                    {data.etaAt ? (
                      <>
                        Arrivée estimée <strong className="text-primary">{formatTime(data.etaAt)}</strong>
                        {remaining !== null && <> · {remaining} min</>}
                      </>
                    ) : (
                      "Heure de livraison communiquée à l'acceptation."
                    )}
                  </p>
                )}
              </div>
            </div>
            {!closed && (
              <ol className="mt-5 grid grid-cols-5 gap-1.5" aria-label="Progression de la commande">
                {CUSTOMER_STEPS.map((s, i) => {
                  const idx = customerStepIndex(status);
                  const reached = i <= idx;
                  const current = i === idx && status !== "livree";
                  return (
                    <li key={s.status} className="flex flex-col items-center gap-2" data-state={i < idx || status === "livree" ? "done" : current ? "current" : "todo"}>
                      <span className={cn("h-1.5 w-full rounded-full", reached ? (current ? "bg-secondary" : "bg-primary") : "bg-surface-container-high")} />
                      <span className={cn("text-center text-[11px] font-bold leading-tight tracking-wide", reached ? (current ? "text-secondary" : "text-on-surface") : "text-on-surface-variant")}>{s.short}</span>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          {/* Desktop progression */}
          {!closed && (
            <section aria-label="Progression de la commande" className="hidden rounded-2xl bg-surface-container-lowest p-7 shadow-card md:block">
              <div className="mb-6 flex items-center justify-between">
                <h2 className="text-headline-sm font-semibold text-primary">Progression de la Commande</h2>
                <span className="rounded-full bg-surface-container-low px-3 py-1 text-label-md text-secondary" data-testid="step-counter">
                  Étape {Math.max(0, customerStepIndex(status)) + 1} sur {CUSTOMER_STEPS.length}
                </span>
              </div>
              <Timeline tracking={data} />
            </section>
          )}

          {data.handoverCode && live && (
            <div className="md:hidden">
              <HandoverCode code={data.handoverCode} />
            </div>
          )}
          <div className="md:hidden">
            <RestaurantCard order={order} courier={data.courier} />
          </div>
          <div className="md:hidden">
            <OrderRecap order={order} />
          </div>
        </div>

        <aside className="hidden flex-col gap-5 md:flex lg:col-span-4">
          <RestaurantCard order={order} courier={data.courier} />
          {data.handoverCode && live && <HandoverCode code={data.handoverCode} />}
          <OrderRecap order={order} />
        </aside>
      </div>

      <div className="mt-5 flex flex-col gap-4 rounded-3xl bg-surface-container-lowest p-5 shadow-card sm:flex-row sm:items-center sm:justify-between md:mt-8 md:rounded-2xl">
        <p className="flex items-center gap-3 text-body-sm text-on-surface-variant">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-container-low text-primary">
            <Icon name="info" />
          </span>
          {order.address.instructions ? <>Instructions transmises : « {order.address.instructions} »</> : "Une précision à ajouter ? Appelez le restaurant, il prévient le livreur."}
        </p>
        <div className="flex shrink-0 flex-wrap gap-2">
          {order.access === "guest" && token && live && (
            <button
              type="button"
              onClick={async () => {
                const url = `${window.location.origin}${trackingPath}`;
                try {
                  await navigator.clipboard.writeText(url);
                  toast({ title: "Lien de suivi copié", description: "Gardez-le pour suivre cette commande.", icon: "link" });
                } catch {
                  toast({ title: "Lien de suivi", description: url, icon: "link", tone: "info" });
                }
              }}
              className="h-11 rounded-xl bg-surface-container-low px-4 text-label-lg text-on-surface hover:bg-surface-container"
            >
              Copier le lien de suivi
            </button>
          )}
          {status === "livree" && (
            <button type="button" onClick={() => reorder(order, available)} className="flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-label-lg text-on-primary hover:bg-primary-container">
              <Icon name="sync" size={18} /> Recommander
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

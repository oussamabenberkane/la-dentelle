"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { claimGuestOrder } from "@/app/actions/orders";
import { cn } from "@/lib/cn";
import { customerStepIndex, CUSTOMER_STEPS, isTerminalStatus } from "@/lib/contracts/order-status";
import type { OrderStatus } from "@/lib/contracts/enums";
import type { OrderDTO, TrackingDTO } from "@/lib/contracts/orders";
import { useFormat, useT } from "@/lib/i18n/client";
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

const HEADLINE: Record<OrderStatus, string> = {
  en_attente: "En attente de confirmation",
  confirmee: "Commande confirmée",
  preparation: "En préparation",
  prete: "Commande prête",
  en_route: "En route",
  livree: "Commande livrée",
  refusee: "Commande refusée",
  annulee: "Commande annulée",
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

function Timeline({ status }: { status: OrderStatus }) {
  const t = useT();
  const idx = customerStepIndex(status);
  const delivered = status === "livree";
  return (
    <ol className="grid grid-cols-5 gap-1.5" aria-label={t("Progression de la commande")}>
      {CUSTOMER_STEPS.map((s, i) => {
        const done = i < idx || delivered;
        const current = i === idx && !delivered;
        return (
          <li key={s.status} className="flex flex-col items-center gap-2" aria-current={current ? "step" : undefined} data-testid={`step-${s.status}`} data-state={done ? "done" : current ? "current" : "todo"}>
            <span className={cn("h-1.5 w-full rounded-full", done ? "bg-primary" : current ? "bg-secondary" : "bg-surface-container-high")} />
            <span className={cn("text-center text-[11px] font-bold leading-tight", done || current ? "text-on-surface" : "text-on-surface-variant")}>{t(s.short)}</span>
          </li>
        );
      })}
    </ol>
  );
}

const CARD = "rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-4";

function OrderRecap({ order }: { order: OrderDTO }) {
  const t = useT();
  const { price } = useFormat();
  return (
    <ul className={cn(CARD, "space-y-2 text-body-md")}>
      {order.lines.map((l) => (
        <li key={`${l.slug}-${l.size ?? ""}`} className="flex justify-between gap-3">
          <span>
            <strong className="text-primary">{l.quantity}×</strong> {l.name}
          </span>
          <span className="whitespace-nowrap font-semibold">{price(l.lineTotal)}</span>
        </li>
      ))}
      <li className="flex justify-between gap-3 text-on-surface-variant">
        <span>{t("Livraison")}</span>
        <span>{order.deliveryFee ? price(order.deliveryFee) : t("Gratuite")}</span>
      </li>
      <li className="flex justify-between gap-3 border-t border-outline-variant/50 pt-2 text-[17px] font-bold text-primary">
        <span>{t("Total")}</span>
        <span>{price(order.total)}</span>
      </li>
    </ul>
  );
}

/** Marketing moment (a): the live map is an account perk. No courier data is in the DOM. */
function MapTeaser({ trackingPath, className }: { trackingPath: string; className?: string }) {
  const t = useT();
  return (
    <div className={cn("relative overflow-hidden bg-surface-container-high", className)} data-testid="map-teaser">
      <Image src="/images/map-bejaia.png" alt="" fill sizes="720px" className="scale-110 object-cover opacity-80 blur-md saturate-[0.7]" aria-hidden />
      <div className="absolute inset-0 grid place-items-center p-5">
        <div className="flex max-w-sm flex-col items-center gap-3 rounded-2xl bg-surface-container-lowest/95 p-5 text-center shadow-float">
          <p className="text-label-lg text-on-surface">{t("Créez un compte pour suivre votre livreur sur la carte")}</p>
          <ButtonLink href={`/connexion?mode=inscription&next=${encodeURIComponent(trackingPath)}`} variant="solid">
            {t("Créer un compte")}
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}

export function TrackingEmpty({ reason, signedIn }: { reason: "none" | "unknown"; signedIn: boolean }) {
  const t = useT();
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <EmptyState
        icon="near_me"
        title={t(reason === "unknown" ? "Commande introuvable" : "Aucune commande à suivre")}
        action={
          signedIn ? (
            <ButtonLink href="/menu" icon="restaurant_menu">
              {t("Commander")}
            </ButtonLink>
          ) : (
            <ButtonLink href="/connexion?next=%2Fsuivi" icon="login">
              {t("Se connecter")}
            </ButtonLink>
          )
        }
      />
    </div>
  );
}

export function TrackingView({ order, initial, token }: { order: OrderDTO; initial: TrackingDTO | null; token: string | null }) {
  const t = useT();
  const { time } = useFormat();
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
        toast({ title: "Commande rattachée à votre compte", icon: "near_me" });
        router.replace(`/suivi?id=${encodeURIComponent(order.id)}`);
        router.refresh();
      }
    });
  }, [viewer, order.access, order.id, token, router]);

  if (gone || !data) return <TrackingEmpty reason="unknown" signedIn={!!viewer} />;

  const status = data.status;
  const title = t(HEADLINE[status]);
  const closed = status === "refusee" || status === "annulee";
  const live = !closed && status !== "livree";
  const trackingPath = `/suivi?id=${encodeURIComponent(order.id)}${token ? `&t=${encodeURIComponent(token)}` : ""}`;
  const remaining = data.etaAt && now > 0 && live ? Math.max(0, Math.round((data.etaAt - now) / 60_000)) : null;
  const reason = status === "refusee" ? data.refusalReason : status === "annulee" ? data.cancelReason : null;
  const phone = restaurant?.conciergePhone ?? restaurant?.phone;
  const available = new Set(products.filter((p) => p.availability === "available").map((p) => p.slug));
  const courierPoint = data.position && status === "en_route" && data.courier ? { lat: data.position.lat, lng: data.position.lng, label: data.courier.firstName } : null;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pb-10 pt-4 md:py-10">
      {reconnecting && (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-tertiary-fixed px-4 py-2.5 text-label-md font-bold text-on-tertiary-fixed-variant">
          <Icon name="refresh" size={18} className="animate-spin motion-reduce:animate-none" /> {t("Reconnexion…")}
        </p>
      )}

      <div className={cn(CARD, "flex flex-col gap-4")} aria-live="polite">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-bold text-primary" data-testid="tracking-title">
              {title}
            </h1>
            <p className="text-label-md text-on-surface-variant" dir="ltr">
              {order.id}
            </p>
          </div>
          {live && data.etaAt && (
            <p className="text-end">
              <span className="block text-[22px] font-bold text-primary">{time(data.etaAt)}</span>
              {remaining !== null && (
                <span className="text-label-md text-on-surface-variant" data-testid="remaining-minutes">
                  {t("{count} min", { count: remaining })}
                </span>
              )}
            </p>
          )}
        </div>
        {closed ? reason && <p className="rounded-xl bg-error-container px-3 py-2 text-body-md text-on-error-container">{reason}</p> : <Timeline status={status} />}
      </div>

      {!closed && (
        <div className="overflow-hidden rounded-2xl">
          {data.mapLocked ? (
            <MapTeaser trackingPath={trackingPath} className="h-72 md:h-96" />
          ) : (
            <TrackingMap restaurant={data.restaurant} destination={data.destination} courier={courierPoint} route={data.route} className="h-72 md:h-96" />
          )}
        </div>
      )}

      {data.handoverCode && live && (
        <div className={cn(CARD, "flex items-center justify-between gap-3")}>
          <p className="text-label-lg text-on-surface">{t("Code de remise")}</p>
          <span className="text-[24px] font-bold tracking-[0.2em] text-primary" data-testid="handover-code" dir="ltr">
            {data.handoverCode}
          </span>
        </div>
      )}

      <OrderRecap order={order} />

      <div className="flex flex-col gap-2 sm:flex-row">
        {phone && (
          <a href={telHref(phone)} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-label-lg text-on-primary hover:bg-primary-container">
            <Icon name="call" size={20} /> {t("Appeler le restaurant")}
          </a>
        )}
        {order.access === "guest" && token && live && (
          <button
            type="button"
            onClick={async () => {
              const url = `${window.location.origin}${trackingPath}`;
              try {
                await navigator.clipboard.writeText(url);
                toast({ title: "Lien de suivi copié", icon: "link" });
              } catch {
                toast({ title: "Lien de suivi", description: url, icon: "link", tone: "info" });
              }
            }}
            className="h-12 flex-1 rounded-xl bg-surface-container px-4 text-label-lg text-on-surface hover:bg-surface-container-high"
          >
            {t("Copier le lien de suivi")}
          </button>
        )}
        {!live && (
          <button type="button" onClick={() => reorder(order, available)} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-surface-container px-5 text-label-lg text-primary hover:bg-surface-container-high">
            <Icon name="sync" size={18} /> {t("Commander à nouveau")}
          </button>
        )}
      </div>
    </div>
  );
}

"use client";

import { useT } from "@/lib/i18n/client";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import type { useOrderAlerts } from "./use-order-alerts";
import type { useOrderFeed } from "./use-order-feed";
import type { useWakeLock } from "./use-wake-lock";

const ICON_BTN =
  "inline-flex size-(--adm-ctl-h) shrink-0 items-center justify-center rounded-full border touch-manipulation transition-colors pointer-coarse:size-11";
const IDLE = "border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface";
const ACTIVE = "border-primary-fixed bg-primary-fixed text-on-primary-fixed";

/** Sound, notifications and screen-on as three icon buttons. Each one names its state to screen readers. */
export function AlertControls({
  alerts,
  wake,
}: {
  alerts: ReturnType<typeof useOrderAlerts>;
  wake: { wakeLock: ReturnType<typeof useWakeLock>; wanted: boolean; set: (v: string) => void };
}) {
  const tr = useT();
  const { sound, notifPermission } = alerts;
  const soundLabel = sound === "on" ? tr("Son activé") : sound === "blocked" ? tr("Son bloqué : touchez pour réactiver") : tr("Activer le son");
  const notifLabel =
    notifPermission === "granted" ? tr("Notifications activées") : notifPermission === "denied" ? tr("Notifications bloquées par le navigateur") : tr("Activer les notifications");

  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={tr("Alertes de nouvelle commande")}>
      <button
        type="button"
        aria-label={soundLabel}
        title={soundLabel}
        aria-pressed={sound === "on"}
        onClick={sound === "on" ? alerts.disableSound : alerts.enableSound}
        className={cn(ICON_BTN, sound === "on" ? ACTIVE : sound === "blocked" ? "border-secondary bg-secondary-container text-on-secondary-fixed" : IDLE)}
      >
        <Icon name={sound === "off" ? "volume_off" : "volume_up"} size={20} />
      </button>
      <button
        type="button"
        aria-label={notifLabel}
        title={notifPermission === "denied" ? tr("Autorisez les notifications dans les réglages du navigateur pour ce site.") : notifLabel}
        aria-disabled={notifPermission !== "default" || undefined}
        onClick={notifPermission === "default" ? alerts.requestNotifications : undefined}
        className={cn(ICON_BTN, notifPermission === "granted" ? ACTIVE : IDLE, notifPermission === "denied" && "opacity-60")}
      >
        <Icon name={notifPermission === "granted" ? "notifications_active" : notifPermission === "denied" ? "notifications_off" : "notifications"} size={20} />
      </button>
      {wake.wakeLock.supported && (
        <button
          type="button"
          aria-label={wake.wakeLock.held ? tr("Écran toujours allumé") : tr("Garder l'écran allumé")}
          title={wake.wakeLock.held ? tr("Écran toujours allumé") : tr("Garder l'écran allumé")}
          aria-pressed={wake.wakeLock.held}
          onClick={() => wake.set(wake.wanted ? "off" : "on")}
          className={cn(ICON_BTN, wake.wakeLock.held ? ACTIVE : IDLE)}
        >
          <Icon name="brightness_high" size={20} />
        </button>
      )}
    </div>
  );
}

/** Feed state: a dot and a word (the seconds appear from `sm` up, they are noise on a phone). */
export function LiveStatus({ status, sinceOk }: { status: ReturnType<typeof useOrderFeed>["status"]; sinceOk: number | null }) {
  const tr = useT();
  return (
    <span className="inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap px-1 text-body-sm font-semibold text-on-surface-variant" role="status" aria-live="polite">
      {status === "live" && (
        <>
          <span className="size-2 rounded-full bg-primary-container ring-4 ring-(--adm-lime)" aria-hidden />
          <span className="sr-only sm:not-sr-only">{tr("En direct")}</span>
          {sinceOk !== null && (
            <span className="tabular hidden font-normal sm:inline" suppressHydrationWarning>
              {tr(" : mis à jour il y a {sinceOk} s", { sinceOk })}
            </span>
          )}
        </>
      )}
      {status === "loading" && tr("Chargement…")}
      {status === "reconnecting" && (
        <>
          <Icon name="wifi_off" size={16} className="text-secondary" />
          {tr("Reconnexion…")}
        </>
      )}
    </span>
  );
}

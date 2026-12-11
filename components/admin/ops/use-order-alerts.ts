"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { OrderBoardDTO } from "@/lib/contracts/orders";
import { formatPrice } from "@/lib/format";
import { LS_ACKED, LS_SOUND } from "./constants";
import { readPref, useLocalPref, writePref } from "./use-local-pref";

export type SoundState = "off" | "on" | "blocked";
export type NotifState = "unsupported" | "default" | "granted" | "denied";

const SOUND_SRC = "/sounds/new-order.wav";
const ACK_TTL_MS = 24 * 3_600_000;
const ACK_CAP = 200;

type AckMap = Record<string, number>;

function readAcked(): AckMap {
  try {
    const raw = readPref(LS_ACKED);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? (parsed as AckMap) : {};
  } catch {
    return {};
  }
}

function writeAcked(map: AckMap) {
  const now = Date.now();
  const entries = Object.entries(map)
    .filter(([, at]) => now - at < ACK_TTL_MS)
    .sort((a, b) => b[1] - a[1])
    .slice(0, ACK_CAP);
  writePref(LS_ACKED, JSON.stringify(Object.fromEntries(entries)));
}

/** One shared audio element per page (created in the browser only, on first use). */
let audioEl: HTMLAudioElement | null = null;
function getAudio(): HTMLAudioElement {
  if (!audioEl) {
    audioEl = new Audio(SOUND_SRC);
    audioEl.preload = "auto";
  }
  return audioEl;
}

// ---- user activation (autoplay policy) as an external store
let sawGesture = false;
const gestureListeners = new Set<() => void>();
const subscribeGesture = (l: () => void) => {
  gestureListeners.add(l);
  return () => gestureListeners.delete(l);
};
const gestured = () => sawGesture || !!(navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive;
function markGesture() {
  sawGesture = true;
  gestureListeners.forEach((l) => l());
}

// ---- notification permission as an external store (it can change outside React)
const notifListeners = new Set<() => void>();
const notifState = (): NotifState => (typeof Notification === "undefined" ? "unsupported" : (Notification.permission as NotifState));
const subscribeNotif = (l: () => void) => {
  notifListeners.add(l);
  return () => notifListeners.delete(l);
};

/**
 * New-order alert for the board.
 *  - `ingest(board)` is called with every feed response. The alert set is every `en_attente` order the
 *    device has not acknowledged (so a pending order nobody saw always rings, also after a reload), plus
 *    `newPendingIds` (treated as a set: ids can repeat across polls).
 *  - When sound is on, the chime plays once for each new id in the set.
 *  - A browser notification fires once per new id when the window is not focused.
 *  - Acknowledged ids persist per device in localStorage (24 h, capped).
 */
export function useOrderAlerts() {
  const [alertIds, setAlertIds] = useState<string[]>([]);
  const [soundPref, setSoundPref] = useLocalPref(LS_SOUND, "off");
  const [rejected, setRejected] = useState(false);
  const activated = useSyncExternalStore(subscribeGesture, gestured, () => false);
  const notified = useRef(new Set<string>());
  const rung = useRef(new Set<string>());
  const notifPermission = useSyncExternalStore(subscribeNotif, notifState, () => "default" as NotifState);

  const soundOn = soundPref === "on";
  const sound: SoundState = !soundOn ? "off" : rejected || !activated ? "blocked" : "on";

  // User activation: any gesture lets audio play (iOS also needs one play() call inside a gesture).
  useEffect(() => {
    if (!soundOn) return;
    const unlock = () => {
      markGesture();
      const a = getAudio();
      a.muted = true;
      void a
        .play()
        .then(() => {
          a.pause();
          a.currentTime = 0;
        })
        .catch(() => {})
        .finally(() => {
          a.muted = false;
        });
    };
    const events = ["pointerdown", "keydown", "touchend"] as const;
    for (const e of events) window.addEventListener(e, unlock, { once: true, passive: true });
    return () => {
      for (const e of events) window.removeEventListener(e, unlock);
    };
  }, [soundOn]);

  const playChime = useCallback(() => {
    const a = getAudio();
    a.currentTime = 0;
    a.play().then(
      () => setRejected(false),
      () => setRejected(true), // NotAllowedError: blocked until the next gesture
    );
  }, []);

  // One chime per new order (orders arriving together share it).
  useEffect(() => {
    const fresh = alertIds.filter((id) => !rung.current.has(id));
    for (const id of fresh) rung.current.add(id);
    if (soundOn && fresh.length) playChime();
  }, [alertIds, soundOn, playChime]);

  const hasAlerts = alertIds.length > 0;

  // Tab title: "(2) Nouvelles commandes" so a covered tablet is still recognisable.
  useEffect(() => {
    if (!hasAlerts) return;
    const previous = document.title;
    document.title = `(${alertIds.length}) ${alertIds.length > 1 ? "Nouvelles commandes" : "Nouvelle commande"}`;
    return () => {
      document.title = previous;
    };
  }, [hasAlerts, alertIds.length]);

  const ingest = useCallback((board: OrderBoardDTO) => {
    const pending = board.orders.filter((o) => o.status === "en_attente");
    const pendingIds = new Set(pending.map((o) => o.id));
    const acked = readAcked();
    const candidates = new Set<string>();
    for (const id of [...board.newPendingIds, ...pendingIds]) if (pendingIds.has(id) && !acked[id]) candidates.add(id);
    const next = [...candidates];
    setAlertIds((prev) => (prev.length === next.length && prev.every((id, i) => id === next[i]) ? prev : next));

    for (const o of pending) {
      if (acked[o.id] || notified.current.has(o.id)) continue;
      notified.current.add(o.id);
      if (notifState() === "granted" && (document.visibilityState === "hidden" || !document.hasFocus())) {
        try {
          const n = new Notification(`Nouvelle commande ${o.id}`, {
            body: `${o.area || o.street} : ${formatPrice(o.total)}, ${o.itemCount} article${o.itemCount > 1 ? "s" : ""}`,
            tag: o.id,
            requireInteraction: true,
          });
          n.onclick = () => {
            window.focus();
            n.close();
          };
        } catch {
          /* some mobile browsers only allow notifications from a service worker */
        }
      }
    }
  }, []);

  const acknowledge = useCallback((ids: string[]) => {
    if (!ids.length) return;
    const map = readAcked();
    const now = Date.now();
    for (const id of ids) map[id] = now;
    writeAcked(map);
    setAlertIds((prev) => prev.filter((id) => !ids.includes(id)));
  }, []);

  const enableSound = useCallback(() => {
    setSoundPref("on");
    markGesture();
    const a = getAudio();
    a.muted = false;
    a.currentTime = 0;
    // The tap is the gesture: the confirmation chime also unlocks audio on iOS.
    a.play().then(
      () => setRejected(false),
      () => setRejected(true),
    );
  }, [setSoundPref]);

  const disableSound = useCallback(() => {
    setSoundPref("off");
    audioEl?.pause();
  }, [setSoundPref]);

  const requestNotifications = useCallback(async () => {
    if (typeof Notification === "undefined") return;
    try {
      await Notification.requestPermission();
    } catch {
      /* old Safari callback-only API: leave the state as is */
    }
    notifListeners.forEach((l) => l());
  }, []);

  return { alertIds, sound, notifPermission, ingest, acknowledge, enableSound, disableSound, requestNotifications };
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useOnHide } from "@/lib/use-on-hide";
import { POSITION_INTERVAL_MS } from "./constants";
import { useWakeLock } from "./use-wake-lock";

export type ShareState = "idle" | "starting" | "active" | "denied" | "unsupported" | "ended";

interface Fix {
  lat: number;
  lng: number;
  accuracy: number;
  recordedAt: number;
}

/**
 * Live GPS sharing for the courier (Geolocation API `watchPosition`, high accuracy).
 *  - posts the latest fix to `/api/courier/position` for every target order, at most once per ~10 s;
 *    only the newest fix is kept: while offline the older ones are dropped, the newest is sent on return;
 *  - holds a Screen Wake Lock while sharing (a page cannot keep GPS alive with the screen off);
 *  - stops on explicit `stop()`, when there is no target left (order delivered), on unmount and when the
 *    route is hidden by Next's <Activity> (`useOnHide`);
 *  - permission denied is terminal until the browser setting changes; "unavailable"/timeouts are reported
 *    as `problem` and the watch keeps trying.
 */
export function usePositionSharing(targetIds: readonly string[]) {
  const [state, setState] = useState<ShareState>("idle");
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [lastFixAt, setLastFixAt] = useState<number | null>(null);
  const [lastSentAt, setLastSentAt] = useState<number | null>(null);
  const [queued, setQueued] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [permission, setPermission] = useState<PermissionState | "unknown">("unknown");

  const watchId = useRef<number | null>(null);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const latest = useRef<Fix | null>(null);
  const unsent = useRef(false);
  const lastAttempt = useRef(0);
  const nextAllowed = useRef(0);
  const inflight = useRef(false);
  const targets = useRef<readonly string[]>(targetIds);
  const userStopped = useRef(false);
  const stateRef = useRef<ShareState>("idle");
  const setShare = useCallback((s: ShareState) => {
    stateRef.current = s;
    setState(s);
  }, []);

  useEffect(() => {
    targets.current = targetIds;
  });

  const wake = useWakeLock(state === "active" || state === "starting");

  const clearWatch = useCallback(() => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    if (tick.current) clearInterval(tick.current);
    tick.current = null;
  }, []);

  const stop = useCallback(
    (final: ShareState = "idle", message: string | null = null) => {
      clearWatch();
      latest.current = null;
      unsent.current = false;
      inflight.current = false;
      setQueued(false);
      setProblem(message);
      setShare(final);
    },
    [clearWatch, setShare],
  );

  const flush = useCallback(async () => {
    const point = latest.current;
    const now = Date.now();
    if (!point || !unsent.current || inflight.current || now < nextAllowed.current) return;
    if (now - lastAttempt.current < POSITION_INTERVAL_MS) return;
    if (navigator.onLine === false) {
      setQueued(true);
      return;
    }
    lastAttempt.current = now;
    inflight.current = true;
    let delivered = 0;
    let conflicts = 0;
    try {
      for (const orderId of targets.current) {
        const res = await fetch("/api/courier/position", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ orderId, lat: point.lat, lng: point.lng, accuracy: point.accuracy, recordedAt: point.recordedAt }),
        });
        if (res.status === 204) delivered += 1;
        else if (res.status === 401 || res.status === 403) {
          stop("ended", "Votre session a expiré. Reconnectez-vous pour reprendre le partage.");
          return;
        } else if (res.status === 409) conflicts += 1; // not (or no longer) en route: the feed will drop it
        else if (res.status === 429) {
          const retry = Number(res.headers.get("Retry-After")) || 15;
          nextAllowed.current = Date.now() + retry * 1000;
          return;
        } else if (res.status === 422) setProblem("Position refusée par le serveur (hors de Béjaïa ou imprécise).");
        else throw new Error(`HTTP ${res.status}`);
      }
      if (delivered > 0 || conflicts > 0) {
        if (latest.current === point) unsent.current = false;
        setQueued(false);
        if (delivered > 0) {
          setLastSentAt(Date.now());
          setProblem((p) => (p?.startsWith("Position refusée") ? null : p));
        }
      }
    } catch {
      setQueued(true); // network error: keep only the newest fix, retry at the next tick
    } finally {
      inflight.current = false;
    }
  }, [stop]);

  const start = useCallback(() => {
    if (stateRef.current === "active" || stateRef.current === "starting") return;
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setShare("unsupported");
      return;
    }
    userStopped.current = false;
    setProblem(null);
    setShare("starting");
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        latest.current = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy), recordedAt: Math.round(pos.timestamp) };
        unsent.current = true;
        setAccuracy(Math.round(pos.coords.accuracy));
        setPosition({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLastFixAt(Date.now());
        setProblem((p) => (p && !p.startsWith("Position refusée") ? null : p));
        setShare("active");
        void flush();
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setPermission("denied");
          stop("denied");
        } else {
          setProblem(err.code === err.POSITION_UNAVAILABLE ? "Position introuvable. Sortez à l'air libre ou vérifiez que la localisation est activée." : "Le GPS met du temps à répondre.");
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20_000 },
    );
    tick.current = setInterval(() => void flush(), 2000);
  }, [flush, setShare, stop]);

  const stopByUser = useCallback(() => {
    userStopped.current = true;
    stop("idle");
  }, [stop]);

  // Permission state: lets the screen restart silently after a reload when it was already granted.
  useEffect(() => {
    let status: PermissionStatus | null = null;
    const onChange = () => status && setPermission(status.state);
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((s) => {
        status = s;
        setPermission(s.state);
        s.addEventListener("change", onChange);
      })
      .catch(() => {});
    return () => status?.removeEventListener("change", onChange);
  }, []);

  const hasTargets = targetIds.length > 0;
  useEffect(() => {
    if (!hasTargets) {
      userStopped.current = false;
      if (stateRef.current === "active" || stateRef.current === "starting") stop("idle"); // delivered: sharing ends
    } else if (permission === "granted" && stateRef.current === "idle" && !userStopped.current) {
      start();
    }
  }, [hasTargets, permission, start, stop]);

  // Back from the background: the OS may have silently killed the watch, so restart it.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && (stateRef.current === "active" || stateRef.current === "starting")) {
        clearWatch();
        setShare("idle");
        start();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    const onOnline = () => void flush();
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [clearWatch, flush, setShare, start]);

  useOnHide(() => {
    if (stateRef.current === "active" || stateRef.current === "starting") stop("idle");
  });
  useEffect(() => () => clearWatch(), [clearWatch]);

  return { state, position, accuracy, lastFixAt, lastSentAt, queued, problem, permission, wakeHeld: wake.held, start, stop: stopByUser };
}

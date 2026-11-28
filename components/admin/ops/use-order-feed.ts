"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { BoardOrderDTO, OrderBoardDTO } from "@/lib/contracts/orders";
import { FEED_BACKOFF_MAX_MS, FEED_INTERVAL_MS, FEED_TIMEOUT_MS } from "./constants";

export type FeedStatus = "loading" | "live" | "reconnecting" | "expired";

const tabHidden = () => document.visibilityState === "hidden";

function isBoard(x: unknown): x is OrderBoardDTO {
  const b = x as Partial<OrderBoardDTO> | null;
  return !!b && typeof b.serverTime === "number" && Array.isArray(b.orders) && Array.isArray(b.newPendingIds);
}

/**
 * Polls `GET /api/admin/feed` (Route Handler: Server Actions are sequential, never used for polling).
 *  - every ~5 s while the tab is visible; stops when hidden and refetches at once on return (the old
 *    `since` cursor is kept, so orders that arrived meanwhile are reported in `newPendingIds`);
 *  - errors (network, timeout, 5xx) switch to "reconnecting" and back off 5 → 10 → 20 → 40 → 60 s;
 *  - 401/403 means the session ended: status "expired", polling stops.
 * `onBoard` is called with every successful response (used by the alert system).
 */
export function useOrderFeed({ initial, onBoard }: { initial: OrderBoardDTO | null; onBoard?: (board: OrderBoardDTO) => void }) {
  const [board, setBoard] = useState<OrderBoardDTO | null>(initial);
  const [status, setStatus] = useState<FeedStatus>(initial ? "live" : "loading");
  const [lastOkAt, setLastOkAt] = useState(0);

  const since = useRef<number | undefined>(initial?.serverTime);
  const failures = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const controller = useRef<AbortController | null>(null);
  const stopped = useRef(false);
  const onBoardRef = useRef(onBoard);
  useEffect(() => {
    onBoardRef.current = onBoard;
  });
  const pollRef = useRef<() => Promise<void>>(async () => {});

  const clearTimer = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const schedule = useCallback(
    (delay: number) => {
      clearTimer();
      if (stopped.current) return;
      timer.current = setTimeout(() => void pollRef.current(), delay);
    },
    [clearTimer],
  );

  useEffect(() => {
    pollRef.current = async () => {
      if (stopped.current || tabHidden() || controller.current) return;
      const ctl = new AbortController();
      controller.current = ctl;
      const timeout = setTimeout(() => ctl.abort(), FEED_TIMEOUT_MS);
      try {
        const qs = since.current !== undefined ? `?since=${since.current}` : "";
        const res = await fetch(`/api/admin/feed${qs}`, { cache: "no-store", signal: ctl.signal, headers: { Accept: "application/json" } });
        if (res.status === 401 || res.status === 403) {
          stopped.current = true;
          setStatus("expired");
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: unknown = await res.json();
        if (!isBoard(data)) throw new Error("bad payload");
        since.current = data.serverTime;
        failures.current = 0;
        setBoard(data);
        setStatus("live");
        setLastOkAt(Date.now());
        onBoardRef.current?.(data);
        schedule(FEED_INTERVAL_MS);
      } catch {
        if (ctl.signal.aborted && tabHidden()) return; // we aborted it on purpose
        failures.current += 1;
        setStatus((s) => (s === "expired" ? s : "reconnecting"));
        schedule(Math.min(FEED_INTERVAL_MS * 2 ** failures.current, FEED_BACKOFF_MAX_MS));
      } finally {
        clearTimeout(timeout);
        controller.current = null;
      }
    };
  }, [schedule]);

  useEffect(() => {
    stopped.current = false;
    if (initial) onBoardRef.current?.(initial);
    // With server data the first refetch waits one interval; without, fetch now.
    schedule(initial ? FEED_INTERVAL_MS : 0);

    const onVisibility = () => {
      if (tabHidden()) {
        clearTimer();
        controller.current?.abort();
      } else if (!stopped.current) {
        schedule(0);
      }
    };
    const onOnline = () => {
      failures.current = 0;
      schedule(0);
    };
    const onOffline = () => setStatus((s) => (s === "expired" ? s : "reconnecting"));
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      stopped.current = true;
      clearTimer();
      controller.current?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
    // `initial` is the server snapshot at mount: later renders must not restart polling.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Fetch now (after an action). */
  const refresh = useCallback(() => {
    failures.current = 0;
    schedule(0);
  }, [schedule]);

  /** Local, short-lived patch applied right after a successful action; the next poll replaces it. */
  const patchOrder = useCallback((id: string, patch: Partial<BoardOrderDTO>) => {
    setBoard((b) => (b ? { ...b, orders: b.orders.map((o) => (o.id === id ? { ...o, ...patch } : o)) } : b));
  }, []);

  return { board, status, lastOkAt, refresh, patchOrder };
}

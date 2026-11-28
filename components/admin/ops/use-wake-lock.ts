"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

type WakeLockSentinelLike = { release: () => Promise<void>; addEventListener: (t: "release", fn: () => void) => void };
type WakeLockApi = { request: (type: "screen") => Promise<WakeLockSentinelLike> };

const noopSubscribe = () => () => {};

/** A browser capability read without a hydration mismatch (false on the server and the first render). */
export function useClientFlag(read: () => boolean): boolean {
  return useSyncExternalStore(noopSubscribe, read, () => false);
}

/**
 * Screen Wake Lock (MDN: `navigator.wakeLock.request("screen")`, HTTPS or localhost only). The browser
 * releases the lock whenever the page is hidden, so it is requested again on `visibilitychange`.
 * Returns whether a lock is currently held; `supported` is false where the API does not exist.
 */
export function useWakeLock(enabled: boolean): { held: boolean; supported: boolean } {
  const [held, setHeld] = useState(false);
  const supported = useClientFlag(() => "wakeLock" in navigator);

  useEffect(() => {
    if (!enabled || !("wakeLock" in navigator)) return;
    const api = (navigator as Navigator & { wakeLock: WakeLockApi }).wakeLock;
    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const acquire = async () => {
      if (document.visibilityState !== "visible" || sentinel) return;
      try {
        const s = await api.request("screen");
        if (cancelled) {
          void s.release();
          return;
        }
        sentinel = s;
        setHeld(true);
        s.addEventListener("release", () => {
          sentinel = null;
          setHeld(false);
        });
      } catch {
        setHeld(false); // refused (battery saver, permissions policy): the screen may dim, nothing else breaks
      }
    };
    const onVisible = () => void acquire();

    void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release();
      sentinel = null;
      setHeld(false);
    };
  }, [enabled]);

  return { held: enabled && held, supported };
}

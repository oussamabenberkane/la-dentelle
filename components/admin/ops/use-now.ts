"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Current time as an external store (server snapshot 0, so prerender never reads `Date.now()`).
 * One shared clock per interval: all consumers re-render together. A local copy of the storefront's
 * `useNow` (it lives in a module that imports the cart store, which must not enter the admin bundle).
 */
const clocks = new Map<number, { value: number }>();

export function useNow(intervalMs = 1000): number {
  const subscribe = useCallback(
    (notify: () => void) => {
      const timer = setInterval(() => {
        const c = clocks.get(intervalMs) ?? { value: 0 };
        c.value = Date.now();
        clocks.set(intervalMs, c);
        notify();
      }, intervalMs);
      return () => clearInterval(timer);
    },
    [intervalMs],
  );
  const read = useCallback(() => {
    const c = clocks.get(intervalMs) ?? { value: 0 };
    if (!c.value) {
      c.value = Date.now();
      clocks.set(intervalMs, c);
    }
    return c.value;
  }, [intervalMs]);
  return useSyncExternalStore(subscribe, read, () => 0);
}

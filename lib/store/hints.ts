"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * "Shown once per context" memory for the quiet marketing moments (see docs/design/storefront.md §6).
 * A dismissed hint never comes back for that context. Server snapshot = dismissed, so prerender and
 * hydration render nothing; the hint appears only after hydration, and only if it was never dismissed.
 */
const PREFIX = "ladentelle:hint:";
const listeners = new Set<() => void>();
/** Fallback when localStorage is unavailable (private mode): hides for this visit. */
const memory = new Set<string>();

function read(key: string): boolean {
  if (memory.has(key)) return true;
  try {
    return window.localStorage.getItem(PREFIX + key) === "1";
  } catch {
    return false;
  }
}

export function useHintDismissed(key: string): [boolean, () => void] {
  const subscribe = useCallback((l: () => void) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  const dismissed = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => true,
  );
  const dismiss = useCallback(() => {
    memory.add(key);
    try {
      window.localStorage.setItem(PREFIX + key, "1");
    } catch {
      /* storage unavailable: the hint simply hides for this visit */
    }
    listeners.forEach((l) => l());
  }, [key]);
  return [dismissed, dismiss];
}

"use client";

import { useSyncExternalStore } from "react";

/**
 * Tiny persistent client store built on useSyncExternalStore. It holds ONLY what must survive a
 * reload for someone who may not have an account: the cart (slug + quantity, never a price) and the
 * guest favourites. Everything else (profile, orders, addresses, signed-in favourites) lives on the
 * server and reaches the UI as props.
 *
 * - The server snapshot is the deterministic INITIAL_STATE, so prerender never depends on the browser.
 * - Persisted to localStorage and synchronised across tabs via the `storage` event.
 */

export interface CartItem {
  slug: string;
  quantity: number;
}

export interface AppState {
  version: 2;
  cart: CartItem[];
  /** Guest favourites (slugs). Signed-in favourites come from the server (see `session.ts`). */
  favorites: string[];
}

export const STORAGE_KEY = "ladentelle:v2";
/** One-time migration: the mock era stored a v1 state; only its cart is carried over, then the key is deleted. */
const LEGACY_KEY = "ladentelle:v1";

export const INITIAL_STATE: AppState = { version: 2, cart: [], favorites: [] };

let state: AppState = INITIAL_STATE;
let loaded = false;
const listeners = new Set<() => void>();

function cleanCart(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((i): CartItem[] => {
    const item = i as Partial<CartItem> | null;
    if (!item || typeof item.slug !== "string" || typeof item.quantity !== "number") return [];
    return [{ slug: item.slug, quantity: Math.max(1, Math.round(item.quantity)) }];
  });
}

function cleanSlugs(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((s): s is string => typeof s === "string") : [];
}

function readStorage(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>;
      if (parsed.version === 2) return { version: 2, cart: cleanCart(parsed.cart), favorites: cleanSlugs(parsed.favorites) };
    }
    const legacy = window.localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy) as { cart?: unknown };
      const migrated: AppState = { version: 2, cart: cleanCart(parsed.cart), favorites: [] };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      window.localStorage.removeItem(LEGACY_KEY);
      return migrated;
    }
  } catch {
    /* corrupt or unavailable storage: start empty */
  }
  return INITIAL_STATE;
}

function ensureLoaded() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  state = readStorage();
}

function emit() {
  listeners.forEach((l) => l());
}

export function getState(): AppState {
  ensureLoaded();
  return state;
}

export function setState(updater: (s: AppState) => AppState) {
  ensureLoaded();
  const next = updater(state);
  if (next === state) return;
  state = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage full or disabled: keep in-memory state */
  }
  emit();
}

function onStorage(e: StorageEvent) {
  if (e.key !== STORAGE_KEY) return;
  state = readStorage();
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

const getServerState = () => INITIAL_STATE;

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState, getServerState);
}

const noopSubscribe = () => () => {};

/** false during SSR/prerender and hydration, true afterwards. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

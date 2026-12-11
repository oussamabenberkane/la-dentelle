"use client";

import { MAX_QUANTITY } from "@/lib/contracts/primitives";
import { getState, setState } from "./store";

export { MAX_QUANTITY };

const clampQty = (q: number) => Math.max(1, Math.min(MAX_QUANTITY, Math.round(q)));

// ------------------------------------------------------------------ Cart (slug + quantity only)
export function addToCart(slug: string, quantity = 1) {
  setState((s) => {
    const existing = s.cart.find((i) => i.slug === slug);
    const cart = existing
      ? s.cart.map((i) => (i.slug === slug ? { ...i, quantity: clampQty(i.quantity + quantity) } : i))
      : [...s.cart, { slug, quantity: clampQty(quantity) }];
    return { ...s, cart };
  });
}

export function setCartQuantity(slug: string, quantity: number) {
  if (quantity <= 0) return removeFromCart(slug);
  setState((s) => ({
    ...s,
    cart: s.cart.map((i) => (i.slug === slug ? { ...i, quantity: clampQty(quantity) } : i)),
  }));
}

export function removeFromCart(slug: string) {
  setState((s) => ({ ...s, cart: s.cart.filter((i) => i.slug !== slug) }));
}

export function clearCart() {
  setState((s) => ({ ...s, cart: [] }));
}

/** Drops lines whose dish is no longer on the menu (hidden or archived). */
export function pruneCart(knownSlugs: ReadonlySet<string>) {
  const { cart } = getState();
  if (cart.every((i) => knownSlugs.has(i.slug))) return;
  setState((s) => ({ ...s, cart: s.cart.filter((i) => knownSlugs.has(i.slug)) }));
}

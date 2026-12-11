"use client";

import { MAX_QUANTITY } from "@/lib/contracts/primitives";
import { getState, setState } from "./store";

export { MAX_QUANTITY };

const clampQty = (q: number) => Math.max(1, Math.min(MAX_QUANTITY, Math.round(q)));

// ------------------------------------------------------------------ Cart (slug, size and quantity only)
/** Identity of a cart line: the same dish in two sizes is two lines. */
export const lineKey = (l: { slug: string; size?: string }) => `${l.slug}|${l.size ?? ""}`;

export function addToCart(slug: string, quantity = 1, size?: string) {
  const item = size ? { slug, size } : { slug };
  const key = lineKey(item);
  setState((s) => {
    const existing = s.cart.find((i) => lineKey(i) === key);
    const cart = existing
      ? s.cart.map((i) => (lineKey(i) === key ? { ...i, quantity: clampQty(i.quantity + quantity) } : i))
      : [...s.cart, { ...item, quantity: clampQty(quantity) }];
    return { ...s, cart };
  });
}

export function setCartQuantity(key: string, quantity: number) {
  if (quantity <= 0) return removeFromCart(key);
  setState((s) => ({
    ...s,
    cart: s.cart.map((i) => (lineKey(i) === key ? { ...i, quantity: clampQty(quantity) } : i)),
  }));
}

export function removeFromCart(key: string) {
  setState((s) => ({ ...s, cart: s.cart.filter((i) => lineKey(i) !== key) }));
}

export function clearCart() {
  setState((s) => ({ ...s, cart: [] }));
}

/** Drops lines whose dish (or size) is no longer on the menu. `known` holds `lineKey`s. */
export function pruneCart(known: ReadonlySet<string>) {
  const { cart } = getState();
  if (cart.every((i) => known.has(lineKey(i)))) return;
  setState((s) => ({ ...s, cart: s.cart.filter((i) => known.has(lineKey(i))) }));
}

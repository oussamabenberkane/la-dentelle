"use client";

import { mergeGuestFavorites, toggleFavorite as toggleFavoriteOnServer } from "@/app/actions/account";
import { MAX_QUANTITY } from "@/lib/contracts/primitives";
import { toast } from "@/components/ui/Toast";
import { getSession, setSession } from "./session";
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

// ------------------------------------------------------------------ Favourites
/** Guests toggle locally; signed-in customers toggle on the server (optimistic, reverted on failure). */
export async function toggleFavorite(slug: string) {
  const { viewer, favorites } = getSession();
  if (!viewer) {
    setState((s) => ({
      ...s,
      favorites: s.favorites.includes(slug) ? s.favorites.filter((f) => f !== slug) : [...s.favorites, slug],
    }));
    return;
  }
  const was = favorites.includes(slug);
  const apply = (on: boolean) =>
    setSession((s) => ({ ...s, favorites: on ? (s.favorites.includes(slug) ? s.favorites : [slug, ...s.favorites]) : s.favorites.filter((f) => f !== slug) }));
  apply(!was);
  const res = await toggleFavoriteOnServer(slug);
  if (res.ok) {
    apply(res.data.favorite);
  } else {
    apply(was);
    toast({ title: "Favori non enregistré", description: res.message, tone: "error", icon: "favorite" });
  }
}

/** Right after sign-in: pushes the guest's local favourites to the account, then empties the local list. */
export async function mergeLocalFavorites() {
  const local = getState().favorites;
  if (local.length === 0) return;
  const res = await mergeGuestFavorites(local);
  if (res.ok) {
    setSession((s) => ({ ...s, favorites: res.data.favorites }));
    setState((s) => ({ ...s, favorites: [] }));
  }
}

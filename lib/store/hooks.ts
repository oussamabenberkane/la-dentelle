"use client";

import { useMemo } from "react";
import { useStorefront } from "@/components/providers/StorefrontProvider";
import type { LeanProduct } from "@/lib/storefront/lean-product";
import { useSession } from "./session";
import { useAppState } from "./store";

export interface CartLine {
  product: LeanProduct;
  quantity: number;
}

/**
 * The cart as the UI sees it: lines resolved against the catalogue, plus a count.
 * There is deliberately NO price total here: amounts come from the server quote (`useQuote`).
 * `estimate` is the sum of unit prices from the DTO, used ONLY as a labelled "Estimation" while the
 * first quote is pending.
 */
export function useCart() {
  const { cart } = useAppState();
  const { products } = useStorefront();
  return useMemo(() => {
    const bySlug = new Map(products.map((p) => [p.slug, p]));
    const lines: CartLine[] = cart.flatMap((i) => {
      const product = bySlug.get(i.slug);
      return product ? [{ product, quantity: i.quantity }] : [];
    });
    const count = lines.reduce((n, l) => n + l.quantity, 0);
    const estimate = lines.reduce((n, l) => n + l.product.price * l.quantity, 0);
    return { lines, count, estimate };
  }, [cart, products]);
}

export function useCartQuantity(slug: string) {
  const { cart } = useAppState();
  return cart.find((i) => i.slug === slug)?.quantity ?? 0;
}

/** Favourite slugs of whoever is looking: the account's list when signed in, the local list otherwise. */
export function useFavorites(): string[] {
  const { viewer, favorites } = useSession();
  const local = useAppState().favorites;
  return viewer ? favorites : local;
}

export function useIsFavorite(slug: string) {
  return useFavorites().includes(slug);
}

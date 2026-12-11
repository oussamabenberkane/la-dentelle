"use client";

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import type { LeanProduct } from "@/lib/storefront/lean-product";
import type { RestaurantInfoDTO } from "@/lib/contracts/settings";
import { lineKey, pruneCart } from "@/lib/store/actions";
import { useHydrated } from "@/lib/store/store";

export interface StorefrontContextValue {
  products: LeanProduct[];
  restaurant: RestaurantInfoDTO | null;
  freeDeliveryThreshold: number;
}

const EMPTY: StorefrontContextValue = { products: [], restaurant: null, freeDeliveryThreshold: 0 };
const StorefrontContext = createContext<StorefrontContextValue>(EMPTY);

/**
 * Cached catalogue + settings (server) → lean context for client components. No request-time data
 * here: this lives in the static shell.
 */
export function StorefrontProvider({ value, children }: { value: StorefrontContextValue; children: ReactNode }) {
  const hydrated = useHydrated();
  const known = useMemo(
    () => new Set(value.products.flatMap((p) => (p.sizes.length > 0 ? p.sizes.map((s) => lineKey({ slug: p.slug, size: s.id })) : [lineKey({ slug: p.slug })]))),
    [value.products],
  );
  // A dish hidden or archived since the cart was built disappears from it (the server would refuse it anyway).
  useEffect(() => {
    if (hydrated && known.size > 0) pruneCart(known);
  }, [hydrated, known]);
  return <StorefrontContext value={value}>{children}</StorefrontContext>;
}

export function useStorefront(): StorefrontContextValue {
  return useContext(StorefrontContext);
}

export function useLeanProduct(slug: string): LeanProduct | undefined {
  return useStorefront().products.find((p) => p.slug === slug);
}

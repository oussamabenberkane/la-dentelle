"use client";

import { useMemo } from "react";
import { useStorefront } from "@/components/providers/StorefrontProvider";
import type { LeanProduct } from "@/lib/storefront/lean-product";
import { lineKey } from "./actions";
import { useAppState } from "./store";

export interface CartLine {
  /** `lineKey`: dish + size. */
  key: string;
  slug: string;
  size?: string;
  /** Dish name, with the size when there is one. */
  name: string;
  unitPrice: number;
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
      if (!product) return [];
      const size = product.sizes.find((s) => s.id === i.size);
      if (product.sizes.length > 0 ? !size : i.size !== undefined) return [];
      return [
        {
          key: lineKey(i),
          slug: i.slug,
          ...(i.size ? { size: i.size } : {}),
          name: size ? `${product.name} (${size.label})` : product.name,
          unitPrice: size?.price ?? product.price,
          product,
          quantity: i.quantity,
        },
      ];
    });
    const count = lines.reduce((n, l) => n + l.quantity, 0);
    const estimate = lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
    return { lines, count, estimate };
  }, [cart, products]);
}

export function useCartQuantity(slug: string, size?: string) {
  const { cart } = useAppState();
  const key = lineKey({ slug, size });
  return cart.find((i) => lineKey(i) === key)?.quantity ?? 0;
}

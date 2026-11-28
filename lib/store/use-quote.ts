"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { quoteCart } from "@/app/actions/orders";
import type { QuoteDTO } from "@/lib/contracts/orders";
import type { CartItem } from "./store";

interface Args {
  lines: CartItem[];
  zoneId?: string | null;
  promoCode?: string;
  enabled?: boolean;
}

interface Settled {
  key: string;
  quote: QuoteDTO | null;
  error: string | null;
}

/**
 * Server quote for the current cart. Every price, fee, discount and total shown by the cart and the
 * checkout comes from here; the client only sends slugs, quantities, a zone id and a promo code.
 * Debounced (350 ms); the last quote stays on screen while the next one is computed (`pending`).
 */
export function useQuote({ lines, zoneId = null, promoCode, enabled = true }: Args) {
  const [nonce, setNonce] = useState(0);
  const [settled, setSettled] = useState<Settled>({ key: "", quote: null, error: null });

  const input = useMemo(
    () => ({
      lines: lines.map((l) => ({ slug: l.slug, quantity: l.quantity })),
      zoneId,
      promoCode: promoCode ?? "",
    }),
    [lines, zoneId, promoCode],
  );
  const active = enabled && input.lines.length > 0;
  const key = useMemo(() => `${nonce}|${JSON.stringify(input)}`, [nonce, input]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await quoteCart(input);
        if (cancelled) return;
        setSettled(
          res.ok
            ? { key, quote: res.data, error: null }
            : { key, quote: null, error: res.message || "Impossible de calculer le total pour le moment." },
        );
      } catch {
        if (!cancelled) setSettled({ key, quote: null, error: "Connexion interrompue. Vérifiez votre réseau puis réessayez." });
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, input, key]);

  const refetch = useCallback(() => setNonce((n) => n + 1), []);

  return {
    /** Latest server quote (kept while a newer one is pending). Null until the first answer or when the cart is empty. */
    quote: active ? settled.quote : null,
    pending: active && settled.key !== key,
    error: active && settled.key === key ? settled.error : null,
    refetch,
  };
}

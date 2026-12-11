"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import type { ProductDTO } from "@/lib/contracts/catalogue";
import { formatPrice } from "@/lib/format";
import { MAX_QUANTITY } from "@/lib/store/actions";
import { useCartQuantity } from "@/lib/store/hooks";
import { Icon } from "@/components/ui/Icon";
import { QuantitySelector } from "@/components/ui/QuantitySelector";
import { useAddToCart } from "./ProductActions";

/** Quantity + add-to-cart block. Inline on desktop, sticky bottom bar on mobile. */
export function ProductPurchase({ product }: { product: ProductDTO }) {
  const [qty, setQty] = useState(1);
  const add = useAddToCart();
  const [sizeId, setSizeId] = useState(product.sizes[0]?.id);
  const size = product.sizes.find((s) => s.id === sizeId) ?? product.sizes[0];
  const inCart = useCartQuantity(product.slug, size?.id);
  const max = Math.max(1, MAX_QUANTITY - inCart);
  const soldOut = product.availability !== "available";
  const [pulse, setPulse] = useState(0);

  const onAdd = () => {
    add(product, Math.min(qty, max), size);
    setPulse((p) => p + 1);
    setQty(1);
  };

  const status = (
    <AnimatePresence>
      {inCart > 0 && (
        <motion.p
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="flex items-center gap-1.5 text-body-sm text-on-surface-variant"
          data-testid="in-cart"
        >
          <Icon name="check_circle" size={16} className="text-primary-container" />
          <span>
            Déjà <strong className="text-primary">{inCart}</strong> dans votre panier ·{" "}
            <Link href="/panier" className="font-bold text-primary underline-offset-2 hover:underline">
              Voir le panier
            </Link>
          </span>
        </motion.p>
      )}
    </AnimatePresence>
  );

  const sizePicker = (name: string) =>
    size && (
      <fieldset className="min-w-0" disabled={soldOut}>
        <legend className="sr-only">Taille</legend>
        <div className="flex gap-2">
          {product.sizes.map((s) => (
            <label
              key={s.id}
              className={cn(
                "flex min-h-11 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center rounded-xl border px-2 py-1 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-primary-container",
                s.id === size.id ? "border-primary-container bg-primary-fixed text-on-primary-fixed" : "border-outline-variant bg-surface-container-lowest text-on-surface",
              )}
            >
              <input type="radio" name={name} value={s.id} checked={s.id === size.id} onChange={() => setSizeId(s.id)} className="sr-only" />
              <span className="text-label-lg font-bold">{s.label}</span>
              <span className="whitespace-nowrap text-label-md">{formatPrice(s.price)}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );

  const button = (
    <motion.button
      key={pulse}
      type="button"
      onClick={onAdd}
      disabled={soldOut || inCart >= MAX_QUANTITY}
      animate={pulse ? { scale: [1, 0.96, 1.02, 1] } : undefined}
      transition={{ duration: 0.35 }}
      className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-primary-container min-w-0 px-3 text-label-lg font-bold text-on-primary shadow-sm xs:px-5 transition-colors hover:bg-primary disabled:bg-surface-container-high disabled:text-on-surface-variant disabled:shadow-none"
    >
      <Icon name={soldOut ? "block" : "add_shopping_cart"} size={20} className="hidden xs:block" />
      <span className="min-w-0 whitespace-nowrap">{soldOut ? "Épuisé aujourd'hui" : "Ajouter au panier"}</span>
    </motion.button>
  );

  return (
    <>
      <div className="hidden flex-col gap-3 md:flex">
        {sizePicker(`size-${product.slug}`)}
        <div className="flex items-center gap-3">
          <QuantitySelector value={qty} onChange={setQty} max={max} size="lg" />
          {button}
        </div>
        {status}
      </div>

      <div className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-outline-variant/30 bg-surface-container-lowest/95 px-4 pt-3 shadow-[0_-8px_24px_rgba(19,93,84,0.08)] backdrop-blur-xl md:hidden">
        <div className="pb-3">
          {status}
          {sizePicker(`size-mobile-${product.slug}`)}
          <div className="mt-2 flex items-center gap-2">
            <QuantitySelector value={qty} onChange={setQty} max={max} size="sm" className="shrink-0" />
            {button}
          </div>
        </div>
      </div>
    </>
  );
}

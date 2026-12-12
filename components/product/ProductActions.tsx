"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/client";
import type { ProductDTO } from "@/lib/contracts/catalogue";
import { addToCart, lineKey, MAX_QUANTITY, removeFromCart, setCartQuantity } from "@/lib/store/actions";
import { useAppState } from "@/lib/store/store";
import { Icon } from "@/components/ui/Icon";
import { toast } from "@/components/ui/Toast";
import { ProductOptionsSheet } from "./ProductOptionsSheet";

interface DishRef {
  slug: string;
  name: string;
  /** Non-empty: the dish is sold in sizes (the button opens the options pop-up or the dish page). */
  sizes?: { id: string }[];
  /** `sold_out_today` (or `hidden`) disables the add button. Missing = available. */
  availability?: "available" | "sold_out_today" | "hidden";
}

export const isSoldOut = (p: Pick<DishRef, "availability">) => p.availability !== undefined && p.availability !== "available";

/** What a card button does for a dish: open the dish page, open the options pop-up, or add straight away. */
export type CardRoute = "page" | "popup" | "direct";
export function cardRoute(p: Pick<ProductDTO, "sizes" | "popupMode">): CardRoute {
  if (p.popupMode === "page") return "page";
  if (p.popupMode === "popup" || p.sizes.length > 0) return "popup";
  return "direct";
}

/** Pop-up state + confirm handler shared by every card button. Render `sheet` next to the button. */
export function useOptionsPopup(product: ProductDTO) {
  const add = useAddToCart();
  const [open, setOpen] = useState(false);
  const sheet = (
    <ProductOptionsSheet
      product={product}
      open={open}
      onClose={() => setOpen(false)}
      onConfirm={(size, quantity) => {
        add(product, quantity, size);
        setOpen(false);
      }}
    />
  );
  return { open, setOpen, sheet };
}

/** Units of a dish in the cart, all sizes together. */
export function useDishCount(slug: string) {
  const { cart } = useAppState();
  return cart.filter((i) => i.slug === slug).reduce((n, i) => n + i.quantity, 0);
}

/**
 * Action of the framed (768 px and up) card. Single-price dishes get a round "+" that becomes a
 * − n + stepper; dishes with sizes (or a pop-up) get a "Choisir" pill with the count in the cart.
 */
export function CardAction({ product }: { product: ProductDTO }) {
  const t = useT();
  const add = useAddToCart();
  const route = cardRoute(product);
  const { setOpen, sheet } = useOptionsPopup(product);
  const count = useDishCount(product.slug);
  const key = lineKey({ slug: product.slug });
  const soldOut = isSoldOut(product);
  const ring = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-container";
  const round = "relative z-10 inline-flex h-11 shrink-0 items-center justify-center rounded-full font-bold transition-[background-color,transform] active:scale-95";

  if (soldOut) {
    return (
      <button type="button" disabled aria-label={t("{name}: épuisé aujourd'hui", { name: product.name })} className={cn(round, "cursor-not-allowed gap-1.5 bg-surface-container-high px-4 text-label-md text-on-surface-variant active:scale-100")}>
        <Icon name="block" size={18} />
        <span>{t("Épuisé")}</span>
      </button>
    );
  }

  if (route === "page") {
    return (
      <Link href={`/menu/${product.slug}`} aria-label={t("Choisir la taille de {name}", { name: product.name })} className={cn(round, "gap-1 bg-on-surface ps-[18px] pe-3.5 text-label-md text-on-primary hover:bg-primary-container", ring)}>
        <span>{t("Choisir")}</span>
        <Icon name="chevron_right" size={18} className="icon-directional opacity-70" />
      </Link>
    );
  }

  if (route === "popup") {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-label={product.sizes.length > 0 ? t("Choisir la taille de {name}", { name: product.name }) : t("Ajouter {name} au panier", { name: product.name })}
          className={cn(round, "gap-1 bg-on-surface ps-[18px] pe-3.5 text-label-md text-on-primary hover:bg-primary-container", ring)}
        >
          <span>{product.sizes.length > 0 ? t("Choisir") : t("Ajouter")}</span>
          <Icon name={product.sizes.length > 0 ? "chevron_right" : "add"} size={18} className="icon-directional opacity-70" />
          {count > 0 && (
            <span className="absolute -end-1 -top-1.5 grid h-[22px] min-w-[22px] place-items-center rounded-full border-2 border-surface-container-lowest bg-secondary-container px-1.5 text-[11px] font-bold leading-none text-on-secondary-fixed tabular">
              {count}
            </span>
          )}
        </button>
        {sheet}
      </>
    );
  }

  if (count > 0) {
    return (
      <div role="group" aria-label={t("Quantité")} className="relative z-10 inline-grid h-11 grid-cols-[2.25rem_minmax(1.5rem,auto)_2.25rem] items-center rounded-full bg-primary-container p-1 text-on-primary">
        <button type="button" aria-label={t("Diminuer la quantité")} onClick={() => (count <= 1 ? removeFromCart(key) : setCartQuantity(key, count - 1))} className={cn("grid size-9 place-items-center rounded-full transition-colors hover:bg-on-primary/15", ring)}>
          <Icon name="remove" size={18} />
        </button>
        <output aria-live="polite" className="text-center text-label-lg font-bold tabular">{count}</output>
        <button type="button" aria-label={t("Augmenter la quantité")} disabled={count >= MAX_QUANTITY} onClick={() => setCartQuantity(key, count + 1)} className={cn("grid size-9 place-items-center rounded-full transition-colors hover:bg-on-primary/15 disabled:opacity-40", ring)}>
          <Icon name="add" size={18} />
        </button>
      </div>
    );
  }

  return (
    <button type="button" aria-label={t("Ajouter {name} au panier", { name: product.name })} onClick={() => add(product, 1)} className={cn(round, "w-11 bg-primary-container text-on-primary hover:bg-on-surface", ring)}>
      <Icon name="add" size={20} />
    </button>
  );
}

/** Adds to cart and confirms with a toast. */
export function useAddToCart() {
  const t = useT();
  return (product: Pick<DishRef, "slug" | "name">, quantity = 1, size?: { id: string; label: string }) => {
    addToCart(product.slug, quantity, size?.id);
    const name = size ? `${product.name} (${size.label})` : product.name;
    toast({
      title: t("Ajouté au panier"),
      description: quantity > 1 ? `${quantity} × ${name}` : name,
      icon: "check",
      action: { label: t("Panier"), href: "/panier" },
    });
  };
}

interface AddButtonProps {
  product: ProductDTO;
  quantity?: number;
  className?: string;
  icon?: string;
  label?: string;
  size?: "xs" | "sm" | "md" | "lg";
  shape?: "rounded" | "pill";
  /** container = lighter emerald (catalogue), solid = deep emerald (home) */
  tone?: "container" | "solid";
  /** Inside an `@container` card: icon-only round button until the card is 10.5rem wide, then icon + label. */
  collapse?: boolean;
}

const SIZE = {
  xs: "h-8 px-2.5 text-[11px] tracking-wide gap-1",
  sm: "h-9 px-3.5 text-label-md gap-1.5",
  md: "h-10 px-4 text-label-md gap-1.5",
  lg: "h-12 px-6 text-label-lg gap-2",
};

/** Compact add button (phones, tablets). Opens the options pop-up, the dish page or adds straight away, per the dish's pop-up mode. */
export function AddToCartButton({ product, quantity = 1, className, icon = "add", label, size = "md", shape = "rounded", tone = "container", collapse = false }: AddButtonProps) {
  const t = useT();
  const add = useAddToCart();
  const { setOpen, sheet } = useOptionsPopup(product);
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const soldOut = isSoldOut(product);
  const iconSize = size === "xs" ? 15 : 18;
  const base = cn(
    "relative z-10 inline-flex shrink-0 items-center justify-center overflow-hidden font-bold whitespace-nowrap shadow-sm transition-[background-color,transform] active:scale-95",
    shape === "pill" ? "rounded-full" : "rounded-xl",
    SIZE[size],
    collapse && "size-9 px-0 @[10.5rem]:h-8 @[10.5rem]:w-auto @[10.5rem]:px-3",
    className,
  );
  const text = collapse ? "hidden @[10.5rem]:inline" : undefined;
  const filled = cn("text-on-primary", tone === "solid" ? "bg-primary hover:bg-primary-container" : "bg-primary-container hover:bg-primary");

  if (soldOut) {
    return (
      <button type="button" disabled aria-label={t("{name}: épuisé aujourd'hui", { name: product.name })} className={cn(base, "cursor-not-allowed bg-surface-container-high text-on-surface-variant shadow-none active:scale-100")}>
        <Icon name="block" size={iconSize} />
        <span className={text}>{t("Épuisé")}</span>
      </button>
    );
  }

  const route = cardRoute(product);
  const sized = product.sizes.length > 0;

  if (route === "page") {
    return (
      <Link href={`/menu/${product.slug}`} aria-label={sized ? t("Choisir la taille de {name}", { name: product.name }) : t("Voir {name}", { name: product.name })} className={cn(base, filled)}>
        <Icon name={icon} size={iconSize} />
        <span className={text}>{sized ? t("Choisir") : t("Voir")}</span>
      </Link>
    );
  }

  if (route === "popup") {
    return (
      <>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={sized ? t("Choisir la taille de {name}", { name: product.name }) : t("Ajouter {name} au panier", { name: product.name })}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen(true);
          }}
          className={cn(base, filled)}
        >
          <Icon name={icon} size={iconSize} />
          <span className={text}>{sized ? t("Choisir") : (label ?? t("Ajouter"))}</span>
        </button>
        {sheet}
      </>
    );
  }

  return (
    <button
      type="button"
      aria-label={added ? t("{name} ajouté au panier", { name: product.name }) : t("Ajouter {name} au panier", { name: product.name })}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        add(product, quantity);
        setAdded(true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setAdded(false), 1400);
      }}
      className={cn(base, added ? "bg-primary text-on-primary" : filled)}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={added ? "done" : "idle"}
          initial={{ y: 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -14, opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="inline-flex items-center gap-[inherit]"
        >
          <Icon name={added ? "check" : icon} size={iconSize} />
          <span className={text}>{added ? t("Ajouté") : (label ?? t("Ajouter"))}</span>
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

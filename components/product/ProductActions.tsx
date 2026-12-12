"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/client";
import { addToCart } from "@/lib/store/actions";
import { Icon } from "@/components/ui/Icon";
import { toast } from "@/components/ui/Toast";

interface DishRef {
  slug: string;
  name: string;
  /** Non-empty: the button sends to the dish page to pick a size. */
  sizes?: { id: string }[];
  /** `sold_out_today` (or `hidden`) disables the add button. Missing = available. */
  availability?: "available" | "sold_out_today" | "hidden";
}

export const isSoldOut = (p: Pick<DishRef, "availability">) => p.availability !== undefined && p.availability !== "available";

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
  product: DishRef;
  quantity?: number;
  className?: string;
  icon?: string;
  label?: string;
  size?: "xs" | "sm" | "md" | "lg";
  shape?: "rounded" | "pill";
  /** container = lighter emerald (catalogue), solid = deep emerald (home) */
  tone?: "container" | "solid";
}

const SIZE = {
  xs: "h-8 px-2.5 text-[11px] tracking-wide gap-1",
  sm: "h-9 px-3.5 text-label-md gap-1.5",
  md: "h-10 px-4 text-label-md gap-1.5",
  lg: "h-12 px-6 text-label-lg gap-2",
};

/** Add button. Dishes sold in several sizes open their page to pick one. */
export function AddToCartButton({ product, quantity = 1, className, icon = "add", label, size = "md", shape = "rounded", tone = "container" }: AddButtonProps) {
  const t = useT();
  const add = useAddToCart();
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const soldOut = isSoldOut(product);
  const iconSize = size === "xs" ? 15 : 18;
  const base = cn(
    "relative z-10 inline-flex shrink-0 items-center justify-center overflow-hidden font-bold whitespace-nowrap shadow-sm transition-[background-color,transform] active:scale-95",
    shape === "pill" ? "rounded-full" : "rounded-xl",
    SIZE[size],
    className,
  );
  const filled = cn("text-on-primary", tone === "solid" ? "bg-primary hover:bg-primary-container" : "bg-primary-container hover:bg-primary");

  if (soldOut) {
    return (
      <button type="button" disabled aria-label={t("{name}: épuisé aujourd'hui", { name: product.name })} className={cn(base, "cursor-not-allowed bg-surface-container-high text-on-surface-variant shadow-none active:scale-100")}>
        <Icon name="block" size={iconSize} />
        <span>{t("Épuisé")}</span>
      </button>
    );
  }

  if (product.sizes?.length) {
    return (
      <Link href={`/menu/${product.slug}`} aria-label={t("Choisir la taille de {name}", { name: product.name })} className={cn(base, filled)}>
        <Icon name={icon} size={iconSize} />
        <span>{t("Choisir")}</span>
      </Link>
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
          <span>{added ? t("Ajouté") : (label ?? t("Ajouter"))}</span>
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

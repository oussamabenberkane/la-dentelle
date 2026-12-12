"use client";

import Link from "next/link";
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

/** `wide` = full-width button (tablet and desktop cards), `pill` = small pill (phone cards). */
export function AddToCartButton({ product, variant = "wide", className }: { product: DishRef; variant?: "wide" | "pill" | "round"; className?: string }) {
  const t = useT();
  const add = useAddToCart();
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const soldOut = isSoldOut(product);
  const round = variant === "round";
  const size = round ? "size-11 rounded-full shadow-card" : variant === "wide" ? "h-10 w-full gap-1.5 rounded-lg px-4 text-label-md shadow-sm" : "h-8 gap-1 rounded-full px-3 text-[11px] shadow-sm";
  const base = cn("relative z-10 inline-flex shrink-0 items-center justify-center font-bold whitespace-nowrap transition-[background-color,transform] active:scale-95", size, className);
  const icon = round ? 22 : variant === "wide" ? 18 : 15;

  if (soldOut) {
    return (
      <button type="button" disabled aria-label={t("{name}: épuisé aujourd'hui", { name: product.name })} className={cn(base, "cursor-not-allowed bg-surface-container-high text-on-surface-variant")}>
        <Icon name="block" size={icon} />
        {!round && t("Épuisé")}
      </button>
    );
  }

  if (product.sizes?.length) {
    return (
      <Link href={`/menu/${product.slug}`} aria-label={t("Choisir la taille de {name}", { name: product.name })} className={cn(base, "bg-primary text-on-primary hover:bg-primary-container")}>
        <Icon name={variant === "wide" ? "shopping_bag" : "add"} size={icon} />
        {!round && t("Choisir")}
      </Link>
    );
  }

  return (
    <button
      type="button"
      aria-label={t("Ajouter {name} au panier", { name: product.name })}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        add(product);
        setAdded(true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setAdded(false), 1200);
      }}
      className={cn(base, "text-on-primary", added ? "bg-primary" : "bg-primary hover:bg-primary-container")}
    >
      <Icon name={added ? "check" : variant === "wide" ? "shopping_bag" : "add"} size={icon} />
      {!round && (added ? t("Ajouté") : t("Ajouter"))}
    </button>
  );
}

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

/** Round "+" button. Dishes sold in several sizes open their page to pick one. */
export function AddToCartButton({ product, className }: { product: DishRef; className?: string }) {
  const t = useT();
  const add = useAddToCart();
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const classes = cn(
    "z-10 grid size-9 place-items-center rounded-full bg-primary text-on-primary shadow-float transition-[background-color,transform] hover:bg-primary-container active:scale-90",
    className,
  );

  if (product.sizes?.length) {
    return (
      <Link href={`/menu/${product.slug}`} aria-label={t("Choisir la taille de {name}", { name: product.name })} className={classes}>
        <Icon name="add" size={22} />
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
      className={classes}
    >
      <Icon name={added ? "check" : "add"} size={22} />
    </button>
  );
}

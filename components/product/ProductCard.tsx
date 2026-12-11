"use client";

import Link from "next/link";
import type { ProductDTO } from "@/lib/contracts/catalogue";
import { cn } from "@/lib/cn";
import { useFormat, useLocale, useT } from "@/lib/i18n/client";
import { Icon } from "@/components/ui/Icon";
import { AddToCartButton } from "./ProductActions";
import { ProductImage } from "./ProductImage";

const href = (p: ProductDTO) => `/menu/${p.slug}`;
const dim = (soldOut: boolean) => (soldOut ? "grayscale-[0.6] opacity-80" : "");

/** One badge at most on the photo: "Épuisé" wins over the merchandising badge. Text + colour, never colour-only. */
function Badge({ product, className }: { product: ProductDTO; className?: string }) {
  const t = useT();
  const soldOut = product.availability !== "available";
  if (!soldOut && !product.badge) return null;
  return (
    <span
      className={cn(
        "rounded-md px-2 py-0.5 text-[11px] font-bold",
        soldOut ? "bg-tertiary-fixed text-on-tertiary-fixed-variant" : "bg-secondary-fixed text-on-secondary-fixed",
        className,
      )}
    >
      {soldOut ? t("Épuisé") : t(product.badge ?? "")}
    </span>
  );
}

/**
 * Tablet and desktop card: a hairline frame holding the photo, the name and price, and a full-width
 * add button. Its width comes from the grid (`PRODUCT_GRID`), so it never grows past ~15 rem.
 */
function FramedCard({ product, priority, className }: { product: ProductDTO; priority?: boolean; className?: string }) {
  const { price } = useFormat();
  const soldOut = product.availability !== "available";
  return (
    <article
      data-testid="product-card"
      className={cn("group relative h-full min-w-0 flex-col rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-2 transition-colors duration-200 hover:border-outline", className)}
    >
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-surface-container">
        <ProductImage
          product={product}
          sizes="(min-width:1024px) 280px, 33vw"
          priority={priority}
          imgClassName={cn("transition-transform duration-500 ease-out group-hover:scale-[1.03]", dim(soldOut))}
        />
        <Badge product={product} className="absolute start-2.5 top-2.5" />
      </div>
      <div className="flex flex-1 flex-col gap-3 px-1.5 pb-1.5 pt-3">
        <div className="flex min-h-10 items-start justify-between gap-2">
          <h3 className="min-w-0 text-[15px] font-semibold leading-snug text-on-surface">
            <Link href={href(product)} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-primary-container">
              {product.name}
            </Link>
          </h3>
          <PriceTag product={product} price={price} />
        </div>
        <AddToCartButton product={product} variant="wide" className="mt-auto" />
      </div>
    </article>
  );
}

function PriceTag({ product, price, className }: { product: ProductDTO; price: (n: number) => string; className?: string }) {
  const t = useT();
  return (
    <span className={cn("shrink-0 whitespace-nowrap text-[15px] font-bold text-primary tabular", className)} data-testid="product-price">
      {product.sizes.length > 0 && <span className="text-body-sm font-medium text-on-surface-variant">{t("dès")} </span>}
      {price(product.price)}
    </span>
  );
}

/** Phone card (2-up): name above a short photo, price and a pill add button underneath. */
function CompactCard({ product, priority, className }: { product: ProductDTO; priority?: boolean; className?: string }) {
  const { price } = useFormat();
  // The short name is French only: in Arabic the (translated) full name is used.
  const title = useLocale() === "ar" ? product.name : product.shortName || product.name;
  const soldOut = product.availability !== "available";
  return (
    <article data-testid="product-card" className={cn("group relative min-w-0 flex-col rounded-[20px] bg-surface-container-lowest p-2.5 shadow-soft", className)}>
      <div className="mb-1.5 flex min-w-0 items-center justify-between gap-1.5">
        <h3 className="min-w-0 text-label-lg font-bold text-on-surface">
          <Link href={href(product)} className="-my-2 block truncate py-2 after:absolute after:inset-0 after:rounded-[20px]">
            {title}
          </Link>
        </h3>
        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-container-low text-on-surface-variant">
          <Icon name="arrow_forward" size={16} />
        </span>
      </div>
      <div className="relative mb-2 h-32 overflow-hidden rounded-2xl bg-surface-container">
        <ProductImage product={product} sizes="50vw" priority={priority} imgClassName={cn("transition-transform duration-300 group-hover:scale-105", dim(soldOut))} />
        <Badge product={product} className="absolute start-2 top-2" />
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-1 gap-y-2">
        <PriceTag product={product} price={price} className="text-[15px] xs:text-[17px]" />
        <AddToCartButton product={product} variant="pill" />
      </div>
    </article>
  );
}

/** One card, two layouts: compact below 640 px, framed from there up (only one is displayed). */
export function ProductCard({ product, priority }: { product: ProductDTO; priority?: boolean }) {
  return (
    <>
      <CompactCard product={product} priority={priority} className="flex sm:hidden" />
      <FramedCard product={product} priority={priority} className="hidden sm:flex" />
    </>
  );
}

/**
 * Columns follow the available width instead of fixed breakpoints, so every phone, tablet and window gets
 * the card size that fits: compact cards never narrower than ~9.5 rem (always at least 2 per row),
 * framed cards from 640 px never narrower than 11.5 rem.
 */
export const PRODUCT_GRID =
  "grid grid-cols-[repeat(auto-fill,minmax(min(9.5rem,45%),1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(11.5rem,1fr))] sm:gap-4";

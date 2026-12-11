"use client";

import Link from "next/link";
import type { ProductDTO } from "@/lib/contracts/catalogue";
import { cn } from "@/lib/cn";
import { useFormat, useT } from "@/lib/i18n/client";
import { AddToCartButton } from "./ProductActions";
import { ProductImage } from "./ProductImage";

/**
 * The one product card, delivery-app style: name and price on the start side, a square thumbnail with
 * a round add button on the end side. Same height with or without a photo, at every width.
 */
export function ProductCard({ product, priority }: { product: ProductDTO; priority?: boolean }) {
  const t = useT();
  const { price } = useFormat();
  const soldOut = product.availability !== "available";
  const badge = soldOut ? t("Épuisé") : product.badge ? t(product.badge) : null;

  return (
    <article
      data-testid="product-card"
      className="group relative flex h-28 w-full min-w-0 items-center gap-3 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-2.5 ps-4 transition-colors hover:border-outline"
    >
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
        {badge && (
          <span
            className={cn(
              "w-fit max-w-full truncate rounded-md px-1.5 text-[11px] font-bold leading-5",
              soldOut ? "bg-tertiary-fixed text-on-tertiary-fixed-variant" : "bg-secondary-fixed text-on-secondary-fixed",
            )}
          >
            {badge}
          </span>
        )}
        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-on-surface">
          <Link
            href={`/menu/${product.slug}`}
            className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-primary-container"
          >
            {product.name}
          </Link>
        </h3>
        <p className="whitespace-nowrap text-[15px] font-bold text-primary tabular" data-testid="product-price">
          {product.sizes.length > 0 && <span className="text-body-sm font-medium text-on-surface-variant">{t("dès")} </span>}
          {price(product.price)}
        </p>
      </div>
      <div className="relative size-[92px] shrink-0">
        <div className="relative size-full overflow-hidden rounded-xl">
          <ProductImage product={product} sizes="92px" priority={priority} imgClassName={cn("transition-transform duration-300 group-hover:scale-105", soldOut && "opacity-60 grayscale")} />
        </div>
        {!soldOut && <AddToCartButton product={product} className="absolute -bottom-1 -end-1" />}
      </div>
    </article>
  );
}

/** The grid every product list uses: 1 column on phones, 2 on tablets, 3 on desktop. */
export const PRODUCT_GRID = "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4";

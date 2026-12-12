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
  // Descriptions are only written in French: not shown in Arabic rather than mixing languages.
  const description = useLocale() === "ar" ? "" : product.description;
  const soldOut = product.availability !== "available";
  return (
    <article
      data-testid="product-card"
      className={cn("group relative h-full min-w-0 flex-col overflow-hidden rounded-lg border border-outline-variant/70 bg-surface-container-lowest transition-colors duration-200 hover:border-outline", className)}
    >
      <div className="relative aspect-[5/4] overflow-hidden bg-surface-container">
        <ProductImage
          product={product}
          sizes="(min-width:1024px) 300px, 280px"
          priority={priority}
          imgClassName={cn("transition-transform duration-500 ease-out group-hover:scale-[1.03]", dim(soldOut))}
        />
        <Badge product={product} className="absolute start-3 top-3" />
      </div>
      <div className="flex flex-1 flex-col px-3.5 pb-3.5 pt-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <h3 className="min-w-0 text-[15px] font-semibold leading-snug text-on-surface">
            <Link href={href(product)} className="after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-primary-container">
              {product.name}
            </Link>
          </h3>
          <PriceTag product={product} price={price} className="pt-px text-on-surface" />
        </div>
        {description && <p className="mt-1 line-clamp-1 text-body-sm text-on-surface-variant">{description}</p>}
        <div className="mt-auto pt-4">
          <AddToCartButton product={product} variant="wide" />
        </div>
      </div>
    </article>
  );
}

function PriceTag({ product, price, className }: { product: ProductDTO; price: (n: number) => string; className?: string }) {
  const t = useT();
  return (
    <span className={cn("shrink-0 whitespace-nowrap text-[15px] font-bold tabular", className ?? "text-primary")} data-testid="product-price">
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
        <PriceTag product={product} price={price} className="text-[15px] text-primary xs:text-[17px]" />
        <AddToCartButton product={product} variant="pill" />
      </div>
    </article>
  );
}

/**
 * Home carousel card, all breakpoints: a tall photo with a round add button straddling its lower edge (the
 * "dentelle" circle), then the name and price. One tap target per job: the name link covers the card, the
 * round button sits above it.
 */
function CarouselCard({ product, priority }: { product: ProductDTO; priority?: boolean }) {
  const { price } = useFormat();
  const title = useLocale() === "ar" ? product.name : product.shortName || product.name;
  const soldOut = product.availability !== "available";
  return (
    <article data-testid="product-card" className="group relative flex w-full min-w-0 flex-col rounded-[22px] bg-surface-container-lowest shadow-card">
      <div className="relative aspect-[5/4] overflow-hidden rounded-t-[22px] bg-surface-container lg:aspect-[4/3]">
        <ProductImage
          product={product}
          sizes="(max-width: 639px) 68vw, 300px"
          priority={priority}
          imgClassName={cn("transition-transform duration-500 ease-out group-hover:scale-[1.04]", dim(soldOut))}
        />
        <Badge product={product} className="absolute start-3 top-3" />
      </div>
      <div className="relative z-10 -mt-[22px] flex justify-end pe-3">
        <AddToCartButton product={product} variant="round" className="ring-4 ring-surface-container-lowest" />
      </div>
      <div className="-mt-[22px] flex flex-1 flex-col px-3.5 pb-4 pt-3 md:px-4">
        <h3 className="min-h-10 pe-14 text-[15px] lg:min-h-5 font-bold leading-5 text-on-surface">
          <Link href={href(product)} className="line-clamp-2 after:absolute after:inset-0 after:rounded-[22px] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-primary-container">
            {title}
          </Link>
        </h3>
        <PriceTag product={product} price={price} className="mt-1 text-[16px] text-primary lg:mt-2" />
      </div>
    </article>
  );
}

/** One card, two layouts: compact below 640 px, framed from there up (only one is displayed). */
export function ProductCard({ product, priority, carousel = false }: { product: ProductDTO; priority?: boolean; carousel?: boolean }) {
  if (carousel) return <CarouselCard product={product} priority={priority} />;
  return (
    <>
      <CompactCard product={product} priority={priority} className="flex sm:hidden" />
      <FramedCard product={product} priority={priority} className="hidden sm:flex" />
    </>
  );
}

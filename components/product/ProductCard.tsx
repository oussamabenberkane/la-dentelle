"use client";

import Link from "next/link";
import type { ProductDTO } from "@/lib/contracts/catalogue";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { useFormat, useLocale, useT } from "@/lib/i18n/client";
import { Icon } from "@/components/ui/Icon";
import { AddToCartButton, CardAction } from "./ProductActions";
import { ProductImage } from "./ProductImage";

const href = (p: ProductDTO) => `/menu/${p.slug}`;
const soldOutOf = (p: ProductDTO) => p.availability !== "available";

/** "Épuisé" chip shown on the photo. Text + colour: status is never colour-only. */
function SoldOutChip({ className }: { className?: string }) {
  const t = useT();
  return <span className={cn("rounded-md bg-tertiary-fixed px-2 py-0.5 text-[11px] font-bold text-on-tertiary-fixed-variant", className)}>{t("Épuisé")}</span>;
}

const dim = (soldOut: boolean) => (soldOut ? "grayscale-[0.6] opacity-80" : "");

/** One badge on the photo at most: "Épuisé" wins over the merchandising badge. Text + colour, never colour-only. */
function CardBadge({ product }: { product: ProductDTO }) {
  const t = useT();
  if (soldOutOf(product)) return <SoldOutChip className="absolute start-3 top-3" />;
  if (!product.badge) return null;
  return <span className="absolute start-3 top-3 rounded-md bg-secondary-fixed px-2 py-0.5 text-[11px] font-bold text-on-secondary-fixed">{t(product.badge)}</span>;
}

/**
 * Product card for tablets and desktops (768 px and up): rounded 4:3 photo with the badge, the name,
 * two lines of description, a gold price tag ("dès" when sized) and a round action. Sized dishes open
 * the options pop-up; single-price dishes add with a "+" that turns into a stepper.
 */
function FramedCard({ product, priority, sizes, className }: { product: ProductDTO; priority?: boolean; sizes: string; className?: string }) {
  const t = useT();
  const { price } = useFormat();
  const soldOut = soldOutOf(product);
  return (
    <article
      data-testid="product-card"
      className={cn(
        "group relative flex h-full w-full min-w-0 flex-col rounded-3xl bg-surface-container-lowest p-2 ring-1 ring-outline-variant/60 shadow-card transition-[transform,box-shadow] duration-500 ease-out hover:-translate-y-1 hover:shadow-float motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        className,
      )}
    >
      <div className="relative aspect-[4/3] overflow-hidden rounded-[18px] bg-surface-container">
        <ProductImage product={product} sizes={sizes} imgClassName={cn("transition-transform duration-700 ease-out group-hover:scale-[1.06] motion-reduce:transition-none", dim(soldOut))} priority={priority} />
        <CardBadge product={product} />
      </div>
      <div className="grid gap-1.5 px-2.5 pt-4">
        <h3 className="min-h-[1.375em] min-w-0 text-body-lg font-bold leading-snug text-on-surface">
          <Link href={href(product)} className="block truncate after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-primary-container">
            {product.name}
          </Link>
        </h3>
        <p className="line-clamp-2 min-h-[2.9em] text-body-sm text-on-surface-variant">{product.description}</p>
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-2.5 pb-2.5 pt-4">
        <p className="flex min-w-0 items-center gap-1.5" data-testid="product-price">
          {product.sizes.length > 0 && <small className="text-label-md font-semibold text-on-surface-variant">{t("dès")}</small>}
          <span className="whitespace-nowrap rounded-[10px] bg-secondary-container px-2.5 py-1.5 text-[16px] font-bold leading-none text-on-secondary-fixed tabular">{price(product.price)}</span>
        </p>
        <CardAction product={product} />
      </div>
    </article>
  );
}

/** Home page card (4-up grids). */
export function FeatureCard({ product, priority }: { product: ProductDTO; priority?: boolean }) {
  return <FramedCard product={product} priority={priority} sizes="(min-width:1024px) 300px, (min-width:640px) 45vw, 90vw" />;
}

/** Catalogue card (3-up grid). */
export function CatalogCard({ product, priority }: { product: ProductDTO; priority?: boolean }) {
  return <FramedCard product={product} priority={priority} sizes="(min-width:1024px) 420px, (min-width:768px) 50vw, 100vw" />;
}

/** Mobile 2-up compact card. */
export function CompactCard({ product, priority, className }: { product: ProductDTO; priority?: boolean; className?: string }) {
  const t = useT();
  // The short name is French only: in Arabic the (translated) full name is used.
  const title = useLocale() === "ar" ? product.name : product.shortName || product.name;
  const { currency } = useFormat();
  const soldOut = soldOutOf(product);
  return (
    <article data-testid="product-card" className={cn("@container group relative flex min-w-0 flex-col rounded-[20px] bg-surface-container-lowest p-2.5 shadow-soft", className)}>
      <div className="mb-1.5 flex min-w-0 items-center justify-between gap-1">
        <div className="min-w-0 flex-1">
          <h3 className="text-label-lg font-bold text-on-surface">
            <Link href={href(product)} className="-my-2 block truncate py-2 after:absolute after:inset-0 after:rounded-[20px]">
              {title}
            </Link>
          </h3>
          {product.locality && (
            <div className="flex min-w-0 items-center gap-1 text-label-md">
              <Icon name="location_on" size={14} className="text-secondary" />
              <span className="truncate text-[11px] font-normal text-on-surface-variant">{product.locality}</span>
            </div>
          )}
        </div>
        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-container-low text-on-surface-variant">
          <Icon name="arrow_forward" size={16} className="icon-directional" />
        </span>
      </div>
      <div className="relative mb-2.5 h-32 overflow-hidden rounded-2xl min-[500px]:aspect-[4/3] min-[500px]:h-auto">
        <ProductImage product={product} sizes="(min-width:500px) 33vw, 50vw" imgClassName={cn("transition-transform duration-300 group-hover:scale-105", dim(soldOut))} priority={priority} />
        {soldOut && <SoldOutChip className="absolute start-2 top-2" />}
      </div>
      <div className="mt-auto flex items-end justify-between gap-2 pt-1">
        <div className="flex min-w-0 flex-col">
          <span className="text-[10px] font-bold uppercase leading-4 tracking-wider text-on-surface-variant">{product.sizes.length > 0 ? t("dès") : t("Prix")}</span>
          <span className="truncate whitespace-nowrap text-[15px] font-bold leading-5 text-primary @[10.5rem]:text-[16px]" data-testid="product-price">
            {formatNumber(product.price)} <span className="text-[11px] font-semibold text-on-surface-variant">{currency}</span>
          </span>
        </div>
        <AddToCartButton product={product} size="xs" shape="pill" collapse />
      </div>
    </article>
  );
}

/** The grid every product list uses: 2 columns on phones, 3 compact cards from 500 px so they never stretch wide, 2 framed cards on tablets, 3 on desktop. */
export const PRODUCT_GRID = "grid grid-cols-2 gap-3 min-[500px]:grid-cols-3 md:grid-cols-2 md:gap-6 lg:grid-cols-3";

/** One card, two layouts: compact below 768 px, framed from there up (only one is displayed). */
export function ProductCard({ product, priority }: { product: ProductDTO; priority?: boolean }) {
  return (
    <>
      <CompactCard product={product} priority={priority} className="md:hidden" />
      <FramedCard
        product={product}
        priority={priority}
        sizes="(min-width:1024px) 420px, (min-width:768px) 50vw, 100vw"
        className="hidden md:flex"
      />
    </>
  );
}

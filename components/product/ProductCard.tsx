import Link from "next/link";
import type { ProductDTO } from "@/lib/contracts/catalogue";
import { cn } from "@/lib/cn";
import { formatNumber, formatPrice } from "@/lib/format";
import { Icon } from "@/components/ui/Icon";
import { AddToCartButton, FavoriteButton } from "./ProductActions";
import { ProductImage } from "./ProductImage";

const href = (p: ProductDTO) => `/menu/${p.slug}`;
const soldOutOf = (p: ProductDTO) => p.availability !== "available";

/** "Épuisé" chip shown on the photo. Text + colour: status is never colour-only. */
function SoldOutChip({ className }: { className?: string }) {
  return (
    <span className={cn("rounded-md bg-tertiary-fixed px-2 py-0.5 text-[11px] font-bold text-on-tertiary-fixed-variant", className)}>Épuisé</span>
  );
}

const dim = (soldOut: boolean) => (soldOut ? "grayscale-[0.6] opacity-80" : "");

/** One badge on the photo at most: "Épuisé" wins over the merchandising badge. Text + colour, never colour-only. */
function CardBadge({ product }: { product: ProductDTO }) {
  if (soldOutOf(product)) return <SoldOutChip className="absolute left-3 top-3" />;
  if (!product.badge) return null;
  return (
    <span className="absolute left-3 top-3 rounded-md bg-secondary-fixed px-2 py-0.5 text-[11px] font-bold text-on-secondary-fixed">{product.badge}</span>
  );
}

/**
 * Desktop product card (home 4-up, catalogue 3-up, favourites): a hairline frame holding the photo, the
 * name and price, one line of description and a full-width add button. Tags, pairing, origin and prep
 * time live on the product page.
 */
function FramedCard({ product, priority, aspect, sizes }: { product: ProductDTO; priority?: boolean; aspect: string; sizes: string }) {
  const soldOut = soldOutOf(product);
  return (
    <article
      data-testid="product-card"
      className="group relative flex h-full flex-col rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-2 transition-colors duration-200 hover:border-outline"
    >
      <div className={cn("relative overflow-hidden rounded-xl bg-surface-container", aspect)}>
        <ProductImage
          product={product}
          sizes={sizes}
          imgClassName={cn("transition-transform duration-500 ease-out group-hover:scale-[1.03]", dim(soldOut))}
          priority={priority}
        />
        <CardBadge product={product} />
        <FavoriteButton product={product} className="absolute right-3 top-3" size={32} />
      </div>
      <div className="flex flex-1 flex-col px-2 pb-2 pt-3.5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 text-[15px] font-semibold leading-snug text-on-surface">
            <Link
              href={href(product)}
              className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-primary-container"
            >
              {product.name}
            </Link>
          </h3>
          <span className="shrink-0 whitespace-nowrap pt-px text-[15px] font-bold text-on-surface tabular" data-testid="product-price">
            {formatPrice(product.price)}
          </span>
        </div>
        <p className="mt-1 line-clamp-1 text-body-sm text-on-surface-variant">{product.description}</p>
        <div className="mt-auto pt-4">
          <AddToCartButton product={product} size="md" tone="solid" icon="shopping_bag" className="w-full" />
        </div>
      </div>
    </article>
  );
}

/** Home page desktop card (4-up grids). */
export function FeatureCard({ product, priority }: { product: ProductDTO; priority?: boolean }) {
  return <FramedCard product={product} priority={priority} aspect="aspect-[4/3]" sizes="(min-width:1024px) 300px, (min-width:640px) 45vw, 90vw" />;
}

/** Catalogue desktop card (3-up grid). */
export function CatalogCard({ product, priority }: { product: ProductDTO; priority?: boolean }) {
  return <FramedCard product={product} priority={priority} aspect="aspect-[16/10]" sizes="(min-width:1024px) 420px, (min-width:768px) 50vw, 100vw" />;
}

/** Mobile 2-up compact card (home-page-mobile / all-products-mobile). */
export function CompactCard({ product, priority, variant = "home" }: { product: ProductDTO; priority?: boolean; variant?: "home" | "menu" }) {
  const soldOut = soldOutOf(product);
  return (
    <article
      data-testid="product-card"
      className="group relative flex min-w-0 flex-col rounded-[20px] bg-surface-container-lowest p-2.5 shadow-soft"
    >
      <div className="mb-1.5 flex min-w-0 items-center justify-between gap-1">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-label-lg font-bold text-on-surface">
            <Link href={href(product)} className="after:absolute after:inset-0 after:rounded-[20px]">
              {product.shortName}
            </Link>
          </h3>
          <div className="flex min-w-0 items-center gap-1 text-label-md">
            {variant === "home" ? (
              <>
                <Icon name="location_on" size={14} className="text-secondary" />
                <span className="truncate text-[11px] font-normal text-on-surface-variant">{product.locality}</span>
              </>
            ) : (
              <>
                <Icon name="schedule" size={14} className="text-secondary" />
                <span className="font-bold text-on-surface">{product.prepMinutes} min</span>
              </>
            )}
          </div>
          {variant === "menu" && (
            <div className="mt-0.5 flex items-center gap-0.5 truncate text-[11px] text-on-surface-variant">
              <Icon name="location_on" size={13} className="text-outline" />
              {product.locality}
            </div>
          )}
        </div>
        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-container-low text-on-surface-variant">
          <Icon name="arrow_forward" size={16} />
        </span>
      </div>
      <div className="relative mb-2 h-32 overflow-hidden rounded-2xl">
        <ProductImage
          product={product}
          sizes="50vw"
          imgClassName={cn("transition-transform duration-300 group-hover:scale-105", dim(soldOut))}
          priority={priority}
        />
        {soldOut && <SoldOutChip className="absolute left-2 top-2" />}
        <FavoriteButton product={product} className="absolute right-2 top-2" />
      </div>
      <div className="mt-auto flex flex-wrap items-end justify-between gap-x-1 gap-y-2 pt-1">
        <div className="flex min-w-0 flex-col">
          <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">Prix</span>
          <span className="whitespace-nowrap text-[15px] font-bold leading-tight text-primary xs:text-[17px]" data-testid="product-price">
            {formatNumber(product.price)} <span className="text-[11px] font-semibold text-on-surface-variant">DA</span>
          </span>
        </div>
        <AddToCartButton product={product} size="xs" shape="pill" />
      </div>
    </article>
  );
}

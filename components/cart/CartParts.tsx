"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import type { QuoteDTO, QuoteLineDTO } from "@/lib/contracts/orders";
import { formatNumber, formatPrice } from "@/lib/format";
import { removeFromCart, setCartQuantity, MAX_QUANTITY } from "@/lib/store/actions";
import type { CartLine } from "@/lib/store/hooks";
import { Icon } from "@/components/ui/Icon";
import { QuantitySelector } from "@/components/ui/QuantitySelector";
import { Skeleton } from "@/components/ui/States";
import { toast } from "@/components/ui/Toast";
import { ProductImage } from "@/components/product/ProductImage";

function remove(line: CartLine) {
  removeFromCart(line.product.slug);
  toast({ title: "Article retiré", description: line.product.name, icon: "delete", tone: "info" });
}

/** Why a line cannot be ordered right now (null = fine). Server status wins; the catalogue flag covers the gap before the first quote. */
export function lineProblem(line: CartLine, quoteLine?: QuoteLineDTO): string | null {
  if (quoteLine && quoteLine.status !== "ok") return quoteLine.status === "sold_out_today" ? "Épuisé aujourd'hui" : "N'est plus à la carte";
  if (!quoteLine && line.product.availability !== "available") return "Épuisé aujourd'hui";
  return null;
}

function LineTotal({ quoteLine, pending }: { quoteLine?: QuoteLineDTO; pending: boolean }) {
  if (!quoteLine) return <Skeleton className="h-5 w-16" />;
  return (
    <span className={cn("whitespace-nowrap transition-opacity", pending && "opacity-60")} data-testid="line-total">
      {formatPrice(quoteLine.lineTotal)}
    </span>
  );
}

/** Editable cart line. `compact` = checkout-mobile row, default = desktop card. Amounts are the server's (`quoteLine`). */
export function CartLineRow({ line, quoteLine, pending = false, compact }: { line: CartLine; quoteLine?: QuoteLineDTO; pending?: boolean; compact?: boolean }) {
  const { product, quantity } = line;
  const onQty = (q: number) => (q < 1 ? remove(line) : setCartQuantity(product.slug, q));
  const problem = lineProblem(line, quoteLine);

  if (compact) {
    return (
      <div data-testid="cart-line" className={cn("flex items-center gap-3 rounded-2xl bg-surface-container-lowest p-3 shadow-card", problem && "ring-1 ring-tertiary-container/40")}>
        <Link href={`/menu/${product.slug}`} aria-label={product.name} className="relative size-16 shrink-0 overflow-hidden rounded-xl">
          <ProductImage product={product} sizes="64px" imgClassName={problem ? "grayscale-[0.6]" : undefined} />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-label-lg text-on-surface">{product.name}</p>
          <div className="text-label-md font-bold text-primary">
            <LineTotal quoteLine={quoteLine} pending={pending} />
          </div>
          {problem ? (
            <p className="flex items-center gap-1 text-[11px] font-bold text-tertiary">
              <Icon name="block" size={13} /> {problem}
            </p>
          ) : (
            <p className="truncate text-[11px] tracking-wide text-on-surface-variant">{product.pairing}</p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {problem ? (
            <button type="button" onClick={() => remove(line)} aria-label={`Retirer ${product.name} du panier`} className="flex h-9 items-center gap-1 rounded-full bg-tertiary-fixed px-3 text-label-md font-bold text-on-tertiary-fixed-variant">
              <Icon name="delete" size={16} /> Retirer
            </button>
          ) : (
            <QuantitySelector value={quantity} onChange={onQty} min={0} max={MAX_QUANTITY} size="sm" label={`Quantité de ${product.name}`} />
          )}
        </div>
      </div>
    );
  }

  return (
    <div data-testid="cart-line" className={cn("flex gap-5 rounded-2xl bg-surface-container-lowest p-4 shadow-card", problem && "ring-1 ring-tertiary-container/40")}>
      <Link href={`/menu/${product.slug}`} aria-label={product.name} className="relative aspect-[4/3] w-36 shrink-0 overflow-hidden rounded-xl">
        <ProductImage product={product} sizes="144px" imgClassName={cn("transition-transform duration-500 hover:scale-105", problem && "grayscale-[0.6]")} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <span className="text-label-sm uppercase tracking-wider text-secondary">{product.origin}</span>
            <Link href={`/menu/${product.slug}`} className="block text-headline-sm text-primary hover:text-primary-container">
              {product.name}
            </Link>
            <p className="text-body-sm text-on-surface-variant">
              {formatPrice(quoteLine?.unitPrice ?? product.price)} / {product.unit ?? "portion"} · {product.pairing}
            </p>
          </div>
          <span className="text-headline-sm font-bold text-primary">
            <LineTotal quoteLine={quoteLine} pending={pending} />
          </span>
        </div>
        {problem && (
          <p role="status" className="flex items-center gap-1.5 text-label-md font-bold text-tertiary">
            <Icon name="block" size={16} /> {problem}. Retirez ce plat pour pouvoir commander.
          </p>
        )}
        <div className="flex items-center justify-between gap-3">
          {problem ? <span /> : <QuantitySelector value={quantity} onChange={onQty} min={0} max={MAX_QUANTITY} label={`Quantité de ${product.name}`} />}
          <button
            type="button"
            onClick={() => remove(line)}
            aria-label={`Retirer ${product.name} du panier`}
            className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-label-md text-on-surface-variant transition-colors hover:bg-error-container/50 hover:text-error"
          >
            <Icon name="delete" size={18} /> Retirer
          </button>
        </div>
      </div>
    </div>
  );
}

/** Progress towards free delivery. Threshold from the settings, subtotal from the server quote (estimate while pending). */
export function FreeDeliveryMeter({ subtotal, threshold, estimated }: { subtotal: number; threshold: number; estimated?: boolean }) {
  if (threshold <= 0) return null;
  const left = threshold - subtotal;
  const pct = Math.max(0, Math.min(100, (subtotal / threshold) * 100));
  return (
    <div className="rounded-xl bg-surface-container-low p-3.5" data-testid="free-delivery">
      <p className="mb-2 flex items-center gap-2 text-label-md text-on-surface">
        <Icon name={left > 0 ? "local_shipping" : "check_circle"} size={18} className="text-primary" />
        {left > 0 ? (
          <span>
            Plus que <strong className="text-primary">{formatPrice(left)}</strong> pour la livraison offerte{estimated && <span className="text-on-surface-variant"> (estimation)</span>}
          </span>
        ) : (
          <span>Livraison offerte sur votre commande</span>
        )}
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-container-high">
        <motion.div className="h-full w-full rounded-full bg-secondary-container" initial={false} animate={{ x: `${pct - 100}%` }} transition={{ type: "spring", stiffness: 140, damping: 22 }} />
      </div>
    </div>
  );
}

interface TotalsProps {
  quote: QuoteDTO | null;
  pending: boolean;
  count: number;
  /** Sum of DTO unit prices, shown ONLY as a labelled estimate before the first server answer. */
  estimate: number;
  /** What to say while the delivery fee is unknown. */
  feeHint?: string;
  className?: string;
}

/** Totals block (checkout-desktop "Sous-total plats / Frais de livraison / Total Net"): every figure comes from the server quote. */
export function TotalsBlock({ quote, pending, count, estimate, feeHint = "Calculés à l'étape suivante", className }: TotalsProps) {
  const dim = pending && quote ? "opacity-60" : "";
  const feeKnown = quote?.deliveryFee !== null && quote?.deliveryFee !== undefined;
  return (
    <div className={cn("space-y-3 rounded-xl border border-outline-variant/30 bg-surface-container-low/60 p-4", className)} aria-busy={pending || undefined}>
      <div className="flex items-center justify-between text-body-md">
        <span className="text-on-surface-variant">
          Sous-total plats <span className="text-body-sm">({count} article{count > 1 ? "s" : ""})</span>
        </span>
        {quote ? (
          <span className={cn("font-bold text-on-surface transition-opacity", dim)} data-testid="subtotal">
            {formatPrice(quote.subtotal)}
          </span>
        ) : (
          <span className="font-semibold text-on-surface-variant" title="Estimation avant le calcul du serveur">
            ≈ {formatPrice(estimate)}
          </span>
        )}
      </div>
      {quote && quote.discount > 0 && (
        <div className={cn("flex items-center justify-between text-body-md transition-opacity", dim)}>
          <span className="flex items-center gap-1.5 text-on-surface-variant">
            <Icon name="redeem" size={16} className="text-secondary" /> Code {quote.promo?.code}
          </span>
          <span className="font-bold text-primary-container" data-testid="discount">
            − {formatPrice(quote.discount)}
          </span>
        </div>
      )}
      <div className="flex items-center justify-between text-body-md">
        <span className="text-on-surface-variant">Frais de livraison</span>
        {!quote ? (
          <Skeleton className="h-5 w-14" />
        ) : !feeKnown ? (
          <span className="text-body-sm text-on-surface-variant">{feeHint}</span>
        ) : quote.deliveryFee === 0 ? (
          <span className={cn("text-label-md font-bold text-primary-container transition-opacity", dim)} data-testid="delivery-fee">
            OFFERTE
          </span>
        ) : (
          <span className={cn("font-bold text-on-surface transition-opacity", dim)} data-testid="delivery-fee">
            {formatPrice(quote.deliveryFee ?? 0)}
          </span>
        )}
      </div>
      <div className="flex items-center justify-between text-body-md">
        <span className="text-on-surface-variant">Emballage isotherme thermorégulé</span>
        <span className="text-label-md font-bold text-primary-container">Inclus</span>
      </div>
      <div className="flex items-end justify-between gap-3 border-t border-outline-variant/30 pt-4">
        <div>
          <p className="text-headline-sm font-semibold text-primary">{quote && !feeKnown ? "Total avant livraison" : "Total net à régler"}</p>
          <p className="text-label-sm uppercase tracking-wide text-secondary">En espèces au livreur</p>
        </div>
        {quote ? (
          <p className={cn("whitespace-nowrap text-[34px] font-bold leading-none tracking-tight text-primary transition-opacity", dim)} data-testid="total">
            {formatNumber(quote.total)} <span className="text-headline-sm">DA</span>
          </p>
        ) : (
          <Skeleton className="h-9 w-28" />
        )}
      </div>
    </div>
  );
}

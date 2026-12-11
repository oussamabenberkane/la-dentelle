"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";
import type { QuoteDTO, QuoteLineDTO } from "@/lib/contracts/orders";
import { useFormat, useT } from "@/lib/i18n/client";
import { removeFromCart, setCartQuantity, MAX_QUANTITY } from "@/lib/store/actions";
import type { CartLine } from "@/lib/store/hooks";
import { Icon } from "@/components/ui/Icon";
import { QuantitySelector } from "@/components/ui/QuantitySelector";
import { Skeleton } from "@/components/ui/States";
import { ProductImage } from "@/components/product/ProductImage";

/** Why a line cannot be ordered right now (null = fine). Server status wins; the catalogue flag covers the gap before the first quote. */
export function lineProblem(line: CartLine, quoteLine?: QuoteLineDTO): string | null {
  if (quoteLine && quoteLine.status !== "ok") return quoteLine.status === "sold_out_today" ? "Épuisé aujourd'hui" : "N'est plus à la carte";
  if (!quoteLine && line.product.availability !== "available") return "Épuisé aujourd'hui";
  return null;
}

/** Editable cart line. Amounts are the server's (`quoteLine`). */
export function CartLineRow({ line, quoteLine, pending = false }: { line: CartLine; quoteLine?: QuoteLineDTO; pending?: boolean }) {
  const t = useT();
  const { price } = useFormat();
  const { product, quantity } = line;
  const onQty = (q: number) => (q < 1 ? removeFromCart(line.key) : setCartQuantity(line.key, q));
  const problem = lineProblem(line, quoteLine);

  return (
    <div data-testid="cart-line" className={cn("flex items-center gap-3 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-2.5", problem && "border-tertiary-container/60")}>
      <Link href={`/menu/${product.slug}`} aria-label={line.name} className="relative size-16 shrink-0 overflow-hidden rounded-xl">
        <ProductImage product={product} sizes="64px" imgClassName={problem ? "grayscale" : undefined} />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-label-lg text-on-surface">{line.name}</p>
        {problem ? (
          <p role="status" className="text-label-md font-bold text-tertiary">
            {t(problem)}
          </p>
        ) : quoteLine ? (
          <p className={cn("whitespace-nowrap text-label-lg font-bold text-primary", pending && "opacity-60")} data-testid="line-total">
            {price(quoteLine.lineTotal)}
          </p>
        ) : (
          <Skeleton className="mt-1 h-4 w-16" />
        )}
      </div>
      {problem ? (
        <button
          type="button"
          onClick={() => removeFromCart(line.key)}
          aria-label={t("Retirer {name} du panier", { name: line.name })}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant"
        >
          <Icon name="delete" size={20} />
        </button>
      ) : (
        <QuantitySelector value={quantity} onChange={onQty} min={0} max={MAX_QUANTITY} size="sm" label={t("Quantité de {name}", { name: line.name })} />
      )}
    </div>
  );
}

interface TotalsProps {
  quote: QuoteDTO | null;
  pending: boolean;
  /** Sum of DTO unit prices, shown ONLY as an estimate before the first server answer. */
  estimate: number;
  className?: string;
}

/** Subtotal, delivery, total: every figure comes from the server quote. */
export function TotalsBlock({ quote, pending, estimate, className }: TotalsProps) {
  const t = useT();
  const { price } = useFormat();
  const dim = pending && quote ? "opacity-60" : "";
  return (
    <dl className={cn("space-y-2 text-body-md", dim, className)} aria-busy={pending || undefined}>
      <div className="flex items-center justify-between">
        <dt className="text-on-surface-variant">{t("Sous-total")}</dt>
        <dd className="font-semibold text-on-surface" data-testid="subtotal">
          {quote ? price(quote.subtotal) : `≈ ${price(estimate)}`}
        </dd>
      </div>
      <div className="flex items-center justify-between">
        <dt className="text-on-surface-variant">{t("Livraison")}</dt>
        <dd className="font-semibold text-on-surface" data-testid="delivery-fee">
          {!quote ? <Skeleton className="h-5 w-14" /> : quote.deliveryFee === 0 ? t("Gratuite") : price(quote.deliveryFee)}
        </dd>
      </div>
      <div className="flex items-center justify-between border-t border-outline-variant/50 pt-3 text-[18px] font-bold text-primary">
        <dt>{t("Total")}</dt>
        <dd className="whitespace-nowrap" data-testid="total">
          {quote ? price(quote.total) : <Skeleton className="h-6 w-20" />}
        </dd>
      </div>
    </dl>
  );
}

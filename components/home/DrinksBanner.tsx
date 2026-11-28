"use client";

import type { ProductDTO } from "@/lib/contracts/catalogue";
import { formatPrice } from "@/lib/format";
import { Icon } from "@/components/ui/Icon";
import { isSoldOut, useAddToCart } from "@/components/product/ProductActions";

/** Drinks strip (home-page-desktop #boissons): the two most popular drinks of the catalogue, one tap to add. */
export function DrinksBanner({ title, drinks }: { title: string; drinks: ProductDTO[] }) {
  const add = useAddToCart();
  if (drinks.length === 0) return null;
  return (
    <section id="boissons" className="rounded-3xl border border-outline-variant/30 bg-surface-container-low p-6 sm:p-8">
      <div className="flex flex-col items-center justify-between gap-6 lg:flex-row">
        <div className="space-y-2 text-center lg:text-left">
          <span className="rounded-full bg-secondary-container px-2.5 py-0.5 text-xs font-extrabold uppercase text-on-secondary-fixed">
            Rafraîchissements du Terroir
          </span>
          <h2 className="pt-1 text-xl font-extrabold text-primary sm:text-2xl">{title}</h2>
          <p className="max-w-xl text-sm text-on-surface-variant">
            Citronnade traditionnelle, thé à la menthe douce et boissons du terroir, préparés à la commande pour accompagner votre table.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-3">
          {drinks.slice(0, 2).map((d, i) => {
            const out = isSoldOut(d);
            return (
              <button
                key={d.slug}
                type="button"
                disabled={out}
                onClick={() => add(d)}
                className={
                  out
                    ? "flex cursor-not-allowed items-center gap-2 rounded-xl bg-surface-container-high px-4 py-2.5 text-sm font-bold text-on-surface-variant"
                    : i === 0
                      ? "flex items-center gap-2 rounded-xl border border-outline-variant/40 bg-white px-4 py-2.5 text-sm font-bold text-primary shadow-sm transition hover:border-primary active:scale-95"
                      : "flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-primary-container active:scale-95"
                }
              >
                <Icon name={d.icon ?? (i === 0 ? "local_drink" : "emoji_food_beverage")} size={18} />
                <span>{out ? `${d.shortName} (épuisé)` : `${d.shortName} (${formatPrice(d.price)})`}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

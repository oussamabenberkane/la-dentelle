"use client";

import Link from "next/link";
import type { ProductDTO } from "@/lib/contracts/catalogue";
import { useFormat, useLocale, useT } from "@/lib/i18n/client";
import { Icon } from "@/components/ui/Icon";
import { isSoldOut, useAddToCart } from "@/components/product/ProductActions";

/** Drinks strip: the two most popular drinks of the catalogue, one tap to add. */
export function DrinksBanner({ title, drinks }: { title: string; drinks: ProductDTO[] }) {
  const t = useT();
  const { price } = useFormat();
  const ar = useLocale() === "ar";
  const add = useAddToCart();
  if (drinks.length === 0) return null;
  return (
    <section id="boissons" className="scroll-mt-40 rounded-2xl border border-outline-variant/70 bg-surface-container-low p-6 sm:p-8">
      <div className="flex flex-col items-center justify-between gap-6 lg:flex-row">
        <div className="space-y-2 text-center lg:text-start">
          <h2 className="text-[24px] font-bold tracking-[-0.015em] text-on-surface">{title}</h2>
          <p className="max-w-xl text-body-md text-on-surface-variant">
            {t("Citronnade traditionnelle, thé à la menthe douce et boissons du terroir, préparés à la commande pour accompagner votre table.")}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-3">
          {drinks.slice(0, 2).map((d, i) => {
            const out = isSoldOut(d);
            const name = ar ? d.name : d.shortName || d.name;
            // Drinks sold in sizes need the product page to pick one.
            const needsPage = d.sizes.length > 0;
            const label = out ? `${name} (${t("épuisé")})` : `${name} (${needsPage ? `${t("dès")} ` : ""}${price(d.price)})`;
            const cls = out
              ? "flex h-11 cursor-not-allowed items-center gap-2 rounded-xl bg-surface-container-high px-4 text-label-lg text-on-surface-variant"
              : i === 0
                ? "flex h-11 items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-4 text-label-lg text-on-surface transition-[border-color,transform] hover:border-outline active:scale-95"
                : "flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-label-lg text-on-primary transition-[background-color,transform] hover:bg-primary-container active:scale-95";
            const icon = <Icon name={d.icon ?? (i === 0 ? "local_drink" : "emoji_food_beverage")} size={18} />;
            return needsPage && !out ? (
              <Link key={d.slug} href={`/menu/${d.slug}`} className={cls}>
                {icon}
                <span>{label}</span>
              </Link>
            ) : (
              <button key={d.slug} type="button" disabled={out} onClick={() => add(d)} className={cls}>
                {icon}
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

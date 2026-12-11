import Link from "next/link";
import { getLocale, getT } from "@/lib/i18n/server";
import { getCatalogue } from "@/lib/server/catalogue/queries";
import { getHomeContent } from "@/lib/server/content/queries";
import { localizeCatalogue, localizeHome } from "@/lib/storefront/localize";
import { Hero } from "@/components/home/Hero";
import { PageTransition } from "@/components/layout/PageTransition";
import { PRODUCT_CONTAINER, PRODUCT_GRID } from "@/components/product/grid";
import { ProductCard } from "@/components/product/ProductCard";
import { Icon } from "@/components/ui/Icon";

export default async function HomePage() {
  // All cached reads: the home page stays in the static shell and refreshes when the back office edits it.
  const [rawContent, rawCatalogue, locale, t] = await Promise.all([getHomeContent(), getCatalogue(), getLocale(), getT()]);
  const content = localizeHome(rawContent, locale);
  const bySlug = new Map(localizeCatalogue(rawCatalogue, locale).products.map((p) => [p.slug, p]));
  const sections = content.sections
    .filter((s) => s.active)
    .map((s) => ({ ...s, products: s.productSlugs.flatMap((slug) => bySlug.get(slug) ?? []) }))
    .filter((s) => s.products.length > 0);

  return (
    <PageTransition>
      <Hero slides={content.heroSlides.filter((s) => s.active)} />
      <div className={`${PRODUCT_CONTAINER} space-y-10 pb-20 pt-8 md:space-y-14 md:pt-4`}>
        {sections.map((s, si) => (
          <section key={s.key} id={s.key} aria-labelledby={`${s.key}-title`} className="scroll-mt-24">
            <div className="mb-3 flex items-center justify-between gap-4 md:mb-5">
              <h2 id={`${s.key}-title`} className="text-[18px] font-bold text-on-surface md:text-[22px]">
                {s.title}
              </h2>
              <Link href={s.aside?.href ?? "/menu"} className="flex min-h-10 shrink-0 items-center gap-0.5 text-label-lg text-primary hover:underline">
                {t("Voir tout")} <Icon name="chevron_right" size={18} />
              </Link>
            </div>
            <div className={PRODUCT_GRID}>
              {s.products.map((p, i) => (
                <ProductCard key={p.slug} product={p} priority={si === 0 && i < 3} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </PageTransition>
  );
}

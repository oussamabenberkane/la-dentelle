import { getLocale } from "@/lib/i18n/server";
import { getCatalogue } from "@/lib/server/catalogue/queries";
import { getHomeContent } from "@/lib/server/content/queries";
import { localizeCatalogue, localizeHome } from "@/lib/storefront/localize";
import { homeSectionMenuHref } from "@/lib/storefront/home-section-link";
import { HomeHero } from "@/components/home/HomeHero";
import { ProductCarousel } from "@/components/home/ProductCarousel";
import { PageTransition } from "@/components/layout/PageTransition";
import { PRODUCT_CONTAINER } from "@/components/product/grid";

export default async function HomePage() {
  // All cached reads: the home page stays in the static shell and refreshes when the back office edits it.
  const [rawContent, rawCatalogue, locale] = await Promise.all([getHomeContent(), getCatalogue(), getLocale()]);
  const content = localizeHome(rawContent, locale);
  const catalogue = localizeCatalogue(rawCatalogue, locale);
  const bySlug = new Map(catalogue.products.map((p) => [p.slug, p]));
  const sections = content.sections
    .filter((s) => s.active)
    .map((s) => ({ ...s, products: s.productSlugs.flatMap((slug) => bySlug.get(slug) ?? []) }))
    .filter((s) => s.products.length > 0);

  return (
    <PageTransition>
      <HomeHero />
      <div className="home-carousel-surface">
        <div className={`${PRODUCT_CONTAINER} space-y-10 pb-20 pt-8 md:space-y-14 md:pt-10`}>
          {sections.map((s, si) => (
            <ProductCarousel
              key={s.key}
              id={s.key}
              title={s.title}
              href={homeSectionMenuHref(s, s.products, catalogue.categories)}
              products={s.products}
              priority={si === 0}
            />
          ))}
        </div>
      </div>
    </PageTransition>
  );
}

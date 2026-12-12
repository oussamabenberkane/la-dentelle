import Link from "next/link";
import type { CatalogueDTO, ProductDTO } from "@/lib/contracts/catalogue";
import type { HomeContentDTO } from "@/lib/contracts/content";
import { getLocale, getT } from "@/lib/i18n/server";
import { getCatalogue } from "@/lib/server/catalogue/queries";
import { getHomeContent } from "@/lib/server/content/queries";
import { getStorefrontSettings } from "@/lib/server/settings/queries";
import { localizeCatalogue, localizeHome } from "@/lib/storefront/localize";
import { homeSectionMenuHref } from "@/lib/storefront/home-section-link";
import { Icon } from "@/components/ui/Icon";
import { FeatureCard } from "@/components/product/ProductCard";
import { HomeHero } from "@/components/home/HomeHero";
import { CategoryBar } from "@/components/home/CategoryBar";
import { DrinksBanner } from "@/components/home/DrinksBanner";
import { MobileHome } from "@/components/home/MobileHome";
import { PageTransition } from "@/components/layout/PageTransition";

async function DesktopHome({ content, catalogue }: { content: HomeContentDTO; catalogue: CatalogueDTO }) {
  const t = await getT();
  const bySlug = new Map(catalogue.products.map((p) => [p.slug, p]));
  const sections = content.sections
    .filter((s) => s.active)
    .map((s) => ({ ...s, products: s.productSlugs.flatMap((slug) => bySlug.get(slug) ?? []) }))
    .filter((s) => s.products.length > 0);
  const ribbon = content.ribbon?.active ? content.ribbon : null;
  const drinkCategory = catalogue.categories.find((c) => c.id === "boissons");
  const drinks: ProductDTO[] = drinkCategory
    ? catalogue.products.filter((p) => p.category === drinkCategory.id).sort((a, b) => b.popularity - a.popularity)
    : [];

  return (
    <div className="hidden md:block" data-testid="home-desktop">
      {ribbon && (
        <div className="border-b border-outline-variant/60 bg-surface-container-low">
          <p className="mx-auto flex max-w-7xl items-center justify-center gap-2.5 px-6 py-2.5 text-center text-body-sm text-on-surface lg:px-8">
            {ribbon.tag && <span className="rounded-md bg-secondary-fixed px-2 py-0.5 text-[11px] font-bold text-on-secondary-fixed">{ribbon.tag}</span>}
            <span>{ribbon.text}</span>
          </p>
        </div>
      )}
      <CategoryBar
        items={[
          ...sections.map((s) => ({ id: s.key, label: s.kicker.label, icon: s.meta?.icon })),
          ...(drinks.length ? [{ id: "boissons", label: drinkCategory?.name ?? t("Boissons"), icon: drinkCategory?.icon }] : []),
        ]}
      />
      <div id="tous" className="mx-auto max-w-7xl scroll-mt-40 space-y-20 px-6 pb-24 pt-12 lg:px-8">
        {sections.map((s, si) => (
          <section key={s.key} id={s.key} aria-labelledby={`${s.key}-title`} className="scroll-mt-40">
            <div className="mb-7 flex items-end justify-between gap-8 border-b border-outline-variant/60 pb-5">
              <div className="max-w-2xl">
                <h2 id={`${s.key}-title`} className="text-[28px] font-bold leading-tight tracking-[-0.02em] text-on-surface text-balance">
                  {s.title}
                </h2>
                <p className="mt-2 max-w-prose text-body-md text-on-surface-variant">
                  {s.text}
                  {s.meta && <span className="whitespace-nowrap"> {s.meta.text}.</span>}
                </p>
              </div>
              {s.aside &&
                (s.aside.href ? (
                  <Link
                    href={homeSectionMenuHref(s, s.products, catalogue.categories)}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1 text-label-lg text-primary underline-offset-4 hover:underline"
                  >
                    {s.aside.text} <Icon name="chevron_right" size={18} className="icon-directional" />
                  </Link>
                ) : (
                  <span className="shrink-0 pb-1 text-body-sm text-on-surface-variant">{s.aside.text}</span>
                ))}
            </div>
            <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
              {s.products.map((p, i) => (
                <FeatureCard key={p.slug} product={p} priority={si === 0 && i < 2} />
              ))}
            </div>
          </section>
        ))}
        <DrinksBanner title={drinkCategory?.name ?? t("Boissons")} drinks={drinks} />
      </div>
    </div>
  );
}

export default async function HomePage() {
  // All cached reads: the home page stays in the static shell and refreshes when the back office edits it.
  const [rawContent, rawCatalogue, settings, locale] = await Promise.all([getHomeContent(), getCatalogue(), getStorefrontSettings(), getLocale()]);
  const content = localizeHome(rawContent, locale);
  const catalogue = localizeCatalogue(rawCatalogue, locale);
  return (
    <PageTransition>
      <HomeHero />
      <DesktopHome content={content} catalogue={catalogue} />
      <MobileHome content={content} catalogue={catalogue} restaurant={settings.restaurant} />
    </PageTransition>
  );
}

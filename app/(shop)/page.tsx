import Link from "next/link";
import { cn } from "@/lib/cn";
import type { CatalogueDTO, ProductDTO } from "@/lib/contracts/catalogue";
import type { HomeContentDTO } from "@/lib/contracts/content";
import type { ZoneDTO } from "@/lib/contracts/settings";
import { getCatalogue } from "@/lib/server/catalogue/queries";
import { getHomeContent } from "@/lib/server/content/queries";
import { getStorefrontSettings } from "@/lib/server/settings/queries";
import { getZones } from "@/lib/server/zones/queries";
import { TONE_KICKER } from "@/lib/storefront/tones";
import { Icon } from "@/components/ui/Icon";
import { FeatureCard } from "@/components/product/ProductCard";
import { HeroCarousel } from "@/components/home/HeroCarousel";
import { CategoryBar } from "@/components/home/CategoryBar";
import { DeliveryEstimator } from "@/components/home/DeliveryEstimator";
import { DrinksBanner } from "@/components/home/DrinksBanner";
import { PromoShowcase } from "@/components/home/PromoShowcase";
import { MobileHome } from "@/components/home/MobileHome";
import { PageTransition } from "@/components/layout/PageTransition";

function DesktopHome({ content, catalogue, zones }: { content: HomeContentDTO; catalogue: CatalogueDTO; zones: ZoneDTO[] }) {
  const bySlug = new Map(catalogue.products.map((p) => [p.slug, p]));
  const sections = content.sections
    .filter((s) => s.active)
    .map((s) => ({ ...s, products: s.productSlugs.flatMap((slug) => bySlug.get(slug) ?? []) }))
    .filter((s) => s.products.length > 0);
  const slides = content.heroSlides.filter((s) => s.active);
  const ribbon = content.ribbon?.active ? content.ribbon : null;
  const drinkCategory = catalogue.categories.find((c) => c.id === "boissons");
  const drinks: ProductDTO[] = drinkCategory
    ? catalogue.products.filter((p) => p.category === drinkCategory.id).sort((a, b) => b.popularity - a.popularity)
    : [];

  return (
    <div className="hidden md:block" data-testid="home-desktop">
      {ribbon && (
        <div className="flex items-center justify-center gap-2 border-b border-primary/20 bg-primary-container px-4 py-2 text-center text-sm font-medium text-primary-fixed">
          {ribbon.tag && (
            <span className="rounded-full bg-secondary-container px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-on-secondary-fixed">{ribbon.tag}</span>
          )}
          <span>{ribbon.text}</span>
        </div>
      )}
      <HeroCarousel slides={slides} />
      <PromoShowcase className="mx-auto max-w-7xl px-6 pt-6 lg:px-8" />
      <CategoryBar
        items={[
          ...sections.map((s) => ({ id: s.key, label: s.kicker.label, icon: s.meta?.icon })),
          ...(drinks.length ? [{ id: "boissons", label: drinkCategory?.name ?? "Boissons", icon: drinkCategory?.icon }] : []),
        ]}
      />
      <div id="tous" className="mx-auto max-w-7xl scroll-mt-40 space-y-16 px-6 py-8 lg:px-8">
        {sections.map((s, si) => (
          <section key={s.key} id={s.key} aria-labelledby={`${s.key}-title`} className="scroll-mt-40 space-y-6 pt-4">
            <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
              <div className="max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider", TONE_KICKER[s.kicker.tone])}>{s.kicker.label}</span>
                  {s.meta && (
                    <span className="flex items-center gap-1 text-xs font-bold text-primary">
                      {s.meta.icon && <Icon name={s.meta.icon} size={15} />} {s.meta.text}
                    </span>
                  )}
                </div>
                <h2 id={`${s.key}-title`} className="mt-2 text-3xl font-extrabold leading-tight tracking-tight text-primary">
                  {s.title}
                </h2>
                <p className="mt-1.5 max-w-prose text-sm text-on-surface-variant">{s.text}</p>
              </div>
              {s.aside && (
                <div className="shrink-0">
                  {s.aside.href ? (
                    <Link href={s.aside.href} className="flex items-center gap-1 text-xs font-bold text-primary hover:underline">
                      {s.aside.text} <Icon name="chevron_right" size={15} />
                    </Link>
                  ) : (
                    <span className="text-xs font-semibold text-on-secondary-fixed-variant">{s.aside.text}</span>
                  )}
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
              {s.products.map((p, i) => (
                <FeatureCard key={p.slug} product={p} priority={si === 0 && i < 2} />
              ))}
            </div>
          </section>
        ))}
        <DrinksBanner title={drinkCategory?.name ?? "Boissons"} drinks={drinks} />
        <DeliveryEstimator zones={zones} />
      </div>
    </div>
  );
}

export default async function HomePage() {
  // All cached reads: the home page stays in the static shell and refreshes when the back office edits it.
  const [content, catalogue, zones, settings] = await Promise.all([getHomeContent(), getCatalogue(), getZones(), getStorefrontSettings()]);
  return (
    <PageTransition>
      <DesktopHome content={content} catalogue={catalogue} zones={zones} />
      <MobileHome content={content} catalogue={catalogue} restaurant={settings.restaurant} banner={<PromoShowcase className="mb-4" />} />
    </PageTransition>
  );
}

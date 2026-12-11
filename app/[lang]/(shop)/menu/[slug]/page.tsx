import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { suggestionsFor } from "@/lib/catalogue";
import { getFormat, getLocale, getT } from "@/lib/i18n/server";
import { getCatalogue, getProductBySlug, getProductSlugs } from "@/lib/server/catalogue/queries";
import { localizeCatalogue, localizeProduct } from "@/lib/storefront/localize";
import { PRODUCT_GRID } from "@/components/product/grid";
import { ProductCard } from "@/components/product/ProductCard";
import { ProductGallery } from "@/components/product/ProductGallery";
import { ProductPurchase } from "@/components/product/ProductPurchase";
import { PageTransition } from "@/components/layout/PageTransition";

export async function generateStaticParams() {
  return (await getProductSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/menu/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const [product, locale, t] = await Promise.all([getProductBySlug(slug), getLocale(), getT()]);
  if (!product) return { title: t("Plat introuvable") };
  return { title: localizeProduct(product, locale).name };
}

export default async function ProductPage({ params }: PageProps<"/[lang]/menu/[slug]">) {
  // Unknown, hidden or archived slug: `notFound()` must run BEFORE any <Suspense> boundary of this
  // page so the response has not started streaming yet and the status can still be 404.
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  // No <Suspense> + skeleton here: swapping a short skeleton for the full page moved the footer
  // (CLS 0.2 on desktop). Every read below is cached, and the known slugs are prerendered.
  return (
    <PageTransition>
      <ProductDetail slug={slug} />
    </PageTransition>
  );
}

async function ProductDetail({ slug }: { slug: string }) {
  const [raw, rawCatalogue, locale, t, format] = await Promise.all([getProductBySlug(slug), getCatalogue(), getLocale(), getT(), getFormat()]);
  if (!raw) notFound();
  const product = localizeProduct(raw, locale);
  const catalogue = localizeCatalogue(rawCatalogue, locale);
  const suggestions = suggestionsFor(product, catalogue.products, 3);
  const soldOut = product.availability !== "available";

  return (
    <div className="mx-auto w-full max-w-[1100px] md:px-6 md:pt-10">
      <div className="grid grid-cols-1 gap-0 md:grid-cols-2 md:gap-10">
        <ProductGallery product={product} />

        <div className="flex flex-col gap-4 px-4 pt-5 md:px-0 md:pt-2">
          <h1 className="text-[22px] font-bold text-on-surface md:text-[30px]">{product.name}</h1>
          <p className="text-[22px] font-bold text-primary" data-testid="product-detail-price">
            {product.sizes.length > 0 && <span className="text-body-md font-medium text-on-surface-variant">{t("dès")} </span>}
            {format.price(product.price)}
          </p>

          {soldOut && (
            <p role="status" className="rounded-xl bg-tertiary-fixed/60 px-4 py-3 text-body-sm font-bold text-on-tertiary-fixed-variant">
              {t("Épuisé aujourd'hui")}
            </p>
          )}

          {/* Safety information: shown whenever the restaurant has filled it in. */}
          {product.ingredients.length > 0 && (
            <p className="text-body-md text-on-surface-variant">
              <strong className="text-on-surface">{t("Ingrédients")} : </strong>
              {product.ingredients.join(", ")}
            </p>
          )}
          {product.allergens.length > 0 && (
            <p className="text-body-md text-on-surface-variant">
              <strong className="text-on-surface">{t("Allergènes")} : </strong>
              {product.allergens.join(", ")}
            </p>
          )}

          <ProductPurchase product={product} />
        </div>
      </div>

      {suggestions.length > 0 && (
        <section aria-labelledby="suggestions" className="mt-10 px-4 pb-40 md:mb-16 md:px-0 md:pb-0">
          <h2 id="suggestions" className="mb-3 text-[18px] font-bold text-on-surface">
            {t("À découvrir aussi")}
          </h2>
          <div className={PRODUCT_GRID}>
            {suggestions.map((p) => (
              <ProductCard key={p.slug} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

import type { CatalogueDTO, ProductDTO } from "@/lib/contracts/catalogue";
import type { HomeContentDTO } from "@/lib/contracts/content";
import type { Locale } from "@/lib/i18n/config";

/** Swaps in the Arabic names typed in the back office; anything left empty stays French. */
export function localizeProduct(p: ProductDTO, locale: Locale): ProductDTO {
  return locale === "ar" && p.nameAr ? { ...p, name: p.nameAr } : p;
}

export function localizeCatalogue(c: CatalogueDTO, locale: Locale): CatalogueDTO {
  if (locale !== "ar") return c;
  return {
    products: c.products.map((p) => localizeProduct(p, locale)),
    categories: c.categories.map((x) => (x.nameAr ? { ...x, name: x.nameAr, short: x.nameAr } : x)),
    labels: c.labels.map((x) => (x.nameAr ? { ...x, name: x.nameAr } : x)),
  };
}

export function localizeHome(content: HomeContentDTO, locale: Locale): HomeContentDTO {
  if (locale !== "ar") return content;
  return {
    ...content,
    heroSlides: content.heroSlides.map((s) => ({ ...s, title: s.titleAr || s.title, cta: { ...s.cta, label: s.ctaLabelAr || s.cta.label } })),
    sections: content.sections.map((s) => ({ ...s, title: s.titleAr || s.title })),
  };
}

import type { CatalogueDTO, ProductDTO } from "@/lib/contracts/catalogue";
import type { HomeSectionDTO } from "@/lib/contracts/content";

/** Use the category selected in the back office, falling back to the first displayed product. */
export function homeSectionMenuHref(section: HomeSectionDTO, products: ProductDTO[], categories: CatalogueDTO["categories"]) {
  const chosen = section.aside?.href?.startsWith("/menu?")
    ? new URLSearchParams(section.aside.href.slice(section.aside.href.indexOf("?") + 1)).get("categorie")
    : null;
  const category = chosen && categories.some((item) => item.id === chosen) ? chosen : products[0]?.category;
  return category && categories.some((item) => item.id === category)
    ? `/menu?categorie=${encodeURIComponent(category)}`
    : "/menu";
}

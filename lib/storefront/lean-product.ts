import type { ProductDTO } from "@/lib/contracts/catalogue";

/** Just enough of a dish to render a cart line or a header badge. */
export type LeanProduct = Pick<ProductDTO, "slug" | "name" | "shortName" | "category" | "price" | "sizes" | "icon" | "availability" | "pairing" | "origin" | "unit"> & {
  /** First photo only (the full gallery is fetched by the product page). */
  images: string[];
};

export function toLeanProduct(p: ProductDTO): LeanProduct {
  return {
    slug: p.slug,
    name: p.name,
    shortName: p.shortName,
    category: p.category,
    price: p.price,
    sizes: p.sizes,
    icon: p.icon,
    availability: p.availability,
    pairing: p.pairing,
    origin: p.origin,
    unit: p.unit,
    images: p.images.slice(0, 1),
  };
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { Catalogue, CatalogueSkeleton } from "@/components/catalogue/Catalogue";
import { PRODUCT_CONTAINER } from "@/components/product/grid";
import { PageTransition } from "@/components/layout/PageTransition";
import { getLocale, getT } from "@/lib/i18n/server";
import { getCatalogue } from "@/lib/server/catalogue/queries";
import { localizeCatalogue } from "@/lib/storefront/localize";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("La carte"), description: t("Pizzas, tacos, burgers et poutines à Béjaïa, sur place, à emporter ou en livraison.") };
}

export default async function MenuPage() {
  // Cached read: the page stays in the static shell. Search params are read client-side inside <Suspense>.
  const [catalogue, locale, t] = await Promise.all([getCatalogue(), getLocale(), getT()]);
  return (
    <PageTransition>
      <h1 className={`${PRODUCT_CONTAINER} hidden pt-8 text-[26px] font-bold text-primary md:block`}>{t("La carte")}</h1>
      <Suspense fallback={<CatalogueSkeleton />}>
        <Catalogue catalogue={localizeCatalogue(catalogue, locale)} />
      </Suspense>
    </PageTransition>
  );
}

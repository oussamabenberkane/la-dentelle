import { Suspense } from "react";
import { DesktopHeader } from "@/components/layout/DesktopHeader";
import { BottomNav, MobileCartPill, MobileTopBar } from "@/components/layout/MobileChrome";
import { OrderingBanner } from "@/components/layout/OrderingBanner";
import { GroupTransition } from "@/components/layout/PageTransition";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SessionData } from "@/components/providers/SessionData";
import { StorefrontProvider } from "@/components/providers/StorefrontProvider";
import { toLeanProduct } from "@/lib/storefront/lean-product";
import { getCatalogue } from "@/lib/server/catalogue/queries";
import { getStorefrontSettings } from "@/lib/server/settings/queries";
import { getZones } from "@/lib/server/zones/queries";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  // Cached reads (`use cache`): they live in the static shell. Anything request-time sits in <Suspense>.
  const [catalogue, settings, zones] = await Promise.all([getCatalogue(), getStorefrontSettings(), getZones()]);
  const value = {
    products: catalogue.products.map(toLeanProduct),
    restaurant: settings.restaurant,
    freeDeliveryThreshold: settings.freeDeliveryThreshold,
  };

  return (
    <StorefrontProvider value={value}>
      <Suspense fallback={null}>
        <DesktopHeader />
        <MobileTopBar />
      </Suspense>
      <Suspense fallback={null}>
        <OrderingBanner />
      </Suspense>
      <Suspense fallback={null}>
        <SessionData />
      </Suspense>
      <GroupTransition>
        <main id="contenu" className="flex w-full flex-1 flex-col bg-surface pb-40 md:pb-0">
          {children}
        </main>
      </GroupTransition>
      <SiteFooter settings={settings} zones={zones} />
      <Suspense fallback={null}>
        <MobileCartPill />
        <BottomNav />
      </Suspense>
    </StorefrontProvider>
  );
}

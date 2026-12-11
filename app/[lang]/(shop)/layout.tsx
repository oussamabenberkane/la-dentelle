import { Suspense } from "react";
import { DesktopHeader } from "@/components/layout/DesktopHeader";
import { BottomNav, MobileCartPill, MobileTopBar } from "@/components/layout/MobileChrome";
import { OrderingBanner } from "@/components/layout/OrderingBanner";
import { GroupTransition } from "@/components/layout/PageTransition";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { ClaimGuestOrders } from "@/components/providers/ClaimGuestOrders";
import { SessionData } from "@/components/providers/SessionData";
import { StorefrontProvider } from "@/components/providers/StorefrontProvider";
import { getLocale } from "@/lib/i18n/server";
import { toLeanProduct } from "@/lib/storefront/lean-product";
import { localizeProduct } from "@/lib/storefront/localize";
import { getCatalogue } from "@/lib/server/catalogue/queries";
import { getStorefrontSettings } from "@/lib/server/settings/queries";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  // Cached reads (`use cache`): they live in the static shell. Anything request-time sits in <Suspense>.
  const [catalogue, settings, locale] = await Promise.all([getCatalogue(), getStorefrontSettings(), getLocale()]);
  const value = {
    products: catalogue.products.map((p) => toLeanProduct(localizeProduct(p, locale))),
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
      <ClaimGuestOrders />
      <GroupTransition>
        <main id="contenu" className="flex w-full flex-1 flex-col bg-surface pb-36 md:pb-0">
          {children}
        </main>
      </GroupTransition>
      <SiteFooter settings={settings} />
      <Suspense fallback={null}>
        <MobileCartPill />
        <BottomNav />
      </Suspense>
    </StorefrontProvider>
  );
}

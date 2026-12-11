"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/dentelle-hero/Navbar";
import { DICT, type LinkId } from "@/components/dentelle-hero/i18n";
import "@/components/dentelle-hero/dentelle-hero.css";
import { useLocale } from "@/lib/i18n/client";
import { usePath } from "@/lib/i18n/use-path";
import { useCart } from "@/lib/store/hooks";
import { useAccountAction, useSwitchLang } from "./ld-nav-bindings";
import { mobileRoute, NAV } from "./nav";

const IDS: Record<string, LinkId> = { "/": "home", "/menu": "menu", "/suivi": "track" };

/**
 * The hero's navbar + side panel, on every storefront page except the home page (the hero carries its own).
 * Mobile sub-pages with a back button keep `MobileTopBar` instead.
 */
export function SiteNavbar() {
  const router = useRouter();
  const locale = useLocale();
  const pathname = usePath();
  const { count } = useCart();
  const switchLang = useSwitchLang();
  const onProfileClick = useAccountAction();
  if (pathname === "/") return null;
  const active = NAV.find((n) => n.match(pathname));
  const hasBack = Boolean(mobileRoute(pathname).back);

  return (
    <div className={`ld ld-site${hasBack ? " max-md:hidden" : ""}`} dir={locale === "ar" ? "rtl" : "ltr"} lang={locale}>
      <div className="ld-in">
        <Navbar
          lang={locale}
          onLangChange={switchLang}
          t={DICT[locale]}
          active={active ? (IDS[active.href] ?? null) : null}
          logoSrc="/dentelle/dentelle-logo.webp"
          Link={Link}
          cartCount={count}
          onCartClick={() => router.push("/panier")}
          onProfileClick={onProfileClick}
        />
      </div>
    </div>
  );
}

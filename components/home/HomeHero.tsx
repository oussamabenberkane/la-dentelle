"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { DentelleHero } from "@/components/dentelle-hero";
import "@/components/dentelle-hero/dentelle-hero.css";
import { useAccountAction, useSwitchLang } from "@/components/layout/ld-nav-bindings";
import { useLocale } from "@/lib/i18n/client";
import { useCart } from "@/lib/store/hooks";

/** Home hero (navbar included), wired to the storefront's language, cart and session. */
export function HomeHero() {
  const router = useRouter();
  const locale = useLocale();
  const { count } = useCart();
  const switchLang = useSwitchLang();
  const onProfileClick = useAccountAction();
  return (
    <DentelleHero
      linkAs={Link}
      active="home"
      lang={locale}
      onLangChange={switchLang}
      cartCount={count}
      onCartClick={() => router.push("/panier")}
      onProfileClick={onProfileClick}
    />
  );
}

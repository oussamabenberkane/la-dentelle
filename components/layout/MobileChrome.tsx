"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/cn";
import { useFormat, useT } from "@/lib/i18n/client";
import { usePath } from "@/lib/i18n/use-path";
import { useCart } from "@/lib/store/hooks";
import { useSession } from "@/lib/store/session";
import { Icon } from "@/components/ui/Icon";
import { BrandMark } from "./BrandMark";
import { LocaleSwitch } from "./LocaleSwitch";
import { backWithTransition, canGoBackInApp } from "./NavDirection";
import { loginHref, mobileRoute, NAV } from "./nav";

/** Mobile top app bar, with back button on sub-pages. */
export function MobileTopBar() {
  const t = useT();
  const pathname = usePath();
  const router = useRouter();
  const { ready, viewer } = useSession();
  const route = mobileRoute(pathname);
  // Pages without a back button use the shared navbar (SiteNavbar / hero) instead.
  if (!route.back) return null;

  return (
    <header style={{ viewTransitionName: "mobile-top-bar" }} className="pt-safe sticky top-0 z-50 w-full border-b border-outline-variant/50 bg-surface/90 backdrop-blur-xl md:hidden">
      <div className="flex h-16 items-center justify-between gap-2 px-4">
        <div className="flex min-w-0 items-center gap-2">
          {route.back && (
            <button
              type="button"
              aria-label={t("Retour")}
              onClick={() => (canGoBackInApp() ? backWithTransition(() => router.back()) : router.push(route.back!))}
              className="-ms-2 grid size-11 shrink-0 place-items-center rounded-full text-on-surface hover:bg-surface-container"
            >
              <Icon name="arrow_back_ios_new" size={20} />
            </button>
          )}
          <BrandMark size={36} withName={!route.title && !route.back} />
          {route.title && (
            <span className="truncate text-[17px] font-bold text-primary" data-testid="mobile-title">
              {t(route.title)}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <LocaleSwitch />
          {!ready ? (
            <span aria-hidden className="size-10 animate-pulse rounded-full bg-surface-container-high" />
          ) : (
            <Link
              href={viewer ? "/compte" : loginHref(pathname)}
              aria-label={viewer ? t("Mon compte") : t("Se connecter")}
              className="grid size-10 place-items-center rounded-full bg-primary text-[13px] font-bold uppercase text-on-primary"
            >
              {viewer ? (viewer.firstName[0] ?? "?") : <Icon name="person" size={20} />}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

/** Tab bar: the same three destinations as the desktop header, each with a visible label. */
export function BottomNav() {
  const t = useT();
  const pathname = usePath();
  if (mobileRoute(pathname).hideTabBar) return null;
  return (
    <nav
      aria-label={t("Navigation principale")}
      style={{ viewTransitionName: "bottom-nav" }}
      className="pb-safe fixed inset-x-0 bottom-0 z-50 border-t border-outline-variant/50 bg-surface-container-lowest/95 backdrop-blur-xl md:hidden"
    >
      <div className="mx-auto grid h-16 max-w-md grid-cols-3">
        {NAV.map((item) => {
          const active = item.match(pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn("flex flex-col items-center justify-center gap-0.5 text-[12px] font-semibold", active ? "text-primary" : "text-on-surface-variant")}
            >
              <span className="relative grid h-7 w-14 place-items-center">
                {active && <motion.span layoutId="tab-active" className="absolute inset-0 rounded-full bg-primary-fixed" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
                <Icon name={item.icon} fill={active} size={22} className="relative" />
              </span>
              {t(item.label)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** Floating cart button, above the tab bar. */
export function MobileCartPill() {
  const t = useT();
  const { price } = useFormat();
  const pathname = usePath();
  const { count, estimate } = useCart();
  const visible = mobileRoute(pathname).cartPill && count > 0;
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: 30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 30, opacity: 0 }}
          transition={{ type: "spring", stiffness: 380, damping: 30 }}
          style={{ viewTransitionName: "cart-pill" }}
          className="pointer-events-none fixed inset-x-0 bottom-[76px] z-40 flex justify-center px-4 md:hidden"
        >
          <Link
            href="/panier"
            data-testid="mobile-cart-pill"
            className="pointer-events-auto flex h-13 w-full max-w-sm items-center justify-between gap-3 rounded-full bg-primary px-3 text-on-primary shadow-float transition-transform active:scale-[0.98]"
          >
            <span className="grid size-8 place-items-center rounded-full bg-secondary-fixed text-label-md font-bold text-on-secondary-fixed">{count}</span>
            <span className="text-label-lg font-bold">{t("Voir le panier")}</span>
            <span className="whitespace-nowrap pe-2 text-label-lg">{price(estimate)}</span>
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

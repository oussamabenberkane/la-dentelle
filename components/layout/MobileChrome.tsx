"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/client";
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

/** Floating pill tab bar: the three destinations of the storefront, icon only with an accessible name. */
export function BottomNav() {
  const t = useT();
  const pathname = usePath();
  if (mobileRoute(pathname).hideTabBar) return null;
  return (
    <nav aria-label={t("Navigation principale")} style={{ viewTransitionName: "bottom-nav" }} className="pb-safe pointer-events-none fixed inset-x-0 bottom-0 z-50 md:hidden">
      <div className="flex items-center justify-center px-margin pb-4">
        <div className="pointer-events-auto flex h-16 w-full max-w-sm items-center justify-around rounded-full bg-surface-container-lowest/90 px-2 shadow-float backdrop-blur-xl">
          {NAV.map((item) => {
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={t(item.label)}
                aria-current={active ? "page" : undefined}
                className={cn("relative grid size-12 place-items-center rounded-full transition-colors", active ? "text-on-primary" : "text-on-surface-variant hover:text-primary")}
              >
                {active && <motion.span layoutId="tab-active" className="absolute inset-0 rounded-full bg-primary shadow-md shadow-primary/20" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
                <Icon name={item.icon} fill={active} className="relative" />
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

/** Floating "Votre commande" pill, above the tab bar. */
export function MobileCartPill() {
  const t = useT();
  const pathname = usePath();
  const { count } = useCart();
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
          className="pointer-events-none fixed inset-x-0 bottom-[92px] z-40 flex justify-center px-margin md:hidden"
        >
          <Link
            href="/panier"
            data-testid="mobile-cart-pill"
            className="pointer-events-auto flex w-full max-w-sm items-center justify-between rounded-full bg-primary py-2.5 ps-3 pe-2.5 text-on-primary shadow-[0_12px_32px_-4px_rgba(0,68,61,0.35)] transition-transform active:scale-[0.98]"
          >
            <span className="flex items-center gap-3">
              <span className="grid size-8 place-items-center rounded-full bg-secondary text-label-md font-bold text-on-secondary shadow-sm">{count}</span>
              <span className="flex flex-col">
                <span className="text-[10px] font-bold uppercase tracking-wider text-secondary-fixed">{t("Votre commande")}</span>
                <span className="text-[14px] font-bold">{count > 1 ? t("{count} articles", { count }) : t("1 article")}</span>
              </span>
            </span>
            <span className="flex items-center gap-1 rounded-full bg-secondary-container px-4 py-1.5 text-label-md font-bold text-on-secondary-fixed">
              {t("Panier")} <Icon name="arrow_forward" size={16} className="icon-directional" />
            </span>
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

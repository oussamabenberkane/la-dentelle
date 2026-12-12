"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useFormat, useT } from "@/lib/i18n/client";
import { usePath } from "@/lib/i18n/use-path";
import { useCart } from "@/lib/store/hooks";
import { useSession } from "@/lib/store/session";
import { Icon } from "@/components/ui/Icon";
import { BrandMark } from "./BrandMark";
import { LocaleSwitch } from "./LocaleSwitch";
import { backWithTransition, canGoBackInApp } from "./NavDirection";
import { loginHref, mobileRoute } from "./nav";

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
          className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4 md:hidden"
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

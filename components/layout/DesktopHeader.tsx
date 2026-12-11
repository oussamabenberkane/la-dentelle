"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/client";
import { usePath } from "@/lib/i18n/use-path";
import { useCart } from "@/lib/store/hooks";
import { useSession } from "@/lib/store/session";
import { Icon } from "@/components/ui/Icon";
import { BrandMark } from "./BrandMark";
import { LocaleSwitch } from "./LocaleSwitch";
import { loginHref, NAV } from "./nav";

/** Avatar / sign-in link. Same footprint in every state, so nothing shifts when the session resolves. */
function AccountButton({ pathname }: { pathname: string }) {
  const t = useT();
  const { ready, viewer } = useSession();
  if (!ready) return <span aria-hidden className="size-10 animate-pulse rounded-full bg-surface-container-high" />;
  return (
    <Link
      href={viewer ? "/compte" : loginHref(pathname)}
      aria-label={viewer ? t("Mon compte") : t("Se connecter")}
      data-testid="header-account"
      className="grid size-10 place-items-center rounded-full border border-outline-variant bg-surface-container-lowest text-[13px] font-bold uppercase text-on-surface transition-colors hover:border-outline"
    >
      {viewer ? (viewer.firstName[0] ?? "?") : <Icon name="person" size={20} />}
    </Link>
  );
}

export function DesktopHeader() {
  const t = useT();
  const pathname = usePath();
  const { count } = useCart();

  return (
    <header style={{ viewTransitionName: "site-header" }} className="sticky top-0 z-50 hidden w-full border-b border-outline-variant/60 bg-surface/95 backdrop-blur-xl md:block">
      <div className="mx-auto grid h-[72px] max-w-[1200px] grid-cols-[1fr_auto_1fr] items-center gap-3 px-6">
        <BrandMark className="justify-self-start [&>span]:hidden lg:[&>span]:inline" />
        <nav aria-label={t("Navigation principale")} className="flex items-center gap-1 rounded-full bg-surface-container-low p-1">
          {NAV.map((item) => {
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative whitespace-nowrap rounded-full px-4 py-2 text-[15px] font-semibold transition-colors lg:px-6",
                  active ? "text-on-primary" : "text-on-surface hover:text-primary",
                )}
              >
                {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-primary" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
                <span className="relative">{t(item.label)}</span>
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-2 justify-self-end">
          <LocaleSwitch />
          <AccountButton pathname={pathname} />
          <Link
            href="/panier"
            data-testid="header-cart"
            aria-label={t("Panier ({count})", { count })}
            className="flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-on-primary transition-colors hover:bg-primary-container"
          >
            <Icon name="shopping_bag" size={20} />
            <span className="hidden whitespace-nowrap text-label-lg lg:inline">{t("Panier")}</span>
            {count > 0 && (
              <motion.span
                key={count}
                initial={{ scale: 0.4 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 500, damping: 18 }}
                className="grid min-w-5 place-items-center rounded-full bg-secondary-fixed px-1 text-[11px] font-extrabold leading-5 text-on-secondary-fixed"
                data-testid="header-cart-label"
              >
                {count}
              </motion.span>
            )}
          </Link>
        </div>
      </div>
    </header>
  );
}

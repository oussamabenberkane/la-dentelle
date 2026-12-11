"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useT } from "@/lib/i18n/client";
import { lineKey } from "@/lib/store/actions";
import { useCart } from "@/lib/store/hooks";
import { useAppState, useHydrated } from "@/lib/store/store";
import { useQuote } from "@/lib/store/use-quote";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { EmptyState, PageSkeleton } from "@/components/ui/States";
import { CartLineRow, lineProblem, TotalsBlock } from "./CartParts";

export function CartView() {
  const t = useT();
  const hydrated = useHydrated();
  const cart = useCart();
  const { cart: items } = useAppState();
  const { quote, pending, error, refetch } = useQuote({ lines: items, enabled: hydrated });

  if (!hydrated) return <PageSkeleton />;

  if (cart.lines.length === 0) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-8 md:py-12">
        <EmptyState
          icon="shopping_bag"
          title={t("Votre panier est vide")}
          action={
            <ButtonLink href="/menu" size="lg" icon="restaurant_menu">
              {t("Voir la carte")}
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const quoteLine = (key: string) => quote?.lines.find((l) => lineKey(l) === key);
  const blocked = cart.lines.some((l) => lineProblem(l, quoteLine(l.key)) !== null);
  const action = blocked ? (
    <Button variant="solid" size="lg" disabled className="w-full">
      {t("Retirez les plats épuisés")}
    </Button>
  ) : (
    <ButtonLink href="/commande" variant="solid" size="lg" className="w-full">
      {t("Commander")}
    </ButtonLink>
  );

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-28 pt-4 md:py-10">
      <h1 className="mb-5 hidden text-[26px] font-bold text-primary md:block">{t("Panier")}</h1>
      <div className="flex flex-col gap-3">
        <AnimatePresence initial={false}>
          {cart.lines.map((line) => (
            <motion.div key={line.key} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <CartLineRow line={line} quoteLine={quoteLine(line.key)} pending={pending} />
            </motion.div>
          ))}
        </AnimatePresence>
        <Link href="/menu" className="flex min-h-10 w-fit items-center gap-1.5 text-label-lg text-primary hover:underline">
          <Icon name="add" size={18} /> {t("Ajouter des plats")}
        </Link>
        {error && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-error-container px-3.5 py-3 text-body-sm text-on-error-container">
            {t(error)}
            <Button size="sm" variant="secondary" icon="refresh" onClick={refetch}>
              {t("Réessayer")}
            </Button>
          </div>
        )}
        <TotalsBlock quote={quote} pending={pending} estimate={cart.estimate} className="mt-2" />
        <div className="mt-3 hidden md:block">{action}</div>
      </div>
      <div className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-outline-variant/30 bg-surface/95 px-4 pt-3 backdrop-blur-xl md:hidden">
        <div className="pb-3">{action}</div>
      </div>
    </div>
  );
}

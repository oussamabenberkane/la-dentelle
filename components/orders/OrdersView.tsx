"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import type { OrderSummaryDTO } from "@/lib/contracts/orders";
import { useT } from "@/lib/i18n/client";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";
import { isActive, OrderHistoryRow } from "./OrderParts";

const FILTERS = [
  ["all", "Toutes"],
  ["active", "En cours"],
  ["done", "Terminées"],
] as const;

export function OrdersView({ orders }: { orders: OrderSummaryDTO[] }) {
  const t = useT();
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const list = orders.filter((o) => (filter === "all" ? true : filter === "active" ? isActive(o) : !isActive(o)));

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-10 pt-4 md:py-10">
      <h1 className="mb-5 hidden text-[26px] font-bold text-primary md:block">{t("Mes commandes")}</h1>
      <div role="group" aria-label={t("Filtres")} className="mb-4 flex gap-2">
        {FILTERS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            className={cn("min-h-10 rounded-full border px-4 text-label-lg transition-colors", filter === id ? "border-primary bg-primary text-on-primary" : "border-outline-variant text-on-surface hover:border-outline")}
          >
            {t(label)}
          </button>
        ))}
      </div>
      {list.length ? (
        <ul className="flex flex-col gap-3">
          {list.map((o) => (
            <OrderHistoryRow key={o.id} order={o} />
          ))}
        </ul>
      ) : (
        <EmptyState
          icon="receipt_long"
          title={t("Aucune commande")}
          action={
            <ButtonLink href="/menu" icon="restaurant_menu">
              {t("Commander")}
            </ButtonLink>
          }
        />
      )}
    </div>
  );
}

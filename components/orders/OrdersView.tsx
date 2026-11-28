"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import type { OrderSummaryDTO } from "@/lib/contracts/orders";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";
import { isActive, OrderHistoryRow } from "./OrderParts";

export function OrdersView({ orders }: { orders: OrderSummaryDTO[] }) {
  const [filter, setFilter] = useState<"all" | "active" | "done">("all");
  const list = orders.filter((o) => (filter === "all" ? true : filter === "active" ? isActive(o) : !isActive(o)));

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-10 pt-4 xs:px-margin md:px-6 md:py-12">
      <h1 className="mb-6 text-headline-lg-mobile text-primary md:text-headline-lg">Historique des Commandes</h1>
      <div role="group" aria-label="Filtrer les commandes" className="mb-5 flex gap-2">
        {(
          [
            ["all", `Toutes (${orders.length})`],
            ["active", "En cours"],
            ["done", "Terminées"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            className={cn("min-h-10 rounded-full px-4 py-2 text-label-md transition-colors", filter === id ? "bg-primary text-on-primary" : "bg-surface-container-lowest text-on-surface-variant shadow-sm hover:text-primary")}
          >
            {label}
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
          title={orders.length ? "Aucune commande dans cette catégorie" : "Aucune commande pour le moment"}
          description="Vos dégustations apparaîtront ici dès votre première commande."
          action={
            <ButtonLink href="/menu" icon="restaurant_menu">
              Commander
            </ButtonLink>
          }
        />
      )}
    </div>
  );
}

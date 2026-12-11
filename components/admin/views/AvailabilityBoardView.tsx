"use client";

import { useT } from "@/lib/i18n/client";
import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import type { AvailabilityItemDTO } from "@/lib/server/catalogue/admin-queries";
import { PageHeader, Toolbar } from "@/components/admin/ui/Layout";
import { SearchField } from "@/components/admin/ui/Search";
import { SegmentedControl } from "@/components/admin/ui/SegmentedControl";
import { EmptyState } from "@/components/admin/ui/States";
import { AvailabilityToggle } from "./AvailabilityToggle";
import Image from "next/image";

type Filter = "all" | "sold_out";
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * Kitchen view of the menu: only the "disponible / épuisé" switch, large rows for a wall tablet
 * (44 px+ targets on touch). Épuisé returns to Disponible by itself at midnight (Algiers).
 */
export function AvailabilityBoardView({ items, categories }: { items: AvailabilityItemDTO[]; categories: { id: string; name: string }[] }) {
  const tr = useT();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const names = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const soldOut = items.filter((i) => i.availability === "sold_out_today").length;

  const rows = useMemo(() => {
    const q = fold(query.trim());
    return items.filter((i) => (filter === "all" || i.availability === "sold_out_today") && (!q || fold(`${i.name} ${i.shortName}`).includes(q)));
  }, [items, query, filter]);

  const groups = useMemo(() => {
    const order = categories.map((c) => c.id);
    const map = new Map<string, AvailabilityItemDTO[]>();
    for (const r of rows) map.set(r.category, [...(map.get(r.category) ?? []), r]);
    return [...map.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  }, [rows, categories]);

  return (
    <>
      <PageHeader title={tr("Disponibilité des plats")} description={tr("Marquez un plat « épuisé » : il disparaît des commandes aujourd'hui et revient demain à minuit.")} />
      <Toolbar
        end={
          <SegmentedControl<Filter>
            aria-label={tr("Filtrer")}
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "Tous", badge: items.length },
              { value: "sold_out", label: "Épuisés", badge: soldOut },
            ]}
          />
        }
      >
        <SearchField value={query} onChange={setQuery} label={tr("Rechercher un plat")} />
      </Toolbar>

      {groups.length === 0 ? (
        <EmptyState icon="restaurant_menu" title={items.length === 0 ? tr("Aucun plat à afficher") : filter === "sold_out" ? tr("Aucun plat épuisé") : tr("Aucun plat ne correspond")} description={filter === "sold_out" ? tr("Tous les plats sont disponibles.") : tr("Modifiez la recherche pour retrouver un plat.")} />
      ) : (
        <div className="space-y-5">
          {groups.map(([category, list]) => (
            <section key={category} aria-labelledby={`cat-${category}`}>
              <h2 id={`cat-${category}`} className="mb-1.5 text-label-lg font-bold text-on-surface">
                {names.get(category) ?? category}
              </h2>
              <ul className="divide-y divide-outline-variant/40 overflow-hidden rounded-xl border border-outline-variant/50 bg-surface-container-lowest">
                {list.map((item) => (
                  <li key={item.id} className="flex min-h-(--adm-row-h) items-center gap-3 px-3 py-2">
                    <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-container text-primary">
                      {item.image ? <Image src={item.image} alt="" fill sizes="44px" className="object-cover" /> : <Icon name={item.icon ?? "restaurant"} size={24} />}
                    </span>
                    <p className="min-w-0 flex-1 truncate text-body-md font-bold text-on-surface">{item.name}</p>
                    <AvailabilityToggle id={item.id} name={item.name} availability={item.availability} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

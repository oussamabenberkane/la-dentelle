"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { CatalogueDTO } from "@/lib/contracts/catalogue";
import { DEFAULT_QUERY, filterProducts, isDefaultQuery, parseQuery, serializeQuery, SORTS, type CatalogueQuery } from "@/lib/catalogue";
import { useT } from "@/lib/i18n/client";
import { useOnHide } from "@/lib/use-on-hide";
import { Icon } from "@/components/ui/Icon";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";
import { Sheet } from "@/components/ui/Sheet";
import { PRODUCT_CONTAINER, PRODUCT_GRID } from "@/components/product/grid";
import { ProductCard } from "@/components/product/ProductCard";

function useCatalogueQuery(catalogue: Pick<CatalogueDTO, "categories" | "labels">) {
  const params = useSearchParams();
  const query = useMemo(() => parseQuery(new URLSearchParams(params.toString()), catalogue), [params, catalogue]);
  const [q, setQ] = useState(query.q);
  const focused = useRef(false);

  // Keep the search box in sync when the URL changes from outside.
  useEffect(() => {
    if (!focused.current) setQ(query.q);
  }, [query.q]);

  // Shallow URL update: no server round-trip, keeps filters shareable & restorable.
  const update = (patch: Partial<CatalogueQuery>) => {
    window.history.replaceState(null, "", `/menu${serializeQuery({ ...query, q, ...patch })}`);
  };

  return {
    query: { ...query, q },
    setSearch: (value: string) => {
      setQ(value);
      update({ q: value });
    },
    update,
    reset: () => {
      setQ("");
      window.history.replaceState(null, "", "/menu");
    },
    setFocused: (v: boolean) => {
      focused.current = v;
    },
  };
}

const chip = (active: boolean) =>
  cn(
    "flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-label-lg transition-colors",
    active ? "border-primary bg-primary text-on-primary" : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline",
  );

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2.5 text-label-lg font-bold text-on-surface">{title}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

/** Search and one "Filtres" button; category, labels and sort all live in the sheet / side panel. */
export function Catalogue({ catalogue }: { catalogue: CatalogueDTO }) {
  const t = useT();
  const { query, setSearch, update, reset, setFocused } = useCatalogueQuery(catalogue);
  const results = useMemo(() => filterProducts(query, catalogue.products), [query, catalogue.products]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  useOnHide(() => setFiltersOpen(false));

  const toggleLabel = (id: string) => update({ labels: query.labels.includes(id) ? query.labels.filter((x) => x !== id) : [...query.labels, id] });
  const category = catalogue.categories.find((c) => c.id === query.category);
  const sort = SORTS.find((s) => s.id === query.sort);

  /** Applied filters, each removable in one tap. */
  const applied = [
    ...(category ? [{ key: "category", label: category.name, remove: () => update({ category: "all" }) }] : []),
    ...catalogue.labels.filter((l) => query.labels.includes(l.id)).map((l) => ({ key: l.id, label: l.name, remove: () => toggleLabel(l.id) })),
    ...(sort && query.sort !== DEFAULT_QUERY.sort ? [{ key: "sort", label: t(sort.name), remove: () => update({ sort: DEFAULT_QUERY.sort }) }] : []),
  ];

  // Browsing (nothing filtered): grouped by category. Searching or filtering: one flat list.
  const grouped = isDefaultQuery(query);
  const groups = grouped
    ? catalogue.categories.map((c) => ({ id: c.id, title: c.name, products: results.filter((p) => p.category === c.id) })).filter((g) => g.products.length > 0)
    : [{ id: "resultats", title: results.length === 1 ? t("1 plat") : t("{count} plats", { count: results.length }), products: results }];

  return (
    <div className={`${PRODUCT_CONTAINER} pb-24`}>
      <div className="sticky top-16 z-30 -mx-4 bg-surface/95 px-4 py-3 backdrop-blur-xl md:top-[72px] md:-mx-6 md:px-6 lg:-mx-8 lg:px-8">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1 md:max-w-md">
            <Icon name="search" size={20} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-outline" />
            <input
              type="search"
              aria-label={t("Rechercher un plat")}
              placeholder={t("Rechercher")}
              value={query.q}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(e) => setSearch(e.target.value)}
              className="h-11 w-full rounded-full border border-outline-variant bg-surface-container-lowest pe-10 ps-11 text-body-md text-on-surface outline-none placeholder:text-outline focus:border-primary-container"
            />
            {query.q && (
              <button
                type="button"
                aria-label={t("Effacer la recherche")}
                onClick={() => setSearch("")}
                className="absolute end-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-outline hover:bg-surface-container"
              >
                <Icon name="close" size={18} />
              </button>
            )}
          </div>
          <button type="button" onClick={() => setFiltersOpen(true)} className={cn(chip(false), "h-11 shrink-0 md:ms-auto")} data-testid="open-filters">
            <Icon name="tune" size={20} />
            {t("Filtres")}
            {applied.length > 0 && <span className="grid size-5 place-items-center rounded-full bg-primary text-[11px] font-bold text-on-primary">{applied.length}</span>}
          </button>
        </div>
        {applied.length > 0 && (
          <div className="no-scrollbar mt-2.5 flex items-center gap-2 overflow-x-auto">
            {applied.map((a) => (
              <button key={a.key} type="button" onClick={a.remove} aria-label={t("Retirer le filtre {name}", { name: a.label })} className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-primary-fixed pe-2 ps-3 text-label-md text-on-primary-fixed">
                {a.label}
                <Icon name="close" size={15} />
              </button>
            ))}
            <button type="button" onClick={reset} className="h-8 shrink-0 px-2 text-label-md text-on-surface-variant underline underline-offset-2">
              {t("Tout effacer")}
            </button>
          </div>
        )}
      </div>

      <div className="space-y-8 pt-2" data-testid="catalogue-grid">
        {results.length === 0 ? (
          <EmptyState icon="search_off" title={t("Aucun plat trouvé")} action={<Button icon="restart_alt" onClick={reset}>{t("Tout effacer")}</Button>} />
        ) : (
          groups.map((g, gi) => (
            <section key={g.id} aria-labelledby={`group-${g.id}`}>
              <h2 id={`group-${g.id}`} className={cn("mb-3 font-bold text-on-surface", grouped ? "text-[18px]" : "text-label-lg text-on-surface-variant")} aria-live={grouped ? undefined : "polite"}>
                {g.title}
              </h2>
              <div className={PRODUCT_GRID}>
                {g.products.map((p, i) => (
                  <ProductCard key={p.slug} product={p} priority={gi === 0 && i < 4} />
                ))}
              </div>
            </section>
          ))
        )}
      </div>

      <Sheet
        side
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filtres"
        footer={
          <div className="flex gap-2 pb-3">
            <Button variant="secondary" className="flex-1" onClick={reset}>
              {t("Tout effacer")}
            </Button>
            <Button className="flex-1" onClick={() => setFiltersOpen(false)}>
              {t("Voir ({count})", { count: results.length })}
            </Button>
          </div>
        }
      >
        <div className="space-y-6 pb-2">
          <FilterGroup title={t("Catégorie")}>
            {[{ id: "all", name: t("Tout") }, ...catalogue.categories].map((c) => (
              <button key={c.id} type="button" aria-pressed={query.category === c.id} onClick={() => update({ category: c.id })} className={chip(query.category === c.id)}>
                {c.name}
              </button>
            ))}
          </FilterGroup>
          {catalogue.labels.length > 0 && (
            <FilterGroup title={t("Préférences")}>
              {catalogue.labels.map((l) => {
                const active = query.labels.includes(l.id);
                return (
                  <button key={l.id} type="button" aria-pressed={active} onClick={() => toggleLabel(l.id)} className={chip(active)}>
                    {active && <Icon name="check" size={16} />}
                    {l.name}
                  </button>
                );
              })}
            </FilterGroup>
          )}
          <FilterGroup title={t("Trier par")}>
            {SORTS.map((s) => (
              <button key={s.id} type="button" aria-pressed={query.sort === s.id} onClick={() => update({ sort: s.id })} className={chip(query.sort === s.id)}>
                {t(s.name)}
              </button>
            ))}
          </FilterGroup>
        </div>
      </Sheet>
    </div>
  );
}

export function CatalogueSkeleton() {
  return (
    <div className={`${PRODUCT_CONTAINER} py-3`} role="status" aria-busy="true">
      <div className="mb-5 h-11 max-w-md animate-pulse rounded-full bg-surface-container" />
      <div className={PRODUCT_GRID}>
        {Array.from({ length: 9 }).map((_, i) => (
          <div key={i} className="h-44 animate-pulse rounded-[20px] bg-surface-container sm:h-64 sm:rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

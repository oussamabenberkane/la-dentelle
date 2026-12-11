"use client";

import { useFormat, useT } from "@/lib/i18n/client";
import Image from "next/image";
import { useMemo, useState } from "react";
import { archiveProduct, reorderProducts, restoreProduct, setProductAvailability } from "@/app/actions/admin/catalogue";
import { Icon } from "@/components/ui/Icon";
import { toast } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";
import type { ProductAdminDTO } from "@/lib/contracts/catalogue";
import type { CategoryAdminDTO } from "@/lib/server/catalogue/admin-queries";
import { Btn, BtnLink, IconBtn } from "@/components/admin/ui/Btn";
import { DataTable, type Column } from "@/components/admin/ui/DataTable";
import { ConfirmDialog } from "@/components/admin/ui/Dialog";
import { SelectField } from "@/components/admin/ui/Fields";
import { PageHeader, Toolbar } from "@/components/admin/ui/Layout";
import { SearchField } from "@/components/admin/ui/Search";
import { SegmentedControl } from "@/components/admin/ui/SegmentedControl";
import { EmptyState } from "@/components/admin/ui/States";
import { Badge } from "@/components/admin/ui/StatusBadge";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";
import { AvailabilityToggle } from "./AvailabilityToggle";

type Filter = "all" | "available" | "sold_out" | "hidden" | "archived";

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function ProductThumb({ product, size = 40 }: { product: Pick<ProductAdminDTO, "images" | "icon" | "name">; size?: number }) {
  return (
    <span className="relative grid shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-container text-primary" style={{ width: size, height: size }}>
      {product.images[0] ? (
        <Image src={product.images[0]} alt="" fill sizes={`${size}px`} className="object-cover" />
      ) : (
        <Icon name={product.icon ?? "restaurant"} size={Math.round(size * 0.55)} />
      )}
    </span>
  );
}

/** The menu back-office: filterable table with quick availability, hide/archive, and a reorder mode. */
export function ProductsView({ products, categories }: { products: ProductAdminDTO[]; categories: CategoryAdminDTO[] }) {
  const tr = useT();
  const fmt = useFormat();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [reorder, setReorder] = useState(false);
  const [target, setTarget] = useState<ProductAdminDTO | null>(null);
  const action = useAdminAction();

  const categoryName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const counts = useMemo(() => {
    const live = products.filter((p) => !p.archivedAt);
    return {
      all: live.length,
      available: live.filter((p) => p.availability === "available").length,
      sold_out: live.filter((p) => p.availability === "sold_out_today").length,
      hidden: live.filter((p) => p.availability === "hidden").length,
      archived: products.length - live.length,
    };
  }, [products]);

  const rows = useMemo(() => {
    const q = fold(query.trim());
    return products.filter((p) => {
      if (filter === "archived" ? !p.archivedAt : p.archivedAt) return false;
      if (filter === "available" && p.availability !== "available") return false;
      if (filter === "sold_out" && p.availability !== "sold_out_today") return false;
      if (filter === "hidden" && p.availability !== "hidden") return false;
      if (category && p.category !== category) return false;
      if (q && !fold(`${p.name} ${p.shortName} ${p.slug}`).includes(q)) return false;
      return true;
    });
  }, [products, query, category, filter]);

  const columns: Column<ProductAdminDTO>[] = [
    {
      key: "name",
      header: "Plat",
      primary: true,
      sortValue: (p) => p.name,
      cell: (p) => (
        <div className="flex items-center gap-3">
          <ProductThumb product={p} />
          <div className="min-w-0">
            <p className={cn("truncate font-bold text-on-surface", p.archivedAt ? "text-on-surface-variant line-through" : false)}>{p.name}</p>
            <p className="truncate text-body-sm text-on-surface-variant">{p.subtitle || p.slug}</p>
          </div>
        </div>
      ),
    },
    { key: "category", header: "Catégorie", hideBelow: "lg", sortValue: (p) => categoryName.get(p.category) ?? p.category, cell: (p) => categoryName.get(p.category) ?? p.category },
    { key: "price", header: "Prix", align: "right", sortValue: (p) => p.price, cell: (p) => <span className="whitespace-nowrap font-bold">{fmt.price(p.price)}</span> },
    {
      key: "availability",
      header: "Disponibilité",
      cell: (p) =>
        p.archivedAt ? (
          <Badge icon="inventory_2">{tr("Archivé")}</Badge>
        ) : (
          <AvailabilityToggle id={p.id} name={p.name} availability={p.availability} canEditHidden />
        ),
    },
    { key: "popularity", header: "Ventes (30 j)", align: "right", hideBelow: "xl", sortValue: (p) => p.popularity, cell: (p) => p.popularity },
  ];

  const toggleHidden = (p: ProductAdminDTO) => {
    const to = p.availability === "hidden" ? "available" : "hidden";
    void action.run(() => setProductAvailability({ id: p.id, availability: to }), { done: to === "hidden" ? "Masqué de la carte" : "Affiché sur la carte" });
  };

  const confirmArchive = () => {
    if (!target) return;
    void action.run(() => (target.archivedAt ? restoreProduct(target.id) : archiveProduct(target.id)), {
      done: target.archivedAt ? "Restauré" : "Archivé",
      onSuccess: () => setTarget(null),
    });
  };

  return (
    <>
      <PageHeader
        title={tr("Carte")}
        description={tr("{all} plats en carte{v1}. « Épuisé » se remet à « Disponible » demain, à minuit (heure d'Alger).", { all: counts.all, v1: counts.archived ? `, ${counts.archived} archivé(s)` : "" })}
        actions={
          <>
            <Btn icon={reorder ? "check" : "swap_vert"} onClick={() => setReorder((v) => !v)}>
              {reorder ? tr("Terminer") : tr("Réorganiser")}
            </Btn>
            <BtnLink href="/admin/carte/nouveau" variant="primary" icon="add">
              {tr("Ajouter un plat")}
            </BtnLink>
          </>
        }
      />

      <Toolbar
        end={
          !reorder && (
            <SegmentedControl<Filter>
              aria-label={tr("Filtrer par état")}
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "Tous", badge: counts.all },
                { value: "available", label: "Disponibles", badge: counts.available },
                { value: "sold_out", label: "Épuisés", badge: counts.sold_out },
                ...(counts.hidden ? [{ value: "hidden" as const, label: "Masqués", badge: counts.hidden }] : []),
                ...(counts.archived ? [{ value: "archived" as const, label: "Archivés", badge: counts.archived }] : []),
              ]}
            />
          )
        }
      >
        {!reorder && <SearchField value={query} onChange={setQuery} label={tr("Rechercher un plat")} />}
        <div className="min-w-44">
          <SelectField
            label={<span className="sr-only">{tr("Catégorie")}</span>}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder={tr("Toutes les catégories")}
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
            containerClassName="gap-0"
          />
        </div>
      </Toolbar>

      {reorder ? (
        <ReorderList products={products} category={category} categoryName={categoryName} />
      ) : (
        <DataTable
          rows={rows}
          columns={columns}
          getRowId={(p) => p.id}
          caption={tr("Plats de la carte")}
          initialSort={undefined}
          rowClassName={(p) => (p.archivedAt ? "opacity-70" : undefined)}
          empty={
            products.length === 0 ? (
              <EmptyState icon="restaurant_menu" title={tr("La carte est vide")} description={tr("Ajoutez votre premier plat : nom, prix, photo et catégorie suffisent pour commencer.")} action={<BtnLink href="/admin/carte/nouveau" variant="primary" icon="add">{tr("Ajouter un plat")}</BtnLink>} />
            ) : (
              <EmptyState
                icon="search_off"
                title={tr("Aucun plat ne correspond")}
                description={tr("Modifiez la recherche ou les filtres pour retrouver un plat.")}
                action={
                  <Btn
                    variant="secondary"
                    onClick={() => {
                      setQuery("");
                      setCategory("");
                      setFilter("all");
                    }}
                  >
                    {tr("Réinitialiser les filtres")}
                  </Btn>
                }
              />
            )
          }
          actions={(p) => (
            <div className="flex items-center justify-end gap-0.5">
              {!p.archivedAt && (
                <IconBtn icon={p.availability === "hidden" ? "visibility" : "visibility_off"} label={p.availability === "hidden" ? tr("Afficher {name} sur la carte", { name: p.name }) : tr("Masquer {name} de la carte", { name: p.name })} onClick={() => toggleHidden(p)} disabled={action.pending} />
              )}
              <IconBtn icon={p.archivedAt ? "restore_from_trash" : "inventory_2"} label={p.archivedAt ? tr("Restaurer {name}", { name: p.name }) : tr("Archiver {name}", { name: p.name })} onClick={() => setTarget(p)} />
              <BtnLink href={`/admin/carte/${p.id}`} size="sm" icon="edit" aria-label={tr("Modifier {name}", { name: p.name })}>
                {tr("Modifier")}
              </BtnLink>
            </div>
          )}
        />
      )}

      <ConfirmDialog
        open={target !== null}
        onClose={() => setTarget(null)}
        onConfirm={confirmArchive}
        pending={action.pending}
        error={action.formError}
        tone={target?.archivedAt ? "primary" : "danger"}
        title={target ? `${target.archivedAt ? "Restaurer" : "Archiver"} « ${target.name} » ?` : ""}
        confirmLabel={target?.archivedAt ? tr("Restaurer") : tr("Archiver")}
        description={
          target?.archivedAt ? tr("Le plat reviendra dans la liste et pourra être affiché de nouveau sur la carte.") : tr("Le plat disparaît de la carte et des paniers. Son historique de commandes est conservé et vous pourrez le restaurer.")
        }
      />
    </>
  );
}

/** Reorder mode: move a dish up or down inside the displayed list (the full order is saved). */
function ReorderList({ products, category, categoryName }: { products: ProductAdminDTO[]; category: string; categoryName: Map<string, string> }) {
  const tr = useT();
  const [order, setOrder] = useState(() => products.map((p) => p.id));
  const action = useAdminAction();
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const visible = order.filter((id) => {
    const p = byId.get(id);
    return p && !p.archivedAt && (!category || p.category === category);
  });

  const move = (id: string, delta: -1 | 1) => {
    const at = visible.indexOf(id);
    const neighbour = visible[at + delta];
    if (!neighbour) return;
    const next = [...order];
    const i = next.indexOf(id);
    const j = next.indexOf(neighbour);
    [next[i], next[j]] = [next[j], next[i]];
    const previous = order;
    setOrder(next);
    void action.run(() => reorderProducts(next), { quiet: true, refresh: false }).then((r) => {
      if (!r.ok) {
        setOrder(previous);
        toast({ title: r.message, tone: "error" });
      }
    });
  };

  if (visible.length === 0) return <EmptyState icon="restaurant_menu" title={tr("Aucun plat à réorganiser")} description={tr("Choisissez une autre catégorie.")} />;
  return (
    <div>
      <p className="mb-2 text-body-sm text-on-surface-variant" aria-live="polite">
        {tr("Chaque déplacement est enregistré tout de suite. L'ordre s'applique à la carte de la boutique.")}
      </p>
      <ol className="divide-y divide-outline-variant/40 overflow-hidden rounded-xl border border-outline-variant/50 bg-surface-container-lowest">
        {visible.map((id, i) => {
          const p = byId.get(id)!;
          return (
            <li key={id} className="flex min-h-(--adm-row-h) items-center gap-3 px-3 py-1.5">
              <ProductThumb product={p} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-body-sm font-bold text-on-surface">{p.name}</p>
                <p className="truncate text-body-sm text-on-surface-variant">{categoryName.get(p.category) ?? p.category}</p>
              </div>
              <IconBtn icon="arrow_upward" label={tr("Monter {name}", { name: p.name })} disabled={i === 0 || action.pending} onClick={() => move(id, -1)} />
              <IconBtn icon="arrow_downward" label={tr("Descendre {name}", { name: p.name })} disabled={i === visible.length - 1 || action.pending} onClick={() => move(id, 1)} />
            </li>
          );
        })}
      </ol>
    </div>
  );
}

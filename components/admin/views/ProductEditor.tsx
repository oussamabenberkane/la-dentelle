"use client";

import { useFormat, useT } from "@/lib/i18n/client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { archiveProduct, restoreProduct, setProductAvailability, upsertProduct } from "@/app/actions/admin/catalogue";
import { Icon } from "@/components/ui/Icon";
import { toast } from "@/components/ui/Toast";
import type { ProductAdminDTO, ProductInput } from "@/lib/contracts/catalogue";
import { PRODUCT_AVAILABILITIES, type ProductAvailability, type ProductPopupMode } from "@/lib/contracts/enums";
import type { CategoryAdminDTO, LabelAdminDTO } from "@/lib/server/catalogue/admin-queries";
import { Btn, BtnLink, IconBtn } from "@/components/admin/ui/Btn";
import { ConfirmDialog } from "@/components/admin/ui/Dialog";
import { CheckField, InputField, NumberField, SelectField, TextAreaField } from "@/components/admin/ui/Fields";
import { ImageListUploader } from "@/components/admin/ui/ImageUploader";
import { BackLink, EmptyState } from "@/components/admin/ui/States";
import { EditorGrid, PageHeader, Panel } from "@/components/admin/ui/Layout";
import { ICON_CHOICES, IconPicker, TagInput } from "@/components/admin/ui/Pickers";
import { SaveBar } from "@/components/admin/ui/SaveBar";
import { SegmentedControl } from "@/components/admin/ui/SegmentedControl";
import { Badge } from "@/components/admin/ui/StatusBadge";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";
import { slugify } from "./slugify";

interface FormState {
  slug: string;
  name: string;
  nameAr: string;
  shortName: string;
  categoryId: string;
  price: number | null;
  sizes: { id: string; label: string; price: number | null }[];
  subtitle: string;
  description: string;
  story: string;
  badge: string;
  origin: string;
  locality: string;
  pairing: string;
  unit: string;
  labelIds: string[];
  tags: { icon: string; label: string }[];
  popularityBaseline: number | null;
  images: string[];
  icon: string | null;
  ingredients: string[];
  allergens: string[];
  serves: string;
  popupMode: ProductPopupMode;
}

const EMPTY: FormState = {
  slug: "",
  name: "",
  nameAr: "",
  shortName: "",
  categoryId: "",
  price: null,
  sizes: [],
  subtitle: "",
  description: "",
  story: "",
  badge: "",
  origin: "",
  locality: "",
  pairing: "",
  unit: "",
  labelIds: [],
  tags: [],
  popularityBaseline: 0,
  images: [],
  icon: null,
  ingredients: [],
  allergens: [],
  serves: "",
  popupMode: "auto",
};

function fromProduct(p: ProductAdminDTO): FormState {
  return {
    slug: p.slug,
    name: p.name,
    nameAr: p.nameAr,
    shortName: p.shortName,
    categoryId: p.category,
    price: p.price,
    sizes: p.sizes,
    subtitle: p.subtitle,
    description: p.description,
    story: p.story,
    badge: p.badge ?? "",
    origin: p.origin,
    locality: p.locality,
    pairing: p.pairing,
    unit: p.unit ?? "",
    labelIds: p.labels,
    tags: p.tags.map((t) => ({ icon: t.icon ?? "", label: t.label })),
    popularityBaseline: p.popularityBaseline,
    images: p.images,
    icon: p.icon ?? null,
    ingredients: p.ingredients,
    allergens: p.allergens,
    serves: p.serves,
    popupMode: p.popupMode,
  };
}

const AVAILABILITY_LABEL: Record<ProductAvailability, string> = { available: "Disponible", sold_out_today: "Épuisé aujourd'hui", hidden: "Masqué" };

/** Create or edit a dish: every product field except rating/reviews (hidden in v1). */
export function ProductEditor({ product, categories, labels }: { product: ProductAdminDTO | null; categories: CategoryAdminDTO[]; labels: LabelAdminDTO[] }) {
  const tr = useT();
  const fmt = useFormat();
  const router = useRouter();
  const isNew = product === null;
  const initial = useMemo(() => (product ? fromProduct(product) : { ...EMPTY, categoryId: categories[0]?.id ?? "" }), [product, categories]);
  const [form, setForm] = useState<FormState>(initial);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [availability, setAvailability] = useState<ProductAvailability>(product?.availability ?? "available");
  const [confirmArchive, setConfirmArchive] = useState(false);
  const save = useAdminAction();
  const side = useAdminAction();

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const err = (key: string) => save.fieldErrors[key] ?? null;

  if (categories.length === 0) {
    return (
      <>
        <PageHeader title={tr("Nouveau plat")} back={<BackLink href="/admin/carte">{tr("Carte")}</BackLink>} />
        <EmptyState icon="label" title={tr("Créez d'abord une catégorie")} description={tr("Chaque plat appartient à une catégorie (Pizzas, Tacos, Burgers…).")} action={<BtnLink href="/admin/categories" variant="primary" icon="add">{tr("Créer une catégorie")}</BtnLink>} />
      </>
    );
  }

  const submit = () => {
    const input: ProductInput = {
      ...(product ? { id: product.id } : {}),
      slug: form.slug,
      name: form.name,
      nameAr: form.nameAr,
      shortName: form.shortName || form.name.slice(0, 40),
      categoryId: form.categoryId,
      price: form.sizes.length > 0 ? Math.min(...form.sizes.map((s) => s.price ?? 0)) : (form.price ?? Number.NaN),
      sizes: form.sizes.map((s) => ({ id: s.id || slugify(s.label), label: s.label, price: s.price ?? 0 })),
      subtitle: form.subtitle,
      description: form.description,
      story: form.story,
      badge: form.badge,
      origin: form.origin,
      locality: form.locality,
      pairing: form.pairing,
      unit: form.unit,
      labelIds: form.labelIds,
      tags: form.tags.filter((t) => t.label.trim()).map((t) => ({ ...(t.icon ? { icon: t.icon } : {}), label: t.label })),
      popularityBaseline: form.popularityBaseline ?? 0,
      images: form.images,
      icon: form.icon,
      ingredients: form.ingredients,
      allergens: form.allergens,
      serves: form.serves,
      popupMode: form.popupMode,
    };
    void save.run(() => upsertProduct(input), {
      done: "Enregistré",
      onSuccess: (data) => {
        if (isNew) router.replace(`/admin/carte/${data.id}`);
      },
    });
  };

  const changeAvailability = (next: ProductAvailability) => {
    if (!product) return;
    const previous = availability;
    setAvailability(next);
    void side.run(() => setProductAvailability({ id: product.id, availability: next }), { done: AVAILABILITY_LABEL[next] }).then((r) => {
      if (!r.ok) {
        setAvailability(previous);
        toast({ title: r.message, tone: "error" });
      }
    });
  };

  const archived = Boolean(product?.archivedAt);
  const setSize = (i: number, patch: Partial<FormState["sizes"][number]>) => set("sizes", form.sizes.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const setTag = (i: number, patch: Partial<FormState["tags"][number]>) => set("tags", form.tags.map((t, j) => (j === i ? { ...t, ...patch } : t)));

  return (
    <>
      <PageHeader
        back={<BackLink href="/admin/carte">{tr("Carte")}</BackLink>}
        title={isNew ? tr("Nouveau plat") : form.name || product.name}
        description={isNew ? tr("Nom, prix, catégorie et photo suffisent pour commencer. Le reste peut venir plus tard.") : undefined}
        actions={
          product && (
            <>
              <BtnLink href={`/menu/${product.slug}`} variant="secondary" icon="open_in_new" target="_blank" rel="noopener">
                {tr("Voir sur la boutique")}
              </BtnLink>
            </>
          )
        }
      />
      {archived && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-lg bg-surface-container-high px-3 py-2 text-body-sm text-on-surface">
          <Icon name="inventory_2" size={18} />
          {tr("Ce plat est archivé : il n'apparaît plus sur la carte. Restaurez-le pour le modifier ou le remettre en vente.")}
        </p>
      )}

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
          <EditorGrid
            main={
              <fieldset disabled={archived} className="contents">
                <Panel title={tr("Présentation")}>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <InputField
                      label={tr("Nom du plat")}
                      required
                      value={form.name}
                      maxLength={120}
                      error={err("name")}
                      onChange={(e) => {
                        const name = e.target.value;
                        setForm((f) => ({ ...f, name, ...(slugTouched ? {} : { slug: slugify(name) }) }));
                      }}
                      containerClassName="md:col-span-2"
                    />
                    <InputField label={tr("Nom en arabe")} dir="rtl" lang="ar" value={form.nameAr} maxLength={120} error={err("nameAr")} onChange={(e) => set("nameAr", e.target.value)} containerClassName="md:col-span-2" />
                    <InputField label={tr("Nom court")} value={form.shortName} maxLength={40} error={err("shortName")} hint={tr("Affiché sur les cartes compactes du téléphone. Par défaut, le début du nom.")} onChange={(e) => set("shortName", e.target.value)} />
                    <InputField
                      label={tr("Adresse du plat")}
                      required
                      value={form.slug}
                      maxLength={80}
                      readOnly={!isNew}
                      error={err("slug")}
                      hint={isNew ? tr("Utilisée dans le lien /menu/… ; elle ne change plus ensuite.") : tr("Fixée à la création pour ne pas casser les liens partagés.")}
                      onChange={(e) => {
                        setSlugTouched(true);
                        set("slug", slugify(e.target.value));
                      }}
                    />
                    <SelectField label={tr("Catégorie")} required value={form.categoryId} error={err("categoryId")} onChange={(e) => set("categoryId", e.target.value)} options={categories.map((c) => ({ value: c.id, label: c.name }))} />
                    {form.sizes.length === 0 && <NumberField label={tr("Prix")} required suffix={tr("DA")} min={0} max={1_000_000} value={form.price} onChange={(v) => set("price", v)} error={err("price")} />}
                    <InputField label={tr("Sous-titre")} value={form.subtitle} maxLength={80} error={err("subtitle")} hint={tr("Une ligne sous le nom.")} onChange={(e) => set("subtitle", e.target.value)} containerClassName="md:col-span-2" />
                    <TextAreaField label={tr("Description")} rows={3} maxLength={600} value={form.description} error={err("description")} onChange={(e) => set("description", e.target.value)} containerClassName="md:col-span-2" hint={tr("{length} sur 600 caractères", { length: form.description.length })} />
                    <TextAreaField label={tr("Histoire du plat")} rows={4} maxLength={2000} value={form.story} error={err("story")} onChange={(e) => set("story", e.target.value)} containerClassName="md:col-span-2" hint={tr("Texte plus long affiché sur la fiche du plat.")} />
                  </div>
                </Panel>

                <Panel title={tr("Tailles")} description={tr("Pour un plat vendu en plusieurs tailles, chacune avec son prix. Sans taille, le prix unique s'applique.")}>
                  <div className="space-y-2">
                    {form.sizes.map((s, i) => (
                      <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-start gap-2">
                        <InputField label={tr("Taille {v0}", { v0: i + 1 })} placeholder={tr("Ex. XL")} value={s.label} maxLength={20} error={err(`sizes.${i}.label`) ?? err(`sizes.${i}.id`)} onChange={(e) => setSize(i, { label: e.target.value })} />
                        <NumberField label={tr("Prix")} suffix={tr("DA")} min={0} max={1_000_000} value={s.price} onChange={(v) => setSize(i, { price: v })} error={err(`sizes.${i}.price`)} />
                        <IconBtn icon="delete" variant="danger" label={tr("Retirer la taille {v0}", { v0: i + 1 })} onClick={() => set("sizes", form.sizes.filter((_, j) => j !== i))} />
                      </div>
                    ))}
                    {err("sizes") && <p role="alert" className="text-body-sm text-error">{err("sizes")}</p>}
                    {form.sizes.length < 6 && (
                      <Btn size="sm" icon="add" onClick={() => set("sizes", [...form.sizes, { id: "", label: "", price: null }])}>
                        {tr("Ajouter une taille")}
                      </Btn>
                    )}
                  </div>
                </Panel>

                <Panel title={tr("Fenêtre de choix")} description={tr("Ce qui se passe quand le client touche le bouton du plat sur une carte.")}>
                  <SelectField
                    label={tr("Comportement du bouton")}
                    value={form.popupMode}
                    error={err("popupMode")}
                    onChange={(e) => set("popupMode", e.target.value as ProductPopupMode)}
                    options={[
                      { value: "auto", label: form.sizes.length > 0 ? tr("Automatique : fenêtre des tailles") : tr("Automatique : ajout direct") },
                      { value: "popup", label: form.sizes.length > 0 ? tr("Fenêtre des tailles") : tr("Fenêtre avec quantité") },
                      { value: "page", label: tr("Ouvrir la fiche du plat") },
                    ]}
                    hint={
                      form.sizes.length > 0
                        ? tr("La fenêtre affiche la photo, le badge, les tailles avec leurs prix et la quantité. « Ouvrir la fiche du plat » renvoie vers la page du plat.")
                        : tr("Sans taille, l'ajout direct met le plat dans le panier en un geste. La fenêtre propose d'abord de choisir la quantité.")
                    }
                  />
                </Panel>

                <Panel title={tr("Photos")} description={tr("La première photo est la photo principale. Sans photo, l'icône ci-dessous est affichée.")}>
                  <div className="space-y-5">
                    <ImageListUploader label={tr("Photos du plat")} folder="products" values={form.images} onChange={(v) => set("images", v)} error={err("images")} />
                    <IconPicker label={tr("Icône de remplacement (sans photo)")} allowNone value={form.icon} onChange={(v) => set("icon", v)} />
                  </div>
                </Panel>

                <Panel title={tr("Détails")}>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <InputField label={tr("Origine")} value={form.origin} maxLength={60} error={err("origin")} onChange={(e) => set("origin", e.target.value)} />
                    <InputField label={tr("Localité")} value={form.locality} maxLength={60} error={err("locality")} onChange={(e) => set("locality", e.target.value)} />
                    <InputField label={tr("Accompagnement conseillé")} value={form.pairing} maxLength={80} error={err("pairing")} onChange={(e) => set("pairing", e.target.value)} />
                    <InputField label={tr("Portions")} value={form.serves} maxLength={60} error={err("serves")} hint={tr("Ex. « 1 personne ».")} onChange={(e) => set("serves", e.target.value)} />
                    <InputField label={tr("Unité de vente")} value={form.unit} maxLength={30} error={err("unit")} hint={tr("Ex. « pièce », « part ».")} onChange={(e) => set("unit", e.target.value)} />
                    <InputField label={tr("Badge")} value={form.badge} maxLength={30} error={err("badge")} hint={tr("Ex. « Nouveau », « Signature ».")} onChange={(e) => set("badge", e.target.value)} />
                    <NumberField label={tr("Popularité de départ")} min={0} max={1000} value={form.popularityBaseline} onChange={(v) => set("popularityBaseline", v)} error={err("popularityBaseline")} hint={tr("Ajoutée aux ventes des 30 derniers jours pour classer « Populaire ».")} />
                    <div className="md:col-span-2">
                      <TagInput label={tr("Ingrédients")} values={form.ingredients} onChange={(v) => set("ingredients", v)} max={30} error={err("ingredients")} hint={tr("Entrée ou virgule pour ajouter.")} />
                    </div>
                    <div className="md:col-span-2">
                      <TagInput label={tr("Allergènes")} values={form.allergens} onChange={(v) => set("allergens", v)} max={20} error={err("allergens")} placeholder={tr("Gluten, fruits à coque…")} />
                    </div>
                  </div>
                </Panel>

                <Panel title={tr("Étiquettes")} description={tr("Petites mentions affichées sur la fiche (jusqu'à 6).")}>
                  <div className="space-y-2">
                    {form.tags.map((t, i) => (
                      <div key={i} className="grid grid-cols-[1fr_auto] items-start gap-2 sm:grid-cols-[10rem_1fr_auto]">
                        <SelectField
                          label={<span className="sr-only">{tr("Icône de l'étiquette")}{" "}{i + 1}</span>}
                          value={t.icon}
                          onChange={(e) => setTag(i, { icon: e.target.value })}
                          placeholder={tr("Sans icône")}
                          options={ICON_CHOICES.map((c) => ({ value: c.name, label: c.label }))}
                          containerClassName="max-sm:col-span-2"
                        />
                        <InputField label={<span className="sr-only">{tr("Texte de l'étiquette")}{" "}{i + 1}</span>} placeholder={tr("Ex. Fait maison")} value={t.label} maxLength={40} error={err(`tags.${i}.label`)} onChange={(e) => setTag(i, { label: e.target.value })} />
                        <IconBtn icon="delete" variant="danger" label={tr("Retirer l'étiquette {v0}", { v0: i + 1 })} onClick={() => set("tags", form.tags.filter((_, j) => j !== i))} />
                      </div>
                    ))}
                    {form.tags.length < 6 && (
                      <Btn size="sm" icon="add" onClick={() => set("tags", [...form.tags, { icon: "", label: "" }])}>
                        {tr("Ajouter une étiquette")}
                      </Btn>
                    )}
                  </div>
                </Panel>
              </fieldset>
            }
            side={
              <>
                <fieldset disabled={archived} className="contents">
                <Panel title={tr("Aperçu")}>
                  <div className="overflow-hidden rounded-lg border border-outline-variant/50">
                    <div className="relative grid aspect-[4/3] place-items-center bg-surface-container text-primary">
                      {form.images[0] ? <Image src={form.images[0]} alt="" fill sizes="320px" className="object-cover" /> : <Icon name={form.icon ?? "restaurant"} size={40} />}
                    </div>
                    <div className="p-3">
                      <p className="text-body-md font-bold text-on-surface">{form.name || tr("Nom du plat")}</p>
                      <p className="text-body-sm text-on-surface-variant">{form.subtitle || tr("Sous-titre")}</p>
                      <p className="tabular mt-1 text-label-lg font-bold text-primary">{form.price === null ? "—" : fmt.price(form.price)}</p>
                    </div>
                  </div>
                </Panel>

                <Panel title={tr("Labels")}>
                  {labels.length === 0 ? (
                    <p className="text-body-sm text-on-surface-variant">
                      {tr("Aucun label n'existe encore.")}{" "}<Link className="font-bold text-primary underline" href="/admin/categories">{tr("Créer un label")}</Link>
                    </p>
                  ) : (
                    <div className="space-y-0.5">
                      {labels.map((l) => (
                        <CheckField key={l.id} label={l.name} checked={form.labelIds.includes(l.id)} onChange={(on) => set("labelIds", on ? [...form.labelIds, l.id] : form.labelIds.filter((x) => x !== l.id))} />
                      ))}
                    </div>
                  )}
                  {err("labelIds") && <p role="alert" className="mt-1 text-body-sm text-error">{err("labelIds")}</p>}
                </Panel>

                {product && (
                  <Panel title={tr("Disponibilité")} description={tr("Effet immédiat sur la boutique, sans passer par « Enregistrer ».")}>
                    <SegmentedControl<ProductAvailability>
                      aria-label={tr("Disponibilité")}
                      className="w-full [&>*]:flex-1"
                      value={availability}
                      onChange={changeAvailability}
                      options={PRODUCT_AVAILABILITIES.map((a) => ({ value: a, label: a === "sold_out_today" ? "Épuisé" : AVAILABILITY_LABEL[a] }))}
                    />
                    <p className="mt-2 text-body-sm text-on-surface-variant">
                      {availability === "sold_out_today" ? tr("Épuisé jusqu'à minuit (heure d'Alger).") : availability === "hidden" ? tr("Le plat n'est pas visible sur la carte.") : tr("Le plat peut être commandé.")}
                    </p>
                    {side.formError && <p role="alert" className="mt-1 text-body-sm text-error">{side.formError}</p>}
                  </Panel>
                )}

                </fieldset>
                {product && (
                  <Panel title={tr("Archivage")}>
                    <p className="mb-3 text-body-sm text-on-surface-variant">
                      {archived ? <Badge icon="inventory_2">Archivé</Badge> : tr("Retire le plat de la carte en conservant son historique de commandes.")}
                    </p>
                    <Btn variant={archived ? "secondary" : "danger"} icon={archived ? "restore_from_trash" : "inventory_2"} onClick={() => setConfirmArchive(true)} className="w-full">
                      {archived ? tr("Restaurer ce plat") : tr("Archiver ce plat")}
                    </Btn>
                  </Panel>
                )}
              </>
            }
          />

        {!archived && <SaveBar dirty={dirty} pending={save.pending} done={save.done} error={save.formError} onSave={submit} onReset={() => setForm(initial)} verb={isNew ? "Créer le plat" : "Enregistrer"} />}
      </form>

      {product && (
        <ConfirmDialog
          open={confirmArchive}
          onClose={() => setConfirmArchive(false)}
          pending={side.pending}
          error={side.formError}
          tone={archived ? "primary" : "danger"}
          title={`${archived ? "Restaurer" : "Archiver"} « ${product.name} » ?`}
          confirmLabel={archived ? tr("Restaurer") : tr("Archiver")}
          description={archived ? tr("Le plat reviendra dans la liste de la carte.") : tr("Le plat disparaît de la carte et des paniers. Vous pourrez le restaurer.")}
          onConfirm={() => side.run(() => (archived ? restoreProduct(product.id) : archiveProduct(product.id)), { done: archived ? "Restauré" : "Archivé", onSuccess: () => setConfirmArchive(false) })}
        />
      )}
    </>
  );
}

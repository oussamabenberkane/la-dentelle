"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { archiveProduct, restoreProduct, setProductAvailability, upsertProduct } from "@/app/actions/admin/catalogue";
import { Icon } from "@/components/ui/Icon";
import { toast } from "@/components/ui/Toast";
import type { ProductAdminDTO, ProductInput } from "@/lib/contracts/catalogue";
import { PRODUCT_AVAILABILITIES, type ProductAvailability } from "@/lib/contracts/enums";
import { formatPrice } from "@/lib/format";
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
}

const EMPTY: FormState = {
  slug: "",
  name: "",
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
};

function fromProduct(p: ProductAdminDTO): FormState {
  return {
    slug: p.slug,
    name: p.name,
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
  };
}

const AVAILABILITY_LABEL: Record<ProductAvailability, string> = { available: "Disponible", sold_out_today: "Épuisé aujourd'hui", hidden: "Masqué" };

/** Create or edit a dish: every product field except rating/reviews (hidden in v1). */
export function ProductEditor({ product, categories, labels }: { product: ProductAdminDTO | null; categories: CategoryAdminDTO[]; labels: LabelAdminDTO[] }) {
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
        <PageHeader title="Nouveau plat" back={<BackLink href="/admin/carte">Carte</BackLink>} />
        <EmptyState icon="label" title="Créez d'abord une catégorie" description="Chaque plat appartient à une catégorie (Pizzas, Tacos, Burgers…)." action={<BtnLink href="/admin/categories" variant="primary" icon="add">Créer une catégorie</BtnLink>} />
      </>
    );
  }

  const submit = () => {
    const input: ProductInput = {
      ...(product ? { id: product.id } : {}),
      slug: form.slug,
      name: form.name,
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
        back={<BackLink href="/admin/carte">Carte</BackLink>}
        title={isNew ? "Nouveau plat" : form.name || product.name}
        description={isNew ? "Nom, prix, catégorie et photo suffisent pour commencer. Le reste peut venir plus tard." : undefined}
        actions={
          product && (
            <>
              <BtnLink href={`/menu/${product.slug}`} variant="secondary" icon="open_in_new" target="_blank" rel="noopener">
                Voir sur la boutique
              </BtnLink>
            </>
          )
        }
      />
      {archived && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-lg bg-surface-container-high px-3 py-2 text-body-sm text-on-surface">
          <Icon name="inventory_2" size={18} />
          Ce plat est archivé : il n&apos;apparaît plus sur la carte. Restaurez-le pour le modifier ou le remettre en vente.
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
                <Panel title="Présentation">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <InputField
                      label="Nom du plat"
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
                    <InputField label="Nom court" value={form.shortName} maxLength={40} error={err("shortName")} hint="Affiché sur les cartes compactes du téléphone. Par défaut, le début du nom." onChange={(e) => set("shortName", e.target.value)} />
                    <InputField
                      label="Adresse du plat"
                      required
                      value={form.slug}
                      maxLength={80}
                      readOnly={!isNew}
                      error={err("slug")}
                      hint={isNew ? "Utilisée dans le lien /menu/… ; elle ne change plus ensuite." : "Fixée à la création pour ne pas casser les liens partagés."}
                      onChange={(e) => {
                        setSlugTouched(true);
                        set("slug", slugify(e.target.value));
                      }}
                    />
                    <SelectField label="Catégorie" required value={form.categoryId} error={err("categoryId")} onChange={(e) => set("categoryId", e.target.value)} options={categories.map((c) => ({ value: c.id, label: c.name }))} />
                    {form.sizes.length === 0 && <NumberField label="Prix" required suffix="DA" min={0} max={1_000_000} value={form.price} onChange={(v) => set("price", v)} error={err("price")} />}
                    <InputField label="Sous-titre" value={form.subtitle} maxLength={80} error={err("subtitle")} hint="Une ligne sous le nom." onChange={(e) => set("subtitle", e.target.value)} containerClassName="md:col-span-2" />
                    <TextAreaField label="Description" rows={3} maxLength={600} value={form.description} error={err("description")} onChange={(e) => set("description", e.target.value)} containerClassName="md:col-span-2" hint={`${form.description.length} sur 600 caractères`} />
                    <TextAreaField label="Histoire du plat" rows={4} maxLength={2000} value={form.story} error={err("story")} onChange={(e) => set("story", e.target.value)} containerClassName="md:col-span-2" hint="Texte plus long affiché sur la fiche du plat." />
                  </div>
                </Panel>

                <Panel title="Tailles" description="Pour un plat vendu en plusieurs tailles, chacune avec son prix. Sans taille, le prix unique s'applique.">
                  <div className="space-y-2">
                    {form.sizes.map((s, i) => (
                      <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-start gap-2">
                        <InputField label={`Taille ${i + 1}`} placeholder="Ex. XL" value={s.label} maxLength={20} error={err(`sizes.${i}.label`) ?? err(`sizes.${i}.id`)} onChange={(e) => setSize(i, { label: e.target.value })} />
                        <NumberField label="Prix" suffix="DA" min={0} max={1_000_000} value={s.price} onChange={(v) => setSize(i, { price: v })} error={err(`sizes.${i}.price`)} />
                        <IconBtn icon="delete" variant="danger" label={`Retirer la taille ${i + 1}`} onClick={() => set("sizes", form.sizes.filter((_, j) => j !== i))} />
                      </div>
                    ))}
                    {err("sizes") && <p role="alert" className="text-body-sm text-error">{err("sizes")}</p>}
                    {form.sizes.length < 6 && (
                      <Btn size="sm" icon="add" onClick={() => set("sizes", [...form.sizes, { id: "", label: "", price: null }])}>
                        Ajouter une taille
                      </Btn>
                    )}
                  </div>
                </Panel>

                <Panel title="Photos" description="La première photo est la photo principale. Sans photo, l'icône ci-dessous est affichée.">
                  <div className="space-y-5">
                    <ImageListUploader label="Photos du plat" folder="products" values={form.images} onChange={(v) => set("images", v)} error={err("images")} />
                    <IconPicker label="Icône de remplacement (sans photo)" allowNone value={form.icon} onChange={(v) => set("icon", v)} />
                  </div>
                </Panel>

                <Panel title="Détails">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <InputField label="Origine" value={form.origin} maxLength={60} error={err("origin")} onChange={(e) => set("origin", e.target.value)} />
                    <InputField label="Localité" value={form.locality} maxLength={60} error={err("locality")} onChange={(e) => set("locality", e.target.value)} />
                    <InputField label="Accompagnement conseillé" value={form.pairing} maxLength={80} error={err("pairing")} onChange={(e) => set("pairing", e.target.value)} />
                    <InputField label="Portions" value={form.serves} maxLength={60} error={err("serves")} hint="Ex. « 1 personne »." onChange={(e) => set("serves", e.target.value)} />
                    <InputField label="Unité de vente" value={form.unit} maxLength={30} error={err("unit")} hint="Ex. « pièce », « part »." onChange={(e) => set("unit", e.target.value)} />
                    <InputField label="Badge" value={form.badge} maxLength={30} error={err("badge")} hint="Ex. « Nouveau », « Signature »." onChange={(e) => set("badge", e.target.value)} />
                    <NumberField label="Popularité de départ" min={0} max={1000} value={form.popularityBaseline} onChange={(v) => set("popularityBaseline", v)} error={err("popularityBaseline")} hint="Ajoutée aux ventes des 30 derniers jours pour classer « Populaire »." />
                    <div className="md:col-span-2">
                      <TagInput label="Ingrédients" values={form.ingredients} onChange={(v) => set("ingredients", v)} max={30} error={err("ingredients")} hint="Entrée ou virgule pour ajouter." />
                    </div>
                    <div className="md:col-span-2">
                      <TagInput label="Allergènes" values={form.allergens} onChange={(v) => set("allergens", v)} max={20} error={err("allergens")} placeholder="Gluten, fruits à coque…" />
                    </div>
                  </div>
                </Panel>

                <Panel title="Étiquettes" description="Petites mentions affichées sur la fiche (jusqu'à 6).">
                  <div className="space-y-2">
                    {form.tags.map((t, i) => (
                      <div key={i} className="grid grid-cols-[1fr_auto] items-start gap-2 sm:grid-cols-[10rem_1fr_auto]">
                        <SelectField
                          label={<span className="sr-only">Icône de l&apos;étiquette {i + 1}</span>}
                          value={t.icon}
                          onChange={(e) => setTag(i, { icon: e.target.value })}
                          placeholder="Sans icône"
                          options={ICON_CHOICES.map((c) => ({ value: c.name, label: c.label }))}
                          containerClassName="max-sm:col-span-2"
                        />
                        <InputField label={<span className="sr-only">Texte de l&apos;étiquette {i + 1}</span>} placeholder="Ex. Fait maison" value={t.label} maxLength={40} error={err(`tags.${i}.label`)} onChange={(e) => setTag(i, { label: e.target.value })} />
                        <IconBtn icon="delete" variant="danger" label={`Retirer l'étiquette ${i + 1}`} onClick={() => set("tags", form.tags.filter((_, j) => j !== i))} />
                      </div>
                    ))}
                    {form.tags.length < 6 && (
                      <Btn size="sm" icon="add" onClick={() => set("tags", [...form.tags, { icon: "", label: "" }])}>
                        Ajouter une étiquette
                      </Btn>
                    )}
                  </div>
                </Panel>
              </fieldset>
            }
            side={
              <>
                <fieldset disabled={archived} className="contents">
                <Panel title="Aperçu">
                  <div className="overflow-hidden rounded-lg border border-outline-variant/50">
                    <div className="relative grid aspect-[4/3] place-items-center bg-surface-container text-primary">
                      {form.images[0] ? <Image src={form.images[0]} alt="" fill sizes="320px" className="object-cover" /> : <Icon name={form.icon ?? "restaurant"} size={40} />}
                    </div>
                    <div className="p-3">
                      <p className="text-body-md font-bold text-on-surface">{form.name || "Nom du plat"}</p>
                      <p className="text-body-sm text-on-surface-variant">{form.subtitle || "Sous-titre"}</p>
                      <p className="tabular mt-1 text-label-lg font-bold text-primary">{form.price === null ? "—" : formatPrice(form.price)}</p>
                    </div>
                  </div>
                </Panel>

                <Panel title="Labels">
                  {labels.length === 0 ? (
                    <p className="text-body-sm text-on-surface-variant">
                      Aucun label n&apos;existe encore. <Link className="font-bold text-primary underline" href="/admin/categories">Créer un label</Link>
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
                  <Panel title="Disponibilité" description="Effet immédiat sur la boutique, sans passer par « Enregistrer ».">
                    <SegmentedControl<ProductAvailability>
                      aria-label="Disponibilité"
                      className="w-full [&>*]:flex-1"
                      value={availability}
                      onChange={changeAvailability}
                      options={PRODUCT_AVAILABILITIES.map((a) => ({ value: a, label: a === "sold_out_today" ? "Épuisé" : AVAILABILITY_LABEL[a] }))}
                    />
                    <p className="mt-2 text-body-sm text-on-surface-variant">
                      {availability === "sold_out_today" ? "Épuisé jusqu'à minuit (heure d'Alger)." : availability === "hidden" ? "Le plat n'est pas visible sur la carte." : "Le plat peut être commandé."}
                    </p>
                    {side.formError && <p role="alert" className="mt-1 text-body-sm text-error">{side.formError}</p>}
                  </Panel>
                )}

                </fieldset>
                {product && (
                  <Panel title="Archivage">
                    <p className="mb-3 text-body-sm text-on-surface-variant">
                      {archived ? <Badge icon="inventory_2">Archivé</Badge> : "Retire le plat de la carte en conservant son historique de commandes."}
                    </p>
                    <Btn variant={archived ? "secondary" : "danger"} icon={archived ? "restore_from_trash" : "inventory_2"} onClick={() => setConfirmArchive(true)} className="w-full">
                      {archived ? "Restaurer ce plat" : "Archiver ce plat"}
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
          confirmLabel={archived ? "Restaurer" : "Archiver"}
          description={archived ? "Le plat reviendra dans la liste de la carte." : "Le plat disparaît de la carte et des paniers. Vous pourrez le restaurer."}
          onConfirm={() => side.run(() => (archived ? restoreProduct(product.id) : archiveProduct(product.id)), { done: archived ? "Restauré" : "Archivé", onSuccess: () => setConfirmArchive(false) })}
        />
      )}
    </>
  );
}

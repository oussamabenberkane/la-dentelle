"use client";

import { useT } from "@/lib/i18n/client";
import { useState } from "react";
import { deleteCategory, deleteLabel, reorderCategories, upsertCategory, upsertLabel } from "@/app/actions/admin/catalogue";
import { Icon } from "@/components/ui/Icon";
import { toast } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";
import type { Tone } from "@/lib/contracts/enums";
import type { CategoryAdminDTO, LabelAdminDTO } from "@/lib/server/catalogue/admin-queries";
import { Btn, IconBtn } from "@/components/admin/ui/Btn";
import { ConfirmDialog, Dialog } from "@/components/admin/ui/Dialog";
import { FormError, InputField } from "@/components/admin/ui/Fields";
import { PageHeader, Panel } from "@/components/admin/ui/Layout";
import { IconPicker, TonePicker } from "@/components/admin/ui/Pickers";
import { EmptyState } from "@/components/admin/ui/States";
import { TONE_STYLE } from "@/components/admin/ui/tones";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";
import { slugify } from "./slugify";

type CategoryTarget = { mode: "new" } | { mode: "edit"; category: CategoryAdminDTO };
type LabelTarget = { mode: "new" } | { mode: "edit"; label: LabelAdminDTO };

export function CategoriesView({ categories, labels }: { categories: CategoryAdminDTO[]; labels: LabelAdminDTO[] }) {
  const tr = useT();
  const [catDialog, setCatDialog] = useState<CategoryTarget | null>(null);
  const [labelDialog, setLabelDialog] = useState<LabelTarget | null>(null);
  const [delCat, setDelCat] = useState<CategoryAdminDTO | null>(null);
  const [delLabel, setDelLabel] = useState<LabelAdminDTO | null>(null);
  const reorder = useAdminAction();
  const del = useAdminAction();

  const move = (i: number, delta: -1 | 1) => {
    const ids = categories.map((c) => c.id);
    const j = i + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    void reorder.run(() => reorderCategories(ids), { quiet: true }).then((r) => !r.ok && toast({ title: r.message, tone: "error" }));
  };

  return (
    <>
      <PageHeader title={tr("Catégories et labels")} description={tr("Les catégories organisent la carte ; les labels sont des mentions transversales (Végétarien, Sans gluten…).")} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel
          title={tr("Catégories")}
          description={tr("Dans l'ordre d'affichage de la carte.")}
          bodyClassName="p-0"
          actions={
            <Btn size="sm" variant="primary" icon="add" onClick={() => setCatDialog({ mode: "new" })}>
              {tr("Ajouter une catégorie")}
            </Btn>
          }
        >
          {categories.length === 0 ? (
            <EmptyState className="m-4" icon="label" title={tr("Aucune catégorie")} description={tr("Sans catégorie, les plats ne peuvent pas être classés sur la carte.")} action={<Btn variant="primary" icon="add" onClick={() => setCatDialog({ mode: "new" })}>{tr("Ajouter une catégorie")}</Btn>} />
          ) : (
            <ul className="divide-y divide-outline-variant/40">
              {categories.map((c, i) => (
                <li key={c.id} className="flex min-h-(--adm-row-h) items-center gap-3 px-3 py-1.5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-container text-primary">
                    <Icon name={c.icon} size={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body-sm font-bold text-on-surface">{c.name}</p>
                    <p className="text-body-sm text-on-surface-variant">
                      {c.short} · {c.productCount} {c.productCount > 1 ? tr("plats") : tr("plat")}
                    </p>
                  </div>
                  <IconBtn icon="arrow_upward" label={tr("Monter {name}", { name: c.name })} disabled={i === 0 || reorder.pending} onClick={() => move(i, -1)} />
                  <IconBtn icon="arrow_downward" label={tr("Descendre {name}", { name: c.name })} disabled={i === categories.length - 1 || reorder.pending} onClick={() => move(i, 1)} />
                  <IconBtn icon="edit" label={tr("Modifier {name}", { name: c.name })} onClick={() => setCatDialog({ mode: "edit", category: c })} />
                  <IconBtn icon="delete" variant="danger" label={tr("Supprimer {name}", { name: c.name })} onClick={() => { del.clear(); setDelCat(c); }} />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title={tr("Labels")}
          description={tr("Un plat peut en porter plusieurs.")}
          bodyClassName="p-0"
          actions={
            <Btn size="sm" variant="primary" icon="add" onClick={() => setLabelDialog({ mode: "new" })}>
              {tr("Ajouter un label")}
            </Btn>
          }
        >
          {labels.length === 0 ? (
            <EmptyState className="m-4" icon="label" title={tr("Aucun label")} description={tr("Ajoutez par exemple « Végétarien » ou « Sans gluten » pour aider vos clients à choisir.")} action={<Btn variant="primary" icon="add" onClick={() => setLabelDialog({ mode: "new" })}>{tr("Ajouter un label")}</Btn>} />
          ) : (
            <ul className="divide-y divide-outline-variant/40">
              {labels.map((l) => (
                <li key={l.id} className="flex min-h-(--adm-row-h) items-center gap-3 px-3 py-1.5">
                  <span className={cn("inline-flex min-h-7 items-center gap-1.5 rounded-full px-2.5 text-label-md font-bold", TONE_STYLE[l.tone].chip)}>
                    {l.icon ? <Icon name={l.icon} size={14} /> : <span aria-hidden className={cn("size-2 rounded-full", TONE_STYLE[l.tone].dot)} />}
                    {l.name}
                  </span>
                  <p className="min-w-0 flex-1 truncate text-body-sm text-on-surface-variant">
                    {tr(TONE_STYLE[l.tone].name)} · {l.productCount} {l.productCount > 1 ? tr("plats") : tr("plat")}
                  </p>
                  <IconBtn icon="edit" label={tr("Modifier {name}", { name: l.name })} onClick={() => setLabelDialog({ mode: "edit", label: l })} />
                  <IconBtn icon="delete" variant="danger" label={tr("Supprimer {name}", { name: l.name })} onClick={() => { del.clear(); setDelLabel(l); }} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <CategoryDialog target={catDialog} onClose={() => setCatDialog(null)} />
      <LabelDialog target={labelDialog} onClose={() => setLabelDialog(null)} />

      <ConfirmDialog
        open={delCat !== null}
        onClose={() => setDelCat(null)}
        pending={del.pending}
        error={del.formError}
        title={delCat ? tr("Supprimer la catégorie « {name} » ?", { name: delCat.name }) : ""}
        confirmLabel={tr("Supprimer")}
        description={delCat && delCat.productCount > 0 ? tr("{productCount} plat(s), archivés compris, utilisent encore cette catégorie : déplacez-les d'abord, sinon la suppression sera refusée.", { productCount: delCat.productCount }) : tr("Cette catégorie est vide. La suppression est définitive.")}
        onConfirm={() => delCat && del.run(() => deleteCategory(delCat.id), { done: "Supprimée", onSuccess: () => setDelCat(null) })}
      />
      <ConfirmDialog
        open={delLabel !== null}
        onClose={() => setDelLabel(null)}
        pending={del.pending}
        error={del.formError}
        title={delLabel ? tr("Supprimer le label « {name} » ?", { name: delLabel.name }) : ""}
        confirmLabel={tr("Supprimer")}
        description={delLabel && delLabel.productCount > 0 ? tr("Il sera retiré des {productCount} plat(s) qui le portent.", { productCount: delLabel.productCount }) : tr("Aucun plat ne porte ce label.")}
        onConfirm={() => delLabel && del.run(() => deleteLabel(delLabel.id), { done: "Supprimé", onSuccess: () => setDelLabel(null) })}
      />
    </>
  );
}

function CategoryDialog({ target, onClose }: { target: CategoryTarget | null; onClose: () => void }) {
  const tr = useT();
  const edit = target?.mode === "edit" ? target.category : null;
  // Remount the form each time the dialog opens so it starts from the right values.
  return (
    <Dialog open={target !== null} onClose={onClose} title={edit ? tr("Modifier « {name} »", { name: edit.name }) : tr("Nouvelle catégorie")}>
      {target && <CategoryForm key={edit?.id ?? "new"} edit={edit} onClose={onClose} />}
    </Dialog>
  );
}

function CategoryForm({ edit, onClose }: { edit: CategoryAdminDTO | null; onClose: () => void }) {
  const tr = useT();
  const [name, setName] = useState(edit?.name ?? "");
  const [nameAr, setNameAr] = useState(edit?.nameAr ?? "");
  const [short, setShort] = useState(edit?.short ?? "");
  const [icon, setIcon] = useState<string | null>(edit?.icon ?? "restaurant");
  const [id, setId] = useState(edit?.id ?? "");
  const [idTouched, setIdTouched] = useState(false);
  const a = useAdminAction();
  const submit = () =>
    a.run(() => upsertCategory({ id, name, nameAr, short: short || name.slice(0, 24), icon: icon ?? "restaurant" }), { done: "Enregistré", onSuccess: onClose });
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <InputField
        label={tr("Nom")}
        required
        data-autofocus=""
        value={name}
        maxLength={60}
        error={a.fieldErrors.name}
        onChange={(e) => {
          setName(e.target.value);
          if (!edit && !idTouched) setId(slugify(e.target.value));
        }}
      />
      <InputField label={tr("Nom en arabe")} dir="rtl" lang="ar" value={nameAr} maxLength={60} error={a.fieldErrors.nameAr} onChange={(e) => setNameAr(e.target.value)} />
      <InputField label={tr("Nom court")} value={short} maxLength={24} error={a.fieldErrors.short} hint={tr("Affiché sur les petits boutons du téléphone.")} onChange={(e) => setShort(e.target.value)} />
      <InputField
        label={tr("Identifiant")}
        value={id}
        readOnly={Boolean(edit)}
        maxLength={80}
        error={a.fieldErrors.id}
        hint={edit ? tr("Fixé à la création.") : tr("Utilisé dans les liens ; il ne change plus ensuite.")}
        onChange={(e) => {
          setIdTouched(true);
          setId(slugify(e.target.value));
        }}
      />
      <IconPicker label={tr("Icône")} value={icon} onChange={setIcon} />
      <FormError message={a.formError} />
      <div className="flex justify-end gap-2 pt-1">
        <Btn variant="secondary" onClick={onClose} disabled={a.pending}>
          {tr("Annuler")}
        </Btn>
        <Btn type="submit" variant="primary" icon="check" loading={a.pending}>
          {tr("Enregistrer")}
        </Btn>
      </div>
    </form>
  );
}

function LabelDialog({ target, onClose }: { target: LabelTarget | null; onClose: () => void }) {
  const tr = useT();
  const edit = target?.mode === "edit" ? target.label : null;
  return (
    <Dialog open={target !== null} onClose={onClose} title={edit ? tr("Modifier « {name} »", { name: edit.name }) : tr("Nouveau label")}>
      {target && <LabelForm key={edit?.id ?? "new"} edit={edit} onClose={onClose} />}
    </Dialog>
  );
}

function LabelForm({ edit, onClose }: { edit: LabelAdminDTO | null; onClose: () => void }) {
  const tr = useT();
  const [name, setName] = useState(edit?.name ?? "");
  const [nameAr, setNameAr] = useState(edit?.nameAr ?? "");
  const [tone, setTone] = useState<Tone>(edit?.tone ?? "primary");
  const [icon, setIcon] = useState<string | null>(edit?.icon ?? null);
  const [id, setId] = useState(edit?.id ?? "");
  const [idTouched, setIdTouched] = useState(false);
  const a = useAdminAction();
  const submit = () => a.run(() => upsertLabel({ id, name, nameAr, tone, icon }), { done: "Enregistré", onSuccess: onClose });
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <InputField
        label={tr("Nom")}
        required
        data-autofocus=""
        value={name}
        maxLength={40}
        error={a.fieldErrors.name}
        onChange={(e) => {
          setName(e.target.value);
          if (!edit && !idTouched) setId(slugify(e.target.value));
        }}
      />
      <InputField label={tr("Nom en arabe")} dir="rtl" lang="ar" value={nameAr} maxLength={40} error={a.fieldErrors.nameAr} onChange={(e) => setNameAr(e.target.value)} />
      <InputField label={tr("Identifiant")} value={id} readOnly={Boolean(edit)} maxLength={80} error={a.fieldErrors.id} hint={edit ? tr("Fixé à la création.") : tr("Utilisé en interne ; il ne change plus ensuite.")} onChange={(e) => { setIdTouched(true); setId(slugify(e.target.value)); }} />
      <TonePicker value={tone} onChange={setTone} label={tr("Couleur du label")} />
      <IconPicker label={tr("Icône (facultative)")} allowNone value={icon} onChange={setIcon} />
      <div className="flex items-center gap-2 rounded-lg bg-surface-container-low px-3 py-2 text-body-sm">
        <span className="text-on-surface-variant">{tr("Aperçu")}</span>
        <span className={cn("inline-flex min-h-7 items-center gap-1.5 rounded-full px-2.5 text-label-md font-bold", TONE_STYLE[tone].chip)}>
          {icon ? <Icon name={icon} size={14} /> : <span aria-hidden className={cn("size-2 rounded-full", TONE_STYLE[tone].dot)} />}
          {name || "Nom du label"}
        </span>
      </div>
      <FormError message={a.formError} />
      <div className="flex justify-end gap-2 pt-1">
        <Btn variant="secondary" onClick={onClose} disabled={a.pending}>
          {tr("Annuler")}
        </Btn>
        <Btn type="submit" variant="primary" icon="check" loading={a.pending}>
          {tr("Enregistrer")}
        </Btn>
      </div>
    </form>
  );
}

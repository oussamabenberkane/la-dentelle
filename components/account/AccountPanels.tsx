"use client";

import { useState } from "react";
import { deleteAddress, deleteMyAccount, saveAddress, setDefaultAddress, updateProfile } from "@/app/actions/account";
import { DELETE_ACCOUNT_CONFIRMATION } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import type { AddressDTO, CustomerProfileDTO } from "@/lib/contracts/account";
import { useT } from "@/lib/i18n/client";
import { LocationPicker } from "@/components/map/LocationPicker";
import { formatPhone, isValidAlgerianMobile } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { toast } from "@/components/ui/Toast";

export const ADDRESS_ICON: Record<AddressDTO["icon"], string> = { home: "home", work: "apartment", villa: "villa" };

type Fields = Record<string, string | undefined>;

// ------------------------------------------------------------------ Profile edit
export function ProfileSheet({ profile, open, onClose }: { profile: CustomerProfileDTO; open: boolean; onClose: () => void }) {
  const t = useT();
  const [form, setForm] = useState({ firstName: profile.firstName, lastName: profile.lastName, phone: profile.phone ? formatPhone(profile.phone) : "" });
  const [errors, setErrors] = useState<Fields>({});
  const [pending, setPending] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    const errs: Fields = {};
    if (form.firstName.trim().length < 2) errs.firstName = "Prénom requis.";
    if (form.lastName.trim().length < 2) errs.lastName = "Nom requis.";
    if (!isValidAlgerianMobile(form.phone)) errs.phone = "Numéro algérien invalide (ex. 550 12 34 56).";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setPending(true);
    const res = await updateProfile({ firstName: form.firstName.trim(), lastName: form.lastName.trim(), phone: form.phone });
    setPending(false);
    if (!res.ok) return setErrors({ ...res.fieldErrors, form: res.fieldErrors ? undefined : res.message });
    toast({ title: "Profil mis à jour", icon: "check" });
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Informations personnelles"
      footer={
        <Button variant="solid" size="lg" className="w-full" icon="check" loading={pending} onClick={save}>
          {t("Enregistrer")}
        </Button>
      }
    >
      <form
        className="grid gap-4 pb-2 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <TextField label="Prénom" value={form.firstName} onChange={set("firstName")} error={errors.firstName} autoComplete="given-name" />
        <TextField label="Nom" value={form.lastName} onChange={set("lastName")} error={errors.lastName} autoComplete="family-name" />
        <TextField label="Téléphone" type="tel" dir="ltr" icon="call" value={form.phone} onChange={set("phone")} error={errors.phone} containerClassName="sm:col-span-2" autoComplete="tel-national" />
        <TextField label="Email" type="email" dir="ltr" icon="mail" value={profile.email} readOnly disabled containerClassName="sm:col-span-2" />
        {errors.form && (
          <p role="alert" className="text-body-sm text-error sm:col-span-2">
            {t(errors.form)}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

// ------------------------------------------------------------------ Address edit
export function AddressSheet({ profile, address, open, onClose }: { profile: CustomerProfileDTO; address: AddressDTO | null; open: boolean; onClose: () => void }) {
  const t = useT();
  const [form, setForm] = useState({
    label: address?.label ?? "",
    point: address && address.lat !== null && address.lng !== null ? { lat: address.lat, lng: address.lng } : null,
    area: address?.area ?? "",
    street: address?.street ?? "",
    building: address?.building ?? "",
    instructions: address?.instructions ?? "",
    icon: address?.icon ?? ("home" as AddressDTO["icon"]),
  });
  const [makeDefault, setMakeDefault] = useState(address ? profile.defaultAddressId === address.id : profile.addresses.length === 0);
  const [errors, setErrors] = useState<Fields>({});
  const [pending, setPending] = useState(false);
  const set = (k: "label" | "street" | "building" | "instructions") => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    const errs: Fields = {};
    if (form.label.trim().length < 2) errs.label = "Donnez un nom à cette adresse.";
    if (!form.point) errs.point = "Placez le point de livraison : position actuelle, recherche ou carte.";
    if (form.street.trim().length < 3) errs.street = "Indiquez la rue ou le quartier.";
    setErrors(errs);
    if (Object.keys(errs).length || !form.point) return;
    setPending(true);
    const { point, ...fields } = form;
    const res = await saveAddress({ id: address?.id, ...fields, ...point, label: form.label.trim(), street: form.street.trim(), makeDefault });
    setPending(false);
    if (!res.ok) return setErrors({ ...res.fieldErrors, form: res.fieldErrors ? undefined : res.message });
    toast({ title: address ? "Adresse modifiée" : "Adresse ajoutée", description: form.label, icon: "location_on" });
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={address ? "Modifier l'adresse" : "Nouvelle adresse"}
      footer={
        <Button variant="solid" size="lg" className="w-full" icon="check" loading={pending} onClick={save}>
          {t("Enregistrer")}
        </Button>
      }
    >
      <div className="grid gap-4 pb-2 sm:grid-cols-2">
        <TextField label="Nom de l'adresse" value={form.label} onChange={set("label")} error={errors.label} />
        <div className="flex flex-col gap-1.5">
          <span className="text-label-md font-bold">{t("Type")}</span>
          <div className="flex gap-2" role="radiogroup" aria-label={t("Type")}>
            {(["home", "work", "villa"] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                role="radio"
                aria-checked={form.icon === kind}
                aria-label={t(kind === "home" ? "Domicile" : kind === "work" ? "Bureau" : "Villa")}
                onClick={() => setForm((f) => ({ ...f, icon: kind }))}
                className={cn("grid h-12 flex-1 place-items-center rounded-lg transition-colors", form.icon === kind ? "bg-primary text-on-primary" : "bg-surface-container-low text-on-surface-variant")}
              >
                <Icon name={ADDRESS_ICON[kind]} size={20} />
              </button>
            ))}
          </div>
        </div>
        <div className="sm:col-span-2">
          <LocationPicker
            value={form.point}
            onChange={({ lat, lng, area, street }) => {
              setForm((f) => ({ ...f, point: { lat, lng }, area, street: street || f.street }));
              setErrors((e) => ({ ...e, point: undefined }));
            }}
            error={errors.point ?? errors.lat ?? errors.lng}
          />
        </div>
        <TextField label="Rue ou quartier" value={form.street} onChange={set("street")} error={errors.street} containerClassName="sm:col-span-2" />
        <TextField label="Bâtiment, étage, porte" value={form.building} onChange={set("building")} error={errors.building} containerClassName="sm:col-span-2" />
        <TextField label="Instructions pour le livreur" value={form.instructions} onChange={set("instructions")} error={errors.instructions} containerClassName="sm:col-span-2" />
        <label className="flex min-h-8 items-center gap-2.5 text-body-sm text-on-surface-variant sm:col-span-2">
          <input type="checkbox" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} />
          {t("Utiliser comme adresse par défaut")}
        </label>
        {errors.form && (
          <p role="alert" className="text-body-sm text-error sm:col-span-2">
            {t(errors.form)}
          </p>
        )}
      </div>
    </Sheet>
  );
}

// ------------------------------------------------------------------ Panels
export function AddressesPanel({ profile, onEdit }: { profile: CustomerProfileDTO; onEdit: (a: AddressDTO | null) => void }) {
  const t = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (id: string, fn: () => Promise<{ ok: boolean; message?: string }>, done: () => void) => {
    setBusy(id);
    const res = await fn();
    setBusy(null);
    if (res.ok) done();
    else toast({ title: "Action impossible", description: res.message, tone: "error" });
  };

  if (profile.addresses.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-outline-variant p-5 text-center text-body-sm text-on-surface-variant">
        {t("Aucune adresse enregistrée")}
        <button type="button" onClick={() => onEdit(null)} className="mt-2 block min-h-9 w-full font-bold text-primary">
          {t("Ajouter une adresse")}
        </button>
      </div>
    );
  }
  return (
    <ul className="flex flex-col gap-2.5" aria-label={t("Adresses enregistrées")}>
      {profile.addresses.map((a) => {
        const isDefault = a.id === profile.defaultAddressId;
        return (
          <li key={a.id} data-testid="saved-address" aria-busy={busy === a.id || undefined} className={cn("flex items-start gap-3 rounded-xl p-3.5", isDefault ? "bg-surface-container-low ring-1 ring-primary/15" : "bg-surface-container-low/60", busy === a.id && "opacity-60")}>
            <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", isDefault ? "bg-primary text-on-primary" : "bg-surface-container-high text-primary")}>
              <Icon name={ADDRESS_ICON[a.icon]} size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-label-lg text-on-surface">
                {a.label} {a.area && <span className="font-normal text-on-surface-variant">• {a.area}</span>}
                {a.lat === null && <span className="text-body-sm font-bold text-tertiary">{t("Point à placer sur la carte")}</span>}
                {isDefault && <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-bold uppercase text-on-primary">{t("Défaut")}</span>}
              </p>
              <p className="truncate text-body-sm text-on-surface-variant">{[a.building, a.street].filter(Boolean).join(", ")}</p>
              {!isDefault && (
                <button type="button" onClick={() => run(a.id, () => setDefaultAddress(a.id), () => undefined)} className="-mb-1.5 mt-1 min-h-8 text-label-md font-bold text-primary hover:underline">
                  {t("Définir par défaut")}
                </button>
              )}
            </div>
            <div className="flex shrink-0 gap-0.5">
              <button type="button" aria-label={t("Modifier {name}", { name: a.label })} onClick={() => onEdit(a)} className="grid size-9 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container hover:text-primary">
                <Icon name="edit" size={18} />
              </button>
              <button
                type="button"
                aria-label={t("Supprimer {name}", { name: a.label })}
                onClick={() => run(a.id, () => deleteAddress(a.id), () => toast({ title: "Adresse supprimée", description: a.label, tone: "info", icon: "delete" }))}
                className="grid size-9 place-items-center rounded-full text-on-surface-variant hover:bg-error-container/50 hover:text-error"
              >
                <Icon name="delete" size={18} />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Privacy: export everything we hold, or delete the account (typed confirmation). */
export function PrivacyPanel() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const ok = typed.trim().toUpperCase() === DELETE_ACCOUNT_CONFIRMATION;

  const remove = async () => {
    if (!ok) return;
    setPending(true);
    const res = await deleteMyAccount(typed);
    if (!res.ok) {
      setPending(false);
      return setError(res.fieldErrors?.confirmation ?? res.message);
    }
    window.location.assign(res.data.redirectTo || "/");
  };

  return (
    <div className="flex flex-col gap-3">
      <a
        href="/api/account/export"
        download
        className="flex h-11 items-center justify-center gap-2 rounded-xl bg-surface-container text-label-lg text-primary hover:bg-surface-container-high"
      >
        <Icon name="description" size={19} /> {t("Télécharger mes données")}
      </a>
      <button
        type="button"
        onClick={() => {
          setTyped("");
          setError(undefined);
          setOpen(true);
        }}
        className="flex h-11 items-center justify-center gap-2 rounded-xl text-label-lg text-error hover:bg-error-container/40"
      >
        <Icon name="delete" size={19} /> {t("Supprimer mon compte")}
      </button>
      <Sheet
        open={open}
        onClose={() => !pending && setOpen(false)}
        title="Supprimer mon compte"
        description="Cette action est définitive : vos adresses sont effacées."
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setOpen(false)} disabled={pending}>
              {t("Annuler")}
            </Button>
            <button
              type="button"
              disabled={!ok || pending}
              onClick={remove}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-error px-5 text-label-lg font-bold text-on-error disabled:opacity-50"
            >
              {t(pending ? "Suppression…" : "Supprimer définitivement")}
            </button>
          </div>
        }
      >
        <div className="pb-2">
          <TextField label={`Tapez ${DELETE_ACCOUNT_CONFIRMATION} pour confirmer`} value={typed} onChange={(e) => setTyped(e.target.value)} error={error} autoComplete="off" autoCapitalize="characters" />
        </div>
      </Sheet>
    </div>
  );
}

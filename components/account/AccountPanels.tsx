"use client";

import { useState } from "react";
import { deleteAddress, deleteMyAccount, saveAddress, setDefaultAddress, updateProfile } from "@/app/actions/account";
import { DELETE_ACCOUNT_CONFIRMATION } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import { CHANGE_PREFERENCE_LABEL, type AddressDTO, type ChangePreference, type CustomerProfileDTO } from "@/lib/contracts/account";
import { LocationPicker } from "@/components/map/LocationPicker";
import { formatPhone, isValidAlgerianMobile } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { toast } from "@/components/ui/Toast";

export const ADDRESS_ICON: Record<AddressDTO["icon"], string> = { home: "home", work: "apartment", villa: "villa" };
export const CHANGE_LABELS = CHANGE_PREFERENCE_LABEL;

type Fields = Record<string, string | undefined>;

// ------------------------------------------------------------------ Profile edit
export function ProfileSheet({ profile, open, onClose }: { profile: CustomerProfileDTO; open: boolean; onClose: () => void }) {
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
      description="Utilisées pour préremplir vos commandes."
      footer={
        <Button variant="solid" size="lg" className="w-full" icon="check" loading={pending} onClick={save}>
          Enregistrer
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
        <TextField label="Mobile (+213)" type="tel" icon="call" value={form.phone} onChange={set("phone")} error={errors.phone} containerClassName="sm:col-span-2" autoComplete="tel-national" />
        <TextField label="Email (identifiant de connexion)" type="email" icon="mail" value={profile.email} readOnly disabled containerClassName="sm:col-span-2" hint="L'adresse email ne peut pas être modifiée ici." />
        {errors.form && (
          <p role="alert" className="text-body-sm text-error sm:col-span-2">
            {errors.form}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

// ------------------------------------------------------------------ Address edit
export function AddressSheet({ profile, address, open, onClose }: { profile: CustomerProfileDTO; address: AddressDTO | null; open: boolean; onClose: () => void }) {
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
  const set = (k: "label" | "street" | "building" | "instructions") => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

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
          Enregistrer l&apos;adresse
        </Button>
      }
    >
      <div className="grid gap-4 pb-2 sm:grid-cols-2">
        <TextField label="Nom de l'adresse" value={form.label} onChange={set("label")} error={errors.label} placeholder="Ex : Maison, Bureau…" />
        <div className="flex flex-col gap-1.5">
          <span className="text-label-md font-bold">Type</span>
          <div className="flex gap-2" role="radiogroup" aria-label="Type d'adresse">
            {(["home", "work", "villa"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={form.icon === t}
                aria-label={t === "home" ? "Domicile" : t === "work" ? "Bureau" : "Villa"}
                onClick={() => setForm((f) => ({ ...f, icon: t }))}
                className={cn("grid h-12 flex-1 place-items-center rounded-lg transition-colors", form.icon === t ? "bg-primary text-on-primary" : "bg-surface-container-low text-on-surface-variant")}
              >
                <Icon name={ADDRESS_ICON[t]} size={20} />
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
        <TextField label="Rue / Quartier" value={form.street} onChange={set("street")} error={errors.street} containerClassName="sm:col-span-2" />
        <TextField label="Bâtiment, étage, porte" value={form.building} onChange={set("building")} error={errors.building} containerClassName="sm:col-span-2" />
        <TextField label="Instructions pour le livreur" value={form.instructions} onChange={set("instructions")} error={errors.instructions} containerClassName="sm:col-span-2" />
        <label className="flex min-h-8 items-center gap-2.5 text-body-sm text-on-surface-variant sm:col-span-2">
          <input type="checkbox" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} className="size-4 accent-primary-container" />
          Utiliser comme adresse par défaut
        </label>
        {errors.form && (
          <p role="alert" className="text-body-sm text-error sm:col-span-2">
            {errors.form}
          </p>
        )}
      </div>
    </Sheet>
  );
}

// ------------------------------------------------------------------ Panels
export function AddressesPanel({ profile, onEdit }: { profile: CustomerProfileDTO; onEdit: (a: AddressDTO | null) => void }) {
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
        Aucune adresse enregistrée.
        <button type="button" onClick={() => onEdit(null)} className="mt-2 block min-h-9 w-full font-bold text-primary">
          + Ajouter une adresse
        </button>
      </div>
    );
  }
  return (
    <ul className="flex flex-col gap-2.5" aria-label="Adresses enregistrées">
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
                {a.lat === null && <span className="text-body-sm font-bold text-tertiary">Point à placer sur la carte</span>}
                {isDefault && <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-bold uppercase text-on-primary">Défaut</span>}
              </p>
              <p className="truncate text-body-sm text-on-surface-variant">{[a.building, a.street].filter(Boolean).join(", ")}</p>
              {!isDefault && (
                <button type="button" onClick={() => run(a.id, () => setDefaultAddress(a.id), () => undefined)} className="-mb-1.5 mt-1 min-h-8 text-label-md font-bold text-primary hover:underline">
                  Définir par défaut
                </button>
              )}
            </div>
            <div className="flex shrink-0 gap-0.5">
              <button type="button" aria-label={`Modifier ${a.label}`} onClick={() => onEdit(a)} className="grid size-9 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container hover:text-primary">
                <Icon name="edit" size={18} />
              </button>
              <button
                type="button"
                aria-label={`Supprimer ${a.label}`}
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

export function PaymentPanel({ profile }: { profile: CustomerProfileDTO }) {
  const [saving, setSaving] = useState(false);
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-3 rounded-xl bg-surface-container-low p-3.5">
        <Icon name="check_circle" fill size={20} className="text-primary-container" />
        <div className="flex-1">
          <p className="text-label-lg text-on-surface">Espèces à la livraison</p>
          <p className="text-body-sm text-on-surface-variant">Règlement en mains propres lors de la remise</p>
        </div>
        <Icon name="account_balance_wallet" size={20} className="text-primary" />
      </div>
      <label className="mt-1 flex flex-col gap-1.5 rounded-xl bg-surface-container-low/60 p-3.5">
        <span className="text-label-md text-on-surface-variant">Précision monnaie (préremplie au paiement)</span>
        <select
          value={profile.changePreference}
          disabled={saving}
          aria-label="Précision monnaie"
          onChange={async (e) => {
            const value = e.target.value as ChangePreference;
            setSaving(true);
            const res = await updateProfile({ changePreference: value });
            setSaving(false);
            if (res.ok) toast({ title: "Préférence enregistrée", description: CHANGE_LABELS[value], icon: "payments" });
            else toast({ title: "Préférence non enregistrée", description: res.message, tone: "error" });
          }}
          className="h-11 cursor-pointer rounded-lg bg-surface-container-lowest px-3 text-label-lg text-primary outline-none ring-1 ring-outline-variant/40 focus:ring-primary-container disabled:opacity-60"
        >
          {Object.entries(CHANGE_LABELS).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/** Privacy: export everything we hold, or delete the account (typed confirmation). */
export function PrivacyPanel() {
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
      <p className="text-body-sm text-on-surface-variant">
        Vous pouvez télécharger toutes les données de votre compte, ou le supprimer. Les commandes passées sont conservées sans vos informations personnelles (obligation comptable).{" "}
        <a href="/confidentialite" className="font-bold text-primary underline-offset-2 hover:underline">
          Politique de confidentialité
        </a>
      </p>
      <a
        href="/api/account/export"
        download
        className="flex h-11 items-center justify-center gap-2 rounded-xl bg-surface-container text-label-lg text-primary hover:bg-surface-container-high"
      >
        <Icon name="description" size={19} /> Télécharger mes données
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
        <Icon name="delete" size={19} /> Supprimer mon compte
      </button>
      <Sheet
        open={open}
        onClose={() => !pending && setOpen(false)}
        title="Supprimer mon compte"
        description="Cette action est définitive : vos adresses sont effacées."
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setOpen(false)} disabled={pending}>
              Annuler
            </Button>
            <button
              type="button"
              disabled={!ok || pending}
              onClick={remove}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-error px-5 text-label-lg font-bold text-on-error disabled:opacity-50"
            >
              {pending ? "Suppression…" : "Supprimer définitivement"}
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

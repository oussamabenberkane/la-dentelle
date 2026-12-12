"use client";

import { useT } from "@/lib/i18n/client";
import { useId, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { TONES, type Tone } from "@/lib/contracts/enums";
import { IconBtn } from "./Btn";
import { adminControl } from "./controls";
import { TONE_STYLE } from "./tones";

/** Fixed palette of tones (labels, hero badges, home kickers). Radiogroup: colour + name, never colour alone. */
export function TonePicker({ value, onChange, label = "Couleur" }: { value: Tone; onChange: (tone: Tone) => void; label?: string }) {
  const id = useId();
  const tr = useT();
  return (
    <div>
      <p id={id} className="mb-1.5 text-label-md font-semibold text-on-surface">
        {label}
      </p>
      <div role="radiogroup" aria-labelledby={id} className="flex flex-wrap gap-1.5">
        {TONES.map((tone) => {
          const active = tone === value;
          return (
            <button
              key={tone}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(tone)}
              className={cn(
                "inline-flex min-h-(--adm-ctl-h-sm) items-center gap-1.5 rounded-full border px-3 text-label-md font-semibold touch-manipulation transition-colors",
                active ? "border-primary-container bg-primary-fixed text-on-primary-fixed" : "border-outline-variant text-on-surface-variant hover:bg-surface-container-low",
              )}
            >
              <span className={cn("size-3 rounded-full", TONE_STYLE[tone].dot)} aria-hidden />
              {tr(TONE_STYLE[tone].name)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Icons available in the self-hosted Material Symbols subset (`scripts/fetch-icons.mjs`), with French names. */
export const ICON_CHOICES: readonly { name: string; label: string }[] = [
  { name: "restaurant", label: "Restaurant" },
  { name: "restaurant_menu", label: "Menu" },
  { name: "lunch_dining", label: "Sandwich" },
  { name: "set_meal", label: "Entrée" },
  { name: "soup_kitchen", label: "Plat mijoté" },
  { name: "dinner_dining", label: "Dîner" },
  { name: "skillet", label: "Poêle" },
  { name: "bakery_dining", label: "Pâtisserie" },
  { name: "local_pizza", label: "Pizza" },
  { name: "fastfood", label: "Burger" },
  { name: "kebab_dining", label: "Tacos" },
  { name: "local_cafe", label: "Café" },
  { name: "local_drink", label: "Boisson" },
  { name: "emoji_food_beverage", label: "Thé" },
  { name: "spa", label: "Végétal" },
  { name: "eco", label: "Feuille" },
  { name: "local_fire_department", label: "Épicé" },
  { name: "star", label: "Étoile" },
  { name: "stars", label: "Étoiles" },
  { name: "diamond", label: "Diamant" },
  { name: "workspace_premium", label: "Distinction" },
  { name: "verified", label: "Certifié" },
  { name: "hotel_class", label: "Qualité" },
  { name: "favorite", label: "Coup de cœur" },
  { name: "redeem", label: "Cadeau" },
  { name: "card_giftcard", label: "Carte cadeau" },
  { name: "no_meals", label: "Sans" },
  { name: "schedule", label: "Horaire" },
  { name: "timer", label: "Minuteur" },
  { name: "local_shipping", label: "Livraison" },
  { name: "payments", label: "Paiement" },
  { name: "concierge", label: "Service" },
  { name: "room_service", label: "Service en salle" },
  { name: "storefront", label: "Boutique" },
  { name: "thermostat", label: "Température" },
];

/** Compact icon grid. `allowNone` adds a "Aucune" choice (value `null`). */
export function IconPicker({
  value,
  onChange,
  label = "Icône",
  allowNone,
}: {
  value: string | null | undefined;
  onChange: (name: string | null) => void;
  label?: string;
  allowNone?: boolean;
}) {
  const tr = useT();
  const id = useId();
  return (
    <div>
      <p id={id} className="mb-1.5 text-label-md font-semibold text-on-surface">
        {label}
      </p>
      <div role="radiogroup" aria-labelledby={id} className="grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1">
        {allowNone && (
          <button
            type="button"
            role="radio"
            aria-checked={!value}
            aria-label={tr("Aucune icône")}
            title={tr("Aucune icône")}
            onClick={() => onChange(null)}
            className={cn("col-span-2 grid min-h-10 place-items-center rounded-xl border px-2 text-body-sm font-semibold", !value ? "border-primary-container bg-primary-fixed text-on-primary-fixed" : "border-outline-variant hover:bg-surface-container-low")}
          >
            {tr("Aucune")}
          </button>
        )}
        {ICON_CHOICES.map((icon) => {
          const active = icon.name === value;
          return (
            <button
              key={icon.name}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={tr(icon.label)}
              title={tr(icon.label)}
              onClick={() => onChange(icon.name)}
              className={cn(
                "grid min-h-10 place-items-center rounded-xl border touch-manipulation transition-colors",
                active ? "border-primary-container bg-primary-fixed text-on-primary-fixed" : "border-outline-variant text-on-surface-variant hover:bg-surface-container-low",
              )}
            >
              <Icon name={icon.name} size={22} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Free list of short strings (ingredients, allergens, aliases): type, Enter or comma to add, × to remove. */
export function TagInput({
  label,
  values,
  onChange,
  placeholder,
  max = 30,
  hint,
  error,
  transform,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  max?: number;
  hint?: string;
  error?: string | null;
  /** Applied to each new entry (e.g. lowercase for aliases). */
  transform?: (value: string) => string;
}) {
  const tr = useT();
  const id = useId();
  const [draft, setDraft] = useState("");
  const add = (raw: string) => {
    const parts = raw
      .split(",")
      .map((p) => (transform ? transform(p.trim()) : p.trim()))
      .filter(Boolean);
    if (!parts.length) return;
    const next = [...values];
    for (const p of parts) if (!next.includes(p) && next.length < max) next.push(p);
    onChange(next);
    setDraft("");
  };
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-label-md font-semibold text-on-surface">
        {label}
      </label>
      {values.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {values.map((v) => (
            <li key={v} className="inline-flex min-h-7 items-center gap-0.5 rounded-full bg-surface-container-high ps-2.5 text-body-sm text-on-surface">
              {v}
              <IconBtn icon="close" label={tr("Retirer {v}", { v: v })} onClick={() => onChange(values.filter((x) => x !== v))} className="size-7 min-h-0 min-w-0" />
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        value={draft}
        onChange={(e) => (e.target.value.includes(",") ? add(e.target.value) : setDraft(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(draft);
          }
        }}
        onBlur={() => draft.trim() && add(draft)}
        placeholder={placeholder ?? "Ajouter puis Entrée"}
        disabled={values.length >= max}
        aria-invalid={!!error || undefined}
        aria-describedby={hint || error ? `${id}-m` : undefined}
        className={adminControl}
      />
      {(error || hint) && (
        <p id={`${id}-m`} role={error ? "alert" : undefined} className={cn("mt-1.5 text-body-sm", error ? "text-error" : "text-on-surface-variant")}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

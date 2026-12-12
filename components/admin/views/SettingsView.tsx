"use client";

import { useFormat, useT } from "@/lib/i18n/client";
import { useMemo, useState } from "react";
import { addClosure, removeClosure, saveDeliverySettings, saveOpeningHours, saveRestaurantInfo, setOrderingPaused, setWeekendOrdering } from "@/app/actions/admin/settings";
import { Icon } from "@/components/ui/Icon";
import { WEEKEND_DAYS, type OpeningRange } from "@/lib/contracts/opening-hours";
import type { StorefrontSettingsDTO } from "@/lib/contracts/settings";
import { Btn, IconBtn } from "@/components/admin/ui/Btn";
import { FormError, InputField, NumberField, TextAreaField, SelectField } from "@/components/admin/ui/Fields";
import { useNow } from "@/components/admin/ops/use-now";
import { algiersDateKey } from "@/lib/contracts/opening-hours";
import { PageHeader, Panel } from "@/components/admin/ui/Layout";
import { SaveBar } from "@/components/admin/ui/SaveBar";
import { Switch } from "@/components/admin/ui/Switch";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";

/** Monday first; `weekday` follows JS (0 = Sunday). */
const DAYS = [
  { weekday: 1, label: "Lundi" },
  { weekday: 2, label: "Mardi" },
  { weekday: 3, label: "Mercredi" },
  { weekday: 4, label: "Jeudi" },
  { weekday: 5, label: "Vendredi" },
  { weekday: 6, label: "Samedi" },
  { weekday: 0, label: "Dimanche" },
];

export function SettingsView({ settings }: { settings: StorefrontSettingsDTO }) {
  const tr = useT();
  return (
    <>
      <PageHeader title={tr("Réglages")} description={tr("Livraison, informations du restaurant, horaires d'ouverture, fermetures exceptionnelles, week-end et pause des commandes.")} />
      <div className="grid grid-cols-1 gap-4">
        <PausePanel paused={settings.paused} message={settings.pauseMessage} />
        <WeekendPanel enabled={settings.weekendOrdering} hasWeekendHours={settings.hours.some((h) => WEEKEND_DAYS.includes(h.weekday))} />
        <DeliveryPanel settings={settings} />
        <RestaurantPanel restaurant={settings.restaurant} />
        <HoursPanel hours={settings.hours} />
        <ClosuresPanel closures={settings.closures} />
      </div>
    </>
  );
}

function PausePanel({ paused, message }: { paused: boolean; message: string | null }) {
  const tr = useT();
  const [text, setText] = useState(message ?? "");
  const a = useAdminAction();
  const toggle = (next: boolean) => a.run(() => setOrderingPaused({ paused: next, message: next ? text.trim() || null : null }), { done: next ? "Commandes en pause" : "Commandes reprises" });
  return (
    <Panel title={tr("Pause des commandes")} description={tr("Arrête immédiatement les nouvelles commandes (fort rush, imprévu). Les commandes déjà reçues continuent.")}>
      <Switch checked={paused} pending={a.pending} onChange={toggle} label={paused ? tr("Commandes en pause") : tr("Commandes ouvertes")} description={paused ? tr("Les clients voient le message ci-dessous. Désactivez pour reprendre.") : tr("Activez pour mettre les commandes en pause.")} />
      <TextAreaField
        containerClassName="mt-4 max-w-xl"
        label={tr("Message affiché aux clients")}
        rows={2}
        maxLength={200}
        value={text}
        disabled={paused}
        onChange={(e) => setText(e.target.value)}
        hint={paused ? tr("Modifiable après la reprise.") : tr("Facultatif, utilisé au prochain passage en pause.")}
        error={a.fieldErrors.message}
      />
      <FormError message={a.formError} className="mt-3" />
    </Panel>
  );
}

function WeekendPanel({ enabled, hasWeekendHours }: { enabled: boolean; hasWeekendHours: boolean }) {
  const tr = useT();
  const a = useAdminAction();
  const toggle = (next: boolean) => a.run(() => setWeekendOrdering({ enabled: next }), { done: next ? "Commandes du week-end activées" : "Commandes du week-end désactivées" });
  const description = !enabled
    ? "Les clients ne peuvent pas commander le vendredi ni le samedi. Les horaires de ces jours sont conservés."
    : hasWeekendHours
      ? "Les clients commandent le vendredi et le samedi, aux horaires d'ouverture ci-dessous."
      : "Aucun horaire le vendredi ni le samedi : ajoutez-en dans les horaires d'ouverture pour recevoir des commandes.";
  return (
    <Panel title={tr("Commandes le week-end")} description={tr("À désactiver quand le restaurant ne travaille pas le vendredi et le samedi.")}>
      <Switch checked={enabled} pending={a.pending} onChange={toggle} label={enabled ? tr("Week-end ouvert aux commandes") : tr("Week-end fermé aux commandes")} description={description} />
      <FormError message={a.formError} className="mt-3" />
    </Panel>
  );
}

function DeliveryPanel({ settings }: { settings: StorefrontSettingsDTO }) {
  const tr = useT();
  const [fee, setFee] = useState<number | null>(settings.deliveryFee);
  const [threshold, setThreshold] = useState<number | null>(settings.freeDeliveryThreshold);
  const [etaMin, setEtaMin] = useState<number | null>(settings.etaMin);
  const [etaMax, setEtaMax] = useState<number | null>(settings.etaMax);
  const a = useAdminAction();
  const dirty = fee !== settings.deliveryFee || threshold !== settings.freeDeliveryThreshold || etaMin !== settings.etaMin || etaMax !== settings.etaMax;
  return (
    <Panel title={tr("Livraison")} description={tr("Les mêmes frais et le même délai pour toutes les adresses. Le client place son point de livraison sur la carte.")}>
      <form
        noValidate
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          void a.run(() => saveDeliverySettings({ deliveryFee: fee ?? Number.NaN, freeDeliveryThreshold: threshold ?? Number.NaN, etaMin: etaMin ?? Number.NaN, etaMax: etaMax ?? Number.NaN }), { done: "Enregistré" });
        }}
      >
        <NumberField label={tr("Frais de livraison")} required suffix={tr("DA")} min={0} max={100_000} value={fee} onChange={setFee} error={a.fieldErrors.deliveryFee} />
        <NumberField label={tr("Livraison offerte dès")} required suffix={tr("DA")} min={0} max={1_000_000} value={threshold} onChange={setThreshold} error={a.fieldErrors.freeDeliveryThreshold} hint={tr("0 = jamais offerte.")} />
        <NumberField label={tr("Délai min")} required suffix={tr("min")} min={1} max={240} value={etaMin} onChange={setEtaMin} error={a.fieldErrors.etaMin} />
        <NumberField label={tr("Délai max")} required suffix={tr("min")} min={1} max={240} value={etaMax} onChange={setEtaMax} error={a.fieldErrors.etaMax} />
        <div className="sm:col-span-2 lg:col-span-4">
          <FormError message={a.formError} className="mb-3" />
          <Btn type="submit" variant="primary" icon="check" loading={a.pending} disabled={!dirty}>
            {tr("Enregistrer")}
          </Btn>
          {a.done && !dirty && <span role="status" className="ms-3 text-body-sm font-bold text-primary">{a.done}</span>}
        </div>
      </form>
    </Panel>
  );
}

function RestaurantPanel({ restaurant }: { restaurant: StorefrontSettingsDTO["restaurant"] }) {
  const tr = useT();
  const [f, setF] = useState({
    name: restaurant.name,
    phone: restaurant.phone,
    conciergePhone: restaurant.conciergePhone ?? "",
    whatsapp: restaurant.whatsapp ?? "",
    address: restaurant.address,
    lat: restaurant.lat as number | null,
    lng: restaurant.lng as number | null,
  });
  const initial = useMemo(() => JSON.stringify(f), []); // eslint-disable-line react-hooks/exhaustive-deps
  const a = useAdminAction();
  const dirty = JSON.stringify(f) !== initial && !a.done;
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  return (
    <Panel title={tr("Le restaurant")} description={tr("Affiché sur la boutique et utilisé comme point de départ du livreur.")}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void a.run(() => saveRestaurantInfo({ ...f, lat: f.lat ?? Number.NaN, lng: f.lng ?? Number.NaN, conciergePhone: f.conciergePhone || null, whatsapp: f.whatsapp || null }), { done: "Enregistré" });
        }}
        className="grid grid-cols-1 gap-4 md:grid-cols-2"
      >
        <InputField label={tr("Nom")} required value={f.name} maxLength={80} error={a.fieldErrors.name} onChange={(e) => set("name", e.target.value)} />
        <InputField label={tr("Téléphone du restaurant")} required type="tel" value={f.phone} error={a.fieldErrors.phone} hint={tr("Le numéro que les clients appellent.")} onChange={(e) => set("phone", e.target.value)} />
        <InputField label={tr("Téléphone conciergerie")} type="tel" value={f.conciergePhone} error={a.fieldErrors.conciergePhone} onChange={(e) => set("conciergePhone", e.target.value)} />
        <InputField label={tr("WhatsApp")} type="tel" value={f.whatsapp} error={a.fieldErrors.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} />
        <InputField label={tr("Adresse")} required value={f.address} maxLength={200} error={a.fieldErrors.address} containerClassName="md:col-span-2" onChange={(e) => set("address", e.target.value)} />
        <NumberField label={tr("Latitude")} required decimal value={f.lat} onChange={(v) => set("lat", v)} error={a.fieldErrors.lat} />
        <NumberField label={tr("Longitude")} required decimal value={f.lng} onChange={(v) => set("lng", v)} error={a.fieldErrors.lng} />
        <div className="md:col-span-2">
          <FormError message={a.formError} className="mb-3" />
          <Btn type="submit" variant="primary" icon="check" loading={a.pending} disabled={!dirty && !a.formError}>
            {tr("Enregistrer")}
          </Btn>
          {a.done && <span role="status" className="ms-3 text-body-sm font-bold text-primary">{a.done}</span>}
        </div>
      </form>
    </Panel>
  );
}

type Week = Record<number, { opens: string; closes: string }[]>;

function toWeek(hours: OpeningRange[]): Week {
  const week: Week = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  for (const h of hours) week[h.weekday].push({ opens: h.opens, closes: h.closes });
  for (const d of Object.keys(week)) week[Number(d)].sort((x, y) => x.opens.localeCompare(y.opens));
  return week;
}

function HoursPanel({ hours }: { hours: OpeningRange[] }) {
  const tr = useT();
  const initialWeek = useMemo(() => toWeek(hours), [hours]);
  const [week, setWeek] = useState<Week>(initialWeek);
  const a = useAdminAction();
  const dirty = JSON.stringify(week) !== JSON.stringify(initialWeek);
  const setRange = (weekday: number, i: number, patch: Partial<{ opens: string; closes: string }>) =>
    setWeek((w) => ({ ...w, [weekday]: w[weekday].map((r, j) => (j === i ? { ...r, ...patch } : r)) }));

  const save = () =>
    a.run(() => saveOpeningHours(DAYS.flatMap((d) => week[d.weekday].map((r) => ({ weekday: d.weekday, opens: r.opens, closes: r.closes })))), { done: "Enregistré" });

  return (
    <Panel title={tr("Horaires d'ouverture")} description={tr("Plusieurs plages par jour sont possibles. Une fermeture avant l'ouverture (ex. 18:00 à 01:00) se termine le lendemain.")}>
      <div className="divide-y divide-outline-variant/40">
        {DAYS.map(({ weekday, label }) => {
          const ranges = week[weekday];
          return (
            <div key={weekday} className="grid grid-cols-1 gap-2 py-2.5 sm:grid-cols-[8rem_1fr] sm:items-start">
              <p className="pt-2 text-label-lg font-bold text-on-surface">{tr(label)}</p>
              <div className="space-y-2">
                {ranges.length === 0 && (
                  <p className="flex min-h-(--adm-ctl-h) items-center gap-1.5 text-body-sm text-on-surface-variant">
                    <Icon name="schedule" size={16} />{" "}{tr("Fermé")}
                  </p>
                )}
                {ranges.map((r, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2">
                    <SelectField label={<span className="sr-only">{tr(label)}{tr(", plage")}{" "}{i + 1}{" "}{tr(": ouverture")}</span>} value={r.opens} options={timeOptions(r.opens)} onChange={(e) => setRange(weekday, i, { opens: e.target.value })} containerClassName="w-32" error={a.fieldErrors[`${i}.opens`]} />
                    <span aria-hidden className="text-on-surface-variant">à</span>
                    <SelectField label={<span className="sr-only">{tr(label)}{tr(", plage")}{" "}{i + 1}{" "}{tr(": fermeture")}</span>} value={r.closes} options={timeOptions(r.closes)} onChange={(e) => setRange(weekday, i, { closes: e.target.value })} containerClassName="w-32" />
                    <IconBtn icon="delete" variant="danger" label={tr("Supprimer la plage {v0} du {v1}", { v0: i + 1, v1: label.toLowerCase() })} onClick={() => setWeek((w) => ({ ...w, [weekday]: w[weekday].filter((_, j) => j !== i) }))} />
                  </div>
                ))}
                {ranges.length < 4 && (
                  <Btn size="sm" icon="add" onClick={() => setWeek((w) => ({ ...w, [weekday]: [...w[weekday], { opens: "11:30", closes: "23:00" }] }))}>
                    {tr("Ajouter une plage")}
                  </Btn>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <SaveBar inPanel dirty={dirty} pending={a.pending} done={a.done} error={a.formError} onSave={save} onReset={() => setWeek(initialWeek)} verb="Enregistrer les horaires" />
    </Panel>
  );
}

/** Every quarter hour, plus the current value when it falls between two. */
function timeOptions(current: string) {
  const all = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`);
  return (all.includes(current) ? all : [...all, current].sort()).map((v) => ({ value: v, label: v }));
}

/** The next six months, as `YYYY-MM-DD` values (Algiers calendar days). */
function upcomingDays(now: number, format: (ts: number) => string) {
  if (!now) return [];
  return Array.from({ length: 180 }, (_, i) => {
    const ts = now + i * 86_400_000;
    return { value: algiersDateKey(ts), label: format(ts) };
  });
}

function ClosuresPanel({ closures }: { closures: StorefrontSettingsDTO["closures"] }) {
  const tr = useT();
  const fmt = useFormat();
  const now = useNow(3_600_000);
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const add = useAdminAction();
  const remove = useAdminAction();
  const sorted = [...closures].sort((x, y) => x.date.localeCompare(y.date));
  return (
    <Panel title={tr("Fermetures exceptionnelles")} description={tr("Jours fériés, congés, travaux : aucune commande ne peut être passée ces jours-là.")}>
      <form
        noValidate
        className="flex flex-wrap items-start gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void add.run(() => addClosure({ date, reason }), { done: "Ajoutée", onSuccess: () => { setDate(""); setReason(""); } });
        }}
      >
        <SelectField label={tr("Date")} required value={date} placeholder="Choisir" options={upcomingDays(now, fmt.date)} onChange={(e) => setDate(e.target.value)} error={add.fieldErrors.date} containerClassName="w-52" />
        <InputField label={tr("Motif")} value={reason} maxLength={120} onChange={(e) => setReason(e.target.value)} placeholder={tr("Ex. Aïd, congé annuel")} error={add.fieldErrors.reason} containerClassName="min-w-56 flex-1" />
        <Btn type="submit" variant="primary" icon="add" loading={add.pending} disabled={!date} className="mt-6 max-sm:mt-0">
          {tr("Ajouter")}
        </Btn>
      </form>
      <FormError message={add.formError} className="mt-3" />
      {sorted.length === 0 ? (
        <p className="mt-4 text-body-sm text-on-surface-variant">{tr("Aucune fermeture prévue.")}</p>
      ) : (
        <ul className="mt-4 divide-y divide-outline-variant/40 rounded-lg border border-outline-variant/50">
          {sorted.map((c) => (
            <li key={c.id} className="flex min-h-(--adm-row-h) items-center gap-3 px-3">
              <Icon name="event_busy" size={20} className="text-secondary" />
              <p className="min-w-0 flex-1 text-body-sm">
                <span className="font-bold text-on-surface">{fmt.date(Date.parse(`${c.date}T12:00:00Z`))}</span>
                {c.reason && <span className="text-on-surface-variant">, {c.reason}</span>}
              </p>
              <IconBtn icon="delete" variant="danger" label={tr("Supprimer la fermeture du {v0}", { v0: fmt.date(Date.parse(`${c.date}T12:00:00Z`)) })} disabled={remove.pending} onClick={() => remove.run(() => removeClosure({ id: c.id }), { done: "Supprimée" })} />
            </li>
          ))}
        </ul>
      )}
      <FormError message={remove.formError} className="mt-3" />
    </Panel>
  );
}

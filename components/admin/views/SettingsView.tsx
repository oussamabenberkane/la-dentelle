"use client";

import { useFormat, useT } from "@/lib/i18n/client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { addClosure, removeClosure, saveDeliverySettings, saveOpeningHours, saveRestaurantInfo, setOrderingPaused, setWeekendOrdering } from "@/app/actions/admin/settings";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { WEEKEND_DAYS, algiersDateKey, type OpeningRange } from "@/lib/contracts/opening-hours";
import type { StorefrontSettingsDTO } from "@/lib/contracts/settings";
import { Btn, IconBtn } from "@/components/admin/ui/Btn";
import { FieldGroup, FormError, InputField, NumberField, SelectField } from "@/components/admin/ui/Fields";
import { useNow } from "@/components/admin/ops/use-now";
import { PageHeader, Panel } from "@/components/admin/ui/Layout";
import { SaveBar } from "@/components/admin/ui/SaveBar";
import { Badge } from "@/components/admin/ui/StatusBadge";
import { Switch } from "@/components/admin/ui/Switch";
import { Tabs, type TabItem } from "@/components/admin/ui/Tabs";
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

const HOUR = 3_600_000;
const DAY_MS = 86_400_000;
const DEFAULT_RANGE = { opens: "11:30", closes: "23:00" };

type TabId = "horaires" | "livraison" | "restaurant";

export function SettingsView({ settings }: { settings: StorefrontSettingsDTO }) {
  const tr = useT();
  const [tab, setTab] = useState<TabId>("horaires");
  const [dirty, setDirty] = useState<Record<TabId, boolean>>({ horaires: false, livraison: false, restaurant: false });
  const setTabDirty = (id: TabId) => (v: boolean) => setDirty((d) => (d[id] === v ? d : { ...d, [id]: v }));
  const tabs: TabItem<TabId>[] = [
    { id: "horaires", label: "Horaires", icon: "schedule", dirty: dirty.horaires },
    { id: "livraison", label: "Livraison", icon: "local_shipping", dirty: dirty.livraison },
    { id: "restaurant", label: "Restaurant", icon: "storefront", dirty: dirty.restaurant },
  ];
  // The three panels stay mounted so unsaved edits survive a tab switch; only the active one is shown.
  return (
    <>
      <PageHeader title={tr("Réglages")} />
      <ServiceStrip paused={settings.paused} message={settings.pauseMessage} weekendOrdering={settings.weekendOrdering} hasWeekendHours={settings.hours.some((h) => WEEKEND_DAYS.includes(h.weekday))} />
      <Tabs label="Réglages du restaurant" tabs={tabs} value={tab} onChange={setTab} className="mt-6" />
      <div id="panel-horaires" role="tabpanel" aria-labelledby="tab-horaires" hidden={tab !== "horaires"} className="grid grid-cols-1 gap-4">
        <HoursPanel hours={settings.hours} closures={settings.closures} weekendOrdering={settings.weekendOrdering} onDirty={setTabDirty("horaires")} />
        <ClosuresPanel closures={settings.closures} />
      </div>
      <div id="panel-livraison" role="tabpanel" aria-labelledby="tab-livraison" hidden={tab !== "livraison"}>
        <DeliveryPanel settings={settings} onDirty={setTabDirty("livraison")} />
      </div>
      <div id="panel-restaurant" role="tabpanel" aria-labelledby="tab-restaurant" hidden={tab !== "restaurant"}>
        <RestaurantPanel restaurant={settings.restaurant} onDirty={setTabDirty("restaurant")} />
      </div>
    </>
  );
}

function useReportDirty(dirty: boolean, onDirty: (v: boolean) => void) {
  useEffect(() => onDirty(dirty), [dirty, onDirty]);
}

/** What the customer sees for the section being edited, written from their side. */
function Preview({ children }: { children: ReactNode }) {
  const tr = useT();
  return (
    <div className="mb-5 flex items-start gap-2.5 rounded-lg bg-surface-container-low px-3 py-2.5">
      <Icon name="visibility" size={18} className="mt-0.5 shrink-0 text-primary" />
      <div className="min-w-0">
        <p className="text-body-sm text-on-surface-variant">{tr("Vu par les clients")}</p>
        <div className="text-label-lg font-bold text-on-surface">{children}</div>
      </div>
    </div>
  );
}

/** Dotted lace ring (the brand device) holding the state icon. */
function Ring({ icon, tone }: { icon: string; tone: "ok" | "attention" }) {
  return (
    <span aria-hidden className={cn("grid size-10 shrink-0 max-[419px]:hidden place-items-center rounded-full border-2 border-dotted", tone === "ok" ? "border-primary-container text-primary" : "border-secondary bg-secondary-container/50 text-secondary")}>
      <Icon name={icon} size={20} />
    </span>
  );
}

/**
 * The two instant switches, always visible above the tabs: they act on the next customer, so they never
 * sit behind a tab and never wait for a Save button. Paused turns the whole strip ochre.
 */
function ServiceStrip({ paused, message, weekendOrdering, hasWeekendHours }: { paused: boolean; message: string | null; weekendOrdering: boolean; hasWeekendHours: boolean }) {
  const tr = useT();
  return (
    <Panel
      title="Service"
      bodyClassName="p-0"
      className={cn(paused && "border-secondary/50")}
      actions={paused ? <Badge tone="attention" icon="pause_circle">{tr("En pause")}</Badge> : <Badge tone="success" icon="check_circle">{tr("Commandes ouvertes")}</Badge>}
    >
      <div className={cn("grid grid-cols-1 divide-y divide-outline-variant/40 lg:grid-cols-2 lg:divide-x lg:divide-y-0", paused && "bg-secondary-container/20")}>
        <PauseCell paused={paused} message={message} />
        <WeekendCell enabled={weekendOrdering} hasWeekendHours={hasWeekendHours} />
      </div>
    </Panel>
  );
}

function PauseCell({ paused, message }: { paused: boolean; message: string | null }) {
  const tr = useT();
  const [text, setText] = useState(message ?? "");
  const a = useAdminAction();
  const toggle = (next: boolean) => a.run(() => setOrderingPaused({ paused: next, message: next ? text.trim() || null : null }), { done: next ? "Commandes en pause" : "Commandes reprises" });
  return (
    <div className="flex gap-3 p-4">
      <Ring icon={paused ? "pause_circle" : "room_service"} tone={paused ? "attention" : "ok"} />
      <div className="min-w-0 flex-1">
        <Switch
          checked={paused}
          pending={a.pending}
          onChange={toggle}
          label="Pause des commandes"
          description={paused ? "Les clients ne peuvent plus commander. Les commandes déjà reçues continuent." : "Activez en cas de rush ou d'imprévu : les nouvelles commandes s'arrêtent aussitôt."}
        />
        {paused ? (
          <p className="mt-3 rounded-lg border border-secondary/30 bg-surface-container-lowest px-3 py-2 text-body-sm text-on-surface">
            <span className="block text-on-surface-variant">{tr("Message affiché aux clients")}</span>
            {message ? message : <span className="text-on-surface-variant">{tr("Aucun message.")}</span>}
          </p>
        ) : (
          <InputField
            containerClassName="mt-3 max-w-lg"
            label={tr("Message affiché pendant la pause")}
            maxLength={200}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={tr("Ex. Retour dans 20 minutes")}
            error={a.fieldErrors.message}
          />
        )}
        <FormError message={a.formError} className="mt-3" />
      </div>
    </div>
  );
}

function WeekendCell({ enabled, hasWeekendHours }: { enabled: boolean; hasWeekendHours: boolean }) {
  const a = useAdminAction();
  const toggle = (next: boolean) => a.run(() => setWeekendOrdering({ enabled: next }), { done: next ? "Commandes du week-end activées" : "Commandes du week-end désactivées" });
  const description = !enabled
    ? "Les clients ne peuvent pas commander le vendredi ni le samedi. Les horaires de ces jours sont conservés."
    : hasWeekendHours
      ? "Les clients commandent le vendredi et le samedi, aux horaires d'ouverture."
      : "Aucun horaire le vendredi ni le samedi : ajoutez-en dans l'onglet Horaires pour recevoir des commandes.";
  return (
    <div className="flex gap-3 p-4">
      <Ring icon={enabled ? "calendar_month" : "event_busy"} tone={enabled ? "ok" : "attention"} />
      <div className="min-w-0 flex-1">
        <Switch checked={enabled} pending={a.pending} onChange={toggle} label={enabled ? "Week-end ouvert aux commandes" : "Week-end fermé aux commandes"} description={description} />
        <FormError message={a.formError} className="mt-3" />
      </div>
    </div>
  );
}

function DeliveryPanel({ settings, onDirty }: { settings: StorefrontSettingsDTO; onDirty: (v: boolean) => void }) {
  const tr = useT();
  const fmt = useFormat();
  const [fee, setFee] = useState<number | null>(settings.deliveryFee);
  const [threshold, setThreshold] = useState<number | null>(settings.freeDeliveryThreshold);
  const [etaMin, setEtaMin] = useState<number | null>(settings.etaMin);
  const [etaMax, setEtaMax] = useState<number | null>(settings.etaMax);
  const a = useAdminAction();
  const dirty = fee !== settings.deliveryFee || threshold !== settings.freeDeliveryThreshold || etaMin !== settings.etaMin || etaMax !== settings.etaMax;
  useReportDirty(dirty, onDirty);
  const reset = () => {
    setFee(settings.deliveryFee);
    setThreshold(settings.freeDeliveryThreshold);
    setEtaMin(settings.etaMin);
    setEtaMax(settings.etaMax);
    a.clear();
  };
  const save = () => a.run(() => saveDeliverySettings({ deliveryFee: fee ?? Number.NaN, freeDeliveryThreshold: threshold ?? Number.NaN, etaMin: etaMin ?? Number.NaN, etaMax: etaMax ?? Number.NaN }), { done: "Enregistré" });

  let preview: string;
  if (fee === null || threshold === null || etaMin === null || etaMax === null) preview = tr("Renseignez les frais et le délai pour voir l'aperçu.");
  else {
    const eta = fmt.eta(etaMin, etaMax);
    if (fee === 0) preview = tr("Livraison gratuite, en {v0}", { v0: eta });
    else if (threshold === 0) preview = tr("Livraison {v0}, en {v1}", { v0: fmt.price(fee), v1: eta });
    else preview = tr("Livraison {v0}, offerte dès {v1}, en {v2}", { v0: fmt.price(fee), v1: fmt.price(threshold), v2: eta });
  }

  return (
    <Panel title="Livraison">
      <Preview>{preview}</Preview>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <button type="submit" hidden tabIndex={-1} aria-hidden />
        <div className="grid max-w-3xl grid-cols-1 gap-x-8 gap-y-5 lg:grid-cols-2">
          <FieldGroup legend="Frais" hint={tr("Les mêmes pour toutes les adresses.")}>
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
              <NumberField label={tr("Frais de livraison")} required suffix={tr("DA")} min={0} max={100_000} value={fee} onChange={setFee} error={a.fieldErrors.deliveryFee} />
              <NumberField label={tr("Livraison offerte dès")} required suffix={tr("DA")} min={0} max={1_000_000} value={threshold} onChange={setThreshold} error={a.fieldErrors.freeDeliveryThreshold} hint={tr("0 = jamais offerte.")} />
            </div>
          </FieldGroup>
          <FieldGroup legend="Délai annoncé" hint={tr("Affiché au client avant et après la commande.")}>
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
              <NumberField label={tr("Délai min")} required suffix={tr("min")} min={1} max={240} value={etaMin} onChange={setEtaMin} error={a.fieldErrors.etaMin} />
              <NumberField label={tr("Délai max")} required suffix={tr("min")} min={1} max={240} value={etaMax} onChange={setEtaMax} error={a.fieldErrors.etaMax} />
            </div>
          </FieldGroup>
        </div>
        <SaveBar inPanel dirty={dirty} pending={a.pending} done={a.done} error={a.formError} onSave={save} onReset={reset} />
      </form>
    </Panel>
  );
}

function RestaurantPanel({ restaurant, onDirty }: { restaurant: StorefrontSettingsDTO["restaurant"]; onDirty: (v: boolean) => void }) {
  const tr = useT();
  const initial = useMemo(
    () => ({
      name: restaurant.name,
      phone: restaurant.phone,
      conciergePhone: restaurant.conciergePhone ?? "",
      whatsapp: restaurant.whatsapp ?? "",
      address: restaurant.address,
      lat: restaurant.lat as number | null,
      lng: restaurant.lng as number | null,
    }),
    [restaurant],
  );
  const [base, setBase] = useState(initial);
  const [f, setF] = useState(initial);
  const a = useAdminAction();
  const dirty = JSON.stringify(f) !== JSON.stringify(base);
  useReportDirty(dirty, onDirty);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  const save = () => {
    const snapshot = f;
    return a.run(() => saveRestaurantInfo({ ...f, lat: f.lat ?? Number.NaN, lng: f.lng ?? Number.NaN, conciergePhone: f.conciergePhone || null, whatsapp: f.whatsapp || null }), { done: "Enregistré", onSuccess: () => setBase(snapshot) });
  };
  return (
    <Panel title="Le restaurant">
      <Preview>
        <span className="block">{f.name || tr("Nom du restaurant")}</span>
        <span className="block font-normal text-on-surface-variant">{f.address || tr("Adresse")}</span>
        <span className="tabular block font-normal text-on-surface-variant">{f.phone || tr("Téléphone")}</span>
      </Preview>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <button type="submit" hidden tabIndex={-1} aria-hidden />
        <div className="grid max-w-3xl grid-cols-1 gap-y-6">
          <FieldGroup legend="Identité" hint={tr("Affichées sur la boutique.")}>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <InputField label={tr("Nom")} required value={f.name} maxLength={80} error={a.fieldErrors.name} onChange={(e) => set("name", e.target.value)} />
              <InputField label={tr("Adresse")} required value={f.address} maxLength={200} error={a.fieldErrors.address} onChange={(e) => set("address", e.target.value)} />
            </div>
          </FieldGroup>
          <FieldGroup legend="Contact">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <InputField label={tr("Téléphone du restaurant")} required type="tel" value={f.phone} error={a.fieldErrors.phone} hint={tr("Le numéro que les clients appellent.")} onChange={(e) => set("phone", e.target.value)} />
              <InputField label={tr("Téléphone conciergerie")} type="tel" value={f.conciergePhone} error={a.fieldErrors.conciergePhone} onChange={(e) => set("conciergePhone", e.target.value)} />
              <InputField label={tr("WhatsApp")} type="tel" value={f.whatsapp} error={a.fieldErrors.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} />
            </div>
          </FieldGroup>
          <FieldGroup legend="Départ des livreurs" hint={tr("Les coordonnées du restaurant sur la carte.")}>
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:max-w-lg">
              <NumberField label={tr("Latitude")} required decimal value={f.lat} onChange={(v) => set("lat", v)} error={a.fieldErrors.lat} />
              <NumberField label={tr("Longitude")} required decimal value={f.lng} onChange={(v) => set("lng", v)} error={a.fieldErrors.lng} />
            </div>
          </FieldGroup>
        </div>
        <SaveBar
          inPanel
          dirty={dirty}
          pending={a.pending}
          done={a.done}
          error={a.formError}
          onSave={save}
          onReset={() => {
            setF(base);
            a.clear();
          }}
        />
      </form>
    </Panel>
  );
}

// ------------------------------------------------------------------ Hours

interface Range {
  opens: string;
  closes: string;
}
type Week = Record<number, Range[]>;

function toWeek(hours: OpeningRange[]): Week {
  const week: Week = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  for (const h of hours) week[h.weekday].push({ opens: h.opens, closes: h.closes });
  for (const d of Object.keys(week)) week[Number(d)].sort((x, y) => x.opens.localeCompare(y.opens));
  return week;
}

/** Every quarter hour, plus the current value when it falls between two. */
function timeOptions(current: string) {
  const all = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`);
  return (all.includes(current) ? all : [...all, current].sort()).map((v) => ({ value: v, label: v }));
}

/** Customer-side line for today, from the saved schedule (Algiers day). Null until the clock is known. */
function todayLine(now: number, hours: OpeningRange[], closures: StorefrontSettingsDTO["closures"], weekendOrdering: boolean, tr: ReturnType<typeof useT>): string | null {
  if (!now) return null;
  const weekday = new Date(now + HOUR).getUTCDay();
  const closure = closures.find((c) => c.date === algiersDateKey(now));
  if (closure) return closure.reason ? tr("Fermé aujourd'hui : {v0}", { v0: closure.reason }) : tr("Fermé aujourd'hui");
  if (!weekendOrdering && WEEKEND_DAYS.includes(weekday)) return tr("Commandes fermées aujourd'hui (week-end)");
  const today = toWeek(hours)[weekday];
  if (today.length === 0) return tr("Fermé aujourd'hui");
  return tr("Ouvert aujourd'hui de {v0}", { v0: today.map((r) => tr("{v0} à {v1}", { v0: r.opens, v1: r.closes })).join(tr(" et ")) });
}

function HoursPanel({ hours, closures, weekendOrdering, onDirty }: { hours: OpeningRange[]; closures: StorefrontSettingsDTO["closures"]; weekendOrdering: boolean; onDirty: (v: boolean) => void }) {
  const tr = useT();
  const now = useNow(60_000);
  const initialWeek = useMemo(() => toWeek(hours), [hours]);
  const [week, setWeek] = useState<Week>(initialWeek);
  // Ranges of a day just switched off, so switching it back on brings them back.
  const stash = useRef<Record<number, Range[]>>({});
  const a = useAdminAction();
  const dirty = JSON.stringify(week) !== JSON.stringify(initialWeek);
  useReportDirty(dirty, onDirty);
  const today = now ? new Date(now + HOUR).getUTCDay() : -1;
  const line = todayLine(now, hours, closures, weekendOrdering, tr);

  const setDay = (weekday: number, next: Range[]) => setWeek((w) => ({ ...w, [weekday]: next }));
  const toggleDay = (weekday: number, open: boolean) => {
    if (open) setDay(weekday, stash.current[weekday]?.length ? stash.current[weekday] : [{ ...DEFAULT_RANGE }]);
    else {
      stash.current[weekday] = week[weekday];
      setDay(weekday, []);
    }
  };
  const copyDay = (from: number, targets: number[]) => setWeek((w) => Object.fromEntries(Object.keys(w).map((k) => [k, targets.includes(Number(k)) ? w[from].map((r) => ({ ...r })) : w[Number(k)]])) as Week);

  // Field errors come back keyed by position in the flattened list sent to the server.
  let offset = 0;
  const offsets: Record<number, number> = {};
  for (const d of DAYS) {
    offsets[d.weekday] = offset;
    offset += week[d.weekday].length;
  }

  const save = () => a.run(() => saveOpeningHours(DAYS.flatMap((d) => week[d.weekday].map((r) => ({ weekday: d.weekday, opens: r.opens, closes: r.closes })))), { done: "Enregistré" });

  return (
    <Panel title="Horaires d'ouverture">
      {line && <Preview>{line}</Preview>}
      <p className="mb-3 text-body-sm text-on-surface-variant">{tr("Une fermeture avant l'ouverture (ex. 18:00 à 01:00) se termine le lendemain.")}</p>
      <ul className="divide-y divide-outline-variant/40 border-y border-outline-variant/40">
        {DAYS.map(({ weekday, label }) => (
          <DayRow
            key={weekday}
            weekday={weekday}
            label={label}
            ranges={week[weekday]}
            isToday={weekday === today}
            errors={(i, key) => a.fieldErrors[`${offsets[weekday] + i}.${key}`]}
            onToggle={(open) => toggleDay(weekday, open)}
            onChange={(next) => setDay(weekday, next)}
            onCopy={(targets) => copyDay(weekday, targets)}
          />
        ))}
      </ul>
      <SaveBar inPanel dirty={dirty} pending={a.pending} done={a.done} error={a.formError} onSave={save} onReset={() => setWeek(initialWeek)} verb="Enregistrer les horaires" />
    </Panel>
  );
}

function DayRow({
  weekday,
  label,
  ranges,
  isToday,
  errors,
  onToggle,
  onChange,
  onCopy,
}: {
  weekday: number;
  label: string;
  ranges: Range[];
  isToday: boolean;
  errors: (index: number, key: "opens" | "closes") => string | undefined;
  onToggle: (open: boolean) => void;
  onChange: (next: Range[]) => void;
  onCopy: (targets: number[]) => void;
}) {
  const tr = useT();
  const open = ranges.length > 0;
  const [copying, setCopying] = useState(false);
  const [targets, setTargets] = useState<number[]>([]);
  const day = tr(label);
  const patch = (i: number, p: Partial<Range>) => onChange(ranges.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const closeCopy = () => {
    setCopying(false);
    setTargets([]);
  };

  return (
    <li className="py-3 sm:grid sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-x-6">
      <div className="flex min-h-(--adm-ctl-h) items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-label-lg font-bold text-on-surface">{day}</p>
          {isToday && <p className="text-body-sm font-bold text-primary">{tr("Aujourd'hui")}</p>}
        </div>
        <Switch checked={open} onChange={onToggle} aria-label={tr("Ouvert le {v0}", { v0: day.toLowerCase() })} />
      </div>

      <div className="mt-2 min-w-0 sm:mt-0">
        {!open ? (
          <p className="flex min-h-(--adm-ctl-h) items-center gap-1.5 text-body-sm text-on-surface-variant">
            <Icon name="event_busy" size={16} />
            {tr("Fermé")}
          </p>
        ) : (
          <div className="space-y-2">
            {ranges.map((r, i) => {
              const overnight = r.closes !== "00:00" && r.closes <= r.opens;
              const last = i === ranges.length - 1;
              return (
                <div key={i} className="flex flex-wrap items-start gap-x-2 gap-y-1">
                  <div className="flex w-full items-start gap-2 sm:w-auto">
                    <SelectField label={<span className="sr-only">{tr("{v0}, plage {v1} : ouverture", { v0: day, v1: i + 1 })}</span>} value={r.opens} options={timeOptions(r.opens)} onChange={(e) => patch(i, { opens: e.target.value })} error={errors(i, "opens")} containerClassName="min-w-0 flex-1 sm:w-32 sm:flex-none" />
                    <span aria-hidden className="flex min-h-(--adm-ctl-h) shrink-0 items-center text-body-sm text-on-surface-variant">{tr("à")}</span>
                    <SelectField label={<span className="sr-only">{tr("{v0}, plage {v1} : fermeture", { v0: day, v1: i + 1 })}</span>} value={r.closes} options={timeOptions(r.closes)} onChange={(e) => patch(i, { closes: e.target.value })} error={errors(i, "closes")} containerClassName="min-w-0 flex-1 sm:w-32 sm:flex-none" />
                    <IconBtn icon="delete" variant="danger" className="shrink-0" label={tr("Supprimer la plage {v0} du {v1}", { v0: i + 1, v1: day.toLowerCase() })} onClick={() => onChange(ranges.filter((_, j) => j !== i))} />
                  </div>
                  {overnight && <p className="flex min-h-(--adm-ctl-h) items-center text-body-sm text-on-surface-variant">{tr("Se termine le lendemain.")}</p>}
                  {last && (
                    <div className="flex flex-wrap gap-2 sm:pt-0.5">
                      {ranges.length < 4 && (
                        <Btn size="sm" icon="add" onClick={() => onChange([...ranges, { ...DEFAULT_RANGE }])}>
                          {tr("Ajouter une plage")}
                        </Btn>
                      )}
                      <Btn size="sm" variant="ghost" icon="content_copy" aria-expanded={copying} onClick={() => (copying ? closeCopy() : setCopying(true))}>
                        {tr("Copier sur…")}
                      </Btn>
                    </div>
                  )}
                </div>
              );
            })}
            {copying && (
              <fieldset className="rounded-lg bg-surface-container-low p-3">
                <legend className="sr-only">{tr("Copier les horaires du {v0} sur", { v0: day.toLowerCase() })}</legend>
                <p aria-hidden className="mb-2 text-body-sm text-on-surface-variant">{tr("Copier ces horaires sur")}</p>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS.filter((d) => d.weekday !== weekday).map((d) => {
                    const on = targets.includes(d.weekday);
                    return (
                      <button
                        key={d.weekday}
                        type="button"
                        aria-pressed={on}
                        aria-label={tr(d.label)}
                        onClick={() => setTargets((t) => (on ? t.filter((x) => x !== d.weekday) : [...t, d.weekday]))}
                        className={cn(
                          "inline-flex min-h-(--adm-ctl-h-sm) min-w-12 items-center justify-center gap-1 rounded-lg border px-2.5 text-label-md font-bold touch-manipulation transition-colors",
                          on ? "border-primary-container bg-primary-container text-on-primary" : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline",
                        )}
                      >
                        {on && <Icon name="check" size={14} />}
                        {tr(d.label).slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Btn
                    size="sm"
                    variant="primary"
                    disabled={targets.length === 0}
                    onClick={() => {
                      onCopy(targets);
                      closeCopy();
                    }}
                  >
                    {tr("Copier")}
                  </Btn>
                  <Btn size="sm" variant="ghost" onClick={closeCopy}>
                    {tr("Annuler")}
                  </Btn>
                </div>
              </fieldset>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

// ------------------------------------------------------------------ Closures

/** The next six months, as `YYYY-MM-DD` values (Algiers calendar days). */
function upcomingDays(now: number, format: (ts: number) => string) {
  if (!now) return [];
  return Array.from({ length: 180 }, (_, i) => {
    const ts = now + i * DAY_MS;
    return { value: algiersDateKey(ts), label: format(ts) };
  });
}

/** Whole days from today to `date` (both Algiers calendar days). */
function daysFrom(todayKey: string, date: string) {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${todayKey}T00:00:00Z`)) / DAY_MS);
}

function ClosuresPanel({ closures }: { closures: StorefrontSettingsDTO["closures"] }) {
  const tr = useT();
  const fmt = useFormat();
  const now = useNow(3_600_000);
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const add = useAdminAction();
  const remove = useAdminAction();
  const todayKey = now ? algiersDateKey(now) : null;
  const rows = closures
    .map((c) => ({ ...c, days: todayKey ? daysFrom(todayKey, c.date) : null }))
    .sort((x, y) => {
      const px = x.days !== null && x.days < 0;
      const py = y.days !== null && y.days < 0;
      return px === py ? x.date.localeCompare(y.date) : px ? 1 : -1;
    });
  const when = (days: number | null) => (days === null ? null : days < 0 ? tr("Passée") : days === 0 ? tr("Aujourd'hui") : days === 1 ? tr("Demain") : tr("Dans {v0} jours", { v0: days }));

  return (
    <Panel title="Fermetures exceptionnelles" actions={rows.length > 0 ? <Badge>{rows.length}</Badge> : undefined}>
      <p className="mb-3 text-body-sm text-on-surface-variant">{tr("Jours fériés, congés, travaux : aucune commande ce jour-là.")}</p>
      <form
        noValidate
        className="grid grid-cols-1 gap-3 sm:grid-cols-[13rem_minmax(0,1fr)_auto] sm:items-start"
        onSubmit={(e) => {
          e.preventDefault();
          void add.run(() => addClosure({ date, reason }), { done: "Ajoutée", onSuccess: () => { setDate(""); setReason(""); } });
        }}
      >
        <SelectField label={tr("Date")} required value={date} placeholder="Choisir" options={upcomingDays(now, fmt.date)} onChange={(e) => setDate(e.target.value)} error={add.fieldErrors.date} />
        <InputField label={tr("Motif")} value={reason} maxLength={120} onChange={(e) => setReason(e.target.value)} placeholder={tr("Ex. Aïd, congé annuel")} error={add.fieldErrors.reason} />
        <Btn type="submit" variant="primary" icon="add" loading={add.pending} disabled={!date} className="sm:mt-6">
          {tr("Ajouter")}
        </Btn>
      </form>
      <FormError message={add.formError} className="mt-3" />
      {rows.length === 0 ? (
        <div className="mt-4 flex items-center gap-3 rounded-lg border border-dashed border-outline-variant px-3 py-4">
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-dotted border-outline-variant text-primary">
            <Icon name="event_busy" size={18} />
          </span>
          <p className="text-body-sm text-on-surface-variant">{tr("Aucune fermeture prévue. Choisissez une date ci-dessus pour en ajouter une.")}</p>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-outline-variant/40 rounded-lg border border-outline-variant/50">
          {rows.map((c) => {
            const past = c.days !== null && c.days < 0;
            const dateLabel = fmt.date(Date.parse(`${c.date}T12:00:00Z`));
            return (
              <li key={c.id} className={cn("flex min-h-(--adm-row-h) items-center gap-3 px-3 py-2", past && "opacity-60")}>
                <Icon name="event_busy" size={20} className="shrink-0 text-secondary" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm">
                    <span className="font-bold text-on-surface">{dateLabel}</span>
                    {when(c.days) && <Badge tone={past ? "neutral" : c.days === 0 ? "attention" : "primary"}>{when(c.days)}</Badge>}
                  </p>
                  {c.reason && <p className="mt-0.5 text-body-sm text-on-surface-variant">{c.reason}</p>}
                </div>
                <IconBtn icon="delete" variant="danger" label={tr("Supprimer la fermeture du {v0}", { v0: dateLabel })} disabled={remove.pending} onClick={() => remove.run(() => removeClosure({ id: c.id }), { done: "Supprimée" })} />
              </li>
            );
          })}
        </ul>
      )}
      <FormError message={remove.formError} className="mt-3" />
    </Panel>
  );
}

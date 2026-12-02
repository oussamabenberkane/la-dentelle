"use client";

import { useMemo, useState } from "react";
import { saveWelcomePromoConfig, setPromoActive, setPromoShowcase, upsertPromo } from "@/app/actions/admin/promos";
import { toast } from "@/components/ui/Toast";
import { algiersDateKey } from "@/lib/contracts/opening-hours";
import { PROMO_KINDS, type PromoKind } from "@/lib/contracts/enums";
import { SHOWCASE_MESSAGE_MAX, SHOWCASE_TITLE_MAX, type PromoAdminDTO, type PromoStatus, type ShowcaseState, type WelcomePromoConfigDTO } from "@/lib/contracts/promos";
import { formatDate, formatDateTime, formatPrice, fromAlgiersInput, toAlgiersInput } from "@/lib/format";
import { Btn } from "@/components/admin/ui/Btn";
import { DataTable, type Column } from "@/components/admin/ui/DataTable";
import { Dialog } from "@/components/admin/ui/Dialog";
import { CheckField, FormError, InputField, NumberField, SelectField } from "@/components/admin/ui/Fields";
import { PageHeader, Panel } from "@/components/admin/ui/Layout";
import { SegmentedControl } from "@/components/admin/ui/SegmentedControl";
import { EmptyState } from "@/components/admin/ui/States";
import { Badge, type BadgeTone } from "@/components/admin/ui/StatusBadge";
import { Switch } from "@/components/admin/ui/Switch";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";

const KIND_LABEL: Record<PromoKind, string> = { percent: "Pourcentage", fixed: "Montant fixe", free_delivery: "Livraison offerte" };
const STATUS: Record<PromoStatus, { label: string; tone: BadgeTone; icon: string }> = {
  active: { label: "Active", tone: "primary", icon: "check_circle" },
  scheduled: { label: "Programmée", tone: "attention", icon: "schedule" },
  expired: { label: "Expirée", tone: "neutral", icon: "history" },
  used_up: { label: "Épuisée", tone: "neutral", icon: "block" },
  disabled: { label: "Désactivée", tone: "neutral", icon: "pause_circle" },
};

const SHOWCASE: Record<ShowcaseState, { label: string; tone: BadgeTone; icon: string }> = {
  live: { label: "En ligne", tone: "primary", icon: "campaign" },
  scheduled: { label: "Programmée", tone: "attention", icon: "schedule" },
  ended: { label: "Terminée", tone: "neutral", icon: "history" },
  off: { label: "Hors ligne", tone: "neutral", icon: "pause_circle" },
};

/** "Du 1 décembre 2026 à 10:00 au 8 décembre 2026 à 23:59", or the open side only. */
const showcaseWindow = (p: Pick<PromoAdminDTO, "showcaseStartsAt" | "showcaseEndsAt">) =>
  p.showcaseStartsAt || p.showcaseEndsAt
    ? [p.showcaseStartsAt ? `Du ${formatDateTime(p.showcaseStartsAt)}` : null, p.showcaseEndsAt ? `${p.showcaseStartsAt ? "au" : "Jusqu'au"} ${formatDateTime(p.showcaseEndsAt)}` : null].filter(Boolean).join(" ")
    : "Sans dates";

const describeValue = (p: Pick<PromoAdminDTO, "kind" | "value">) => (p.kind === "percent" ? `${p.value} %` : p.kind === "fixed" ? formatPrice(p.value) : "Livraison offerte");

/** `YYYY-MM-DD` (Algiers) ⇄ epoch ms at the start / end of that day. */
const toDateInput = (ms: number | null) => (ms ? algiersDateKey(ms) : "");
const fromDateInput = (d: string, end: boolean) => (d ? Date.parse(`${d}T${end ? "23:59:59" : "00:00:00"}+01:00`) : null);
const dayLabel = (ms: number) => formatDate(ms);

type Scope = "public" | "personal";

export function PromosView({ promos, welcome }: { promos: PromoAdminDTO[]; welcome: WelcomePromoConfigDTO | null }) {
  const [scope, setScope] = useState<Scope>("public");
  const [target, setTarget] = useState<{ promo: PromoAdminDTO | null } | null>(null);
  const [rerun, setRerun] = useState<PromoAdminDTO | null>(null);
  const publicCount = promos.filter((p) => !p.ownerUserId).length;
  const rows = useMemo(() => promos.filter((p) => (scope === "public" ? !p.ownerUserId : Boolean(p.ownerUserId))), [promos, scope]);

  const columns: Column<PromoAdminDTO>[] = [
    {
      key: "code",
      header: "Code",
      primary: true,
      sortValue: (p) => p.code,
      cell: (p) => (
        <div className="min-w-0">
          <p className="font-mono text-body-sm font-bold text-on-surface">{p.code}</p>
          {p.isWelcome && <p className="text-body-sm text-on-surface-variant">Code de bienvenue</p>}
        </div>
      ),
    },
    { key: "value", header: "Réduction", sortValue: (p) => p.kind, cell: (p) => <span className="whitespace-nowrap font-bold">{describeValue(p)}</span> },
    { key: "min", header: "Dès", align: "right", hideBelow: "lg", sortValue: (p) => p.minSubtotal, cell: (p) => (p.minSubtotal ? formatPrice(p.minSubtotal) : "Sans minimum") },
    {
      key: "dates",
      header: "Validité",
      hideBelow: "lg",
      cell: (p) => <span className="text-on-surface-variant">{p.startsAt || p.endsAt ? `${p.startsAt ? `Du ${dayLabel(p.startsAt)}` : ""}${p.startsAt && p.endsAt ? " " : ""}${p.endsAt ? `Jusqu'au ${dayLabel(p.endsAt)}` : ""}` : "Sans limite"}</span>,
    },
    { key: "uses", header: "Utilisations", align: "right", sortValue: (p) => p.redemptionCount, cell: (p) => (p.maxRedemptions ? `${p.redemptionCount} sur ${p.maxRedemptions}` : String(p.redemptionCount)) },
    {
      key: "showcase",
      header: "Vitrine",
      sortValue: (p) => p.showcaseState,
      cell: (p) => (
        <div className="flex min-w-0 flex-col items-start gap-1" data-testid={`promo-showcase-cell-${p.code}`}>
          <div className="flex items-center gap-2">
            <Badge tone={SHOWCASE[p.showcaseState].tone} icon={SHOWCASE[p.showcaseState].icon}>
              {SHOWCASE[p.showcaseState].label}
            </Badge>
            <ShowcaseSwitch promo={p} onNeedDates={() => setRerun(p)} />
          </div>
          {p.showcaseActive && <span className="text-body-sm text-on-surface-variant">{showcaseWindow(p)}</span>}
        </div>
      ),
    },
    { key: "status", header: "État", sortValue: (p) => p.status, cell: (p) => <Badge tone={STATUS[p.status].tone} icon={STATUS[p.status].icon}>{STATUS[p.status].label}</Badge> },
  ];

  return (
    <>
      <PageHeader
        title="Codes promo"
        description="Codes publics proposés aux clients connectés. Un code ne s'applique qu'à une commande passée depuis un compte."
        actions={
          <Btn variant="primary" icon="add" onClick={() => setTarget({ promo: null })}>
            Créer un code
          </Btn>
        }
      />

      <div className="mb-3">
        <SegmentedControl<Scope>
          aria-label="Type de codes"
          value={scope}
          onChange={setScope}
          options={[
            { value: "public", label: "Codes publics", badge: publicCount },
            { value: "personal", label: "Codes personnels", badge: promos.length - publicCount },
          ]}
        />
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        getRowId={(p) => p.id}
        caption="Codes promo"
        initialSort={{ key: "uses", dir: "desc" }}
        empty={
          scope === "public" ? (
            <EmptyState icon="redeem" title="Aucun code promo" description="Créez un code pour une opération (ex. RAMADAN10) ou pour remercier vos clients." action={<Btn variant="primary" icon="add" onClick={() => setTarget({ promo: null })}>Créer un code</Btn>} />
          ) : (
            <EmptyState icon="redeem" title="Aucun code personnel" description="Les codes de bienvenue personnels apparaissent ici dès qu'un client crée son compte." />
          )
        }
        actions={(p) => (
          <div className="flex items-center justify-end gap-2">
            <Btn size="sm" icon="restart_alt" data-testid={`promo-rerun-${p.code}`} aria-label={`Remettre en avant le code ${p.code}`} onClick={() => setRerun(p)}>
              Remettre en avant
            </Btn>
            <PromoActiveSwitch promo={p} />
            <Btn size="sm" icon="edit" aria-label={`Modifier le code ${p.code}`} onClick={() => setTarget({ promo: p })}>
              Modifier
            </Btn>
          </div>
        )}
      />

      {welcome && <WelcomePanel config={welcome} />}

      <Dialog
        open={rerun !== null}
        onClose={() => setRerun(null)}
        size="md"
        title={rerun ? `Remettre en avant ${rerun.code}` : "Remettre en avant"}
        description="Le code reparaît sur l'accueil et à la commande entre ces deux dates (heure d'Alger)."
      >
        {rerun && <ShowcaseRerunForm key={rerun.id} promo={rerun} onClose={() => setRerun(null)} />}
      </Dialog>

      <Dialog open={target !== null} onClose={() => setTarget(null)} size="lg" title={target?.promo ? `Modifier ${target.promo.code}` : "Nouveau code promo"}>
        {target && <PromoForm key={target.promo?.id ?? "new"} promo={target.promo} onClose={() => setTarget(null)} />}
      </Dialog>
    </>
  );
}

/** Per-row showcase switch. Turning ON a showcase whose window is over asks for new dates instead. */
function ShowcaseSwitch({ promo, onNeedDates }: { promo: PromoAdminDTO; onNeedDates: () => void }) {
  const a = useAdminAction();
  const on = promo.showcaseActive;
  return (
    <span data-testid={`promo-showcase-switch-${promo.code}`} className="inline-flex">
      <Switch
        checked={on}
        pending={a.pending}
        aria-label={`Vitrine du code ${promo.code} : ${on ? "activée" : "désactivée"}. Changer`}
        onChange={(next) => {
          if (next && promo.showcaseEndsAt !== null && promo.showcaseEndsAt <= Date.now()) {
            onNeedDates();
            return;
          }
          void a.run(() => setPromoShowcase({ id: promo.id, active: next }), { done: next ? "Mise en avant activée" : "Mise en avant retirée" }).then((r) => {
            if (!r.ok) toast({ title: r.message, tone: "error" });
          });
        }}
      />
    </span>
  );
}

function ShowcaseRerunForm({ promo, onClose }: { promo: PromoAdminDTO; onClose: () => void }) {
  const [from, setFrom] = useState(() => toAlgiersInput(Date.now()));
  const [to, setTo] = useState(() => toAlgiersInput(Date.now() + 7 * 86_400_000));
  const [title, setTitle] = useState(promo.showcaseTitle ?? "");
  const a = useAdminAction();
  const submit = () =>
    a.run(() => setPromoShowcase({ id: promo.id, active: true, startsAt: fromAlgiersInput(from), endsAt: fromAlgiersInput(to), title }), { done: "Remis en avant", onSuccess: onClose });
  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      data-testid="promo-rerun-dialog"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <InputField label="Début" type="datetime-local" data-autofocus="" data-testid="promo-rerun-start" value={from} onChange={(e) => setFrom(e.target.value)} error={a.fieldErrors.startsAt} hint="Vide = tout de suite." />
      <InputField label="Fin" type="datetime-local" data-testid="promo-rerun-end" value={to} onChange={(e) => setTo(e.target.value)} error={a.fieldErrors.endsAt} hint="Vide = jusqu'à ce que vous la retiriez." />
      <InputField label="Titre (facultatif)" maxLength={SHOWCASE_TITLE_MAX} value={title} onChange={(e) => setTitle(e.target.value)} error={a.fieldErrors.title} hint="Laissez vide pour afficher la réduction." containerClassName="sm:col-span-2" />
      <FormError message={a.formError} className="sm:col-span-2" />
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Btn variant="secondary" onClick={onClose} disabled={a.pending}>
          Annuler
        </Btn>
        <Btn type="submit" variant="primary" icon="campaign" loading={a.pending} data-testid="promo-rerun-submit">
          Remettre en avant
        </Btn>
      </div>
    </form>
  );
}

function PromoActiveSwitch({ promo }: { promo: PromoAdminDTO }) {
  const a = useAdminAction();
  return (
    <Switch
      checked={promo.active}
      pending={a.pending}
      aria-label={`Code ${promo.code} : ${promo.active ? "actif" : "désactivé"}. Changer`}
      onChange={(active) => a.run(() => setPromoActive({ id: promo.id, active }), { done: active ? "Activé" : "Désactivé" }).then((r) => !r.ok && toast({ title: r.message, tone: "error" }))}
    />
  );
}

function PromoForm({ promo, onClose }: { promo: PromoAdminDTO | null; onClose: () => void }) {
  const [code, setCode] = useState(promo?.code ?? "");
  const [kind, setKind] = useState<PromoKind>(promo?.kind ?? "percent");
  const [value, setValue] = useState<number | null>(promo?.value ?? 10);
  const [min, setMin] = useState<number | null>(promo?.minSubtotal ?? 0);
  const [from, setFrom] = useState(toDateInput(promo?.startsAt ?? null));
  const [to, setTo] = useState(toDateInput(promo?.endsAt ?? null));
  const [max, setMax] = useState<number | null>(promo?.maxRedemptions ?? null);
  const [perCustomer, setPerCustomer] = useState<number | null>(promo?.perCustomerLimit ?? 1);
  const [active, setActive] = useState(promo?.active ?? true);
  const [mode, setMode] = useState<"only" | "showcase">("only");
  const [sFrom, setSFrom] = useState("");
  const [sTo, setSTo] = useState("");
  const [sTitle, setSTitle] = useState("");
  const [sMessage, setSMessage] = useState("");
  const a = useAdminAction();

  const submit = () =>
    a.run(
      () =>
        upsertPromo({
          ...(promo ? { id: promo.id } : {}),
          code,
          kind,
          value: kind === "free_delivery" ? 0 : (value ?? Number.NaN),
          minSubtotal: min ?? 0,
          startsAt: fromDateInput(from, false),
          endsAt: fromDateInput(to, true),
          maxRedemptions: max,
          perCustomerLimit: perCustomer,
          active,
          ...(!promo && mode === "showcase"
            ? { showcase: { startsAt: fromAlgiersInput(sFrom), endsAt: fromAlgiersInput(sTo), title: sTitle, message: sMessage } }
            : {}),
        }),
      { done: "Enregistré", onSuccess: onClose },
    );

  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <InputField label="Code" required data-autofocus="" value={code} maxLength={24} autoCapitalize="characters" error={a.fieldErrors.code} hint="3 à 24 lettres, chiffres ou tirets. Saisi en majuscules par les clients." onChange={(e) => setCode(e.target.value.toUpperCase())} containerClassName="sm:col-span-2" />
      <SelectField label="Type de réduction" value={kind} onChange={(e) => setKind(e.target.value as PromoKind)} options={PROMO_KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))} />
      {kind !== "free_delivery" ? (
        <NumberField label={kind === "percent" ? "Pourcentage" : "Montant"} required suffix={kind === "percent" ? "%" : "DA"} min={0} max={kind === "percent" ? 100 : 1_000_000} value={value} onChange={setValue} error={a.fieldErrors.value} />
      ) : (
        <p className="self-end pb-2 text-body-sm text-on-surface-variant">Les frais de livraison sont déduits de la commande.</p>
      )}
      <NumberField label="Commande minimum" suffix="DA" min={0} max={1_000_000} value={min} onChange={setMin} error={a.fieldErrors.minSubtotal} hint="0 = sans minimum." />
      <div />
      <InputField label="Valable à partir du" type="date" value={from} onChange={(e) => setFrom(e.target.value)} error={a.fieldErrors.startsAt} />
      <InputField label="Valable jusqu'au (inclus)" type="date" value={to} onChange={(e) => setTo(e.target.value)} error={a.fieldErrors.endsAt} />
      <NumberField label="Utilisations au total" min={1} max={1_000_000} value={max} onChange={setMax} error={a.fieldErrors.maxRedemptions} hint="Vide = illimité." />
      <NumberField label="Utilisations par client" min={1} max={1000} value={perCustomer} onChange={setPerCustomer} error={a.fieldErrors.perCustomerLimit} hint="Vide = illimité." />
      <div className="sm:col-span-2">
        <CheckField label="Code actif" checked={active} onChange={setActive} />
      </div>
      {!promo && (
        <fieldset className="grid grid-cols-1 gap-4 rounded-xl border border-outline-variant/60 p-4 sm:col-span-2 sm:grid-cols-2" data-testid="promo-showcase-choice">
          <legend className="px-1 text-label-lg font-bold text-on-surface">Après la création</legend>
          <div className="sm:col-span-2">
            <SegmentedControl<"only" | "showcase">
              aria-label="Après la création"
              value={mode}
              onChange={setMode}
              options={[
                { value: "only", label: "Créer seulement" },
                { value: "showcase", label: "Créer et mettre en avant sur le site" },
              ]}
            />
            <p className="mt-1.5 text-body-sm text-on-surface-variant">
              {mode === "only" ? "Le code existe, personne ne le voit tant que vous ne le communiquez pas." : "Le code s'affiche sur l'accueil et se propose en un geste à la commande, pendant les dates choisies."}
            </p>
          </div>
          {mode === "showcase" && (
            <>
              <InputField label="Début de la mise en avant" type="datetime-local" data-testid="promo-showcase-start" value={sFrom} onChange={(e) => setSFrom(e.target.value)} error={a.fieldErrors["showcase.startsAt"]} hint="Heure d'Alger. Vide = tout de suite." />
              <InputField label="Fin de la mise en avant" type="datetime-local" data-testid="promo-showcase-end" value={sTo} onChange={(e) => setSTo(e.target.value)} error={a.fieldErrors["showcase.endsAt"]} hint="Heure d'Alger. Vide = jusqu'à ce que vous la retiriez." />
              <InputField label="Titre (facultatif)" data-testid="promo-showcase-title-input" maxLength={SHOWCASE_TITLE_MAX} value={sTitle} onChange={(e) => setSTitle(e.target.value)} error={a.fieldErrors["showcase.title"]} hint="Ex. « -20 % ce week-end ». Vide = la réduction du code." containerClassName="sm:col-span-2" />
              <InputField label="Message (facultatif)" maxLength={SHOWCASE_MESSAGE_MAX} value={sMessage} onChange={(e) => setSMessage(e.target.value)} error={a.fieldErrors["showcase.message"]} containerClassName="sm:col-span-2" />
            </>
          )}
        </fieldset>
      )}
      <FormError message={a.formError} className="sm:col-span-2" />
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Btn variant="secondary" onClick={onClose} disabled={a.pending}>
          Annuler
        </Btn>
        <Btn type="submit" variant="primary" icon="check" loading={a.pending} data-testid="promo-form-submit">
          {!promo && mode === "showcase" ? "Créer et mettre en avant" : "Enregistrer"}
        </Btn>
      </div>
    </form>
  );
}

function WelcomePanel({ config }: { config: WelcomePromoConfigDTO }) {
  const [f, setF] = useState({ active: config.active, kind: config.kind, value: config.value as number | null, minSubtotal: config.minSubtotal as number | null, validDays: config.validDays as number | null });
  const a = useAdminAction();
  const dirty = JSON.stringify(f) !== JSON.stringify({ active: config.active, kind: config.kind, value: config.value, minSubtotal: config.minSubtotal, validDays: config.validDays });
  return (
    <Panel className="mt-4" title="Code de bienvenue" description="Chaque nouveau client reçoit un code personnel (BIENVENUE-…) avec ces réglages. Les codes déjà émis ne changent pas.">
      <form
        noValidate
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          void a.run(() => saveWelcomePromoConfig({ active: f.active, kind: f.kind, value: f.kind === "free_delivery" ? 0 : (f.value ?? Number.NaN), minSubtotal: f.minSubtotal ?? 0, validDays: f.validDays ?? Number.NaN }), { done: "Enregistré" });
        }}
      >
        <Switch className="sm:col-span-2 lg:col-span-4 max-w-md" checked={f.active} onChange={(v) => setF({ ...f, active: v })} label="Offrir un code à l'inscription" />
        <SelectField label="Type" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as PromoKind })} options={PROMO_KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))} />
        {f.kind !== "free_delivery" && <NumberField label={f.kind === "percent" ? "Pourcentage" : "Montant"} suffix={f.kind === "percent" ? "%" : "DA"} value={f.value} onChange={(v) => setF({ ...f, value: v })} error={a.fieldErrors.value} />}
        <NumberField label="Commande minimum" suffix="DA" value={f.minSubtotal} onChange={(v) => setF({ ...f, minSubtotal: v })} error={a.fieldErrors.minSubtotal} />
        <NumberField label="Durée de validité" suffix="jours" min={1} max={365} value={f.validDays} onChange={(v) => setF({ ...f, validDays: v })} error={a.fieldErrors.validDays} />
        <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-4">
          <Btn type="submit" variant="primary" icon="check" loading={a.pending} disabled={!dirty}>
            Enregistrer
          </Btn>
          {a.done && !dirty && <span role="status" className="text-body-sm font-bold text-primary">{a.done}</span>}
        </div>
        <FormError message={a.formError} className="sm:col-span-2 lg:col-span-4" />
      </form>
    </Panel>
  );
}

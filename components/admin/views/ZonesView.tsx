"use client";

import { useState } from "react";
import { deleteZone, reorderZones, upsertZone } from "@/app/actions/admin/zones";
import { saveDeliverySettings } from "@/app/actions/admin/settings";
import { toast } from "@/components/ui/Toast";
import type { ZoneAdminDTO } from "@/lib/contracts/settings";
import { formatPrice } from "@/lib/format";
import { Btn, IconBtn } from "@/components/admin/ui/Btn";
import { DataTable, type Column } from "@/components/admin/ui/DataTable";
import { ConfirmDialog, Dialog } from "@/components/admin/ui/Dialog";
import { CheckField, FormError, InputField, NumberField } from "@/components/admin/ui/Fields";
import { PageHeader, Panel } from "@/components/admin/ui/Layout";
import { TagInput } from "@/components/admin/ui/Pickers";
import { EmptyState } from "@/components/admin/ui/States";
import { Badge } from "@/components/admin/ui/StatusBadge";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";
import { slugify } from "./slugify";

type Target = { mode: "new" } | { mode: "edit"; zone: ZoneAdminDTO };

export function ZonesView({ zones, threshold }: { zones: ZoneAdminDTO[]; threshold: number | null }) {
  const [target, setTarget] = useState<Target | null>(null);
  const [removing, setRemoving] = useState<ZoneAdminDTO | null>(null);
  const reorder = useAdminAction();
  const del = useAdminAction();

  const move = (zone: ZoneAdminDTO, delta: -1 | 1) => {
    const ids = zones.map((z) => z.id);
    const i = ids.indexOf(zone.id);
    const j = i + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    void reorder.run(() => reorderZones(ids), { quiet: true }).then((r) => !r.ok && toast({ title: r.message, tone: "error" }));
  };

  const columns: Column<ZoneAdminDTO>[] = [
    {
      key: "name",
      header: "Commune",
      primary: true,
      sortValue: (z) => z.name,
      cell: (z) => (
        <div className="min-w-0">
          <p className="truncate font-bold text-on-surface">{z.name}</p>
          <p className="truncate text-body-sm text-on-surface-variant">{z.aliases.length ? z.aliases.join(", ") : "Aucun alias"}</p>
        </div>
      ),
    },
    { key: "fee", header: "Frais", align: "right", sortValue: (z) => z.fee, cell: (z) => <span className="whitespace-nowrap font-bold">{formatPrice(z.fee)}</span> },
    { key: "eta", header: "Délai", align: "right", sortValue: (z) => z.etaMin, cell: (z) => <span className="whitespace-nowrap">{z.etaMin === z.etaMax ? `${z.etaMin} min` : `${z.etaMin} à ${z.etaMax} min`}</span> },
    { key: "point", header: "Point GPS", hideBelow: "lg", cell: (z) => <span className="tabular whitespace-nowrap text-on-surface-variant">{z.lat.toFixed(4)}, {z.lng.toFixed(4)}</span> },
    { key: "active", header: "État", cell: (z) => (z.active ? <Badge tone="primary" icon="check_circle">Active</Badge> : <Badge icon="visibility_off">Désactivée</Badge>) },
  ];

  return (
    <>
      <PageHeader
        title="Zones de livraison"
        description="Une zone par commune : frais, délai annoncé et point de repère sur la carte du suivi."
        actions={
          <Btn variant="primary" icon="add" onClick={() => setTarget({ mode: "new" })}>
            Ajouter une commune
          </Btn>
        }
      />

      {threshold !== null && <ThresholdPanel threshold={threshold} />}

      <div className="mt-4">
        <DataTable
          rows={zones}
          columns={columns}
          getRowId={(z) => z.id}
          caption="Communes desservies"
          pageSize={50}
          empty={<EmptyState icon="pin_drop" title="Aucune commune desservie" description="Sans zone active, personne ne peut passer commande. Ajoutez au moins une commune." action={<Btn variant="primary" icon="add" onClick={() => setTarget({ mode: "new" })}>Ajouter une commune</Btn>} />}
          actions={(z) => (
            <div className="flex items-center justify-end gap-0.5">
              <IconBtn icon="arrow_upward" label={`Monter ${z.name}`} disabled={zones[0]?.id === z.id || reorder.pending} onClick={() => move(z, -1)} />
              <IconBtn icon="arrow_downward" label={`Descendre ${z.name}`} disabled={zones[zones.length - 1]?.id === z.id || reorder.pending} onClick={() => move(z, 1)} />
              <IconBtn icon="edit" label={`Modifier ${z.name}`} onClick={() => setTarget({ mode: "edit", zone: z })} />
              <IconBtn icon="delete" variant="danger" label={`Supprimer ${z.name}`} onClick={() => { del.clear(); setRemoving(z); }} />
            </div>
          )}
        />
      </div>

      <Dialog open={target !== null} onClose={() => setTarget(null)} size="lg" title={target?.mode === "edit" ? `Modifier « ${target.zone.name} »` : "Nouvelle commune"}>
        {target && <ZoneForm key={target.mode === "edit" ? target.zone.id : "new"} zone={target.mode === "edit" ? target.zone : null} onClose={() => setTarget(null)} />}
      </Dialog>

      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        pending={del.pending}
        error={del.formError}
        title={removing ? `Supprimer « ${removing.name} » ?` : ""}
        confirmLabel="Supprimer"
        description="Si des commandes passées utilisent cette commune, elle est seulement désactivée (l'historique reste lisible). Sinon elle est supprimée."
        onConfirm={() =>
          removing &&
          del.run(() => deleteZone(removing.id), {
            done: "Supprimée",
            onSuccess: (r) => {
              setRemoving(null);
              if (r.mode === "deactivated") toast({ title: `${removing.name} désactivée`, description: "Des commandes l'utilisent : elle est conservée mais n'est plus proposée.", tone: "info" });
            },
          })
        }
      />
    </>
  );
}

function ThresholdPanel({ threshold }: { threshold: number }) {
  const [value, setValue] = useState<number | null>(threshold);
  const a = useAdminAction();
  const dirty = value !== threshold;
  return (
    <Panel title="Livraison offerte" description="À partir de ce montant de plats, les frais de livraison sont offerts, quelle que soit la commune.">
      <form
        noValidate
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void a.run(() => saveDeliverySettings({ freeDeliveryThreshold: value ?? Number.NaN }), { done: "Enregistré" });
        }}
      >
        <NumberField label="Seuil de livraison offerte" suffix="DA" min={0} max={1_000_000} value={value} onChange={setValue} error={a.fieldErrors.freeDeliveryThreshold} containerClassName="w-56" hint="0 = toujours offerte." />
        <Btn type="submit" variant="primary" icon="check" loading={a.pending} disabled={!dirty}>
          Enregistrer
        </Btn>
        {a.done && !dirty && <span className="pb-2 text-body-sm font-bold text-primary" role="status">{a.done}</span>}
      </form>
      <FormError message={a.formError} className="mt-3" />
    </Panel>
  );
}

function ZoneForm({ zone, onClose }: { zone: ZoneAdminDTO | null; onClose: () => void }) {
  const [name, setName] = useState(zone?.name ?? "");
  const [id, setId] = useState(zone?.id ?? "");
  const [idTouched, setIdTouched] = useState(false);
  const [aliases, setAliases] = useState(zone?.aliases ?? []);
  const [fee, setFee] = useState<number | null>(zone?.fee ?? 600);
  const [etaMin, setEtaMin] = useState<number | null>(zone?.etaMin ?? 30);
  const [etaMax, setEtaMax] = useState<number | null>(zone?.etaMax ?? 40);
  const [lat, setLat] = useState<number | null>(zone?.lat ?? 36.75);
  const [lng, setLng] = useState<number | null>(zone?.lng ?? 3.05);
  const [active, setActive] = useState(zone?.active ?? true);
  const a = useAdminAction();

  const submit = () =>
    a.run(
      () =>
        upsertZone({
          id,
          name,
          aliases,
          fee: fee ?? Number.NaN,
          etaMin: etaMin ?? Number.NaN,
          etaMax: etaMax ?? Number.NaN,
          lat: lat ?? Number.NaN,
          lng: lng ?? Number.NaN,
          active,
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
      <InputField
        label="Commune"
        required
        data-autofocus=""
        value={name}
        maxLength={80}
        error={a.fieldErrors.name}
        containerClassName="sm:col-span-2"
        onChange={(e) => {
          setName(e.target.value);
          if (!zone && !idTouched) setId(slugify(e.target.value));
        }}
      />
      <InputField label="Identifiant" value={id} readOnly={Boolean(zone)} maxLength={80} error={a.fieldErrors.id} hint={zone ? "Fixé à la création." : "Utilisé en interne."} onChange={(e) => { setIdTouched(true); setId(slugify(e.target.value)); }} containerClassName="sm:col-span-2" />
      <div className="sm:col-span-2">
        <TagInput
          label="Noms reconnus dans l'adresse (alias)"
          values={aliases}
          onChange={setAliases}
          max={20}
          transform={(v) => v.toLowerCase()}
          placeholder="hydra, sidi yahia…"
          hint="Quand l'adresse d'un client contient l'un de ces mots, la commune est proposée. En minuscules, sans accent."
          error={a.fieldErrors.aliases}
        />
      </div>
      <NumberField label="Frais de livraison" required suffix="DA" min={0} max={100_000} value={fee} onChange={setFee} error={a.fieldErrors.fee} />
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Délai min" required suffix="min" min={1} max={240} value={etaMin} onChange={setEtaMin} error={a.fieldErrors.etaMin} />
        <NumberField label="Délai max" required suffix="min" min={1} max={240} value={etaMax} onChange={setEtaMax} error={a.fieldErrors.etaMax} />
      </div>
      <NumberField label="Latitude" required decimal value={lat} onChange={setLat} error={a.fieldErrors.lat} hint="Ex. 36.7538 (Alger)." />
      <NumberField label="Longitude" required decimal value={lng} onChange={setLng} error={a.fieldErrors.lng} hint="Ex. 3.0588. Copiable depuis Google Maps (clic droit sur la carte)." />
      <div className="sm:col-span-2">
        <CheckField label="Commune desservie (proposée au paiement)" checked={active} onChange={setActive} />
      </div>
      <FormError message={a.formError} className="sm:col-span-2" />
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Btn variant="secondary" onClick={onClose} disabled={a.pending}>
          Annuler
        </Btn>
        <Btn type="submit" variant="primary" icon="check" loading={a.pending}>
          Enregistrer
        </Btn>
      </div>
    </form>
  );
}

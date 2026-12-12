"use client";

import { useState } from "react";
import { setStaffActive, updateStaffProfile, updateStaffRole } from "@/app/actions/admin/staff";
import { toast } from "@/components/ui/Toast";
import { STAFF_ROLES, type StaffRole } from "@/lib/contracts/enums";
import { STAFF_ROLE_LABEL, type StaffMemberDTO } from "@/lib/contracts/staff";
import { normalizePhone } from "@/lib/format";
import { useFormat, useT } from "@/lib/i18n/client";
import { Btn } from "@/components/admin/ui/Btn";
import { ContactActions } from "@/components/admin/ui/ContactActions";
import { InputField, SelectField } from "@/components/admin/ui/Fields";
import { Switch } from "@/components/admin/ui/Switch";
import { Badge } from "@/components/admin/ui/StatusBadge";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";

export const ROLE_OPTIONS = STAFF_ROLES.map((r) => ({ value: r, label: STAFF_ROLE_LABEL[r] }));
export const ROLE_HINT: Record<StaffRole, string> = {
  admin: "Accès complet.",
  courier: "Uniquement ses livraisons.",
};

export function RoleBadge({ role }: { role: StaffRole }) {
  const tr = useT();
  return role === "admin" ? (
    <Badge tone="primary" icon="badge">
      {tr(STAFF_ROLE_LABEL.admin)}
    </Badge>
  ) : (
    <Badge tone="attention" icon="moped">
      {tr(STAFF_ROLE_LABEL.courier)}
    </Badge>
  );
}

/** One badge for where this person stands: disabled, invited but never signed in, or active. */
export function AccessBadge({ member }: { member: StaffMemberDTO }) {
  const tr = useT();
  if (!member.active) return <Badge icon="block">{tr("Désactivé")}</Badge>;
  if (!member.linked) return <Badge tone="attention" icon="schedule">{tr("Jamais connecté")}</Badge>;
  return <Badge tone="primary" icon="check_circle">{tr("Actif")}</Badge>;
}

/** Everything about one team member: reach them, see their workload, edit their profile and access. */
export function StaffPanelBody({ member, self }: { member: StaffMemberDTO; self: boolean }) {
  const tr = useT();
  const fmt = useFormat();
  const courier = member.role === "courier";
  const cell = "min-w-0 bg-surface-container-lowest px-3 py-2";
  return (
    <div className="space-y-5">
      <ContactActions name={member.displayName} phone={member.phone ? normalizePhone(member.phone) : null} email={member.email} whatsappText={`Bonjour ${member.displayName.split(" ")[0]}, c'est La Dentelle.`} />

      {courier && (
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg bg-outline-variant/50">
          <div className={cell}>
            <dt className="text-body-sm text-on-surface-variant">{tr("En cours")}</dt>
            <dd className="tabular text-headline-sm font-bold text-on-surface">{member.activeOrders}</dd>
          </div>
          <div className={cell}>
            <dt className="text-body-sm text-on-surface-variant">{tr("Livrées (30 j)")}</dt>
            <dd className="tabular text-headline-sm font-bold text-on-surface">{member.delivered30d}</dd>
          </div>
        </dl>
      )}

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-body-sm">
        <dt className="text-on-surface-variant">{tr("Email Google")}</dt>
        <dd className="break-all font-bold">{member.email}</dd>
        {courier && (
          <>
            <dt className="text-on-surface-variant">{tr("Dernière livraison")}</dt>
            <dd className="font-bold">{member.lastDeliveredAt ? fmt.date(member.lastDeliveredAt) : tr("Jamais")}</dd>
          </>
        )}
        <dt className="text-on-surface-variant">{tr("Ajouté le")}</dt>
        <dd className="font-bold">
          {fmt.date(member.createdAt)}
          {member.invitedByName ? ` ${tr("par")} ${member.invitedByName}` : ""}
        </dd>
        <dt className="text-on-surface-variant">{tr("Connexion")}</dt>
        <dd className="font-bold">{member.linked ? tr("S'est déjà connecté") : tr("Ne s'est jamais connecté")}</dd>
      </dl>

      <ProfileForm key={`${member.id}:${member.role}`} member={member} />

      <section aria-label={tr("Accès")} className="space-y-3 border-t border-outline-variant/40 pt-4">
        <h3 className="text-label-lg font-bold text-on-surface">{tr("Accès")}</h3>
        <RoleControl member={member} self={self} />
        <ActiveControl member={member} self={self} />
      </section>
    </div>
  );
}

function ProfileForm({ member }: { member: StaffMemberDTO }) {
  const tr = useT();
  const a = useAdminAction();
  const [displayName, setDisplayName] = useState(member.displayName);
  const [phone, setPhone] = useState(member.phone ?? "");
  const [vehicle, setVehicle] = useState(member.vehicle ?? "");
  const courier = member.role === "courier";
  const dirty = displayName.trim() !== member.displayName || phone.trim() !== (member.phone ?? "") || (courier && vehicle.trim() !== (member.vehicle ?? ""));
  return (
    <form
      noValidate
      className="space-y-3 border-t border-outline-variant/40 pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        void a.run(() => updateStaffProfile({ id: member.id, displayName, phone: phone.trim() || null, vehicle: courier ? vehicle : null }), { done: "Profil enregistré" });
      }}
    >
      <h3 className="text-label-lg font-bold text-on-surface">{tr("Profil")}</h3>
      <InputField label={tr("Nom affiché")} value={displayName} maxLength={60} onChange={(e) => setDisplayName(e.target.value)} error={a.fieldErrors.displayName} />
      <InputField label={tr("Téléphone")} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={a.fieldErrors.phone} />
      {courier && <InputField label={tr("Véhicule")} value={vehicle} maxLength={60} placeholder={tr("Scooter, vélo…")} onChange={(e) => setVehicle(e.target.value)} error={a.fieldErrors.vehicle} />}
      {a.formError && !Object.keys(a.fieldErrors).length && (
        <p role="alert" className="text-body-sm text-error">
          {a.formError}
        </p>
      )}
      <div className="flex justify-end">
        <Btn type="submit" size="sm" variant="primary" icon="check" loading={a.pending} disabled={!dirty}>
          {tr("Enregistrer")}
        </Btn>
      </div>
    </form>
  );
}

function RoleControl({ member, self }: { member: StaffMemberDTO; self: boolean }) {
  const tr = useT();
  const a = useAdminAction();
  return (
    <div>
      <SelectField
        label={tr("Rôle")}
        value={member.role}
        disabled={a.pending || self}
        onChange={(e) => {
          const role = e.target.value as StaffRole;
          void a.run(() => updateStaffRole({ id: member.id, role }), { done: "Rôle modifié" }).then((r) => !r.ok && toast({ title: r.message, tone: "error", duration: 6000 }));
        }}
        options={ROLE_OPTIONS}
        hint={self ? tr("Votre propre rôle ne se change pas ici.") : tr(ROLE_HINT[member.role])}
      />
    </div>
  );
}

function ActiveControl({ member, self }: { member: StaffMemberDTO; self: boolean }) {
  const tr = useT();
  const a = useAdminAction();
  return (
    <Switch
      checked={member.active}
      pending={a.pending}
      disabled={self}
      label={tr("Peut se connecter")}
      description={self ? tr("Vous ne pouvez pas désactiver votre propre accès.") : member.active ? tr("Désactivez l'accès pour retirer cette personne de l'équipe sans la supprimer.") : tr("Cette personne ne peut plus se connecter.")}
      onChange={(active) => void a.run(() => setStaffActive({ id: member.id, active }), { done: active ? "Accès activé" : "Accès désactivé" }).then((r) => !r.ok && toast({ title: r.message, tone: "error", duration: 6000 }))}
    />
  );
}

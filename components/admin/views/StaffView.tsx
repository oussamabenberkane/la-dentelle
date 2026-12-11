"use client";

import { useFormat, useT } from "@/lib/i18n/client";
import { useState } from "react";
import { inviteStaff, setStaffActive, updateStaffRole } from "@/app/actions/admin/staff";
import { toast } from "@/components/ui/Toast";
import { STAFF_ROLES, type StaffRole } from "@/lib/contracts/enums";
import { STAFF_ROLE_LABEL, type StaffMemberDTO } from "@/lib/contracts/staff";
import { formatPhone } from "@/lib/format";
import { Btn } from "@/components/admin/ui/Btn";
import { DataTable, type Column } from "@/components/admin/ui/DataTable";
import { Dialog } from "@/components/admin/ui/Dialog";
import { FormError, InputField, SelectField } from "@/components/admin/ui/Fields";
import { PageHeader } from "@/components/admin/ui/Layout";
import { EmptyState } from "@/components/admin/ui/States";
import { Badge } from "@/components/admin/ui/StatusBadge";
import { Switch } from "@/components/admin/ui/Switch";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";

const ROLE_OPTIONS = STAFF_ROLES.map((r) => ({ value: r, label: STAFF_ROLE_LABEL[r] }));
const ROLE_HINT: Record<StaffRole, string> = {
  admin: "Accès complet.",
  courier: "Uniquement ses livraisons.",
};

export function StaffView({ staff, currentId }: { staff: StaffMemberDTO[]; currentId: string }) {
  const tr = useT();
  const fmt = useFormat();
  const [inviting, setInviting] = useState(false);

  const columns: Column<StaffMemberDTO>[] = [
    {
      key: "name",
      header: "Membre",
      primary: true,
      sortValue: (s) => s.displayName,
      cell: (s) => (
        <div className="min-w-0">
          <p className="truncate font-bold text-on-surface">
            {s.displayName} {s.id === currentId && <Badge tone="primary">{tr("Vous")}</Badge>}
          </p>
          <p className="truncate text-body-sm text-on-surface-variant">{s.email}</p>
        </div>
      ),
    },
    { key: "role", header: "Rôle", sortValue: (s) => s.role, cell: (s) => <RoleSelect member={s} self={s.id === currentId} /> },
    {
      key: "contact",
      header: "Contact",
      hideBelow: "lg",
      cell: (s) => (
        <span className="text-on-surface-variant">
          {s.phone ? formatPhone(s.phone) : tr("Pas de téléphone")}
          {s.vehicle ? `, ${s.vehicle}` : ""}
        </span>
      ),
    },
    { key: "linked", header: "Connexion", hideBelow: "xl", cell: (s) => (s.linked ? <Badge icon="check_circle" tone="primary">{tr("Déjà connecté")}</Badge> : <Badge icon="schedule">{tr("Jamais connecté")}</Badge>) },
    { key: "since", header: "Ajouté le", hideBelow: "xl", sortValue: (s) => s.createdAt, cell: (s) => fmt.date(s.createdAt) },
    { key: "active", header: "Accès", cell: (s) => <ActiveSwitch member={s} self={s.id === currentId} /> },
  ];

  return (
    <>
      <PageHeader
        title={tr("Équipe")}
        description={tr("Seules les adresses listées ici peuvent se connecter avec Google. Aucun email n'est envoyé : la personne se connecte directement.")}
        actions={
          <Btn variant="primary" icon="person_add" onClick={() => setInviting(true)}>
            {tr("Ajouter un membre")}
          </Btn>
        }
      />
      <DataTable
        rows={staff}
        columns={columns}
        getRowId={(s) => s.id}
        caption={tr("Membres de l'équipe")}
        initialSort={{ key: "role" }}
        empty={<EmptyState icon="badge" title={tr("Personne dans l'équipe")} description={tr("Ajoutez la première personne pour qu'elle puisse se connecter.")} action={<Btn variant="primary" icon="person_add" onClick={() => setInviting(true)}>{tr("Ajouter un membre")}</Btn>} />}
      />
      <Dialog open={inviting} onClose={() => setInviting(false)} title={tr("Ajouter un membre")}>
        {inviting && <InviteForm onClose={() => setInviting(false)} />}
      </Dialog>
    </>
  );
}

function RoleSelect({ member, self }: { member: StaffMemberDTO; self: boolean }) {
  const tr = useT();
  const a = useAdminAction();
  return (
    <div>
      <SelectField
        label={<span className="sr-only">{tr("Rôle de")}{" "}{member.displayName}</span>}
        value={member.role}
        disabled={a.pending || self}
        onChange={(e) => {
          const role = e.target.value as StaffRole;
          void a.run(() => updateStaffRole({ id: member.id, role }), { done: "Rôle modifié" }).then((r) => !r.ok && toast({ title: r.message, tone: "error" }));
        }}
        options={ROLE_OPTIONS}
        containerClassName="w-40 gap-0"
        hint={undefined}
      />
      {self && <p className="mt-0.5 text-body-sm text-on-surface-variant">{tr("Votre propre rôle ne se change pas ici.")}</p>}
    </div>
  );
}

function ActiveSwitch({ member, self }: { member: StaffMemberDTO; self: boolean }) {
  const tr = useT();
  const a = useAdminAction();
  return (
    <div className="flex items-center gap-2">
      <Switch
        checked={member.active}
        pending={a.pending}
        disabled={self}
        aria-label={tr("Accès de {displayName} : {v1}. Changer", { displayName: member.displayName, v1: member.active ? "actif" : "désactivé" })}
        onChange={(active) => void a.run(() => setStaffActive({ id: member.id, active }), { done: active ? "Accès activé" : "Accès désactivé" }).then((r) => !r.ok && toast({ title: r.message, tone: "error", duration: 6000 }))}
      />
      <span className="text-body-sm font-bold" aria-hidden>{member.active ? tr("Actif") : tr("Désactivé")}</span>
    </div>
  );
}

function InviteForm({ onClose }: { onClose: () => void }) {
  const tr = useT();
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<StaffRole>("courier");
  const [phone, setPhone] = useState("");
  const [vehicle, setVehicle] = useState("");
  const a = useAdminAction();
  const submit = () => a.run(() => inviteStaff({ email, displayName, role, phone: phone || null, vehicle: role === "courier" ? vehicle : null }), { done: "Ajouté", onSuccess: onClose });
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <InputField label={tr("Adresse email Google")} required type="email" data-autofocus="" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} error={a.fieldErrors.email} hint={tr("Le compte Google que la personne utilisera pour se connecter.")} />
      <InputField label={tr("Nom affiché")} required value={displayName} maxLength={60} onChange={(e) => setDisplayName(e.target.value)} error={a.fieldErrors.displayName} />
      <SelectField label={tr("Rôle")} required value={role} onChange={(e) => setRole(e.target.value as StaffRole)} options={ROLE_OPTIONS} hint={ROLE_HINT[role]} error={a.fieldErrors.role} />
      <InputField label={tr("Téléphone")} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={a.fieldErrors.phone} />
      {role === "courier" && <InputField label={tr("Véhicule")} value={vehicle} maxLength={60} placeholder={tr("Scooter, vélo…")} onChange={(e) => setVehicle(e.target.value)} error={a.fieldErrors.vehicle} />}
      <FormError message={a.formError} />
      <div className="flex justify-end gap-2">
        <Btn variant="secondary" onClick={onClose} disabled={a.pending}>
          {tr("Annuler")}
        </Btn>
        <Btn type="submit" variant="primary" icon="person_add" loading={a.pending}>
          {tr("Ajouter")}
        </Btn>
      </div>
    </form>
  );
}

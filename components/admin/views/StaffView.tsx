"use client";

import { useState } from "react";
import { inviteStaff, setStaffActive, updateStaffRole } from "@/app/actions/admin/staff";
import { toast } from "@/components/ui/Toast";
import { STAFF_ROLES, type StaffRole } from "@/lib/contracts/enums";
import { STAFF_ROLE_LABEL, type StaffMemberDTO } from "@/lib/contracts/staff";
import { formatDate, formatPhone } from "@/lib/format";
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
  owner: "Accès complet, équipe et journal compris.",
  manager: "Tout, sauf l'équipe et le journal.",
  kitchen: "Commandes en cuisine et disponibilité des plats.",
  courier: "Uniquement ses livraisons.",
};

export function StaffView({ staff, currentId }: { staff: StaffMemberDTO[]; currentId: string }) {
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
            {s.displayName} {s.id === currentId && <Badge tone="primary">Vous</Badge>}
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
          {s.phone ? formatPhone(s.phone) : "Pas de téléphone"}
          {s.vehicle ? `, ${s.vehicle}` : ""}
        </span>
      ),
    },
    { key: "linked", header: "Connexion", hideBelow: "xl", cell: (s) => (s.linked ? <Badge icon="check_circle" tone="primary">Déjà connecté</Badge> : <Badge icon="schedule">Jamais connecté</Badge>) },
    { key: "since", header: "Ajouté le", hideBelow: "xl", sortValue: (s) => s.createdAt, cell: (s) => formatDate(s.createdAt) },
    { key: "active", header: "Accès", cell: (s) => <ActiveSwitch member={s} self={s.id === currentId} /> },
  ];

  return (
    <>
      <PageHeader
        title="Équipe"
        description="Seules les adresses listées ici peuvent se connecter avec Google. Aucun email n'est envoyé : la personne se connecte directement."
        actions={
          <Btn variant="primary" icon="person_add" onClick={() => setInviting(true)}>
            Ajouter un membre
          </Btn>
        }
      />
      <DataTable
        rows={staff}
        columns={columns}
        getRowId={(s) => s.id}
        caption="Membres de l'équipe"
        initialSort={{ key: "role" }}
        empty={<EmptyState icon="badge" title="Personne dans l'équipe" description="Ajoutez la première personne pour qu'elle puisse se connecter." action={<Btn variant="primary" icon="person_add" onClick={() => setInviting(true)}>Ajouter un membre</Btn>} />}
      />
      <Dialog open={inviting} onClose={() => setInviting(false)} title="Ajouter un membre">
        {inviting && <InviteForm onClose={() => setInviting(false)} />}
      </Dialog>
    </>
  );
}

function RoleSelect({ member, self }: { member: StaffMemberDTO; self: boolean }) {
  const a = useAdminAction();
  return (
    <div>
      <SelectField
        label={<span className="sr-only">Rôle de {member.displayName}</span>}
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
      {self && <p className="mt-0.5 text-body-sm text-on-surface-variant">Votre propre rôle ne se change pas ici.</p>}
    </div>
  );
}

function ActiveSwitch({ member, self }: { member: StaffMemberDTO; self: boolean }) {
  const a = useAdminAction();
  return (
    <div className="flex items-center gap-2">
      <Switch
        checked={member.active}
        pending={a.pending}
        disabled={self}
        aria-label={`Accès de ${member.displayName} : ${member.active ? "actif" : "désactivé"}. Changer`}
        onChange={(active) => void a.run(() => setStaffActive({ id: member.id, active }), { done: active ? "Accès activé" : "Accès désactivé" }).then((r) => !r.ok && toast({ title: r.message, tone: "error", duration: 6000 }))}
      />
      <span className="text-body-sm font-bold" aria-hidden>{member.active ? "Actif" : "Désactivé"}</span>
    </div>
  );
}

function InviteForm({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<StaffRole>("kitchen");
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
      <InputField label="Adresse email Google" required type="email" data-autofocus="" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} error={a.fieldErrors.email} hint="Le compte Google que la personne utilisera pour se connecter." />
      <InputField label="Nom affiché" required value={displayName} maxLength={60} onChange={(e) => setDisplayName(e.target.value)} error={a.fieldErrors.displayName} />
      <SelectField label="Rôle" required value={role} onChange={(e) => setRole(e.target.value as StaffRole)} options={ROLE_OPTIONS} hint={ROLE_HINT[role]} error={a.fieldErrors.role} />
      <InputField label="Téléphone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={a.fieldErrors.phone} />
      {role === "courier" && <InputField label="Véhicule" value={vehicle} maxLength={60} placeholder="Scooter, vélo…" onChange={(e) => setVehicle(e.target.value)} error={a.fieldErrors.vehicle} />}
      <FormError message={a.formError} />
      <div className="flex justify-end gap-2">
        <Btn variant="secondary" onClick={onClose} disabled={a.pending}>
          Annuler
        </Btn>
        <Btn type="submit" variant="primary" icon="person_add" loading={a.pending}>
          Ajouter
        </Btn>
      </div>
    </form>
  );
}

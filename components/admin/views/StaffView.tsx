"use client";

import { useState, useSyncExternalStore } from "react";
import { inviteStaff } from "@/app/actions/admin/staff";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import type { StaffRole } from "@/lib/contracts/enums";
import type { StaffMemberDTO } from "@/lib/contracts/staff";
import { formatPhone, normalizePhone } from "@/lib/format";
import { useT } from "@/lib/i18n/client";
import { Avatar } from "@/components/admin/ui/Avatar";
import { Btn } from "@/components/admin/ui/Btn";
import { ContactActions } from "@/components/admin/ui/ContactActions";
import { Dialog } from "@/components/admin/ui/Dialog";
import { DirectoryIntro } from "@/components/admin/ui/DirectoryIntro";
import { FormError, InputField, SelectField } from "@/components/admin/ui/Fields";
import { Stat } from "@/components/admin/ui/Layout";
import { SegmentedControl } from "@/components/admin/ui/SegmentedControl";
import { EmptyState } from "@/components/admin/ui/States";
import { Badge } from "@/components/admin/ui/StatusBadge";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";
import { AccessBadge, ROLE_HINT, ROLE_OPTIONS, RoleBadge, StaffPanelBody } from "./StaffPanel";

type Filter = "all" | "admin" | "courier" | "off";

/** Table + side panel from 80 rem (the sidebar and the panel need the room); a sheet below. */
const WIDE = "(min-width: 80rem)";
function useWide(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(WIDE);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}

const phoneOf = (s: StaffMemberDTO) => (s.phone ? normalizePhone(s.phone) : null);
const firstName = (s: StaffMemberDTO) => s.displayName.split(" ")[0] ?? s.displayName;

export function StaffView({ staff, currentId }: { staff: StaffMemberDTO[]; currentId: string }) {
  const tr = useT();
  const wide = useWide();
  const [invite, setInvite] = useState<{ role: StaffRole } | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const active = staff.filter((s) => s.active);
  const admins = active.filter((s) => s.role === "admin");
  const couriers = active.filter((s) => s.role === "courier");
  const onRoad = couriers.filter((s) => s.activeOrders > 0);
  const neverSignedIn = active.filter((s) => !s.linked);

  const rows = staff.filter((s) => (filter === "all" ? true : filter === "off" ? !s.active : s.active && s.role === filter));
  const selected = staff.find((s) => s.id === pickedId) ?? null;

  const pick = (id: string) => {
    setPickedId(id);
    if (!wide) setSheetOpen(true);
  };

  const notices: { key: string; text: string; action?: { label: string; role: StaffRole } }[] = [];
  if (staff.length > 0 && couriers.length === 0) {
    notices.push({ key: "courier", text: tr("Aucun livreur actif : aucune commande ne peut être livrée."), action: { label: tr("Ajouter un livreur"), role: "courier" } });
  }
  if (admins.length === 1) {
    notices.push({ key: "admin", text: tr("Un seul administrateur actif. Ajoutez-en un second pour ne jamais perdre l'accès."), action: { label: tr("Ajouter un administrateur"), role: "admin" } });
  }
  if (neverSignedIn.length > 0) {
    notices.push({
      key: "never",
      text: tr("{n} personne(s) ne se sont jamais connectées. Vérifiez que l'adresse Google est la bonne.", { n: neverSignedIn.length }),
    });
  }

  const filters: { value: Filter; label: string; badge: number }[] = [
    { value: "all", label: "Tous", badge: staff.length },
    { value: "admin", label: "Administrateurs", badge: admins.length },
    { value: "courier", label: "Livreurs", badge: couriers.length },
    { value: "off", label: "Désactivés", badge: staff.length - active.length },
  ];

  return (
    <div className="adm-directory">
      <DirectoryIntro
        title="Équipe"
        description="Gérez les accès, les rôles et les disponibilités de votre équipe."
        count={active.length}
        countLabel="membres actifs"
        action={
          <Btn variant="secondary" icon="person_add" onClick={() => setInvite({ role: "courier" })}>
            {tr("Ajouter un membre")}
          </Btn>
        }
      />

      <div className="adm-directory-stats mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-outline-variant/50 bg-outline-variant/50 lg:grid-cols-4 *:bg-surface-container-lowest">
        <Stat label="Administrateurs" value={admins.length} />
        <Stat label="Livreurs" value={couriers.length} />
        <Stat label="En tournée" value={onRoad.length} note={couriers.length ? tr("sur {n} livreur(s)", { n: couriers.length }) : undefined} />
        <Stat label="Jamais connectés" value={neverSignedIn.length} />
      </div>

      {notices.length > 0 && (
        <section aria-label={tr("À vérifier")} className="mb-4">
          <ul className="grid grid-cols-1 gap-2">
            {notices.map((n) => (
              <li key={n.key} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-secondary-container/50 px-3 py-2">
                <Icon name="info" size={20} className="shrink-0 text-secondary" />
                <p className="min-w-0 flex-1 text-body-sm font-bold text-on-surface">{n.text}</p>
                {n.action && (
                  <Btn size="sm" variant="secondary" icon="person_add" onClick={() => setInvite({ role: n.action!.role })}>
                    {n.action.label}
                  </Btn>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {staff.length === 0 ? (
        <EmptyState
          icon="badge"
          title={tr("Personne dans l'équipe")}
          action={
            <Btn variant="primary" icon="person_add" onClick={() => setInvite({ role: "admin" })}>
              {tr("Ajouter un membre")}
            </Btn>
          }
        />
      ) : (
        <>
          <div className="mb-3 overflow-x-auto">
            <SegmentedControl aria-label="Filtrer l'équipe" value={filter} onChange={setFilter} options={filters} />
          </div>

          <div className="items-start gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_24rem]">
            <div className="min-w-0">
              {rows.length === 0 ? (
                <EmptyState
                  icon="group"
                  title={tr("Personne dans cette liste")}
                  action={
                    <Btn variant="secondary" icon="close" onClick={() => setFilter("all")}>
                      {tr("Voir toute l'équipe")}
                    </Btn>
                  }
                />
              ) : (
                <>
                  <div className="adm-directory-table max-xl:hidden overflow-hidden rounded-xl border border-outline-variant/50 bg-surface-container-lowest">
                    <table className="w-full text-start text-body-sm">
                      <caption className="sr-only">{tr("Membres de l'équipe")}</caption>
                      <thead className="bg-surface-container-low text-on-surface-variant">
                        <tr>
                          <th scope="col" className="h-10 px-3 text-start font-bold">{tr("Membre")}</th>
                          <th scope="col" className="whitespace-nowrap px-3 text-start font-bold">{tr("Rôle")}</th>
                          <th scope="col" className="whitespace-nowrap px-3 text-start font-bold max-2xl:hidden">{tr("Livraisons")}</th>
                          <th scope="col" className="whitespace-nowrap px-3 text-start font-bold">{tr("Accès")}</th>
                          <th scope="col" className="px-3"><span className="sr-only">{tr("Contacter")}</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((s) => {
                          const open = selected?.id === s.id;
                          return (
                            <tr key={s.id} className={cn("relative h-(--adm-row-h) border-t border-outline-variant/40 transition-colors", open ? "bg-primary-fixed/40" : "hover:bg-surface-container-low/70", !s.active && "text-on-surface-variant")}>
                              <th scope="row" className={cn("px-3 py-1.5 text-start", open && "shadow-[inset_3px_0_0_0_var(--color-primary)]")}>
                                <button type="button" onClick={() => pick(s.id)} aria-pressed={open} className="block w-full rounded-md text-start after:absolute after:inset-0 after:content-['']">
                                  <Identity s={s} self={s.id === currentId} />
                                </button>
                              </th>
                              <td className="px-3"><RoleBadge role={s.role} /></td>
                              <td className="px-3 max-2xl:hidden"><Load s={s} /></td>
                              <td className="px-3"><AccessBadge member={s} /></td>
                              <td className="relative z-10 px-2">
                                <ContactActions compact name={s.displayName} phone={phoneOf(s)} whatsappText={`Bonjour ${firstName(s)}, c'est La Dentelle.`} className="justify-end" />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <ul className="adm-directory-cards grid grid-cols-1 gap-2 xl:hidden" aria-label={tr("Membres de l'équipe")}>
                    {rows.map((s) => (
                      <li key={s.id} className="relative rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-3 transition-colors hover:bg-surface-container-low/70">
                        <button type="button" onClick={() => pick(s.id)} className="block w-full rounded-md text-start after:absolute after:inset-0 after:content-['']">
                          <Identity s={s} self={s.id === currentId} />
                          <span className="mt-2 flex flex-wrap items-center gap-1.5">
                            <RoleBadge role={s.role} />
                            <AccessBadge member={s} />
                            <Load s={s} />
                          </span>
                        </button>
                        <ContactActions className="relative z-10 mt-2" name={s.displayName} phone={phoneOf(s)} whatsappText={`Bonjour ${firstName(s)}, c'est La Dentelle.`} />
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            {wide && (
              <aside aria-label={tr("Fiche du membre")} className="adm-directory-panel sticky top-4 flex max-h-[calc(100dvh-2rem)] min-w-0 flex-col overflow-hidden rounded-xl bg-surface-container-lowest shadow-card">
                {selected ? (
                  <>
                    <div className="flex items-start gap-3 px-4 pb-3 pt-4">
                      <Avatar id={selected.id} name={selected.displayName} size="lg" ring className="mt-1 ms-1" />
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate text-headline-sm font-bold text-on-surface">{selected.displayName}</h2>
                        <p className="mb-1 truncate text-body-sm text-on-surface-variant">{selected.phone ? formatPhone(normalizePhone(selected.phone)) : selected.email}</p>
                        <span className="flex flex-wrap gap-1.5">
                          <RoleBadge role={selected.role} />
                          <AccessBadge member={selected} />
                        </span>
                      </div>
                      <button type="button" onClick={() => setPickedId(null)} aria-label={tr("Fermer la fiche")} className="grid size-8 shrink-0 place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container-high">
                        <Icon name="close" size={20} />
                      </button>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
                      <StaffPanelBody member={selected} self={selected.id === currentId} />
                    </div>
                  </>
                ) : (
                  <RolesGuide />
                )}
              </aside>
            )}
          </div>
        </>
      )}

      {!wide && (
        <Dialog open={sheetOpen && Boolean(selected)} onClose={() => setSheetOpen(false)} title={selected?.displayName ?? ""} description={selected && <span className="flex flex-wrap gap-1.5"><RoleBadge role={selected.role} /><AccessBadge member={selected} /></span>}>
          {selected && <StaffPanelBody member={selected} self={selected.id === currentId} />}
        </Dialog>
      )}

      <Dialog open={invite !== null} onClose={() => setInvite(null)} title={tr("Ajouter un membre")}>
        {invite && <InviteForm initialRole={invite.role} onClose={() => setInvite(null)} />}
      </Dialog>
    </div>
  );
}

function Identity({ s, self }: { s: StaffMemberDTO; self: boolean }) {
  const tr = useT();
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar id={s.id} name={s.displayName} />
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="truncate font-bold text-on-surface">{s.displayName}</span>
          {self && <Badge tone="primary">{tr("Vous")}</Badge>}
        </span>
        <span className="block truncate text-body-sm text-on-surface-variant">{s.email}</span>
      </span>
    </span>
  );
}

/** Couriers: free or busy right now. Everyone else has no workload. */
function Load({ s }: { s: StaffMemberDTO }) {
  const tr = useT();
  if (s.role !== "courier" || !s.active) return null;
  return s.activeOrders > 0 ? (
    <Badge tone="culinary" icon="local_shipping">
      {tr("{activeOrders} en cours", { activeOrders: s.activeOrders })}
    </Badge>
  ) : (
    <Badge icon="check">{tr("Libre")}</Badge>
  );
}

/** Shown in the panel until someone is picked: who can do what, and how sign-in works. */
function RolesGuide() {
  const tr = useT();
  return (
    <div className="space-y-4 px-5 py-8">
      <span className="grid size-12 place-items-center rounded-full border-2 border-dotted border-outline-variant text-primary">
        <Icon name="badge" size={24} />
      </span>
      <p className="text-body-md font-bold text-on-surface">{tr("Choisissez un membre pour voir sa fiche.")}</p>
      <dl className="space-y-3 text-body-sm">
        <div>
          <dt><RoleBadge role="admin" /></dt>
          <dd className="mt-1 text-on-surface-variant">{tr("Accès complet : commandes, carte, clients, réglages et équipe.")}</dd>
        </div>
        <div>
          <dt><RoleBadge role="courier" /></dt>
          <dd className="mt-1 text-on-surface-variant">{tr("Voit uniquement ses livraisons.")}</dd>
        </div>
      </dl>
      <p className="text-body-sm text-on-surface-variant">{tr("Seules les adresses listées ici peuvent se connecter avec Google. Aucun email n'est envoyé : la personne se connecte directement.")}</p>
    </div>
  );
}

function InviteForm({ initialRole, onClose }: { initialRole: StaffRole; onClose: () => void }) {
  const tr = useT();
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<StaffRole>(initialRole);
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
      <SelectField label={tr("Rôle")} required value={role} onChange={(e) => setRole(e.target.value as StaffRole)} options={ROLE_OPTIONS} hint={tr(ROLE_HINT[role])} error={a.fieldErrors.role} />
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

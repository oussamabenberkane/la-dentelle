"use client";

import Link from "next/link";
import { useState } from "react";
import { logCustomerContact, removeCustomerContact, saveCustomerNote } from "@/app/actions/admin/customers";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { CONTACT_CHANNEL_LABEL, CONTACT_CHANNELS, CONTACT_NOTE_MAX, CUSTOMER_NOTE_MAX, SEGMENT_STYLE, type ContactChannel } from "@/lib/contracts/customers";
import { formatPhone, formatTime, pluralize } from "@/lib/format";
import { useFormat, useT } from "@/lib/i18n/client";
import type { CustomerDetailDTO, CustomerListItemDTO } from "@/lib/server/account/admin-queries";
import { Avatar } from "@/components/admin/ui/Avatar";
import { Btn, IconBtn } from "@/components/admin/ui/Btn";
import { ConfirmDialog } from "@/components/admin/ui/Dialog";
import { SegmentedControl } from "@/components/admin/ui/SegmentedControl";
import { ContactActions } from "@/components/admin/ui/ContactActions";
import { InputField, TextAreaField } from "@/components/admin/ui/Fields";
import { Badge, StatusBadge } from "@/components/admin/ui/StatusBadge";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";

type Tr = ReturnType<typeof useT>;

export function SegmentBadge({ segment, followedUp, className }: { segment: CustomerListItemDTO["segment"]; followedUp?: boolean; className?: string }) {
  const tr = useT();
  if (segment === "lapsed" && followedUp) {
    return (
      <Badge tone="primary" icon="check_circle" className={className}>
        {tr("Relancé")}
      </Badge>
    );
  }
  const s = SEGMENT_STYLE[segment];
  return (
    <Badge tone={s.tone} icon={s.icon} className={className}>
      {tr(s.label)}
    </Badge>
  );
}

/** "Aujourd'hui", "Hier", "Il y a 12 j", "Il y a 3 mois", or "Jamais". */
export function useSince() {
  const tr = useT();
  return (days: number | null): string => {
    if (days === null) return tr("Jamais");
    if (days === 0) return tr("Aujourd'hui");
    if (days === 1) return tr("Hier");
    if (days < 60) return tr("Il y a {days} j", { days });
    return tr("Il y a {months} mois", { months: Math.floor(days / 30) });
  };
}

export const fullName = (c: Pick<CustomerListItemDTO, "firstName" | "lastName">) => `${c.firstName} ${c.lastName}`.trim();

/** Draft opened in WhatsApp; neutral on purpose, staff edit it before sending. */
export function whatsappDraft(c: Pick<CustomerListItemDTO, "firstName" | "segment">): string {
  const hi = `Bonjour ${c.firstName}, c'est La Dentelle.`;
  if (c.segment === "lapsed") return `${hi} Ça fait un moment : une envie de commander ?`;
  if (c.segment === "never") return `${hi} Bienvenue ! Besoin d'aide pour passer votre première commande ?`;
  if (c.segment === "loyal") return `${hi} Merci pour votre fidélité !`;
  return hi;
}

/** Avatar, name and email: the identity cell of rows, chips and panel headers. */
export function Identity({ c, size = "md", ring, badge }: { c: CustomerListItemDTO; size?: "sm" | "md" | "lg"; ring?: boolean; badge?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar id={c.id} name={fullName(c)} size={size} ring={ring} />
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="truncate font-bold text-on-surface">{fullName(c)}</span>
          {badge && <SegmentBadge segment={c.segment} followedUp={c.followedUp} />}
        </span>
        <span className="block truncate text-body-sm text-on-surface-variant">{c.email}</span>
      </span>
    </span>
  );
}

const ADVICE_BG: Record<"neutral" | "primary" | "attention" | "culinary" | "success", string> = {
  attention: "bg-secondary-container/50",
  success: "bg-primary-fixed/50",
  primary: "bg-primary-fixed/50",
  culinary: "bg-tertiary-fixed/50",
  neutral: "bg-surface-container-low",
};

/** What to do about this customer, from their segment. Nothing to say for an ordinary active customer. */
export function RecommendedAction({ c }: { c: CustomerListItemDTO }) {
  const tr = useT();
  if (c.segment === "active") return null;
  const text: Record<Exclude<CustomerListItemDTO["segment"], "active">, string> = {
    lapsed: tr("Dernière commande il y a {days} jours. Un message pour lui rappeler le menu peut le faire revenir.", { days: c.daysSinceLastOrder ?? 0 }),
    loyal: tr("Un habitué : {n} commandes. Un mot de remerciement l'encourage à rester.", { n: c.orderCount }),
    new: tr("Inscrit depuis {days} jours. Vérifiez que sa première commande s'est bien passée.", { days: c.memberDays }),
    never: tr("Inscrit depuis {days} jours, sans commande. Un message de bienvenue peut l'aider à passer la première.", { days: c.memberDays }),
  };
  const s = c.followedUp ? { ...SEGMENT_STYLE.lapsed, tone: "primary" as const, icon: "check_circle" } : SEGMENT_STYLE[c.segment];
  return (
    <section aria-label={tr("Action conseillée")} className={cn("rounded-lg p-3", ADVICE_BG[s.tone])}>
      <h3 className="flex items-center gap-1.5 text-label-lg font-bold text-on-surface">
        <Icon name={s.icon} size={18} />
        {tr("Action conseillée")}
      </h3>
      <p className="mt-1 text-body-sm text-on-surface">
        {c.followedUp ? tr("Relancé il y a {days} j. Laissez-lui le temps de répondre avant de le recontacter.", { days: c.daysSinceContact ?? 0 }) : text[c.segment]}
      </p>
      <ContactActions className="mt-2" name={fullName(c)} phone={c.phone} email={c.email} whatsappText={whatsappDraft(c)} />
    </section>
  );
}

/** Three figures divided by hairlines. */
export function Figures({ c }: { c: CustomerListItemDTO }) {
  const tr = useT();
  const fmt = useFormat();
  const cell = "min-w-0 bg-surface-container-lowest px-3 py-2";
  return (
    <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-lg bg-outline-variant/50">
      <div className={cell}>
        <dt className="text-body-sm text-on-surface-variant">{tr("Commandes")}</dt>
        <dd className="tabular text-headline-sm font-bold text-on-surface">{c.orderCount}</dd>
      </div>
      <div className={cell}>
        <dt className="text-body-sm text-on-surface-variant">{tr("Total livré")}</dt>
        <dd className="tabular whitespace-nowrap text-headline-sm font-bold text-on-surface">{fmt.price(c.deliveredTotal)}</dd>
      </div>
      <div className={cell}>
        <dt className="text-body-sm text-on-surface-variant">{tr("Panier moyen")}</dt>
        <dd className="tabular whitespace-nowrap text-headline-sm font-bold text-on-surface">{c.avgBasket === null ? "—" : fmt.price(c.avgBasket)}</dd>
      </div>
    </dl>
  );
}

export function SectionTitle({ children }: { children: string }) {
  const tr = useT();
  return <h3 className="mb-2 text-label-lg font-bold text-on-surface">{tr(children)}</h3>;
}

export function UsualDishes({ dishes }: { dishes: CustomerDetailDTO["usualDishes"] }) {
  const tr = useT();
  if (dishes.length === 0) return <p className="text-body-sm text-on-surface-variant">{tr("Aucun plat livré pour le moment.")}</p>;
  return (
    <ul className="space-y-1.5">
      {dishes.map((d) => (
        <li key={d.name} className="flex items-baseline justify-between gap-3 text-body-sm">
          <span className="min-w-0 truncate font-bold text-on-surface">{d.name}</span>
          <span className="tabular shrink-0 text-on-surface-variant">{tr("{n} fois", { n: d.quantity })}</span>
        </li>
      ))}
    </ul>
  );
}

export function AddressList({ addresses }: { addresses: CustomerDetailDTO["addresses"] }) {
  const tr = useT();
  if (addresses.length === 0) return <p className="text-body-sm text-on-surface-variant">{tr("Aucune adresse enregistrée.")}</p>;
  return (
    <ul className="space-y-3">
      {addresses.map((a, i) => (
        <li key={i} className="flex gap-2 text-body-sm">
          <Icon name={a.isDefault ? "home_pin" : "location_on"} size={18} className="mt-0.5 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 font-bold text-on-surface">
              {a.label}
              {a.isDefault && <Badge tone="primary">{tr("Par défaut")}</Badge>}
            </p>
            <p className="text-on-surface-variant">{[a.street, a.building].filter(Boolean).join(", ")}</p>
            <p className="text-on-surface-variant">{a.area}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ContactDetails({ c }: { c: CustomerDetailDTO }) {
  const tr = useT();
  const fmt = useFormat();
  const provider = (p: string) => (p === "google" ? "Google" : tr("Email et mot de passe"));
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-body-sm">
      <dt className="text-on-surface-variant">{tr("Email")}</dt>
      <dd className="break-all font-bold">
        <a className="text-primary hover:underline" href={`mailto:${c.email}`}>
          {c.email}
        </a>
      </dd>
      <dt className="text-on-surface-variant">{tr("Téléphone")}</dt>
      <dd className="tabular font-bold">
        {c.phone ? (
          <a className="text-primary hover:underline" href={`tel:+213${c.phone}`}>
            {formatPhone(c.phone)}
          </a>
        ) : (
          tr("Non renseigné")
        )}
      </dd>
      <dt className="text-on-surface-variant">{tr("Connexion")}</dt>
      <dd className="flex flex-wrap gap-1">{c.providers.length ? c.providers.map((p) => <Badge key={p}>{provider(p)}</Badge>) : "—"}</dd>
      <dt className="text-on-surface-variant">{tr("Consentement")}</dt>
      <dd>{c.consentAt ? tr("Donné le {v0}", { v0: fmt.date(c.consentAt) }) : tr("Non enregistré (inscription sociale)")}</dd>
    </dl>
  );
}

/** Recent orders. `list` stacks each order on two lines (side panel); `table` is the full history. */
export function OrderHistory({ orders, canOrders, limit, variant }: { orders: CustomerDetailDTO["recentOrders"]; canOrders: boolean; limit?: number; variant: "list" | "table" }) {
  const tr = useT();
  const fmt = useFormat();
  const rows = limit ? orders.slice(0, limit) : orders;
  if (rows.length === 0) return <p className={cn("text-body-sm text-on-surface-variant", variant === "table" && "p-4")}>{tr("Ce client n'a pas encore commandé.")}</p>;
  const idCell = (id: string) =>
    canOrders ? (
      <Link href={`/admin/commandes?id=${id}`} className="inline-flex min-h-(--adm-ctl-h-sm) items-center font-bold text-primary hover:underline">
        {id}
      </Link>
    ) : (
      <span className="font-bold">{id}</span>
    );

  if (variant === "list") {
    return (
      <ul className="divide-y divide-outline-variant/40">
        {rows.map((o) => (
          <li key={o.id} className="py-1.5 text-body-sm">
            <div className="flex items-center justify-between gap-3">
              {idCell(o.id)}
              <span className="tabular whitespace-nowrap font-bold">{fmt.price(o.total)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="tabular text-on-surface-variant">
                {fmt.date(o.createdAt)} {tr("à")} {formatTime(o.createdAt)}
              </span>
              <StatusBadge status={o.status} />
            </div>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <table className="w-full text-start text-body-sm">
      <caption className="sr-only">{tr("Commandes du client")}</caption>
      <thead className="text-on-surface-variant">
        <tr>
          <th scope="col" className="px-4 py-2 text-start font-bold">{tr("Commande")}</th>
          <th scope="col" className="px-3 py-2 text-start font-bold">{tr("Date")}</th>
          <th scope="col" className="px-3 py-2 text-start font-bold">{tr("État")}</th>
          <th scope="col" className="px-4 py-2 text-end font-bold">{tr("Total")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((o) => (
          <tr key={o.id} className="border-t border-outline-variant/40">
            <th scope="row" className="px-4 text-start">{idCell(o.id)}</th>
            <td className="tabular px-3 py-2 text-on-surface-variant">
              {fmt.date(o.createdAt)} {tr("à")} {formatTime(o.createdAt)}
            </td>
            <td className="px-3 py-2"><StatusBadge status={o.status} /></td>
            <td className="tabular whitespace-nowrap px-4 py-2 text-end font-bold">{fmt.price(o.total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Private staff note. Read-only without `customers:write`. Remount (via `key`) when the saved note changes. */
export function NoteEditor({ userId, note, canWrite }: { userId: string; note: CustomerDetailDTO["note"]; canWrite: boolean }) {
  const tr: Tr = useT();
  const fmt = useFormat();
  const a = useAdminAction();
  const saved = note?.body ?? "";
  const [text, setText] = useState(saved);
  const dirty = text.trim() !== saved;

  const meta = note ? tr("Modifiée le {date}{by}", { date: fmt.date(note.updatedAt), by: note.updatedBy ? ` ${tr("par")} ${note.updatedBy}` : "" }) : null;

  if (!canWrite) {
    return note ? (
      <div>
        <p className="whitespace-pre-wrap text-body-sm text-on-surface">{note.body}</p>
        {meta && <p className="mt-1 text-body-sm text-on-surface-variant">{meta}</p>}
      </div>
    ) : (
      <p className="text-body-sm text-on-surface-variant">{tr("Aucune note.")}</p>
    );
  }
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void a.run(() => saveCustomerNote({ userId, body: text }), { done: text.trim() ? "Note enregistrée" : "Note supprimée" });
      }}
    >
      <TextAreaField
        label={<span className="sr-only">{tr("Note privée")}</span>}
        rows={3}
        value={text}
        maxLength={CUSTOMER_NOTE_MAX}
        placeholder={tr("Allergies, consignes de livraison, habitudes…")}
        onChange={(e) => {
          setText(e.target.value);
          a.clear();
        }}
        error={a.fieldErrors.body ?? a.formError}
        hint={meta ?? tr("Visible uniquement par l'équipe.")}
      />
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="tabular text-body-sm text-on-surface-variant" aria-live="polite">
          {text.length} / {CUSTOMER_NOTE_MAX}
        </span>
        <Btn type="submit" size="sm" variant="primary" icon="check" loading={a.pending} disabled={!dirty}>
          {tr("Enregistrer la note")}
        </Btn>
      </div>
    </form>
  );
}

export const ordersLabel = (n: number) => pluralize(n, "commande", "commandes");


/** Who reached out to this customer, when and how. Staff with `customers:write` can add and remove entries. */
export function ContactLog({ userId, contacts, canWrite }: { userId: string; contacts: CustomerDetailDTO["contacts"]; canWrite: boolean }) {
  const tr = useT();
  const fmt = useFormat();
  const add = useAdminAction();
  const del = useAdminAction();
  const [channel, setChannel] = useState<ContactChannel>("call");
  const [note, setNote] = useState("");
  const [removing, setRemoving] = useState<CustomerDetailDTO["contacts"][number] | null>(null);
  const options = CONTACT_CHANNELS.map((c) => ({ value: c, label: CONTACT_CHANNEL_LABEL[c] }));

  return (
    <div className="space-y-3">
      {canWrite && (
        <form
          noValidate
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void add.run(() => logCustomerContact({ userId, channel, note: note.trim() || null }), { done: "Contact enregistré", onSuccess: () => setNote("") });
          }}
        >
          <SegmentedControl aria-label="Comment l'avez-vous contacté ?" value={channel} onChange={setChannel} options={options} className="w-full *:flex-1" />
          <InputField
            label={<span className="sr-only">{tr("Note (facultatif)")}</span>}
            value={note}
            maxLength={CONTACT_NOTE_MAX}
            placeholder={tr("Note (facultatif) : rappellera ce week-end")}
            onChange={(e) => {
              setNote(e.target.value);
              add.clear();
            }}
            error={add.fieldErrors.note ?? add.formError}
          />
          <div className="flex justify-end">
            <Btn type="submit" size="sm" variant="primary" icon="check" loading={add.pending}>
              {tr("Enregistrer le contact")}
            </Btn>
          </div>
        </form>
      )}

      {contacts.length === 0 ? (
        <p className="text-body-sm text-on-surface-variant">{tr("Aucun contact enregistré. Notez ici les appels et messages pour ne pas relancer deux fois.")}</p>
      ) : (
        <ul className="divide-y divide-outline-variant/40">
          {contacts.map((c) => (
            <li key={c.id} className="flex items-start justify-between gap-2 py-2 text-body-sm">
              <div className="min-w-0">
                <p className="font-bold text-on-surface">
                  {tr(CONTACT_CHANNEL_LABEL[c.channel])}
                  <span className="font-normal text-on-surface-variant">
                    {", "}
                    {fmt.date(c.at)}
                    {c.by ? ` ${tr("par")} ${c.by}` : ""}
                  </span>
                </p>
                {c.note && <p className="mt-0.5 break-words text-on-surface-variant">{c.note}</p>}
              </div>
              {canWrite && <IconBtn icon="delete" label={tr("Supprimer ce contact")} variant="danger" onClick={() => setRemoving(c)} />}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={removing ? tr("Supprimer le contact du {date} ?", { date: fmt.date(removing.at) }) : ""}
        description={tr("L'entrée disparaît de l'historique. Le client peut réapparaître dans la liste à relancer.")}
        confirmLabel={tr("Supprimer")}
        pending={del.pending}
        error={del.formError}
        onConfirm={() => {
          if (!removing) return;
          void del.run(() => removeCustomerContact({ id: removing.id }), { done: "Contact supprimé", onSuccess: () => setRemoving(null) });
        }}
      />
    </div>
  );
}

"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { CONTACT_COOLDOWN_DAYS, CUSTOMER_SORT_LABEL, CUSTOMER_SORTS, LAPSED_DAYS, LOYAL_ORDERS, NEW_DAYS, type CustomerSegment, type CustomerSort } from "@/lib/contracts/customers";
import { formatPhone, pluralize } from "@/lib/format";
import { useFormat, useT } from "@/lib/i18n/client";
import type { CustomerDetailDTO, CustomerListDTO, CustomerListItemDTO, CustomerSummaryDTO } from "@/lib/server/account/admin-queries";
import { Avatar } from "@/components/admin/ui/Avatar";
import { BtnAnchor, BtnLink } from "@/components/admin/ui/Btn";
import { ContactActions } from "@/components/admin/ui/ContactActions";
import { DirectoryIntro } from "@/components/admin/ui/DirectoryIntro";
import { Stat, Toolbar } from "@/components/admin/ui/Layout";
import { PageLinks } from "@/components/admin/ui/Pagination";
import { UrlSearch } from "@/components/admin/ui/Search";
import { SegmentedLinks } from "@/components/admin/ui/SegmentedControl";
import { EmptyState } from "@/components/admin/ui/States";
import {
  AddressList,
  ContactLog,
  Figures,
  fullName,
  Identity,
  NoteEditor,
  OrderHistory,
  RecommendedAction,
  SectionTitle,
  SegmentBadge,
  UsualDishes,
  useSince,
  whatsappDraft,
} from "./ClientParts";

export interface ClientsViewProps {
  list: CustomerListDTO;
  summary: CustomerSummaryDTO;
  /** Best customers; null while a search or filter is active. */
  top: CustomerListItemDTO[] | null;
  selected: CustomerDetailDTO | null;
  q?: string;
  sort: CustomerSort;
  lapsedOnly: boolean;
  canExport: boolean;
  canWrite: boolean;
  canOrders: boolean;
}

export function ClientsView({ list, summary, top, selected, q, sort, lapsedOnly, canExport, canWrite, canOrders }: ClientsViewProps) {
  const tr = useT();
  const fmt = useFormat();
  const since = useSince();

  /** Every link keeps the search, sort and filter; only what changes is overridden. */
  const href = (o: { sort?: CustomerSort; lapsed?: boolean; id?: string | null } = {}) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    const s = o.sort ?? sort;
    if (s !== "recent") p.set("sort", s);
    if (o.lapsed ?? lapsedOnly) p.set("segment", "lapsed");
    if (o.id) p.set("id", o.id);
    return p.size ? `/admin/clients?${p}` : "/admin/clients";
  };
  const sortOptions = CUSTOMER_SORTS.map((s) => ({ value: s, label: CUSTOMER_SORT_LABEL[s], href: href({ sort: s, id: selected?.id }) }));
  const { customers } = list;
  const filtered = Boolean(q) || lapsedOnly;

  return (
    <div className="adm-directory">
      <DirectoryIntro
        title="Clients"
        description="Retrouvez vos habitués, leurs commandes et les personnes à recontacter."
        count={summary.total}
        countLabel="clients"
        action={
          canExport && (
            <BtnAnchor href="/api/admin/exports/customers.csv" download icon="download">
              {tr("Exporter les clients")}
            </BtnAnchor>
          )
        }
      />

      <div className="adm-directory-stats mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-outline-variant/50 bg-outline-variant/50 lg:grid-cols-4 *:bg-surface-container-lowest">
        <Stat label="Nouveaux (30 j)" value={summary.newCount} />
        <Stat label="Ont commandé (30 j)" value={summary.activeCount} />
        <Stat label="Panier moyen" value={summary.avgBasket === null ? "—" : fmt.price(summary.avgBasket)} />
        {summary.lapsedCount === 0 && !lapsedOnly ? (
          <Stat label="À relancer" value={0} note={tr("Personne à relancer")} />
        ) : (
          <Link
            href={href({ lapsed: !lapsedOnly, id: null })}
            replace
            scroll={false}
            aria-current={lapsedOnly ? "true" : undefined}
            className={cn("group block min-w-0 transition-colors hover:bg-surface-container-low", lapsedOnly && "bg-secondary-container/50 hover:bg-secondary-container/70")}
          >
            <Stat
              label="À relancer"
              value={summary.lapsedCount}
              className="bg-transparent"
              note={
                <span className="inline-flex items-center gap-1 font-bold text-primary">
                  <Icon name={lapsedOnly ? "close" : "filter_list"} size={14} />
                  {lapsedOnly ? tr("Voir tous les clients") : tr("Voir la liste")}
                </span>
              }
            />
          </Link>
        )}
      </div>

      {top && top.length > 0 && (
        <section aria-label={tr("Meilleurs clients")} className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-outline-variant/50 bg-surface-container-lowest px-4 py-3">
          <h2 className="flex items-center gap-1.5 text-label-lg font-bold text-on-surface">
            <Icon name="workspace_premium" size={18} className="text-secondary" />
            {tr("Meilleurs clients")}
          </h2>
          <ul className="flex flex-1 flex-wrap gap-2">
            {top.map((c) => (
              <li key={c.id}>
                <TopChip c={c} panelHref={href({ id: c.id })} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <Toolbar>
        <UrlSearch label={tr("Rechercher un client")} placeholder={tr("Nom, email ou téléphone")} />
        {lapsedOnly && (
          <Link href={href({ lapsed: false, id: null })} replace scroll={false} className="inline-flex min-h-(--adm-ctl-h-sm) items-center gap-1 rounded-full bg-secondary-container px-3 text-label-md font-bold text-on-secondary-fixed hover:bg-secondary-container/80">
            <Icon name="history" size={16} />
            {tr("À relancer")}
            <Icon name="close" size={16} />
            <span className="sr-only">{tr("Retirer le filtre")}</span>
          </Link>
        )}
        <div className="ms-auto max-w-full min-w-0 overflow-x-auto">
          <SegmentedLinks aria-label="Trier par" options={sortOptions} activeValue={sort} />
        </div>
      </Toolbar>

      {customers.length === 0 ? (
        <EmptyState
          icon="group"
          title={filtered ? tr("Aucun client ne correspond") : tr("Aucun client pour le moment")}
          action={
            filtered ? (
              <BtnLink href="/admin/clients" variant="secondary" icon="close">
                {tr("Effacer la recherche")}
              </BtnLink>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="items-start gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_24rem]">
            <div className="min-w-0">
              <div className="adm-directory-table max-xl:hidden overflow-hidden rounded-xl border border-outline-variant/50 bg-surface-container-lowest">
                <table className="w-full text-start text-body-sm">
                  <caption className="sr-only">{tr("Clients")}</caption>
                  <thead className="bg-surface-container-low text-on-surface-variant">
                    <tr>
                      <th scope="col" className="h-10 px-3 text-start font-bold">{tr("Client")}</th>
                      <th scope="col" className="px-3 text-end font-bold">{tr("Commandes")}</th>
                      <th scope="col" className="px-3 text-end font-bold">{tr("Total livré")}</th>
                      <th scope="col" className="px-3 text-end font-bold max-2xl:hidden">{tr("Panier moyen")}</th>
                      <th scope="col" className="whitespace-nowrap px-3 text-start font-bold">{tr("Dernière commande")}</th>
                      <th scope="col" className="px-3"><span className="sr-only">{tr("Contacter")}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((c) => {
                      const open = selected?.id === c.id;
                      return (
                        <tr key={c.id} className={cn("relative h-(--adm-row-h) border-t border-outline-variant/40 transition-colors", open ? "bg-primary-fixed/40" : "hover:bg-surface-container-low/70")}>
                          <th scope="row" className={cn("px-3 py-1.5 text-start", open && "shadow-[inset_3px_0_0_0_var(--color-primary)]")}>
                            <Link
                              href={href({ id: c.id })}
                              replace
                              scroll={false}
                              aria-current={open ? "true" : undefined}
                              className="block rounded-md after:absolute after:inset-0 after:content-['']"
                            >
                              <Identity c={c} badge />
                            </Link>
                          </th>
                          <td className="tabular px-3 text-end">{c.orderCount}</td>
                          <td className="tabular whitespace-nowrap px-3 text-end">{fmt.price(c.deliveredTotal)}</td>
                          <td className="tabular whitespace-nowrap px-3 text-end text-on-surface-variant max-2xl:hidden">{c.avgBasket === null ? "—" : fmt.price(c.avgBasket)}</td>
                          <td className="whitespace-nowrap px-3 text-on-surface-variant">
                            <span title={c.lastOrderAt ? fmt.date(c.lastOrderAt) : undefined}>{since(c.daysSinceLastOrder)}</span>
                          </td>
                          <td className="relative z-10 px-2">
                            <ContactActions compact name={fullName(c)} phone={c.phone} whatsappText={whatsappDraft(c)} className="justify-end" />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <ul className="adm-directory-cards grid grid-cols-1 gap-2 xl:hidden" aria-label={tr("Clients")}>
                {customers.map((c) => (
                  <li key={c.id} className="relative rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-3 transition-colors hover:bg-surface-container-low/70">
                    <Link href={`/admin/clients/${c.id}`} className="block rounded-md after:absolute after:inset-0 after:content-['']">
                      <Identity c={c} badge />
                      <span className="tabular mt-2 block text-body-sm text-on-surface-variant">
                        {pluralize(c.orderCount, tr("commande"), tr("commandes"))}, {fmt.price(c.deliveredTotal)} {tr("livrés")}
                      </span>
                      <span className="block text-body-sm text-on-surface-variant">
                        {tr("Dernière commande")} : {since(c.daysSinceLastOrder).toLowerCase()}
                      </span>
                    </Link>
                    <ContactActions className="relative z-10 mt-2" name={fullName(c)} phone={c.phone} whatsappText={whatsappDraft(c)} />
                  </li>
                ))}
              </ul>

              <PageLinks page={list.page} pageSize={list.pageSize} total={list.total} basePath="/admin/clients" params={{ q, sort: sort === "recent" ? undefined : sort, segment: lapsedOnly ? "lapsed" : undefined }} />
            </div>

            <aside aria-label={tr("Fiche du client")} className="adm-directory-panel sticky top-4 max-xl:hidden max-h-[calc(100dvh-2rem)] min-w-0 flex-col overflow-hidden rounded-xl bg-surface-container-lowest shadow-card xl:flex">
              {selected ? <ClientPanel c={selected} canWrite={canWrite} canOrders={canOrders} closeHref={href({ id: null })} /> : <PanelIdle />}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

function TopChip({ c, panelHref }: { c: CustomerListItemDTO; panelHref: string }) {
  const tr = useT();
  const fmt = useFormat();
  const body = (
    <>
      <Avatar id={c.id} name={fullName(c)} size="sm" ring />
      <span className="min-w-0 text-start">
        <span className="block truncate text-label-lg font-bold text-on-surface">{fullName(c)}</span>
        <span className="tabular block whitespace-nowrap text-body-sm text-on-surface-variant">
          {fmt.price(c.deliveredTotal)} {tr("livrés")}
        </span>
      </span>
    </>
  );
  const cls = "flex min-h-(--adm-ctl-h) items-center gap-2.5 rounded-full border border-outline-variant/60 py-1 ps-2 pe-4 transition-colors hover:bg-surface-container-low";
  return (
    <>
      <Link href={panelHref} replace scroll={false} className={cn(cls, "max-xl:hidden")}>
        {body}
      </Link>
      <Link href={`/admin/clients/${c.id}`} className={cn(cls, "xl:hidden")}>
        {body}
      </Link>
    </>
  );
}

function PanelIdle() {
  const tr = useT();
  const legend: { segment: CustomerSegment; text: string }[] = [
    { segment: "lapsed", text: tr("Aucune commande depuis {n} jours.", { n: LAPSED_DAYS }) },
    { segment: "loyal", text: tr("{n} commandes ou plus.", { n: LOYAL_ORDERS }) },
    { segment: "new", text: tr("Inscrit depuis moins de {n} jours.", { n: NEW_DAYS }) },
    { segment: "never", text: tr("Compte créé, aucune commande.") },
  ];
  const followed = tr("Contacté depuis moins de {n} jours.", { n: CONTACT_COOLDOWN_DAYS });
  return (
    <div className="space-y-4 px-5 py-8">
      <span className="grid size-12 place-items-center rounded-full border-2 border-dotted border-outline-variant text-primary">
        <Icon name="person" size={24} />
      </span>
      <p className="text-body-md font-bold text-on-surface">{tr("Choisissez un client pour voir sa fiche.")}</p>
      <dl className="space-y-2.5 text-body-sm">
        {legend.map((l) => (
          <div key={l.segment} className="flex items-center gap-2">
            <dt className="shrink-0"><SegmentBadge segment={l.segment} /></dt>
            <dd className="text-on-surface-variant">{l.text}</dd>
          </div>
        ))}
        <div className="flex items-center gap-2">
          <dt className="shrink-0"><SegmentBadge segment="lapsed" followedUp /></dt>
          <dd className="text-on-surface-variant">{followed}</dd>
        </div>
      </dl>
    </div>
  );
}

function ClientPanel({ c, canWrite, canOrders, closeHref }: { c: CustomerDetailDTO; canWrite: boolean; canOrders: boolean; closeHref: string }) {
  const tr = useT();
  const fmt = useFormat();
  return (
    <>
      <div className="flex items-start gap-3 px-4 pb-3 pt-4">
        <Avatar id={c.id} name={fullName(c)} size="lg" ring className="mt-1 ms-1" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-headline-sm font-bold text-on-surface">{fullName(c)}</h2>
          <p className="mb-1 truncate text-body-sm text-on-surface-variant">{c.phone ? formatPhone(c.phone) : c.email}</p>
          <SegmentBadge segment={c.segment} followedUp={c.followedUp} />
        </div>
        <Link href={closeHref} replace scroll={false} aria-label={tr("Fermer la fiche")} className="grid size-8 shrink-0 place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container-high">
          <Icon name="close" size={20} />
        </Link>
      </div>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-4">
        <p className="text-body-sm text-on-surface-variant">{tr("Client depuis le {v0}.", { v0: fmt.date(c.memberSince) })}</p>
        <ContactActions name={fullName(c)} phone={c.phone} email={c.email} whatsappText={whatsappDraft(c)} />
        <RecommendedAction c={c} />
        <section>
          <SectionTitle>Suivi des contacts</SectionTitle>
          <ContactLog key={`${c.id}:${c.contacts.length}`} userId={c.id} contacts={c.contacts} canWrite={canWrite} />
        </section>
        <Figures c={c} />
        <section>
          <SectionTitle>Plats habituels</SectionTitle>
          <UsualDishes dishes={c.usualDishes} />
        </section>
        <section>
          <SectionTitle>Dernières commandes</SectionTitle>
          <OrderHistory orders={c.recentOrders} canOrders={canOrders} limit={4} variant="list" />
        </section>
        <section>
          <SectionTitle>Adresses</SectionTitle>
          <AddressList addresses={c.addresses} />
        </section>
        <section>
          <SectionTitle>Note privée</SectionTitle>
          <NoteEditor key={`${c.id}:${c.note?.updatedAt ?? 0}`} userId={c.id} note={c.note} canWrite={canWrite} />
        </section>
      </div>
      <div className="border-t border-outline-variant/40 px-4 py-3">
        <BtnLink href={`/admin/clients/${c.id}`} variant="secondary" icon="open_in_new" className="w-full">
          {tr("Ouvrir la fiche complète")}
        </BtnLink>
      </div>
    </>
  );
}

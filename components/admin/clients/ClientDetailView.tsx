"use client";

import { useFormat, useT } from "@/lib/i18n/client";
import type { CustomerDetailDTO } from "@/lib/server/account/admin-queries";
import { Avatar } from "@/components/admin/ui/Avatar";
import { ContactActions } from "@/components/admin/ui/ContactActions";
import { Panel } from "@/components/admin/ui/Layout";
import { BackLink } from "@/components/admin/ui/States";
import { AddressList, ContactDetails, ContactLog, Figures, fullName, NoteEditor, OrderHistory, RecommendedAction, SegmentBadge, UsualDishes, whatsappDraft } from "./ClientParts";

export function ClientDetailView({ c, canWrite, canOrders }: { c: CustomerDetailDTO; canWrite: boolean; canOrders: boolean }) {
  const tr = useT();
  const fmt = useFormat();
  const name = fullName(c);
  return (
    <>
      <header className="mb-5">
        <div className="-ms-1 mb-2">
          <BackLink href="/admin/clients">{tr("Clients")}</BackLink>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar id={c.id} name={name} size="lg" ring className="ms-1" />
            <div className="min-w-0">
              <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-headline-sm font-bold text-on-surface">
                <span className="truncate">{name}</span>
                <SegmentBadge segment={c.segment} followedUp={c.followedUp} />
              </h1>
              <p className="text-body-sm text-on-surface-variant">{tr("Client depuis le {v0}.", { v0: fmt.date(c.memberSince) })}</p>
            </div>
          </div>
          <ContactActions name={name} phone={c.phone} email={c.email} whatsappText={whatsappDraft(c)} />
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="grid min-w-0 grid-cols-1 content-start gap-4 lg:col-span-2">
          <Figures c={c} />
          <RecommendedAction c={c} />
          <Panel title="Suivi des contacts">
            <ContactLog key={`${c.id}:${c.contacts.length}`} userId={c.id} contacts={c.contacts} canWrite={canWrite} />
          </Panel>
          <Panel title="Commandes" bodyClassName="p-0">
            <div className="p-4 md:hidden">
              <OrderHistory orders={c.recentOrders} canOrders={canOrders} variant="list" />
            </div>
            <div className="max-md:hidden">
              <OrderHistory orders={c.recentOrders} canOrders={canOrders} variant="table" />
            </div>
          </Panel>
        </div>
        <div className="grid min-w-0 grid-cols-1 content-start gap-4">
          <Panel title="Coordonnées">
            <ContactDetails c={c} />
          </Panel>
          <Panel title="Plats habituels">
            <UsualDishes dishes={c.usualDishes} />
          </Panel>
          <Panel title="Adresses">
            <AddressList addresses={c.addresses} />
          </Panel>
          <Panel title="Note privée">
            <NoteEditor key={`${c.id}:${c.note?.updatedAt ?? 0}`} userId={c.id} note={c.note} canWrite={canWrite} />
          </Panel>
        </div>
      </div>
    </>
  );
}

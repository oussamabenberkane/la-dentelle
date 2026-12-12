import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { z } from "zod";
import { pageGate } from "@/components/admin/guard";
import { JournalView } from "@/components/admin/views/JournalView";
import { AUDIT_GROUPS, isAuditGroup } from "@/lib/contracts/audit";
import { listStaff } from "@/lib/server/account/staff-queries";
import { listAuditLog } from "@/lib/server/audit";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Journal d'activité") };
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ type?: string; actor?: string; page?: string }> }) {
  const gate = await pageGate("audit:read", "/admin/journal");
  if (!gate.ok) return gate.element;
  const sp = await searchParams;
  const group = isAuditGroup(sp.type) ? sp.type : undefined;
  const actorId = z.uuid().safeParse(sp.actor).data;
  const page = Math.max(1, Math.min(10_000, Number.parseInt(sp.page ?? "1", 10) || 1));
  const entities = group ? [...(AUDIT_GROUPS.find((g) => g.id === group)?.entities ?? [])] : undefined;
  const [{ entries, total, pageSize }, staff] = await Promise.all([listAuditLog({ entities, actorStaffId: actorId, page }), listStaff()]);

  return (
    <JournalView
      entries={entries}
      total={total}
      page={page}
      pageSize={pageSize}
      group={group}
      actorId={actorId}
      staff={staff.map((s) => ({ id: s.id, name: s.displayName }))}
    />
  );
}

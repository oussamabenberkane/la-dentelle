import type { Metadata } from "next";
import Link from "next/link";
import { pageGate } from "@/components/admin/guard";
import { Btn } from "@/components/admin/ui/Btn";
import { PageHeader } from "@/components/admin/ui/Layout";
import { PageLinks } from "@/components/admin/ui/Pagination";
import { EmptyState } from "@/components/admin/ui/States";
import { adminControl } from "@/components/admin/ui/controls";
import { listAuditLog } from "@/lib/server/audit";
import { formatDate, formatTime } from "@/lib/format";

export const metadata: Metadata = { title: "Journal d'activité" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string; entity?: string; page?: string }> }) {
  const gate = await pageGate("audit:read", "/admin/journal");
  if (!gate.ok) return gate.element;
  const sp = await searchParams;
  const action = sp.action?.trim().slice(0, 80) || undefined;
  const entity = sp.entity?.trim().slice(0, 80) || undefined;
  const page = Math.max(1, Math.min(10_000, Number.parseInt(sp.page ?? "1", 10) || 1));
  const { entries, total, pageSize } = await listAuditLog({ action, entity, page });
  const filtered = Boolean(action || entity);

  return (
    <>
      <PageHeader title="Journal d'activité" description="Chaque modification faite dans l'espace équipe, de la plus récente à la plus ancienne." />
      <form method="get" role="search" className="mb-3 flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1.5 text-label-md font-bold">
          Action
          <input name="action" defaultValue={action} placeholder="product.availability" className={`${adminControl} w-56 font-normal`} />
        </label>
        <label className="flex flex-col gap-1.5 text-label-md font-bold">
          Élément
          <input name="entity" defaultValue={entity} placeholder="product, settings…" className={`${adminControl} w-44 font-normal`} />
        </label>
        <Btn type="submit" variant="primary" icon="filter_list">
          Filtrer
        </Btn>
        {filtered && (
          <Link href="/admin/journal" className="inline-flex min-h-(--adm-ctl-h) items-center px-2 text-label-md font-bold text-primary underline">
            Effacer les filtres
          </Link>
        )}
      </form>

      {entries.length === 0 ? (
        <EmptyState icon="history" title={filtered ? "Aucune entrée ne correspond" : "Le journal est vide"} description={filtered ? "Essayez un autre nom d'action ou d'élément." : "Les actions de l'équipe apparaîtront ici dès la première modification."} />
      ) : (
        <>
          <ul className="divide-y divide-outline-variant/40 overflow-hidden rounded-xl border border-outline-variant/50 bg-surface-container-lowest">
            {entries.map((e) => (
              <li key={e.id} className="px-4 py-2.5">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <span className="font-mono text-body-sm font-bold text-on-surface">{e.action}</span>
                  <span className="text-body-sm text-on-surface-variant">
                    {e.entity}
                    {e.entityId ? ` ${e.entityId.slice(0, 8)}` : ""}
                  </span>
                  <span className="tabular ml-auto text-body-sm text-on-surface-variant">
                    {formatDate(e.at)} à {formatTime(e.at)}
                  </span>
                </div>
                <p className="text-body-sm text-on-surface-variant">Par {e.actor?.displayName ?? "le système"}</p>
                {e.diff && (
                  <details className="mt-1">
                    <summary className="inline-flex min-h-(--adm-ctl-h-sm) cursor-pointer items-center text-body-sm font-bold text-primary">Voir le détail</summary>
                    <pre className="mt-1 max-h-60 overflow-auto rounded-lg bg-surface-container-low p-3 font-mono text-body-sm whitespace-pre-wrap break-words">{JSON.stringify(e.diff, null, 2)}</pre>
                  </details>
                )}
              </li>
            ))}
          </ul>
          <PageLinks page={page} pageSize={pageSize} total={total} basePath="/admin/journal" params={{ action, entity }} />
        </>
      )}
    </>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState, useTransition } from "react";
import { Icon } from "@/components/ui/Icon";
import { Select } from "@/components/ui/Select";
import { cn } from "@/lib/cn";
import { AUDIT_GROUPS, auditKind, auditGroupOf, auditRows, type AuditGroupId, type AuditKind } from "@/lib/contracts/audit";
import { formatTime } from "@/lib/format";
import { useFormat, useT } from "@/lib/i18n/client";
import { PageHeader } from "@/components/admin/ui/Layout";
import { PageLinks } from "@/components/admin/ui/Pagination";
import { EmptyState } from "@/components/admin/ui/States";

export interface JournalEntry {
  id: string;
  at: number;
  action: string;
  entity: string;
  entityId: string | null;
  actor: { id: string; displayName: string } | null;
  diff: Record<string, unknown> | null;
}

const TONE: Record<AuditKind["tone"], string> = {
  primary: "bg-primary-fixed text-on-primary-fixed",
  neutral: "bg-surface-container-high text-on-surface-variant",
  danger: "bg-error-container text-on-error-container",
};

const ALL = "all";

export function JournalView({
  entries,
  total,
  page,
  pageSize,
  group,
  actorId,
  staff,
}: {
  entries: JournalEntry[];
  total: number;
  page: number;
  pageSize: number;
  group: AuditGroupId | undefined;
  actorId: string | undefined;
  staff: { id: string; name: string }[];
}) {
  const tr = useT();
  const fmt = useFormat();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const filtered = Boolean(group || actorId);

  const go = (next: { group?: string; actor?: string }) => {
    const q = new URLSearchParams();
    const g = "group" in next ? next.group : group;
    const a = "actor" in next ? next.actor : actorId;
    if (g && g !== ALL) q.set("type", g);
    if (a && a !== ALL) q.set("actor", a);
    start(() => router.push(q.size ? `/admin/journal?${q}` : "/admin/journal"));
  };

  const typeOptions = [{ value: ALL, label: tr("Tous les types") }, ...AUDIT_GROUPS.map((g) => ({ value: g.id, label: tr(g.label) }))];
  const actorOptions = [{ value: ALL, label: tr("Toute l'équipe") }, ...staff.map((s) => ({ value: s.id, label: s.name }))];

  // Entries arrive newest first: a heading each time the day changes.
  const days: { key: string; label: string; items: JournalEntry[] }[] = [];
  for (const e of entries) {
    const label = fmt.date(e.at);
    const last = days[days.length - 1];
    if (last?.label === label) last.items.push(e);
    else days.push({ key: `${label}-${e.id}`, label, items: [e] });
  }

  return (
    <>
      <PageHeader title="Journal d'activité" />

      <div role="search" className="mb-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-expanded={filtersOpen}
          aria-controls="journal-filters"
          onClick={() => setFiltersOpen((v) => !v)}
          className="inline-flex min-h-(--adm-ctl-h) items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-label-md font-bold text-on-surface touch-manipulation md:hidden"
        >
          <Icon name="filter_list" size={18} />
          {tr("Filtrer")}
          {filtered && <span className="tabular grid size-5 place-items-center rounded-full bg-primary text-label-sm text-on-primary">{Number(Boolean(group)) + Number(Boolean(actorId))}</span>}
        </button>
        <div id="journal-filters" className={cn("w-full flex-col gap-2 md:flex md:w-auto md:flex-row md:items-center", filtersOpen ? "flex" : "hidden")}>
          <Select aria-label={tr("Type d'élément")} value={group ?? ALL} onChange={(v) => go({ group: v })} options={typeOptions} className="w-full md:w-52" />
          <Select aria-label={tr("Membre de l'équipe")} value={actorId ?? ALL} onChange={(v) => go({ actor: v })} options={actorOptions} className="w-full md:w-52" />
          {filtered && (
            <Link href="/admin/journal" className="inline-flex min-h-(--adm-ctl-h) items-center gap-1 rounded-lg px-2 text-label-md font-bold text-primary hover:bg-surface-container-low">
              <Icon name="close" size={16} />
              {tr("Effacer les filtres")}
            </Link>
          )}
        </div>
        <p className="tabular ms-auto text-body-sm text-on-surface-variant" aria-live="polite">
          {total} {tr(total > 1 ? "entrées" : "entrée")}
        </p>
      </div>

      {entries.length === 0 ? (
        <EmptyState
          icon="history"
          title={filtered ? tr("Aucune entrée ne correspond") : tr("Le journal est vide")}
          description={filtered ? tr("Essayez un autre type ou un autre membre.") : tr("Les actions de l'équipe apparaîtront ici dès la première modification.")}
        />
      ) : (
        <div className={cn("transition-opacity", pending && "opacity-60")} aria-busy={pending}>
          {/* Tablet and desktop: one table, a heading row per day */}
          <div className="max-md:hidden overflow-hidden rounded-xl border border-outline-variant/50 bg-surface-container-lowest">
            <table className="w-full border-separate border-spacing-0 text-start text-body-sm">
              <caption className="sr-only">{tr("Modifications faites dans l'espace équipe, de la plus récente à la plus ancienne")}</caption>
              <thead>
                <tr className="bg-surface-container-low text-label-md font-bold text-on-surface-variant">
                  <th scope="col" className="h-10 w-20 border-b border-outline-variant/60 px-4 text-start">{tr("Heure")}</th>
                  <th scope="col" className="h-10 border-b border-outline-variant/60 px-3 text-start">{tr("Action")}</th>
                  <th scope="col" className="h-10 border-b border-outline-variant/60 px-3 text-start max-lg:hidden">{tr("Élément")}</th>
                  <th scope="col" className="h-10 border-b border-outline-variant/60 px-3 text-start">{tr("Par")}</th>
                  <th scope="col" className="h-10 w-12 border-b border-outline-variant/60 px-3"><span className="sr-only">{tr("Détail")}</span></th>
                </tr>
              </thead>
              {days.map((d) => (
                <tbody key={d.key}>
                  <tr>
                    <th scope="colgroup" colSpan={5} className="bg-surface-container-low/60 px-4 py-1.5 text-start text-label-md font-bold text-on-surface-variant">
                      {d.label}
                    </th>
                  </tr>
                  {d.items.map((e) => {
                    const kind = auditKind(e.action);
                    const rows = auditRows(e.diff);
                    const open = openId === e.id;
                    const g = auditGroupOf(e.entity);
                    return (
                      <Fragment key={e.id}>
                        <tr className={cn("align-middle", open ? "bg-surface-container-low/50" : "hover:bg-surface-container-low/40")}>
                          <td className="tabular border-t border-outline-variant/30 px-4 py-2.5 text-on-surface-variant">{formatTime(e.at)}</td>
                          <td className="border-t border-outline-variant/30 px-3 py-2.5">
                            <KindChip kind={kind} />
                          </td>
                          <td className="border-t border-outline-variant/30 px-3 py-2.5 text-on-surface-variant max-lg:hidden">
                            {g ? tr(g.label) : e.entity}
                            {e.entityId && <span className="ms-1.5 font-mono text-label-sm text-outline">#{e.entityId.slice(0, 8)}</span>}
                          </td>
                          <td className="border-t border-outline-variant/30 px-3 py-2.5">
                            <Person name={e.actor?.displayName} />
                          </td>
                          <td className="border-t border-outline-variant/30 px-3 py-1 text-end">
                            {e.diff && (
                              <button
                                type="button"
                                aria-expanded={open}
                                aria-controls={`detail-${e.id}`}
                                aria-label={open ? tr("Masquer le détail") : tr("Voir le détail")}
                                onClick={() => setOpenId(open ? null : e.id)}
                                className="grid size-(--adm-ctl-h-sm) place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container-high touch-manipulation"
                              >
                                <Icon name="expand_more" size={20} className={cn("transition-transform", open && "rotate-180")} />
                              </button>
                            )}
                          </td>
                        </tr>
                        {open && e.diff && (
                          <tr id={`detail-${e.id}`} className="bg-surface-container-low/50">
                            <td />
                            <td colSpan={4} className="px-3 pb-3.5 pt-0.5">
                              <Detail rows={rows} diff={e.diff} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </div>

          {/* Phone: one card per entry */}
          <div className="grid grid-cols-1 gap-4 md:hidden">
            {days.map((d) => (
              <section key={d.key} aria-label={d.label}>
                <h2 className="mb-1.5 px-1 text-label-md font-bold text-on-surface-variant">{d.label}</h2>
                <ul className="divide-y divide-outline-variant/40 overflow-hidden rounded-xl border border-outline-variant/50 bg-surface-container-lowest">
                  {d.items.map((e) => {
                    const kind = auditKind(e.action);
                    const g = auditGroupOf(e.entity);
                    const open = openId === e.id;
                    const body = (
                      <>
                        <div className="flex items-start gap-3">
                          <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", TONE[kind.tone])}>
                            <Icon name={kind.icon} size={20} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-on-surface">{tr(kind.label)}</p>
                            <p className="mt-0.5 text-body-sm text-on-surface-variant">
                              {e.actor?.displayName ?? tr("Le système")}
                              {g && <span>{", "}{tr(g.label)}</span>}
                            </p>
                          </div>
                          <span className="tabular shrink-0 pt-0.5 text-body-sm text-on-surface-variant">{formatTime(e.at)}</span>
                        </div>
                      </>
                    );
                    return (
                      <li key={e.id}>
                        {e.diff ? (
                          <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? null : e.id)} className="block min-h-11 w-full px-3.5 py-3 text-start touch-manipulation">
                            {body}
                            <span className="mt-1.5 ms-12 inline-flex items-center gap-1 text-label-md font-bold text-primary">
                              {open ? tr("Masquer le détail") : tr("Voir le détail")}
                              <Icon name="expand_more" size={16} className={cn("transition-transform", open && "rotate-180")} />
                            </span>
                          </button>
                        ) : (
                          <div className="px-3.5 py-3">{body}</div>
                        )}
                        {open && e.diff && (
                          <div className="px-3.5 pb-3.5 ps-[3.625rem]">
                            <Detail rows={auditRows(e.diff)} diff={e.diff} />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>

          <PageLinks page={page} pageSize={pageSize} total={total} basePath="/admin/journal" params={{ type: group, actor: actorId }} />
        </div>
      )}
    </>
  );
}

function KindChip({ kind }: { kind: AuditKind }) {
  const tr = useT();
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", TONE[kind.tone])}>
        <Icon name={kind.icon} size={18} />
      </span>
      <span className="font-bold text-on-surface">{tr(kind.label)}</span>
    </span>
  );
}

function Person({ name }: { name?: string }) {
  const tr = useT();
  const label = name || tr("Le système");
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden className={cn("grid size-6 shrink-0 place-items-center rounded-full text-label-sm font-bold", name ? "bg-primary-fixed text-on-primary-fixed" : "bg-surface-container-high text-on-surface-variant")}>
        {name ? name.trim().charAt(0).toUpperCase() : <Icon name="settings" size={14} />}
      </span>
      <span className="text-on-surface">{label}</span>
    </span>
  );
}

/** Labelled before/after rows, with the stored data one toggle away. */
function Detail({ rows, diff }: { rows: ReturnType<typeof auditRows>; diff: Record<string, unknown> }) {
  const tr = useT();
  return (
    <div className="grid grid-cols-1 gap-2">
      {rows.length > 0 && (
        <dl className="grid grid-cols-[minmax(0,max-content)_minmax(0,1fr)] gap-x-4 gap-y-1.5 rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-3">
          {rows.map((r, i) => (
            <Fragment key={`${r.field}-${i}`}>
              <dt className="text-on-surface-variant">{tr(r.field)}</dt>
              <dd className="min-w-0 break-words text-on-surface">
                {r.value !== undefined ? (
                  r.value
                ) : (
                  <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-on-surface-variant line-through decoration-outline/60">{r.from}</span>
                    <Icon name="arrow_forward" size={14} className="text-outline" />
                    <span className="font-bold">{r.to}</span>
                  </span>
                )}
              </dd>
            </Fragment>
          ))}
        </dl>
      )}
      <details>
        <summary className="inline-flex min-h-(--adm-ctl-h-sm) cursor-pointer items-center text-label-md font-bold text-primary">{tr("Données brutes")}</summary>
        <pre className="mt-1 max-h-60 overflow-y-auto overflow-x-hidden rounded-lg bg-surface-container-high/60 p-3 font-mono text-body-sm whitespace-pre-wrap break-words">{JSON.stringify(diff, null, 2)}</pre>
      </details>
    </div>
  );
}

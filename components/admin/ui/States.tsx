"use client";

import { useT } from "@/lib/i18n/client";
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { Skeleton } from "@/components/ui/States";
import { cn } from "@/lib/cn";
import { BtnLink } from "./Btn";

export { Skeleton };

/** Nothing here yet: says why and offers the next action (`action` is expected). */
export function EmptyState({ icon, title, action, className }: { icon: string; title: string; description?: ReactNode; action?: ReactNode; className?: string }) {
  const tr = useT();
  return (
    <div className={cn("flex flex-col items-center rounded-xl border border-dashed border-outline-variant bg-surface-container-lowest px-6 py-10 text-center", className)}>
      <span className="mb-3 grid size-12 place-items-center rounded-full border-2 border-dotted border-outline-variant text-primary">
        <Icon name={icon} size={24} />
      </span>
      <h2 className="text-label-lg font-bold text-on-surface">{tr(title)}</h2>
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

/** Something failed: say what happened and how to move on. `action` is typically a retry button. */
export function ErrorState({ title = "Impossible d'afficher cette page", message, action, className }: { title?: string; message?: ReactNode; action?: ReactNode; className?: string }) {
  const tr = useT();
  return (
    <div role="alert" className={cn("flex flex-col items-center rounded-xl border border-error/30 bg-error-container/40 px-6 py-10 text-center", className)}>
      <span className="mb-3 grid size-12 place-items-center rounded-full bg-error-container text-error">
        <Icon name="error" size={24} />
      </span>
      <h2 className="text-label-lg font-bold text-on-surface">{tr(title)}</h2>
      {message && <p className="mt-1 max-w-md text-body-sm text-on-surface-variant">{typeof message === "string" ? tr(message) : message}</p>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

/** Direct URL to a screen the role cannot use (the Server Actions still refuse it on their own). */
export function AccessDenied({ homeHref = "/admin", homeLabel = "Retour à l'accueil", message }: { homeHref?: string; homeLabel?: string; message?: string }) {
  const tr = useT();
  return (
    <ErrorState
      title={tr("Accès refusé")}
      message={message ?? "Votre rôle ne donne pas accès à cet écran. Si c'est une erreur, demandez à un administrateur de modifier vos droits."}
      action={
        <BtnLink href={homeHref} variant="primary" icon="home">
          {tr(homeLabel)}
        </BtnLink>
      }
    />
  );
}

export function PanelSkeleton({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div aria-hidden className={cn("space-y-3 rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-4", className)}>
      <Skeleton className="h-4 w-40" />
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  const tr = useT();
  return (
    <div aria-busy="true" aria-label={tr("Chargement")} role="status" className="overflow-hidden rounded-xl border border-outline-variant/50 bg-surface-container-lowest">
      <Skeleton className="h-10 rounded-none" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 border-t border-outline-variant/40 px-4 py-3">
          <Skeleton className="size-9 shrink-0 rounded-lg" />
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="ms-auto h-4 w-20" />
        </div>
      ))}
    </div>
  );
}

/** Back link used at the top of edit screens. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-(--adm-ctl-h-sm) items-center gap-1 rounded-md pe-2 text-label-md font-bold text-primary hover:underline">
      <Icon name="arrow_back" size={18} />
      {children}
    </Link>
  );
}

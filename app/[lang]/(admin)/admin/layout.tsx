import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AdminShell } from "@/components/admin/shell/AdminShell";
import "../admin.css";

export const metadata: Metadata = {
  title: { default: "Espace équipe", template: "%s · Espace équipe La Dentelle" },
  robots: { index: false, follow: false },
};

/** Shell placeholder: the sage sidebar and a canvas, so the first paint already has the admin's shape. */
function ShellFallback() {
  return (
    <div className="flex flex-1" aria-busy="true" role="status">
      <span className="sr-only">Chargement</span>
      <div className="adm-sidebar hidden w-(--adm-sidebar-w) shrink-0 lg:block" />
      <div className="flex-1 space-y-5 p-6">
        <div className="h-9 w-56 animate-pulse rounded-xl bg-surface-container-high" />
        <div className="h-40 w-full animate-pulse rounded-(--adm-radius-panel) bg-surface-container" />
      </div>
    </div>
  );
}

/**
 * Admin layout: no storefront chrome. The viewer and the service state are read inside <Suspense>
 * (Cache Components: cookies and the clock are request-time data, never awaited at the top level).
 * `.adm-frame` captures the storefront colours before `.admin-root` remaps them (see admin.css).
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="adm-frame flex flex-1 flex-col">
      <div className="admin-root flex min-h-dvh flex-1 flex-col font-sans">
        <Suspense fallback={<ShellFallback />}>
          <AdminShell>{children}</AdminShell>
        </Suspense>
      </div>
    </div>
  );
}

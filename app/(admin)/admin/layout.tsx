import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AdminShell } from "@/components/admin/shell/AdminShell";
import { Skeleton } from "@/components/ui/States";
import "../admin.css";

export const metadata: Metadata = {
  title: { default: "Espace équipe", template: "%s · Espace équipe La Dentelle" },
  robots: { index: false, follow: false },
};

function ShellFallback() {
  return (
    <div className="flex-1 p-6" aria-busy="true" aria-label="Chargement de l'espace équipe" role="status">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="mt-6 h-64 w-full" />
    </div>
  );
}

/**
 * Admin layout: no storefront chrome. The viewer and the service state are read inside <Suspense>
 * (Cache Components: cookies and the clock are request-time data, never awaited at the top level).
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="admin-root flex min-h-dvh flex-1 flex-col bg-surface text-on-surface">
      <Suspense fallback={<ShellFallback />}>
        <AdminShell>{children}</AdminShell>
      </Suspense>
    </div>
  );
}

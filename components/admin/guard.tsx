import "server-only";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import type { Permission } from "@/lib/contracts/permissions";
import { AccessDenied } from "@/components/admin/ui/States";
import { homeFor } from "@/components/admin/shell/nav";
import { getViewer, requireStaff, type StaffViewer } from "@/lib/server/auth/dal";
import { isAuthError } from "@/lib/server/auth/errors";

type Gate = { ok: true; viewer: StaffViewer } | { ok: false; element: ReactNode };

/**
 * Page-level guard for every admin screen (the actions and reads authorize again on their own):
 *  - signed out → `/admin/connexion?next=…`
 *  - signed in but not on the staff allowlist → `/admin/connexion?error=STAFF_NOT_ALLOWED`
 *  - staff without the permission → a French "Accès refusé" state with a way home.
 *
 *   const gate = await pageGate("catalogue:write", "/admin/carte");
 *   if (!gate.ok) return gate.element;
 */
export async function pageGate(permission: Permission, path: string, options: { redirectDenied?: boolean } = {}): Promise<Gate> {
  try {
    const viewer = await requireStaff(permission);
    return { ok: true, viewer };
  } catch (error) {
    if (!isAuthError(error)) throw error;
    if (error.code === "UNAUTHENTICATED") redirect(`/admin/connexion?next=${encodeURIComponent(path)}`);
    const viewer = await getViewer();
    if (!viewer?.staff) redirect("/admin/connexion?error=STAFF_NOT_ALLOWED");
    if (options.redirectDenied) redirect(homeFor(viewer.staff.role));
    return {
      ok: false,
      element: <AccessDenied homeHref={homeFor(viewer.staff.role)} homeLabel="Retour à mon espace" />,
    };
  }
}

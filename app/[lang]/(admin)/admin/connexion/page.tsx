import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignInPanel } from "@/components/admin/shell/SignInPanel";
import { homeFor } from "@/components/admin/shell/nav";
import { Skeleton } from "@/components/ui/States";
import { getViewer } from "@/lib/server/auth/dal";
import { safeNextPath } from "@/lib/server/auth/next-path";
import { isDevStaffLoginAllowed } from "@/lib/server/auth/staff";
import { authErrorMessage } from "@/lib/auth-client";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Connexion") };
}

/** Only paths of the admin itself are valid return targets. */
function adminNext(raw: string | undefined): string {
  const path = safeNextPath(raw, "/admin");
  return path === "/admin" || path.startsWith("/admin/") ? path : "/admin";
}

async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next: rawNext, error } = await searchParams;
  // The sign-in page must stay reachable even if the session read fails (e.g. database unavailable).
  const viewer = await getViewer().catch(() => null);
  const next = adminNext(rawNext);
  // Already a staff member: go straight to the requested screen (or the role's home).
  if (viewer?.staff && !error) redirect(rawNext ? next : homeFor(viewer.staff.role));
  return (
    <SignInPanel
      next={next}
      errorMessage={error ? authErrorMessage(error) : null}
      devLogin={isDevStaffLoginAllowed()}
      signedInAsCustomer={Boolean(viewer && !viewer.staff)}
    />
  );
}

export default function AdminSignInPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  return (
    <main id="contenu" className="flex min-h-dvh flex-1 items-stretch bg-surface">
      <Suspense fallback={<Skeleton className="m-auto h-80 w-full max-w-md" />}>
        <SignIn searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

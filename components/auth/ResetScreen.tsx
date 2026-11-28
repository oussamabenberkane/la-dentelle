"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { authErrorMessage } from "@/lib/auth-client";
import { Icon } from "@/components/ui/Icon";
import { AuthShell } from "./AuthScreen";
import { ResetForm } from "./AuthForms";

/** `/connexion/reinitialiser?token=…` (or `?error=INVALID_TOKEN` from an expired link). */
export function ResetScreen() {
  const params = useSearchParams();
  const token = params.get("token");
  const error = params.get("error");
  const invalid = !token || !!error;
  return (
    <AuthShell
      kicker="Sécurité du compte"
      title="Nouveau mot de passe"
      text="Choisissez un mot de passe que vous n'utilisez nulle part ailleurs."
      mobileTitle="Nouveau mot de passe"
      mobileText="Choisissez un mot de passe que vous n'utilisez nulle part ailleurs."
    >
      {invalid ? (
        <div className="flex flex-col gap-4" role="alert">
          <p className="flex items-start gap-3 rounded-2xl bg-error-container p-4 text-body-md text-on-error-container">
            <Icon name="error" className="mt-0.5 shrink-0" /> {authErrorMessage(error ?? "INVALID_TOKEN")}
          </p>
          <Link href="/connexion?mode=oubli" className="inline-flex h-12 items-center justify-center rounded-xl bg-primary px-6 text-label-lg font-bold text-on-primary hover:bg-primary-container">
            Faire une nouvelle demande
          </Link>
        </div>
      ) : (
        <ResetForm token={token} />
      )}
    </AuthShell>
  );
}

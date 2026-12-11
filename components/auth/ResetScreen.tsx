"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { authErrorMessage } from "@/lib/auth-client";
import { useT } from "@/lib/i18n/client";
import { Icon } from "@/components/ui/Icon";
import { AuthShell } from "./AuthScreen";
import { ResetForm } from "./AuthForms";

/** `/connexion/reinitialiser?token=…` (or `?error=INVALID_TOKEN` from an expired link). */
export function ResetScreen() {
  const t = useT();
  const params = useSearchParams();
  const token = params.get("token");
  const error = params.get("error");
  const invalid = !token || !!error;
  return (
    <AuthShell title="Nouveau mot de passe">
      {invalid ? (
        <div className="flex flex-col gap-4" role="alert">
          <p className="flex items-start gap-3 rounded-2xl bg-error-container p-4 text-body-md text-on-error-container">
            <Icon name="error" className="mt-0.5 shrink-0" /> {t(authErrorMessage(error ?? "INVALID_TOKEN"))}
          </p>
          <Link href="/connexion?mode=oubli" className="inline-flex h-12 items-center justify-center rounded-xl bg-primary px-6 text-label-lg font-bold text-on-primary hover:bg-primary-container">
            {t("Faire une nouvelle demande")}
          </Link>
        </div>
      ) : (
        <ResetForm token={token} />
      )}
    </AuthShell>
  );
}

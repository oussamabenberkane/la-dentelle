"use client";

import { useT } from "@/lib/i18n/client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { authClient, devStaffSignIn, staffGoogleSignIn } from "@/lib/auth-client";
import { Btn } from "@/components/admin/ui/Btn";
import { FormError, InputField } from "@/components/admin/ui/Fields";

const DEV_ACCOUNTS = [
  { email: "admin@dev.local", label: "Administrateur" },
  { email: "livreur@dev.local", label: "Livreur" },
];

/** Staff sign-in: Google (allowlist) and, in development only, an email-only login for the seeded accounts. */
export function SignInPanel({ next, errorMessage, devLogin, signedInAsCustomer }: { next: string; errorMessage: string | null; devLogin: boolean; signedInAsCustomer: boolean }) {
  const tr = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(errorMessage);
  const [pending, setPending] = useState<"google" | "dev" | "out" | null>(null);
  const [email, setEmail] = useState("");

  const google = async () => {
    setError(null);
    setPending("google");
    const res = await staffGoogleSignIn(next);
    // On success the browser is redirected to Google; we only come back here on an error.
    if (res?.error) {
      setError("La connexion avec Google a échoué. Réessayez dans un instant.");
      setPending(null);
    }
  };

  const dev = async () => {
    setError(null);
    setPending("dev");
    const res = await devStaffSignIn(email.trim());
    if (res.ok) {
      router.replace(next);
      router.refresh();
    } else {
      setError(res.message ?? "Connexion impossible.");
      setPending(null);
    }
  };

  const switchAccount = async () => {
    setError(null);
    setPending("out");
    const res = await authClient.signOut();
    if (res.error) {
      setError("La déconnexion a échoué. Réessayez dans un instant.");
      setPending(null);
      return;
    }
    await google();
  };

  return (
    <div className="flex w-full flex-1 flex-col lg:flex-row">
      {/* Brand side: emerald, the dotted lace ring as the one decorative form */}
      <div className="flex items-center gap-4 bg-primary px-6 py-6 text-on-primary lg:w-[42%] lg:flex-col lg:items-start lg:justify-between lg:p-12">
        <Image src="/images/logo.png" alt="" width={96} height={96} className="size-12 shrink-0 rounded-full lg:size-24" />
        <div>
          <p className="text-headline-sm font-bold lg:text-display-mobile">{tr("La Dentelle")}</p>
          <p className="text-body-md text-inverse-primary">{tr("Espace équipe")}</p>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">
          <h1 className="text-headline-md font-bold text-on-surface">{tr("Connexion")}</h1>

          <div className="mt-6 space-y-3">
            <FormError message={error} />
            {signedInAsCustomer && (
              <div className="rounded-lg bg-secondary-container/50 px-3 py-2 text-body-sm text-on-secondary-fixed">
                <p>{tr("Votre session n'a pas accès à l'espace équipe. Utilisez le compte Google autorisé par le restaurant.")}</p>
                <Btn size="sm" variant="secondary" className="mt-2" loading={pending === "out"} disabled={pending !== null && pending !== "out"} onClick={switchAccount}>
                  {tr("Changer de compte")}
                </Btn>
              </div>
            )}
            <Btn variant="primary" className="w-full" icon="login" loading={pending === "google"} disabled={pending !== null && pending !== "google"} onClick={google}>
              {tr("Continuer avec Google")}
            </Btn>
          </div>

          {devLogin && (
            <section aria-labelledby="dev-login" className="mt-8 rounded-xl border border-dashed border-outline-variant p-4">
              <h2 id="dev-login" className="flex items-center gap-1.5 text-label-lg font-bold text-on-surface">
                <Icon name="terminal" size={18} />
                {tr("Connexion de développement")}
              </h2>
              <p className="mt-0.5 text-body-sm text-on-surface-variant">{tr("Visible uniquement en local. Comptes @dev.local de la base de démonstration, sans mot de passe.")}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {DEV_ACCOUNTS.map((a) => (
                  <Btn key={a.email} size="sm" variant="secondary" onClick={() => setEmail(a.email)}>
                    {tr(a.label)}
                  </Btn>
                ))}
              </div>
              <form
                className="mt-3 space-y-3"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  void dev();
                }}
              >
                <InputField label={tr("Adresse email")} type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={tr("admin@dev.local")} />
                <Btn type="submit" variant="secondary" className="w-full" loading={pending === "dev"} disabled={!email.trim() || (pending !== null && pending !== "dev")}>
                  {tr("Se connecter")}
                </Btn>
              </form>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

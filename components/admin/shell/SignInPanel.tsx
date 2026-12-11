"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { authClient, authErrorMessage, devStaffSignIn, staffGoogleSignIn } from "@/lib/auth-client";
import { Btn } from "@/components/admin/ui/Btn";
import { FormError, InputField } from "@/components/admin/ui/Fields";

const DEV_ACCOUNTS = [
  { email: "owner@dev.local", label: "Propriétaire" },
  { email: "manager@dev.local", label: "Gérant" },
  { email: "cuisine@dev.local", label: "Cuisine" },
  { email: "livreur@dev.local", label: "Livreur" },
];

/** Staff sign-in: Google (allowlist) and, in development only, an email-only login for the seeded accounts. */
export function SignInPanel({ next, errorMessage, accountNotLinked, devLogin, signedInAsCustomer }: { next: string; errorMessage: string | null; accountNotLinked: boolean; devLogin: boolean; signedInAsCustomer: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(errorMessage);
  const [pending, setPending] = useState<"google" | "link" | "dev" | "out" | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const linkGoogle = async () => {
    setError(null);
    setPending("link");
    try {
      // Prove ownership of the existing account before explicitly attaching Google.
      const signIn = await authClient.signIn.email({ email: email.trim(), password });
      setPassword("");
      if (signIn.error) {
        setError(authErrorMessage(signIn.error));
        setPending(null);
        return;
      }
      const result = await authClient.linkSocial({
        provider: "google",
        // A subsequent Google sign-in also refreshes the local email verification flag.
        callbackURL: `/admin/connexion?next=${encodeURIComponent(next)}`,
        errorCallbackURL: `/admin/connexion?error=account_not_linked&next=${encodeURIComponent(next)}`,
      });
      if (result.error) {
        setError(authErrorMessage(result.error));
        setPending(null);
      }
    } catch {
      setPassword("");
      setError("La liaison avec Google a échoué. Réessayez dans un instant.");
      setPending(null);
    }
  };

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

  const signOut = async () => {
    setPending("out");
    await authClient.signOut();
    setPending(null);
    router.refresh();
  };

  return (
    <div className="flex w-full flex-1 flex-col lg:flex-row">
      {/* Brand side: emerald, the dotted lace ring as the one decorative form */}
      <div className="flex items-center gap-4 bg-primary px-6 py-6 text-on-primary lg:w-[42%] lg:flex-col lg:items-start lg:justify-between lg:p-12">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full border-[3px] border-dotted border-inverse-primary text-label-lg font-bold lg:size-24 lg:border-[5px] lg:text-headline-md">
          LD
        </span>
        <div>
          <p className="text-headline-sm font-bold lg:text-display-mobile">La Dentelle</p>
          <p className="text-body-md text-inverse-primary">Espace équipe : commandes, carte et réglages du restaurant.</p>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">
          <h1 className="text-headline-md font-bold text-on-surface">Connexion</h1>
          <p className="mt-1 text-body-md text-on-surface-variant">Réservé aux personnes autorisées par le restaurant. Utilisez le compte Google dont l&apos;adresse a été ajoutée à l&apos;équipe.</p>

          <div className="mt-6 space-y-3">
            <FormError message={error} />
            {signedInAsCustomer && (
              <div className="rounded-lg bg-secondary-container/50 px-3 py-2 text-body-sm text-on-secondary-fixed">
                <p>Votre session n&apos;a pas encore accès à l&apos;espace équipe. Si vous venez de lier votre compte, continuez avec Google pour terminer la connexion.</p>
                <Btn size="sm" variant="secondary" className="mt-2" loading={pending === "out"} onClick={signOut}>
                  Changer de compte
                </Btn>
              </div>
            )}
            <Btn variant="primary" className="w-full" icon="login" loading={pending === "google"} disabled={pending !== null && pending !== "google"} onClick={google}>
              Continuer avec Google
            </Btn>
            {accountNotLinked && (
              <form className="space-y-3 rounded-xl border border-outline-variant p-4" onSubmit={(event) => {
                event.preventDefault();
                void linkGoogle();
              }}>
                <h2 className="text-label-lg font-bold text-on-surface">Lier votre compte Google</h2>
                <p className="text-body-sm text-on-surface-variant">Saisissez les identifiants de votre compte existant, puis choisissez le compte Google avec la même adresse email. Une fois lié, continuez avec Google pour accéder à votre espace.</p>
                <InputField label="Adresse email du compte existant" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} disabled={pending !== null} />
                <InputField label="Mot de passe du compte existant" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} disabled={pending !== null} />
                <Link href="/connexion?mode=oubli" className="inline-block py-2 text-body-sm text-primary underline">Mot de passe oublié ?</Link>
                <Btn type="submit" variant="secondary" className="w-full" loading={pending === "link"} disabled={pending !== null}>Vérifier et lier Google</Btn>
              </form>
            )}
          </div>

          {devLogin && (
            <section aria-labelledby="dev-login" className="mt-8 rounded-xl border border-dashed border-outline-variant p-4">
              <h2 id="dev-login" className="flex items-center gap-1.5 text-label-lg font-bold text-on-surface">
                <Icon name="terminal" size={18} />
                Connexion de développement
              </h2>
              <p className="mt-0.5 text-body-sm text-on-surface-variant">Visible uniquement en local. Comptes @dev.local de la base de démonstration, sans mot de passe.</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {DEV_ACCOUNTS.map((a) => (
                  <Btn key={a.email} size="sm" variant="secondary" onClick={() => setEmail(a.email)}>
                    {a.label}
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
                <InputField label="Adresse email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="manager@dev.local" />
                <Btn type="submit" variant="secondary" className="w-full" loading={pending === "dev"} disabled={!email.trim() || (pending !== null && pending !== "dev")}>
                  Se connecter
                </Btn>
              </form>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

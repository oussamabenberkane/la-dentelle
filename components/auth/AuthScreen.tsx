"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import { useSession } from "@/lib/store/session";
import { useOnHide } from "@/lib/use-on-hide";
import { useT } from "@/lib/i18n/client";
import { LocaleSwitch } from "@/components/layout/LocaleSwitch";
import { Icon } from "@/components/ui/Icon";
import { toast } from "@/components/ui/Toast";
import { ForgotForm, FormError, LoginForm, SignupForm } from "./AuthForms";

type Mode = "login" | "signup";

/** Same-origin paths only (the server re-checks): no open redirect, never back to an auth page. */
export function safeNext(raw: string | null) {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return "/compte";
  if (raw === "/connexion" || raw.startsWith("/connexion/") || raw.startsWith("/connexion?")) return "/compte";
  return raw;
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z" />
      <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7H2.1a11 11 0 0 0 0 9.9z" />
      <path fill="#EA4335" d="M12 5.4c1.6 0 3 .6 4.2 1.6l3.1-3.1A11 11 0 0 0 2.1 7l3.7 2.9C6.7 7.3 9.1 5.4 12 5.4z" />
    </svg>
  );
}

function SocialButtons({ next }: { next: string }) {
  const t = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const go = async () => {
    setBusy("google");
    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: next,
        newUserCallbackURL: next,
        errorCallbackURL: `/connexion?next=${encodeURIComponent(next)}`,
        requestSignUp: true,
      });
      if (error) {
        setBusy(null);
        toast({ title: "Connexion impossible", description: authErrorMessage(error), tone: "error" });
      }
    } catch {
      setBusy(null);
      toast({ title: "Connexion impossible", description: "Connexion interrompue. Réessayez.", tone: "error" });
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <button type="button" disabled={!!busy} aria-busy={busy === "google" || undefined} onClick={go} className="flex h-12 items-center justify-center gap-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-label-lg text-on-surface transition-colors hover:border-outline disabled:opacity-60">
        <GoogleLogo /> {t("Continuer avec Google")}
      </button>
    </div>
  );
}

function Divider() {
  return <hr className="border-outline-variant/60" />;
}

function Tabs({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  const t = useT();
  return (
    <div role="tablist" aria-label={t("Mon compte")} className="grid grid-cols-2 rounded-full bg-surface-container-high p-1">
      {(["login", "signup"] as const).map((m) => (
        <button
          key={m}
          role="tab"
          type="button"
          id={`tab-${m}`}
          aria-selected={mode === m}
          aria-controls="auth-panel"
          onClick={() => onChange(m)}
          className={cn("relative h-11 rounded-full text-label-lg transition-colors", mode === m ? "text-on-primary" : "text-on-surface-variant hover:text-primary")}
        >
          {mode === m && <motion.span layoutId="auth-tab" className="absolute inset-0 rounded-full bg-primary shadow-sm" transition={{ type: "spring", stiffness: 450, damping: 36 }} />}
          <span className="relative">{t(m === "login" ? "Se connecter" : "Créer un compte")}</span>
        </button>
      ))}
    </div>
  );
}

/** Shared shell of the sign-in screens: logo, title, form. */
export function AuthShell({ children, title }: { children: ReactNode; title: string }) {
  const t = useT();
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 px-4 pb-10 pt-4 md:justify-center md:py-12">
      <div className="flex items-center justify-between">
        <Link href="/" className="flex min-h-10 items-center gap-1 text-label-lg text-primary">
          <Icon name="arrow_back" size={20} /> {t("Accueil")}
        </Link>
        <LocaleSwitch />
      </div>
      <div className="flex flex-col items-center gap-3 text-center">
        <Image src="/images/logo.png" alt="La Dentelle" width={96} height={96} className="size-24 rounded-full" loading="eager" />
        <h1 className="text-[24px] font-bold text-on-surface">{t(title)}</h1>
      </div>
      {children}
    </div>
  );
}

export function AuthScreen({ googleEnabled }: { googleEnabled: boolean }) {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const urlMode = params.get("mode");
  const mode: Mode = urlMode === "inscription" ? "signup" : "login";
  const next = safeNext(params.get("next"));
  const oauthError = params.get("error");
  const { ready, viewer } = useSession();
  const [forgot, setForgot] = useState(urlMode === "oubli");
  const justAuthenticated = useRef(false);
  useOnHide(() => {
    justAuthenticated.current = false;
    setForgot(false);
  });

  // Already signed in: go straight to the destination.
  useEffect(() => {
    if (ready && viewer && !justAuthenticated.current) router.replace(next);
  }, [ready, viewer, next, router]);

  const setMode = (m: Mode) => {
    const p = new URLSearchParams(params.toString());
    p.delete("error");
    p.delete("mode");
    if (m === "signup") p.set("mode", "inscription");
    const qs = p.toString();
    setForgot(false);
    window.history.replaceState(null, "", `/connexion${qs ? `?${qs}` : ""}`);
  };

  const onAuthenticated = (to: string) => {
    justAuthenticated.current = true;
    if (mode === "login") toast({ title: "Vous êtes connecté.", icon: "check" });
    router.push(to || next);
    router.refresh(); // re-runs the layout so the header knows who is signed in
  };

  const panel = forgot ? (
    <ForgotForm onBack={() => setForgot(false)} />
  ) : mode === "login" ? (
    <LoginForm onAuthenticated={onAuthenticated} onForgot={() => setForgot(true)} />
  ) : (
    <SignupForm next={next} onAuthenticated={onAuthenticated} />
  );

  const signup = mode === "signup" && !forgot;
  return (
    <AuthShell title={forgot ? "Mot de passe oublié" : signup ? "Créer un compte" : "Se connecter"}>
      {oauthError && <FormError message={authErrorMessage(oauthError)} />}
      {!forgot && <Tabs mode={mode} onChange={setMode} />}
      <div key={`${mode}-${forgot}`} id="auth-panel" role="tabpanel" aria-labelledby={`tab-${mode}`} className="animate-swap-in">
        {panel}
      </div>
      {!forgot && googleEnabled && (
        <>
          <Divider />
          <SocialButtons next={next} />
        </>
      )}
      <Link href="/menu" className="mx-auto flex min-h-10 items-center px-3 text-label-lg text-primary hover:underline">
        {t("Continuer sans compte")}
      </Link>
    </AuthShell>
  );
}

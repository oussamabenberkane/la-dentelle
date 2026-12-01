"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState, type FormEvent } from "react";
import { signUpCustomer } from "@/app/actions/account";
import { authClient, authErrorMessage, TURNSTILE_HEADER } from "@/lib/auth-client";
import { PASSWORD_HINT } from "@/lib/contracts/primitives";
import { cn } from "@/lib/cn";
import { isValidAlgerianMobile, isValidEmail } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Field, TextField, inputClasses } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { TurnstileWidget, type TurnstileHandle } from "@/components/ui/Turnstile";
import { WELCOME_COOKIE } from "@/components/providers/SessionBridge";

type Errors = Record<string, string | undefined>;

export function AlgeriaFlag({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 30 20" className={cn("h-3.5 w-5 shrink-0 rounded-[2px] shadow-sm", className)} aria-hidden>
      <rect width="15" height="20" fill="#006233" />
      <rect x="15" width="15" height="20" fill="#fff" />
      <circle cx="15" cy="10" r="5" fill="#d21034" />
      <circle cx="16.3" cy="10" r="4" fill="#fff" />
      <path d="M17.2 10l3.6-1.2-2.2 3.1V8.1l2.2 3.1z" fill="#d21034" />
    </svg>
  );
}

/** +213 prefix + national number input. */
export function PhoneInput({ id, value, onChange, invalid, describedBy }: { id: string; value: string; onChange: (v: string) => void; invalid?: boolean; describedBy?: string }) {
  return (
    <div className="flex gap-2">
      <span className="flex h-12 shrink-0 items-center gap-2 rounded-lg bg-surface-container-low px-3 text-label-lg text-on-surface" aria-hidden>
        <AlgeriaFlag /> +213
      </span>
      <input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="550 12 34 56"
        value={value}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value.replace(/[^\d\s+]/g, "").slice(0, 20))}
        className={cn(inputClasses, "min-w-0 tabular tracking-wide")}
      />
    </div>
  );
}

export function FormError({ message }: { message?: string }) {
  return (
    <AnimatePresence>
      {message && (
        <motion.p
          role="alert"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="flex items-start gap-2 rounded-lg bg-error-container px-3 py-2.5 text-body-sm text-on-error-container"
        >
          <Icon name="error" size={18} className="mt-px" /> <span>{message}</span>
        </motion.p>
      )}
    </AnimatePresence>
  );
}

export function PasswordField({
  label,
  value,
  onChange,
  error,
  hint,
  autoComplete,
  aside,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  autoComplete: "current-password" | "new-password";
  aside?: React.ReactNode;
}) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label} error={error} hint={hint} aside={aside}>
      {({ id, describedBy, invalid }) => (
        <div className="relative">
          <input
            id={id}
            type={show ? "text" : "password"}
            autoComplete={autoComplete}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            className={cn(inputClasses, "pr-12")}
          />
          <button
            type="button"
            aria-label={show ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            onClick={() => setShow((s) => !s)}
            className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-outline hover:text-primary"
          >
            <Icon name={show ? "visibility_off" : "visibility"} size={20} />
          </button>
        </div>
      )}
    </Field>
  );
}

function setWelcomeCookie() {
  document.cookie = `${WELCOME_COOKIE}=1; Max-Age=600; path=/; SameSite=Lax`;
}

/** Called by the Better Auth / action flows once a session exists. */
export type Authenticated = (to: string) => void;

// ---------------------------------------------------------------------------- Login
export function LoginForm({ onAuthenticated, onSwitchToSignup, onForgot }: { onAuthenticated: Authenticated; onSwitchToSignup: () => void; onForgot: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    if (!isValidEmail(email)) next.email = "Adresse email invalide.";
    if (!password) next.password = "Veuillez saisir votre mot de passe.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setPending(true);
    try {
      const { error } = await authClient.signIn.email({ email: email.trim(), password });
      if (error) setErrors({ form: authErrorMessage(error) });
      else onAuthenticated("");
    } catch {
      setErrors({ form: "Connexion interrompue. Vérifiez votre réseau puis réessayez." });
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <form noValidate onSubmit={submit} className="flex flex-col gap-4" aria-label="Connexion par email">
        <TextField label="Adresse email" type="email" autoComplete="email" icon="alternate_email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} placeholder="vous@exemple.dz" />
        <PasswordField
          label="Mot de passe"
          value={password}
          onChange={setPassword}
          error={errors.password}
          autoComplete="current-password"
          aside={
            <button type="button" onClick={onForgot} className="-my-2 py-2 text-label-md font-bold text-primary hover:underline">
              Mot de passe oublié ?
            </button>
          }
        />
        <FormError message={errors.form} />
        <Button type="submit" size="lg" icon="lock" loading={pending} variant="solid" className="w-full">
          Me connecter
        </Button>
      </form>
      <p className="text-center text-body-sm text-on-surface-variant">
        Nouveau chez nous ?{" "}
        <button type="button" onClick={onSwitchToSignup} className="-my-3 inline-block py-3 font-bold text-primary hover:underline">
          Créer un compte
        </button>
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------- Forgot password
export function ForgotForm({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(email)) return setError("Adresse email invalide.");
    if (!token) return setError("Vérification anti-robot en cours : patientez un instant puis réessayez.");
    setError(undefined);
    setPending(true);
    try {
      const { error: err } = await authClient.requestPasswordReset({ email: email.trim() }, { headers: { [TURNSTILE_HEADER]: token } });
      // Same neutral answer whether or not the account exists, except for abuse limits (they reveal nothing).
      const code = err?.code;
      if (err && (err.status === 429 || code === "RATE_LIMITED" || code === "CAPTCHA_FAILED")) {
        setError(authErrorMessage(err));
        turnstile.current?.reset();
      } else {
        setSent(true);
      }
    } catch {
      setError("Connexion interrompue. Vérifiez votre réseau puis réessayez.");
      turnstile.current?.reset();
    } finally {
      setPending(false);
    }
  };

  if (sent) {
    return (
      <div className="flex flex-col gap-4" role="status">
        <p className="flex items-start gap-3 rounded-2xl bg-primary-fixed/50 p-4 text-body-md text-on-primary-fixed">
          <Icon name="mail" className="mt-0.5 shrink-0" />
          <span>Si un compte existe avec cette adresse, un email de réinitialisation vient d&apos;être envoyé. Pensez à vérifier vos courriers indésirables.</span>
        </p>
        <Button variant="secondary" onClick={onBack} icon="arrow_back">
          Retour à la connexion
        </Button>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4" aria-label="Mot de passe oublié">
      <p className="text-body-md text-on-surface-variant">Saisissez l&apos;adresse de votre compte : nous vous envoyons un lien pour choisir un nouveau mot de passe.</p>
      <TextField label="Adresse email" type="email" autoComplete="email" icon="alternate_email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="vous@exemple.dz" />
      <TurnstileWidget ref={turnstile} onToken={setToken} />
      <FormError message={error} />
      <Button type="submit" size="lg" icon="send" loading={pending} variant="solid" className="w-full">
        Envoyer le lien
      </Button>
      <button type="button" onClick={onBack} className="mx-auto -my-2 py-2 text-label-lg font-bold text-primary hover:underline">
        Retour à la connexion
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------- Reset (token page)
export function ResetForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    if (password.length < 8 || !/\d/.test(password)) next.password = PASSWORD_HINT;
    if (confirm !== password) next.confirm = "Les deux mots de passe ne correspondent pas.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setPending(true);
    try {
      const { error } = await authClient.resetPassword({ newPassword: password, token });
      if (error) setErrors({ form: authErrorMessage(error) });
      else setDone(true);
    } catch {
      setErrors({ form: "Connexion interrompue. Vérifiez votre réseau puis réessayez." });
    } finally {
      setPending(false);
    }
  };

  if (done) {
    return (
      <div className="flex flex-col gap-4" role="status">
        <p className="flex items-start gap-3 rounded-2xl bg-primary-fixed/50 p-4 text-body-md text-on-primary-fixed">
          <Icon name="check_circle" fill className="mt-0.5 shrink-0" /> Votre mot de passe a été modifié. Vous pouvez vous connecter.
        </p>
        <Link href="/connexion" className="inline-flex h-12 items-center justify-center rounded-xl bg-primary px-6 text-label-lg font-bold text-on-primary hover:bg-primary-container">
          Me connecter
        </Link>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4" aria-label="Nouveau mot de passe">
      <PasswordField label="Nouveau mot de passe" value={password} onChange={setPassword} error={errors.password} hint={PASSWORD_HINT} autoComplete="new-password" />
      <PasswordField label="Confirmer le mot de passe" value={confirm} onChange={setConfirm} error={errors.confirm} autoComplete="new-password" />
      <FormError message={errors.form} />
      <Button type="submit" size="lg" icon="lock" loading={pending} variant="solid" className="w-full">
        Enregistrer le mot de passe
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------------------- Signup
export function SignupForm({ next, onAuthenticated }: { next: string; onAuthenticated: Authenticated }) {
  const [form, setForm] = useState({ firstName: "", lastName: "", phone: "", email: "", password: "", consent: false });
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);
  const set = (k: "firstName" | "lastName" | "email") => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const focusFirst = (keys: string[]) => {
    const first = keys[0];
    if (first) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-field="${first}"] input`)?.focus());
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Errors = {};
    if (form.firstName.trim().length < 2) errs.firstName = "Prénom requis.";
    if (form.lastName.trim().length < 2) errs.lastName = "Nom requis.";
    if (!isValidAlgerianMobile(form.phone)) errs.phone = "Numéro algérien invalide (ex. 550 12 34 56).";
    if (!isValidEmail(form.email)) errs.email = "Adresse email invalide.";
    if (form.password.length < 8 || !/\d/.test(form.password)) errs.password = PASSWORD_HINT;
    if (!form.consent) errs.consent = "Acceptez la politique de confidentialité pour créer votre compte.";
    if (!token) errs.form = "Vérification anti-robot en cours : patientez un instant puis réessayez.";
    setErrors(errs);
    if (Object.keys(errs).length) return focusFirst(Object.keys(errs));
    setPending(true);
    try {
      const res = await signUpCustomer({ ...form, consent: true, next, turnstileToken: token ?? undefined });
      if (res.ok) {
        setWelcomeCookie();
        onAuthenticated(res.data.redirectTo);
        return;
      }
      setErrors({ ...(res.fieldErrors ?? {}), form: res.fieldErrors && Object.keys(res.fieldErrors).length ? undefined : res.message });
      turnstile.current?.reset();
      focusFirst(Object.keys(res.fieldErrors ?? {}));
    } catch {
      setErrors({ form: "Connexion interrompue. Vérifiez votre réseau puis réessayez." });
      turnstile.current?.reset();
    } finally {
      setPending(false);
    }
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4" aria-label="Création de compte">
      <div className="grid gap-4 sm:grid-cols-2">
        <div data-field="firstName">
          <TextField label="Prénom" autoComplete="given-name" value={form.firstName} onChange={set("firstName")} error={errors.firstName} />
        </div>
        <div data-field="lastName">
          <TextField label="Nom" autoComplete="family-name" value={form.lastName} onChange={set("lastName")} error={errors.lastName} />
        </div>
      </div>
      <div data-field="phone">
        <Field label="Numéro de mobile" error={errors.phone}>
          {({ id, describedBy, invalid }) => <PhoneInput id={id} value={form.phone} onChange={(v) => setForm((f) => ({ ...f, phone: v }))} invalid={invalid} describedBy={describedBy} />}
        </Field>
      </div>
      <div data-field="email">
        <TextField label="Adresse email" type="email" autoComplete="email" icon="alternate_email" value={form.email} onChange={set("email")} error={errors.email} placeholder="vous@exemple.dz" />
      </div>
      <div data-field="password">
        <PasswordField label="Mot de passe" value={form.password} onChange={(v) => setForm((f) => ({ ...f, password: v }))} error={errors.password} hint={PASSWORD_HINT} autoComplete="new-password" />
      </div>
      <div data-field="consent">
        <label className="flex cursor-pointer items-start gap-3 text-body-sm text-on-surface-variant">
          <input
            type="checkbox"
            checked={form.consent}
            onChange={(e) => setForm((f) => ({ ...f, consent: e.target.checked }))}
            aria-invalid={!!errors.consent || undefined}
            className="mt-0.5 size-5 shrink-0 cursor-pointer appearance-none rounded-md border-[1.5px] border-primary-container bg-surface-container-lowest bg-center bg-no-repeat checked:border-primary-container checked:bg-primary-container checked:bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22><path fill=%22none%22 stroke=%22%23fed269%22 stroke-width=%223%22 d=%22M5 12.5l4.5 4.5L19 7.5%22/></svg>')] aria-[invalid=true]:border-error"
          />
          <span>
            J&apos;ai lu et j&apos;accepte la{" "}
            <Link href="/confidentialite" target="_blank" className="font-bold text-primary underline-offset-2 hover:underline">
              politique de confidentialité
            </Link>{" "}
            de La Dentelle.
          </span>
        </label>
        {errors.consent && (
          <p role="alert" className="mt-1.5 text-body-sm text-error">
            {errors.consent}
          </p>
        )}
      </div>
      <TurnstileWidget ref={turnstile} onToken={setToken} />
      <FormError message={errors.form} />
      <Button type="submit" size="lg" icon="person_add" loading={pending} variant="solid" className="w-full">
        Créer mon compte
      </Button>
    </form>
  );
}

import { createAuthClient } from "better-auth/react";

/**
 * Browser client for Better Auth (same origin, `/api/auth/*`). Client-safe: no secret here.
 *
 * Usage (STOREFRONT_UI, ADMIN_UI):
 *   // Email + password sign-in (rate-limited server-side; show `authErrorMessage(error)` on failure)
 *   const { error } = await authClient.signIn.email({ email, password });
 *   // Google (customers). `callbackURL` must be a path of this site.
 *   await authClient.signIn.social({ provider: "google", callbackURL: next, errorCallbackURL: "/connexion",
 *     newUserCallbackURL: next, requestSignUp: true });
 *   // Sign-out
 *   await authClient.signOut();
 *   // Password reset: request (Turnstile token REQUIRED in the header) then confirm on /connexion/reinitialiser
 *   await authClient.requestPasswordReset({ email }, { headers: { [TURNSTILE_HEADER]: token } });
 *   const { error } = await authClient.resetPassword({ newPassword, token }); // token = ?token= of the page URL
 *   // Staff entry (Google only; a Google account that is not on the allowlist is refused with a French error)
 *   await staffGoogleSignIn("/admin");
 *   // Sign-UP is NOT a client call: use the `signUpCustomer` Server Action (Turnstile, consent, phone).
 */
export const authClient = createAuthClient();

export const { useSession } = authClient;

/** Header carrying the Turnstile token on `requestPasswordReset` (verified by the server hook). */
export const TURNSTILE_HEADER = "x-turnstile-token";

/** The user must type this word to confirm `deleteMyAccount`. */
export const DELETE_ACCOUNT_CONFIRMATION = "SUPPRIMER";

/** Staff entry point: Google sign-in tagged `intent: "staff"` so non-allowlisted accounts are refused. */
export function staffGoogleSignIn(next = "/admin") {
  const target = next.startsWith("/") && !next.startsWith("//") ? next : "/admin";
  return authClient.signIn.social({
    provider: "google",
    callbackURL: target,
    newUserCallbackURL: target,
    errorCallbackURL: "/admin/connexion",
    additionalData: { intent: "staff" },
  });
}

/** Development only (server returns 404 otherwise): email-only sign-in for the seeded `@dev.local` staff. */
export async function devStaffSignIn(email: string): Promise<{ ok: boolean; message?: string }> {
  const res = await fetch("/api/auth/dev-staff/sign-in", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email }),
  });
  if (res.ok) return { ok: true };
  const body = (await res.json().catch(() => null)) as { message?: string } | null;
  return { ok: false, message: body?.message ?? "Connexion de développement indisponible." };
}

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "Email ou mot de passe incorrect.",
  INVALID_PASSWORD: "Email ou mot de passe incorrect.",
  INVALID_EMAIL: "Adresse email invalide.",
  USER_NOT_FOUND: "Email ou mot de passe incorrect.",
  CREDENTIAL_ACCOUNT_NOT_FOUND: "Ce compte utilise Google : choisissez cette méthode pour vous connecter.",
  INVALID_TOKEN: "Ce lien de réinitialisation est invalide ou a expiré. Faites une nouvelle demande.",
  PASSWORD_TOO_WEAK: "Mot de passe invalide : 8 caractères minimum, dont au moins un chiffre.",
  PASSWORD_TOO_SHORT: "Mot de passe invalide : 8 caractères minimum, dont au moins un chiffre.",
  PASSWORD_TOO_LONG: "Mot de passe trop long (128 caractères maximum).",
  RATE_LIMITED: "Trop de tentatives. Patientez un instant avant de réessayer.",
  CAPTCHA_FAILED: "La vérification anti-robot a échoué. Rechargez la page et réessayez.",
  STAFF_NOT_ALLOWED: "Ce compte Google n'a pas accès à l'espace équipe. Contactez le propriétaire du restaurant.",
  EMAIL_NOT_FOUND: "Ce service ne nous a pas transmis votre adresse email : utilisez l'inscription par email.",
  email_not_found: "Ce service ne nous a pas transmis votre adresse email : utilisez l'inscription par email.",
  access_denied: "Connexion annulée.",
  account_not_linked: "Un compte existe déjà avec cet email : connectez-vous avec votre mot de passe.",
  LINKING_DIFFERENT_EMAILS_NOT_ALLOWED: "Choisissez le compte Google avec la même adresse email que votre compte existant.",
  email_does_not_match: "Choisissez le compte Google avec la même adresse email que votre compte existant.",
  unable_to_create_user: "Impossible de créer le compte. Réessayez.",
  signup_disabled: "Impossible de créer le compte. Réessayez.",
};

/**
 * French message for a Better Auth client error (`{ code?, message?, status }`) or for the `?error=`
 * code of an OAuth error redirect. Falls back to a generic sentence, never to English text.
 */
export function authErrorMessage(error: { code?: string; message?: string; status?: number } | string | null | undefined): string {
  if (!error) return "Une erreur est survenue. Réessayez.";
  const code = typeof error === "string" ? error : error.code;
  if (code && ERROR_MESSAGES[code]) return ERROR_MESSAGES[code];
  if (typeof error !== "string" && error.status === 429) return ERROR_MESSAGES.RATE_LIMITED;
  return "Une erreur est survenue. Réessayez.";
}

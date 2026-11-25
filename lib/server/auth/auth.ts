import "server-only";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware, getOAuthState, addOAuthServerContext } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import * as schema from "@/db/schema";
import { passwordSchema } from "@/lib/contracts/primitives";
import { onCustomerCreated } from "../hooks/customer-created";
import { getDb } from "../db";
import { env } from "../env";
import { limit, rateLimitMessage } from "../security/ratelimit";
import { getClientIp } from "../security/ip";
import { verifyTurnstile } from "../security/turnstile";
import { runInBackground } from "./background";
import { devStaffLogin } from "./dev-staff";
import { sendPasswordResetEmail } from "./email";
import { DEV_STAFF_DOMAIN, ensureOwnerStaff, isDevStaffLoginAllowed, isEmailAllowlisted } from "./staff";

/**
 * Better Auth for the whole app: ONE instance for customers and staff. Staff rights never live on the
 * Better Auth user: they come from the `staff_members` allowlist (see `staff.ts` and `dal.ts`).
 *
 * Built lazily (`getAuth()`): importing this module never reads env or the database, so `next build`
 * works without secrets. Sessions: 30 days, sliding (extended at most once a day while in use).
 *
 * Endpoints that would bypass our own validation are closed to browsers (`hooks.before`):
 *  - `/sign-up/email` → customers sign up through `signUpCustomer` (Turnstile, consent, phone, rate limit);
 *  - `/update-user`, `/change-email` → profile edits go through `updateProfile` (zod, unique phone).
 * Server-side `auth.api.*` calls (no HTTP request) are not affected.
 */

const SESSION_MAX_AGE = 60 * 60 * 24 * 30;
export const PASSWORD_RESET_PATH = "/connexion/reinitialiser";
export const TURNSTILE_HEADER = "x-turnstile-token";

const FR = {
  signUpClosed: "Utilisez le formulaire d'inscription pour créer un compte.",
  profileClosed: "Modifiez votre profil depuis la page Mon compte.",
  captcha: "La vérification anti-robot a échoué. Rechargez la page et réessayez.",
  weakPassword: "Mot de passe invalide : 8 caractères minimum, dont au moins un chiffre.",
  staffNotAllowed: "Ce compte Google n'a pas accès à l'espace équipe. Contactez le propriétaire du restaurant.",
} as const;

function build() {
  const googleConfigured = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  const facebookConfigured = Boolean(env.FACEBOOK_CLIENT_ID && env.FACEBOOK_CLIENT_SECRET);

  const instance = betterAuth({
    appName: "La Dentelle",
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [...new Set([env.BETTER_AUTH_URL, env.NEXT_PUBLIC_SITE_URL])],
    database: drizzleAdapter(getDb(), { provider: "pg", schema }),

    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
      requireEmailVerification: false,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        // Not awaited: the response time must not reveal whether the address exists.
        const firstName = (user as { firstName?: string | null }).firstName ?? null;
        runInBackground(() => sendPasswordResetEmail({ to: user.email, firstName, url }), "password-reset-email");
      },
    },

    socialProviders: {
      ...(googleConfigured
        ? {
            google: {
              clientId: env.GOOGLE_CLIENT_ID as string,
              clientSecret: env.GOOGLE_CLIENT_SECRET as string,
              prompt: "select_account" as const,
              mapProfileToUser: (profile: { given_name?: string; family_name?: string }) => ({
                firstName: profile.given_name ?? null,
                lastName: profile.family_name ?? null,
              }),
            },
          }
        : {}),
      ...(facebookConfigured
        ? {
            facebook: {
              clientId: env.FACEBOOK_CLIENT_ID as string,
              clientSecret: env.FACEBOOK_CLIENT_SECRET as string,
              scope: ["email", "public_profile"],
              fields: ["id", "name", "email", "picture", "first_name", "last_name"],
              mapProfileToUser: (profile: object) => {
                const p = profile as { first_name?: string; last_name?: string };
                return { firstName: p.first_name ?? null, lastName: p.last_name ?? null };
              },
            },
          }
        : {}),
    },

    account: {
      // A Google sign-in with the email of an existing account links to it (Google verifies emails).
      // Facebook links only when it reports a verified email (Better Auth's default rule).
      accountLinking: { enabled: true, trustedProviders: ["google"] },
    },

    user: {
      additionalFields: {
        firstName: { type: "string", required: false, input: true },
        lastName: { type: "string", required: false, input: true },
        /** 9 national digits. */
        phone: { type: "string", required: false, input: true },
        /** exact | 2000 | 1000 | 5000 (validated by `ProfileInputSchema` before it gets here). */
        changePreference: { type: "string", required: false, input: true },
        consentAt: { type: "date", required: false, input: true },
        deletedAt: { type: "date", required: false, input: false },
      },
    },

    session: {
      expiresIn: SESSION_MAX_AGE,
      updateAge: 60 * 60 * 24,
      // Fast path for display reads. Authorization (`requireCustomer`/`requireStaff`) bypasses it.
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },

    // Reset tokens are stored as SHA-256 hashes (a database leak cannot be replayed).
    verification: { storeIdentifier: "hashed" },

    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      storage: "memory",
      customRules: {
        "/sign-in/email": { window: 60, max: 10 },
        "/request-password-reset": { window: 300, max: 5 },
        "/reset-password": { window: 300, max: 10 },
        "/get-session": false,
      },
    },

    advanced: {
      ipAddress: { ipAddressHeaders: ["x-real-ip", "x-forwarded-for"] },
      backgroundTasks: { handler: (promise) => runInBackground(() => promise, "better-auth") },
    },

    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const request = ctx.request;
        const ip = request ? getClientIp(request.headers) : "unknown";

        switch (ctx.path) {
          case "/sign-up/email":
          case "/update-user":
          case "/change-email": {
            if (request) {
              throw new APIError("FORBIDDEN", {
                message: ctx.path === "/sign-up/email" ? FR.signUpClosed : FR.profileClosed,
                code: "ENDPOINT_CLOSED",
              });
            }
            return;
          }

          case "/sign-in/email": {
            const email = String(ctx.body?.email ?? "").trim().toLowerCase();
            const res = await limit("signin", `${ip}:${email}`);
            if (!res.ok) {
              throw new APIError("TOO_MANY_REQUESTS", { message: rateLimitMessage(res.retryAfterSec), code: "RATE_LIMITED" });
            }
            return;
          }

          case "/request-password-reset": {
            const email = String(ctx.body?.email ?? "").trim().toLowerCase();
            const res = await limit("reset", `${ip}:${email}`);
            if (!res.ok) {
              throw new APIError("TOO_MANY_REQUESTS", { message: rateLimitMessage(res.retryAfterSec), code: "RATE_LIMITED" });
            }
            if (request) {
              const token = request.headers.get(TURNSTILE_HEADER);
              if (!(await verifyTurnstile(token, ip))) {
                throw new APIError("BAD_REQUEST", { message: FR.captcha, code: "CAPTCHA_FAILED" });
              }
            }
            // The emailed link always lands on the reset page that STOREFRONT_UI builds.
            return { context: { ...ctx, body: { ...ctx.body, redirectTo: PASSWORD_RESET_PATH } } };
          }

          case "/reset-password":
          case "/change-password":
          case "/set-password": {
            // Same rule as sign-up (≥ 8 characters and a digit), also for direct client calls.
            if (!passwordSchema.safeParse(ctx.body?.newPassword).success) {
              throw new APIError("BAD_REQUEST", { message: FR.weakPassword, code: "PASSWORD_TOO_WEAK" });
            }
            return;
          }

          case "/sign-in/social": {
            // The staff entry point tags the OAuth flow; the callback then refuses accounts that are
            // not on the allowlist (see `databaseHooks.user.create.before`).
            if (ctx.body?.additionalData?.intent === "staff") await addOAuthServerContext({ intent: "staff" });
            return;
          }
        }
      }),
    },

    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const state = await getOAuthState().catch(() => null);
            if (state?.serverContext?.intent === "staff" && !(await isEmailAllowlisted(user.email))) {
              // No account is created for a Google identity that is not on the allowlist.
              throw new APIError("FORBIDDEN", { message: FR.staffNotAllowed, code: "STAFF_NOT_ALLOWED" });
            }
          },
          after: async (user) => {
            const state = await getOAuthState().catch(() => null);
            const staffOnly = state?.serverContext?.intent === "staff" || user.email.toLowerCase().endsWith(DEV_STAFF_DOMAIN);
            if (staffOnly) return;
            // Welcome code + email (ORDERS). After the response: a failure never blocks a sign-up.
            runInBackground(() => onCustomerCreated(user.id), "customer-created");
          },
        },
      },
    },

    plugins: [
      ...(isDevStaffLoginAllowed() ? [devStaffLogin()] : []),
      // Keep last: lets `auth.api.*` calls in Server Actions set the session cookies.
      nextCookies(),
    ],
  });

  void ensureOwnerStaff();
  return instance;
}

export type Auth = ReturnType<typeof build>;

const globalForAuth = globalThis as unknown as { __dentelleAuth?: Auth };

export function getAuth(): Auth {
  return (globalForAuth.__dentelleAuth ??= build());
}

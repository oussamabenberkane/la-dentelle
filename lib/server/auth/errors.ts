import "server-only";
import { fail, type ActionResult } from "@/lib/contracts/result";

/**
 * Thrown by the DAL (`requireCustomer`, `requireStaff`, `assertCan`). Server Actions turn it into an
 * `ActionResult` with `authErrorToResult`; pages and route handlers catch it (or call `getViewer`)
 * and redirect / answer 401-403.
 */
export class AuthError extends Error {
  readonly code: "UNAUTHENTICATED" | "FORBIDDEN";
  constructor(code: "UNAUTHENTICATED" | "FORBIDDEN", message?: string) {
    super(message ?? (code === "UNAUTHENTICATED" ? "Connectez-vous pour continuer." : "Vous n'avez pas accès à cette action."));
    this.name = "AuthError";
    this.code = code;
  }
}

export function isAuthError(error: unknown): error is AuthError {
  return error instanceof AuthError;
}

/** `ActionResult` failure for an `AuthError`, or `null` for any other error (rethrow it). */
export function authErrorToResult(error: unknown) {
  return isAuthError(error) ? fail(error.code, error.message) : null;
}

/**
 * Wraps a Server Action body: an `AuthError` becomes `UNAUTHENTICATED`/`FORBIDDEN`, any unexpected
 * error is logged (message only, no personal data) and becomes a generic French `INTERNAL`.
 * Next.js control-flow errors (`redirect()`, `notFound()`) are rethrown untouched.
 *
 *   export async function doThing(input: Input) {
 *     return guard(async () => { const staff = await requireStaff("x:y"); … return ok(data); });
 *   }
 */
export async function guard<T>(body: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await body();
  } catch (error) {
    const authFailure = authErrorToResult(error);
    if (authFailure) return authFailure;
    const digest = (error as { digest?: unknown } | null)?.digest;
    if (typeof digest === "string" && digest.startsWith("NEXT_")) throw error;
    console.error("[action] unexpected error:", error instanceof Error ? error.message : "unknown");
    return fail("INTERNAL", "Une erreur est survenue. Réessayez dans un instant.");
  }
}

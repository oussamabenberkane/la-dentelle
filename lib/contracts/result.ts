import type { ZodError } from "zod";

/**
 * Result format of every Server Action (ORCHESTRATION §3.1). It keeps the spirit of the old mock
 * `AuthResult` (`{ ok:false, error, field }`): `message` is user-facing French and `fieldErrors`
 * maps a field path to its message, so form error handling maps 1:1.
 */
export const ERROR_CODES = [
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "VALIDATION",
  "NOT_FOUND",
  "CONFLICT",
  "RATE_LIMITED",
  "CLOSED",
  "UNAVAILABLE",
  "PROMO_INVALID",
  "CAPTCHA_FAILED",
  "INTERNAL",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; message: string; fieldErrors?: Record<string, string> };

export function ok<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

export function fail(
  code: ErrorCode,
  message: string,
  fieldErrors?: Record<string, string>,
): { ok: false; code: ErrorCode; message: string; fieldErrors?: Record<string, string> } {
  return fieldErrors ? { ok: false, code, message, fieldErrors } : { ok: false, code, message };
}

/** Flattens a zod error to `{ "address.street": "message" }` (first message per path wins). */
export function fieldErrorsFromZod(error: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

/** `VALIDATION` failure built from a zod error, ready to return from an action. */
export function failValidation(error: ZodError, message = "Certains champs sont incorrects. Vérifiez-les et réessayez.") {
  return fail("VALIDATION", message, fieldErrorsFromZod(error));
}

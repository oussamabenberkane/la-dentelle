import "server-only";
import type { ReactNode } from "react";
import { Resend } from "resend";
import { env } from "../env";

/**
 * Transactional email through Resend. Templates belong to the domain agents (orders, auth, promos);
 * this module only sends.
 *
 * - Without `RESEND_API_KEY` in development the email is NOT sent: a warning is logged and the call
 *   resolves with `{ sent: false, skipped: true }`.
 * - `sendEmail` never throws: a failed email must not fail an order or a sign-up. Callers run it
 *   after the response (`after()` from `next/server`) and may inspect the result.
 * - Logs never contain the recipient address or the body.
 * - `react` content is rendered by Resend through `@react-email/render` (installed).
 */

const DEV_FROM = "La Dentelle <onboarding@resend.dev>";

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  /** Plain-text alternative (recommended with `react` / `html`). */
  text?: string;
  replyTo?: string;
} & ({ react: ReactNode; html?: never } | { html: string; react?: never });

export type SendEmailResult =
  | { sent: true; id: string }
  | { sent: false; skipped: true }
  | { sent: false; skipped?: false; error: string };

let client: Resend | undefined;

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  try {
    const apiKey = env.RESEND_API_KEY;
    if (!apiKey) {
      console.warn(`[email] RESEND_API_KEY is not set: skipping "${input.subject}" (development only).`);
      return { sent: false, skipped: true };
    }
    client ??= new Resend(apiKey);
    const base = {
      from: env.EMAIL_FROM ?? DEV_FROM,
      to: input.to,
      subject: input.subject,
      text: input.text,
      replyTo: input.replyTo,
    };
    const { data, error } =
      input.html !== undefined
        ? await client.emails.send({ ...base, html: input.html })
        : await client.emails.send({ ...base, react: input.react });
    if (error) {
      console.error(`[email] Resend rejected "${input.subject}": ${error.name} ${error.message}`);
      return { sent: false, error: error.message };
    }
    return { sent: true, id: data.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown error";
    console.error(`[email] failed to send "${input.subject}": ${message}`);
    return { sent: false, error: message };
  }
}

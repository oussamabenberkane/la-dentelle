import "server-only";
import { sendEmail } from "../email/client";

/** French transactional emails owned by AUTH (password reset). Colours mirror the brand tokens. */

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function sendPasswordResetEmail(input: { to: string; firstName: string | null; url: string }) {
  const greeting = input.firstName ? `Bonjour ${escapeHtml(input.firstName)},` : "Bonjour,";
  const safeUrl = escapeHtml(input.url);
  const html = `<!doctype html>
<html lang="fr"><body style="margin:0;background:#f3fbf8;font-family:Arial,Helvetica,sans-serif;color:#151d1b;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px;overflow:hidden;">
<tr><td style="background:#00443d;color:#ffffff;padding:20px 28px;font-size:20px;font-weight:700;">La Dentelle</td></tr>
<tr><td style="padding:28px;line-height:1.55;font-size:16px;">
<p style="margin:0 0 12px;">${greeting}</p>
<p style="margin:0 0 20px;">Vous avez demandé à réinitialiser le mot de passe de votre compte La Dentelle. Ce lien est valable une heure.</p>
<p style="margin:0 0 24px;"><a href="${safeUrl}" style="display:inline-block;background:#00443d;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:700;">Choisir un nouveau mot de passe</a></p>
<p style="margin:0 0 8px;font-size:14px;color:#3f4946;">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br><span style="word-break:break-all;">${safeUrl}</span></p>
<p style="margin:16px 0 0;font-size:14px;color:#3f4946;">Vous n'êtes pas à l'origine de cette demande ? Ignorez simplement cet email : votre mot de passe ne change pas.</p>
</td></tr></table></td></tr></table></body></html>`;
  const text = `${input.firstName ? `Bonjour ${input.firstName},` : "Bonjour,"}

Vous avez demandé à réinitialiser le mot de passe de votre compte La Dentelle. Ce lien est valable une heure :

${input.url}

Vous n'êtes pas à l'origine de cette demande ? Ignorez cet email : votre mot de passe ne change pas.`;

  const result = await sendEmail({ to: input.to, subject: "Réinitialisation de votre mot de passe", html, text });
  if (!result.sent && "skipped" in result && result.skipped && process.env.NODE_ENV !== "production") {
    // Development without Resend: the link is the only way to finish the flow. Never logged in production.
    console.info(`[auth] (dev) password reset link: ${input.url}`);
  }
  return result;
}

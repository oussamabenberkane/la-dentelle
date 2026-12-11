import "server-only";

/**
 * Shared shell of the transactional emails: plain, branded HTML with inline styles (mail clients
 * ignore stylesheets and CSS variables, so the brand colours are copied from the design tokens here;
 * this file is the only place outside `app/globals.css` where they appear).
 */

const C = {
  surface: "#f3fbf8",
  card: "#ffffff",
  text: "#151d1b",
  muted: "#3f4946",
  line: "#bfc9c5",
  primary: "#00443d",
  onPrimary: "#ffffff",
  ochre: "#775a00",
} as const;

export function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

export const p = (html: string) => `<p style="margin:0 0 16px;font-size:16px;line-height:24px;color:${C.text}">${html}</p>`;

export function button(href: string, label: string): string {
  return `<p style="margin:24px 0"><a href="${esc(href)}" style="display:inline-block;background:${C.primary};color:${C.onPrimary};text-decoration:none;font-weight:700;font-size:16px;padding:12px 24px;border-radius:999px">${esc(label)}</a></p>`;
}

export function callout(html: string): string {
  return `<div style="margin:0 0 16px;padding:16px;background:${C.surface};border-radius:12px;font-size:16px;line-height:24px;color:${C.text}">${html}</div>`;
}

export interface TableRow {
  label: string;
  value: string;
  strong?: boolean;
}

export function summaryTable(rows: TableRow[]): string {
  const body = rows
    .map(
      (r) =>
        `<tr><td style="padding:6px 0;font-size:15px;color:${C.muted};${r.strong ? "font-weight:700;" : ""}">${esc(r.label)}</td><td style="padding:6px 0;font-size:15px;text-align:right;white-space:nowrap;color:${C.text};${r.strong ? "font-weight:700;" : ""}">${esc(r.value)}</td></tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border-top:1px solid ${C.line}">${body}</table>`;
}

export function layout(opts: { preheader: string; title: string; body: string; restaurantPhone?: string | null }): string {
  const phone = opts.restaurantPhone ? ` Une question ? Appelez-nous au ${esc(opts.restaurantPhone)}.` : "";
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(opts.title)}</title></head>
<body style="margin:0;padding:0;background:${C.surface};font-family:Arial,Helvetica,sans-serif">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(opts.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 0 16px;font-size:22px;font-weight:700;color:${C.primary};letter-spacing:0.5px">La Dentelle</td></tr>
<tr><td style="background:${C.card};border-radius:16px;padding:28px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:28px;color:${C.text}">${esc(opts.title)}</h1>
${opts.body}
</td></tr>
<tr><td style="padding:16px 4px;font-size:13px;line-height:19px;color:${C.muted}">La Dentelle, Edimco, Béjaïa. Paiement en espèces à la livraison.${phone}</td></tr>
</table></td></tr></table></body></html>`;
}

/** Plain-text twin built from lines. */
export function textOf(lines: (string | null | undefined | false)[]): string {
  return lines.filter((l): l is string => typeof l === "string").join("\n");
}

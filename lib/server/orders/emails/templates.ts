import "server-only";
import type { ChangePreference, OrderStatus } from "@/lib/contracts/enums";
import { formatPhone, formatPrice, formatTime } from "@/lib/format";
import { button, callout, esc, layout, p, summaryTable, textOf, type EmailContent } from "./layout";

/** Everything a template needs (loaded fresh from the DB by `send.ts`, never from the client). */
export interface OrderEmailData {
  id: string;
  contactName: string;
  phone: string;
  lines: { name: string; quantity: number; unitPrice: number; note: string | null }[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  promoCode: string | null;
  changePreference: ChangePreference;
  communeName: string;
  street: string;
  building: string;
  etaAt: number | null;
  refusalReason: string | null;
  cancelReason: string | null;
  /** Absolute tracking URL (tokenized for guests). */
  trackingUrl: string;
  restaurantPhone: string | null;
}

export type OrderEmailKind = "received" | "accepted" | "refused" | "en_route" | "delivered" | "cancelled";

const CHANGE_LABEL: Record<ChangePreference, string> = {
  exact: "Appoint (le montant exact)",
  "1000": "Monnaie sur 1 000 DA",
  "2000": "Monnaie sur 2 000 DA",
  "5000": "Monnaie sur 5 000 DA",
};

/** Order status → email kind sent when the order reaches it (`null`: no email). */
export const EMAIL_FOR_STATUS: Partial<Record<OrderStatus, Exclude<OrderEmailKind, "received">>> = {
  confirmee: "accepted",
  refusee: "refused",
  en_route: "en_route",
  livree: "delivered",
  annulee: "cancelled",
};

function recap(o: OrderEmailData): { html: string; text: string } {
  const items = o.lines
    .map(
      (l) =>
        `<tr><td style="padding:6px 0;font-size:15px;color:#151d1b">${l.quantity} × ${esc(l.name)}${l.note ? `<br><span style="font-size:13px;color:#3f4946">${esc(l.note)}</span>` : ""}</td><td style="padding:6px 0;font-size:15px;text-align:right;white-space:nowrap;color:#151d1b">${esc(formatPrice(l.unitPrice * l.quantity))}</td></tr>`,
    )
    .join("");
  const rows = [
    { label: "Sous-total", value: formatPrice(o.subtotal) },
    { label: "Livraison", value: o.deliveryFee === 0 ? "Offerte" : formatPrice(o.deliveryFee) },
    ...(o.discount > 0 ? [{ label: o.promoCode ? `Code ${o.promoCode}` : "Réduction", value: `− ${formatPrice(o.discount)}` }] : []),
    { label: "Total à payer", value: formatPrice(o.total), strong: true },
  ];
  const html =
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px;border-top:1px solid #bfc9c5">${items}</table>` +
    summaryTable(rows);
  const text = textOf([
    ...o.lines.map((l) => `${l.quantity} x ${l.name} - ${formatPrice(l.unitPrice * l.quantity)}`),
    "",
    `Sous-total : ${formatPrice(o.subtotal)}`,
    `Livraison : ${o.deliveryFee === 0 ? "Offerte" : formatPrice(o.deliveryFee)}`,
    o.discount > 0 ? `Réduction : - ${formatPrice(o.discount)}` : null,
    `Total à payer : ${formatPrice(o.total)}`,
  ]);
  return { html, text };
}

function address(o: OrderEmailData): string {
  return [o.street, o.building, o.communeName].filter(Boolean).join(", ");
}

export function buildOrderEmail(kind: OrderEmailKind, o: OrderEmailData): EmailContent {
  const r = recap(o);
  const first = o.contactName.trim().split(/\s+/)[0] ?? "";
  const hello = p(`Bonjour ${esc(first)},`);
  const track = button(o.trackingUrl, "Suivre ma commande");
  const trackText = `Suivre ma commande : ${o.trackingUrl}`;
  const wrap = (title: string, preheader: string, body: string) =>
    layout({ title, preheader, body, restaurantPhone: o.restaurantPhone ? formatPhone(o.restaurantPhone) : null });

  switch (kind) {
    case "received": {
      const subject = `Commande ${o.id} reçue`;
      return {
        subject,
        html: wrap(
          "Nous avons bien reçu votre commande",
          `Commande ${o.id} : le restaurant la confirme dans quelques instants.`,
          hello +
            p(`Votre commande <strong>${esc(o.id)}</strong> est transmise au restaurant. Vous recevrez un message dès qu'elle est confirmée.`) +
            r.html +
            callout(
              `<strong>Livraison à</strong> ${esc(address(o))}<br><strong>Paiement</strong> en espèces à la livraison, ${esc(CHANGE_LABEL[o.changePreference].toLowerCase())}`,
            ) +
            track,
        ),
        text: textOf([
          `Bonjour ${first},`,
          "",
          `Votre commande ${o.id} est transmise au restaurant. Vous recevrez un message dès qu'elle est confirmée.`,
          "",
          r.text,
          "",
          `Livraison à : ${address(o)}`,
          `Paiement : espèces à la livraison, ${CHANGE_LABEL[o.changePreference].toLowerCase()}`,
          "",
          trackText,
        ]),
      };
    }
    case "accepted": {
      const eta = o.etaAt ? `vers ${formatTime(o.etaAt)}` : "dans les meilleurs délais";
      return {
        subject: `Commande ${o.id} confirmée, livraison ${eta}`,
        html: wrap(
          "Votre commande est confirmée",
          `Livraison prévue ${eta}.`,
          hello +
            p(`Bonne nouvelle : la cuisine prépare votre commande <strong>${esc(o.id)}</strong>. Livraison prévue <strong>${esc(eta)}</strong>.`) +
            r.html +
            track,
        ),
        text: textOf([`Bonjour ${first},`, "", `La cuisine prépare votre commande ${o.id}. Livraison prévue ${eta}.`, "", r.text, "", trackText]),
      };
    }
    case "refused": {
      const reason = o.refusalReason ? `Motif : ${o.refusalReason}` : null;
      return {
        subject: `Commande ${o.id} : nous ne pouvons pas la prendre`,
        html: wrap(
          "Nous ne pouvons pas honorer votre commande",
          `Commande ${o.id} refusée.`,
          hello +
            p(`Nous sommes désolés : le restaurant ne peut pas préparer votre commande <strong>${esc(o.id)}</strong>. Rien ne vous sera facturé.`) +
            (reason ? callout(esc(reason)) : "") +
            p("Vous pouvez repasser commande à tout moment, ou nous appeler pour trouver une solution."),
        ),
        text: textOf([`Bonjour ${first},`, "", `Le restaurant ne peut pas préparer votre commande ${o.id}. Rien ne vous sera facturé.`, reason, "", "Vous pouvez repasser commande à tout moment."]),
      };
    }
    case "en_route":
      return {
        subject: `Commande ${o.id} : votre livreur est en route`,
        html: wrap(
          "Votre commande est en route",
          "Gardez le code de remise à portée de main.",
          hello +
            p(`Votre commande <strong>${esc(o.id)}</strong> vient de partir. Préparez le paiement en espèces (${esc(formatPrice(o.total))}) et votre code de remise : le livreur vous le demandera.`) +
            track,
        ),
        text: textOf([`Bonjour ${first},`, "", `Votre commande ${o.id} vient de partir. Préparez ${formatPrice(o.total)} en espèces et votre code de remise.`, "", trackText]),
      };
    case "delivered":
      return {
        subject: `Commande ${o.id} livrée, bon appétit`,
        html: wrap("Votre commande est livrée", "Merci de votre confiance.", hello + p(`Votre commande <strong>${esc(o.id)}</strong> a été livrée. Merci de votre confiance, et bon appétit !`) + r.html),
        text: textOf([`Bonjour ${first},`, "", `Votre commande ${o.id} a été livrée. Merci, et bon appétit !`, "", r.text]),
      };
    case "cancelled": {
      const reason = o.cancelReason ? `Motif : ${o.cancelReason}` : null;
      return {
        subject: `Commande ${o.id} annulée`,
        html: wrap(
          "Votre commande est annulée",
          `Commande ${o.id} annulée.`,
          hello + p(`Le restaurant a dû annuler votre commande <strong>${esc(o.id)}</strong>. Rien ne vous sera facturé.`) + (reason ? callout(esc(reason)) : "") + p("Nous nous excusons pour la gêne occasionnée."),
        ),
        text: textOf([`Bonjour ${first},`, "", `Le restaurant a dû annuler votre commande ${o.id}. Rien ne vous sera facturé.`, reason, "", "Nous nous excusons pour la gêne occasionnée."]),
      };
    }
  }
}

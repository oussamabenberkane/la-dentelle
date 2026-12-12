"use client";

import { useState } from "react";
import { reportDeliveryIssue } from "@/app/actions/courier";
import { Btn, BtnAnchor } from "@/components/admin/ui/Btn";
import { Dialog } from "@/components/admin/ui/Dialog";
import { FormError, TextAreaField } from "@/components/admin/ui/Fields";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";
import { DELIVERY_ISSUE_REASONS, type BoardOrderDTO } from "@/lib/contracts/orders";
import { useT } from "@/lib/i18n/client";
import { Choice } from "./OrderActions";
import { QUICK_MESSAGES, smsHref, whatsappHref } from "./constants";

const OTHER = "Autre";

/** One-tap messages to the customer, sent through WhatsApp or the SMS app (the courier's own phone). */
export function MessageDialog({ open, order, onClose }: { open: boolean; order: BoardOrderDTO; onClose: () => void }) {
  const tr = useT();
  const [choice, setChoice] = useState<string>(QUICK_MESSAGES[0]);
  const first = order.customerName.trim().split(/\s+/)[0] ?? "";
  const text = `Bonjour ${first}, c'est votre livreur La Dentelle. ${choice}`;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={tr("Écrire à {name}", { name: order.customerName })}
      description={tr("Choisissez le message, puis l'application qui l'envoie.")}
      footer={
        <>
          <Btn variant="secondary" onClick={onClose}>
            {tr("Fermer")}
          </Btn>
          <BtnAnchor href={smsHref(order.phone, text)} variant="secondary" icon="sms" className="min-h-12" onClick={onClose}>
            {tr("SMS")}
          </BtnAnchor>
          <BtnAnchor href={whatsappHref(order.phone, text)} target="_blank" rel="noopener noreferrer" variant="primary" icon="chat" className="min-h-12" onClick={onClose}>
            {tr("WhatsApp")}
          </BtnAnchor>
        </>
      }
    >
      <fieldset className="grid gap-2">
        <legend className="sr-only">{tr("Message")}</legend>
        {QUICK_MESSAGES.map((m, i) => (
          <Choice key={m} name="quick-message" checked={choice === m} onChange={() => setChoice(m)}>
            <span data-autofocus={i === 0 ? "" : undefined}>{tr(m)}</span>
          </Choice>
        ))}
      </fieldset>
    </Dialog>
  );
}

/** "Un souci ?": tells the restaurant why the handover failed. The order stays en route. */
export function IssueDialog({ open, orderId, onClose, onDone }: { open: boolean; orderId: string; onClose: () => void; onDone: (reason: string) => void }) {
  const tr = useT();
  const [choice, setChoice] = useState<string>(DELIVERY_ISSUE_REASONS[0]);
  const [extra, setExtra] = useState("");
  const action = useAdminAction();
  const other = choice === OTHER;
  const text = extra.trim();
  const reason = other ? text : text ? `${choice} : ${text}` : choice;
  const valid = reason.length >= 3 && reason.length <= 200;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={action.pending}
      title={tr("Un souci avec {orderId} ?", { orderId })}
      description={tr("Le restaurant est prévenu. La commande reste en livraison.")}
      footer={
        <>
          <Btn variant="secondary" onClick={onClose} disabled={action.pending}>
            {tr("Retour")}
          </Btn>
          <Btn
            variant="danger-solid"
            icon="error"
            className="min-h-12"
            loading={action.pending}
            disabled={!valid}
            onClick={async () => {
              const res = await action.run(() => reportDeliveryIssue({ id: orderId, reason }), { done: "Restaurant prévenu", refresh: false });
              if (res.ok) onDone(reason);
            }}
          >
            {tr("Prévenir le restaurant")}
          </Btn>
        </>
      }
    >
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-label-lg font-bold text-on-surface">{tr("Que s'est-il passé ?")}</legend>
        {[...DELIVERY_ISSUE_REASONS, OTHER].map((r, i) => (
          <Choice key={r} name="issue-reason" checked={choice === r} onChange={() => setChoice(r)}>
            <span data-autofocus={i === 0 ? "" : undefined}>{tr(r)}</span>
          </Choice>
        ))}
      </fieldset>
      <TextAreaField
        containerClassName="mt-3"
        label={other ? tr("Précisez") : tr("Précision (facultatif)")}
        required={other}
        value={extra}
        onChange={(e) => setExtra(e.target.value)}
        maxLength={160}
        rows={2}
        error={action.fieldErrors.reason}
      />
      <FormError message={action.formError && !action.fieldErrors.reason ? action.formError : null} className="mt-3" />
    </Dialog>
  );
}

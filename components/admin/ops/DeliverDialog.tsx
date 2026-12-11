"use client";

import { useT } from "@/lib/i18n/client";
import { useEffect, useState } from "react";
import { deliverOrder } from "@/app/actions/admin/orders";
import { Icon } from "@/components/ui/Icon";
import { Btn } from "@/components/admin/ui/Btn";
import { Dialog } from "@/components/admin/ui/Dialog";
import { FormError, TextAreaField } from "@/components/admin/ui/Fields";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";
import { cn } from "@/lib/cn";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;
const MIN_DIGITS = 3;
const MAX_DIGITS = 4;

/**
 * Numeric keypad for the customer's handover code (`deliverOrder`). 64 px keys, works with a physical
 * keyboard too. Server errors ("Code incorrect.", the rate-limit message) are shown as returned and the
 * digits are cleared so the courier can retype. `requireReason` is for an admin delivering on
 * behalf of the assigned courier (the server then requires a reason).
 */
export function DeliverDialog({
  open,
  orderId,
  label,
  requireReason,
  onClose,
  onDelivered,
}: {
  open: boolean;
  orderId: string;
  /** Short description of the delivery (neighbourhood), shown under the title. */
  label?: string;
  requireReason?: boolean;
  onClose: () => void;
  onDelivered: () => void;
}) {
  const tr = useT();
  const [code, setCode] = useState("");
  const [reason, setReason] = useState("");
  const action = useAdminAction();

  const submit = async () => {
    if (code.length < MIN_DIGITS || action.pending) return;
    const res = await action.run(
      () => deliverOrder({ id: orderId, handoverCode: code, ...(requireReason ? { overrideReason: reason } : {}) }),
      { done: "Livrée", refresh: false },
    );
    if (res.ok) onDelivered();
    else setCode("");
  };

  // Physical keyboard (laptop override, tablet with a keyboard). Ignored while typing in the reason field.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT")) return;
      if (/^\d$/.test(e.key)) setCode((c) => (c.length < MAX_DIGITS ? c + e.key : c));
      else if (e.key === "Backspace") setCode((c) => c.slice(0, -1));
      else if (e.key === "Enter" && t?.tagName !== "BUTTON") void submit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // `submit` closes over code/reason: re-bind when they change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, code, reason, action.pending]);

  const press = (d: string) => {
    action.clear();
    setCode((c) => (c.length < MAX_DIGITS ? c + d : c));
  };
  const keyClass =
    "grid h-16 place-items-center rounded-xl border border-outline-variant bg-surface-container-lowest text-headline-sm font-bold tabular text-on-surface touch-manipulation select-none " +
    "transition-[background-color,transform] duration-100 hover:bg-surface-container-low active:scale-95 active:bg-surface-container-high disabled:opacity-50";

  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={action.pending}
      title={tr("Livrer {orderId}", { orderId: orderId })}
      description={label ? tr("{label}. Demandez le code de remise au client.", { label: label }) : tr("Demandez le code de remise au client.")}
      size="sm"
      footer={
        <>
          <Btn variant="secondary" onClick={onClose} disabled={action.pending}>
            {tr("Annuler")}
          </Btn>
          <Btn variant="primary" icon="done_all" onClick={submit} loading={action.pending} disabled={code.length < MIN_DIGITS || (requireReason && reason.trim().length < 3)} className="min-h-12">
            {tr("Confirmer la livraison")}
          </Btn>
        </>
      }
    >
      <div className="flex flex-col items-center gap-4">
        <div role="group" aria-label={tr("Code saisi : {length} chiffre{v1}", { length: code.length, v1: code.length > 1 ? "s" : "" })} className="flex gap-2.5" data-testid="handover-display">
          {Array.from({ length: MAX_DIGITS }, (_, i) => (
            <span
              key={i}
              className={cn(
                "grid h-16 w-14 place-items-center rounded-xl border-2 text-headline-md font-bold tabular",
                i < code.length ? "border-primary-container bg-primary-fixed text-on-primary-fixed" : "border-outline-variant bg-surface-container-low text-outline",
                i === code.length && "border-primary-container",
              )}
            >
              {i < code.length ? code[i] : ""}
            </span>
          ))}
        </div>
        <p className="-mt-1 text-body-sm text-on-surface-variant">{tr("3 ou 4 chiffres")}</p>
        <FormError message={action.formError ?? action.fieldErrors.handoverCode} className="w-full" />

        <div className="grid w-full max-w-72 grid-cols-3 gap-2.5" role="group" aria-label={tr("Clavier numérique")}>
          {KEYS.map((k) => (
            <button key={k} type="button" className={keyClass} onClick={() => press(k)} disabled={action.pending}>
              {k}
            </button>
          ))}
          <span aria-hidden />
          <button type="button" className={keyClass} onClick={() => press("0")} disabled={action.pending}>
            0
          </button>
          <button
            type="button"
            aria-label={tr("Effacer le dernier chiffre")}
            className={keyClass}
            onClick={() => {
              action.clear();
              setCode((c) => c.slice(0, -1));
            }}
            disabled={action.pending || code.length === 0}
          >
            <Icon name="backspace" size={26} />
          </button>
        </div>

        {requireReason && (
          <TextAreaField
            containerClassName="w-full"
            label={tr("Motif de la remise à la place du livreur")}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={200}
            rows={2}
            error={action.fieldErrors.reason ?? action.fieldErrors.overrideReason}
            hint={tr("Conservé dans le journal de la commande.")}
          />
        )}
      </div>
    </Dialog>
  );
}

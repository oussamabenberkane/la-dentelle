"use client";

import { useT } from "@/lib/i18n/client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { IconBtn, Btn } from "./Btn";
import { FormError } from "./Fields";
import { cn } from "@/lib/cn";
import { useOnHide } from "@/lib/use-on-hide";

type Size = "sm" | "md" | "lg";
const WIDTH: Record<Size, string> = { sm: "md:max-w-sm", md: "md:max-w-lg", lg: "md:max-w-2xl" };

/**
 * Modal built on the native `<dialog>`: the browser traps focus, makes the page inert, closes on Escape
 * and returns focus to the trigger. Centred on desktop, a bottom sheet on phones (see `admin.css`).
 * Content is mounted only while open, so a reopened dialog starts from a clean state.
 * Mark the element that should receive focus first with `data-autofocus` (skipped for text fields on
 * touch screens so the keyboard does not pop over the dialog).
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  busy,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: Size;
  /** While true (a save is running) Escape and the backdrop do not close it. */
  busy?: boolean;
}) {
  const tr = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useOnHide(onClose);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      const target = d.querySelector<HTMLElement>("[data-autofocus]");
      if (target && (!coarse || target.tagName === "BUTTON")) target.focus();
      else d.focus();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  const requestClose = () => {
    if (!busy) onClose();
  };

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="adm-dialog"
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onClose={() => open && onClose()}
      onMouseDown={(e) => {
        if (e.target === ref.current) requestClose();
      }}
    >
      {open && (
        <div className={cn("flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-surface-container-lowest shadow-float md:max-h-[88dvh] md:w-[calc(100vw-3rem)] md:rounded-3xl", WIDTH[size])}>
          <span aria-hidden className="mx-auto mt-2 h-1 w-10 rounded-full bg-outline-variant md:hidden" />
          <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-2 md:pt-5">
            <div className="min-w-0 pt-1">
              <h2 id={titleId} className="adm-display text-headline-sm text-on-surface">
                {tr(title)}
              </h2>
              {description && <div className="mt-0.5 text-body-sm text-on-surface-variant">{description}</div>}
            </div>
            <IconBtn icon="close" label={tr("Fermer")} onClick={requestClose} disabled={busy} />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">{children}</div>
          {footer && <div className="flex flex-wrap items-center justify-end gap-2 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] max-sm:*:flex-1">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

/**
 * Confirmation for a destructive or irreversible action. The title names the object
 * ("Supprimer « Rechta » ?"), the confirm button repeats the verb, and Cancel has the initial focus.
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  tone = "danger",
  pending,
  error,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  tone?: "danger" | "primary";
  pending?: boolean;
  error?: string | null;
}) {
  const tr = useT();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      busy={pending}
      footer={
        <>
          <Btn variant="secondary" onClick={onClose} disabled={pending} data-autofocus>
            {tr("Annuler")}
          </Btn>
          <Btn variant={tone === "danger" ? "danger-solid" : "primary"} onClick={onConfirm} loading={pending}>
            {tr(confirmLabel)}
          </Btn>
        </>
      }
    >
      {description && <div className="text-body-md text-on-surface-variant">{description}</div>}
      <FormError message={error} className="mt-3" />
    </Dialog>
  );
}

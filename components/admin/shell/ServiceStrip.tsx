"use client";

import { useT } from "@/lib/i18n/client";
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { setManualOrderingOpen, setOrderingPaused } from "@/app/actions/admin/settings";
import { cn } from "@/lib/cn";
import type { OrderingStatusDTO } from "@/lib/contracts/settings";
import { formatTime } from "@/lib/format";
import { Btn } from "@/components/admin/ui/Btn";
import { Dialog } from "@/components/admin/ui/Dialog";
import { FormError, InputField } from "@/components/admin/ui/Fields";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";

/** State of the service as a label, a second line and an icon (never a colour alone). */
function describe(status: OrderingStatusDTO) {
  if (status.state === "open") {
    return { icon: "check_circle", title: "Ouvert", detail: status.closesAt ? `Ferme à ${formatTime(status.closesAt)}` : null };
  }
  if (status.state === "paused") {
    return { icon: "pause_circle", title: "Commandes en pause", detail: status.message };
  }
  return { icon: "schedule", title: "Fermé", detail: status.message };
}

/**
 * The memorable element of the admin: the live state of the service, in the sidebar head and the mobile
 * top bar, with the pause switch one tap away for the roles allowed to use it.
 */
export function ServiceStrip({ status, canPause, variant }: { status: OrderingStatusDTO; canPause: boolean; variant: "sidebar" | "rail" | "topbar" }) {
  const tr = useT();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const action = useAdminAction();
  const info = describe(status);
  const paused = status.state === "paused";
  const closed = status.state === "closed";
  const manuallyOpen = status.orderingOverride === "open" && !paused;
  const manualAction = closed ? true : manuallyOpen ? false : null;

  const submit = (nextPaused: boolean) =>
    action.run(() => setOrderingPaused({ paused: nextPaused, message: nextPaused ? message.trim() || null : null }), {
      done: nextPaused ? "Commandes mises en pause" : "Commandes reprises",
      onSuccess: () => setOpen(false),
    });

  const submitManual = (nextOpen: boolean) =>
    action.run(() => setManualOrderingOpen(nextOpen), {
      done: nextOpen ? "Commandes ouvertes" : "Commandes fermées",
      onSuccess: () => setOpen(false),
    });

  const openDialog = () => {
    action.clear();
    setMessage("");
    setOpen(true);
  };

  const dialog = (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      busy={action.pending}
      title={manualAction === true ? tr("Ouvrir les commandes ?") : manualAction === false ? tr("Fermer les commandes ?") : paused ? tr("Reprendre les commandes ?") : tr("Mettre les commandes en pause ?")}
      description={
        manualAction === true
          ? tr("Les clients pourront commander immédiatement, jusqu'à la prochaine fermeture prévue ou jusqu'à ce que vous fermiez les commandes.")
          : manualAction === false
            ? tr("Les clients ne pourront plus commander jusqu'à la prochaine ouverture prévue ou jusqu'à ce que vous rouvriez.")
            : paused ? tr("Les clients pourront de nouveau commander dans les horaires d'ouverture.") : tr("Les clients ne peuvent plus commander tant que la pause est active. Les commandes déjà reçues continuent.")
      }
      footer={
        <>
          <Btn variant="secondary" onClick={() => setOpen(false)} disabled={action.pending}>
            {tr("Annuler")}
          </Btn>
          <Btn variant="primary" icon={manualAction === true ? "play_arrow" : manualAction === false ? "block" : paused ? "play_arrow" : "pause"} loading={action.pending} onClick={() => manualAction === null ? submit(!paused) : submitManual(manualAction)} data-autofocus={paused || manualAction !== null ? "" : undefined}>
            {manualAction === true ? tr("Ouvrir") : manualAction === false ? tr("Fermer") : paused ? tr("Reprendre les commandes") : tr("Mettre en pause")}
          </Btn>
        </>
      }
    >
      <div className="mb-3 flex items-center gap-2 rounded-lg bg-surface-container-low px-3 py-2 text-body-sm">
        <Icon name={info.icon} size={20} className="text-primary" />
        <div className="min-w-0">
          <p className="font-bold text-on-surface">{tr(info.title)}</p>
          {info.detail && <p className="text-on-surface-variant">{tr(info.detail)}</p>}
        </div>
      </div>
      {manualAction === null && !paused && (
        <InputField
          label={tr("Message affiché aux clients")}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={200}
          placeholder={tr("Ex. Fort rush en cuisine, reprise dans 20 minutes.")}
          hint={tr("Facultatif. Sans message, le texte par défaut est utilisé.")}
          error={action.fieldErrors.message}
          data-autofocus=""
        />
      )}
      <FormError message={action.formError} className="mt-3" />
    </Dialog>
  );

  const label = canPause ? (manualAction === true ? tr("Ouvrir les commandes") : manualAction === false ? tr("Fermer les commandes") : tr("{title}. Gérer la pause des commandes", { title: info.title })) : tr(info.title);
  // The live dot: lime ring when taking orders, honey when paused, muted when closed. Always beside a word.
  const dot = cn("relative inline-block size-2.5 shrink-0 rounded-full", status.state === "open" ? "bg-primary-container ring-4 ring-(--adm-lime)" : paused ? "bg-secondary ring-4 ring-secondary-container" : "bg-outline ring-4 ring-surface-container-high");

  if (variant === "rail") {
    return (
      <>
        <button
          type="button"
          onClick={canPause ? openDialog : undefined}
          disabled={!canPause}
          aria-label={label}
          className="adm-has-tip relative grid size-11 place-items-center rounded-2xl bg-surface-container-lowest transition-colors enabled:hover:bg-surface-container-low"
        >
          <span aria-hidden className={dot} />
          <span aria-hidden className="adm-tip">
            {tr(info.title)}
          </span>
        </button>
        {canPause && dialog}
      </>
    );
  }

  if (variant === "topbar") {
    return (
      <>
        <button
          type="button"
          onClick={canPause ? openDialog : undefined}
          disabled={!canPause}
          className={cn(
            "inline-flex min-h-9 max-w-full items-center gap-2 rounded-full border ps-3 pe-3.5 text-label-md font-semibold transition-colors",
            paused ? "border-secondary-fixed-dim bg-secondary-container text-on-secondary-fixed" : "border-outline-variant bg-surface-container-lowest text-on-surface enabled:hover:bg-surface-container-low",
          )}
          aria-label={label}
        >
          <span aria-hidden className={cn(dot, "size-2 ring-[3px]")} />
          <span className="truncate">{tr(info.title)}</span>
        </button>
        {canPause && dialog}
      </>
    );
  }

  return (
    <div className="rounded-2xl bg-surface-container-lowest p-3 shadow-card">
      <div className="flex items-center gap-3 px-0.5">
        <span aria-hidden className={dot} />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-label-lg font-semibold text-on-surface">{tr(info.title)}</p>
          {info.detail && <p className="mt-0.5 line-clamp-2 text-body-sm text-on-surface-variant">{tr(info.detail)}</p>}
        </div>
      </div>
      {canPause && (
        <Btn size="sm" variant="secondary" icon={manualAction === true ? "play_arrow" : manualAction === false ? "block" : paused ? "play_arrow" : "pause"} onClick={openDialog} className="mt-3 w-full">
          {manualAction === true ? tr("Ouvrir") : manualAction === false ? tr("Fermer") : paused ? tr("Reprendre les commandes") : tr("Mettre en pause")}
        </Btn>
      )}
      {canPause && dialog}
    </div>
  );
}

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

  if (variant === "rail") {
    const label = canPause ? (manualAction === true ? tr("Ouvrir les commandes") : manualAction === false ? tr("Fermer les commandes") : tr("{title}. Gérer la pause des commandes", { title: info.title })) : tr(info.title);
    return (
      <>
        <button
          type="button"
          onClick={canPause ? openDialog : undefined}
          disabled={!canPause}
          aria-label={label}
          className="adm-has-tip relative grid size-10 place-items-center rounded-xl bg-primary-container/70 text-inverse-primary hover:bg-primary-container"
        >
          <Icon name={info.icon} size={22} className={paused ? "text-secondary-container" : ""} />
          <span role="tooltip" className="adm-tip absolute start-[calc(100%+0.5rem)] top-1/2 -translate-y-1/2 rounded-md bg-inverse-surface px-2 py-1 text-body-sm whitespace-nowrap text-inverse-on-surface shadow-float">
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
            "inline-flex min-h-(--adm-ctl-h-sm) max-w-full items-center gap-1.5 rounded-full border px-2.5 text-label-md font-bold",
            paused ? "border-secondary bg-secondary-container text-on-secondary-fixed" : "border-outline-variant bg-surface-container-lowest text-on-surface",
          )}
          aria-label={canPause ? manualAction === true ? tr("Ouvrir les commandes") : manualAction === false ? tr("Fermer les commandes") : tr("{title}. Gérer la pause des commandes", { title: info.title }) : tr(info.title)}
        >
          <Icon name={info.icon} size={16} className={paused ? "" : "text-primary"} />
          <span className="truncate">{tr(info.title)}</span>
        </button>
        {canPause && dialog}
      </>
    );
  }

  return (
    <div className="rounded-xl bg-primary-container/70 p-3">
      <div className="flex items-start gap-2.5">
        <Icon name={info.icon} size={22} className={paused ? "text-secondary-container" : "text-inverse-primary"} />
        <div className="min-w-0 flex-1">
          <p className="text-label-lg font-bold text-on-primary">{tr(info.title)}</p>
          {info.detail && <p className="text-body-sm text-on-primary-container">{tr(info.detail)}</p>}
        </div>
      </div>
      {canPause && (
        <Btn size="sm" variant="secondary" icon={manualAction === true ? "play_arrow" : manualAction === false ? "block" : paused ? "play_arrow" : "pause"} onClick={openDialog} className="mt-2.5 w-full">
          {manualAction === true ? tr("Ouvrir") : manualAction === false ? tr("Fermer") : paused ? tr("Reprendre les commandes") : tr("Mettre en pause")}
        </Btn>
      )}
      {canPause && dialog}
    </div>
  );
}

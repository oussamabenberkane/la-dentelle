"use client";

import Link from "next/link";

import { useT } from "@/lib/i18n/client";
import { useState } from "react";
import { acceptOrder, advanceOrder, assignCourier, cancelOrder, pickUpOrder, refuseOrder } from "@/app/actions/admin/orders";
import { Btn } from "@/components/admin/ui/Btn";
import { ConfirmDialog, Dialog } from "@/components/admin/ui/Dialog";
import { FormError, NumberField, TextAreaField } from "@/components/admin/ui/Fields";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";
import { cn } from "@/lib/cn";
import type { OrderStatus, StaffRole } from "@/lib/contracts/enums";
import { canAssignCourier, isTerminalStatus } from "@/lib/contracts/order-status";
import type { Permission } from "@/lib/contracts/permissions";
import { formatTime } from "@/lib/format";
import type { AssignableCourierDTO } from "@/lib/server/orders/admin-queries";
import { CANCEL_REASONS, ETA_DEFAULT, ETA_MAX, ETA_MIN, ETA_PRESETS, OTHER_REASON, REFUSAL_REASONS } from "./constants";
import { DeliverDialog } from "./DeliverDialog";
import { useNow } from "./use-now";

export interface OpsViewer {
  role: StaffRole;
  staffId: string;
  permissions: readonly Permission[];
}

export interface ActionableOrder {
  id: string;
  status: OrderStatus;
  courier: { id: string; displayName: string } | null;
  area: string;
}

type Dlg = "accept" | "refuse" | "cancel" | "assign" | "pickup" | "deliver" | null;

/** Big, glove-friendly row for a radio choice. */
export function Choice({ checked, onChange, name, children, hint }: { checked: boolean; onChange: () => void; name: string; children: React.ReactNode; hint?: string }) {
  return (
    <label
      className={cn(
        "flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2 touch-manipulation transition-colors",
        checked ? "border-primary-container bg-primary-fixed" : "border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low",
      )}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="size-5 shrink-0 accent-primary-container" />
      <span className="min-w-0 flex-1 text-label-lg font-bold text-on-surface">{children}</span>
      {hint && <span className="shrink-0 text-body-sm text-on-surface-variant">{hint}</span>}
    </label>
  );
}

// ------------------------------------------------------------------ accept

function AcceptDialog({ open, order, onClose, onDone }: { open: boolean; order: ActionableOrder; onClose: () => void; onDone: () => void }) {
  const tr = useT();
  const [preset, setPreset] = useState<number | null>(ETA_DEFAULT);
  const [custom, setCustom] = useState<number | null>(null);
  const action = useAdminAction();
  const now = useNow(15_000);
  const eta = custom ?? preset;
  const valid = eta !== null && eta >= ETA_MIN && eta <= ETA_MAX;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={action.pending}
      title={tr("Accepter {id}", { id: order.id })}
      description={tr("Livraison à {v0}. Le client reçoit ce délai.", { v0: order.area || "l'adresse du client" })}
      size="sm"
      footer={
        <>
          <Btn variant="secondary" onClick={onClose} disabled={action.pending}>
            {tr("Annuler")}
          </Btn>
          <Btn
            variant="primary"
            icon="check"
            className="min-h-12"
            loading={action.pending}
            disabled={!valid}
            onClick={async () => {
              if (eta === null) return;
              const res = await action.run(() => acceptOrder({ id: order.id, etaMinutes: eta }), { done: "Acceptée", refresh: false });
              if (res.ok) onDone();
            }}
          >
            {tr("Accepter")}
          </Btn>
        </>
      }
    >
      <fieldset>
        <legend className="mb-2 text-label-lg font-bold text-on-surface">{tr("Délai de livraison")}</legend>
        <div className="grid grid-cols-4 gap-2">
          {ETA_PRESETS.map((m) => (
            <label
              key={m}
              className={cn(
                "grid min-h-14 cursor-pointer place-items-center rounded-xl border text-center touch-manipulation transition-colors",
                custom === null && preset === m ? "border-primary-container bg-primary-container text-on-primary" : "border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low",
              )}
            >
              <input
                type="radio"
                name="eta"
                className="sr-only"
                checked={custom === null && preset === m}
                onChange={() => {
                  setPreset(m);
                  setCustom(null);
                }}
                data-autofocus={m === ETA_DEFAULT ? "" : undefined}
              />
              <span className="text-headline-sm font-bold tabular leading-none">{m}</span>
              <span className="text-label-md">{tr("min")}</span>
            </label>
          ))}
        </div>
        <NumberField
          containerClassName="mt-3"
          label={tr("Autre délai")}
          suffix={tr("min")}
          min={ETA_MIN}
          max={ETA_MAX}
          value={custom}
          onChange={setCustom}
          error={action.fieldErrors.etaMinutes}
          hint={tr("Entre {ETA_MIN} et {ETA_MAX} minutes. Remplace le choix ci-dessus.", { ETA_MIN: ETA_MIN, ETA_MAX: ETA_MAX })}
        />
      </fieldset>
      {valid && now > 0 && (
        <p className="mt-3 rounded-lg bg-surface-container-low px-3 py-2 text-body-sm text-on-surface">
          {tr("Livraison prévue vers")}{" "}<strong className="tabular">{formatTime(now + eta * 60_000)}</strong>.
        </p>
      )}
      <FormError message={action.formError && !action.fieldErrors.etaMinutes ? action.formError : null} className="mt-3" />
    </Dialog>
  );
}

// ------------------------------------------------------------------ refuse / cancel (reason)

function ReasonDialog({
  open,
  order,
  mode,
  onClose,
  onDone,
}: {
  open: boolean;
  order: ActionableOrder;
  mode: "refuse" | "cancel";
  onClose: () => void;
  onDone: () => void;
}) {
  const tr = useT();
  const presets = mode === "refuse" ? REFUSAL_REASONS : CANCEL_REASONS;
  const [choice, setChoice] = useState<string>(presets[0]);
  const [extra, setExtra] = useState("");
  const action = useAdminAction();
  const other = choice === OTHER_REASON;
  const text = extra.trim();
  const reason = other ? text : text ? `${choice} : ${text}` : choice;
  const valid = reason.length >= 3 && reason.length <= 200;
  const refuse = mode === "refuse";

  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={action.pending}
      title={refuse ? tr("Refuser {id}", { id: order.id }) : tr("Annuler {id}", { id: order.id })}
      description={refuse ? tr("Le client est prévenu avec ce motif.") : tr("Action définitive. Le client est prévenu avec ce motif.")}
      footer={
        <>
          <Btn variant="secondary" onClick={onClose} disabled={action.pending}>
            {refuse ? tr("Garder en attente") : tr("Retour")}
          </Btn>
          <Btn
            variant="danger-solid"
            icon={refuse ? "block" : "cancel"}
            className="min-h-12"
            loading={action.pending}
            disabled={!valid}
            onClick={async () => {
              const res = await action.run(() => (refuse ? refuseOrder({ id: order.id, reason }) : cancelOrder({ id: order.id, reason })), {
                done: refuse ? "Refusée" : "Annulée",
                refresh: false,
              });
              if (res.ok) onDone();
            }}
          >
            {refuse ? tr("Refuser la commande") : tr("Annuler la commande")}
          </Btn>
        </>
      }
    >
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-label-lg font-bold text-on-surface">{tr("Motif")}</legend>
        {[...presets, OTHER_REASON].map((r, i) => (
          <Choice key={r} name="reason" checked={choice === r} onChange={() => setChoice(r)}>
            <span data-autofocus={i === 0 ? "" : undefined}>{r}</span>
          </Choice>
        ))}
      </fieldset>
      <TextAreaField
        containerClassName="mt-3"
        label={other ? tr("Précisez le motif") : tr("Précision (facultatif)")}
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

// ------------------------------------------------------------------ assign

function AssignDialog({ open, order, couriers, canManageTeam, onClose, onDone }: { open: boolean; order: ActionableOrder; couriers: readonly AssignableCourierDTO[]; canManageTeam: boolean; onClose: () => void; onDone: (courier: { id: string; displayName: string } | null) => void }) {
  const tr = useT();
  const [picked, setPicked] = useState<string | null>(order.courier?.id ?? null);
  const action = useAdminAction();
  const unchanged = picked === (order.courier?.id ?? null);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={action.pending}
      title={tr("Livreur pour {id}", { id: order.id })}
      description={tr("Possible tant que la commande n'est pas partie en livraison.")}
      size="sm"
      footer={
        <>
          <Btn variant="secondary" onClick={onClose} disabled={action.pending}>
            {tr("Annuler")}
          </Btn>
          <Btn
            variant="primary"
            className="min-h-12"
            loading={action.pending}
            disabled={unchanged}
            icon="two_wheeler"
            onClick={async () => {
              const res = await action.run(() => assignCourier({ id: order.id, courierStaffId: picked }), { done: picked ? "Livreur assigné" : "Livreur retiré", refresh: false });
              if (res.ok) onDone(picked ? { id: picked, displayName: couriers.find((c) => c.id === picked)?.displayName ?? "" } : null);
            }}
          >
            {picked ? tr("Assigner") : tr("Retirer le livreur")}
          </Btn>
        </>
      }
    >
      {couriers.length === 0 ? (
        <p className="rounded-lg bg-secondary-container px-3 py-2.5 text-body-sm text-on-secondary-fixed">
          {tr("Aucun livreur actif.")}{" "}
          {canManageTeam ? (
            <Link href="/admin/equipe" className="font-bold underline">
              {tr("Ajoutez un livreur dans Équipe")}
            </Link>
          ) : (
            tr("Demandez à un administrateur d'ajouter un livreur dans Équipe.")
          )}
        </p>
      ) : (
        <fieldset className="grid gap-2">
          <legend className="sr-only">{tr("Livreurs actifs")}</legend>
          {[...couriers].sort((a, b) => Number(b.available) - Number(a.available)).map((c, i) => (
            <Choice key={c.id} name="courier" checked={picked === c.id} onChange={() => setPicked(c.id)} hint={!c.available ? tr("Hors service") : c.activeOrders ? tr("{activeOrders} en cours", { activeOrders: c.activeOrders }) : tr("Libre")}>
              <span data-autofocus={i === 0 ? "" : undefined}>{c.displayName}</span>
              {c.vehicle && <span className="block text-body-sm font-normal text-on-surface-variant">{c.vehicle}</span>}
            </Choice>
          ))}
          {order.courier && (
            <Choice name="courier" checked={picked === null} onChange={() => setPicked(null)}>
              {tr("Aucun livreur")}
            </Choice>
          )}
        </fieldset>
      )}
      <FormError message={action.formError} className="mt-3" />
    </Dialog>
  );
}

// ------------------------------------------------------------------ the action set of one order

/**
 * The actions a viewer may take on one order, as buttons plus the dialogs they open. Only transitions
 * allowed for the status AND the role are rendered (the server re-checks each of them).
 * `onChanged` runs after a successful action: the board refetches the feed, the detail page refreshes.
 * `detail` adds the admin overrides (pick-up and delivery on behalf of the courier).
 */
export function OrderActions({
  order,
  viewer,
  couriers,
  detail,
  onChanged,
  onSettled,
  bar,
  className,
  children,
}: {
  order: ActionableOrder;
  viewer: OpsViewer;
  couriers: readonly AssignableCourierDTO[];
  detail?: boolean;
  onChanged: (id: string, patch?: { status?: OrderStatus; courier?: { id: string; displayName: string } | null }) => void;
  /** The staff member decided on this order (accept/refuse/cancel): stop its alert. */
  onSettled?: (id: string) => void;
  /**
   * Footer bar of the board's panel: "Annuler" comes first on the same row as the main action (as in the
   * reference), and is left out while the order is pending (refusing is the way to say no there).
   */
  bar?: boolean;
  className?: string;
  /** Rendered in the last row, next to "Annuler" (the card puts its detail link there). */
  children?: React.ReactNode;
}) {
  const tr = useT();
  const [dlg, setDlg] = useState<Dlg>(null);
  const [gen, setGen] = useState(0);
  // Dialogs stay mounted (the kit closes them through `open`); `gen` changes while they are CLOSED, so the
  // next opening starts from clean state without remounting an open dialog.
  const openDlg = (d: Exclude<Dlg, null>) => setDlg(d);
  const [busy, setBusy] = useState<string | null>(null);
  const action = useAdminAction();
  const can = (p: Permission) => viewer.permissions.includes(p);
  const s = order.status;
  const close = () => {
    if (dlg === null) return; // already closed (the kit also calls onClose when a closed dialog unmounts)
    setDlg(null);
    // after the dialog has closed (focus is back on its trigger), so the next opening starts clean
    setTimeout(() => setGen((g) => g + 1), 300);
  };
  const big = "min-h-12";

  const advance = async (to: "preparation" | "prete", done: string) => {
    setBusy(to);
    const res = await action.run(() => advanceOrder({ id: order.id, to }), { done, refresh: false, quiet: true });
    setBusy(null);
    if (res.ok) onChanged(order.id, { status: res.data.status });
  };

  const isOverrideRole = viewer.role === "admin";
  const isAssignedToMe = order.courier?.id === viewer.staffId;
  // A pending order is a yes/no decision first: assigning waits for the acceptance (the detail page allows it earlier).
  const assignable = canAssignCourier(s) && can("orders:assign") && (detail || s !== "en_attente");
  const cancellable = !isTerminalStatus(s) && can("orders:cancel") && !(bar && s === "en_attente" && can("orders:accept"));

  const nothing =
    !(s === "en_attente" && can("orders:accept")) &&
    !((s === "confirmee" || s === "preparation") && can("orders:kitchen")) &&
    !assignable &&
    !cancellable &&
    !(detail && isOverrideRole && can("deliveries:own") && (s === "prete" || s === "en_route"));
  if (nothing && !children) return null;

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {s === "en_attente" && can("orders:accept") && (
        <>
          <Btn variant="primary" icon="check" className={cn(big, "flex-1")} onClick={() => openDlg("accept")}>
            {tr("Accepter")}
          </Btn>
          <Btn variant="danger" icon="block" className={cn(big, "flex-1")} onClick={() => openDlg("refuse")}>
            {tr("Refuser")}
          </Btn>
        </>
      )}
      {s === "confirmee" && can("orders:kitchen") && (
        <Btn variant="primary" icon="skillet" className={cn(big, "flex-1")} loading={busy === "preparation"} disabled={action.pending} onClick={() => advance("preparation", "Préparation lancée")}>
          {tr("Lancer la préparation")}
        </Btn>
      )}
      {s === "preparation" && can("orders:kitchen") && (
        <Btn variant="primary" icon="room_service" className={cn(big, "flex-1")} loading={busy === "prete"} disabled={action.pending} onClick={() => advance("prete", "Commande prête")}>
          {tr("Marquer comme prête")}
        </Btn>
      )}
      {assignable && (
        <Btn variant={s === "prete" && !order.courier ? "primary" : "secondary"} icon="two_wheeler" className={cn(big, s === "prete" && !order.courier && "flex-1")} onClick={() => openDlg("assign")}>
          {order.courier ? tr("Changer de livreur") : tr("Assigner un livreur")}
        </Btn>
      )}
      {detail && isOverrideRole && can("deliveries:own") && s === "prete" && (
        <Btn variant="secondary" icon="local_shipping" className={big} onClick={() => openDlg("pickup")}>
          {tr("Partir en livraison")}
        </Btn>
      )}
      {detail && isOverrideRole && can("deliveries:own") && s === "en_route" && (
        <Btn variant="primary" icon="done_all" className={cn(big, "flex-1")} onClick={() => openDlg("deliver")}>
          {tr("Confirmer la livraison")}
        </Btn>
      )}
      {bar && cancellable && (
        <Btn variant="danger" icon="cancel" className={cn(big, "order-first flex-1")} onClick={() => openDlg("cancel")}>
          {tr("Annuler")}
        </Btn>
      )}
      {!bar && (cancellable || children) && (
        <div className="flex w-full items-center justify-between gap-2">
          <div>{children}</div>
          {cancellable && (
            <Btn variant="danger" size="sm" icon="cancel" className="pointer-coarse:min-h-11" onClick={() => openDlg("cancel")}>
              {tr("Annuler")}
            </Btn>
          )}
        </div>
      )}
      {action.formError && !dlg && <FormError message={action.formError} className="w-full" />}

      <AcceptDialog
        key={`a${gen}`}
        open={dlg === "accept"}
        order={order}
        onClose={close}
        onDone={() => {
          close();
          onSettled?.(order.id);
          onChanged(order.id, { status: "confirmee" });
        }}
      />
      <ReasonDialog
        key={`r${gen}`}
        open={dlg === "refuse" || dlg === "cancel"}
        order={order}
        mode={dlg === "cancel" ? "cancel" : "refuse"}
        onClose={close}
        onDone={() => {
          const refused = dlg !== "cancel";
          close();
          onSettled?.(order.id);
          onChanged(order.id, { status: refused ? "refusee" : "annulee" });
        }}
      />
      <AssignDialog
        key={`s${gen}`}
        open={dlg === "assign"}
        order={order}
        couriers={couriers}
        canManageTeam={can("staff:manage")}
        onClose={close}
        onDone={(courier) => {
          close();
          onChanged(order.id, { courier });
        }}
      />
      <ConfirmDialog
        open={dlg === "pickup"}
        tone="primary"
        title={tr("Partir en livraison avec {id} ?", { id: order.id })}
        description={isAssignedToMe ? tr("Le suivi du client passe en « En livraison ».") : tr("Vous le faites à la place du livreur assigné. Le suivi du client passe en « En livraison ».")}
        confirmLabel={tr("Partir en livraison")}
        pending={action.pending}
        error={action.formError}
        onClose={close}
        onConfirm={async () => {
          const res = await action.run(() => pickUpOrder({ id: order.id }), { done: "En livraison", refresh: false });
          if (res.ok) {
            close();
            onChanged(order.id, { status: "en_route" });
          }
        }}
      />
      <DeliverDialog
        key={`d${gen}`}
        open={dlg === "deliver"}
        orderId={order.id}
        label={order.area}
        requireReason={!isAssignedToMe}
        onClose={close}
        onDelivered={() => {
          close();
          onChanged(order.id, { status: "livree" });
        }}
      />
    </div>
  );
}

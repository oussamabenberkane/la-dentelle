"use client";

import { useT } from "@/lib/i18n/client";
import { useState } from "react";
import { setProductAvailability } from "@/app/actions/admin/catalogue";
import { toast } from "@/components/ui/Toast";
import type { ProductAvailability } from "@/lib/contracts/enums";
import { Badge } from "@/components/admin/ui/StatusBadge";
import { Switch } from "@/components/admin/ui/Switch";
import { useAdminAction } from "@/components/admin/ui/use-admin-action";

/**
 * "Disponible / Épuisé aujourd'hui" quick switch. Optimistic: it flips at once and goes back, with an error
 * toast, if the server refuses. A hidden product shows a badge instead (hiding is an editor decision).
 */
export function AvailabilityToggle({ id, name, availability, canEditHidden }: { id: string; name: string; availability: ProductAvailability; canEditHidden?: boolean }) {
  const tr = useT();
  // Optimistic value; follows the server value again whenever the prop changes.
  const [state, setState] = useState({ base: availability, value: availability });
  if (state.base !== availability) setState({ base: availability, value: availability });
  const value = state.value;
  const setValue = (v: ProductAvailability) => setState((s) => ({ ...s, value: v }));
  const action = useAdminAction();

  if (value === "hidden" && !canEditHidden) {
    return (
      <Badge icon="visibility_off" tone="neutral">
        {tr("Masqué")}
      </Badge>
    );
  }
  const on = value === "available";
  return (
    <div className="flex items-center gap-2.5">
      <Switch
        checked={on}
        pending={action.pending}
        aria-label={tr("{name} : {v1}. Changer", { name: name, v1: on ? "disponible" : "épuisé aujourd'hui" })}
        onChange={(next) => {
          const to: ProductAvailability = next ? "available" : "sold_out_today";
          const previous = value;
          setValue(to);
          void action
            .run(() => setProductAvailability({ id, availability: to }), { quiet: true, refresh: false })
            .then((r) => {
              if (r.ok) toast({ title: next ? `${name} : disponible` : `${name} : épuisé aujourd'hui`, duration: 2200 });
              else {
                setValue(previous);
                toast({ title: r.message, tone: "error" });
              }
            });
        }}
      />
      <span className={on ? "text-body-sm font-bold text-primary" : "text-body-sm font-bold text-secondary"} aria-hidden>
        {on ? tr("Disponible") : tr("Épuisé")}
      </span>
    </div>
  );
}

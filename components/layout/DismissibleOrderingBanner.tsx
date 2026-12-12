"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";

export function DismissibleOrderingBanner({ message, icon, closeLabel }: { message: string; icon: "pause_circle" | "schedule"; closeLabel: string }) {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;

  return (
    <div role="status" className="ordering-banner sticky top-0 z-[60] w-full border-b border-outline-variant/30 bg-surface-container-high">
      <div className="mx-auto flex max-w-[1200px] items-center gap-2 px-4 py-2 text-body-sm font-semibold text-on-surface md:px-6">
        <Icon name={icon} size={18} className="shrink-0 text-secondary" />
        <span className="min-w-0 flex-1 text-center">{message}</span>
        <button type="button" onClick={() => setVisible(false)} aria-label={closeLabel} className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          <Icon name="close" size={18} />
        </button>
      </div>
    </div>
  );
}

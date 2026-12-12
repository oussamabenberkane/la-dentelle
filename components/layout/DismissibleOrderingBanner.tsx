"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";

export function DismissibleOrderingBanner({ message, icon, closeLabel }: { message: string; icon: "pause_circle" | "schedule"; closeLabel: string }) {
  const [visible, setVisible] = useState(true);
  const banner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!visible || !banner.current) {
      document.documentElement.style.setProperty("--ordering-banner-height", "0px");
      return;
    }
    const element = banner.current;
    const update = () => document.documentElement.style.setProperty("--ordering-banner-height", `${element.getBoundingClientRect().height}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      observer.disconnect();
      document.documentElement.style.setProperty("--ordering-banner-height", "0px");
    };
  }, [visible]);
  if (!visible) return null;

  return (
    <div ref={banner} role="status" className="ordering-banner w-full bg-[#fbf0dc] px-[clamp(14px,3vw,40px)] text-[#fbf0dc]">
      <div className="mx-auto grid max-w-[1320px] grid-cols-[32px_minmax(0,1fr)_32px] items-center gap-2 rounded-lg bg-[#437868] px-2 py-1 text-body-sm font-semibold sm:px-3">
        <Icon name={icon} size={18} className="justify-self-center text-[#fbf0dc]" />
        <span className="min-w-0 text-center">{message}</span>
        <button type="button" onClick={() => setVisible(false)} aria-label={closeLabel} className="grid size-8 place-items-center rounded-full hover:bg-[#fbf0dc]/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbf0dc]">
          <Icon name="close" size={18} />
        </button>
      </div>
    </div>
  );
}

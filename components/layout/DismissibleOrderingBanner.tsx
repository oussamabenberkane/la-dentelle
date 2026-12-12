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
    <div ref={banner} role="status" className="ordering-banner w-full border-b border-[#c1d2c6] bg-[#dbe5dc] text-[#1d3530]">
      <div className="mx-auto grid max-w-[1320px] grid-cols-[32px_minmax(0,1fr)_32px] items-center gap-2 px-4 py-2 text-body-sm font-semibold md:px-10">
        <Icon name={icon} size={18} className="justify-self-center text-[#365e55]" />
        <span className="min-w-0 text-center">{message}</span>
        <button type="button" onClick={() => setVisible(false)} aria-label={closeLabel} className="grid size-8 place-items-center rounded-full hover:bg-[#c1d2c6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d3530]">
          <Icon name="close" size={18} />
        </button>
      </div>
    </div>
  );
}

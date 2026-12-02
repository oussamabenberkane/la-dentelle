"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";

export interface CategoryBarItem {
  id: string;
  label: string;
  icon?: string;
}

/** Sticky anchor pills with scroll-spy (home-page-desktop category bar). Items follow the editable home sections. */
export function CategoryBar({ items }: { items: CategoryBarItem[] }) {
  const all: CategoryBarItem[] = [{ id: "tous", label: "Toute la carte" }, ...items];
  const [active, setActive] = useState("tous");
  const ids = items.map((i) => i.id).join("|");

  useEffect(() => {
    const sections = ids
      .split("|")
      .filter(Boolean)
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => !!el);
    const onScroll = () => {
      const y = 180; // below header + bar
      let current = "tous";
      for (const s of sections) if (s.getBoundingClientRect().top <= y) current = s.id;
      setActive(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [ids]);

  return (
    <div id="carte" className="sticky top-20 z-40 mt-10 border-b border-outline-variant/60 bg-surface/95 backdrop-blur-md">
      <nav aria-label="Rubriques de la carte" className="mx-auto max-w-7xl px-6 lg:px-8">
        <div className="no-scrollbar flex items-center gap-8 overflow-x-auto">
          {all.map((item) => {
            const isActive = active === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                aria-current={isActive ? "true" : undefined}
                className={cn(
                  "relative flex h-14 items-center gap-1.5 whitespace-nowrap text-label-lg transition-colors",
                  isActive ? "text-on-surface" : "text-on-surface-variant hover:text-on-surface",
                )}
              >
                {item.icon && <Icon name={item.icon} size={18} className={isActive ? "text-primary" : "text-outline"} />}
                <span>{item.label}</span>
                {isActive && (
                  <motion.span
                    layoutId="home-cat"
                    className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-primary"
                    transition={{ type: "spring", stiffness: 420, damping: 36 }}
                  />
                )}
              </a>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

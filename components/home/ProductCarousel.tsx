"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ProductDTO } from "@/lib/contracts/catalogue";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/client";
import { Icon } from "@/components/ui/Icon";
import { FeatureCard } from "@/components/product/ProductCard";

const arrow =
  "grid size-10 place-items-center rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface transition-colors hover:border-outline hover:bg-surface-container-low disabled:cursor-default disabled:opacity-40 disabled:hover:border-outline-variant disabled:hover:bg-surface-container-lowest";

/**
 * Home section row: native scroll-snap (swipe / trackpad), arrows in the section header and page dots under the
 * row. 3 cards per page on tablets, 4 on desktop, the next card peeking. Arrows disable at the ends; no autoplay.
 */
export function ProductCarousel({ products, label, header, priority }: { products: ProductDTO[]; label: string; header: React.ReactNode; priority?: boolean }) {
  const t = useT();
  const track = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(0);
  const [edges, setEdges] = useState({ start: true, end: true });

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const x = Math.abs(el.scrollLeft); // negative in RTL
    const n = max > 4 ? Math.ceil(el.scrollWidth / el.clientWidth - 0.05) : 1;
    setPages(n);
    setPage(max > 4 ? Math.round((x / max) * (n - 1)) : 0);
    setEdges({ start: x <= 4, end: x >= max - 4 });
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.addEventListener("scroll", measure, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [measure]);

  const rtl = () => !!track.current && getComputedStyle(track.current).direction === "rtl";
  const scrollByPage = (dir: 1 | -1) => {
    const el = track.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * (rtl() ? -1 : 1), behavior: "smooth" });
  };
  const goTo = (i: number) => {
    const el = track.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const x = pages > 1 ? (i / (pages - 1)) * max : 0;
    el.scrollTo({ left: rtl() ? -x : x, behavior: "smooth" });
  };

  const scrollable = pages > 1;

  return (
    <div role="region" aria-roledescription="carousel" aria-label={label}>
      <div className="mb-7 flex items-end justify-between gap-8 border-b border-outline-variant/60 pb-5">
        {header}
        {scrollable && (
          <div className="flex shrink-0 items-center gap-2 pb-0.5">
            <button type="button" className={arrow} onClick={() => scrollByPage(-1)} disabled={edges.start} aria-label={t("Plats précédents")}>
              <Icon name="chevron_left" size={22} className="icon-directional" />
            </button>
            <button type="button" className={arrow} onClick={() => scrollByPage(1)} disabled={edges.end} aria-label={t("Plats suivants")}>
              <Icon name="chevron_right" size={22} className="icon-directional" />
            </button>
          </div>
        )}
      </div>
      <div
        ref={track}
        className="no-scrollbar -mx-2 -my-3 flex snap-x snap-mandatory scroll-px-2 gap-6 overflow-x-auto overscroll-x-contain px-2 py-3"
      >
        {products.map((p, i) => (
          <div key={`${p.slug}-${i}`} className="w-[calc((100%-3rem)/3)] shrink-0 snap-start lg:w-[calc((100%-4.5rem)/4)]">
            <FeatureCard product={p} priority={priority && i < 2} />
          </div>
        ))}
      </div>
      {scrollable && (
        <div className="mt-5 flex justify-center gap-1" aria-hidden>
          {Array.from({ length: pages }).map((_, i) => (
            <button key={i} type="button" tabIndex={-1} onClick={() => goTo(i)} className="grid h-8 w-6 place-items-center">
              <span className={cn("block h-1.5 w-1.5 rounded-full transition-[transform,background-color] duration-300", i === page ? "scale-[1.35] bg-primary" : "bg-outline-variant")} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

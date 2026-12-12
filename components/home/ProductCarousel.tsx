"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ProductDTO } from "@/lib/contracts/catalogue";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/client";
import { Icon } from "@/components/ui/Icon";
import { CompactCard, FeatureCard } from "@/components/product/ProductCard";

const arrow =
  "grid place-items-center rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface transition-colors hover:border-outline hover:bg-surface-container-low disabled:cursor-default disabled:opacity-40 disabled:hover:border-outline-variant disabled:hover:bg-surface-container-lowest";

/**
 * Home section row: native scroll-snap (swipe / trackpad), arrows in the section header and page dots under the
 * row. 3 cards per page on tablets, 4 on desktop, the next card peeking. Arrows disable at the ends; no autoplay.
 */
/** `compact`: phones and small tablets (2 cards per view, 3 from 500 px, small cards). */
export function ProductCarousel({ products, label, header, priority, compact }: { products: ProductDTO[]; label: string; header: React.ReactNode; priority?: boolean; compact?: boolean }) {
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
      <div className={compact ? "mb-3 flex items-end justify-between gap-2" : "mb-7 flex items-end justify-between gap-8 border-b border-outline-variant/60 pb-5"}>
        {header}
        {scrollable && (
          <div className={cn("flex shrink-0 items-center pb-0.5", compact ? "gap-1.5" : "gap-2")}>
            <button type="button" className={cn(arrow, compact ? "size-9" : "size-10")} onClick={() => scrollByPage(-1)} disabled={edges.start} aria-label={t("Plats précédents")}>
              <Icon name="chevron_left" size={compact ? 20 : 22} className="icon-directional" />
            </button>
            <button type="button" className={cn(arrow, compact ? "size-9" : "size-10")} onClick={() => scrollByPage(1)} disabled={edges.end} aria-label={t("Plats suivants")}>
              <Icon name="chevron_right" size={compact ? 20 : 22} className="icon-directional" />
            </button>
          </div>
        )}
      </div>
      <div
        ref={track}
        className={cn("no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain", compact ? "-mx-4 scroll-px-4 gap-2 px-4 py-1 xs:-mx-margin xs:scroll-px-margin xs:px-margin" : "-mx-2 -my-3 scroll-px-2 gap-6 px-2 py-3")}
      >
        {products.map((p, i) => (
          <div
            key={`${p.slug}-${i}`}
            className={cn("flex shrink-0 snap-start", compact ? "w-[calc((100%-0.5rem)/2.15)] min-[500px]:w-[calc((100%-1rem)/3.15)]" : "w-[calc((100%-3rem)/3)] lg:w-[calc((100%-4.5rem)/4)]")}
          >
            {compact ? <CompactCard product={p} priority={priority && i < 2} className="w-full" /> : <FeatureCard product={p} priority={priority && i < 2} />}
          </div>
        ))}
      </div>
      {scrollable && (
        <div className={cn("flex justify-center gap-1", compact ? "mt-2" : "mt-5")} aria-hidden>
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

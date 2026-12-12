"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ProductDTO } from "@/lib/contracts/catalogue";
import { useLocale, useT } from "@/lib/i18n/client";
import { Icon } from "@/components/ui/Icon";
import { ProductCard } from "@/components/product/ProductCard";

interface ProductCarouselProps {
  id: string;
  title: string;
  href: string;
  products: ProductDTO[];
  priority?: boolean;
}

export function ProductCarousel({ id, title, href, products, priority = false }: ProductCarouselProps) {
  const t = useT();
  const rtl = useLocale() === "ar";
  const track = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ index: 0, canPrev: false, canNext: false, scrollable: false });

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const update = () => {
      const first = element.firstElementChild as HTMLElement | null;
      const step = first ? first.offsetWidth + parseFloat(getComputedStyle(element).columnGap || "0") : 1;
      const offset = Math.abs(element.scrollLeft);
      setPosition({
        index: Math.min(products.length - 1, Math.max(0, Math.round(offset / step))),
        canPrev: offset > 2,
        canNext: offset < element.scrollWidth - element.clientWidth - 2,
        scrollable: element.scrollWidth > element.clientWidth + 2,
      });
    };
    update();
    element.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      element.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [products.length]);

  const move = (direction: -1 | 1) => {
    const element = track.current;
    const first = element?.firstElementChild as HTMLElement | null;
    if (!element || !first) return;
    const step = first.offsetWidth + parseFloat(getComputedStyle(element).columnGap || "0");
    element.scrollBy({
      left: step * direction * (rtl ? -1 : 1),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24">
      <div className="mb-4 flex items-end justify-between gap-4 border-b border-primary/15 pb-3 md:mb-5 md:pb-4">
        <h2 id={`${id}-title`} className="min-w-0 text-[22px] font-bold leading-tight tracking-tight text-primary md:text-[28px]">{title}</h2>
        <Link href={href} className="inline-flex min-h-10 shrink-0 items-center gap-0.5 text-[13px] font-semibold text-primary underline-offset-4 hover:underline md:text-sm">
          {t("Voir tout")} <Icon name="chevron_right" size={18} className="icon-directional" />
        </Link>
      </div>
      <div
        ref={track}
        role="region"
        aria-roledescription="carousel"
        aria-label={title}
        tabIndex={0}
        className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-4 pb-2 scroll-smooth scroll-px-4 focus-visible:rounded-lg sm:mx-0 sm:gap-5 sm:px-0 sm:scroll-px-0 lg:gap-6 motion-reduce:scroll-auto"
      >
        {products.map((product, index) => (
          <div key={product.slug} className="flex w-[45%] shrink-0 snap-start sm:w-[calc((100%-2.5rem)/2.4)] lg:w-[calc((100%-4.5rem)/4)] [&>article]:w-full">
            <ProductCard product={product} priority={priority && index < 2} carousel />
          </div>
        ))}
      </div>
      {products.length > 1 && position.scrollable && (
        <div className="mt-2 flex items-center justify-between">
          <span className="text-sm font-semibold tabular-nums text-primary" aria-live="polite" dir="ltr">{String(position.index + 1).padStart(2, "0")} <span className="text-on-surface-variant">/ {String(products.length).padStart(2, "0")}</span></span>
          <div className="flex items-center gap-2">
            <button type="button" aria-label={`${t("Précédent")} : ${title}`} disabled={!position.canPrev} onClick={() => move(-1)} className="grid size-10 place-items-center rounded-full border border-outline-variant bg-surface-container-lowest text-primary transition-colors hover:border-primary disabled:cursor-default disabled:opacity-35">
              <Icon name="arrow_back" size={19} className="icon-directional" />
            </button>
            <button type="button" aria-label={`${t("Suivant")} : ${title}`} disabled={!position.canNext} onClick={() => move(1)} className="grid size-10 place-items-center rounded-full bg-primary text-on-primary transition-colors hover:bg-primary-container disabled:cursor-default disabled:bg-surface-container-high disabled:text-on-surface-variant">
              <Icon name="arrow_forward" size={19} className="icon-directional" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

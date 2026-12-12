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
  const [position, setPosition] = useState({ ratio: 1, progress: 0, canPrev: false, canNext: false, scrollable: false });

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const update = () => {
      const offset = Math.abs(element.scrollLeft);
      const max = element.scrollWidth - element.clientWidth;
      setPosition({
        ratio: Math.min(1, element.clientWidth / Math.max(1, element.scrollWidth)),
        progress: max > 0 ? Math.min(1, offset / max) : 0,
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

  const arrows = products.length > 1 && position.scrollable;
  const sign = rtl ? -1 : 1;

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24">
      <div className="carousel-rule mb-4 flex items-center justify-between gap-3 border-b pb-3 md:mb-6 md:pb-4">
        <h2 id={`${id}-title`} className="carousel-ink min-w-0 text-[22px] font-bold leading-tight tracking-tight md:text-[30px]">{title}</h2>
        <div className="flex shrink-0 items-center gap-3">
          <Link href={href} className="carousel-ink inline-flex min-h-10 items-center gap-0.5 text-[13px] font-semibold underline-offset-4 hover:underline md:text-sm">
            {t("Voir tout")} <Icon name="chevron_right" size={18} className="icon-directional" />
          </Link>
          {arrows && (
            <div className="hidden items-center gap-2 md:flex">
              <button type="button" aria-label={`${t("Précédent")} : ${title}`} disabled={!position.canPrev} onClick={() => move(-1)} className="carousel-btn">
                <Icon name="arrow_back" size={20} className="icon-directional" />
              </button>
              <button type="button" aria-label={`${t("Suivant")} : ${title}`} disabled={!position.canNext} onClick={() => move(1)} className="carousel-btn carousel-btn-solid">
                <Icon name="arrow_forward" size={20} className="icon-directional" />
              </button>
            </div>
          )}
        </div>
      </div>
      <div
        ref={track}
        role="region"
        aria-roledescription="carousel"
        aria-label={title}
        tabIndex={0}
        className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3.5 overflow-x-auto overscroll-x-contain px-4 pb-3 pt-1 scroll-smooth scroll-px-4 focus-visible:rounded-lg sm:mx-0 sm:gap-5 sm:px-0 sm:scroll-px-0 lg:gap-6 motion-reduce:scroll-auto"
      >
        {products.map((product, index) => (
          <div key={product.slug} className="flex w-[min(68%,17rem)] shrink-0 snap-start sm:w-[calc((100%-2.5rem)/2.4)] sm:max-w-none lg:w-[calc((100%-4.5rem)/4)] [&>article]:w-full">
            <ProductCard product={product} priority={priority && index < 2} carousel />
          </div>
        ))}
      </div>
      {arrows && (
        <div aria-hidden className="carousel-track relative mx-auto mt-3 h-1 w-24 overflow-hidden rounded-full md:hidden">
          <span
            className="carousel-thumb absolute inset-y-0 start-0 rounded-full will-change-transform"
            style={{ width: `${position.ratio * 100}%`, transform: `translateX(${sign * position.progress * (1 / position.ratio - 1) * 100}%)` }}
          />
        </div>
      )}
    </section>
  );
}

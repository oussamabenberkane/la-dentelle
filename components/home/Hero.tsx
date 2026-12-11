"use client";

import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import type { HeroSlideDTO } from "@/lib/contracts/content";
import { useT } from "@/lib/i18n/client";

const INTERVAL = 6000;
const subscribeNever = () => () => undefined;

/**
 * Home hero: one headline, one button, one photo shown as it is (no overlay, nothing printed on it).
 * Slides are edited in the back office; only their title, button and photo are used.
 */
export function Hero({ slides }: { slides: HeroSlideDTO[] }) {
  const t = useT();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  // `useReducedMotion` must match the server render (motion on) during hydration.
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false);
  const reduce = useReducedMotion() && hydrated;
  const count = slides.length;

  useEffect(() => {
    if (paused || reduce || count < 2) return;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % count), INTERVAL);
    return () => clearTimeout(timer);
  }, [index, paused, reduce, count]);

  if (count === 0) return null;
  const current = Math.min(index, count - 1);
  const slide = slides[current];

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t("À la une")}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="mx-auto grid w-full max-w-[1200px] grid-cols-1 items-center gap-5 px-4 pt-4 md:grid-cols-[5fr_6fr] md:gap-12 md:px-6 md:py-14 lg:gap-20 lg:py-20"
    >
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-surface-container md:order-2 md:rounded-[2.5rem]">
        <AnimatePresence initial={false}>
          <motion.div key={slide.id} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }}>
            <Image
              src={slide.image}
              alt={slide.alt}
              fill
              loading={current === 0 ? "eager" : "lazy"}
              fetchPriority={current === 0 ? "high" : "auto"}
              sizes="(min-width:1200px) 640px, (min-width:768px) 55vw, 100vw"
              className="object-cover"
            />
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="flex flex-col items-start gap-4 md:order-1 md:gap-8">
        <h1 aria-live="polite" className="text-balance text-[26px] font-bold leading-tight tracking-[-0.02em] text-on-surface md:min-h-[2.5em] md:text-[34px] lg:text-[44px]">
          {slide.title}
        </h1>
        <div className="flex w-full items-center justify-between gap-4 md:flex-col md:items-start md:gap-8">
          <Link href={slide.cta.href} className="inline-flex h-12 items-center rounded-full bg-primary px-7 text-label-lg text-on-primary transition-[background-color,transform] hover:bg-primary-container active:scale-[0.97]">
            {slide.cta.label}
          </Link>
          {count > 1 && (
            <div className="flex">
              {slides.map((s, i) => (
                <button key={s.id} type="button" aria-label={s.title} aria-current={i === current} onClick={() => setIndex(i)} className="grid h-8 min-w-8 place-items-center">
                  <span className={cn("block h-2 rounded-full", i === current ? "w-6 bg-primary" : "w-2 bg-outline-variant")} />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

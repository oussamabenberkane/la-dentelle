"use client";

import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import type { HeroSlideDTO } from "@/lib/contracts/content";
import { TONE_HERO_BADGE, TONE_HERO_CTA } from "@/lib/storefront/tones";
import { Icon } from "@/components/ui/Icon";

const INTERVAL = 6500;

/** Home hero (slides are editable in the back office). A single slide shows no controls and never rotates. */
export function HeroCarousel({ slides }: { slides: HeroSlideDTO[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduce = useReducedMotion();
  const count = slides.length;
  const go = useCallback((i: number) => setIndex(count ? (i + count) % count : 0), [count]);

  useEffect(() => {
    if (paused || reduce || count < 2) return;
    const t = setTimeout(() => go(index + 1), INTERVAL);
    return () => clearTimeout(t);
  }, [index, paused, reduce, go, count]);

  if (count === 0) return null;
  const slide = slides[Math.min(index, count - 1)];

  return (
    <section
      aria-roledescription="carrousel"
      aria-label="À la une"
      className="mx-auto w-full max-w-7xl px-6 pt-6 lg:px-8"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="relative min-h-[440px] w-full overflow-hidden rounded-3xl bg-primary shadow-xl lg:aspect-[21/9]">
        <AnimatePresence initial={false}>
          <motion.div
            key={slide.id}
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7, ease: "easeInOut" }}
          >
            <motion.div
              className="absolute inset-0"
              initial={{ scale: 1.06 }}
              animate={{ scale: 1 }}
              transition={{ duration: reduce ? 0 : 7, ease: "linear" }}
            >
              <Image src={slide.image} alt={slide.alt} fill loading={index === 0 ? "eager" : "lazy"} fetchPriority={index === 0 ? "high" : "auto"} sizes="(min-width:1280px) 1216px, 100vw" className="object-cover" />
            </motion.div>
            <div className="absolute inset-0 bg-gradient-to-r from-primary/95 via-primary/70 to-primary/10" />
          </motion.div>
        </AnimatePresence>

        <div className="absolute inset-0 z-10 flex items-center px-16 py-14">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={slide.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
              className="max-w-2xl space-y-4 text-white"
              aria-live="polite"
            >
              <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider shadow-sm", TONE_HERO_BADGE[slide.badge.tone])}>
                {slide.badge.icon && <Icon name={slide.badge.icon} size={15} />} {slide.badge.label}
              </span>
              <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight drop-shadow-sm lg:text-5xl">{slide.title}</h1>
              <p className="max-w-xl text-base text-white/85">{slide.text}</p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href={slide.cta.href}
                  className={cn("flex items-center gap-2 rounded-xl px-6 py-3 text-base font-bold shadow-md transition active:scale-95", TONE_HERO_CTA[slide.badge.tone])}
                >
                  <span>{slide.cta.label}</span>
                  <Icon name="arrow_forward" size={18} />
                </Link>
                {slide.secondaryCta && (
                  <Link href={slide.secondaryCta.href} className="rounded-xl bg-white/20 px-6 py-3 text-base font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/30">
                    {slide.secondaryCta.label}
                  </Link>
                )}
                {slide.note && (
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-secondary-fixed">
                    {slide.note.icon && <Icon name={slide.note.icon} size={18} />} {slide.note.label}
                  </span>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {count > 1 && (
          <>
            <button
              type="button"
              aria-label="Slide précédent"
              onClick={() => go(index - 1)}
              className="absolute left-3 top-1/2 z-20 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-black/30 text-white backdrop-blur-md transition-colors hover:bg-black/50"
            >
              <Icon name="chevron_left" size={22} />
            </button>
            <button
              type="button"
              aria-label="Slide suivant"
              onClick={() => go(index + 1)}
              className="absolute right-3 top-1/2 z-20 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-black/30 text-white backdrop-blur-md transition-colors hover:bg-black/50"
            >
              <Icon name="chevron_right" size={22} />
            </button>
            <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2">
              {slides.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Aller au slide ${i + 1}`}
                  aria-current={i === index}
                  onClick={() => go(i)}
                  className="grid h-6 min-w-6 place-items-center px-0.5"
                >
                  <span className={cn("block h-2 rounded-full transition-all duration-300", i === index ? "w-8 bg-secondary-container" : "w-2.5 bg-white/50 hover:bg-white")} />
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

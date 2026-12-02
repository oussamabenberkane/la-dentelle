"use client";

import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import type { HeroSlideDTO } from "@/lib/contracts/content";
import { Icon } from "@/components/ui/Icon";

const INTERVAL = 7000;
const EASE = [0.2, 0.8, 0.2, 1] as const;
const SEAL_TEXT = "Cuisiné à Hydra • Livré chaud à Alger • ";

const copy: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08, delayChildren: 0.15 } },
  exit: { opacity: 0, transition: { duration: 0.2 } },
};
const line: Variants = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } },
};

/** Green seal with slowly turning text: the circular "dentelle" brand device. Decorative. */
function Seal() {
  return (
    <div aria-hidden className="absolute right-8 top-8 z-10 hidden size-36 lg:block xl:right-10 xl:top-10">
      <div className="absolute inset-0 rounded-full bg-primary shadow-float" />
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full animate-[spin_28s_linear_infinite] motion-reduce:animate-none">
        <defs>
          <path id="hero-seal-path" d="M50,50 m-37,0 a37,37 0 1,1 74,0 a37,37 0 1,1 -74,0" />
        </defs>
        <text className="fill-primary-fixed text-[7.4px] font-bold uppercase tracking-[0.14em]">
          <textPath href="#hero-seal-path">{SEAL_TEXT}</textPath>
        </text>
      </svg>
      <div className="absolute inset-[30%] grid place-items-center rounded-full bg-primary-fixed text-on-primary-fixed">
        <Icon name="restaurant" size={22} />
      </div>
    </div>
  );
}

/**
 * Desktop home hero (slides are editable in the back office): full photo banner, a neutral scrim only
 * where the words sit so the food keeps its colour, green accents, staggered copy and labelled tabs
 * whose bar fills while a slide is on screen. A single slide shows no tabs and never rotates.
 */
const subscribeNever = () => () => undefined;

export function HeroCarousel({ slides }: { slides: HeroSlideDTO[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  // `useReducedMotion` reads the browser setting: during hydration it must match the server render (motion on),
  // otherwise the progress bar's inline style differs (hydration mismatch for people who reduce motion).
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false);
  const reduce = useReducedMotion() && hydrated;
  const count = slides.length;
  const go = useCallback((i: number) => setIndex(count ? (i + count) % count : 0), [count]);
  const autoplay = !paused && !reduce && count > 1;

  useEffect(() => {
    if (!autoplay) return;
    const t = setTimeout(() => go(index + 1), INTERVAL);
    return () => clearTimeout(t);
  }, [index, autoplay, go]);

  if (count === 0) return null;
  const current = Math.min(index, count - 1);
  const slide = slides[current];

  return (
    <section
      aria-roledescription="carrousel"
      aria-label="À la une"
      className="mx-auto w-full max-w-7xl px-6 pt-8 lg:px-8"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="relative isolate min-h-[480px] w-full overflow-hidden rounded-3xl bg-primary lg:aspect-[21/9]">
        {/* Photo, slow push-in while the slide is on screen */}
        <AnimatePresence initial={false}>
          <motion.div
            key={slide.id}
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: "easeInOut" }}
          >
            <motion.div
              className="absolute inset-0"
              initial={{ scale: reduce ? 1 : 1.1 }}
              animate={{ scale: 1 }}
              transition={{ duration: reduce ? 0 : INTERVAL / 1000 + 1, ease: "linear" }}
            >
              <Image
                src={slide.image}
                alt={slide.alt}
                fill
                loading={current === 0 ? "eager" : "lazy"}
                fetchPriority={current === 0 ? "high" : "auto"}
                sizes="(min-width:1280px) 1216px, 100vw"
                className="object-cover"
              />
            </motion.div>
          </motion.div>
        </AnimatePresence>
        {/* Neutral scrim behind the words only; the right half of the photo stays untouched */}
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-on-surface/85 via-on-surface/40 to-transparent" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-on-surface/60 to-transparent" />

        <Seal />

        <div className="relative z-10 flex h-full min-h-[480px] flex-col justify-center px-12 pb-28 pt-14 xl:px-16">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={slide.id} variants={copy} initial="hidden" animate="show" exit="exit" className="max-w-xl text-on-primary" aria-live="polite">
              <motion.span
                variants={line}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary py-1.5 pl-2.5 pr-3.5 text-label-md text-primary-fixed shadow-sm"
              >
                {slide.badge.icon && <Icon name={slide.badge.icon} size={16} />}
                {slide.badge.label}
              </motion.span>
              <motion.h1 variants={line} className="mt-5 text-[38px] font-bold leading-[1.08] tracking-[-0.03em] text-balance xl:text-[46px]">
                {slide.title}
              </motion.h1>
              <motion.p variants={line} className="mt-4 max-w-md text-body-lg text-on-primary/80">
                {slide.text}
              </motion.p>
              <motion.div variants={line} className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href={slide.cta.href}
                  className="group/cta inline-flex h-12 items-center gap-2 rounded-xl bg-primary-fixed px-6 text-label-lg text-on-primary-fixed shadow-float transition-[background-color,transform] hover:bg-surface-container-lowest active:scale-[0.97]"
                >
                  {slide.cta.label}
                  <Icon name="arrow_forward" size={18} className="transition-transform group-hover/cta:translate-x-0.5" />
                </Link>
                {slide.secondaryCta && (
                  <Link
                    href={slide.secondaryCta.href}
                    className="inline-flex h-12 items-center rounded-xl border border-on-primary/30 px-6 text-label-lg text-on-primary transition-colors hover:border-on-primary/70 hover:bg-on-primary/10"
                  >
                    {slide.secondaryCta.label}
                  </Link>
                )}
              </motion.div>
              {slide.note && (
                <motion.p variants={line} className="mt-5 flex items-center gap-1.5 text-body-sm font-semibold text-primary-fixed">
                  {slide.note.icon && <Icon name={slide.note.icon} size={17} />} {slide.note.label}
                </motion.p>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {count > 1 && (
          <div
            className="absolute inset-x-12 bottom-7 z-10 grid gap-6 xl:inset-x-16"
            style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
          >
            {slides.map((s, i) => {
              const active = i === current;
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`${s.badge.label} : ${s.title}`}
                  aria-current={active}
                  onClick={() => go(i)}
                  className={cn(
                    "flex min-h-11 flex-col justify-end gap-2.5 text-left text-label-lg transition-colors",
                    active ? "text-on-primary" : "text-on-primary/60 hover:text-on-primary",
                  )}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    {s.badge.icon && <Icon name={s.badge.icon} size={17} className={active ? "text-primary-fixed" : undefined} />}
                    <span className="truncate">{s.badge.label}</span>
                  </span>
                  <span aria-hidden className="relative block h-[3px] w-full overflow-hidden rounded-full bg-on-primary/25">
                    {active && (
                      <motion.span
                        key={`${s.id}-${autoplay ? "run" : "hold"}`}
                        className="absolute inset-0 origin-left rounded-full bg-primary-fixed"
                        initial={{ scaleX: autoplay ? 0 : 1 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: autoplay ? INTERVAL / 1000 : 0, ease: "linear" }}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

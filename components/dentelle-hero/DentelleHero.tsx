'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ElementType,
  type KeyboardEvent as RKeyboardEvent,
  type PointerEvent as RPointerEvent,
} from 'react';
import { Navbar } from './Navbar';
import { ArrowIcon, ChevronIcon } from './icons';
import { DICT, DISHES, type Lang, type LinkId } from './i18n';

export type DentelleHeroProps = {
  /** Controlled language. Leave out to let the hero manage it with `defaultLang`. */
  lang?: Lang;
  defaultLang?: Lang;
  onLangChange?: (lang: Lang) => void;
  /** Folder that holds the dish cut-outs and the logo (in Next.js: /public/dentelle → "/dentelle"). */
  assetBase?: string;
  /** Pass next/link here so navigation stays client-side. Defaults to a plain <a>. */
  linkAs?: ElementType;
  /** Which nav link is highlighted. */
  active?: LinkId | null;
  cartCount?: number;
  onCartClick?: () => void;
  onProfileClick?: () => void;
  /** Time each dish stays on screen, in ms. */
  autoplayMs?: number;
};

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const WIDE = 820; // above this the card goes side by side
const PHONE_MAX = 640; // at or below this the layout is tuned for phones

const pad = (n: number) => String(n).padStart(2, '0');

function Word({ text, id }: { text: string; id?: string }) {
  return (
    <span className="ld-w" id={id}>
      {[...text].map((c, i) => (
        <span className="ld-ch" key={i}>{c}</span>
      ))}
    </span>
  );
}

export function DentelleHero({
  lang: langProp,
  defaultLang = 'fr',
  onLangChange,
  assetBase = '/dentelle',
  linkAs: Link = 'a',
  active = 'home',
  cartCount = 0,
  onCartClick,
  onProfileClick,
  autoplayMs = 5000,
}: DentelleHeroProps) {
  const [langState, setLangState] = useState<Lang>(defaultLang);
  const lang = langProp ?? langState;
  const setLang = useCallback(
    (l: Lang) => {
      if (langProp === undefined) setLangState(l);
      onLangChange?.(l);
    },
    [langProp, onLangChange],
  );
  const t = DICT[lang];
  const rtl = lang === 'ar';

  const [index, setIndex] = useState(0);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [changes, setChanges] = useState(0);

  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const badge = useRef<HTMLDivElement>(null);
  const left = useRef(autoplayMs);
  const started = useRef(0);
  const swipeX = useRef<number | null>(null);

  const indexRef = useRef(0);
  const go = useCallback(
    (n: number) => {
      const cur = indexRef.current;
      const next = ((n % DISHES.length) + DISHES.length) % DISHES.length;
      if (next === cur) return;
      indexRef.current = next;
      left.current = autoplayMs;
      setLeaving(cur);
      setChanges((c) => c + 1);
      setIndex(next);
    },
    [autoplayMs],
  );
  const step = useCallback((d: 1 | -1) => go(indexRef.current + d), [go]);

  // clear the "leaving" state after its exit animation
  useEffect(() => {
    if (leaving === null) return;
    const id = window.setTimeout(() => setLeaving(null), 900);
    return () => window.clearTimeout(id);
  }, [leaving, index]);

  // autoplay that keeps the remaining time when paused
  useEffect(() => {
    if (paused) return;
    started.current = Date.now();
    const id = window.setTimeout(() => step(1), Math.max(left.current, 400));
    return () => {
      window.clearTimeout(id);
      // A slide change already reset the clock in go(). Only retain elapsed time
      // when this slide was paused or the component unmounted.
      if (indexRef.current === index) left.current -= Date.now() - started.current;
    };
  }, [paused, index, step]);

  // pause while the tab is hidden
  useEffect(() => {
    const onVis = () => setPaused(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // letters ripple + badge pop on every change
  useEffect(() => {
    if (!changes) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const [el, cls] of [[title.current, 'ld-wave'], [badge.current, 'pop']] as const) {
      if (!el) continue;
      el.classList.remove(cls);
      void el.offsetWidth;
      el.classList.add(cls);
    }
  }, [changes]);

  // size the headline to the width, then place the dish and size the card
  useIsoLayoutEffect(() => {
    const st = stage.current, ti = title.current, bx = box.current, br = bar.current, sec = root.current;
    if (!st || !ti || !bx || !br || !sec) return;
    const long = ti.querySelector<HTMLElement>('#ld-long');
    const l1 = ti.querySelector<HTMLElement>('.ld-l1');
    const l2 = ti.querySelector<HTMLElement>('.ld-l2');

    const fit = () => {
      if (!long || !l1 || !l2) return;
      const vw = window.innerWidth;
      const wide = vw > WIDE;
      const phone = vw <= PHONE_MAX;
      const twoRows = wide || phone; // "LA DENTELLE" / "RESTAURANT"
      const sw = st.clientWidth;
      ti.style.fontSize = '100px';
      let w = long.getBoundingClientRect().width;
      if (twoRows) {
        const a = l1.getBoundingClientRect(), b = l2.getBoundingClientRect();
        w = Math.max(w, b.right - a.left);
      }
      let fs = (100 * sw * (phone ? 0.96 : 0.985)) / (w || 1);
      if (wide) fs = Math.min(fs, Math.max(64, Math.min(116, window.innerHeight * 0.14)));
      ti.style.fontSize = `${fs}px`;
      const th = ti.offsetTop + ti.offsetHeight;
      if (wide) {
        const gap = 20;
        const available = window.innerHeight - st.getBoundingClientRect().top - th - gap - parseFloat(getComputedStyle(sec).paddingBottom);
        // like on phones, the dish breaks out of the card, but only up to the top of
        // "RESTAURANT" (never over "LA DENTELLE"): the rise is capped in pixels
        const l3 = ti.querySelector<HTMLElement>('.ld-l3');
        const risePx = gap + (l3 ? l3.offsetHeight : 0) * 0.85;
        const dw = Math.min(sw * 0.47, 620, Math.max(300, (available + risePx) / 1.04));
        const rise = Math.min(0.36, risePx / dw);
        br.style.marginTop = `${gap}px`;
        br.style.paddingTop = '';
        br.style.minHeight = `${Math.max(260, dw * (1 - rise + 0.04))}px`;
        bx.style.left = rtl ? '26%' : '74%';
        bx.style.width = `${dw}px`;
        bx.style.top = `${th + gap - dw * rise + dw / 2}px`;
      } else if (phone) {
        // dish sits inside the top of the card, just peeking over its edge
        const gap = 18;
        const dw = Math.min(sw * 0.76, Math.max(240, window.innerHeight * 0.36), 330);
        const cy = th + gap + dw * 0.44;
        br.style.marginTop = `${gap}px`;
        br.style.minHeight = '';
        bx.style.left = '';
        bx.style.width = `${dw}px`;
        bx.style.top = `${cy}px`;
        br.style.paddingTop = `${cy + dw / 2 - th - gap + 10}px`;
      } else {
        const dw = Math.min(sw * 0.82, 440);
        const cy = th + dw * 0.44;
        br.style.marginTop = '';
        br.style.minHeight = '';
        bx.style.left = '';
        bx.style.width = `${dw}px`;
        bx.style.top = `${cy}px`;
        br.style.paddingTop = `${Math.max(24, cy + dw / 2 - th + 22)}px`;
      }
      // ripple starts at the centre of the headline
      const r = ti.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      ti.querySelectorAll<HTMLElement>('.ld-ch').forEach((ch) => {
        const c = ch.getBoundingClientRect();
        const d = Math.hypot(c.left + c.width / 2 - cx, (c.top + c.height / 2 - cy) * 1.4) / Math.max(r.width, 1);
        ch.style.setProperty('--d', `${(d * 0.55).toFixed(3)}s`);
      });
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(st);
    window.addEventListener('resize', fit);
    // The stage stays invisible (CSS) until the headline is sized and the dish is placed,
    // otherwise the server HTML flashes the dish at its CSS fallback position.
    let alive = true;
    const reveal = () => { if (alive) sec.dataset.ready = '1'; };
    if (document.fonts) {
      document.fonts.ready.then(() => { if (alive) { fit(); reveal(); } });
    } else {
      reveal();
    }
    return () => {
      alive = false;
      ro.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [rtl]);

  const onKeyDown = (e: RKeyboardEvent) => {
    if ((e.target as HTMLElement).closest('.ld-nav')) return;
    if (e.key === 'ArrowRight') step(rtl ? -1 : 1);
    if (e.key === 'ArrowLeft') step(rtl ? 1 : -1);
  };

  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !stage.current) return;
    const r = stage.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    stage.current.style.setProperty('--tx', `${x * 24}px`);
    stage.current.style.setProperty('--ty', `${y * 16}px`);
    stage.current.style.setProperty('--tr', `${x * 6}deg`);
  };
  const resetTilt = () => {
    ['--tx', '--ty', '--tr'].forEach((p) => stage.current?.style.removeProperty(p));
  };

  const dish = DISHES[index];
  const img = (f: string) => `${assetBase}/${f}`;

  return (
    <section
      ref={root}
      className={`ld ${paused ? 'paused' : ''}`}
      dir={rtl ? 'rtl' : 'ltr'}
      lang={lang}
      aria-roledescription="carousel"
      aria-label={t.heroLabel}
      onFocus={(e) => { if (e.target instanceof HTMLElement && e.target.matches(':focus-visible')) setPaused(true); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setPaused(false); }}
      onKeyDown={onKeyDown}
      style={{ ['--t' as string]: `${autoplayMs}ms` }}
    >
      <noscript>
        <style>{'.ld .ld-stage{opacity:1!important;animation:none!important}'}</style>
      </noscript>
      <div className="ld-in">
        <Navbar
          lang={lang}
          onLangChange={setLang}
          t={t}
          active={active}
          logoSrc={img('dentelle-logo.webp')}
          Link={Link}
          cartCount={cartCount}
          onCartClick={onCartClick}
          onProfileClick={onProfileClick}
        />

        <div
          className="ld-stage"
          ref={stage}
          onPointerMove={onPointerMove}
          onPointerLeave={resetTilt}
          onPointerDown={(e) => { swipeX.current = e.clientX; }}
          onPointerUp={(e) => {
            if (swipeX.current === null) return;
            const dx = e.clientX - swipeX.current;
            swipeX.current = null;
            if (Math.abs(dx) > 50) step((dx < 0) !== rtl ? 1 : -1);
          }}
        >
          <div className="ld-head">
            <p className="ld-hello" aria-hidden="true">{t.hello}</p>
            <h1 className="ld-title" ref={title} dir="ltr" lang="fr" aria-label="La Dentelle Restaurant">
              <span className="ld-line ld-l1" aria-hidden="true"><Word text="LA" /></span>
              <span className="ld-line ld-l2" aria-hidden="true"><Word text="DENTELLE" /></span>
              <span className="ld-line ld-l3" aria-hidden="true"><Word text="RESTAURANT" id="ld-long" /></span>
            </h1>

            <div className="ld-dishes" ref={box}>
              {DISHES.map((d, i) => (
                <figure
                  key={d.id}
                  className={`ld-dish ${d.spin ? 'spin' : ''} ${i === index ? 'on' : i === leaving ? 'off' : ''}`}
                  aria-hidden={i !== index}
                >
                  <div className="ld-tilt">
                    <div className="ld-float">
                      <img
                        src={img(d.file)}
                        alt={d.alt[lang]}
                        width={1200}
                        height={1180}
                        style={{ ['--s' as string]: d.scale }}
                        loading={i === 0 ? 'eager' : 'lazy'}
                        draggable={false}
                      />
                    </div>
                    <div className="ld-shadow" />
                  </div>
                </figure>
              ))}

              <div className="ld-badge" ref={badge} aria-hidden="true">
                <svg viewBox="0 0 200 200">
                  <defs>
                    <path id="ld-ring" d="M100 100m-70 0a70 70 0 1 1 140 0a70 70 0 1 1-140 0" />
                  </defs>
                  <circle cx="100" cy="100" r="92" fill="none" stroke="#f6b51e" strokeWidth="16" strokeLinecap="round" strokeDasharray="0 16.06" />
                  <circle cx="100" cy="100" r="92" fill="#f6b51e" />
                  <circle cx="100" cy="100" r="85" fill="none" stroke="#1d3530" strokeWidth="3.2" strokeLinecap="round" strokeDasharray="0 9.6" />
                  <text className="ld-badge-ring" fill="#1d3530">
                    <textPath href="#ld-ring" {...(rtl ? { startOffset: '50%', textAnchor: 'middle' } : { textLength: 432 })}>
                      {t.badgeRing}
                    </textPath>
                  </text>
                  <circle cx="100" cy="100" r="52" fill="#1d3530" />
                  <circle cx="100" cy="100" r="45" fill="none" stroke="#f6b51e" strokeWidth="3" strokeLinecap="round" strokeDasharray="0 8.3" />
                  <text className="ld-badge-center" x="100" y="110" textAnchor="middle" fill="#ffd35c">{t.badgeCenter}</text>
                </svg>
              </div>
            </div>
          </div>

          <div className="ld-bar" ref={bar}>
            <div className="ld-infowrap" aria-live="polite">
              <div className="ld-info ld-morph" key={`${index}-${lang}`}>
                <span className="ld-num">{pad(index + 1)} / {pad(DISHES.length)}</span>
                <p className="ld-name">{dish.name[lang]}</p>
                <p className="ld-desc">{dish.desc[lang]}</p>
                <p className="ld-meta">{t.meta}</p>
              </div>
            </div>
            <div className="ld-gap" />
            <div className="ld-ctrl">
              <div className="ld-row">
                <button type="button" className="ld-btn" onClick={() => step(-1)} aria-label={t.prev}>
                  <ChevronIcon className="ld-back" />
                </button>
                <div className="ld-dots">
                  {DISHES.map((d, i) => (
                    <button
                      type="button"
                      key={d.id}
                      className={`ld-dot ${i < index ? 'done' : ''} ${i === index ? 'cur' : ''}`}
                      aria-label={t.dish(i + 1, d.name[lang])}
                      aria-current={i === index}
                      onClick={() => go(i)}
                    >
                      <i key={i === index ? `cur-${index}-${changes}` : 'idle'} />
                    </button>
                  ))}
                </div>
                <button type="button" className="ld-btn" onClick={() => step(1)} aria-label={t.next}>
                  <ChevronIcon className="ld-flip" />
                </button>
              </div>
              <Link className="ld-cta" href={dish.href}>
                {t.cta}
                <ArrowIcon className="ld-flip" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default DentelleHero;

"use client";

import { useState } from 'react';
import type { Lang } from './i18n';

type Props = {
  lang: Lang;
  onChange: (lang: Lang) => void;
  label: string;
  className?: string;
};

/** Round flag discs drawn as SVG so they render the same on every platform (no emoji). The disc shape comes from CSS. */
export function FlagFr({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect width="8" height="24" fill="#2a4f9e" />
      <rect x="8" width="8" height="24" fill="#fff" />
      <rect x="16" width="8" height="24" fill="#d8383a" />
    </svg>
  );
}

export function FlagDz({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect width="12" height="24" fill="#1f8a4c" />
      <rect x="12" width="12" height="24" fill="#fff" />
      <circle cx="12.6" cy="12" r="5" fill="#d8383a" />
      <circle cx="13.9" cy="12" r="4" fill="#fff" />
      <path d="m15.2 9.6.7 2.1 2.2.1-1.8 1.3.7 2.1-1.8-1.3-1.8 1.3.7-2.1-1.8-1.3 2.2-.1z" fill="#d8383a" />
    </svg>
  );
}

const OPTIONS: { id: Lang; short: string; Flag: typeof FlagFr }[] = [
  { id: 'fr', short: 'FR', Flag: FlagFr },
  { id: 'ar', short: 'عربي', Flag: FlagDz },
];

/** Time for the chip to slide before the page reloads in the new language. */
export const LANG_SLIDE_MS = 240;

/**
 * Compact segmented language selector: a flag and a short name per language. The active chip slides to the
 * chosen side first, then the language change runs (it reloads the page).
 */
export function LangSwitch({ lang, onChange, label, className = '' }: Props) {
  const [shown, setShown] = useState<Lang | null>(null);
  const active = shown ?? lang;
  const pick = (id: Lang) => {
    if (id === active) return;
    setShown(id);
    onChange(id); // the switch itself waits LANG_SLIDE_MS (fade-out) before reloading
  };
  return (
    <div role="radiogroup" aria-label={label} dir="ltr" data-active={active} className={`ld-lang ${className}`}>
      {OPTIONS.map(({ id, short, Flag }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={active === id}
          lang={id}
          className={`ld-lang-opt ${id === 'ar' ? 'ld-lang-ar' : ''}`}
          onClick={() => pick(id)}
        >
          <Flag className="ld-lang-flag" />
          <span>{short}</span>
        </button>
      ))}
    </div>
  );
}

import type { Lang } from './i18n';

type Props = {
  lang: Lang;
  onChange: (lang: Lang) => void;
  label: string;
  className?: string;
};

/** Round flag discs drawn as SVG so they render the same on every platform (no emoji). */
function FlagFr() {
  return (
    <svg viewBox="0 0 24 24" className="ld-lang-flag" aria-hidden="true">
      <clipPath id="ld-flag-fr"><circle cx="12" cy="12" r="12" /></clipPath>
      <g clipPath="url(#ld-flag-fr)">
        <rect width="8" height="24" fill="#2a4f9e" />
        <rect x="8" width="8" height="24" fill="#fff" />
        <rect x="16" width="8" height="24" fill="#d8383a" />
      </g>
    </svg>
  );
}

function FlagDz() {
  return (
    <svg viewBox="0 0 24 24" className="ld-lang-flag" aria-hidden="true">
      <clipPath id="ld-flag-dz"><circle cx="12" cy="12" r="12" /></clipPath>
      <g clipPath="url(#ld-flag-dz)">
        <rect width="12" height="24" fill="#1f8a4c" />
        <rect x="12" width="12" height="24" fill="#fff" />
        <circle cx="12.6" cy="12" r="5" fill="#d8383a" />
        <circle cx="13.9" cy="12" r="4" fill="#fff" />
        <path d="m15.2 9.6.7 2.1 2.2.1-1.8 1.3.7 2.1-1.8-1.3-1.8 1.3.7-2.1-1.8-1.3 2.2-.1z" fill="#d8383a" />
      </g>
    </svg>
  );
}

const OPTIONS: { id: Lang; short: string; Flag: () => React.JSX.Element }[] = [
  { id: 'fr', short: 'FR', Flag: FlagFr },
  { id: 'ar', short: 'عربي', Flag: FlagDz },
];

/** Segmented language selector: a flag and a short name per language. The active one sits on a raised chip. */
export function LangSwitch({ lang, onChange, label, className = '' }: Props) {
  return (
    <div role="radiogroup" aria-label={label} dir="ltr" className={`ld-lang ${className}`}>
      {OPTIONS.map(({ id, short, Flag }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={lang === id}
          lang={id}
          className={`ld-lang-opt ${id === 'ar' ? 'ld-lang-ar' : ''}`}
          onClick={() => onChange(id)}
        >
          <Flag />
          <span>{short}</span>
        </button>
      ))}
    </div>
  );
}

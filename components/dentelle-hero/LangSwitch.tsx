import { GlobeIcon } from './icons';
import type { Lang } from './i18n';

type Props = {
  lang: Lang;
  onChange: (lang: Lang) => void;
  label: string;
  className?: string;
};

const OPTIONS: { id: Lang; short: string }[] = [
  { id: 'fr', short: 'FR' },
  { id: 'ar', short: 'ع' },
];

/** Small language selector: globe, then FR | ع. The active language is dark, the other is muted. */
export function LangSwitch({ lang, onChange, label, className = '' }: Props) {
  return (
    <div role="radiogroup" aria-label={label} dir="ltr" className={`ld-lang ${className}`}>
      <GlobeIcon className="ld-lang-globe" />
      {OPTIONS.map((o, i) => (
        <span key={o.id} className="ld-lang-cell">
          {i > 0 && <span className="ld-lang-sep" aria-hidden="true" />}
          <button
            type="button"
            role="radio"
            aria-checked={lang === o.id}
            lang={o.id}
            className={`ld-lang-opt ${o.id === 'ar' ? 'ld-lang-ar' : ''}`}
            onClick={() => onChange(o.id)}
          >
            {o.short}
          </button>
        </span>
      ))}
    </div>
  );
}

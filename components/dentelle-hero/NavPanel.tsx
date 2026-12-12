import { useEffect, useRef, useState, useSyncExternalStore, type ElementType } from 'react';
import { createPortal } from 'react-dom';
import { LangSwitch } from './LangSwitch';
import { ArrowIcon, ClockIcon, CloseIcon, PhoneIcon, PinIcon, UserIcon } from './icons';
import { LINKS, PHONE, type Lang, type LinkId, type Strings } from './i18n';

type Props = {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  t: Strings;
  active: LinkId | null;
  logoSrc: string;
  Link: ElementType;
  onProfileClick?: () => void;
  /** element to give focus back to after closing */
  returnFocus: React.RefObject<HTMLElement | null>;
};

const DURATION = 400;
const subscribeNever = () => () => undefined;


/**
 * Full-height side panel: the whole width on phones, almost the whole width on tablets.
 * Rendered in a portal so it always sits above the page.
 */
export function NavPanel({ open, onClose, lang, onLangChange, t, active, logoSrc, Link, onProfileClick, returnFocus }: Props) {
  const mounted = useSyncExternalStore(subscribeNever, () => true, () => false);
  const [render, setRender] = useState(open);
  const [shown, setShown] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  // opening mounts the panel during render; the effect below only animates
  if (open && !render) setRender(true);

  // mount -> animate in, animate out -> unmount
  useEffect(() => {
    if (open) {
      const id = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(id);
    }
    const raf = requestAnimationFrame(() => setShown(false));
    const id = window.setTimeout(() => setRender(false), DURATION);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(id);
    };
  }, [open]);

  // scroll lock, Escape, focus trap
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => {
      panel.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }, 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab' || !panel.current) return;
      const items = panel.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled])');
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    const back = returnFocus.current;
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
      window.clearTimeout(focusTimer);
      back?.focus();
    };
  }, [open, onClose, returnFocus]);

  if (!mounted || !render) return null;

  return createPortal(
    <div className={`ld-portal ${shown ? 'is-open' : ''}`} dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
      <div className="ld-scrim" onClick={onClose} aria-hidden="true" />
      <div className="ld-panel" ref={panel} role="dialog" aria-modal="true" aria-label={t.navLabel}>
        <div className="ld-panel-head">
          <span className="ld-panel-brand">
            <img src={logoSrc} alt="" width={40} height={40} />
            <span>
              La Dentelle
              <small>{t.tagline}</small>
            </span>
          </span>
          <div className="ld-panel-tools">
            <LangSwitch lang={lang} onChange={onLangChange} label={t.langLabel} />
            <button type="button" className="ld-panel-close" onClick={onClose} aria-label={t.closeMenu} data-autofocus>
              <CloseIcon />
            </button>
          </div>
        </div>

        <div className="ld-panel-body">
          <nav aria-label={t.navLabel}>
            <p className="ld-group-label">{t.menuLabel}</p>
            <ul className="ld-nrows">
              {LINKS.map(({ id, href }, i) => (
                <li key={id} style={{ ['--i' as string]: i }}>
                  <Link href={href} className="ld-nrow" aria-current={active === id ? 'page' : undefined} onClick={onClose}>
                    <span className="ld-nrow-label">{t.links[id]}</span>
                    <span className="ld-nrow-arrow" aria-hidden="true"><ArrowIcon className="ld-flip" /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <dl className="ld-pinfo">
            <div>
              <dt><PinIcon />{t.addressLabel}</dt>
              <dd>{t.address}</dd>
            </div>
            <div>
              <dt><ClockIcon />{t.hoursLabel}</dt>
              <dd>{t.hours}</dd>
            </div>
            <div>
              <dt><PhoneIcon />{t.phoneLabel}</dt>
              <dd><span dir="ltr">{PHONE.label}</span></dd>
            </div>
          </dl>
        </div>

        <div className="ld-panel-foot">
          <button type="button" className="ld-foot-btn ld-account" onClick={() => { onProfileClick?.(); onClose(); }}>
            <UserIcon />
            {t.profile}
          </button>
          <a className="ld-foot-btn ld-call" href={PHONE.href}>
            <PhoneIcon />
            {t.call}
          </a>
        </div>
      </div>
    </div>,
    document.body,
  );
}

import { useCallback, useRef, useState, type ElementType } from 'react';
import { LangSwitch } from './LangSwitch';
import { NavPanel } from './NavPanel';
import { BagIcon, BurgerIcon, UserIcon } from './icons';
import { LINKS, type Lang, type LinkId, type Strings } from './i18n';

type Props = {
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  t: Strings;
  active: LinkId | null;
  logoSrc: string;
  Link: ElementType;
  cartCount: number;
  onCartClick?: () => void;
  onProfileClick?: () => void;
};

export function Navbar({ lang, onLangChange, t, active, logoSrc, Link, cartCount, onCartClick, onProfileClick }: Props) {
  const [open, setOpen] = useState(false);
  const burger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);

  return (
    <header className="ld-nav">
      <Link href="/" className="ld-logo" aria-label={t.home}>
        <img src={logoSrc} alt="" width={400} height={400} />
      </Link>

      <nav className="ld-links" aria-label={t.navLabel}>
        {LINKS.map(({ id, href }) => (
          <Link key={id} href={href} className="ld-link" aria-current={active === id ? 'page' : undefined}>
            {id === 'track' ? t.trackShort : t.links[id]}
          </Link>
        ))}
      </nav>

      <div className="ld-actions">
        <LangSwitch lang={lang} onChange={onLangChange} label={t.langLabel} className="ld-wide-only" />
        <button type="button" className="ld-icon-btn" onClick={onCartClick} aria-label={t.cart(cartCount)}>
          <BagIcon />
          {cartCount > 0 && (
            <span className="ld-count" aria-hidden="true">{cartCount > 9 ? '9+' : cartCount}</span>
          )}
        </button>
        <button type="button" className="ld-icon-btn ld-wide-only" onClick={onProfileClick} aria-label={t.profile}>
          <UserIcon />
        </button>
        <button
          ref={burger}
          type="button"
          className="ld-icon-btn ld-burger"
          onClick={() => setOpen(true)}
          aria-label={t.openMenu}
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <BurgerIcon />
        </button>
      </div>

      <NavPanel
        open={open}
        onClose={close}
        lang={lang}
        onLangChange={onLangChange}
        t={t}
        active={active}
        logoSrc={logoSrc}
        Link={Link}
        onProfileClick={onProfileClick}
        returnFocus={burger}
      />
    </header>
  );
}

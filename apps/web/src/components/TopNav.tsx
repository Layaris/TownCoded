import { useEffect, useState, type ReactNode } from 'react';
import { useLang } from '../i18n';
import { usePath } from '../router';

export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="2" y="9" width="12" height="3" fill="#7ccf6a" />
      <rect x="3" y="12" width="10" height="2" fill="#8a6a4a" />
      <rect x="5" y="14" width="6" height="1" fill="#6e6a7a" />
      <rect x="5" y="3" width="6" height="1" fill="#e5484d" />
      <rect x="4" y="4" width="8" height="1" fill="#e5484d" />
      <rect x="5" y="5" width="1" height="4" fill="#e5484d" />
      <rect x="10" y="5" width="1" height="4" fill="#e5484d" />
      <rect x="12" y="1" width="2" height="2" fill="#ffb7c5" />
    </svg>
  );
}

export function LangSwitch() {
  const { lang, setLang } = useLang();
  return (
    <div className="langswitch" role="group" aria-label="Language">
      {(['en', 'it'] as const).map((l) => (
        <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>
          {l}
        </button>
      ))}
    </div>
  );
}

/** `hud` (world page only) sits right after the brand, so the island view keeps a single clean top bar. */
export function TopNav({ overlay = false, hud }: { overlay?: boolean; hud?: ReactNode }) {
  const { t } = useLang();
  const path = usePath();
  const cls = (p: string) => (path.startsWith(p) ? 'active' : undefined);
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [path]);
  return (
    <header className={`topnav${overlay ? ' overlay' : ''}`}>
      <div className="brand-wrap">
        <a className="brand" href="/">
          <BrandMark />
          Town<b>Coded</b>
        </a>
        <a className={`tutorial-link ${cls('/tutorial') ?? ''}`} href="/tutorial">
          📖 {t.tutorial.link}
        </a>
      </div>
      {hud && <div className="hud-inline">{hud}</div>}
      <nav className="navlinks">
        <a href="/world" className={cls('/world')}>
          {t.nav.world}
        </a>
        <a href="/guide" className={`keep-sm ${cls('/guide') ?? ''}`}>
          {t.nav.guide}
        </a>
        <a href="/explorer" className={`hide-sm ${cls('/explorer') ?? ''}`}>
          {t.nav.explorer}
        </a>
        <a href="/market" className={`hide-sm ${cls('/market') ?? ''}`}>
          {t.nav.market}
        </a>
        <a href="/clans" className={`hide-sm ${cls('/clans') ?? ''}`}>
          {t.nav.clans}
        </a>
        <a href="/me" className={`keep-sm me-link ${cls('/me') ?? ''}`}>
          {t.nav.mine}
        </a>
        <LangSwitch />
      </nav>
      {(
        // Phones: one tidy top row (brand, my spirits, ☰); the other links and the language live in this menu.
        <>
          <button type="button" className="nav-menu-btn" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Menu">
            ☰
          </button>
          {menu && (
            <div className="nav-menu panel" role="menu">
              <a href="/world">{t.nav.world}</a>
              <a href="/guide">{t.nav.guide}</a>
              <a href="/tutorial">📖 {t.tutorial.link}</a>
              <a href="/me">{t.nav.mine}</a>
              <a href="/explorer">{t.nav.explorer}</a>
              <a href="/market">{t.nav.market}</a>
              <a href="/clans">{t.nav.clans}</a>
              <LangSwitch />
            </div>
          )}
        </>
      )}
    </header>
  );
}

import { GameIcon } from './GameIcon';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLang } from '../i18n';
import { light } from '../light';
import { usePath } from '../router';
import { graphicsAssets } from '../three/graphics';
import { useTheme } from '../theme';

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

/**
 * The island HUD row. It can be wider than the screen, so it shows ◀ ▶ buttons only while there is more to see,
 * fades the cut edge, and turns the mouse wheel into a sideways scroll: players never had to guess that the
 * row moves (the old row scrolled only with the keyboard arrows, and nobody found that).
 */
function HudScroller({ children }: { children: ReactNode }) {
  const { t } = useLang();
  const row = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const update = () => {
      const left = el.scrollLeft > 2;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      setEdges((e) => (e.left === left && e.right === right ? e : { left, right }));
    };
    // A vertical wheel over the row scrolls it sideways (touchpads already scroll sideways by themselves).
    const onWheel = (ev: WheelEvent) => {
      if (Math.abs(ev.deltaY) <= Math.abs(ev.deltaX) || el.scrollWidth <= el.clientWidth) return;
      ev.preventDefault();
      el.scrollLeft += ev.deltaY;
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
    ro?.observe(el);
    // Pills come and go (raid, festival, event): watch the content too.
    const mo = new MutationObserver(update);
    mo.observe(el, { childList: true, subtree: true });
    return () => {
      el.removeEventListener('scroll', update);
      el.removeEventListener('wheel', onWheel);
      ro?.disconnect();
      mo.disconnect();
    };
  }, []);
  const go = (dir: 1 | -1) => row.current?.scrollBy({ left: dir * Math.max(160, row.current.clientWidth * 0.7), behavior: 'smooth' });
  return (
    <div className={`hud-scroller${edges.left ? ' more-left' : ''}${edges.right ? ' more-right' : ''}`}>
      {edges.left && (
        <button type="button" className="hud-arrow left" onClick={() => go(-1)} aria-label={t.nav.scrollLeft} title={t.nav.scrollLeft}>
          ◀
        </button>
      )}
      <div className="hud-inline" ref={row}>
        {children}
      </div>
      {edges.right && (
        <button type="button" className="hud-arrow right" onClick={() => go(1)} aria-label={t.nav.scrollRight} title={t.nav.scrollRight}>
          ▶
        </button>
      )}
    </div>
  );
}

/**
 * `hud` (world page only) sits right after the brand. On the island the site links move into the ☰ Menu
 * at every width, so the island buttons get the whole top bar instead of being squeezed next to six links.
 */
export function TopNav({ overlay = false, hud, menu: places, settings, actions, illustrated = false }: {
  overlay?: boolean;
  hud?: ReactNode;
  /** More entries for the ☰ Menu of the island: places, and switches that stay open. */
  menu?: ReactNode;
  settings?: ReactNode;
  actions?: ReactNode;
  illustrated?: boolean;
}) {
  const { t } = useLang();
  const { theme, toggle } = useTheme();
  const dark = theme === 'dark';
  const path = usePath();
  const cls = (p: string) => (path.startsWith(p) ? 'active' : undefined);
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [path]);
  useEffect(() => {
    if (!menu) return;
    const out = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as Element).closest?.('.nav-menu,.nav-menu-btn')) setMenu(false);
    };
    window.addEventListener('pointerdown', out);
    window.addEventListener('keydown', out);
    return () => {
      window.removeEventListener('pointerdown', out);
      window.removeEventListener('keydown', out);
    };
  }, [menu]);
  return (
    <header className={`topnav${overlay ? ' overlay' : ''}${hud ? ' with-hud' : ''}`}>
      <div className="brand-wrap">
        <a className="brand" href="/">
          {illustrated ? (
            <picture className="island-brand">
              <source media="(max-width: 850px)" srcSet={light(`${graphicsAssets}/brand/towncoded-marchio.png`)} />
              <img src={light(`${graphicsAssets}/brand/towncoded-logo${dark ? '-scuro' : ''}.png`)} alt="TownCoded" />
            </picture>
          ) : <><BrandMark />Town<b>Coded</b></>}
        </a>
        {!hud && <a className={`tutorial-link ${cls('/tutorial') ?? ''}`} href="/tutorial" title={t.tutorial.link}>
          <span aria-hidden="true">📖</span> <span className="tutorial-text">{t.tutorial.link}</span>
        </a>}
      </div>
      {hud && <HudScroller>{hud}</HudScroller>}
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
        <a href="/cerca" className={`keep-sm ${cls('/cerca') ?? ''}`} aria-label={t.searchUi.title} title={t.searchUi.title}>
          🔍
        </a>
        <a href="/me" className={`keep-sm me-link ${cls('/me') ?? ''}`}>
          {t.nav.mine}
        </a>
        <LangSwitch />
      </nav>
      {hud && actions && <div className="island-nav-actions">{actions}</div>}
      <div className="nav-controls">
        {!hud && actions}
        {!hud && <button type="button" className="theme-switch" role="switch" aria-label={t.nav.darkTheme} aria-checked={dark}
          title={dark ? t.nav.useLight : t.nav.useDark} onClick={toggle}>
          <span className="theme-switch-icon" aria-hidden="true">{dark ? '☾' : '☀'}</span>
          <span className="theme-switch-label" aria-hidden="true">{dark ? t.nav.dark : t.nav.light}</span>
        </button>}
        {/* Phones and the island put site links and language in this menu. */}
        <button type="button" className="nav-menu-btn" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label={t.nav.menu}>
          ☰<span className="nav-menu-label"> {t.nav.menu}</span>
        </button>
      </div>
      {menu && (
        <div className="nav-menu panel">
          {hud && places && <div className="nav-menu-places" onClick={() => setMenu(false)}>{places}</div>}
          {!hud && <a href="/world"><GameIcon name="islands" /> {t.nav.world}</a>}
          <a href="/tutorial" className="nav-menu-tutorial"><GameIcon name="diary" /> {t.tutorial.link}</a>
          <a href="/guide"><GameIcon name="compass" /> {t.nav.guide}</a>
          <a href="/me"><GameIcon name="kimono" /> {t.nav.mine}</a>
          <a href="/market"><GameIcon name="coins" /> {t.nav.market}</a>
          <a href="/clans"><GameIcon name="crest" /> {t.nav.clans}</a>
          <a href="/games"><GameIcon name="shrine" /> {t.nav.games.replace(/^⛩ /, '')}</a>
          <a href="/explorer"><GameIcon name="chart" /> {t.nav.explorer}</a>
          {hud && (
            <div className="nav-menu-settings" role="group" aria-label={t.helper.settings}>
              {settings}
              <button role="switch" aria-checked={dark} onClick={toggle}><span aria-hidden="true" className="nav-menu-moon">{dark ? '☾' : '☀'}</span> {t.helper.theme}</button>
            </div>
          )}
          <LangSwitch />
        </div>
      )}
    </header>
  );
}

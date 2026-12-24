import { lazy, useEffect, useRef, useState } from 'react';
import { ITEMS, PUBLIC_WORKS, RULES } from '@towncoded/shared';
import { fmt, useLang } from '../i18n';
import { useWorld } from '../useWorld';
import { RankGrid } from '../components/Ranks';
import { GameIcon } from '../components/GameIcon';
import { GraphicAsset } from '../three/GraphicAssetBoundary';
import { useReducedMotion } from '../three/useReducedMotion';
import { useCompact } from '../useCompact';
import './landing-hero.css';

const WorldScene = lazy(() => import('../three/WorldScene').then((m) => ({ default: m.WorldScene })));

export function Landing() {
  const { t, lang } = useLang();
  const { world, clockOffset } = useWorld(1);
  const [copied, setCopied] = useState(false);
  const [previewChoice, setPreviewChoice] = useState<boolean | null>(null);
  const compact = useCompact(820);
  const reducedMotion = useReducedMotion();
  const showPreview = previewChoice ?? (!compact && !reducedMotion);
  const previewRef = useRef<HTMLDivElement>(null);
  const [previewVisible, setPreviewVisible] = useState(true);
  useEffect(() => {
    if (typeof IntersectionObserver !== 'function' || !previewRef.current) return;
    const watch = new IntersectionObserver(([entry]) => setPreviewVisible(entry?.isIntersecting ?? true));
    watch.observe(previewRef.current);
    return () => watch.disconnect();
  }, []);
  const prompt = t.hero.prompt(location.origin);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable: the text is selectable anyway
    }
  };

  const showcase = (slot: string) => ITEMS.filter((i) => i.slot === slot).slice(0, 6);

  return (
    <>
      <section className="landing-hero">
        <div className="container landing-overview">
          <div className="landing-intro">
            <span className="kicker">{t.hero.kicker}</span>
            <h1>{t.hero.title}</h1>
            <p className="lead">{t.hero.body}</p>
            <div className="landing-actions">
              <a className="btn primary" href="/try">
                <GameIcon name="kimono" /> {t.trial.start}
              </a>
              <a className="btn" href="/duel">
                <GameIcon name="duel" /> {t.arena.cta}
              </a>
              <a className="btn" href="/world">
                <GameIcon name="islands" /> {t.hero.cta}
              </a>
              <a className="btn" href="/guide">
                <GameIcon name="rules" /> {t.guide.cta}
              </a>
            </div>
            {world && (
              <div className="landing-meta">
                <span className="chip"><span className="landing-live-dot" />{t.hero.live(world.stats.claimed)}</span>
                <span className="chip">{t.hero.founders(world.stats.founders.claimed, world.stats.founders.seats)}</span>
                <span className="chip">{t.hero.blockCount(fmt(world.stats.blocks, lang))}</span>
              </div>
            )}
          </div>
          <div className="landing-visual panel">
            <div className="landing-window" ref={previewRef} aria-hidden="true">
              <img className="landing-poster" src="/assets/towncoded-3d-v1/brand/isola-paesaggio-v4.webp"
                width={1300} height={990} alt="" fetchPriority="high" />
              {world && showPreview && (
                <div className="landing-live-scene">
                  <GraphicAsset fallback={null}>
                    <WorldScene world={world} clockOffset={clockOffset} mode="preview" lang={lang} paused={!previewVisible} />
                  </GraphicAsset>
                </div>
              )}
            </div>
            {world && (
              <div className="landing-caption">
                <b>{world.island.name}</b>
                <button className="btn small" type="button" onClick={() => setPreviewChoice(!showPreview)}>
                  <GameIcon name="preview" /> {showPreview ? t.hero.scenePause : t.hero.sceneShow}
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="container landing-onboarding">
          <div className="prompt-box panel">
            <span className="label">{t.hero.send}</span>
            <div className="prompt-row">
              <code>{prompt}</code>
              <button type="button" className="btn primary" onClick={copy}>
                {copied ? t.hero.copied : t.hero.copy}
              </button>
            </div>
            <ol className="steps">
              {t.hero.steps.map((s) => <li key={s}>{s}</li>)}
            </ol>
            <div className="landing-help">
              <a className="btn small" href="/connect">{t.hero.guided} →</a>
              <p className="faint">{t.hero.already} <a href="/guide">{t.hero.alreadyMore} →</a></p>
            </div>
          </div>
          <p className="faint landing-compatibility">{t.hero.works}</p>
        </div>
      </section>

      <section className="block" id="how">
        <div className="container">
          <h2>{t.how.title}</h2>
          <p className="sub">{t.how.sub}</p>
          <div className="grid-3">
            {(
              [
                ['気', t.how.ki],
                ['👘', t.how.look],
                ['🏯', t.how.home],
                ['⛩', t.how.island],
                ['👹', t.how.raid],
                ['⛓', t.how.market],
              ] as const
            ).map(([icon, c]) => (
              <article className="card panel" key={c.title}>
                <h3>
                  <span className="icon">{icon}</span>
                  {c.title}
                </h3>
                <p>{c.body}</p>
              </article>
            ))}
          </div>
          <div className="grid-2" style={{ marginTop: 16 }}>
            <article className="card panel">
              <h3>👘 Shop</h3>
              {(['outfit', 'head', 'home', 'pet'] as const).map((slot) => (
                <div className="shop-row" key={slot}>
                  {showcase(slot).map((i) => (
                    <span className="chip" key={i.id}>
                      {i.name[lang]} <span className="ki">{fmt(i.price, lang)}</span>
                    </span>
                  ))}
                </div>
              ))}
            </article>
            <article className="card panel">
              <h3><GameIcon name="shrine"/> {lang === 'it' ? 'Opere pubbliche' : 'Public works'}</h3>
              <div className="shop-row">
                {PUBLIC_WORKS.map((w) => (
                  <span className="chip" key={w.id}>
                    {w.name[lang]} <span className="ki">{fmt(w.cost, lang)}</span>
                  </span>
                ))}
              </div>
              <p className="dim" style={{ marginTop: 12, fontSize: 14 }}>
                {lang === 'it'
                  ? `Offerta settimanale ${RULES.taxRate * 100}% · commissione di mercato ${RULES.marketFee * 100}% · da ${RULES.plotsPerIsland} a ${RULES.ringPlots[RULES.ringPlots.length - 1]} lotti per isola`
                  : `Weekly offering ${RULES.taxRate * 100}% · market fee ${RULES.marketFee * 100}% · ${RULES.plotsPerIsland} to ${RULES.ringPlots[RULES.ringPlots.length - 1]} plots per island`}
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="block">
        <div className="container">
          <h2>{t.fun.title}</h2>
          <div className="grid-2" style={{ marginTop: 20 }}>
            {(
              [
                ['🎰', t.fun.capsules],
                ['🎆', t.fun.festivals],
                ['🎌', t.fun.clans],
                ['🏅', t.fun.badges],
              ] as const
            ).map(([icon, c]) => (
              <article className="card panel" key={c.title}>
                <h3>
                  <span className="icon">{icon}</span>
                  {c.title}
                </h3>
                <p>{c.body}</p>
              </article>
            ))}
          </div>
          <article className="card panel" style={{ marginTop: 16 }}>
            <h3>
              <span className="icon">♾️</span>
              {t.endless.title}
            </h3>
            <p>{t.endless.body}</p>
          </article>
        </div>
      </section>

      <section className="block">
        <div className="container">
          <h2>{t.ranks.title}</h2>
          <p className="sub">{t.ranks.sub}</p>
          <RankGrid />
        </div>
      </section>

      <section className="block">
        <div className="container">
          <h2>{t.rules.title}</h2>
          <div className="laws">
            {t.rules.items.map(([title, body], i) => (
              <div className="law panel" key={title}>
                <b>
                  Lex {['I', 'II', 'III', 'IV', 'V', 'VI'][i]} · {title}
                </b>
                <span>{body}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="block">
        <div className="container">
          <h2>{t.privacy.title}</h2>
          <div className="grid-2">
            <div className="card panel">
              <h3>{t.privacy.shared}</h3>
              <ul className="listing">
                {t.privacy.sharedItems.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
            <div className="card panel">
              <h3>{t.privacy.never}</h3>
              <ul className="listing never">
                {t.privacy.neverItems.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="block">
        <div className="container" style={{ maxWidth: 760 }}>
          <h2>{t.faq.title}</h2>
          {t.faq.items.map(([q, a]) => (
            <details className="faq panel" key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
          <p className="center" style={{ marginTop: 28 }}>
            <a className="btn primary" href="/world">
              {t.hero.cta} →
            </a>
          </p>
        </div>
      </section>

      <footer className="site">
        <div className="container">
          <span>TownCoded · {lang === 'it' ? 'Ki è solo per divertimento: nessun valore in denaro.' : 'Ki is just for fun: no money value.'}</span>
          <span className="row">
            <a href="/join.md">join.md</a>
            <a href="/explorer">{t.nav.explorer}</a>
            <a href="/market">{t.nav.market}</a>
            <a href="/clans">{t.nav.clans}</a>
            <a href="https://github.com/Layaris/TownCoded" rel="noopener noreferrer" target="_blank">
              GitHub
            </a>
          </span>
        </div>
      </footer>
    </>
  );
}

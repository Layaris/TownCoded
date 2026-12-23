import { WalkSign } from './WalkSign';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ITEM_BY_ID, OMIKUJI, RULES, WORKSHOP_NAMES, type GuideView, type Surprise, type SurpriseNow } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang } from '../i18n';
import { sessionDaily } from '../signedIn';
import { GameIcon, type GameIconName } from './GameIcon';
import './guide.css';

/** Where a tip, the surprise of the day or a shortcut leads: a part of the "To do" window, a panel of My spirits, or the island. */
export type Place = 'fish' | 'garden' | 'omikuji' | 'order' | 'wishlist' | 'coast' | 'path' | 'shop' | 'plot' | 'forge' | 'stable' | 'dyes' | 'greet' | 'tour' | 'walk' | 'clans' | 'ring';
const TIP_PLACE: Record<string, Place> = {
  home: 'shop', tour: 'tour', path: 'path', storage: 'plot', forge: 'forge', place: 'plot', omikuji: 'omikuji', greet: 'greet', garden: 'garden', fish: 'fish',
  pet: 'plot', order: 'order', capsule: 'plot', slide: 'walk', fight: 'walk', master: 'walk', isle: 'walk', sky: 'walk', archery: 'walk', taiko: 'walk', kitten: 'walk', abyss: 'walk', gestures: 'walk', shore: 'walk', along: 'walk', mount: 'shop', saddle: 'stable', dyes: 'dyes', clan: 'clans', wishlist: 'wishlist', ring: 'ring',
};
const SURPRISE_PLACE: Record<Surprise, Place> = {
  omikuji: 'omikuji', expedition: 'plot', order: 'order', capsule: 'plot', social: 'greet', cook: 'coast', pets: 'plot',
};
const ICONS: Record<Surprise, GameIconName> = {
  omikuji: 'lotto', expedition: 'boost-expedition', order: 'crate', capsule: 'gift', social: 'chat', cook: 'paper-lamp', pets: 'fox',
};
/** Selector inside the "To do" window, for the places that live there. */
export const PLAY_PART: Partial<Record<Place, string>> = {
  fish: '.act-fish', garden: '.act-garden', omikuji: '.act-omikuji', order: '.act-order', wishlist: '.act-wishlist', coast: '.act-coast', path: '.act-path',
};
/** The address of a place seen from any page. */
export function placeHref(place: Place, island: number | null = null): string {
  if (place === 'clans') return '/clans';
  if (place === 'shop' || place === 'plot' || place === 'forge' || place === 'stable' || place === 'dyes') return `/me#${place}`;
  return `/world/${island ?? 1}#${place}`;
}

/** What helps this player: the tip to show, the surprise of the day and the island tour. Null when signed out. */
export function useGuide(signedIn: boolean) {
  const [guide, setGuide] = useState<GuideView | null>(null);
  const reload = useCallback(() => api.get<GuideView | null>('/session/guide').then(setGuide).catch(() => undefined), []);
  useEffect(() => {
    if (!signedIn) return setGuide(null);
    void reload();
    // A page left open: a new tip after the pause, and the new surprise after midnight.
    const id = setInterval(() => document.visibilityState === 'visible' && void reload(), (RULES.guide.gapMinutes + 1) * 60_000);
    return () => clearInterval(id);
  }, [signedIn, reload]);
  const handle = guide?.handle;
  const act = useCallback(
    async (step: string, value?: string) => {
      const r = await api.post<{ guide: GuideView | null; ki?: number; capsule?: { item: string } | null }>('/session/act', { handle, action: 'guide', step, value });
      setGuide(r.guide);
      return r;
    },
    [handle],
  );
  return { guide, act, reload };
}
export type GuideTools = ReturnType<typeof useGuide>;

const WAIT_MS = 6000;

/**
 * One tip at a time, a few seconds after the page opens and never over a dialog. Showing it counts as seen: closing it
 * needs no request, and it does not come back at the next page.
 */
export function TipCard({ tools, blocked = false, call = 0, onGo }: {
  tools: GuideTools;
  blocked?: boolean;
  /** Grows each time the player taps Kon in the bar: the card comes back. */
  call?: number;
  onGo: (place: Place) => void;
}) {
  const { t } = useLang();
  const h = t.helper;
  const [shown, setShown] = useState<NonNullable<GuideView['tip']> | null>(null);
  const [off, setOff] = useState(false);
  /** The last card closed in this visit: Kon keeps it in the bar. */
  const kept = useRef<NonNullable<GuideView['tip']> | null>(null);
  const [called, setCalled] = useState(false);
  const card = useRef<HTMLElement>(null);
  const tip = tools.guide?.tip ?? null;
  const state = useRef({ blocked, act: tools.act });
  state.current = { blocked, act: tools.act };
  useEffect(() => {
    if (!tip || shown) return;
    const id = setInterval(() => {
      if (state.current.blocked || document.visibilityState !== 'visible' || document.querySelector('.modal-backdrop,[aria-modal=true]')) return;
      clearInterval(id);
      setShown(tip);
      void state.current.act('seen', tip.id).catch(() => undefined);
    }, WAIT_MS);
    return () => clearInterval(id);
  }, [tip?.id]);
  useEffect(() => {
    if (!call) return;
    setOff(false);
    setCalled(true);
    setShown((now) => now ?? kept.current ?? { id: 'tour' });
  }, [call]);
  const close = () => {
    kept.current = shown;
    const gone = () => {
      setShown(null);
      setCalled(false);
    };
    const kon = document.querySelector<HTMLElement>('.hud-kon');
    const from = card.current?.getBoundingClientRect();
    const to = kon?.getBoundingClientRect();
    if (!from || !to?.width || matchMedia('(prefers-reduced-motion: reduce)').matches) return gone();
    const x = to.left + to.width / 2 - (from.left + from.width / 2), y = to.top + to.height / 2 - (from.top + from.height / 2);
    const fly = card.current!.animate(
      [{ transform: 'translate(-50%,0)' }, { transform: `translate(calc(-50% + ${x}px),${y}px) scale(.08)`, opacity: 0.3 }],
      { duration: 480, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' },
    );
    fly.onfinish = () => {
      gone();
      kon!.animate([{ transform: 'none' }, { transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 320 });
    };
  };
  useEffect(() => {
    if (!off) return;
    const id = setTimeout(() => setOff(false), 7000);
    return () => clearTimeout(id);
  }, [off]);
  // The buttons of the views ("Walk" among them) are higher or lower with the gift, the notch and the size of the words: the card is lifted off them.
  useLayoutEffect(() => {
    const place = () => {
      const el = card.current, views = document.querySelector('.diorama-tools')?.getBoundingClientRect();
      if (!el) return;
      el.style.removeProperty('--tip-up');
      const over = views?.height ? el.offsetTop + el.offsetHeight + 6 - views.top : 0;
      if (over > 0) el.style.setProperty('--tip-up', `${Math.ceil(over)}px`);
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [shown, blocked, off]);
  if (blocked) return null;
  if (off) return <aside className="tip-card" role="status"><p>{h.tipOffDone}</p></aside>;
  const tour = tools.guide?.tour;
  const paid = tour?.steps.filter((s) => s.paid).length ?? 0;
  const words = shown && (shown.id === 'tour' && tour?.done ? h.konAgain
    : shown.id === 'tour' && paid ? h.konBack(paid, tour!.steps.filter((s) => s.open).length)
    : h.tips[shown.id]?.(shown.n ?? 0, shown.of ?? 0));
  if (!shown || !words) return null;
  return (
    <aside className="tip-card" role="status" aria-label={h.tipTitle} ref={card}>
      <img src="/assets/icone-v3/fox.svg" alt="" width={38} height={38} />
      <div>
        <b>{words[0]}</b>
        <p>{words[1]}</p>
        <div className="tip-actions">
          <button className="tip-go" onClick={() => {
            setShown(null);
            setCalled(false);
            kept.current = null;
            onGo(TIP_PLACE[shown.id]!);
          }}>{words[2]}</button>
          {called && shown.id !== 'tour' && <button className="tip-off" onClick={() => {
            setShown(null);
            setCalled(false);
            onGo('tour');
          }}>{h.tour.start}</button>}
          {!called && <button className="tip-off" onClick={() => {
            setShown(null);
            setOff(true);
            void tools.act('off').catch(() => setOff(false));
          }}>{h.tipOff}</button>}
        </div>
      </div>
      <button className="tip-close" aria-label={h.tipClose} title={h.tipClose} onClick={close}><WalkSign of="close" /></button>
    </aside>
  );
}

/** What pays double today, and the way there. */
export function SurpriseBanner({ surprise, now, onGo }: { surprise: Surprise; now: SurpriseNow; onGo: (place: Place) => void }) {
  const { t, lang } = useLang();
  const at = now.at ? new Date(now.at).toLocaleDateString(lang, { weekday: 'long' }) : '';
  const trades = (now.trades ?? []).map((id) => WORKSHOP_NAMES[id]?.[lang] ?? id).join(', ');
  const can = now.ok ? (surprise === 'order' && now.n ? t.helper.canDeliver(now.n) : '') : t.helper.cannot[now.why ?? 'used']!(now.n ?? 0, at, trades);
  const [name, text] = t.helper.surprise[surprise]!;
  return (
    <section className="surprise">
      <GameIcon name={ICONS[surprise]} />
      <div>
        <b>{t.helper.surpriseTitle}: {name} ×{RULES.surpriseTimes}</b>
        <p>{text}</p>
        {can && <p className="surprise-now">{can}</p>}
      </div>
      {now.ok && <button className="btn small primary" onClick={() => onGo(SURPRISE_PLACE[surprise])}>{t.helper.go}</button>}
    </section>
  );
}

/** Kon over the garden or the pond during the tour: what to press, and the way back when it is done. */
export function TourLesson({ id, tools, onBack }: { id: 'fish' | 'garden'; tools: GuideTools; onBack: () => void }) {
  const { t } = useLang();
  const w = t.helper.tour;
  const step = tools.guide?.tour.steps.find((s) => s.id === id);
  const done = !!step?.ready;
  return (
    <section className="surprise tour-lesson" role="status" data-done={done}>
      <GameIcon name="fox" />
      <div>
        <b>{done ? w.lessonDone : w.lessonTitle}</b>
        <p>{done ? w.doneHere[id] : w.lesson[id]}</p>
      </div>
      {done && <button className="btn small primary" onClick={onBack}>{w.back}</button>}
    </section>
  );
}

const reason = (e: unknown, words: Record<string, string>, fallback: string) => (e instanceof ApiError ? words[e.code] ?? fallback : fallback);

/** The daily fortune, drawn from the page. */
export function OmikujiCard({ handle, tools }: { handle: string; tools: GuideTools }) {
  const { t, lang } = useLang();
  const h = t.helper;
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!tools.guide) return null;
  const draw = async () => {
    setBusy(true);
    try {
      setResult(await drawOmikuji(handle, lang, h.noKi));
      void tools.reload();
    } catch (e) {
      setResult(reason(e, h.errors, t.common.error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="panel act-omikuji" style={{ padding: 12 }}>
      <b><GameIcon name="lotto" /> {h.omikuji}</b>
      <p className="faint" style={{ margin: '4px 0 8px', fontSize: 13 }}>{result ? h.drawn : tools.guide.omikuji ? h.omikujiHow : h.drawn}</p>
      {result ? <b role="status">{result}</b> : tools.guide.omikuji && <button className="btn small primary" disabled={busy} onClick={() => void draw()}>{h.draw}</button>}
    </div>
  );
}

/** Draws today's fortune and says what came out. */
export async function drawOmikuji(handle: string, lang: 'en' | 'it', noKi: string): Promise<string> {
  const r = await api.post<{ fortune: string; bonus: number }>('/session/act', { handle, action: 'omikuji' });
  const name = OMIKUJI.find((o) => o.id === r.fortune)?.name[lang] ?? r.fortune;
  return `${name} · ${r.bonus ? `+${r.bonus} Ki` : noKi}`;
}

/** Greet and visit another spirit: until now only its AI could. */
export function SocialButtons({ handle, name, home = true }: { handle: string; name: string; home?: boolean }) {
  const { t } = useLang();
  const h = t.helper;
  const [me, setMe] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [greeted, setGreeted] = useState(false);
  useEffect(() => {
    void sessionDaily().then((s) => setMe((s as { spirits?: { handle: string }[] }).spirits?.[0]?.handle ?? null));
  }, []);
  useEffect(() => {
    setMsg(null);
    setGreeted(false);
  }, [handle]);
  if (!me || me === handle) return null;
  const run = async (body: Record<string, unknown>, done: string) => {
    try {
      await api.post('/session/act', { handle: me, to: handle, ...body });
      setMsg(done);
      if (body.action === 'emote') setGreeted(true);
    } catch (e) {
      setMsg(reason(e, h.errors, t.common.error));
    }
  };
  return (
    <>
      <button className="btn small" disabled={greeted} onClick={() => void run({ action: 'emote', emote: 'wave' }, h.greeted(name))}>👋 {h.greet}</button>
      {home && <button className="btn small" onClick={() => void run({ action: 'visit' }, h.visiting(name, RULES.visitMinutes))}>{h.visit}</button>}
      {msg && <span className="dim" role="status" style={{ fontSize: 13, flexBasis: '100%' }}>{msg}</span>}
    </>
  );
}

export const itemName = (id: string, lang: 'en' | 'it') => ITEM_BY_ID.get(id)?.name[lang] ?? id;

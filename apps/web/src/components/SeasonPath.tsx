import { useEffect, useRef, useState } from 'react';
import { ITEM_BY_ID, PATH_DAYS, RULES, isWearSlot, type PathPrize, type PathView, type SeasonTheme } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang } from '../i18n';
import { play } from '../sfx';
import { shopThumbPath } from '../shopThumbs';
import { GameIcon, type GameIconName } from './GameIcon';
import { Modal } from './Modal';
import { RewardReveal } from './RewardReveal';
import './isle.css';
import './path.css';

const ICON: Record<SeasonTheme, GameIconName> = { sakura: 'sakura', matsuri: 'firework', momiji: 'momiji', yuki: 'snow' };

interface Got {
  ki: number;
  tokens: number;
  capsules: { item: string }[];
  items: { item: string; worn: boolean; stored: boolean }[];
}

function PrizeArt({ prize }: { prize: PathPrize }) {
  if (prize.item) return <img src={shopThumbPath(prize.item)} alt="" width={256} height={256} loading="lazy" decoding="async" />;
  if (prize.tokens) return <i className="isle-coin" aria-hidden="true" />;
  return <GameIcon name={prize.capsules ? 'gift' : 'coins'} />;
}

/** The season path: a small card that opens the twelve steps. `view` comes with the activities, so it costs no request. */
export function SeasonPath({ handle, view: fresh, onChange }: { handle: string; view: PathView | undefined; onChange?: () => void }) {
  const { t, lang } = useLang();
  const w = t.path;
  const [view, setView] = useState(fresh);
  useEffect(() => setView(fresh), [fresh]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [won, setWon] = useState<{ step: number; id: string; text: string; capsule: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);
  // On a phone the path scrolls sideways: it opens where the player is.
  useEffect(() => {
    const ol = list.current;
    const here = ol?.querySelector<HTMLElement>('[data-here=true]');
    if (ol && here) ol.scrollLeft = here.offsetLeft - (ol.clientWidth - here.offsetWidth) / 2;
  }, [open]);
  if (!view) return null;

  const name = (p: PathPrize) => (p.item ? ITEM_BY_ID.get(p.item)!.name[lang] : p.tokens ? w.tokens(p.tokens) : p.capsules ? w.capsule : `${p.ki} Ki`);
  const ready = view.steps.filter((s) => s.state === 'ready');
  const next = view.steps.find((s) => s.state === 'ahead');
  const here = ready[0] ?? next ?? view.steps.at(-1)!;
  const ends = new Date(view.endsAt - 1000).toLocaleDateString(lang, { day: 'numeric', month: 'long', timeZone: 'Europe/Rome' });
  const status = ready.length ? w.ready(ready.length) : next ? w.next(name(next.prize), next.at - view.days) : w.complete;

  const collect = async (step: number) => {
    setBusy(step);
    setError(null);
    try {
      const r = await api.post<{ got: Got; path: PathView }>('/session/act', { handle, action: 'path', season: view.season, step });
      const { ki, tokens, capsules, items } = r.got;
      const item = items[0], capsule = capsules[0];
      const def = item && ITEM_BY_ID.get(item.item);
      setWon({
        step,
        id: item?.item ?? capsule?.item ?? '',
        capsule: !!capsule,
        text: def ? (item!.worn ? w.worn : isWearSlot(def.slot) ? w.wardrobe : item!.stored ? w.stored : w.placed)
          : capsule ? w.fromCapsule(ITEM_BY_ID.get(capsule.item)?.name[lang] ?? '')
          : tokens ? w.gotTokens(tokens) : view.steps[step - 1]!.prize.capsules ? w.capsuleKi(ki) : w.gotKi(ki),
      });
      setView(r.path);
      play(item ? 'levelup' : capsule ? 'rare' : 'mission');
      onChange?.();
    } catch (e) {
      setError(e instanceof ApiError ? w.errors[e.code] ?? t.tradeErrors[e.code] ?? e.message : t.common.error);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <button type="button" className="path-card" data-season={view.theme} data-ready={ready.length > 0} onClick={() => setOpen(true)}>
        <GameIcon name={ICON[view.theme]} />
        <span className="path-card-text">
          <b>{w.title}: {Math.min(view.days, PATH_DAYS)}/{PATH_DAYS}</b>
          <small>{status}</small>
          <span className="path-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (view.days / PATH_DAYS) * 100)}%` }} /></span>
        </span>
        <span className="path-card-art"><PrizeArt prize={here.prize} />{ready.length > 0 && <em className="path-dot" aria-hidden="true" />}</span>
      </button>
      {open && (
        <Modal title={w.title} onClose={() => { setOpen(false); setWon(null); setError(null); }}>
          <div className="path" data-season={view.theme}>
            <header className="path-head">
              <GameIcon name={ICON[view.theme]} />
              <div>
                <b>{w.days(view.days)}</b>
                <span>{w.seasons[view.theme]} · {w.until(ends)}</span>
              </div>
              <p data-on={view.today}>{view.today ? w.todayYes : w.todayNo}</p>
            </header>
            {won && <RewardReveal key={won.step} id={won.id} message={won.text} capsule={won.capsule} />}
            {error && <p className="error" role="alert">{error}</p>}
            {!won && <p className="path-status" role="status">{status}</p>}
            <ol className="path-steps" ref={list} tabIndex={0} aria-label={w.title}>
              {view.steps.map((s) => (
                <li key={s.step} data-state={s.state} data-item={!!s.prize.item} data-here={s === here}>
                  <span className="path-day">{s.at}</span>
                  <span className="path-art"><PrizeArt prize={s.prize} />{s.state === 'taken' && <em aria-hidden="true">✓</em>}</span>
                  <span className="path-name">{name(s.prize)}</span>
                  {s.state === 'ready'
                    ? <button className="btn small primary" disabled={busy != null} aria-label={`${w.collect}: ${name(s.prize)}`} onClick={() => void collect(s.step)}>{w.collect}</button>
                    : <small>{s.state === 'taken' ? w.taken : w.missing(s.at - view.days)}</small>}
                </li>
              ))}
            </ol>
            <ul className="path-notes">
              <li>{w.how(RULES.path.every)}</li>
              <li>{w.calm}</li>
              <li>{w.back}</li>
            </ul>
          </div>
        </Modal>
      )}
    </>
  );
}

import { WalkSign } from './WalkSign';
import { useEffect, useRef, useState, type CSSProperties, type MutableRefObject } from 'react';
import {
  BAITS, BAIT_NAMES, ITEM_BY_ID, SKY_FISH_BY_ID, isBait,
  type AnglingNews, type AnglingView, type Bait, type TreasureClue, type TreasureNews, type TreasureView, type WorldSnapshot,
} from '@towncoded/shared';
import { ApiError } from '../api';
import { useLang } from '../i18n';
import { petVoice } from '../petVoice';
import { cast, dig, onShore, onShoreNews, pull, reelIn, useShore, myLine } from '../three/shore';
import { Basket } from './Baits';
import { isleAct } from './IsleCall';
import { ShopThumb } from './ShopThumb';
import './shore.css';

/** What the walking screen asks of this part. `key`: true when the key was for it. */
export interface ShoreKeys {
  key(code: string, again: boolean): boolean;
  cast(): void;
  dig(): void;
}
const KEY = 'tc_bait';
const lastBait = (): Bait => {
  try {
    const b = localStorage.getItem(KEY);
    return isBait(b) ? b : 'rice';
  } catch {
    return 'rice';
  }
};
type Caught = Extract<AnglingNews, { type: 'caught' }>;
type Found = Extract<TreasureNews, { type: 'dug' }>;

/** Live fishing at the waterfall and the holes in search of the treasure, for whoever walks. */
export function Shore({ handle, world, near, keys, basket, onBasket, onRod, onFoot }: {
  handle: string;
  world: WorldSnapshot;
  /** Standing where one can cast. */
  near: boolean;
  keys: MutableRefObject<ShoreKeys | null>;
  basket: boolean;
  onBasket: (open: boolean) => void;
  /** The rod comes out or goes back: the other buttons make room. */
  /** Down from the cloud or the saddle. */
  onFoot: () => void;
  onRod: (out: boolean) => void;
}) {
  const { t, lang } = useLang();
  const w = t.shore;
  useShore();
  const line = myLine();
  const fishing = !!line && line.state !== 'up';
  const [bait, setBait] = useState<Bait>(lastBait);
  const [view, setView] = useState<AnglingView | null>(null);
  const [caught, setCaught] = useState<Caught | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [note, setNote] = useState('');
  const baits = view?.baits;
  const asked = useRef(false);
  const load = () => {
    asked.current = true;
    void isleAct<AnglingView>(handle, { step: 'baits' }).then(setView).catch(() => (asked.current = false));
  };
  useEffect(() => {
    if ((near || basket) && !asked.current) load();
  }, [near, basket]);
  useEffect(() => onRod(fishing), [fishing]);
  const use = (b: Bait) => {
    setBait(b);
    try {
      localStorage.setItem(KEY, b);
    } catch {
      // private window
    }
  };
  useEffect(() => {
    const own = onShoreNews((m) => {
      if (m.type === 'caught') {
        setCaught(m);
        setView((v) => (v ? { ...v, baits: m.baits } : v));
        asked.current = false;
      } else if (m.type === 'line_no') {
        if (m.why === 'bait') onBasket(true);
        else setNote(w.tooFar);
      } else if (m.type === 'dug') {
        setFound(m);
        if (m.how === 'found') asked.current = false;
      }
    });
    const all = onShore((m) => {
      if (m.type !== 'line' || m.handle !== handle) return;
      if (m.how === 'cast') {
        setCaught(null);
        setFound(null);
        setNote('');
      } else if (m.how === 'bite') setView((v) => v && { ...v, baits: { ...v.baits, [myLine()?.bait ?? 'rice']: Math.max(0, v.baits[myLine()?.bait ?? 'rice'] - 1) } });
      else if (m.how === 'lost') setNote(w.lost);
    });
    return () => {
      own();
      all();
    };
  }, [handle, w]);
  const soon = (on: unknown, clear: () => void, ms: number) => {
    useEffect(() => {
      if (!on) return;
      const id = setTimeout(clear, ms);
      return () => clearTimeout(id);
    }, [on]);
  };
  soon(note, () => setNote(''), 4500);
  soon(caught, () => setCaught(null), 9000);
  soon(found, () => setFound(null), found?.how === 'found' ? 9000 : 5500);

  const go = () => {
    if (fishing) return;
    const left = (b: Bait) => baits?.[b] ?? 0;
    const pick = left(bait) ? bait : BAITS.find(left);
    if (baits && !pick) return onBasket(true);
    onBasket(false);
    if (pick && pick !== bait) use(pick);
    onFoot();
    cast(pick ?? bait);
  };
  const spade = () => {
    if (fishing || !dig()) return;
    onFoot();
    setCaught(null);
    setFound(null);
  };
  keys.current = {
    cast: go,
    dig: spade,
    key(code, again) {
      if (fishing && (code === 'KeyE' || code === 'Space')) {
        if (!again) pull();
        return true;
      }
      if (code !== 'KeyB') return false;
      if (!again) spade();
      return true;
    },
  };
  useEffect(() => () => void (keys.current = null), [keys]);

  const now = line?.state === 'bite' || line?.state === 'tug';
  const fish = caught && SKY_FISH_BY_ID.get(caught.fish);
  return (
    <>
      {fishing && (
        <section className="shore-rod" aria-live="polite">
          <p>{line.state === 'wait' ? (line.missed ? w.early : w.waiting) : line.state === 'bite' ? w.bite : line.state === 'tug' ? w.tug : line.missed ? w.missed : w.hold}</p>
          {line.of > 1 && <span className="shore-pips" aria-label={`${line.n}/${line.of}`}>{Array.from({ length: line.of }, (_, i) => <i key={i} data-on={i < line.n - (line.state === 'tug' ? 1 : 0)} />)}</span>}
          <button className="shore-pull" data-now={now} key={`${line.state}:${line.since}`} style={{ '--ms': `${line.ms}s` } as CSSProperties} aria-label={w.pull} onPointerDown={(e) => {
            e.preventDefault();
            pull();
          }} onClick={(e) => e.detail === 0 && pull()}>
            <b>{w.pull}</b><kbd>E</kbd>
          </button>
          <small>{line.state === 'wait' ? `${BAIT_NAMES[line.bait].icon} ${BAIT_NAMES[line.bait][lang]}` : w.slack(line.left)}</small>
          <button className="shore-in" onClick={reelIn}>{w.reelIn}</button>
        </section>
      )}
      {near && !fishing && !basket && !caught && (
        <button className="shore-basket" onClick={() => onBasket(true)}>{BAITS.map((b) => <span key={b}>{BAIT_NAMES[b].icon} {baits?.[b] ?? '…'}</span>)}<b>{w.basket}</b></button>
      )}
      {caught && fish && !fishing && (
        <section className="walk-card shore-caught" data-tier={fish.tier} role="status">
          <small>{w.tiers[fish.tier]}</small>
          <h2>{fish.name[lang]}</h2>
          <p><b>{caught.size} cm</b>{caught.record ? <em>{w.record}</em> : caught.best && !caught.fresh ? <em>{w.best}</em> : null}{caught.fresh && <em>{w.fresh}</em>}</p>
          <p>{caught.tokens ? t.isle.got(caught.tokens) : t.isle.capped}</p>
          {caught.trophy && <p>{w.trophy(ITEM_BY_ID.get('gyotaku_board')?.name[lang] ?? '')}</p>}
        </section>
      )}
      {found && !fishing && (found.how === 'found' ? (
        <section className="walk-card shore-caught" data-tier={3} role="status">
          <small>{found.first ? w.firstToday : w.treasure}</small>
          <h2>{w.foundIt}</h2>
          <p>{found.tokens ? t.isle.got(found.tokens) : t.isle.capped}{found.bait && <> · {BAIT_NAMES[found.bait].icon} {BAIT_NAMES[found.bait][lang]}</>}</p>
        </section>
      ) : <p className="walk-hint shore-dug" data-how={found.how} role="status">{found.how === 'done' ? w.already : <><b>{w.warmth[found.how]}</b> {found.how !== 'hot' && <Clue clue={found.clue} world={world} />}</>}</p>)}
      {note && !fishing && <p className="walk-hint" role="status">{note}</p>}
      {basket && !fishing && (
        <section className="walk-card fight-panel isle-panel shore-panel" aria-label={w.basket}>
          <button className="fight-close" aria-label={t.isle.close} onClick={() => onBasket(false)}><WalkSign of="close" /></button>
          <h2>{w.title}</h2>
          <Basket handle={handle} view={view} onView={setView} bait={bait} onBait={use} onCast={near ? go : undefined} />
        </section>
      )}
    </>
  );
}

/** Where the treasure is, in words. */
export function Clue({ clue, world }: { clue: TreasureClue; world: WorldSnapshot }) {
  const w = useLang().t.shore;
  const slot = clue.by.startsWith('home:') ? Number(clue.by.slice(5)) : null;
  const plot = slot == null ? null : world.plots.find((p) => p.slot === slot);
  const who = plot && world.agents.find((a) => a.ownerTag === plot.ownerTag);
  return <>{(clue.close ? w.clueNear : w.clueFar)(slot == null ? w.by[clue.by] ?? '' : w.byHome(who?.name ?? '…'))}</>;
}

interface Pets {
  along: number | null;
  pets: { id: number; item: string; busy: boolean }[];
}
/** What there is to explore on foot: the clue of the treasure, the baits, the pet that comes along. */
export function Explore({ handle, world, treasure, onBasket }: { handle: string; world: WorldSnapshot; treasure: TreasureView; onBasket: () => void }) {
  const { t, lang } = useLang();
  const w = t.shore;
  const [pets, setPets] = useState<Pets | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => void isleAct<Pets>(handle, { step: 'pets' }).then(setPets).catch(() => undefined), [handle]);
  const follow = async (id: number | null, item?: string) => {
    try {
      setPets(await isleAct<Pets>(handle, { step: 'follow', inventory: id }));
      if (item) petVoice(item);
      setNote('');
    } catch (e) {
      setNote(e instanceof ApiError ? w.errors[e.code] ?? t.common.error : t.common.error);
    }
  };
  return (
    <div className="shore-explore">
      <h3>🗝️ {w.treasure}</h3>
      <p>{treasure.found ? w.already : <><b><Clue clue={treasure.clue} world={world} /></b> {w.digHow}</>}</p>
      {treasure.first && <p><small>{w.firstBy(treasure.first.name)}</small></p>}
      <h3>🐾 {w.along}</h3>
      {note && <p role="alert" className="isle-note">{note}</p>}
      {pets && (pets.pets.length ? (
        <>
          <p>{w.alongHow}</p>
          <div className="shore-pets" role="radiogroup" aria-label={w.along}>
            <button role="radio" aria-checked={pets.along == null} onClick={() => void follow(null)}><i>🏡</i><small>{w.nobody}</small></button>
            {pets.pets.map((p) => (
              <button key={p.id} role="radio" aria-checked={pets.along === p.id} disabled={p.busy} title={p.busy ? w.away : undefined} onClick={() => void follow(p.id, p.item)}>
                <ShopThumb id={p.item} color={ITEM_BY_ID.get(p.item)?.color ?? '#888'} label="" />
                <small>{ITEM_BY_ID.get(p.item)?.name[lang]}</small>
              </button>
            ))}
          </div>
        </>
      ) : <p>{w.noPets}</p>)}
      <h3>🎣 {w.title}</h3>
      <p>{w.where}</p>
      <button onClick={onBasket}>{w.openBasket}</button>
    </div>
  );
}

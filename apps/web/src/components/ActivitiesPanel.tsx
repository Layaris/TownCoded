import { FairPanel } from './FairPanel';
import { VoyagePanel } from './VoyagePanel';
import { CoastPanel, measures } from './CoastPanel';
import { chargedCasts, type Specimen } from '@towncoded/shared';
import { GameIcon } from './GameIcon';
import { SeasonPath } from './SeasonPath';
import { detailedGraphics, graphicsAssets } from '../three/graphics';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ALBUM_BY_ID, ALBUM_PAGES, CROPS, FISH, GARDENS, ITEM_BY_ID, RODS, RULES, type AlbumEntry } from '@towncoded/shared';
import { askConfirm } from './ConfirmHost';
import { api, ApiError, type Activities } from '../api';
import { duration, useLang } from '../i18n';
import { WorkshopPanel } from './WorkshopPanel';
import { WishlistPanel } from './WishlistPanel';
import { ChallengeCard } from './ChallengeCard';
import { play, sfxLabel, useSfx } from '../sfx';

const FishingPool = lazy(() => import('../three/FishingPool').then(m => ({ default: m.FishingPool })));

type Rod = 'idle' | 'waiting' | 'bite' | 'reeling';
/** How long the "❗ Pull!" window stays open. */
const BITE_MS = 1300;

interface Result {
  icon: string;
  title: string;
  art?: string;
  ki?: number;
  isNew?: boolean;
  up?: string;
  bad?: boolean;
}

/** Progress to the next level, given the total done and the thresholds. */
function progress(total: number, level: number, levels: readonly number[]) {
  const next = levels[level + 1];
  if (next == null) return null;
  const from = levels[level]!;
  return { done: total - from, need: next - from, left: next - total };
}

/**
 * Fishing at the island edge and a garden bed: small things to do from the phone.
 * Fishing is a timing game played in the browser; the server still decides the catch and enforces the
 * daily casts and the rest time. The cast is used up on the server when the line goes in, so a missed bite
 * (too early, too late, or the page closed) costs it: only a pull in time claims the catch.
 * The rod and the garden get better with use (levels decided by the server from the totals).
 */
const NightArchipelago = lazy(() => import('./NightArchipelago'));

export function ActivitiesPanel({ handle, onChange }: { handle: string; onChange: () => void }) {
  const { t, lang } = useLang();
  const a = t.activities;
  const [data, setData] = useState<Activities | null>(null);
  const [rod, setRod] = useState<Rod>('idle');
  const [fishOut, setFishOut] = useState<Result | null>(null);
  const [gardenOut, setGardenOut] = useState<Result | null>(null);
  const [now, setNow] = useState(Date.now());
  const [explore, setExplore] = useState(false);
  const [showAlbum, setShowAlbum] = useState(false);
  const [sfx, toggleSfx] = useSfx();
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const [failed, setFailed] = useState(false);
  const load = async () => {
    setFailed(false);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        setData(await api.get<Activities>(`/session/activities/${handle}`));
        return;
      } catch {
        if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 750));
      }
    }
    setFailed(true);
  };
  const reloadedAt = useRef(0);
  const resetsAt = data?.missions.resetsAt ?? 0;
  useEffect(() => {
    if (!resetsAt || now < resetsAt + 1000 || reloadedAt.current === resetsAt) return;
    reloadedAt.current = resetsAt;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, resetsAt]);
  useEffect(() => {
    void load();
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(id);
      clear();
    };
  }, [handle]);

  const post = async (body: Record<string, unknown>) => {
    const r = await api.post<Record<string, unknown>>('/session/act', { handle, ...body });
    await load();
    onChange();
    return r;
  };
  // The player's language when the code has a text (boosts, garden, fishing), else the server's own message.
  const fail = (e: unknown): Result => ({ icon: '⚠️', title: e instanceof ApiError ? t.tradeErrors[e.code] ?? e.message : t.common.error, bad: true });

  /** The bite was missed: the cast is already used up on the server; just close it there. */
  const missed = (title: string, icon: string) => {
    clear();
    setFishOut({ icon, title, bad: true });
    play('escape');
    setRod('reeling');
    void post({ action: 'fish', step: 'miss' }).catch(() => void load()).finally(() => setRod('idle'));
  };
  const cast = async () => {
    clear();
    setFishOut(null);
    setRod('reeling');
    try {
      // Uses up the cast now: missing the bite later costs it.
      // Do not spend the server's reel window waiting for a second round trip.
      const cast = await api.post<{ left: number; nextAt: number; cursor?: number; ready?: number }>('/session/act', { handle, action: 'fish', step: 'cast' });
      setData(prev => prev && ({ ...prev, fish: { ...prev.fish, left: cast.left, nextAt: cast.nextAt, cursor: cast.cursor, ready: cast.ready } }));
    } catch (e) {
      setRod('idle');
      setFishOut(fail(e));
      void load();
      return;
    }
    setRod('waiting');
    play('cast');
    const wait = 2000 + Math.random() * 4000;
    timers.current.push(
      setTimeout(() => {
        setRod('bite');
        play('bite');
        navigator.vibrate?.(80);
        timers.current.push(setTimeout(() => missed(a.escaped, '💨'), BITE_MS));
      }, wait),
    );
  };
  const tap = async () => {
    if (rod === 'idle') return cast();
    if (rod === 'waiting') return missed(a.tooEarly, '🫧');
    if (rod !== 'bite') return;
    clear();
    setRod('reeling');
    try {
      const r = await post({ action: 'fish', step: 'reel' });
      const kind = ALBUM_BY_ID.get(String(r.species));
      const sample = r.specimen as (Specimen & { record: boolean; personal: boolean }) | undefined;
      const rodUp = r.rodUp ? RODS[Number(r.rod)] : null;
      setFishOut({
        icon: kind?.icon ?? '🐟',
        art: kind?.id,
        title: r.gold ? a.goldFish(kind?.name[lang] ?? '') : r.legendary ? a.legendaryTitle : (kind?.name[lang] ?? ''),
        ki: Number(r.ki),
        isNew: Boolean(r.newSpecies),
        up: [sample && measures(sample.grams, sample.mm, lang), sample?.record ? t.coast.record : sample?.personal ? t.coast.personal : '', rodUp ? a.rodUp(`${rodUp.icon} ${rodUp.name[lang]}`) : '', r.amulet ? a.amuletFound : ''].filter(Boolean).join(' · ') || undefined,
      });
      play(rodUp || r.amulet || r.gold ? 'levelup' : Number(r.tier) >= 2 ? 'rare' : 'catch');
    } catch (e) {
      setFishOut(fail(e));
    }
    setRod('idle');
  };
  /** A boost (Ki burned to skip a wait), confirmed first; the result shows where the wait was. */
  const boost = async (kind: 'garden' | 'fish', price: number, what: string, show: (r: Result) => void) => {
    if (!(await askConfirm(t.spend.boostConfirm(what, price)))) return;
    try {
      await post({ action: 'boost', kind, price });
      show({ icon: '⚡', title: t.spend.boostDone(price) });
      play('levelup');
    } catch (e) {
      show(fail(e));
    }
  };
  const gardenAct = async (step: 'plant' | 'water' | 'harvest', seed?: string) => {
    try {
      const r = await post({ action: 'garden', step, ...(seed ? { seed } : {}) });
      if (step === 'plant') {
        setGardenOut({ icon: r.watered ? '🌧' : '🌰', title: r.watered ? a.plantedRain : a.planted });
        play('plant');
      } else if (step === 'water') {
        setGardenOut({ icon: '💧', title: a.watered });
        play('plant');
      } else {
        const crop = ALBUM_BY_ID.get(String(r.crop));
        const up = r.gardenUp ? GARDENS[Number(r.gardenLevel)] : null;
        setGardenOut({
          icon: crop?.icon ?? '🥕',
          art: crop?.id,
          title: r.gold ? a.goldCrop(crop?.name[lang] ?? '') : (crop?.name[lang] ?? ''),
          ki: Number(r.ki),
          isNew: Boolean(r.newCrop),
          up: [up ? a.gardenUp(`${up.icon} ${up.name[lang]}`) : '', r.amulet ? a.amuletFound : ''].filter(Boolean).join(' · ') || undefined,
        });
        play(up || r.amulet || r.gold ? 'levelup' : 'harvest');
      }
    } catch (e) {
      setGardenOut(fail(e));
    }
  };

  if (failed) return <div role="alert">{t.common.error} <button className="btn small" onClick={load}>{t.vive.retry}</button></div>;
  if (!data) return <p className="faint">{t.common.loading}</p>;
  // The API may be a tick ahead of the UI. Use the same count for the reserve, action and paid boost.
  const accrued = data.fish.cursor == null ? Number(data.fish.nextAt <= now) : chargedCasts(data.fish.cursor, now);
  const ready = Math.min(data.fish.left, Math.max(data.fish.ready ?? 0, accrued));
  const canFish = ready > 0;
  const waitFish = canFish || !data.fish.left ? 0 : Math.ceil(Math.max(1, data.fish.nextAt - now) / 60_000) * 60_000;
  const g = data.garden;
  const growing = g.readyAt != null && g.readyAt > now;
  const pct = g.plantedAt != null && g.readyAt != null
    ? Math.max(0, Math.min(100, ((now - g.plantedAt) / Math.max(1, g.readyAt - g.plantedAt)) * 100))
    : 0;
  const step = g.plantedAt == null ? 0 : growing ? 1 : 2;
  const plant = g.plantedAt == null ? '🟫' : !growing ? '🥕' : pct < 40 ? '🌰' : '🌱';
  const rodInfo = RODS[data.fish.rod]!;
  const rodNext = progress(Number(data.fish.total), data.fish.rod, RULES.rodLevels);
  const gardenInfo = GARDENS[g.level]!;
  const gardenNext = progress(Number(g.total), g.level, RULES.gardenLevels);
  const rodLabel =
    rod === 'bite' ? a.pull : rod === 'waiting' ? a.waiting : rod === 'reeling' ? '🎣…' : waitFish > 0 ? a.rest(duration(waitFish, lang)) : data.fish.left === 0 ? a.tomorrow : a.cast;
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn small" onClick={toggleSfx} aria-pressed={sfx} title={sfx ? a.sfxOff : a.sfxOn}>
          {sfxLabel(sfx)} {a.sfx}
        </button>
      </div>
      {data.path && <div className="act-path"><SeasonPath handle={handle} view={data.path} onChange={() => { void load(); onChange(); }} /></div>}
      <div className="panel act-fish" style={{ padding: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b className="activity-title"><GameIcon name="boost-fish" /> {a.fishing}</b>
          <span className="faint" style={{ fontSize: 12 }}>{a.fishLeft(data.fish.left, data.fish.perDay ?? RULES.fishPerDay)}</span>
        </div>
        <div className="cast-bank">
          {t.coast.ready} · {ready}
          {Array.from({ length: RULES.fishReserve }, (_, i) => <i key={i} className={i < ready ? 'filled' : ''} aria-hidden="true" />)}
        </div>
        <Level icon={rodInfo.icon} name={rodInfo.name[lang]} level={data.fish.rod} max={RODS.length} next={rodNext} unit="🐟" hint={a.rodHint} />
        <button
          type="button"
          className={`fishing-water ${rod}${detailedGraphics ? ' fishing-diorama' : ''}`}
          data-light={data.biting?.night ? 'night' : 'day'}
          disabled={(!canFish && rod === 'idle') || rod === 'reeling'}
          onClick={tap}
          aria-label={rodLabel}
        >
          {fishOut && rod === 'idle' ? (
            <ResultCard r={fishOut} />
          ) : detailedGraphics ? (
            <>
            {(canFish || rod !== 'idle') && <Suspense fallback={null}><FishingPool phase={rod} /></Suspense>}
            <span className="fishing-marker" aria-hidden="true">
              {rod === 'bite' && <span className="ripple" />}
              <span className="fishing-bobber"><i /></span>
              {rod === 'bite' && <span className="fishing-bite-sign">!</span>}
            </span>
            </>
          ) : (
            <>
              <span className="float">{rod === 'bite' ? '❗' : '🎐'}</span>
              {rod === 'bite' && <span className="ripple" />}
            </>
          )}
        </button>
        <span className="sr-only" aria-live="assertive">{rod === 'bite' ? a.pull : ''}</span>
        {rod === 'idle' && !canFish && data.boosts && (
          <span className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {data.boosts.fish.left > 0 && data.boosts.fish.price != null ? (
              <button className="btn small" onClick={() => void boost('fish', data.boosts!.fish.price!, t.spend.boostFishWhat, setFishOut)}>
                <GameIcon name="boost-fish" /> {t.spend.boostFish(data.boosts.fish.price).slice(2).trimStart()}
              </button>
            ) : (
              <span className="faint" style={{ fontSize: 12 }}>{t.spend.boostNone}</span>
            )}
            {data.boosts.fish.left > 0 && <span className="faint" style={{ fontSize: 12 }}>{t.spend.boostLeft(data.boosts.fish.left)}</span>}
          </span>
        )}
        <button className={`btn small fishing-action ${rod === 'bite' ? 'primary pull' : rod === 'waiting' ? '' : 'primary'}`} disabled={(!canFish && rod === 'idle') || rod === 'reeling'} onClick={tap}>
          {rodLabel}
        </button>
        {rod === 'idle' && !fishOut && <p className="faint" style={{ margin: '8px 0 0', fontSize: 13 }}>{a.fishHow}</p>}
        {data.biting && (
          <p className="faint" style={{ margin: '6px 0 0', fontSize: 12 }}>
            {a.bitingNow([data.biting.night ? a.night : a.day, data.biting.rain ? a.rain : '', a.seasons[data.biting.theme] ?? ''].filter(Boolean).join(' · '))}
          </p>
        )}
        {data.workFish && (
          <div className="manage" style={{ marginTop: 8, fontSize: 13 }}>
            <b><GameIcon name="carps"/> {a.workRod}</b>
            <p className="faint" style={{ margin: '2px 0 0' }}>{a.workRodHow(data.workFish.today, data.workFish.perDay)}</p>
            {data.workFish.last && (
              <p style={{ margin: '2px 0 0' }}>
                {a.workRodLast(`${ALBUM_BY_ID.get(data.workFish.last.species)?.icon ?? '🐟'} ${ALBUM_BY_ID.get(data.workFish.last.species)?.name[lang] ?? data.workFish.last.species}`, duration(Math.max(0, now - data.workFish.last.at), lang))}
              </p>
            )}
          </div>
        )}
      </div>
      <div className="panel act-garden" style={{ padding: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b className="activity-title"><GameIcon name="boost-garden" /> {a.garden}</b>
          <span className="faint" style={{ fontSize: 12 }}>{a.gardenLeft(g.left, RULES.gardenPerDay)}</span>
          {!detailedGraphics && <span className="garden-plant" aria-hidden="true">{plant}</span>}
        </div>
        <Level icon={gardenInfo.icon} name={gardenInfo.name[lang]} level={g.level} max={GARDENS.length} next={gardenNext} unit="🧺" hint={a.gardenHint} />
        {detailedGraphics && (
          <img className="garden-illustration" src={`${graphicsAssets}/attivita/orto-${step + 1}-v1.webp`} alt="" width={990} height={350} loading="lazy" decoding="async" />
        )}
        {gardenOut && (
          <div className="result-box">
            <ResultCard r={gardenOut} />
          </div>
        )}
        {growing && g.boostMs ? <p className="faint" style={{ margin: '0 0 6px', fontSize: 12 }}>{a.boosted(duration(g.boostMs, lang))}</p> : null}
        <ol className="garden-steps">
          <li className={step === 0 ? 'on' : 'done'}>{a.step1}</li>
          <li className={step === 1 ? 'on' : step > 1 ? 'done' : ''}>{a.step2}</li>
          <li className={step === 2 ? 'on' : ''}>{a.step3(harvestKi(g.level, g.seed ?? RULES.gardenDefaultSeed, 0), harvestKi(g.level, g.seed ?? RULES.gardenDefaultSeed, 1))}</li>
        </ol>
        {step === 0 ? (
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {/* Planting is not possible without a plot or when today's plantings are used up: say why. */}
            {(g.hasPlot === false || g.left <= 0) && (
              <p className="faint" role="status" style={{ margin: 0, fontSize: 13, flexBasis: '100%' }}>
                {g.hasPlot === false ? a.gardenNoPlot : a.gardenNoneLeft(duration(Math.max(0, data.missions.resetsAt - now), lang))}
              </p>
            )}
            {RULES.gardenSeedIds.map((id) => (
              <button
                key={id}
                className={`btn small${id === RULES.gardenDefaultSeed ? ' primary' : ''}`}
                disabled={g.hasPlot === false || g.left <= 0}
                onClick={() => gardenAct('plant', id)}
              >
                {a.seed[id]} · {RULES.gardenSeeds[id]!.hours} h · {RULES.gardenSeeds[id]!.cost} Ki
              </button>
            ))}
          </div>
        ) : (
          <div className="stack" style={{ gap: 6 }}>
            <progress
              className="garden-progress"
              max={100}
              value={pct}
              aria-label={growing ? a.growing(duration(g.readyAt! - now, lang)) : a.harvest}
            />
            {growing && !g.watered && (
              <button className="btn small" onClick={() => gardenAct('water')}>
                💧 {a.water(RULES.gardenWaterBoost * 100)}
              </button>
            )}
            <button className="btn small primary" disabled={growing} onClick={() => gardenAct('harvest')}>
              {growing ? a.growing(duration(g.readyAt! - now, lang)) : `🥕 ${a.harvest}`}
            </button>
            {growing && data.boosts && (
              <span className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {data.boosts.garden.left > 0 && data.boosts.garden.price != null ? (
                  <button className="btn small" onClick={() => void boost('garden', data.boosts!.garden.price!, t.spend.boostGardenWhat, setGardenOut)}>
                    <GameIcon name="boost-garden" /> {t.spend.boostGarden(data.boosts.garden.price).slice(2).trimStart()}
                  </button>
                ) : (
                  <span className="faint" style={{ fontSize: 12 }}>{t.spend.boostNone}</span>
                )}
                {data.boosts.garden.left > 0 && <span className="faint" style={{ fontSize: 12 }}>{t.spend.boostLeft(data.boosts.garden.left)}</span>}
              </span>
            )}
          </div>
        )}
      </div>
      <button className="btn night-toggle" aria-expanded={explore} onClick={() => setExplore(!explore)}>{t.dusk.title} {explore ? '−' : '+'}</button>
      {explore && <Suspense fallback={<small>{t.common.loading}</small>}>
        <NightArchipelago key={handle} handle={handle} onChange={onChange}/>
      </Suspense>}
      {data.passport && data.coast && <FairPanel handle={handle} pass={data.passport} fish={data.coast.fish} pantry={data.pantry ?? {}} post={post} refresh={load}/>}
      {data.coast?.voyages && <VoyagePanel voyages={data.coast.voyages} now={now} post={post} />}
      {data.coast && <div className="act-coast"><CoastPanel coast={data.coast} now={now} pantry={data.pantry ?? {}} post={post} refresh={load} /></div>}
      {data.pantry && Object.keys(data.pantry).length > 0 && (
        <p className="faint" style={{ margin: 0, fontSize: 13 }}>
          <GameIcon name="crate"/> {a.pantry}:{' '}
          {Object.entries(data.pantry)
            .map(([id, n]) => `${ALBUM_BY_ID.get(id)?.icon ?? '🥕'} ${ALBUM_BY_ID.get(id)?.name[lang] ?? id} ×${n}`)
            .join(' · ')}
        </p>
      )}
      <button className="btn small" onClick={() => setShowAlbum((v) => !v)}>
        <GameIcon name="diary"/> {a.album(ALBUM_PAGES.reduce((n, p) => n + p.entries.filter((e) => data.album[e]).length, 0), ALBUM_PAGES.reduce((n, p) => n + p.entries.length, 0))}
      </button>
      {showAlbum && (
        <div className="panel activity-album">
          <p className="faint" style={{ margin: '0 0 8px', fontSize: 13 }}>{a.albumHint(RULES.albumReward)}</p>
          {ALBUM_PAGES.map((page) => (
            <AlbumGrid
              key={page.id}
              title={`${page.icon} ${a.albumPages[page.id] ?? page.id}`}
              prize={ITEM_BY_ID.get(page.prize)?.name[lang]}
              entries={page.id === 'fish' ? FISH : page.id === 'crops' ? CROPS : page.entries.map((id) => itemEntry(id, page.icon))}
              album={data.album}
            />
          ))}
        </div>
      )}
      {data.challenge && <ChallengeCard c={data.challenge} me={handle} />}
      {data.workshop && <div className="act-order"><WorkshopPanel w={data.workshop} act={post} reload={load} /></div>}
      {data.wishlist && <div className="act-wishlist"><WishlistPanel w={data.wishlist} act={post} /></div>}
    </div>
  );
}

function ResultCard({ r }: { r: Result }) {
  const { t } = useLang();
  return (
    <span className={`result-card${r.bad ? ' bad' : ''}`} role="status">
      <span className="result-icon" aria-hidden="true">
        {detailedGraphics && r.art && ALBUM_ILLUSTRATIONS.has(r.art) ? (
          <img src={`${graphicsAssets}/immagini-album/${r.art}.png`} alt="" />
        ) : r.icon}
      </span>
      <span className="result-text">
        <b>{r.title}</b>
        {r.ki != null && <span className="ki"> +{r.ki} Ki</span>}
        {r.isNew && <span className="result-new">{t.activities.newInAlbum}</span>}
        {r.up && <span className="result-up">{r.up}</span>}
      </span>
    </span>
  );
}

function Level({ icon, name, level, max, next, unit, hint }: { icon: string; name: string; level: number; max: number; next: ReturnType<typeof progress>; unit: string; hint: string }) {
  const { t } = useLang();
  return (
    <div className="level-row" title={hint}>
      <span className="level-name">
        {icon} {name} · {t.activities.level(level + 1, max)}
      </span>
      {next ? (
        <span className="level-next">
          <span className="bar small">
            <span style={{ width: `${(next.done / next.need) * 100}%` }} />
          </span>
          <span className="faint">{t.activities.toNext(next.left, unit)}</span>
        </span>
      ) : (
        <span className="faint">{t.activities.maxLevel}</span>
      )}
    </div>
  );
}

const ALBUM_ILLUSTRATIONS = new Set<string>([
  'cabbage', 'carp', 'corn', 'cucumber', 'daikon', 'dragon_koi', 'ebi', 'eggplant', 'kame', 'koi',
  'amago', 'ayu', 'hotaru_ika', 'iwana', 'kajika', 'sakura_masu', 'wakasagi',
  'medaka', 'namazu', 'sawagani', 'strawberry', 'sweet_potato', 'tomato', 'yamame',
]);

/** An owned-item album entry (`item:<id>`) shown like a fish or a crop. */
function itemEntry(key: string, icon: string): AlbumEntry {
  const item = ITEM_BY_ID.get(key.slice(5));
  return { id: key, icon, tier: 0, name: item?.name ?? { en: key, it: key } };
}

function AlbumGrid({ title, entries, album, prize }: { title: string; entries: readonly AlbumEntry[]; album: Record<string, number>; prize?: string }) {
  const { t, lang } = useLang();
  const have = entries.filter((e) => album[e.id]).length;
  return (
    <div style={{ marginBottom: 10 }}>
      <b style={{ fontSize: 13 }}>
        {title} · {have}/{entries.length}
      </b>
      {prize && <span className="faint" style={{ fontSize: 12 }}> · {t.activities.albumPrize(prize)}</span>}
      <div className="album-grid">
        {entries.map((e) => {
          const n = album[e.id] ?? 0;
          const mystery = !n && FISH.some(f=>f.id===e.id);
          const clue = [e.when?.theme && t.activities.seasons[e.when.theme],e.when?.night && t.activities.night,
            e.when?.rain && t.activities.rain].filter(Boolean).join(' · ') || t.atlas.any;
          return (
            <div key={e.id} className={`album-cell${n ? '' : ' missing'}`} title={n ? e.name[lang] : mystery ? clue : '???'}>
              <span className="album-icon">
                {(n || mystery) && detailedGraphics && ALBUM_ILLUSTRATIONS.has(e.id) ? (
                  <img className="album-illustration" style={mystery ? {filter:"brightness(0) opacity(.65)"}:undefined} src={`${graphicsAssets}/immagini-album/${e.id}.png`} alt="" loading="lazy" />
                ) : n ? e.icon : '❔'}
              </span>
              <span className="album-name">{n ? e.name[lang] : mystery ? clue : '???'}</span>
              {n > 0 && <span className="faint">×{n}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** What a harvest of this seed sells for at this garden level (low or high end), before rare crops and the golden one. */
function harvestKi(level: number, seed: string, end: 0 | 1): number {
  const mult = (RULES.gardenSeeds[seed] ?? RULES.gardenSeeds[RULES.gardenDefaultSeed]!).mult;
  return Math.round((RULES.gardenHarvest[end] + RULES.gardenLevelKiBonus[level]!) * RULES.gardenKiMult[level]! * mult);
}

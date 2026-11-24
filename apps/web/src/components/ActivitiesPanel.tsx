import { useEffect, useRef, useState } from 'react';
import { ALBUM_BY_ID, CROPS, FISH, RULES, type AlbumEntry } from '@towncoded/shared';
import { api, ApiError, type Activities } from '../api';
import { duration, useLang } from '../i18n';

type Rod = 'idle' | 'waiting' | 'bite' | 'reeling';
/** How long the "❗ Pull!" window stays open. */
const BITE_MS = 1300;

/**
 * Fishing at the island edge and a garden bed: small things to do from the phone.
 * Fishing is a timing game played in the browser; the server still decides the catch and enforces the
 * daily casts and the rest time, so skipping the game gains nothing. A missed bite costs no cast.
 */
export function ActivitiesPanel({ handle, onChange }: { handle: string; onChange: () => void }) {
  const { t, lang } = useLang();
  const a = t.activities;
  const [data, setData] = useState<Activities | null>(null);
  const [rod, setRod] = useState<Rod>('idle');
  const [msg, setMsg] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [showAlbum, setShowAlbum] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const load = () => api.get<Activities>(`/session/activities/${handle}`).then(setData).catch(() => setData(null));
  useEffect(() => {
    void load();
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(id);
      clear();
    };
  }, [handle]);

  const act = async (body: Record<string, unknown>, done: (r: Record<string, unknown>) => string) => {
    setMsg(null);
    try {
      const r = await api.post<Record<string, unknown>>('/session/act', { handle, ...body });
      setMsg(done(r));
      await load();
      onChange();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : t.common.error);
    }
  };

  const cast = () => {
    clear();
    setMsg(null);
    setRod('waiting');
    const wait = 2000 + Math.random() * 4000;
    timers.current.push(
      setTimeout(() => {
        setRod('bite');
        navigator.vibrate?.(80);
        timers.current.push(
          setTimeout(() => {
            setRod('idle');
            setMsg(a.escaped);
          }, BITE_MS),
        );
      }, wait),
    );
  };
  const tap = async () => {
    if (rod === 'idle') return cast();
    if (rod === 'waiting') {
      clear();
      setRod('idle');
      setMsg(a.tooEarly);
      return;
    }
    if (rod !== 'bite') return;
    clear();
    setRod('reeling');
    await act({ action: 'fish' }, (r) => {
      const kind = ALBUM_BY_ID.get(String(r.species));
      const line = r.legendary ? a.legendary(Number(r.ki)) : a.caught(kind ? `${kind.icon} ${kind.name[lang]}` : '', Number(r.ki));
      return r.newSpecies ? `${line} · ${a.newInAlbum}` : line;
    });
    setRod('idle');
  };

  if (!data) return <p className="faint">{t.common.loading}</p>;
  const waitFish = Math.max(0, data.fish.nextAt - now);
  const canFish = data.fish.left > 0 && waitFish === 0;
  const g = data.garden;
  const growing = g.readyAt != null && g.readyAt > now;
  const pct = g.plantedAt != null && g.readyAt != null ? Math.min(100, ((now - g.plantedAt) / (g.readyAt - g.plantedAt)) * 100) : 0;
  const step = g.plantedAt == null ? 0 : growing ? 1 : 2;
  const plant = g.plantedAt == null ? '🟫' : !growing ? '🥕' : pct < 40 ? '🌰' : '🌱';
  const rodLabel =
    rod === 'bite' ? a.pull : rod === 'waiting' ? a.waiting : rod === 'reeling' ? '🎣…' : waitFish > 0 ? a.rest(duration(waitFish, lang)) : data.fish.left === 0 ? a.tomorrow : a.cast;
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="panel" style={{ padding: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b>🎣 {a.fishing}</b>
          <span className="faint" style={{ fontSize: 12 }}>{a.fishLeft(data.fish.left, RULES.fishPerDay)}</span>
        </div>
        <p className="faint" style={{ margin: '4px 0 0', fontSize: 13 }}>{a.fishHow}</p>
        <button
          type="button"
          className={`fishing-water ${rod}`}
          disabled={!canFish && rod === 'idle'}
          onClick={tap}
          aria-label={rodLabel}
        >
          <span className="float">{rod === 'bite' ? '❗' : '🎐'}</span>
          {rod === 'bite' && <span className="ripple" />}
        </button>
        <button className={`btn small ${rod === 'bite' ? 'primary pull' : rod === 'waiting' ? '' : 'primary'}`} disabled={(!canFish && rod === 'idle') || rod === 'reeling'} onClick={tap}>
          {rodLabel}
        </button>
      </div>
      <div className="panel" style={{ padding: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b>🌱 {a.garden}</b>
          <span style={{ fontSize: 28, lineHeight: 1 }} aria-hidden="true">
            {plant}
          </span>
        </div>
        <ol className="garden-steps">
          <li className={step === 0 ? 'on' : 'done'}>{a.step1(RULES.gardenSeedCost)}</li>
          <li className={step === 1 ? 'on' : step > 1 ? 'done' : ''}>{a.step2(RULES.gardenHours)}</li>
          <li className={step === 2 ? 'on' : ''}>{a.step3(RULES.gardenHarvest[0], RULES.gardenHarvest[1])}</li>
        </ol>
        {step === 0 ? (
          <button className="btn small primary" onClick={() => act({ action: 'garden', step: 'plant' }, () => a.planted)}>
            {a.plant(RULES.gardenSeedCost)}
          </button>
        ) : (
          <div className="stack" style={{ gap: 6 }}>
            <div className="bar">
              <span style={{ width: `${pct}%` }} />
            </div>
            <button className="btn small primary" disabled={growing} onClick={() => act({ action: 'garden', step: 'harvest' }, (r) => {
                const crop = ALBUM_BY_ID.get(String(r.crop));
                const line = a.harvestedCrop(crop ? `${crop.icon} ${crop.name[lang]}` : '', Number(r.ki));
                return r.newCrop ? `${line} · ${a.newInAlbum}` : line;
              })}>
              {growing ? a.growing(duration(g.readyAt! - now, lang)) : `🥕 ${a.harvest}`}
            </button>
          </div>
        )}
      </div>
      {msg && <p className="dim" style={{ margin: 0 }}>{msg}</p>}
      <button className="btn small" onClick={() => setShowAlbum((v) => !v)}>
        📖 {a.album(Object.keys(data.album).length, FISH.length + CROPS.length)}
      </button>
      {showAlbum && (
        <div className="panel" style={{ padding: 12 }}>
          <p className="faint" style={{ margin: '0 0 8px', fontSize: 13 }}>{a.albumHint(RULES.albumReward)}</p>
          <AlbumGrid title={`🎣 ${a.fishing}`} entries={FISH} album={data.album} />
          <AlbumGrid title={`🌱 ${a.garden}`} entries={CROPS} album={data.album} />
        </div>
      )}
    </div>
  );
}

function AlbumGrid({ title, entries, album }: { title: string; entries: readonly AlbumEntry[]; album: Record<string, number> }) {
  const { lang } = useLang();
  const have = entries.filter((e) => album[e.id]).length;
  return (
    <div style={{ marginBottom: 10 }}>
      <b style={{ fontSize: 13 }}>
        {title} · {have}/{entries.length}
      </b>
      <div className="album-grid">
        {entries.map((e) => {
          const n = album[e.id] ?? 0;
          return (
            <div key={e.id} className={`album-cell${n ? '' : ' missing'}`} title={n ? e.name[lang] : '???'}>
              <span className="album-icon">{n ? e.icon : '❔'}</span>
              <span className="album-name">{n ? e.name[lang] : '???'}</span>
              {n > 0 && <span className="faint">×{n}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

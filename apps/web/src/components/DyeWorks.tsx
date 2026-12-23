import { Suspense, lazy, useEffect, useState, type ComponentProps } from 'react';
import { CROPS, DYES, DYE_BY_ID, RULES, cropsFor, saddleOf, tintsFor, type Dye, type DyeView } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang } from '../i18n';
import { play } from '../sfx';
import type { AvatarStage as Stage } from '../three/AvatarStage';
import './dyes.css';

const AvatarStage = lazy(() => import('../three/AvatarStage').then((m) => ({ default: m.AvatarStage })));
const crop = (id: string) => CROPS.find((c) => c.id === id)!;

/** The dye works: every colour can be tried on for free, on the clothes or on the saddle; made once, it is worn for ever. */
export function DyeWorks({ handle, stage, onChange }: { handle: string; stage: ComponentProps<typeof Stage>; onChange: () => void }) {
  const { t, lang } = useLang();
  const d = t.dyes;
  const [data, setData] = useState<DyeView | null>(null);
  const [part, setPart] = useState<'cloth' | 'saddle'>('cloth');
  /** The colour on the preview: undefined = what is worn now. */
  const [tried, setTried] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);
  useEffect(() => {
    let live = true;
    api.post<DyeView>('/session/act', { action: 'dyes', handle }).then((v) => live && setData(v), () => live && setNote({ bad: true, text: t.common.error }));
    return () => {
      live = false;
    };
  }, [handle, t]);
  if (!data) return note ? <p role="alert">{note.text}</p> : <p className="faint">{t.common.loading}</p>;

  const saddle = saddleOf(data.saddle);
  const worn = part === 'cloth' ? data.cloth : saddle?.dye ?? null;
  const shown = tried === undefined ? worn : tried;
  const dye = shown ? DYE_BY_ID.get(shown) : undefined;
  const mine = !!dye && data.have.includes(dye.id);
  const cost = tintsFor(data.tints, data.others);
  const need = (x: Dye) => Object.entries(x.crops).map(([c, n]) => `${n} ${crop(c).icon} ${crop(c).name[lang]}`);
  const missing = dye && !mine ? [
    ...(cost ? [] : [d.short(RULES.dyes.tints - data.tints - Math.floor(data.others / RULES.dyes.swap))]),
    ...Object.entries(dye.crops).filter(([c, n]) => (data.pantry[c] ?? 0) < n).map(([c, n]) => `${n - (data.pantry[c] ?? 0)} ${crop(c).icon} ${crop(c).name[lang]}`),
  ] : [];
  const act = async (body: Record<string, unknown>, done?: string) => {
    setBusy(true);
    setNote(null);
    try {
      setData(await api.post<DyeView>('/session/act', { action: 'dyes', handle, ...body }));
      if (done) {
        setNote({ bad: false, text: done });
        play('levelup');
      } else setTried(undefined);
      onChange();
    } catch (e) {
      setNote({ bad: true, text: e instanceof ApiError ? d.errors[e.code] ?? t.common.error : t.common.error });
    } finally {
      setBusy(false);
    }
  };
  const pick = (id: string | null) => {
    setTried(id);
    setNote(null);
  };
  const steed = data.mount && part === 'saddle' ? { ...data.mount, saddle: saddle ? saddle.saddle + (shown ? `~${shown}` : '') : undefined } : undefined;
  return (
    <div className="dye-works">
      <div className="dye-stage">
        <Suspense fallback={null}>
          <AvatarStage {...stage} aura={null} dye={part === 'cloth' ? shown : data.cloth} mount={steed?.kind ?? null} steed={steed} />
        </Suspense>
      </div>
      <div className="stack">
        <p className="faint">{d.intro}</p>
        <p>{d.have(data.tints, data.others)}</p>
        <div className="row dye-parts">
          {(['cloth', 'saddle'] as const).map((p) => (
            <button key={p} className="btn small" aria-pressed={part === p} disabled={p === 'saddle' && !saddle} onClick={() => { setPart(p); pick(null); setTried(undefined); }}>{d[p]}</button>
          ))}
          {!saddle && <small className="faint">{d.noSaddle}</small>}
        </div>
        <div className="dye-jars" role="group" aria-label={d.colours}>
          {DYES.map((x) => (
            <button key={x.id} aria-pressed={shown === x.id} data-mine={data.have.includes(x.id) || undefined} disabled={busy} onClick={() => pick(x.id)}>
              <i style={{ background: x.color }} />
              <span>{x.name[lang]}</span>
              <small>{data.have.includes(x.id) ? d.mine : need(x).map((n) => n.split(' ').slice(0, 2).join(' ')).join(' ')}</small>
            </button>
          ))}
        </div>
        <div className="dye-do">
          <b>{dye ? dye.name[lang] : d.plain}</b>
          {dye && !mine && (missing.length || !cost || !cropsFor(dye, data.pantry)
            ? <span className="faint">{d.needs(missing.join(', '))}</span>
            : <button className="btn primary" disabled={busy} onClick={() => void act({ step: 'make', dye: dye.id }, d.made(dye.name[lang]))}>
                {d.make([cost.tints && d.tints(cost.tints), cost.others && d.pieces(cost.others), ...need(dye)].filter(Boolean).join(', '))}
              </button>)}
          {dye && mine && shown !== worn && <button className="btn primary" disabled={busy} onClick={() => void act({ step: 'wear', what: part, dye: dye.id })}>{d.wear}</button>}
          {dye && mine && shown === worn && <span className="faint">{d.on}</span>}
          {worn && <button className="btn ghost" disabled={busy} onClick={() => void act({ step: 'wear', what: part, dye: null })}>{d.wash}</button>}
        </div>
        {note && <p role={note.bad ? 'alert' : 'status'} className={note.bad ? 'error' : undefined}>{note.text}</p>}
      </div>
    </div>
  );
}

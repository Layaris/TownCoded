import { useEffect, useState } from 'react';
import { ITEM_BY_ID, MOUNT_KINDS, RULES, TACK, nextStageHours, saddleOf, type MountKind, type MountView, type StableView, type Tack } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang } from '../i18n';
import { play } from '../sfx';
import { shopThumbPath } from '../shopThumbs';
import { Modal } from './Modal';
import './stable.css';

type Act = (body: Record<string, unknown>) => Promise<void>;

export function StableModal({ handle, onClose, onChange }: { handle: string; onClose: () => void; onChange?: () => void }) {
  const { t } = useLang();
  return (
    <Modal title={t.stable.title} onClose={onClose}>
      <StablePanel handle={handle} onChange={onChange} />
    </Modal>
  );
}

/** The stable: the album of the mounts, the one in use, eggs in the nest, and what is made for them at the forge. */
export function StablePanel({ handle, onChange }: { handle: string; onChange?: () => void }) {
  const { t, lang } = useLang();
  const s = t.stable;
  const [data, setData] = useState<StableView | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    api.post<StableView>('/session/act', { action: 'stable', handle, step: 'view' }).then((v) => live && setData(v), () => live && setError(t.common.error));
    return () => {
      live = false;
    };
  }, [handle, t]);
  const run = async (work: () => Promise<StableView>) => {
    setBusy(true);
    setError('');
    try {
      setData(await work());
      onChange?.();
    } catch (e) {
      setError(e instanceof ApiError ? s.errors[e.code] ?? t.tradeErrors[e.code] ?? t.common.error : t.common.error);
    } finally {
      setBusy(false);
    }
  };
  const act: Act = (body) => run(() => api.post<StableView>('/session/act', { action: 'stable', handle, ...body }));
  const use = (kind: MountKind | null) => run(async () => {
    await api.post('/session/wear', { handle, slot: 'mount', item: kind });
    return api.post<StableView>('/session/act', { action: 'stable', handle, step: 'view' });
  });
  if (!data) return error ? <p role="alert">{error}</p> : <p className="faint">{t.common.loading}</p>;
  const mine = new Map(data.mounts.map((m) => [m.kind, m]));
  const hatched = data.mounts.filter((m) => !m.egg);
  const first = data.mounts.find((m) => m.egg);
  return (
    <div className="stack stable-panel">
      <p className="faint">{hatched.length ? s.intro : s.introNone} {s.count(hatched.length, MOUNT_KINDS.length)}</p>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="stable-album">
        {MOUNT_KINDS.map((kind) => <Card key={kind} kind={kind} mount={mine.get(kind)} next={first?.kind === kind} busy={busy} onUse={use} />)}
      </div>
      {hatched.length > 0 && (
        <section className="stack">
          <h3>{s.tack}</h3>
          <p className="faint">{s.tackIntro(data.pieces)}</p>
          <TackList data={data} busy={busy} act={act} />
        </section>
      )}
    </div>
  );
}

function Card({ kind, mount, next, busy, onUse }: { kind: MountKind; mount?: MountView; next: boolean; busy: boolean; onUse: (kind: MountKind | null) => Promise<void> }) {
  const { t, lang } = useLang();
  const s = t.stable;
  const item = ITEM_BY_ID.get(kind)!;
  const egg = !!mount?.egg;
  const picture = shopThumbPath(egg ? `egg_${kind}` : mount && mount.stage !== 'adult' ? `${kind}-${mount.stage}` : kind);
  const hours = mount ? nextStageHours(mount.minutes) : null;
  const from = mount ? (RULES.mounts.growHours as readonly number[]).filter((h) => hours != null && h < hours).pop() ?? 0 : 0;
  return (
    <article className="stable-card panel" data-missing={!mount || undefined} data-used={mount?.used || undefined}>
      <img src={picture} alt="" loading="lazy" width={256} height={256} />
      <b>{mount ? item.name[lang] : item.found ? '???' : item.name[lang]}</b>
      {!mount ? (
        <small className="faint">{item.found ? s.never : item.seals ? s.seals(item.seals) : s.price(item.price)}</small>
      ) : egg ? (
        <>
          <progress value={mount.need - mount.egg} max={mount.need} aria-label={s.egg(mount.egg)} />
          <small className="faint">{next ? s.egg(mount.egg) : s.waits}</small>
        </>
      ) : (
        <>
          <span className="chip">{s.stage[mount.stage]}</span>
          <small>{s.skill[kind]}</small>
          {hours != null ? (
            <>
              <progress value={mount.minutes / 60 - from} max={hours - from} aria-label={s.grows(hours - mount.minutes / 60, mount.stage)} />
              <small className="faint">{s.grows(hours - mount.minutes / 60, mount.stage)}</small>
            </>
          ) : <small className="faint">{s.full}</small>}
          <button className={`btn small${mount.used ? '' : ' primary'}`} disabled={busy} onClick={() => void onUse(mount.used ? null : kind)}>{mount.used ? s.rest : s.use}</button>
        </>
      )}
    </article>
  );
}

function TackList({ data, busy, act }: { data: StableView; busy: boolean; act: Act }) {
  const { t, lang } = useLang();
  const s = t.stable;
  const used = data.mounts.find((m) => m.used && !m.egg);
  const on = (k: Tack) => !!used && (k.what === 'saddle' ? saddleOf(used.saddle)?.saddle === k.id : used[k.what]);
  return (
    <ul className="stable-tack">
      {TACK.map((k) => {
        const have = data.tack.includes(k.id);
        const missing = k.pieces - data.pieces;
        const blocked = k.what === 'banner' && !data.clan;
        return (
          <li key={k.id}>
            <i style={k.paints ? { background: `linear-gradient(135deg, ${k.paints[0]} 0 55%, ${k.paints[1]} 55% 68%, ${k.paints[4]} 68%)` } : undefined}>{k.what === 'bells' ? '🔔' : k.what === 'banner' ? '🚩' : ''}</i>
            <span>{k.name[lang]}{blocked && <small className="faint"> · {s.needClan}</small>}</span>
            {have ? (
              used
                ? <button className="btn small" disabled={busy || (blocked && !on(k))} aria-pressed={on(k)} onClick={() => void act({ step: 'wear', kind: used.kind, tack: k.id, on: !on(k) })}>{on(k) ? s.off : s.on}</button>
                : <small className="faint">{s.noneUsed}</small>
            ) : missing > 0
              ? <small className="faint">{s.missing(missing, k.pieces)}</small>
              : <button className="btn small primary" disabled={busy} onClick={() => void act({ step: 'make', tack: k.id }).then(() => play('levelup'))}>{s.make(k.pieces)}</button>}
          </li>
        );
      })}
    </ul>
  );
}

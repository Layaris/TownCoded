import { useMemo, useState, type KeyboardEvent } from 'react';
import { EXIT, MOVE_LIMIT, REALMS, RELICS, SIDE, makeMap, replay, type Realm, type VoyageView } from '@towncoded/shared';
import { ApiError } from '../api';
import { duration, useLang } from '../i18n';
import { RelicArt } from './RelicArt';
import { GameIcon } from './GameIcon';
import { play } from '../sfx';
import './voyages.css';

interface Props {
  voyages: VoyageView;
  now: number;
  post: (body: Record<string, unknown>) => Promise<unknown>;
}
const icons = { sea: 'islands', cave: 'boost-expedition', dream: 'glow' } as const;
const position = (n: number) => ({ x: n % SIDE * 20 + 10, y: Math.floor(n / SIDE) * 20 + 10 });

export function VoyagePanel(props: Props) {
  const { t: { voyages: v }, lang } = useLang();
  const [realm, setRealm] = useState<Realm>();
  const { finds, routes } = props.voyages;
  const count = Object.keys(finds).length;
  return <section className="panel voyages">
    <b className="activity-title"><GameIcon name="map" />{v.title}</b>
    <div className="voyage-switch">
      {REALMS.map(id => <button key={id} aria-expanded={realm === id} onClick={() => setRealm(realm === id ? undefined : id)}>
        <GameIcon name={icons[id]} /><b>{v[id]}</b><small>{id === 'dream' ? v.daily : v.weekly}</small>
      </button>)}
    </div>
    {realm && <Journey key={realm + routes[realm].seed} {...props} realm={realm} />}
    <details>
      <summary>{v.collection} · {count}/{Object.values(RELICS).flat().length}</summary>
      {REALMS.map(id => <div key={id}>
        <p>{v[id]}</p>
        {RELICS[id].map(key => {
          const find = finds[key];
          return <article key={key}><RelicArt id={key} locked={!find}/>
            <div><b>{v[key][0]}</b>
              {find && <small> · {new Date(find.at).toLocaleDateString(lang)} ×{find.count}</small>}
              <small>{find ? v[key][1] : v.unavailable}</small>
            </div>
          </article>;
        })}
      </div>)}
    </details>
  </section>;
}

function Journey({ voyages, realm, now, post }: Props & { realm: Realm }) {
  const { t, lang } = useLang();
  const v = t.voyages;
  const { seed, until } = voyages.routes[realm];
  const map = useMemo(() => makeMap(realm, seed), [realm,seed]);
  const [path, update] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const run = useMemo(() => replay(map, path)!, [map,path]);
  const { at, visited, keys, complete } = run;
  const best = voyages.best[realm];
  const neighbors = map.rooms[at]!;
  const visible = (n: number) => realm !== 'cave' || visited.has(n) || map.rooms[n]!.some(i => visited.has(i));
  const change = (next: number[]) => {
    setSaved(false);
    setError('');
    update(next);
  };
  const move = (n: number) => {
    if (!neighbors.includes(n) || busy || path.length >= MOVE_LIMIT || complete) return;
    if (map.keys.includes(n) && !visited.has(n)) play('catch');
    change([...path,n]);
  };
  const arrows = (e: KeyboardEvent) => {
    const delta = { ArrowUp: -SIDE, ArrowDown: SIDE, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!delta) return;
    e.preventDefault();
    if (Math.abs(delta) === 1 && Math.floor(at / SIDE) !== Math.floor((at+delta)/SIDE)) return;
    move(at + delta);
  };
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await post({ action: 'voyage', realm, seed, path });
      play('levelup');
      setSaved(true);
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'old_route' ? v.lost : t.common.error);
    } finally { setBusy(false); }
  };
  return <div className={'journey ' + realm}>
    <p>{v[(realm + 'Hint') as 'seaHint' | 'dreamHint' | 'caveHint']}</p>
    <div className="route-count" role="status">
      <b>{v.lights} · {keys}/{map.keys.length}</b><span>{v.steps} · {path.length}</span>
    </div>
    <div className="voyage-map" onKeyDown={arrows} tabIndex={0} aria-label={v[realm]} role="group">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {map.rooms.map((exits, n) => exits.map(to => {
          if (to <= n || !visible(n) || !visible(to) || map.gates.includes(n) && map.gates.includes(to)) return null;
          const a = position(n), b = position(to);
          return <line key={n+'-'+to} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={visited.has(n) && visited.has(to) ? 'lit' : ''}/>;
        }))}
      </svg>
      {map.rooms.map((_,n) => {
        const seen = visible(n);
        const next = neighbors.includes(n) && !busy && !complete && path.length < MOVE_LIMIT;
        const you = n === at;
        const icon = !seen ? null : you ? 'fox' : n === EXIT ? 'shrine' : map.gates.includes(n) ? 'preview' :
          map.keys.includes(n) && !visited.has(n) ? 'glow' : null;
        const label = !seen ? v.wall : you ? v.you : icon === 'glow' ? v.light : icon === 'shrine' ? v.end : icon === 'preview' ? v.gate : v.room;
        return <button key={n} data-room={n} data-visible={seen} data-visited={visited.has(n)} aria-current={you ? 'step' : undefined}
          aria-label={`${label} ${n+1}${next ? ' · ' + v.next : ''}`} aria-disabled={!next} tabIndex={next ? 0 : -1}
          onClick={() => move(n)}>{icon ? <GameIcon name={icon} /> : seen && visited.has(n) ? '•' : null}</button>;
      })}
    </div>
    {complete && <div className="journey-end" role="status">
      <RelicArt id={map.relic} />
      <b>{saved ? v.found : v.finish} · {v[map.relic][0]}</b>
      {saved ? <p>{v[map.relic][1]}</p> :
        <button disabled={busy} className="btn primary" onClick={() => void submit()}>{best?.seed === seed ? v.score : v.claim}</button>}
    </div>}
    {error && <p role="alert">{error}</p>}
    {path.length >= MOVE_LIMIT && !complete && <p>{v.spent}</p>}
    <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
      <button className="btn small" disabled={!path.length || busy} onClick={() => change(path.slice(0,-1))}>{v.undo}</button>
      <button className="btn small" disabled={!path.length || busy} onClick={() => change([])}>{v.restart}</button>
    </div>
    <small>{v.hint}</small>
    <small>{v.reset} {duration(Math.max(0,until-now),lang)}{best?.seed === seed && ` · ${v.best} ${best.moves}`}</small>
  </div>;
}

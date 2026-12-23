import { useState } from 'react';
import {
  CROPS,
  FAIR_GOALS,
  HOSTS,
  LANTERN_PALETTES,
  LIGHTS,
  fairLevel,
  type FestivalTable,
  type Host,
  type Passport,
  type Standing,
} from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang } from '../i18n';
import { GameIcon } from './GameIcon';
import './fair.css';

/** Who keeps the stall, photographed from the island (`scripts/creatures/hosts.py`). */
export const HostSeal = ({ host }: { host: Host }) => <img src={`/assets/towncoded-3d-v1/piazza/${host}.webp`} alt="" width={288} height={320} className="host-seal" />;
type Props = {
  pass: Passport;
  fish: number;
  handle: string;
  pantry: Record<string, number>;
  post: (body: Record<string, unknown>) => Promise<unknown>;
  refresh: () => Promise<void>;
};

function Standings({ rows, teams, past }: { rows: Standing[]; teams: boolean; past: boolean }) {
  const { t } = useLang();
  if (!rows.length) return <p>{t.fair.empty}</p>;
  return (
    <>
      {past && (
        <div className="fair-champions">
          <GameIcon name="trophy" />
          <small>{t.keepsake.ceremony}</small>
          <b>
            {rows
              .filter((r) => r.place === 1)
              .map((r) => r.name)
              .join(' · ')}
          </b>
        </div>
      )}
      <ol className="fair-ranking">
        {rows.map((r) => (
          <li key={r.name} data-top={r.place === 1}>
            <span>{r.place === 1 ? <GameIcon name="trophy" /> : r.place}</span>
            <a href={(teams ? '/clans/' : '/a/') + r.name}>{r.name}</a>
            <b>{r.points}</b>
          </li>
        ))}
      </ol>
    </>
  );
}

function Cup({ handle, pass }: { handle: string; pass: Passport }) {
  const {
    t: { fair: f, common },
  } = useLang();
  const [table, setTable] = useState<FestivalTable>();
  const [group, setGroup] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [failed, fail] = useState(false);
  const load = async (previous: boolean) => {
    setBusy(true);
    fail(false);
    try {
      setTable(await api.post<FestivalTable>('/session/act', { handle, action: 'fairTable', previous }));
    } catch {
      fail(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <h4>
        {f.cup} · {pass.season}
      </h4>
      <b>
        {f.team} · {pass.team ?? f.alone} · {f.bands[pass.band]}
      </b>
      <p>{f.bracket}</p>
      <div className="fair-nav">
        {[false, true].map((past, i) => (
          <button
            key={i}
            disabled={busy || (past && pass.season === 1)}
            aria-pressed={table?.season === pass.season - i}
            onClick={() => void load(past)}
          >
            {past ? f.past : f.live}
          </button>
        ))}
      </div>
      {busy && <p role="status">{common.loading}</p>}
      {failed && <p role="alert">{common.error}</p>}
      {table && (
        <>
          <div className="fair-row">
            <label>
              {f.podium} · {table.season}
              <select className="input" value={group} onChange={(e) => setGroup(Number(e.target.value))}>
                <option value={-1}>{f.teams}</option>
                {f.bands.map((band, i) => (
                  <option key={i} value={i}>
                    {band}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Standings
            key={group}
            past={table.season < pass.season}
            teams={group < 0}
            rows={group < 0 ? table.teams : (table.bands[group] ?? [])}
          />
        </>
      )}
    </>
  );
}
export function FairPanel({ pass, pantry, fish, handle, post, refresh }: Props) {
  const { t, lang } = useLang();
  const f = t.fair;
  const [tab, show] = useState<'tab' | 'lights' | 'scores'>('tab');
  const [selected, choose] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, tell] = useState('');
  const goods = [
    ...(fish > 0 ? [{ id: 'fish', name: t.coast.fish, count: fish }] : []),
    ...CROPS.filter((c) => pantry[c.id]).map((c) => ({ id: c.id, name: c.name[lang], count: pantry[c.id] })),
  ];
  const value = goods.find((g) => g.id === selected)?.id ?? goods[0]?.id;
  const send = async (step: 'help' | 'vote', value: string) => {
    if (busy) return;
    setBusy(true);
    tell('');
    try {
      await post({ action: 'fair', step, value, day: pass.day, island: pass.island });
      tell(step === 'vote' ? f.voted : f.earned);
    } catch (e) {
      tell(e instanceof ApiError ? (t.tradeErrors[e.code] ?? t.common.error) : t.common.error);
      await refresh();
    } finally {
      setBusy(false);
    }
  };
  const when = (ms: number) => new Date(ms).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' });
  const level = fairLevel(pass.points);
  const next = FAIR_GOALS[level];
  const colors = LANTERN_PALETTES[pass.palette];
  return (
    <details className="fair panel" id={'fair-' + handle}>
      <summary>
        <span>
          {f.title}
          <small>
            {f.point} · {pass.points}
            {next ? ' / ' + next : ''}
          </small>
        </span>
        <span className="fair-string">
          {[0, 1, 2, 1, 0].map((k, i) => (
            <i key={i} style={{ backgroundColor: colors[k] }} />
          ))}
        </span>
      </summary>
      <div className="fair-content">
        <div className="fair-host">
          <HostSeal host={pass.host} />
          <div>
            <small>{f.guest}</small>
            <b>{f[pass.host]}</b>
            <div>{f.voices[pass.host]}</div>
          </div>
        </div>
        <div className="fair-nav">
          {(['tab', 'lights', 'scores'] as const).map((k) => (
            <button
              key={k}
              disabled={busy}
              aria-pressed={tab === k}
              onClick={() => {
                show(k);
                tell('');
              }}
            >
              {f[k]}
            </button>
          ))}
        </div>
        {tab === 'tab' && (
          <>
            <h4>
              {f.passport} · {pass.marks.length}/{HOSTS.length}
            </h4>
            <div className="fair-book">
              {HOSTS.map((h) => (
                <div key={h} data-stamp={pass.marks.includes(h)}>
                  <HostSeal host={h} />
                  <small>
                    {pass.marks.includes(h) ? '✓ ' : ''}
                    {f[h]}
                  </small>
                </div>
              ))}
            </div>
            {pass.marks.length === HOSTS.length && (
              <div className="fair-champions" role="status">
                <GameIcon name="trophy" />
                <b>{f.complete}</b>
              </div>
            )}
            <p>{f.pitch}</p>
            {pass.helped ? (
              <b>{f.thanks}</b>
            ) : value ? (
              <>
                <p>
                  {f.team} · {pass.team ?? f.alone} · {f.bands[pass.band]}
                </p>
                {!pass.days && <small>{f.bracket}</small>}
                <div className="fair-row">
                  <select
                    className="input"
                    aria-label={f.choose}
                    value={value}
                    onChange={(e) => choose(e.target.value)}
                    disabled={busy}
                  >
                    {goods.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ×{g.count}
                      </option>
                    ))}
                  </select>
                  <button className="btn primary" disabled={busy} onClick={() => void send('help', value)}>
                    {f.give} ×1
                  </button>
                </div>
              </>
            ) : (
              <b>{f.none}</b>
            )}
            <small>
              {f.change} · {when(pass.nextHost)}
            </small>
          </>
        )}
        {tab === 'lights' && (
          <>
            <h4>
              <GameIcon name="ballot" /> {f.votes}
            </h4>
            <p>{f.vote}</p>
            {LIGHTS.map((k) => (
              <button
                className="fair-light"
                key={k}
                disabled={busy || pass.choice === k}
                aria-pressed={pass.choice === k}
                onClick={() => void send('vote', k)}
              >
                <span className="fair-string">
                  {LANTERN_PALETTES[k].map((color) => (
                    <i key={color} style={{ backgroundColor: color }} />
                  ))}
                </span>
                {pass.choice === k ? '✓ ' : ''}
                {f[k]}
                <b>{pass.votes[k]}</b>
              </button>
            ))}
            <b>
              {f.current} · {f[pass.palette]}
            </b>
            <small>
              {f.reset} · {when(pass.nextVote)}
            </small>
          </>
        )}
        {tab === 'scores' && <Cup handle={handle} pass={pass} />}
        {status && <p role="status">{status}</p>}
        <footer>
          <small>
            {f.stage} · {level}/{FAIR_GOALS.length} · {f.score} +{pass.days}
            <br />
            {f.schedule} · {when(pass.endsAt)}
          </small>
          <button className="btn small" disabled={busy} onClick={() => void refresh()}>
            {f.refresh}
          </button>
        </footer>
      </div>
    </details>
  );
}

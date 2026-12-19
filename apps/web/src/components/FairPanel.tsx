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

const fur = { suzu: '#f7e8d7', ren: '#e97a43', nami: '#928cae', kumo: '#ab775e' };
export function HostSeal({ host }: { host: Host }) {
  const bear = host === 'kumo';
  const rabbit = host === 'suzu';
  const fox = host === 'ren';
  return (
    <svg viewBox="0 0 72 80" width="64" height="72" aria-hidden="true" className="host-seal">
      <ellipse cx="36" cy="74" rx="24" ry="4" fill="#1c183b" opacity=".25" />
      <path d="M15 70Q16 47 36 48T57 70Q33 81 15 70Z" fill="#3c7070" stroke="#412e3c" strokeWidth="2" />
      <path d="M23 55 36 69 49 55" fill="none" stroke="#ffe7b1" strokeWidth="5" />
      {[1, -1].map((i) => (
        <g key={i} transform={i === 1 ? '' : 'translate(72 0) scale(-1 1)'} stroke="#553647" strokeWidth="2">
          {bear ? (
            <circle cx="17" cy="25" r="11" fill={fur[host]} />
          ) : rabbit ? (
            <ellipse cx="24" cy="23" rx="8" ry="21" transform="rotate(-12 24 23)" fill={fur[host]} />
          ) : (
            <path d="M10 35Q6 9 12 12L32 26" fill={fur[host]} />
          )}
          {rabbit ? (
            <ellipse cx="23" cy="18" rx="3" ry="11" fill="#f0a49a" stroke="none" />
          ) : (
            <path d="M14 31 14 19 24 26Z" fill="#ea9f96" stroke="none" />
          )}
        </g>
      ))}
      <path d="M8 43C8 13 64 13 64 43Q64 60 36 62Q8 60 8 43Z" stroke="#523345" strokeWidth="2" fill={fur[host]} />
      {fox ? (
        <path d="M9 41Q21 39 36 50Q53 37 63 41Q65 59 36 61Q8 59 9 41" fill="#fff4d5" />
      ) : (
        <ellipse cx="36" cy="51" rx="12" ry="8.5" fill="#fff4d5" />
      )}
      {[23, 49].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="40" rx="3.4" ry="4.5" fill="#342435" />
          <circle cx={x - 1} cy="38" r="1.4" fill="white" />
          <ellipse cx={x} cy="48" rx="4" ry="2" fill="#ef8084" opacity=".64" />
        </g>
      ))}
      <path d="M32 46q4-2 8 0l-4 4z" fill="#442c35" />
      <path d="M30 52q4 4 6-2 2 6 6 2" stroke="#442c35" strokeWidth="1.6" fill="none" />
      <path d="m36 23 2 4 4 1-4 2-2 4-2-4-4-2 4-1z" fill="#fff1ac" />
    </svg>
  );
}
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

import { GameIcon } from './GameIcon';
import { lastFrame } from '../renderStats';
import { askConfirm } from './ConfirmHost';
import { useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import { duration, useLang } from '../i18n';
import { modelName } from '../modelName';

interface OpenSession {
  id: string;
  handle: string;
  name: string;
  ai: string;
  startedAt: number;
}

interface AdminData {
  resources?:{since:number; calls:number; hits:number; builds:number; databaseBytes:number; sockets:number};
  sessions: OpenSession[];
  stuck: { handle: string; name: string; workingSince: number }[];
  now: number;
  ghostAfterMinutes: number;
  autoCloseMinutes: number;
  audit?: { at: number; chain: boolean; supply: boolean } | null;
  backup?: { at: number; key: string | null; bytes: number; bookmark: string | null; error?: string } | null;
  errors?: { days: { day: string; total: number; ops: Record<string, number> }[]; last: { at: number; op: string } | null };
  reads?: { days: { day: string; rows: number; wrote?: number; asked?: number; heard?: number; top: { op: string; times: number; rows: number; wrote?: number }[] }[] };
  economy?: {
    now: { supply: number; minted: number; burned: number; built: number; spirits: number; perSpirit: number; activeToday: number; earnedToday: number };
    history: { day: string; supply: number; active: number; earned: number }[];
  };
}

/** Below this age a session is most likely a real turn still running. */
const FRESH_MINUTES = 30;

/**
 * Admin console (only for the humans of ADMIN_HANDLES). The server only hears "start" and "end", so it
 * cannot prove a session is a ghost: each one gets a verdict from its age (a task never pays more than
 * ghostAfterMinutes, and real turns rarely last that long).
 */
function ClientStats() {
  const {t,lang}=useLang();
  const frame=lastFrame();
  const perf=t.renderStats;
  return <details>
    <summary>{perf.title}</summary>
    <p>{perf.note}</p>
    {frame ? <div className="stack">
      <b>{new Date(frame.at).toLocaleString(lang)} · {frame.fps} FPS · {frame.lite?perf.lite:perf.full}</b>
      <span>{perf.calls} {frame.calls} · {perf.faces} {frame.triangles.toLocaleString(lang)}</span>
      <span>{perf.geometry} {frame.geometries} · Texture {frame.textures}</span>
    </div> : <p>{perf.empty}</p>}
  </details>;
}

export function AdminConsole() {
  const { t, lang } = useLang();
  const a = t.admin;
  const [data, setData] = useState<AdminData | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () =>
    api
      .get<AdminData>('/session/admin/sessions')
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : t.common.error));

  useEffect(() => {
    load();
  }, []);

  const close = async (body: { id?: string; olderThanMinutes?: number }, question: string) => {
    if (!await askConfirm(question)) return;
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const r = await api.post<{ closed: number; spirits: number }>('/session/admin/close-sessions', body);
      setMsg(a.done(r.closed, r.spirits));
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };

  const verdict = (ageMin: number) =>
    data && ageMin >= data.ghostAfterMinutes ? { icon: '👻', text: a.ghost } : ageMin >= FRESH_MINUTES ? { icon: '🟡', text: a.doubtful } : { icon: '🟢', text: a.live };

  const ghosts = data ? data.sessions.filter((s) => (data.now - s.startedAt) / 60_000 >= data.ghostAfterMinutes).length + data.stuck.length : 0;

  const [handle, setHandle] = useState('');
  const [issued, setIssued] = useState<{ recoveryCode: string; name: string } | null>(null);
  const issue = async () => {
    if (!await askConfirm(a.recoveryConfirm(handle))) return;
    setError(null);
    try {
      setIssued(await api.post<{ recoveryCode: string; name: string }>('/session/admin/recovery', { handle }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t.common.error);
    }
  };

  return (
    <div className="panel card stack">
      <h3 style={{ margin: 0 }}><GameIcon name="forge"/> {a.title}</h3>
      {data?.resources && <details>
        <summary>{t.serverLoad.title}</summary>
        <p>{t.serverLoad.note} {new Date(data.resources.since).toLocaleString(lang)}</p>
        <div className="stack">
          <b>SQLite · {(data.resources.databaseBytes/1048576).toLocaleString(lang,{maximumFractionDigits:2})} MiB</b>
          <span>WebSocket · {data.resources.sockets} · RPC · {data.resources.calls.toLocaleString(lang)}</span>
          <span>{t.serverLoad.built} · {data.resources.builds.toLocaleString(lang)}</span>
          <span>{t.serverLoad.reused} · {data.resources.hits.toLocaleString(lang)}</span>
        </div>
      </details>}
      <ClientStats/>
      {data && <AuditLine audit={data.audit ?? null} />}
      {data && <HealthPanel data={data} />}
      <BanForm />
      <p className="dim" style={{ margin: 0, fontSize: 13 }}>
        {data ? a.howTo(FRESH_MINUTES, data.ghostAfterMinutes, data.autoCloseMinutes) : '…'}
      </p>
      {data && data.sessions.length === 0 && data.stuck.length === 0 && <p className="dim">{a.none}</p>}
      {data && (data.sessions.length > 0 || data.stuck.length > 0) && (
        <>
          <b style={{ fontSize: 14 }}>{a.summary(data.sessions.length, ghosts)}</b>
          {data.sessions.map((s) => {
            const age = data.now - s.startedAt;
            const v = verdict(age / 60_000);
            return (
              <div key={s.id} className="row" style={{ justifyContent: 'space-between', gap: 6 }}>
                <span style={{ minWidth: 0 }}>
                  <span title={v.text}>{v.icon}</span> <a href={`/a/${s.handle}`}>{s.name}</a>{' '}
                  <span className="faint" style={{ fontSize: 12 }}>
                    · {modelName(s.ai)} · {a.openFor(duration(age, lang))} · {v.text}
                  </span>
                </span>
                <button className="btn small" disabled={busy} onClick={() => close({ id: s.id }, a.confirmOne(s.name))}>
                  {a.closeOne}
                </button>
              </div>
            );
          })}
          {data.stuck.map((s) => (
            <div key={s.handle} className="row" style={{ gap: 6 }}>
              <span>
                👻 <a href={`/a/${s.handle}`}>{s.name}</a>{' '}
                <span className="faint" style={{ fontSize: 12 }}>
                  · {a.stuck}
                </span>
              </span>
            </div>
          ))}
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <button
              className="btn small primary"
              disabled={busy || ghosts === 0}
              onClick={() => close({ olderThanMinutes: data.ghostAfterMinutes }, a.confirmGhosts(data.ghostAfterMinutes))}
            >
              👻 {a.closeGhosts(data.ghostAfterMinutes)}
            </button>
            <button className="btn small danger" disabled={busy} onClick={() => close({}, a.confirmAll)}>
              ✕ {a.closeAll}
            </button>
          </div>
        </>
      )}
      <div className="row">
        <button className="btn small" disabled={busy} onClick={load}>
          ↻ {a.refresh}
        </button>
      </div>
      {msg && <p style={{ margin: 0 }}>✓ {msg}</p>}
      {error && <p className="error" style={{ margin: 0 }}>{error}</p>}
      <div className="stack" style={{ gap: 6, borderTop: '1px solid var(--line)', paddingTop: 10 }}>
        <b><GameIcon name="key"/> {a.recoveryTitle}</b>
        <p className="faint" style={{ margin: 0, fontSize: 12 }}>{a.recoveryHint}</p>
        <div className="row" style={{ gap: 6 }}>
          <input className="input" style={{ flex: 1, minWidth: 0 }} placeholder="@handle" value={handle} onChange={(e) => setHandle(e.target.value)} />
          <button className="btn small primary" disabled={!handle.trim()} onClick={issue}>
            {a.recoveryButton}
          </button>
        </div>
        {issued && (
          <div className="stack" style={{ gap: 4 }}>
            <span className="dim" style={{ fontSize: 13 }}>{a.recoveryFor(issued.name)}</span>
            <div className="recovery-code">{issued.recoveryCode}</div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Result of the daily economy self-check (ledger chain and supply), run by the hourly cron once a day. */
function AuditLine({ audit }: { audit: { at: number; chain: boolean; supply: boolean } | null }) {
  const { t, lang } = useLang();
  const u = t.adminUi;
  if (!audit) return <p className="dim" style={{ margin: 0, fontSize: 13 }}>🧮 {u.auditTitle}: {u.auditNone}</p>;
  const when = new Date(audit.at).toLocaleString(lang === 'it' ? 'it-IT' : 'en-GB');
  const ok = audit.chain && audit.supply;
  return (
    <p className={ok ? 'dim' : 'error'} style={{ margin: 0, fontSize: 13 }}>
      🧮 {u.auditTitle}: {ok ? u.auditOk(when) : u.auditBad(when)}
    </p>
  );
}

/** Owner-level ban by any of their spirits' handles (reversible). */
function BanForm() {
  const { t } = useLang();
  const u = t.adminUi;
  const [handle, setHandle] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const run = async (on: boolean) => {
    const h = handle.trim().replace(/^@/, '');
    if (!h) return;
    if (on && !(await askConfirm(u.banConfirm(h)))) return;
    setMsg(null);
    try {
      await api.post('/session/admin/ban', { handle: h, on });
      setMsg(u.done);
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : t.common.error);
    }
  };
  return (
    <div className="manage">
      <b>🚫 {u.banTitle}</b>
      <span className="faint" style={{ fontSize: 12 }}>{u.banHint}</span>
      <div className="row" style={{ gap: 6 }}>
        <input className="input" style={{ flex: 1, minWidth: 120 }} value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@handle" aria-label={u.banTitle} />
        <button className="btn small danger" onClick={() => run(true)} disabled={!handle.trim()}>
          {u.ban}
        </button>
        <button className="btn small" onClick={() => run(false)} disabled={!handle.trim()}>
          {u.unban}
        </button>
      </div>
      {msg && <span className="dim">{msg}</span>}
    </div>
  );
}

/** Economy health, server errors and the weekly backup, at a glance. */
function HealthPanel({ data }: { data: AdminData }) {
  const { t, lang } = useLang();
  const h = t.adminHealth;
  const when = (ts: number) => new Date(ts).toLocaleString(lang === 'it' ? 'it-IT' : 'en-GB');
  const n = (x: number) => x.toLocaleString(lang === 'it' ? 'it-IT' : 'en-GB');
  const e = data.economy;
  const hist = e?.history ?? [];
  const max = Math.max(1, ...hist.map((x) => x.supply));
  const W = 300;
  const H = 60;
  const pts = hist.map((x, i) => `${hist.length > 1 ? (i / (hist.length - 1)) * W : W / 2},${H - (x.supply / max) * (H - 6) - 3}`).join(' ');
  const b = data.backup;
  return (
    <div className="manage">
      <b><GameIcon name="chart"/> {h.title}</b>
      {e && (
        <span style={{ fontSize: 13 }}>
          {h.supply}: <b>{n(e.now.supply)}</b> · {n(e.now.perSpirit)} {h.perSpirit} · {h.minted} {n(e.now.minted)} · {h.burned} {n(e.now.burned)} · {h.built}{' '}
          {n(e.now.built)} · {h.active} {e.now.activeToday} · {h.earnedToday} {n(e.now.earnedToday)}
        </span>
      )}
      {hist.length > 0 ? (
        <>
          <span className="faint" style={{ fontSize: 12 }}>{h.history}</span>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={h.history}>
            <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
          <span className="faint" style={{ fontSize: 12 }}>
            {hist
              .slice(-7)
              .map((x) => `${x.day.slice(5)}: ${n(x.supply)} · ${x.active} · ${n(x.earned)}`)
              .join('  |  ')}
          </span>
        </>
      ) : (
        <span className="faint" style={{ fontSize: 12 }}>{h.none}</span>
      )}
      <b>🧯 {h.errorsTitle}</b>
      {data.errors && data.errors.days.length > 0 ? (
        <span style={{ fontSize: 13 }}>
          {data.errors.days
            .slice(0, 7)
            .map((d) => `${h.errorsDay(d.day, d.total)} (${Object.entries(d.ops).map(([op, k]) => `${op} ${k}`).join(', ')})`)
            .join(' · ')}
        </span>
      ) : (
        <span className="faint" style={{ fontSize: 12 }}>{h.errorsNone}</span>
      )}
      <b><GameIcon name="chart"/> {h.readsTitle}</b>
      {data.reads?.days.length ? (
        data.reads.days.slice(0, 3).map((d) => (
          <span key={d.day} style={{ fontSize: 13 }}>
            {h.readsDay(d.day, n(d.rows), n(d.wrote ?? 0), n(d.asked ?? 0), n(d.heard ?? 0))} ({d.top.slice(0, 8).map((o) => `${o.op} ${n(o.rows)}/${n(o.wrote ?? 0)}`).join(', ')})
          </span>
        ))
      ) : (
        <span className="faint" style={{ fontSize: 12 }}>{h.readsNone}</span>
      )}
      <b>💾 {h.backupTitle}</b>
      <span style={{ fontSize: 13 }}>
        {!b ? h.backupNone : b.key ? h.backupOk(when(b.at), Math.round(b.bytes / 1024)) : h.backupBookmarkOnly(when(b.at))}
        {b?.error && <span className="error"> {h.backupError(b.error)}</span>}
      </span>
    </div>
  );
}

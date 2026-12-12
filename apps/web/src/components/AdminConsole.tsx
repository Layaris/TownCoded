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
  sessions: OpenSession[];
  stuck: { handle: string; name: string; workingSince: number }[];
  now: number;
  ghostAfterMinutes: number;
  autoCloseMinutes: number;
  audit?: { at: number; chain: boolean; supply: boolean } | null;
}

/** Below this age a session is most likely a real turn still running. */
const FRESH_MINUTES = 30;

/**
 * Admin console (only for the humans of ADMIN_HANDLES). The server only hears "start" and "end", so it
 * cannot prove a session is a ghost: each one gets a verdict from its age (a task never pays more than
 * ghostAfterMinutes, and real turns rarely last that long).
 */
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
      <h3 style={{ margin: 0 }}>🛠 {a.title}</h3>
      {data && <AuditLine audit={data.audit ?? null} />}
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
        <b>🔑 {a.recoveryTitle}</b>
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

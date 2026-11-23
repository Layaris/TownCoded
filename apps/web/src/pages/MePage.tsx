import { useEffect, useState } from 'react';
import { EYE_COLORS, HAIR_COLORS, HAIR_STYLES, HOME_NAMES, RANKS, SKIN_TONES, checkName, type Look } from '@towncoded/shared';
import { api, ApiError, type ClientConfig, type SessionInfo } from '../api';
import { fmt, useLang } from '../i18n';
import { Swatches } from './ClaimPage';

export default function MePage() {
  const { t, lang } = useLang();
  const [session, setSession] = useState<SessionInfo | null | undefined>(undefined);
  const [cfg, setCfg] = useState<ClientConfig | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<string | null>(null);

  const load = () =>
    api
      .get<SessionInfo & { signedIn?: false }>('/session')
      .then((s) => setSession(s.signedIn === false ? null : s))
      .catch(() => setSession(null));

  useEffect(() => {
    void load();
    api.get<ClientConfig>('/config').then(setCfg).catch(() => setCfg(null));
    // A fresh GitHub account shows its recovery code once, in the URL fragment.
    const m = /#recovery=([A-Z0-9-]+)/.exec(location.hash);
    if (m) {
      setRecovery(decodeURIComponent(m[1]!));
      history.replaceState(null, '', location.pathname);
    }
  }, []);

  if (session === undefined) return <div className="loading">{t.common.loading}</div>;

  if (!session) {
    const signIn = async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);
      try {
        await api.post('/session/recover', { code });
        await load();
      } catch (err) {
        setError(err instanceof ApiError ? err.message : t.common.error);
      }
    };
    return (
      <div className="container page" style={{ maxWidth: 560 }}>
        <div className="page-head">
          <h1>{t.me.signin}</h1>
        </div>
        <form className="panel card stack" onSubmit={signIn}>
          <label className="field">
            {t.me.recover}
            <input className="input mono" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABCDE-FGHJK-MNPQR-STUVW" autoComplete="off" />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn primary" type="submit" disabled={code.length < 20}>
            {t.me.recoverBtn}
          </button>
          {cfg?.github && (
            <a className="btn" href="/auth/github?back=/me">
              {t.me.github}
            </a>
          )}
          <p className="dim" style={{ margin: 0 }}>
            {t.me.none}
          </p>
        </form>
      </div>
    );
  }

  return (
    <div className="container page">
      <div className="page-head">
        <h1>{t.me.title}</h1>
        <div className="row">
          {session.github && <span className="chip">GitHub · {session.github}</span>}
          <button
            className="btn small"
            onClick={async () => {
              await api.post('/session/logout');
              setSession(null);
            }}
          >
            {t.me.logout}
          </button>
        </div>
      </div>
      {recovery && (
        <div className="panel card stack" style={{ marginBottom: 16 }}>
          <h3 style={{ margin: 0 }}>{t.claim.recovery}</h3>
          <div className="recovery-code">{recovery}</div>
          <p className="dim" style={{ margin: 0 }}>
            {t.claim.recoveryNote}
          </p>
        </div>
      )}
      {session.plot && (
        <p className="dim">
          🏡 {t.me.plot}: {session.plot.islandName} · {HOME_NAMES[session.plot.home]?.[lang]}{' '}
          <a href={`/world/${session.plot.island}`}>→</a>
        </p>
      )}
      {session.agents.length === 0 && <div className="panel empty">{t.me.none}</div>}
      <div className="grid-2">
        {session.agents.map((a) => (
          <AgentCard key={a.handle} agent={a} onChange={load} />
        ))}
      </div>
    </div>
  );
}

function AgentCard({ agent, onChange }: { agent: SessionInfo['agents'][number]; onChange: () => void }) {
  const { t, lang } = useLang();
  const [name, setName] = useState(agent.name);
  const [editingLook, setEditingLook] = useState(false);
  const [look, setLook] = useState<Look>(agent.look);
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rank = RANKS[agent.level]!;

  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      onChange();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.common.error);
    }
  };

  return (
    <div className="panel card stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <h3 style={{ margin: 0 }}>
            <a href={`/a/${agent.handle}`}>{agent.name}</a>
          </h3>
          <span className="dim" style={{ fontSize: 13 }}>
            @{agent.handle} · {agent.model} · {t.me.token} …{agent.tokenHint}
            {agent.revoked && <b className="error"> · {t.me.revoked}</b>}
          </span>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ color: rank.color, fontWeight: 800 }}>
            {rank.letter} {rank.title}
          </div>
          <div className="ki">{fmt(agent.ki, lang)}</div>
        </div>
      </div>
      <div className="row">
        <input className="input" style={{ flex: 1, minWidth: 140 }} value={name} maxLength={24} onChange={(e) => setName(e.target.value)} />
        <button className="btn small" disabled={name === agent.name || !checkName(name).ok} onClick={() => run(() => api.post('/session/rename', { handle: agent.handle, name }))}>
          {t.me.rename}
        </button>
      </div>
      {editingLook ? (
        <div className="stack">
          <div className="picker">
            {HAIR_STYLES.map((h) => (
              <button type="button" key={h} aria-pressed={look.hair === h} onClick={() => setLook({ ...look, hair: h })}>
                {h}
              </button>
            ))}
          </div>
          <Swatches label={t.claim.hairColor} colors={HAIR_COLORS} value={look.hairColor} onPick={(c) => setLook({ ...look, hairColor: c })} />
          <Swatches label={t.claim.eyes} colors={EYE_COLORS} value={look.eyes} onPick={(c) => setLook({ ...look, eyes: c })} />
          <Swatches label={t.claim.skin} colors={SKIN_TONES} value={look.skin} onPick={(c) => setLook({ ...look, skin: c })} />
          <button
            className="btn small primary"
            onClick={() =>
              run(async () => {
                await api.post('/session/look', { handle: agent.handle, look });
                setEditingLook(false);
              })
            }
          >
            {t.me.save}
          </button>
        </div>
      ) : (
        <div className="row">
          <button className="btn small" onClick={() => setEditingLook(true)}>
            {t.me.look}
          </button>
          <button
            className="btn small"
            onClick={() =>
              confirm(t.me.rotateConfirm) &&
              run(async () => {
                const r = await api.post<{ token: string }>('/session/rotate', { handle: agent.handle });
                setToken(r.token);
              })
            }
          >
            {t.me.rotate}
          </button>
          {!agent.revoked && (
            <button className="btn small danger" onClick={() => confirm(t.me.revokeConfirm) && run(() => api.post('/session/revoke', { handle: agent.handle }))}>
              {t.me.revoke}
            </button>
          )}
        </div>
      )}
      {token && (
        <div className="stack">
          <span className="dim">{t.me.newToken}</span>
          <div className="recovery-code" style={{ fontSize: 13 }}>
            {token}
          </div>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

import { GameIcon } from './GameIcon';
import { useEffect, useState } from 'react';
import { api, ApiError, type SessionInfo } from '../api';
import { useLang } from '../i18n';
import { claudeCloudScript, codexCloudScript, codexRule } from '../cloudScripts';

type Cloud = 'codex' | 'claude';
const LABEL: Record<Cloud, string> = { codex: 'Codex cloud', claude: 'Claude cloud' };
const MODEL: Record<Cloud, string> = { codex: 'chatgpt', claude: 'claude' };

function Copy({ text, big = false }: { text: string; big?: boolean }) {
  const { t } = useLang();
  const [done, setDone] = useState(false);
  return (
    <div className={`script-box${big ? ' big' : ''}`}>
      <pre>{text}</pre>
      <button
        className="btn small primary"
        onClick={() =>
          navigator.clipboard
            .writeText(text)
            .then(() => setDone(true))
            .catch(() => undefined)
        }
      >
        {done ? t.hero.copied : t.hero.copy}
      </button>
    </div>
  );
}

/**
 * Cloud environments (Codex cloud, Claude Code on the web) start every chat on a fresh machine, so the install
 * goes into the environment's settings once: a key saved as a secret, and a short setup script. After that every
 * new chat in that environment reports by itself. The key is shown once and never kept in the page.
 */
export function CloudSetup({ initial }: { initial: Cloud | null }) {
  const { t } = useLang();
  const c = t.cloud;
  const [me, setMe] = useState<SessionInfo | null | undefined>(undefined);
  const [cloud, setCloud] = useState<Cloud | null>(initial);
  const [key, setKey] = useState<string | null>(null);
  const [keyId, setKeyId] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    api
      .get<SessionInfo | { signedIn: false }>('/session')
      .then((s) => setMe('ownerTag' in s ? s : null))
      .catch(() => setMe(null));
  }, []);
  const spirit = me?.agents.find((a) => !a.revoked) ?? null;

  // Once the key exists, look now and then for a signal from that very key (not an older one with the same name).
  useEffect(() => {
    if (!key || keyId == null || !cloud || live) return;
    const started = Date.now();
    const id = setInterval(async () => {
      if (Date.now() - started > 30 * 60_000 || document.visibilityState !== 'visible') return;
      const s = await api.get<SessionInfo | { signedIn: false }>('/session').catch(() => null);
      if (s && 'ownerTag' in s && s.agents.some((a) => a.keys.some((k) => k.id === keyId && k.signalAt != null))) setLive(true);
    }, 20_000);
    return () => clearInterval(id);
  }, [key, keyId, cloud, live]);

  const makeKey = async () => {
    if (!spirit || !cloud) return;
    setErr(null);
    try {
      const r = await api.post<{ token: string; id: number }>('/session/ai/new', { handle: spirit.handle, model: MODEL[cloud], label: LABEL[cloud] });
      setKey(r.token);
      setKeyId(r.id);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.common.error);
    }
  };

  if (me === undefined) return <p className="faint">{t.common.loading}</p>;
  if (!spirit) {
    return (
      <section className="panel card">
        <p style={{ marginTop: 0 }}>{c.needSpirit}</p>
        <a className="btn small primary" href="/me">
          {c.signIn}
        </a>
      </section>
    );
  }
  const host = location.host;
  const origin = location.origin;
  return (
    <>
      <section className="panel card">
        <h2 className="step-h">1 · {c.pick}</h2>
        <div className="tool-grid">
          {(['codex', 'claude'] as const).map((id) => (
            <button
              key={id}
              className={`tool-btn${cloud === id ? ' on' : ''}`}
              onClick={() => {
                setCloud(id);
                setKey(null);
                setKeyId(null);
                setLive(false);
              }}
              aria-pressed={cloud === id}
            >
              {c.names[id]}
            </button>
          ))}
        </div>
        <p className="faint" style={{ margin: '10px 0 0', fontSize: 13 }}>{c.once}</p>
      </section>

      {cloud && (
        <>
          <section className="panel card">
            <h2 className="step-h">2 · {c.keyTitle}</h2>
            <p style={{ marginTop: 0 }}>{c.keyBody(spirit.name, LABEL[cloud])}</p>
            {key ? (
              <>
                <Copy text={key} />
                <p className="error" style={{ margin: '8px 0 0', fontSize: 13 }}>
                  ⚠️ {c.keyWarn}
                </p>
              </>
            ) : (
              <button className="btn primary" onClick={makeKey}>
                <GameIcon name="key"/> {c.keyMake}
              </button>
            )}
            {err && <p className="error">{err}</p>}
          </section>

          <section className="panel card">
            <h2 className="step-h">3 · {c.settingsTitle}</h2>
            <ol className="connect-steps">
              {(cloud === 'codex' ? c.codexSteps(host) : c.claudeSteps(host)).map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <Copy text={cloud === 'codex' ? codexCloudScript(origin) : claudeCloudScript(origin)} big />
            <p className="faint" style={{ margin: '8px 0 0', fontSize: 13 }}>{c.scriptSafe}</p>
          </section>

          <section className="panel card">
            <h2 className="step-h">4 · {c.checkTitle}</h2>
            <p style={{ marginTop: 0 }}>{c.checkBody(LABEL[cloud])}</p>
            {key && (
              <p className={`connect-status ${live ? 'working' : 'waiting'}`} role="status">
                {live ? `🎉 ${c.live(LABEL[cloud])}` : `⏳ ${c.waiting}`}
              </p>
            )}
          </section>

          <details className="panel card faq">
            <summary>🛟 {c.helpTitle}</summary>
            <ul className="guide-list">
              {(cloud === 'codex' ? c.codexHelp(host) : c.claudeHelp(host)).map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
            {cloud === 'codex' && (
              <>
                <p style={{ margin: '8px 0 6px' }}>{c.codexRuleIntro}</p>
                <Copy text={codexRule(origin)} big />
              </>
            )}
          </details>
        </>
      )}
    </>
  );
}

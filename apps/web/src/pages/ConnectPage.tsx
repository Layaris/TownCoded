import { GameIcon } from '../components/GameIcon';
import { useEffect, useRef, useState } from 'react';
import { api, type SessionInfo } from '../api';
import { useLang } from '../i18n';
import { CloudSetup } from '../components/CloudSetup';

/** Tools the guided setup knows; the id is passed to /join.md so the AI jumps to its own instructions. */
export const CONNECT_TOOLS = ['claude-code', 'codex', 'cursor', 'gemini', 'copilot', 'windsurf', 'cline', 'other', 'chat'] as const;
type Tool = (typeof CONNECT_TOOLS)[number];

const POLL_MS = 20_000;
const POLL_FOR_MS = 20 * 60_000;

/**
 * Guided setup for people who never touch a console: pick the AI you use, copy one message, then watch this
 * page confirm when the AI is linked and when its first signal arrives.
 */
export default function ConnectPage() {
  const { t } = useLang();
  const c = t.connect;
  // ?cloud=codex|claude (or ?tab=cloud) opens the cloud environment tab directly, e.g. from join.md.
  const params = new URLSearchParams(location.search);
  const cloudParam = params.get('cloud');
  const [tab, setTab] = useState<'local' | 'cloud'>(cloudParam || params.get('tab') === 'cloud' ? 'cloud' : 'local');
  const [tool, setTool] = useState<Tool | null>(null);
  const [copied, setCopied] = useState(false);
  const [me, setMe] = useState<SessionInfo | null>(null);
  const [stage, setStage] = useState<'waiting' | 'linked' | 'working'>('waiting');
  const baseline = useRef<number | null>(null);

  const keys = (s: SessionInfo | null) => (s?.agents ?? []).reduce((n, a) => n + (a.revoked ? 0 : a.keys.length), 0);
  const fetchMe = () =>
    api
      .get<SessionInfo | { signedIn: false }>('/session')
      .then((s) => ('ownerTag' in s ? s : null))
      .catch(() => null);

  useEffect(() => {
    void fetchMe().then((s) => {
      setMe(s);
      baseline.current = keys(s);
    });
  }, []);

  // After the message is copied, check now and then whether the AI got linked and sent its first signal.
  useEffect(() => {
    if (!copied || stage === 'working') return;
    const started = Date.now();
    const id = setInterval(async () => {
      if (Date.now() - started > POLL_FOR_MS || document.visibilityState !== 'visible') return;
      const s = await fetchMe();
      if (!s) return;
      setMe(s);
      const linked = keys(s) > (baseline.current ?? 0);
      if (!linked) return;
      const working = s.agents.some((a) => a.status === 'working' || a.ais.some((k) => k.working));
      setStage(working ? 'working' : 'linked');
    }, POLL_MS);
    return () => clearInterval(id);
  }, [copied, stage]);

  const spirit = me?.agents.find((a) => !a.revoked) ?? null;
  const prompt = tool && tool !== 'chat' ? c.prompt(location.origin, tool, spirit?.name ?? null) : '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      // clipboard blocked: the text stays selectable
    }
    setCopied(true);
  };

  return (
    <div className="container page stack connect" style={{ maxWidth: 760, gap: 18 }}>
      <div>
        <h1 style={{ marginBottom: 6 }}><GameIcon name="compass"/> {c.title}</h1>
        <p className="lead" style={{ margin: 0 }}>{c.intro}</p>
        {spirit && <p className="dim" style={{ margin: '8px 0 0' }}>🔗 {c.signedIn(spirit.name)}</p>}
      </div>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'local'} className={`tab${tab === 'local' ? ' on' : ''}`} onClick={() => setTab('local')}>
          <GameIcon name="robot"/> {c.tabLocal}
        </button>
        <button role="tab" aria-selected={tab === 'cloud'} className={`tab${tab === 'cloud' ? ' on' : ''}`} onClick={() => setTab('cloud')}>
          ☁️ {c.tabCloud}
        </button>
      </div>
      <p className="faint" style={{ margin: 0, fontSize: 13 }}>{tab === 'local' ? c.tabLocalHint : c.tabCloudHint}</p>

      {tab === 'cloud' && <CloudSetup initial={cloudParam === 'codex' || cloudParam === 'claude' ? cloudParam : null} />}
      {tab === 'local' && (
      <>

      <section className="panel card">
        <h2 className="step-h">1 · {c.pick}</h2>
        <div className="tool-grid">
          {CONNECT_TOOLS.map((id) => (
            <button
              key={id}
              className={`tool-btn${tool === id ? ' on' : ''}`}
              onClick={() => {
                setTool(id);
                setCopied(false);
              }}
              aria-pressed={tool === id}
            >
              {c.tools[id]!.name}
            </button>
          ))}
        </div>
      </section>

      {tool === 'chat' && (
        <section className="panel card">
          <h2 className="step-h">😕 {c.chatTitle}</h2>
          <p style={{ margin: 0 }}>{c.chatBody}</p>
        </section>
      )}

      {tool && tool !== 'chat' && (
        <>
          <section className="panel card">
            <h2 className="step-h">2 · {c.paste}</h2>
            <p style={{ marginTop: 0 }}>{c.tools[tool]!.where}</p>
            <div className="prompt-row">
              <code>{prompt}</code>
              <button className="btn primary" onClick={copy}>
                {copied ? t.hero.copied : t.hero.copy}
              </button>
            </div>
          </section>

          <section className="panel card">
            <h2 className="step-h">3 · {c.then}</h2>
            <ol className="connect-steps">
              <li className={stage !== 'waiting' ? 'done' : ''}>{spirit ? c.stepLink(spirit.name) : c.stepClaim}</li>
              <li className={stage === 'working' ? 'done' : ''}>{c.stepAllow}</li>
              <li className={stage === 'working' ? 'done' : ''}>{c.stepTest}</li>
            </ol>
            {copied && (
              <p className={`connect-status ${stage}`} role="status">
                {stage === 'waiting' ? `⏳ ${c.waiting}` : stage === 'linked' ? `✅ ${c.linked}` : `🎉 ${c.working}`}
              </p>
            )}
            {stage === 'working' && (
              <a className="btn primary" href={spirit?.island ? `/world/${spirit.island}?focus=${spirit.handle}` : '/me'}>
                👀 {c.watch}
              </a>
            )}
          </section>

          <details className="panel card faq">
            <summary>🛟 {c.helpTitle}</summary>
            <ul className="guide-list">
              {c.help.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </details>
        </>
      )}
      </>
      )}
      <p className="faint" style={{ margin: 0 }}>🔒 {t.guide.privacy}</p>
    </div>
  );
}

import { WalkSign } from './WalkSign';
import { GameIcon } from './GameIcon';
import { askConfirm } from './ConfirmHost';
import { useState } from 'react';
import { CLAUDE_HOOK_REQUIRED, CLAUDE_HOOK_VERSION, checkName } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang } from '../i18n';
import { modelName } from '../modelName';

export interface AiKey {
  id: number;
  label: string | null;
  model: string;
  hint: string;
  createdAt: number;
  /** TownCoded hook version this AI last reported with (0 = an older hook, or not a Claude Code hook). */
  hook?: number;
  /** Its "finished" and "stopped" notices are on (the human can silence one AI alone). */
  notify?: boolean;
}

/** The AIs linked to one spirit: name them, see or change the key of one, unlink, or link another AI. */
export function AiKeys({ keys, working, onChange }: { keys: AiKey[]; working: boolean[]; onChange: () => void }) {
  const { t, lang } = useLang();
  const k = t.ais;
  const [editing, setEditing] = useState<number | null>(null);
  const [label, setLabel] = useState('');
  const [token, setToken] = useState<{ id: number; key: string | null; fresh: boolean } | null>(null);
  const [keyCopied, setKeyCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [howTo, setHowTo] = useState(false);
  const [copied, setCopied] = useState(false);
  const prompt = t.hero.prompt(location.origin);

  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      onChange();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t.common.error);
    }
  };

  const reveal = (id: number, key: string | null, fresh: boolean) => {
    setKeyCopied(false);
    setToken({ id, key, fresh });
  };
  const shownAi = keys.find((x) => x.id === token?.id);
  const shownName = shownAi ? (shownAi.label ?? modelName(shownAi.model)) : '';

  return (
    <div className="stack" style={{ gap: 6 }}>
      <b style={{ fontSize: 14 }}><GameIcon name="robot"/> {k.title(keys.length)}</b>
      {keys.map((key, i) => (
        <div key={key.id} className="row ai-row">
          {editing === key.id ? (
            <>
              <input className="input" style={{ flex: 1, minWidth: 120 }} value={label} maxLength={24} placeholder={modelName(key.model)} onChange={(e) => setLabel(e.target.value)} />
              <button
                className="btn small primary"
                disabled={label !== '' && !checkName(label).ok}
                onClick={() =>
                  run(async () => {
                    await api.post('/session/ai/rename', { id: key.id, label });
                    setEditing(null);
                  })
                }
              >
                {t.me.save}
              </button>
            </>
          ) : (
            <>
              <span style={{ flex: 1, minWidth: 0 }}>
                {working[i] ? '⌨️' : '💤'} <b>{key.label ?? modelName(key.model)}</b>
                <span className="faint" style={{ fontSize: 12 }}>
                  {' '}
                  · {modelName(key.model)} · …{key.hint} · {new Date(key.createdAt).toLocaleDateString(lang)}
                </span>
                {key.model === 'claude' && (
                  <span className="hook-status">
                    <b data-hook={(key.hook ?? 0) >= CLAUDE_HOOK_VERSION ? 'recent' : (key.hook ?? 0) >= CLAUDE_HOOK_REQUIRED ? 'optional' : 'old'}>
                      {(key.hook ?? 0) >= CLAUDE_HOOK_VERSION ? t.finish.recent : (key.hook ?? 0) >= CLAUDE_HOOK_REQUIRED ? t.finish.optional : t.finish.old}
                    </b>
                    {(key.hook ?? 0) >= CLAUDE_HOOK_VERSION ? k.hookOk : (key.hook ?? 0) >= CLAUDE_HOOK_REQUIRED ? k.hookCredits : k.hookOld}
                  </span>
                )}
                {/* Codex, Gemini CLI and Copilot CLI run the same hook script: it reports its version like Claude's. */}
                {key.model !== 'claude' && (
                  <span className="hook-status">
                    <span className="faint" style={{ fontSize: 12 }}>{(key.hook ?? 0) > 0 ? k.hookNative : k.hookRule}</span>
                  </span>
                )}
              </span>
              <span className="row" style={{ gap: 4 }}>
                <button
                  className="btn small"
                  title={key.notify === false ? k.notifyOn : k.notifyOff}
                  aria-label={key.notify === false ? k.notifyOn : k.notifyOff}
                  aria-pressed={key.notify !== false}
                  onClick={() => run(() => api.post('/session/ai/notify', { id: key.id, on: key.notify === false }))}
                >
                  {key.notify === false ? '🔕' : '🔔'}
                </button>
                <button
                  className="btn small"
                  title={k.rename}
                  aria-label={k.rename}
                  onClick={() => {
                    setEditing(key.id);
                    setLabel(key.label ?? '');
                  }}
                >
                  ✏️
                </button>
                <button
                  className="btn small"
                  title={token?.id === key.id ? k.hide : k.show}
                  aria-label={token?.id === key.id ? k.hide : k.show}
                  aria-expanded={token?.id === key.id}
                  onClick={() =>
                    token?.id === key.id
                      ? setToken(null)
                      : run(async () => reveal(key.id, (await api.post<{ token: string | null }>('/session/ai/show', { id: key.id })).token, false))
                  }
                >
                  {token?.id === key.id ? '🙈' : '👁️'}
                </button>
                <button
                  className="btn small"
                  title={k.rotate}
                  aria-label={k.rotate}
                  onClick={async () => await askConfirm(k.rotateConfirm) &&
                    run(async () => {
                      const r = await api.post<{ token: string }>('/session/ai/rotate', { id: key.id });
                      reveal(key.id, r.token, true);
                    })
                  }
                >
                  🔑
                </button>
                <button className="btn small danger" title={k.unlink} aria-label={k.unlink} onClick={async () => await askConfirm(k.unlinkConfirm) && run(() => api.post('/session/ai/revoke', { id: key.id }))}>
                  <WalkSign of="close" />
                </button>
              </span>
            </>
          )}
        </div>
      ))}
      {token && shownAi && (
        <div className="panel stack" style={{ padding: 10, gap: 6 }} role="status">
          <p style={{ margin: 0, fontSize: 13 }}>{token.fresh ? k.newToken : token.key ? k.theToken(shownName) : k.noToken(shownName)}</p>
          {token.key && (
            <div className="prompt-row">
              <code style={{ overflowWrap: 'anywhere' }}>{token.key}</code>
              <button
                className="btn small primary"
                onClick={() =>
                  navigator.clipboard
                    .writeText(token.key!)
                    .then(() => setKeyCopied(true))
                    .catch(() => undefined)
                }
              >
                {keyCopied ? t.hero.copied : t.hero.copy}
              </button>
            </div>
          )}
        </div>
      )}
      {error && <p className="error" style={{ margin: 0 }}>{error}</p>}
      <button className="btn small" onClick={() => setHowTo(!howTo)} aria-expanded={howTo}>
        ➕ {k.add}
      </button>
      {howTo && (
        <div className="panel stack" style={{ padding: 10, gap: 6 }}>
          <a className="btn small primary" href="/connect">
            {t.hero.guided} →
          </a>
          <a className="btn small" href="/connect?tab=cloud">
            ☁️ {t.connect.tabCloud} →
          </a>
          <ol className="guide-list" style={{ fontSize: 13 }}>
            {k.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <div className="prompt-row">
            <code>{prompt}</code>
            <button
              className="btn small primary"
              onClick={() =>
                navigator.clipboard
                  .writeText(prompt)
                  .then(() => setCopied(true))
                  .catch(() => undefined)
              }
            >
              {copied ? t.hero.copied : t.hero.copy}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

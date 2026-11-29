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
  /** Estimated end of its plan's usage window, while one is open. */
  windowEndsAt?: number | null;
  /** Next weekly reset of its plan, as its human set it. */
  weekResetAt?: number | null;
}

/** Next time (after now) that falls on `weekday` (0 = Sunday) at `hour`:00 on this device's clock. */
function nextLocal(weekday: number, hour: number): number {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(hour);
  d.setDate(d.getDate() + ((weekday - d.getDay() + 7) % 7));
  if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 7);
  return d.getTime();
}

/** The AIs linked to one spirit: name them, give one a new key, unlink, or link another AI. */
export function AiKeys({ keys, working, onChange }: { keys: AiKey[]; working: boolean[]; onChange: () => void }) {
  const { t, lang } = useLang();
  const k = t.ais;
  const [editing, setEditing] = useState<number | null>(null);
  const [label, setLabel] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [howTo, setHowTo] = useState(false);
  const [resetFor, setResetFor] = useState<number | null>(null);
  const [resetDay, setResetDay] = useState(1);
  const [resetHour, setResetHour] = useState(9);
  const time = (at: number) => new Date(at).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
  const weekday = (at: number) => new Date(at).toLocaleDateString(lang, { weekday: 'long' });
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

  return (
    <div className="stack" style={{ gap: 6 }}>
      <b style={{ fontSize: 14 }}>🤖 {k.title(keys.length)}</b>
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
                {key.windowEndsAt != null && (
                  <span className="faint" style={{ display: 'block', fontSize: 12 }}>
                    ⏳ {k.windowEnds(time(key.windowEndsAt))}
                  </span>
                )}
                {key.weekResetAt != null && (
                  <span className="faint" style={{ display: 'block', fontSize: 12 }}>
                    🗓️ {k.weekResetAt(weekday(key.weekResetAt), time(key.weekResetAt))}
                  </span>
                )}
                {resetFor === key.id && (
                  <span className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6, fontSize: 13 }}>
                    <span>{k.weekResetAsk}</span>
                    <select className="input" style={{ width: 'auto' }} value={resetDay} onChange={(e) => setResetDay(Number(e.target.value))} aria-label={k.weekResetDay}>
                      {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                        <option key={d} value={d}>
                          {new Date(2026, 10, 29 + d).toLocaleDateString(lang, { weekday: 'long' })}
                        </option>
                      ))}
                    </select>
                    <select className="input" style={{ width: 'auto' }} value={resetHour} onChange={(e) => setResetHour(Number(e.target.value))} aria-label={k.weekResetHour}>
                      {Array.from({ length: 24 }, (_, h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, '0')}:00
                        </option>
                      ))}
                    </select>
                    <button
                      className="btn small primary"
                      onClick={() =>
                        run(async () => {
                          await api.post('/session/ai/week-reset', { id: key.id, at: nextLocal(resetDay, resetHour) });
                          setResetFor(null);
                        })
                      }
                    >
                      {t.me.save}
                    </button>
                    {key.weekResetAt != null && (
                      <button
                        className="btn small"
                        onClick={() =>
                          run(async () => {
                            await api.post('/session/ai/week-reset', { id: key.id, at: null });
                            setResetFor(null);
                          })
                        }
                      >
                        {k.weekResetOff}
                      </button>
                    )}
                    <span className="faint" style={{ display: 'block', width: '100%', fontSize: 12 }}>
                      {k.weekResetHint}
                    </span>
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
                  title={k.weekResetSet}
                  aria-label={k.weekResetSet}
                  aria-expanded={resetFor === key.id}
                  onClick={() => {
                    if (resetFor === key.id) return setResetFor(null);
                    if (key.weekResetAt != null) {
                      const d = new Date(key.weekResetAt);
                      setResetDay(d.getDay());
                      setResetHour(d.getHours());
                    }
                    setResetFor(key.id);
                  }}
                >
                  🗓️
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
                  title={k.rotate}
                  aria-label={k.rotate}
                  onClick={async () => await askConfirm(k.rotateConfirm) &&
                    run(async () => {
                      const r = await api.post<{ token: string }>('/session/ai/rotate', { id: key.id });
                      setToken(r.token);
                    })
                  }
                >
                  🔑
                </button>
                <button className="btn small danger" title={k.unlink} aria-label={k.unlink} onClick={async () => await askConfirm(k.unlinkConfirm) && run(() => api.post('/session/ai/revoke', { id: key.id }))}>
                  ✕
                </button>
              </span>
            </>
          )}
        </div>
      ))}
      {token && (
        <div className="panel" style={{ padding: 10 }}>
          <p style={{ margin: '0 0 6px', fontSize: 13 }}>{k.newToken}</p>
          <code style={{ overflowWrap: 'anywhere' }}>{token}</code>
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

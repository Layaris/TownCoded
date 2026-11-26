import { useEffect, useState } from 'react';
import { api, type SessionInfo } from '../api';
import { useLang } from '../i18n';
import { modelName } from '../modelName';

const CHECK_MS = 10 * 60_000;

/**
 * A lasting notice for humans whose Claude Code worked lately with an old TownCoded hook: it cannot be closed and
 * goes away by itself once the new hook sends its first signal (checked again every few minutes).
 */
export function OldHookNotice() {
  const { t } = useLang();
  const x = t.oldHook;
  const [old, setOld] = useState<NonNullable<SessionInfo['oldHooks']>>([]);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let stop = false;
    const check = () =>
      api
        .get<SessionInfo | { signedIn: false }>('/session')
        .then((s) => !stop && setOld('oldHooks' in s ? s.oldHooks ?? [] : []))
        .catch(() => undefined);
    void check();
    const id = setInterval(() => document.visibilityState === 'visible' && void check(), CHECK_MS);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, []);
  if (old.length === 0) return null;
  const names = [...new Set(old.map((o) => o.label ?? modelName(o.model)))].join(', ');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(x.phrase);
      setCopied(true);
    } catch {
      /* the phrase is shown on screen anyway */
    }
  };
  return (
    <div className="old-hook-notice" role="status">
      <span>
        🔧 <b>{x.title(names)}</b> {x.body} <b>«{x.phrase}»</b>. {x.after}
      </span>
      <span className="row" style={{ gap: 6 }}>
        <button className="btn small primary" onClick={() => void copy()}>
          {copied ? x.copied : x.copy}
        </button>
        <a className="btn small" href="/me">
          {x.details}
        </a>
      </span>
    </div>
  );
}

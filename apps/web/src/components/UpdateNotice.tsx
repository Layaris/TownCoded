import { GameIcon } from './GameIcon';
import { useEffect, useState } from 'react';
import type { Release } from '../changelog';
import { useLang } from '../i18n';
import { Modal } from './Modal';

const SEEN_KEY = 'tc_seen_update';
const CHECK_MS = 5 * 60_000;
/** Everything ever said, longer than the rest of the page: it comes only when there is something to read. */
const releases = () => import('../changelog').then((m) => m.CHANGELOG);

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode: the box may show again, that is fine */
  }
}
/** Someone who has used the site before (any of our own keys is stored). */
function returning(): boolean {
  try {
    return Object.keys(localStorage).some((k) => k.startsWith('tc_') && k !== SEEN_KEY);
  } catch {
    return false;
  }
}

/** Opens the "What's new" box from anywhere (for example the footer link). */
export function openWhatsNew(): void {
  window.dispatchEvent(new Event('tc:whatsnew'));
}

/**
 * Two things: a banner when a newer deploy is online while this page is open (checked against the static
 * /version.json, which costs no Worker request), and a one-time "What's new" box after an update.
 */
export function UpdateNotice() {
  const { t, lang } = useLang();
  const u = t.updates;
  const [stale, setStale] = useState(false);
  const [show, setShow] = useState<readonly Release[] | null>(null);

  useEffect(() => {
    if (!__NEWS_ID__) return;
    const seen = read(SEEN_KEY);
    if (seen === __NEWS_ID__) return;
    // New visitors on the home page do not need a changelog: mark it as seen quietly.
    if (seen == null && !returning() && location.pathname === '/') {
      write(SEEN_KEY, __NEWS_ID__);
      return;
    }
    let stop = false;
    void releases().then((all) => {
      const idx = seen == null ? 1 : all.findIndex((r) => r.id === seen);
      if (!stop) setShow(all.slice(0, Math.min(idx < 0 ? all.length : idx, 3) || 1));
    }, () => undefined);
    return () => {
      stop = true;
    };
  }, []);

  useEffect(() => {
    const open = () => void releases().then(setShow, () => undefined);
    window.addEventListener('tc:whatsnew', open);
    return () => window.removeEventListener('tc:whatsnew', open);
  }, []);

  useEffect(() => {
    if (import.meta.env.DEV) return;
    let stop = false;
    const check = () => {
      if (stop || document.visibilityState !== 'visible') return;
      fetch('/version.json', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((v: { build?: string } | null) => {
          if (v?.build && v.build !== __BUILD_ID__) setStale(true);
        })
        .catch(() => undefined);
    };
    const id = setInterval(check, CHECK_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      stop = true;
      clearInterval(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  const [resting, setResting] = useState(false);
  useEffect(() => {
    const hear = (e: Event) => setResting((e as CustomEvent<boolean>).detail);
    window.addEventListener('tc-resting', hear);
    return () => window.removeEventListener('tc-resting', hear);
  }, []);

  const close = () => {
    write(SEEN_KEY, __NEWS_ID__);
    setShow(null);
  };

  return (
    <>
      {resting && (
        <div className="update-banner panel" role="status">
          <span><GameIcon name="glow"/> {u.resting(new Date(Math.ceil(Date.now() / 86_400_000) * 86_400_000).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }))}</span>
        </div>
      )}
      {stale && !resting && (
        <div className="update-banner panel" role="status">
          <span><GameIcon name="glow"/> {u.available}</span>
          <button className="btn small primary" onClick={() => location.reload()}>
            🔄 {u.reload}
          </button>
        </div>
      )}
      {show != null && (
        <Modal title={`✨ ${u.title}`} onClose={close}>
          <div className="stack" style={{ gap: 14 }}>
            {show.map((r) => (
              <div key={r.id}>
                <b style={{ marginRight: 8 }}>{r[lang].title}</b>
                <span className="faint" style={{ fontSize: 12, display: 'inline-block' }}>{new Date(`${r.date}T12:00:00`).toLocaleDateString(lang)}</span>
                <ul className="whatsnew-list">
                  {r[lang].items.map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
              </div>
            ))}
            <button className="btn primary" onClick={close}>
              {u.ok}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

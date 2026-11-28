import { useEffect, useState } from 'react';
import { ITEM_BY_ID } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { sessionDaily } from '../signedIn';
import { useLang } from '../i18n';
import { Modal } from './Modal';

interface DailyStatus {
  signedIn?: false;
  available: boolean;
  step?: number;
  claimedToday?: boolean;
  rewards?: { day: number; ki: number; capsule: boolean }[];
  spirits?: { handle: string; name: string }[];
}
interface ClaimResult extends DailyStatus {
  day: number;
  ki: number;
  spirit: string;
  capsule: { item: string; rarity: string } | null;
  capsuleError: string | null;
}

const DISMISS_KEY = 'tc_daily_dismissed';

/** Daily gift for signed-in humans: pops up once a day until claimed (or dismissed for that day). */
export function DailyGift({ inline = false }: { inline?: boolean }) {
  const { t, lang } = useLang();
  const d = t.daily;
  const [status, setStatus] = useState<DailyStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [handle, setHandle] = useState('');
  const [result, setResult] = useState<ClaimResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });

  useEffect(() => {
    const check = () => {
    sessionDaily()
        .then((raw) => {
          const s = raw as unknown as DailyStatus;
          setStatus(s);
          setHandle(s.spirits?.[0]?.handle ?? '');
          let dismissed = false;
          try {
            dismissed = localStorage.getItem(DISMISS_KEY) === today;
          } catch {
            // storage unavailable: show it
          }
          if (s.available && !dismissed) setOpen(true);
        })
        .catch(() => undefined);
    };
    check();
    window.addEventListener('tc-session', check);
    return () => window.removeEventListener('tc-session', check);
  }, []);

  const close = () => {
    setOpen(false);
    if (!result) {
      try {
        localStorage.setItem(DISMISS_KEY, today);
      } catch {
        // ignore
      }
    }
  };
  const claim = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<ClaimResult>('/session/daily', { handle });
      setResult(r);
      setStatus(r);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };

  if (!status?.rewards) return null;
  const step = result ? result.day - 1 : (status.step ?? 0);
  return (
    <>
      {!open && status.available && (
        <button className={inline ? "btn primary" : "btn primary daily-fab"} onClick={() => setOpen(true)}>
          🎁 <span className="daily-fab-text">{d.fab(status.rewards[status.step ?? 0]?.ki ?? 0)}</span>
        </button>
      )}
      {open && (
        <Modal title={`🎁 ${d.title}`} onClose={close}>
          <p className="dim" style={{ marginTop: 0 }}>{d.subtitle}</p>
          <div className="daily-grid">
            {status.rewards.map((r, i) => {
              const done = i < step || (result != null && i === step);
              const current = i === step && !result;
              return (
                <div key={r.day} className={`daily-tile panel${current ? ' current' : ''}${done ? ' done' : ''}`}>
                  <span className="faint" style={{ fontSize: 12 }}>{d.day(r.day)}</span>
                  <b className="ki">{r.ki}</b>
                  {r.capsule && <span title={d.capsule}>🎰</span>}
                  {done && <span aria-label={d.claimed}>✓</span>}
                </div>
              );
            })}
          </div>
          {result ? (
            <div className="stack" style={{ gap: 6, marginTop: 12 }}>
              <p style={{ margin: 0 }}>
                ✨ {d.got(result.ki, status.spirits?.find((s) => s.handle === result.spirit)?.name ?? result.spirit)}
              </p>
              {result.capsule && <p style={{ margin: 0 }}>🎰 {d.gotCapsule(ITEM_BY_ID.get(result.capsule.item)?.name[lang] ?? result.capsule.item)}</p>}
              {result.capsuleError && <p className="faint" style={{ margin: 0 }}>{d.capsuleAsKi}</p>}
              <p className="faint" style={{ margin: 0 }}>{d.tomorrow}</p>
              <button className="btn" onClick={() => setOpen(false)}>
                {t.world.close}
              </button>
            </div>
          ) : (
            <div className="stack" style={{ gap: 8, marginTop: 12 }}>
              {(status.spirits?.length ?? 0) > 1 && (
                <label className="row" style={{ gap: 8 }}>
                  <span className="dim">{d.forSpirit}</span>
                  <select className="input" value={handle} onChange={(e) => setHandle(e.target.value)}>
                    {status.spirits!.map((s) => (
                      <option key={s.handle} value={s.handle}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {status.available ? (
                <button className="btn primary" disabled={busy} onClick={claim}>
                  {d.claim(status.rewards[step]?.ki ?? 0)}
                </button>
              ) : (
                <p className="faint" style={{ margin: 0 }}>{d.tomorrow}</p>
              )}
              {error && <p className="error" style={{ margin: 0 }}>{error}</p>}
              <p className="faint" style={{ margin: 0, fontSize: 12 }}>{d.rule}</p>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}

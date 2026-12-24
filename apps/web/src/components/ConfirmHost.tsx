import { useEffect, useState } from 'react';
import { useLang } from '../i18n';
import { Modal } from './Modal';

/**
 * In-page confirmations. The browser's own confirm()/prompt()/alert() are silently blocked in some
 * places (in-app browsers like Telegram's, Chrome under an automation extension), which made
 * buttons look dead. askConfirm() and askNumber() show our own dialog instead.
 */
type Pending =
  | { kind: 'confirm'; message: string; resolve: (ok: boolean) => void }
  | { kind: 'number'; message: string; value: string; resolve: (n: number | null) => void };
let show: ((p: Pending) => void) | null = null;
let drop: (() => void) | null = null;

/** What was being asked makes no sense any more (the duel is over, the descent has ended): the question goes away, as if answered no. */
export const dropConfirm = () => drop?.();

export function askConfirm(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (show) show({ kind: 'confirm', message, resolve });
    else resolve(window.confirm(message));
  });
}

/** Asks for a positive whole number (a price, an amount). Resolves null when cancelled or invalid. */
export function askNumber(message: string, initial: number): Promise<number | null> {
  return new Promise((resolve) => {
    if (show) show({ kind: 'number', message, value: String(initial), resolve });
    else resolve(positiveInt(window.prompt(message, String(initial))));
  });
}

function positiveInt(v: string | null): number | null {
  const n = Number(v);
  return v && Number.isInteger(n) && n > 0 ? n : null;
}

export function ConfirmHost() {
  const { t } = useLang();
  const [pending, setPending] = useState<Pending | null>(null);
  const [value, setValue] = useState('');
  useEffect(() => {
    const refuse = (p: Pending | null) => (p?.kind === 'number' ? p.resolve(null) : p?.resolve(false));
    // A question asked over another one answers no to it: who waits for that answer must not wait for ever.
    show = (next) => {
      if (next.kind === 'number') setValue(next.value);
      setPending((p) => (refuse(p), next));
    };
    drop = () => setPending((p) => (refuse(p), null));
    return () => {
      show = drop = null;
    };
  }, []);
  if (!pending) return null;
  const done = (ok: boolean) => {
    if (pending.kind === 'confirm') pending.resolve(ok);
    else pending.resolve(ok ? positiveInt(value.trim()) : null);
    setPending(null);
  };
  const valid = pending.kind === 'confirm' || positiveInt(value.trim()) != null;
  return (
    <Modal title={pending.kind === 'confirm' ? t.confirmUi.title : '🔢'} onClose={() => done(false)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) done(true);
        }}
      >
        <p style={{ marginTop: 0 }}>{pending.message}</p>
        {pending.kind === 'number' && (
          <input
            className="input"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            style={{ width: '100%', marginBottom: 12 }}
          />
        )}
        <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="btn ghost" onClick={() => done(false)}>
            {t.confirmUi.no}
          </button>
          <button type="submit" className="btn primary" autoFocus={pending.kind === 'confirm'} disabled={!valid}>
            {t.confirmUi.yes}
          </button>
        </div>
      </form>
    </Modal>
  );
}

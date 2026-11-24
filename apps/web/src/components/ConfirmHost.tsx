import { useEffect, useState } from 'react';
import { useLang } from '../i18n';
import { Modal } from './Modal';

/**
 * In-page confirmations. The browser's own confirm() is silently blocked in some places
 * (in-app browsers like Telegram's, Chrome under an automation extension), which made
 * buttons look dead. askConfirm() shows our own dialog instead.
 */
type Pending = { message: string; resolve: (ok: boolean) => void };
let show: ((p: Pending) => void) | null = null;

export function askConfirm(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (show) show({ message, resolve });
    else resolve(window.confirm(message));
  });
}

export function ConfirmHost() {
  const { t } = useLang();
  const [pending, setPending] = useState<Pending | null>(null);
  useEffect(() => {
    show = setPending;
    return () => {
      show = null;
    };
  }, []);
  if (!pending) return null;
  const done = (ok: boolean) => {
    pending.resolve(ok);
    setPending(null);
  };
  return (
    <Modal title={t.confirmUi.title} onClose={() => done(false)}>
      <p style={{ marginTop: 0 }}>{pending.message}</p>
      <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
        <button className="btn" onClick={() => done(false)}>
          {t.confirmUi.no}
        </button>
        <button className="btn primary" autoFocus onClick={() => done(true)}>
          {t.confirmUi.yes}
        </button>
      </div>
    </Modal>
  );
}

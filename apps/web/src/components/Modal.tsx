import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLang } from '../i18n';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useLang();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  // Rendered on <body> so it always sits above the floating buttons (chat, daily gift).
  return createPortal(
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div className="modal panel town-paper" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="btn small" onClick={onClose}>
            {t.world.close}
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLang } from '../i18n';
import { Guard } from './Guard';

/** Open dialogs, newest last: Escape and the focus trap belong to the topmost one only (a confirm over Activities). */
const stack: symbol[] = [];
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useLang();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  // Read during the first render, before a child's autoFocus moves the focus inside.
  const opener = useRef(typeof document !== 'undefined' && document.activeElement instanceof HTMLElement ? document.activeElement : null);
  useEffect(() => {
    const id = Symbol('modal');
    stack.push(id);
    const back = opener.current;
    // Focus enters the dialog (unless a field inside already took it): the dialog itself,
    // so no control looks chosen. Tab then goes to the first one.
    if (!box.current?.contains(document.activeElement)) box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== id) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close.current();
        return;
      }
      if (e.key !== 'Tab' || !box.current) return;
      // Tab and Shift+Tab stay inside the dialog.
      const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (!items.length) {
        e.preventDefault();
        box.current.focus();
        return;
      }
      const at = items.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && (at <= 0 || !box.current.contains(document.activeElement))) {
        e.preventDefault();
        items[items.length - 1]!.focus();
      } else if (!e.shiftKey && (at === items.length - 1 || at === -1)) {
        e.preventDefault();
        items[0]!.focus();
      }
    };
    const onFeet = () => close.current();
    window.addEventListener('keydown', onKey);
    // The spirit has just got on its feet, perhaps for a duel: nothing stays in front of it.
    window.addEventListener('tc-feet', onFeet);
    return () => {
      window.removeEventListener('tc-feet', onFeet);
      window.removeEventListener('keydown', onKey);
      const i = stack.indexOf(id);
      if (i >= 0) stack.splice(i, 1);
      // Focus goes back to the control that opened the dialog, if it is still on the page.
      if (back && back.isConnected && back !== document.body) back.focus();
    };
  }, []);
  // Rendered on <body> so it always sits above the floating buttons (chat, daily gift).
  return createPortal(
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div ref={box} tabIndex={-1} className="modal panel town-paper" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="btn ghost modal-close" onClick={onClose} aria-label={t.world.close} title={t.world.close}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <Guard fallback={<p className="error">{t.crash.part}</p>}>{children}</Guard>
      </div>
    </div>,
    document.body,
  );
}

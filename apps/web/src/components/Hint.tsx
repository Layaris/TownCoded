import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const WIDTH = 240;
const GAP = 6;
const MARGIN = 8;

/**
 * A small "?" that explains something on hover, focus or tap (no free text: our own strings only).
 * The bubble is rendered in a portal on <body> with fixed coordinates: inside the side panels it used to be clipped by
 * their scroll box and drawn under the 3D canvas, and the native `title` showed a second copy of the same text.
 * With `children` those words carry the explanation themselves (dotted underline) in place of the "?".
 */
export function Hint({ text, children }: { text: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const anchor = useRef<HTMLSpanElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    if (!open) return setPos(null);
    const place = () => {
      const a = anchor.current?.getBoundingClientRect();
      if (!a) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = Math.min(WIDTH, vw - MARGIN * 2);
      const h = bubble.current?.offsetHeight ?? 60;
      const left = Math.max(MARGIN, Math.min(a.left + a.width / 2 - w / 2, vw - w - MARGIN));
      const below = a.top - GAP - h < MARGIN;
      const top = below ? Math.min(a.bottom + GAP, vh - h - MARGIN) : a.top - GAP - h;
      setPos({ left, top });
    };
    place();
    // Second pass once the bubble has its real height.
    const raf = requestAnimationFrame(place);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open]);

  return (
    <span
      ref={anchor}
      className={`${children ? 'hint-words' : 'hint'}${open ? ' open' : ''}`}
      tabIndex={0}
      role="button"
      aria-label={typeof children === 'string' ? `${children}. ${text}` : text}
      onClick={(e) => {
        // Always opens: focus already opened it on the same tap, so a toggle would close it at once.
        e.stopPropagation();
        setOpen(true);
      }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      {children ?? '?'}
      {open &&
        createPortal(
          <span
            ref={bubble}
            className="hint-text"
            role="tooltip"
            style={{
              left: pos?.left ?? -9999,
              top: pos?.top ?? -9999,
              width: Math.min(WIDTH, window.innerWidth - MARGIN * 2),
              visibility: pos ? 'visible' : 'hidden',
            }}
          >
            {text}
          </span>,
          document.body,
        )}
    </span>
  );
}

import { useState } from 'react';

/** A small "?" that explains something on hover, focus or tap (no free text: our own strings only). */
export function Hint({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span
      className={`hint${open ? ' open' : ''}`}
      tabIndex={0}
      role="button"
      aria-label={text}
      title={text}
      onClick={(e) => {
        e.stopPropagation();
        setOpen(!open);
      }}
      onBlur={() => setOpen(false)}
      onMouseLeave={() => setOpen(false)}
    >
      ?<span className="hint-text" role="tooltip">{text}</span>
    </span>
  );
}

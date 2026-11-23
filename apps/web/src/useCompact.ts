import { useEffect, useState } from 'react';

/** True on phone-sized screens: the island then shows only the labels that matter. */
export function useCompact(maxWidth = 720): boolean {
  const query = `(max-width: ${maxWidth}px)`;
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setCompact(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return compact;
}

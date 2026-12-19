import { useId, type ReactElement } from 'react';
import type { Relic } from '@towncoded/shared';

// Each silhouette works on its own, even before the player has found its colour.
const art: Record<Relic, ReactElement> = {
  compass: <>
    <circle cx="32" cy="10" r="6" fill="none" stroke="#ffe19b" strokeWidth="4"/>
    <circle cx="32" cy="36" r="23"/>
    <circle cx="32" cy="36" r="18" fill="#245366"/>
    <path d="M32 19v5m0 24v5M15 36h5m24 0h5" stroke="#fbe4ac"/>
    <path d="m19 49 7-19 19-7-7 19z" fill="#fff4cc"/><path d="M26 30l19-7-7 19z" fill="#ee5954"/>
    <circle cx="32" cy="36" r="3"/>
  </>,
  shell: <>
    <path d="M21 48 16 57q15 6 32 0l-6-9"/>
    <path d="M27 53Q-2 36 6 25q-1-7 8-8 2-9 11-6 7-7 14 0 9-3 11 6 9 1 8 8 8 11-21 28z" fill="#ffb29e"/>
    <path d="M14 17q5 18 17 35L25 11q0 25 7 41l7-41q0 25-6 41 14-21 17-35" fill="#fff1bd" stroke="#c6736e"/>
    <circle cx="32" cy="50" r="7" fill="#fff8ea"/><circle cx="30" cy="48" r="3" fill="white" stroke="none"/>
  </>,
  oar: <g transform="rotate(42 32 32)">
    <path d="M29 32V10q-9-1-6-5h18q3 4-6 5v22z" fill="#b06c41"/>
    <path d="M29 25h6l7 10-1 23q-9 5-18 0l-1-23z"/>
    <path d="M32 28v31" stroke="#994c35"/><path d="M23 43l9 5 9-5v7l-9 5-9-5z" fill="#327872"/>
    <path d="M29 17h6m-6 4h6" stroke="#ffe998"/>
  </g>,
  crystal: <>
    <path d="M7 46 4 24l15 5 13 28zM38 53l7-22 15-10-4 23-20 14z" fill="#ed6f47"/>
    <path d="M32 60 16 42l2-25L32 4l14 13 2 25z" fill="#ff8553"/>
    <path d="m18 17 14 7 14-7-6 24-8 19-7-19z"/>
    <path d="m32 4 2 19-15-6zM23 36l5-10 4 25z" fill="#fffacc" stroke="none"/>
  </>,
  mask: <>
    <path d="M8 31Q4 14 9 5l16 11q7-3 14 0L55 5q6 9 1 26 3 17-24 29Q5 48 8 31z" fill="#fff0d9"/>
    <path d="M12 20V11l9 8-9 6zm40 0v-9l-9 8 9 6zM26 22l6 7 6-7-6-5z" fill="#e1504a" stroke="none"/>
    <path d="M14 30q5 10 12 7m24-7q-5 10-12 7M29 46h6l-3 3z" strokeWidth="3" fill="#463244"/>
    <path d="m15 41 5 3m29-3-5 3" stroke="#e1504a" strokeWidth="3"/>
  </>,
  bell: <>
    <circle cx="32" cy="10" r="6"/><circle cx="32" cy="51" r="7" fill="#bc6345"/>
    <path d="M10 46c10-7-2-32 22-32s12 25 22 32z"/>
    <path d="M16 28q16-7 32 0l1 9q-17-6-34 0z" fill="#468879"/>
    <rect x="8" y="45" width="48" height="7" rx="3"/><circle cx="32" cy="30" r="4"/>
    <path d="M22 25q0-5 7-6" stroke="#fff6c5" strokeWidth="3"/>
  </>,
  mirror: <>
    <path d="M29 36h6l2 22q-5 5-10 0z"/><circle cx="32" cy="25" r="21"/>
    <circle cx="32" cy="25" r="16" fill="#80bed6"/>
    <path d="M33 10q-18 14 6 29Q21 44 17 27q-1-14 16-17z" fill="#fbf9db" stroke="none"/>
    <path d="m40 17 1 4 4 1-4 1-1 4-1-4-4-1 4-1z" fill="white" stroke="none"/>
    <path d="M27 47h10" stroke="#f79989" strokeWidth="4"/>
  </>,
  ribbon: <>
    <path d="M29 26q-3 13-19 21l8 1 3 9q11-5 12-27 6 25 17 28l-1-9 9-1q-15-9-21-24z" fill="#dc516b"/>
    <path d="M32 24C0-12-6 49 32 31c38 18 32-43 0-7z" fill="#ff9497"/>
    <path d="M13 22q8 0 16 6-14 7-16-6zm38 0q-8 0-16 6 14 7 16-6z" fill="#ae3957"/>
    <rect x="25" y="21" width="14" height="14" rx="5"/>
  </>,
  feather: <>
    <path d="M15 51Q11 34 23 22l1 9 4-14Q34 7 57 4q-1 19-9 26l-11 1 8 3q-10 15-30 17z" fill="#edf8ff"/>
    <path d="M15 51q15-8 32-33L31 38l8-1q-6 10-24 14z" fill="#7dbed4" stroke="none"/>
    <path d="M7 59 46 17" stroke="#876353" strokeWidth="3"/>
  </>,
};

export function RelicArt({ id, locked = false }: { id: Relic; locked?: boolean }) {
  const gradient = useId();
  return <svg className="relic-art" width="46" height="46" data-locked={locked} aria-hidden="true" viewBox="0 0 64 64"
    stroke="#492e3e" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" fill={`url(#${gradient})`}>
    <defs>
      <linearGradient id={gradient} x2=".3" y2="1">
        <stop stopColor="#fff6bf"/><stop offset=".48" stopColor="#f6c164"/><stop offset="1" stopColor="#bd6438"/>
      </linearGradient>
    </defs>
    {art[id]}
  </svg>;
}

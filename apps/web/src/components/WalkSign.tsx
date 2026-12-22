/** The drawings on the round buttons of the walk: a soft filled part and a line on top (walk.css). Little people for what the body does. */
const SIGNS = {
  jump: { soft: 'M5.5 22.2c0-1 2.9-1.8 6.5-1.8s6.5.8 6.5 1.8Z', line: 'M7 5.6l5 3.9 5-3.9M12 9.5v4.4l-3.6 1.7.5 3M12 13.9l3.4 1.4-1 3.1', head: [12, 4.3] },
  slide: { soft: 'M3 21.6h18.5l-2.8-2H5.4Z', line: 'M15.2 9.2 10.4 14l4.6 1.8 5.3 2.6M10.4 14l-2.6 3.8H4M15.2 9.2l3.9 2.3M2.6 6.5h5.8M2.6 10.3h4.2', head: [16.7, 5.7] },
  low: { soft: 'M4.5 21.8h15l-2.4-2H6.9Z', line: 'M12.6 11.6 8.2 15.6l5.9.4-1.6 3.8M12.6 11.6l3.6 2.6M19.5 3.5v5M17.4 6.6l2.1 2.1 2.1-2.1', head: [13.2, 7.7] },
  toss: { soft: 'M9.6 13.2 3 20.4c-.6.7.3 1.6 1 1l7.4-6.4Z', line: 'M7.6 11.4 4.4 15M12.6 16.4 9.2 19.8M8.6 15.4 5.4 18.8', head: [15.2, 8.8, 5.2] },
  gest: {
    soft: 'M8 12.5V7.2a1.4 1.4 0 0 1 2.8 0V5.4a1.4 1.4 0 0 1 2.8 0v1.8a1.4 1.4 0 0 1 2.8 0v6.3a6.2 6.2 0 0 1-6.2 6.5c-2.4 0-3.8-1.3-4.9-3.5l-1.7-3.3c-.6-1.3 1-2.2 1.9-1.1Z',
    line: 'M8 12.5V7.2a1.4 1.4 0 0 1 2.8 0V11m0-.5V5.4a1.4 1.4 0 0 1 2.8 0V11m0-3.8a1.4 1.4 0 0 1 2.8 0v6.3a6.2 6.2 0 0 1-6.2 6.5c-2.4 0-3.8-1.3-4.9-3.5l-1.7-3.3c-.6-1.3 1-2.2 1.9-1.1L8 14.5M18.6 3.4c1 .8 1.7 1.9 2 3.2M4.9 3.9c-.8.7-1.3 1.6-1.6 2.6',
  },
  // A paw: the mount comes when it is called.
  mount: {
    soft: 'M12 11.3c-2.9 0-5.3 2.7-5.3 5.2 0 1.8 1.2 2.8 2.8 2.8.9 0 1.6-.4 2.5-.4s1.6.4 2.5.4c1.6 0 2.8-1 2.8-2.8 0-2.5-2.4-5.2-5.3-5.2Z',
    line: 'M12 11.3c-2.9 0-5.3 2.7-5.3 5.2 0 1.8 1.2 2.8 2.8 2.8.9 0 1.6-.4 2.5-.4s1.6.4 2.5.4c1.6 0 2.8-1 2.8-2.8 0-2.5-2.4-5.2-5.3-5.2ZM4.7 9.3v1.7M9.3 5.2v2.2M14.7 5.2v2.2M19.3 9.3v1.7',
  },
  cloud: {
    soft: 'M6.8 18.6h10.4a3.9 3.9 0 0 0 .6-7.7A5.7 5.7 0 0 0 7 9.7a4.5 4.5 0 0 0-.2 8.9Z',
    line: 'M6.8 18.6h10.4a3.9 3.9 0 0 0 .6-7.7A5.7 5.7 0 0 0 7 9.7a4.5 4.5 0 0 0-.2 8.9ZM9 15.3c2.6.6 4.9-.4 4.9-2.3 0-1.3-1.7-1.8-2.3-.7M4.6 21.4h6.2M14 21.4h3.4',
  },
  // What windows and bars do: line only, thicker.
  help: { soft: '', line: 'M8.6 9.1a3.5 3.5 0 1 1 5.3 3c-1.2.7-1.9 1.4-1.9 2.700M12 18.300v.1' },
  close: { soft: '', line: 'M6.5 6.500l11 11M17.5 6.500l-11 11' },
  fill: { soft: '', line: 'M4.5 9V4.500H9M15 4.500h4.500V9M19.5 15v4.500H15M9 19.500H4.500V15' },
  shrink: { soft: '', line: 'M9 4.500V9H4.500M19.5 9H15V4.500M15 19.500V15h4.500M4.5 15H9v4.5' },
  down: { soft: '', line: 'M12 4.500v14M6 13l6 6 6-6' },
  bin: { soft: 'M6.5 8h11l-.9 12H7.400Z', line: 'M4.5 7.500h15M9.5 7V4.500h5V7M6.5 8l.9 12h9.200l.9-12M10.3 11.500v5M13.7 11.500v5' },
  flag: { soft: 'M6 5c4-2 7 2 12 0v8.500c-5 2-8-2-12 0Z', line: 'M6 3.500v17M6 5c4-2 7 2 12 0v8.500c-5 2-8-2-12 0' },
  block: { soft: '', line: 'M12 4a8 8 0 1 0 .1 0ZM6.5 6.500l11 11' },
  send: { soft: 'M4 5l17 7-17 7 3-7Z', line: 'M4 5l17 7-17 7 3-7ZM7 12h7' },
} satisfies Record<string, { soft: string; line: string; head?: number[] }>;

export function WalkSign({ of }: { of: keyof typeof SIGNS }) {
  const s: { soft: string; line: string; head?: number[] } = SIGNS[of];
  return (
    <svg className="walk-sign" viewBox="0 0 24 24" aria-hidden="true">
      {s.soft && <path className="soft" d={s.soft} />}
      <path d={s.line} />
      {s.head && <circle className="full" cx={s.head[0]} cy={s.head[1]} r={s.head[2] ?? 1.75} />}
    </svg>
  );
}

/** The wait of a button: a gold ring that closes while the drawing is dim. Give it a new key to start it again. */
export function WalkRest({ ms }: { ms: number }) {
  return (
    <svg className="walk-ring" viewBox="0 0 64 64" aria-hidden="true" style={{ ['--ms' as string]: `${ms}ms` }}>
      <circle cx="32" cy="32" r="30" pathLength="1" />
    </svg>
  );
}

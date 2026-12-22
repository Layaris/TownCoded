import { useEffect, useState, type MutableRefObject } from 'react';
import type { WorldSnapshot } from '@towncoded/shared';
import { usePit } from '../three/abyss';
import { AbyssScene } from '../three/AbyssScene';
import type { Steering } from '../three/walkGround';
import './abyss.css';

/** The most anybody waits in the dark for a room to be drawn. */
const PATIENCE_MS = 7000;

/** The pagoda in place of the island, with the dark of the stairs between one floor and the next. */
export default function AbyssStage({ me, world, steering, covered }: { me: string; world: WorldSnapshot; steering: MutableRefObject<Steering>; covered: boolean }) {
  const p = usePit();
  const [drawn, setDrawn] = useState(false);
  const [lite] = useState(() => {
    try {
      return localStorage.getItem('tc_quality') === 'lite';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    const id = setTimeout(() => setDrawn(true), PATIENCE_MS);
    return () => clearTimeout(id);
  }, []);
  if (!p) return null;
  return (
    <div className="abyss-stage" aria-hidden="true">
      <AbyssScene p={p} world={world} handle={me} steering={steering} lite={lite} still={covered} onReady={() => setDrawn(true)} />
      {drawn ? <i key={p.v.floor} className="abyss-veil" data-lift="true" /> : <i className="abyss-veil" />}
    </div>
  );
}

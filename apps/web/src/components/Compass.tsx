import { useEffect, useRef, type MutableRefObject } from 'react';
import type { Steering } from '../three/walkGround';
import { walkers } from '../three/walkers';
import './isle.css';

/** Which way what is looked for is (the hill, the ghost, the next lantern), and how far: it is often behind the great tree or out of the view. */
export function Compass({ handle, steering, to }: { handle: string; steering: MutableRefObject<Steering>; to: () => { x: number; z: number } | null | undefined }) {
  const arrow = useRef<HTMLElement>(null);
  const steps = useRef<HTMLSpanElement>(null);
  const where = useRef(to);
  where.current = to;
  useEffect(() => {
    const id = setInterval(() => {
      const me = walkers.get(handle);
      const at = where.current();
      if (!me || !at || !arrow.current || !steps.current) return;
      const x = at.x - me.x, z = at.z - me.z;
      // Up is where the view looks.
      const turn = Math.atan2(-x, -z) - steering.current.yaw;
      arrow.current.style.transform = `rotate(${-turn}rad)`;
      const far = Math.hypot(x, z);
      steps.current.textContent = `${Math.round(far)} m`;
      // Once there, nothing to point at.
      steps.current.parentElement!.hidden = far < 2.6;
    }, 90);
    return () => clearInterval(id);
  }, [handle, steering]);
  return <span className="isle-compass" aria-hidden="true"><i ref={arrow}><svg viewBox="0 0 24 24"><path d="M12 2.5 19.5 20 12 15.8 4.5 20Z" /></svg></i><span ref={steps} /></span>;
}

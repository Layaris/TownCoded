import { THREADS, type Stitch } from '@towncoded/shared';
import { useMemo, useEffect } from 'react';
import { Craft } from './Craft';

function band(c: Craft, s: Stitch, cx: number, y: number, z: number, step: number, count: number) {
  const color = THREADS[s.color]!;
  for (let i = 0; i < count; i++) {
    const x = cx + (i - (count - 1) / 2) * step;
    for (const side of [-1, 1]) {
      if (s.motif === 'rice') {
        c.beam(color, x + side * step * 0.22, y, z, step * 0.4, step * 0.16, step * 0.12, 0, side * 0.81);
      } else {
        const rise = s.motif === 'diamond' ? step * 0.2 : 0;
        c.beam(color, x + side * step * 0.22, y + rise, z, step * 0.54, step * 0.14, step * 0.12, 0, -side * 0.78);
        if (s.motif === 'diamond') c.beam(color, x + side * step * 0.22, y - rise, z, step * 0.54, step * 0.14, step * 0.12, 0, side * 0.78);
        else c.beam(color, x + side * step * 0.44, y - step * 0.2, z, step * 0.13, step * 0.13, step * 0.12);
      }
    }
  }
}
export function embroidery(s: Stitch) {
  const c = new Craft();
  if (s.placement === 'obi') for (const side of [-1, 1]) band(c, s, side * 0.178, 0.804, 0.309, 0.067, 3);
  else if (s.placement === 'sleeve') band(c, s, 0.48, 0.86, 0.238, 0.078, 3);
  else band(c, s, 0, 0.664, 0.285, 0.083, 7);
  return c.finish()!;
}
export function Noren({ pattern }: { pattern: Stitch }) {
  const geometry = useMemo(() => {
    const c = new Craft();
    for (const x of [-0.54, 0.54]) {
      c.post('#703f2c', x, 0.62, 0, 0.034, 1.24);
      c.post('#eba956', x, 1.23, 0, 0.041, 0.08);
    }
    c.beam('#4b2822', 0, 1.16, 0, 1.27, 0.062, 0.07);
    for (const x of [-0.319, 0, 0.319]) {
      c.beam(pattern.color === 5 ? '#efb666' : '#265467', x, 0.988, 0.038, 0.303, 0.4, 0.04);
      band(c, pattern, x, 0.9, 0.063, 0.124, 2);
      c.beam('#deb975', x, 1.13, 0.063, 0.303, 0.018, 0.012);
    }
    return c.finish()!;
  }, [pattern.color, pattern.motif]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial vertexColors />
    </mesh>
  );
}

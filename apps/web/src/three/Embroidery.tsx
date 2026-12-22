import { THREADS, type Stitch } from '@towncoded/shared';
import { useMemo, useEffect } from 'react';
import { Craft } from './Craft';

function band(c: Craft, s: Stitch, cx: number, y: number, z: number, step: number, count: number) {
  const color = THREADS[s.color]!;
  for (let i = 0; i < count; i++) {
    const x = cx + (i - (count - 1) / 2) * step;
    for (const side of [-1, 1]) {
      if (s.motif === 'rice') {
        c.beam(color, x + side * step * 0.22, y, z, step * 0.425, step * 0.18, step * 0.13, 0, side * 0.81);
      } else if (s.motif === 'diamond') {
        for (const row of [-1, 1]) {
          c.beam(
            color,
            x + side * step * 0.212,
            y + row * step * 0.186,
            z,
            step * 0.555,
            step * 0.155,
            step * 0.142,
            0,
            -side * row * 0.738,
          );
        }
      } else {
        for (const j of [0, 1]) {
          const a = ((j + 0.5) * Math.PI) / 4;
          c.beam(
            color,
            x + side * step * 0.4 * Math.sin(a),
            y + step * (0.39 * Math.cos(a) - 0.2),
            z,
            step * 0.29,
            step * 0.166,
            step * 0.128,
            0,
            -side * a,
          );
        }
      }
    }
  }
}
/** The stitches laid flat, at depth 0, for the haori of the new spirits: `spiritParts.ts` lays them on its cloth. */
export function flatEmbroidery(s: Stitch) {
  const c = new Craft();
  if (s.placement === 'obi') for (const side of [-1, 1]) band(c, s, side * 0.18, 0.84, 0, 0.054, 3);
  else if (s.placement === 'sleeve') band(c, s, 0.48, 0.79, 0, 0.058, 3);
  // The haori is open in front.
  else for (const side of [-1, 1]) band(c, s, side * 0.185, 0.62, 0, 0.066, 3);
  return c.finish()!;
}
export function embroidery(s: Stitch) {
  const c = new Craft();
  if (s.placement === 'obi') {
    // Keep the knot and the rank seal clear.
    for (const side of [-1, 1]) band(c, s, side * 0.228, 0.806, 0, 0.062, 3);
  } else if (s.placement === 'sleeve') band(c, s, 0.532, 0.864, 0, 0.066, 3);
  else band(c, s, 0, 0.671, 0, 0.077, 7);
  const g = c.finish()!;
  const p = g.getAttribute('position');
  // Fit the stitches to the curved surfaces of haori-v2, in rig coordinates.
  // A flat strip would float off the sleeve when the character turns.
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i));
    const depth =
      s.placement === 'sleeve' ? 0.231 - 2.7 * (x - 0.546) ** 2 : s.placement === 'obi' ? 0.349 - 0.77 * x * x : 0.28 - 0.409 * x * x;
    p.setZ(i, p.getZ(i) + depth);
  }
  g.computeVertexNormals();
  return g;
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

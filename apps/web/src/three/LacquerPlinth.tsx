import { useMemo, useEffect } from 'react';
import * as T from 'three';
import { Craft } from './Craft';

function displayStand() {
  const c = new Craft();
  const band = (y: number, base: number, top: number, height: number, color: string) =>
    c.add(new T.CylinderGeometry(top, base, height, 48), color, 0, y + height * 0.5, 0);
  // The original plinth top stays at y=0 so sandals and exhibits still meet it.
  band(-0.317, 0.98, 1.04, 0.055, '#34282b');
  band(-0.263, 1.045, 1.079, 0.035, '#cf8d43');
  band(-0.229, 1.08, 1.075, 0.14, '#184451');
  band(-0.09, 1.079, 1.068, 0.037, '#e7ae58');
  band(-0.054, 1.066, 1.051, 0.04, '#2b5b5c');
  band(-0.015, 1.036, 1.033, 0.014, '#bb985a');
  band(-0.009, 1.016, 1.014, 0.009, '#9fb389');
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    const x = Math.sin(a),
      z = Math.cos(a);
    c.beam(i % 3 ? '#92b3a2' : '#f5d798', x * 1.076, -0.16, z * 1.076, 0.066, 0.066, 0.015, a, Math.PI * 0.25);
    if (i % 3 === 0) c.beam('#8e382d', x * 1.084, -0.16, z * 1.084, 0.033, 0.033, 0.008, a, Math.PI * 0.25);
  }
  return c.finish()!;
}

/** One batch for the lip, lacquer and brass inlays, also used for close inspection. */
export function LacquerPlinth() {
  const geometry = useMemo(displayStand, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.62} metalness={0.06} />
    </mesh>
  );
}

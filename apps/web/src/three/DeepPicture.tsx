import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Deep, deepOf } from './deep';

const target = new THREE.Vector3();

const quality = () => { try { return localStorage.getItem('tc_quality'); } catch { return null; } };
/** This computer once proved too slow for it: until the page is loaded again nobody asks it any more. */
let tired = false;

/**
 * Draws the scene it stands in with the dark of the corners and the short shadows of `deep.ts`. For computers: phones and the light
 * quality draw as before, and a computer that cannot keep 40 pictures a second gives it up by itself (unless its human chose the high quality).
 */
export function DeepPicture({ on = true, power = 1 }: { on?: boolean; power?: number }) {
  const [plain, setPlain] = useState(() => {
    const chosen = quality();
    return chosen === 'lite' || (chosen !== 'high' && (tired || matchMedia('(pointer: coarse)').matches));
  });
  return on && !plain ? <Drawing power={power} onTired={() => {
    if (quality() === 'high') return;
    tired = true;
    setPlain(true);
  }} /> : null;
}

function Drawing({ power, onTired }: { power: number; onTired: () => void }) {
  const pace = useRef({ time: 0, frames: 0, slow: -1 });
  const { gl, scene } = useThree();
  const deep = useMemo(() => new Deep(), []);
  useEffect(() => {
    scene.add(deep.shade);
    deepOf(gl, deep);
    return () => {
      scene.remove(deep.shade);
      deepOf(gl, null);
      deep.dispose();
    };
  }, [gl, scene, deep]);
  const seen = useRef({ frame: 0, sun: null as THREE.DirectionalLight | null }), way = useMemo(() => new THREE.Vector3(), []);
  // With a number here React Three Fiber leaves the drawing to us.
  useFrame((state, dt) => {
    const p = pace.current;
    // A pause of the page is not a slow picture.
    if (dt < 1) p.time += dt, p.frames++;
    if (p.time > 2.5) {
      p.slow = p.slow < 0 ? 0 : p.frames / p.time < 40 ? p.slow + 1 : 0;
      p.time = p.frames = 0;
      if (p.slow >= 2) onTired();
    }
    const { current } = seen;
    if (current.frame++ % 90 === 0) {
      current.sun = null;
      state.scene.traverse((o) => { if (!current.sun && (o as THREE.DirectionalLight).isDirectionalLight && o.castShadow) current.sun = o as THREE.DirectionalLight; });
    }
    if (current.sun) deep.light(way.setFromMatrixPosition(current.sun.matrixWorld).sub(current.sun.target.getWorldPosition(target)), Math.min(1, current.sun.intensity / 2));
    deep.power = power;
    deep.draw(gl, state.scene, state.camera);
  }, 1);
  return null;
}

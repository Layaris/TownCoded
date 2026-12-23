import { useLayoutEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Models and materials stay in memory from one scene to the next, and each remembers every renderer that ever drew it, to tell it when
 * it goes away: so every island ever opened stayed in memory, with its canvas and the whole page around it. Telling them "gone" when a
 * scene closes makes them forget it. They are not lost: the next renderer sends them to the graphics card again.
 */
type Thing = { dispose(): void };
function drawn(scene: THREE.Object3D, into = new Set<Thing>()): Set<Thing> {
  const picture = (v: unknown) => {
    if (v instanceof THREE.Texture) into.add(v);
  };
  scene.traverse((o) => {
    const { geometry, material, customDepthMaterial, customDistanceMaterial } = o as THREE.Mesh;
    if (geometry) into.add(geometry);
    for (const m of [material, customDepthMaterial, customDistanceMaterial].flat()) {
      if (!m || into.has(m)) continue;
      into.add(m);
      Object.values(m).forEach(picture);
      for (const u of Object.values((m as THREE.ShaderMaterial).uniforms ?? {})) picture(u?.value);
    }
  });
  return into;
}

const open = new Set<THREE.Object3D>();
/** What another open scene still draws (the island behind a window) is left alone: it is released with that one. */
export function release(scene: THREE.Object3D) {
  open.delete(scene);
  const kept = new Set<Thing>();
  for (const other of open) drawn(other, kept);
  for (const thing of drawn(scene)) if (!kept.has(thing)) thing.dispose();
}
export const opened = (scene: THREE.Object3D) => void open.add(scene);

/** First thing inside every `<Canvas>`: it must go before the rest of the scene does. */
export function Release() {
  const scene = useThree((s) => s.scene);
  useLayoutEffect(() => {
    opened(scene);
    return () => release(scene);
  }, [scene]);
  return null;
}

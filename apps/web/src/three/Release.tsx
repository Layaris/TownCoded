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

/**
 * Not all of it is in the scene when it closes: a plain shape stands where a model will come, a spirit changes clothes or goes
 * away. So whatever a renderer starts to look after is written down, by catching the moment in which it asks to be told.
 */
const cared = new WeakMap<object, Set<WeakRef<Thing>>>();
let painting: Set<WeakRef<Thing>> | null = null;
const listen = THREE.EventDispatcher.prototype.addEventListener;
THREE.EventDispatcher.prototype.addEventListener = function (this: THREE.EventDispatcher, type: string, listener: never) {
  if (painting && type === 'dispose' && 'dispose' in this) painting.add(new WeakRef(this as unknown as Thing));
  return listen.call(this, type as never, listener);
} as typeof listen;

/** Everything a renderer does that can make it look after something new. */
const DOES = ['render', 'compile', 'initTexture', 'setRenderTarget', 'copyTextureToTexture'] as const;
export function watched(gl: object): void {
  if (cared.has(gl)) return;
  const mine = new Set<WeakRef<Thing>>();
  cared.set(gl, mine);
  const does = gl as Record<string, unknown>;
  for (const what of DOES) {
    const real = does[what];
    if (typeof real !== 'function') continue;
    does[what] = function (this: unknown, ...a: unknown[]) {
      const before = painting;
      painting = mine;
      try {
        return real.apply(this, a) as unknown;
      } finally {
        painting = before;
      }
    };
  }
}

const open = new Set<THREE.Object3D>();
/** What another open scene still draws (the island behind a window) is left alone: it is released with that one. */
export function release(scene: THREE.Object3D, gl?: object) {
  open.delete(scene);
  const kept = new Set<Thing>();
  for (const other of open) drawn(other, kept);
  const things = drawn(scene), mine = gl && cared.get(gl);
  if (mine) {
    for (const r of mine) {
      const thing = r.deref();
      if (thing) things.add(thing);
    }
    mine.clear();
  }
  for (const thing of things) if (!kept.has(thing)) thing.dispose();
}
export const opened = (scene: THREE.Object3D) => void open.add(scene);

/** First thing inside every `<Canvas>`: it must go before the rest of the scene does. */
export function Release() {
  const scene = useThree((s) => s.scene), gl = useThree((s) => s.gl);
  useLayoutEffect(() => {
    watched(gl);
    opened(scene);
    return () => release(scene, gl);
  }, [scene, gl]);
  return null;
}

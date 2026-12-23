import * as THREE from 'three';
import { seeded } from './voxel';

/**
 * Snow carved by the wind and sand in ripples, sculpted once by the page and repeated without a seam. Red and green: how the ground
 * leans, blue: light on the crests and shade in the hollows.
 */
export type Relief = 'snow' | 'sand';
const SIZE = 512;
const reliefs = new Map<Relief, THREE.Texture>();

/** Soft noise with `cells` waves on each side, the same on the opposite sides of the picture. */
function waves(random: () => number, cells: number) {
  const grid = Float32Array.from({ length: cells * cells }, random);
  const at = (a: number, b: number) => grid[((b % cells + cells) % cells) * cells + ((a % cells + cells) % cells)]!;
  return (u: number, v: number) => {
    const x = u * cells, y = v * cells, i = Math.floor(x), j = Math.floor(y), s = x - i, t = y - j, a = s * s * (3 - 2 * s), b = t * t * (3 - 2 * t);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}
const soft = (v: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A small dune: slow on the side of the wind, steep behind. 0 to 1. */
const dune = (phase: number, steep: number) => { const t = phase - Math.floor(phase); return t < steep ? soft(t, 0, steep) : 1 - soft(t, steep, 1); };

function heights(kind: Relief): Float32Array {
  const random = seeded(`relief-${kind}`), wide = waves(random, 3), mid = waves(random, 7), small = waves(random, 17), tiny = waves(random, 61), grain = waves(random, 151);
  const high = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const u = x / SIZE, v = y / SIZE, w = wide(u, v), m = mid(u, v), s = small(u, v);
    let h: number;
    if (kind === 'snow') {
      // Long tongues left by the wind, broken where the drift is high, and a fine rippling between them.
      const tongues = dune(3 * u + 5 * v + w * 1.7 + m * .75 + s * .10, .74), where = soft(m * .6 + w * .4, .34, .62);
      const ripple = dune(9 * u + 21 * v + w * 5 + m * 2.2 + s * .5, .66);
      h = w * 26 + m * 9 + tongues * where * (7 + 7 * s) + ripple * (1 - where * .8) * (1.1 + 1.5 * m) + s * 2.4 + tiny(u, v) * .8 + grain(u, v) * .35;
    } else {
      // Ripples that split and join again, softer in patches, over low dunes.
      const flow = 6 * u + 37 * v + w * 4.2 + m * 2.1 + s * .3, ripple = dune(flow, .64), calm = soft(mid(v, u), .18, .5);
      h = w * 22 + m * 8 + ripple * (.7 + 1.9 * calm) + s * 1.6 + tiny(u, v) * .9 + grain(u, v) * .8;
    }
    high[y * SIZE + x] = h;
  }
  return high;
}

export function reliefTexture(kind: Relief): THREE.Texture {
  let map = reliefs.get(kind);
  if (map) return map;
  const high = heights(kind), at = (x: number, y: number) => high[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)]!, byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const k = (y * SIZE + x) * 4, here = at(x, y);
    // What stands over its surroundings is in the light.
    let round = 0;
    for (const r of [5, 13]) round += at(x + r, y) + at(x - r, y) + at(x, y + r) + at(x, y - r);
    data[k] = byte(128 + (at(x + 1, y) - at(x - 1, y)) * 62);
    data[k + 1] = byte(128 + (at(x, y + 1) - at(x, y - 1)) * 62);
    data[k + 2] = byte(128 + (here - round / 8) * (kind === 'snow' ? 26 : 30));
    data[k + 3] = 255;
  }
  map = new THREE.DataTexture(data, SIZE, SIZE);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.needsUpdate = true;
  reliefs.set(kind, map);
  return map;
}

/**
 * `carved(at)`: xy how the ground leans there, z how lit it is (0 in the hollows, 1 on the crests). `leaning(normal, lean)`: the normal of the
 * screen with that lean, for ground that lies flat. Two sizes that never meet twice hide that the picture repeats.
 */
export const RELIEF = `
  uniform sampler2D townRelief;
  vec3 carved(vec2 at) {
    vec3 a = texture2D(townRelief, at * .163).rgb - .5, b = texture2D(townRelief, mat2(.857, .515, -.515, .857) * at * .067 + .37).rgb - .5;
    b.xy = mat2(.857, -.515, .515, .857) * b.xy;
    return vec3((a.xy + b.xy * .8) * 2., clamp(.5 + a.z * 1.1 + b.z * .8, 0., 1.));
  }
  vec3 leaning(vec3 flatly, vec2 lean) {
    return normalize(flatly - (viewMatrix * vec4(lean.x, 0., lean.y, 0.)).xyz);
  }
`;

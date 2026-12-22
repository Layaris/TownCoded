import * as THREE from 'three';
import { seeded } from '@towncoded/shared';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** One box: min corner (x, y, z), size (w, h, d) in voxel units, and a color. */
export type Part = readonly [number, number, number, number, number, number, string];

/** World units per voxel. A terrain tile is 8 voxels. */
export const V = 1 / 8;

const geoCache = new Map<string, THREE.BufferGeometry>();
const colorTmp = new THREE.Color();

/**
 * Merges boxes into one geometry with per-vertex colors. Geometries are cached
 * by key, so a model is built once no matter how often it is drawn.
 */
export function voxGeometry(key: string, build: () => readonly Part[], unit = V): THREE.BufferGeometry {
  const cached = geoCache.get(key);
  if (cached) return cached;
  const parts = build();
  const geos: THREE.BufferGeometry[] = [];
  for (const [x, y, z, w, h, d, color] of parts) {
    if (w <= 0 || h <= 0 || d <= 0) continue;
    const g = new THREE.BoxGeometry(w * unit, h * unit, d * unit);
    g.translate((x + w / 2) * unit, (y + h / 2) * unit, (z + d / 2) * unit);
    colorTmp.set(color);
    // Slightly darker sides and bottom give a hand-painted, cel-shaded feel.
    const n = g.attributes.position!.count;
    const colors = new Float32Array(n * 3);
    const normals = g.attributes.normal!;
    for (let i = 0; i < n; i++) {
      const ny = normals.getY(i);
      const shade = ny > 0.5 ? 1 : ny < -0.5 ? 0.72 : 0.88;
      colors[i * 3] = colorTmp.r * shade;
      colors[i * 3 + 1] = colorTmp.g * shade;
      colors[i * 3 + 2] = colorTmp.b * shade;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.deleteAttribute('uv');
    geos.push(g);
  }
  const merged = geos.length ? mergeGeometries(geos, false)! : new THREE.BoxGeometry(0.001, 0.001, 0.001);
  for (const g of geos) g.dispose();
  merged.computeBoundingSphere();
  geoCache.set(key, merged);
  return merged;
}

let gradient: THREE.DataTexture | null = null;
/** Three-band ramp: the classic anime cel look. */
export function toonGradient(): THREE.DataTexture {
  if (gradient) return gradient;
  const data = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;
  return gradient;
}

let toonMat: THREE.MeshToonMaterial | null = null;
export function toonMaterial(): THREE.MeshToonMaterial {
  if (!toonMat) toonMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() });
  return toonMat;
}

const glowMats = new Map<string, THREE.MeshBasicMaterial>();
/** Unlit material for things that glow at night (lanterns, screens, halos). */
export function glowMaterial(color: string, opacity = 1): THREE.MeshBasicMaterial {
  const key = `${color}|${opacity}`;
  let m = glowMats.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false });
    glowMats.set(key, m);
  }
  return m;
}

let glowTex: THREE.Texture | null = null;
/** Soft round sprite used for lantern halos, fireflies and sparkles. */
export function glowTexture(): THREE.Texture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.6)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

let mistTex: THREE.CanvasTexture | null = null;
/** A curl of vapour: many soft puffs along a spiral, torn at the edges. For steam, smoke and the mist of the falls; turn each sprite a little. */
export function mistTexture(): THREE.Texture {
  if (mistTex) return mistTex;
  const c = document.createElement('canvas'), size = 128, random = seeded('mist');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const puff = (x: number, y: number, r: number, a: number) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    for (const [at, k] of [[0, 1], [0.35, 0.62], [0.7, 0.16], [1, 0]] as const) grad.addColorStop(at, `rgba(255,255,255,${a * k})`);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  };
  for (let i = 0; i < 46; i++) {
    const t = i / 46, a = t * 8.4 + 0.6, d = 6 + t * 34;
    puff(64 + Math.cos(a) * d + (random() - 0.5) * 9, 64 + Math.sin(a) * d * 0.86 + (random() - 0.5) * 9, 9 + random() * 13, 0.3 * (1 - t * 0.6));
  }
  // Threads of clear air between the curls.
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 26; i++) {
    const t = i / 26, a = t * 8.4 + 2.2, d = 11 + t * 34;
    puff(64 + Math.cos(a) * d, 64 + Math.sin(a) * d * 0.86, 5 + random() * 8, 0.34);
  }
  mistTex = new THREE.CanvasTexture(c);
  return mistTex;
}

export { seeded };

export function shade(hex: string, f: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return `#${c.getHexString()}`;
}

export function mix(a: string, b: string, t: number): string {
  const c = new THREE.Color(a).lerp(new THREE.Color(b), t);
  return `#${c.getHexString()}`;
}

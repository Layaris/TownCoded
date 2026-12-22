import * as THREE from 'three';
import { paintParts } from './painted';

/**
 * The nine auras. Each one has a shape nobody else has, so it is known from far away and among other spirits: the sun
 * wheel, tall flames, streams of water, the drums of Raijin, black fire with shards, petals, fireflies, fox fires,
 * lanterns that hang upwards in a fire full of stars.
 * Rules for a new one: nothing in front of the body or the face, no rings on the ground, little wider than the arms.
 */
export type AuraId = 'aura_golden' | 'aura_crimson' | 'aura_azure' | 'aura_thunder' | 'aura_sovereign' | 'aura_petals' | 'aura_fireflies' | 'aura_kitsunebi' | 'aura_abyss';
type Part = Parameters<typeof paintParts>[0][number];
type V3 = [number, number, number];
const TAU = Math.PI * 2;

export interface AuraDesign {
  palette: { shadow: string; silk: string; light: string };
  /** What is drawn on the sheet behind the body (EnergyAura.tsx). */
  veil: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  /** Small things in the air: how many, which kind, and how large. */
  motes: { count: number; kind: 0 | 1 | 2 | 3 | 4 | 5; size: number };
  /** Something solid carried behind the back. */
  solid?: () => THREE.BufferGeometry;
  /** Streams of water around the back. */
  water?: boolean;
}

/** Deterministic: the same aura is the same on every page. */
const rnd = (i: number, k = 0) => {
  const n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

const plate = (draw: (s: THREE.Shape) => void, depth: number, bevel: number, curve = 10) => {
  const s = new THREE.Shape();
  draw(s);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: curve }).translate(0, 0, -depth / 2);
};

/** The wheel of the sun that shines behind the head of the statues: a hoop, tongues of fire long and short, pearls. */
function sunWheel() {
  const parts: Part[] = [];
  const gold = (geometry: THREE.BufferGeometry, color = '#f7b52e', shine = 0.42) => parts.push({ geometry, color, roughness: 0.3, metalness: 0.35, glow: color, shine });
  const R = 0.60;
  gold(new THREE.TorusGeometry(R, 0.021, 10, 72), '#ffc84a');
  gold(new THREE.TorusGeometry(R - 0.052, 0.008, 8, 64), '#ffe9a6', 0.6);
  const rays = 20;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * TAU, long = i % 2 ? 0.155 : 0.27, w = i % 2 ? 0.036 : 0.052;
    // Below, where the shoulders are, they grow short.
    const low = 0.55 + 0.45 * THREE.MathUtils.smoothstep(Math.cos(a), -0.9, 0.1), l = long * low;
    gold(plate((s) => {
      s.moveTo(-w, 0);
      s.bezierCurveTo(-w * 1.25, l * 0.34, w * 0.5, l * 0.5, -w * 0.12, l);
      s.bezierCurveTo(w * 1.35, l * 0.62, w * 1.2, l * 0.3, w, 0);
      s.closePath();
    }, 0.010, 0.007, 8).translate(0, R + 0.028, 0).rotateZ(-a), i % 2 ? '#ffdc7c' : '#f9a825', i % 2 ? 0.55 : 0.4);
    const b = a + TAU / rays / 2;
    gold(new THREE.SphereGeometry(0.0145, 8, 6).translate(Math.sin(b) * (R + 0.045), Math.cos(b) * (R + 0.045), 0.008), '#fff3c4', 0.75);
  }
  return paintParts(parts.map((p) => ({ ...p, geometry: p.geometry.translate(0, 1.30, -0.40) })));
}

/** The seven drums of Raijin, on the hoop he carries on his shoulders. */
function drums() {
  const parts: Part[] = [];
  const R = 0.70, count = 7, from = -1.92, to = 1.92;
  const hoop = new THREE.TorusGeometry(R, 0.017, 9, 64, to - from).rotateZ(Math.PI / 2 - to);
  parts.push({ geometry: hoop, color: '#5a3fb0', roughness: 0.35, metalness: 0.2, glow: '#7a5cff', shine: 0.35 });
  for (let i = 0; i < count; i++) {
    const a = from + ((to - from) * i) / (count - 1), r = 0.118;
    const put = (geometry: THREE.BufferGeometry, color: string, more: Partial<Part> = {}) =>
      parts.push({ geometry: geometry.rotateZ(-a).translate(Math.sin(a) * R, Math.cos(a) * R, 0), color, roughness: 0.5, ...more });
    const body = new THREE.LatheGeometry([[0, -0.055], [r * 0.9, -0.055], [r * 1.0, -0.035], [r * 1.09, 0], [r * 1.0, 0.035], [r * 0.9, 0.055]].map(([x, y]) => new THREE.Vector2(x, y)), 26).rotateX(Math.PI / 2);
    put(body, '#3b2670', { roughness: 0.32 });
    put(new THREE.CylinderGeometry(r * 0.86, r * 0.86, 0.012, 26).rotateX(Math.PI / 2).translate(0, 0, 0.056), '#f4eaff', { glow: '#c9b2ff', shine: 0.35 });
    put(new THREE.CylinderGeometry(r * 0.86, r * 0.86, 0.012, 26).rotateX(Math.PI / 2).translate(0, 0, -0.056), '#f4eaff', { glow: '#c9b2ff', shine: 0.35 });
    for (const s of [-1, 1]) put(new THREE.TorusGeometry(r * 0.92, 0.0125, 7, 28).translate(0, 0, s * 0.052), '#ffd25e', { roughness: 0.3, metalness: 0.35, glow: '#ffb82e', shine: 0.25 });
    for (let k = 0; k < 10; k++) {
      const b = (k / 10) * TAU;
      put(new THREE.SphereGeometry(0.0088, 6, 5).translate(Math.sin(b) * r * 1.08, Math.cos(b) * r * 1.08, 0.022), '#ffd25e', { metalness: 0.3, roughness: 0.3 });
    }
    // Three commas that chase each other: the sign of thunder. On both skins.
    for (const face of [-1, 1]) for (let k = 0; k < 3; k++) {
      const g = plate((s) => {
        s.moveTo(0.030, 0.001);
        s.absarc(0, 0, 0.030, 0, Math.PI * 1.0, false);
        s.bezierCurveTo(-0.034, -0.034, -0.002, -0.066, 0.040, -0.062);
        s.bezierCurveTo(0.010, -0.052, -0.002, -0.034, 0.006, -0.026);
        s.bezierCurveTo(0.022, -0.024, 0.030, -0.012, 0.030, 0.001);
      }, 0.003, 0.0015, 7).translate(0.0, 0.050, 0).rotateZ((k / 3) * TAU);
      if (face < 0) g.rotateY(Math.PI);
      put(g.translate(0, 0, face * 0.064), '#5b2fd0', { glow: '#6a3cff', shine: 0.5 });
    }
  }
  return paintParts(parts.map((p) => ({ ...p, geometry: p.geometry.translate(0, 1.22, -0.44) })));
}

/** Splinters of a night that broke, hanging around the back: dark faces, edges that burn. */
function shards() {
  const parts: Part[] = [];
  for (let i = 0; i < 9; i++) {
    const a = -2.15 + (4.3 * i) / 8, big = i % 2 === 0;
    const h = (big ? 0.215 : 0.13) * (0.85 + 0.3 * rnd(i, 2)), w = h * 0.30;
    const r = 0.74 + (big ? 0.06 : -0.02), at: V3 = [Math.sin(a) * r, 1.18 + Math.cos(a) * r * 0.92, -0.42 + 0.05 * rnd(i, 4)];
    const cut = (k: number) => {
      // A crystal of six sides: two long points of different length.
      const g = new THREE.LatheGeometry([[0, -h * 0.72 * k], [w * k, -h * 0.08], [w * 0.86 * k, h * 0.18], [0, h * k]].map(([x, y]) => new THREE.Vector2(x, y)), 5).toNonIndexed();
      g.computeVertexNormals();
      return g.rotateY(rnd(i, 7) * TAU).rotateZ(-a * 0.92 + (rnd(i, 9) - 0.5) * 0.3).translate(...at);
    };
    parts.push({ geometry: cut(1), color: '#2a0d3a', roughness: 0.18, metalness: 0.15, glow: '#5a1262', shine: 0.35 });
    // The edges: thin bars of light laid on the corners of the crystal.
    for (let k = 0; k < 5; k++) {
      const b = (k / 5) * TAU;
      const bar = (from: V3, to: V3) => {
        const line = new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(...from), new THREE.Vector3(...to)), 1, 0.0058, 4);
        return line.rotateY(rnd(i, 7) * TAU).rotateZ(-a * 0.92 + (rnd(i, 9) - 0.5) * 0.3).translate(...at);
      };
      const x = Math.sin(b) * w, z = Math.cos(b) * w;
      for (const g of [bar([0, h, 0], [x * 0.86, h * 0.18, z * 0.86]), bar([x, -h * 0.08, z], [0, -h * 0.72, 0])]) parts.push({ geometry: g, color: '#ff5fd0', roughness: 0.4, glow: '#ff3fc0', shine: 1 });
    }
  }
  return paintParts(parts);
}

/** Five lanterns of the pagoda in an arc behind the shoulders: in the abyss things hang upwards, and burn blue. */
function lanterns() {
  const parts: Part[] = [];
  const R = 0.60, count = 5;
  const put = (geometry: THREE.BufferGeometry, a: number, lift: number, color: string, more: Partial<Part> = {}) =>
    parts.push({ geometry: geometry.translate(0, lift, 0).rotateZ(-a * 0.55).translate(Math.sin(a) * R, 1.20 + Math.cos(a) * R * 0.86, -0.46), color, roughness: 0.4, ...more });
  const gold: Partial<Part> = { metalness: 0.35, roughness: 0.3, glow: '#ffb82e', shine: 0.25 };
  // The branch they are tied to.
  const line = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => { const a = -1.95 + (3.9 * i) / 12; return new THREE.Vector3(Math.sin(a) * R, 1.20 + Math.cos(a) * R * 0.86 + 0.012 * Math.sin(i * 2.6), -0.46); }));
  parts.push({ geometry: new THREE.TubeGeometry(line, 48, 0.016, 7), color: '#2a2150', roughness: 0.35, glow: '#4a3cc0', shine: 0.35 });
  for (let i = 0; i < count; i++) {
    const a = -1.62 + (3.24 * i) / (count - 1), k = i === 2 ? 1.18 : i % 2 ? 1 : 0.86, r = 0.092 * k, h = 0.20 * k, at = 0.10;
    put(new THREE.CylinderGeometry(0.005, 0.005, at, 5), a, at / 2, '#ffd36a', gold);
    const skin = Array.from({ length: 15 }, (_, n) => { const t = n / 14; return new THREE.Vector2(r * (0.62 + 0.42 * Math.sin(Math.PI * (0.08 + 0.84 * t))) * (n % 2 ? 0.955 : 1), t * h); });
    put(new THREE.LatheGeometry(skin, 18), a, at, '#7fb2ff', { glow: '#4a86ff', shine: 0.95, roughness: 0.6 });
    for (const y of [at - 0.006, at + h - 0.006]) put(new THREE.CylinderGeometry(r * 0.72, r * 0.72, 0.022 * k, 18), a, y + 0.006, '#1c1636', { roughness: 0.25 });
    for (const y of [at, at + h]) put(new THREE.TorusGeometry(r * 0.72, 0.0065, 6, 20).rotateX(Math.PI / 2), a, y, '#ffd36a', gold);
    // A flame that comes out on top, a tassel below the knot.
    const flame = new THREE.LatheGeometry([[0, 0], [0.030, 0.026], [0.034, 0.052], [0.020, 0.096], [0, 0.150]].map(([x, y]) => new THREE.Vector2(x! * k, y! * k)), 9);
    put(flame, a, at + h + 0.012, '#c8f0ff', { glow: '#7ad0ff', shine: 1 });
    put(new THREE.ConeGeometry(0.016 * k, 0.085 * k, 7), a, -0.050 * k, '#6a4ae0', { glow: '#6a4ae0', shine: 0.3 });
  }
  return paintParts(parts);
}

export const AURAS: Readonly<Record<AuraId, AuraDesign>> = {
  aura_golden: { palette: { shadow: '#c56a12', silk: '#ffbc3a', light: '#fff2b8' }, veil: 1, motes: { count: 14, kind: 0, size: 0.05 }, solid: sunWheel },
  aura_crimson: { palette: { shadow: '#8c0d1c', silk: '#f0342c', light: '#ffd07a' }, veil: 2, motes: { count: 18, kind: 1, size: 0.034 } },
  aura_azure: { palette: { shadow: '#1257a8', silk: '#26a8ea', light: '#d6f8ff' }, veil: 3, motes: { count: 14, kind: 2, size: 0.04 }, water: true },
  aura_thunder: { palette: { shadow: '#4527a8', silk: '#9a78ff', light: '#f7efff' }, veil: 4, motes: { count: 8, kind: 0, size: 0.045 }, solid: drums },
  aura_sovereign: { palette: { shadow: '#1c0628', silk: '#d42fa8', light: '#ff9be4' }, veil: 5, motes: { count: 10, kind: 1, size: 0.03 }, solid: shards },
  aura_petals: { palette: { shadow: '#e0638c', silk: '#ff9dbd', light: '#fff0f4' }, veil: 0, motes: { count: 30, kind: 3, size: 0.082 } },
  aura_fireflies: { palette: { shadow: '#5f9a1c', silk: '#c6f03c', light: '#fcffc4' }, veil: 0, motes: { count: 22, kind: 4, size: 0.21 } },
  aura_kitsunebi: { palette: { shadow: '#1478c8', silk: '#3fd2ff', light: '#f0ffff' }, veil: 0, motes: { count: 7, kind: 5, size: 0.30 } },
  aura_abyss: { palette: { shadow: '#0f0b34', silk: '#4a63ff', light: '#b4f1ff' }, veil: 6, motes: { count: 14, kind: 0, size: 0.044 }, solid: lanterns },
};

export const spiritAura = (id: string | null | undefined): AuraDesign | undefined => (id && Object.hasOwn(AURAS, id) ? AURAS[id as AuraId] : undefined);

const made = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => THREE.BufferGeometry) => made.get(key) ?? made.set(key, make()).get(key)!;
export const auraSolid = (id: string) => {
  const make = spiritAura(id)?.solid;
  return make ? once(id, make) : null;
};

/** A petal of cherry: narrow at the root, a notch at the tip, cupped. */
function petal() {
  const rows = 6, cols = 4, at: V3[] = [], index: number[] = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    const v = i / rows, u = (j / cols) * 2 - 1;
    const w = Math.pow(Math.sin(Math.PI * Math.min(0.94, 0.06 + v * 0.80)), 0.8) * 0.74;
    const tip = v * 2 - 1 - (i === rows ? 0.26 * (1 - Math.abs(u)) : 0);
    at.push([u * w, tip, 0.42 * (u * u * w + 0.55 * (tip * tip)) - 0.14]);
    if (i < rows && j < cols) {
      const a = i * (cols + 1) + j;
      index.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1);
    }
  }
  return { at, index };
}
const QUAD = { at: [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0]] as V3[], index: [0, 1, 2, 0, 2, 3] };

/** Every mote in one mesh; the shader moves them. The last piece is the pool of light under the feet. */
export const auraMotes = (id: string) => once(`${id}:motes`, () => {
  const { motes } = spiritAura(id)!;
  const piece = motes.kind === 3 ? petal() : QUAD;
  const position: number[] = [], seed: number[] = [], index: number[] = [];
  const add = (shape: typeof piece, s: [number, number, number, number]) => {
    const first = position.length / 3;
    for (const p of shape.at) {
      position.push(...p);
      seed.push(...s);
    }
    index.push(...shape.index.map((i) => i + first));
  };
  add(QUAD, [-1, 0, 0, 0]);
  for (let i = 0; i < motes.count; i++) add(piece, [i / motes.count, rnd(i, 1), rnd(i, 2), rnd(i, 3)]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 4));
  g.setIndex(index);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.7);
  return g;
});

/** The sheet behind the body: the shader places it, x from -1 to 1 and y from 0 to 1. */
export const auraSheet = () => once('sheet', () => {
  const g = new THREE.PlaneGeometry(2, 1, 1, 8).translate(0, 0.5, 0);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 1.7);
  return g;
});

/** Two streams that start behind one hip and climb around the back to the other shoulder, never in front. */
export const auraStreams = () => once('streams', () => {
  const at: number[] = [], uv: number[] = [], index: number[] = [], normal: number[] = [];
  const steps = 46, sides = 8;
  for (let k = 0; k < 3; k++) {
    const first = at.length / 3, dir = k % 2 ? -1 : 1;
    const line = (t: number) => {
      const a = Math.PI + dir * (-2.05 + 4.1 * t), r = 0.66 + 0.10 * Math.sin(t * Math.PI) + k * 0.03;
      return new THREE.Vector3(Math.sin(a) * r, 0.30 + k * 0.24 + t * (0.92 - k * 0.12) + 0.07 * Math.sin(t * 9 + k * 2), Math.cos(a) * r * 0.9);
    };
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, p = line(t), ahead = line(Math.min(1, t + 0.01)).sub(line(Math.max(0, t - 0.01))).normalize();
      const out = new THREE.Vector3(p.x, 0, p.z).normalize(), up = new THREE.Vector3().crossVectors(ahead, out).normalize();
      const w = (0.125 - k * 0.022) * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.03)), 0.7);
      for (let j = 0; j <= sides; j++) {
        const b = (j / sides) * TAU, n = up.clone().multiplyScalar(Math.cos(b)).addScaledVector(out, Math.sin(b));
        const q = p.clone().addScaledVector(up, Math.cos(b) * w).addScaledVector(out, Math.sin(b) * w * 0.42);
        at.push(q.x, q.y, q.z);
        normal.push(n.x, n.y, n.z);
        uv.push(t + k * 3, j / sides);
        if (i < steps && j < sides) {
          const c = first + i * (sides + 1) + j;
          index.push(c, c + sides + 1, c + 1, c + 1, c + sides + 1, c + sides + 2);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
});

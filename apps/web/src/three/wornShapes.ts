import * as THREE from 'three';
import type { AgentView } from '@towncoded/shared';
import { ball, blend, cord, rope, sheet, type Part, type V3 } from './gearShapes';
import { heldParts } from './heldShapes';
import { tenguParts, type Worn } from './masterShapes';
import { PIT_MASKS } from './pitMasks';

/**
 * Hats and masks, drawn in code for the head of the spirits. The pieces are melted in the one mesh of the spirit (`spiritShape`), so a hat costs
 * no draw call. A hat has a seat: the hair that would come through it is pressed inside, as a real hat does (`pressed`).
 */
const TAU = Math.PI * 2, PI = Math.PI;
const { clamp, smoothstep, lerp } = THREE.MathUtils;
export const bump = (d: number, w: number) => Math.exp(-(d * d) / (w * w));
const tone = new THREE.Color(), other = new THREE.Color();
export const mix = (a: string, b: string, k: number) => tone.set(a).lerp(other.set(b), clamp(k, 0, 1));
export const gold = (geometry: THREE.BufferGeometry, color = '#f0bb45'): Part => ({ geometry, color, roughness: 0.28, metalness: 0.4, glow: '#8a5a12', shine: 0.35 });
export const paint = (geometry: THREE.BufferGeometry, color: string, roughness = 0.6, glow = '#000000', shine = 0): Part => ({ geometry, color, roughness, glow, shine });

/** Where a hat sits: height of its rim, how wide and how tall the room inside is, how much it leans back. */
type Seat = readonly [y: number, wide: number, tall: number, lean: number];
const SEATS: Readonly<Record<string, Seat>> = {
  kasa: [2.06, 0.62, 0.26, -0.06], isle_frog: [2.0, 0.645, 0.43, -0.16], isle_daruma: [1.985, 0.645, 0.52, -0.12], isle_lantern: [2.04, 0.625, 0.42, -0.10], isle_kabuto: [2.02, 0.655, 0.44, -0.10],
  path_momiji_mushroom: [2.03, 0.63, 0.36, -0.10], path_yuki_rabbit: [2.0, 0.65, 0.42, -0.16],
};
const Z = -0.03;
/** Bands and cords hold the hair at this height: ahead, and how much lower behind. */
const BANDS: Readonly<Record<string, readonly [number, number, number]>> = {
  hachimaki: [2.045, 0.13, 0.085], kitsune_mask: [2.06, 0.18, 0.022], festival_mask: [2.06, 0.18, 0.022], path_matsuri_mask: [2.06, 0.18, 0.022], oni_horns: [2.10, 0.17, 0.045], path_sakura_hat: [2.10, 0.13, 0.05],
};

/**
 * Hats were drawn around a rounder head: FIT brings them to the oval one of `scripts/spirits/head.py`, about the height where they sit.
 * `fit` goes from the drawing to the head, `loose` back.
 */
const FIT = [0.83, 0.92, 0.88] as const, MID = 2.0;
const fit = ([x, y, z]: V3): V3 => [x * FIT[0], MID + (y - MID) * FIT[1], Z + (z - Z) * FIT[2]];
const loose = ([x, y, z]: V3): V3 => [x / FIT[0], MID + (y - MID) / FIT[1], Z + (z - Z) / FIT[2]];
/** The same as a matrix. */
export const toHead = new THREE.Matrix4().makeTranslation(0, MID, Z).multiply(new THREE.Matrix4().makeScale(...FIT)).multiply(new THREE.Matrix4().makeTranslation(0, -MID, -Z));
const fitted = (parts: Worn[]) => {
  for (const g of new Set(parts.filter((p) => !p.bone || p.bone === 'head').map((p) => p.geometry))) g.applyMatrix4(toHead);
  return parts;
};
/** The bare head, from the forehead up: height, half width, front, back (the lines of `head.py`). */
const SKULL = [[1.86, 0.402, 0.377, 0.480], [1.97, 0.393, 0.360, 0.484], [2.08, 0.352, 0.318, 0.450], [2.17, 0.284, 0.251, 0.386], [2.235, 0.206, 0.170, 0.296], [2.285, 0.02, 0.02, 0.02]] as const;
/** How far from its middle at an angle (0 ahead) and height. */
const headAt = (a: number, y: number) => {
  const i = Math.max(0, Math.min(SKULL.length - 2, SKULL.findIndex((r) => r[0] > y) - 1)), [y0, ...from] = SKULL[i]!, [y1, ...to] = SKULL[i + 1]!, k = clamp((y - y0) / (y1 - y0), 0, 1);
  const [w, front, back] = from.map((v, n) => v + (to[n]! - v) * k) as [number, number, number];
  const c = Math.cos(a), n = c > 0 ? 2.3 : 2.1, d = c > 0 ? front - Z : back + Z;
  return (Math.abs(Math.sin(a) / w) ** n + Math.abs(c / d) ** n) ** (-1 / n);
};
/** Room for the hair under a band. */
const HAIR = 0.074;
const bandY = (a: number, [y, drop]: readonly [number, number, number]) => y - drop * (0.5 - 0.5 * Math.cos(a));
/** On the hair held by a band: `up` from its middle, `out` from the hair. */
const onBand = (id: string, a: number, bald: boolean, up = 0, out = 0): V3 => {
  const y = bandY(a, BANDS[id]!), r = headAt(a, y) + (bald ? 0.006 : HAIR) + out;
  return loose([Math.sin(a) * r, y + up, Z + Math.cos(a) * r]);
};

const v = new THREE.Vector3(), turn = new THREE.Matrix4(), back = new THREE.Matrix4();
/** Moves the points of the hair that a hat or a band would push in. Null for whoever wears nothing tight. */
export function pressed(agent: AgentView): ((p: V3) => V3) | null {
  const id = agent.head?.startsWith('abyss_mask_') ? 'kitsune_mask' : agent.head ?? '', seat = SEATS[id], band = BANDS[id];
  if (seat) {
    const [y, wide, tall, lean] = seat;
    turn.makeRotationX(-lean);
    back.makeRotationX(lean);
    const to = turn.clone(), from = back.clone();
    return (p) => {
      const q = loose(p);
      v.set(q[0], q[1] - y, q[2] - Z).applyMatrix4(to);
      const r = Math.hypot(v.x, v.z);
      if (v.y >= 0) {
        const e = Math.hypot(r / wide, v.y / tall);
        if (e <= 0.97) return p;
        v.multiplyScalar(0.97 / e);
      } else {
        const most = wide * 0.97 - v.y * 0.9;
        if (r <= most) return p;
        v.x *= most / r;
        v.z *= most / r;
      }
      v.applyMatrix4(from);
      return fit([v.x, v.y + y, v.z + Z]);
    };
  }
  if (band) return (p) => {
    const z = p[2] - Z, a = Math.atan2(p[0], z), y = bandY(a, band), d = Math.max(0, Math.abs(p[1] - y) - band[2]), r = Math.hypot(p[0], z);
    const most = headAt(a, y) + HAIR - 0.008 + d * (p[1] > y ? 0.9 : 1.1);
    return d > 0.3 || r <= most || p[1] < 1.4 ? p : [(p[0] * most) / r, p[1], Z + (z * most) / r];
  };
  return null;
}

/** On a dome of width `w` and height `h`: `t` is 0 at the rim and 1 at the top. */
const onDome = (w: number, h: number, a: number, t: number, out = 0): V3 => {
  const e = (t * PI) / 2, k = 1 + out;
  return [Math.sin(a) * Math.cos(e) * w * k, Math.sin(e) * h * k, Math.cos(a) * Math.cos(e) * w * k];
};
const dome = (w: number, h: number, rows: number, cols: number, ink?: (t: number, a: number) => THREE.Color, out?: (t: number, a: number) => number) =>
  sheet(rows, cols, (u, k) => onDome(w, h, k * TAU, u, out?.(u, k * TAU) ?? 0), ink && ((u, k) => ink(u, k * TAU)), true);
/** What is seen from below, dark. */
const lining = (w: number, h: number, color: string): Part => paint(sheet(6, 30, (u, k) => onDome(w, h, k * TAU, u)), color, 0.95);
const seated = (id: string, parts: Part[]): Worn[] => {
  const [y, , , lean] = SEATS[id]!;
  const m = new THREE.Matrix4().makeTranslation(0, y, Z).multiply(new THREE.Matrix4().makeRotationX(lean));
  return parts.map((p) => ({ ...p, geometry: p.geometry.applyMatrix4(m) }));
};
export const place = (geometry: THREE.BufferGeometry, at: V3, r: V3 = [0, 0, 0], size = 1) => geometry.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ')), new THREE.Vector3(size, size, size)));
/** A flat outline, a little domed, with colours from its middle (0) to its edge (1). */
export function pad(edge: (a: number) => readonly [number, number], thick: number, ink?: (r: number, a: number) => THREE.Color, rows = 5, cols = 30) {
  return sheet([...Array.from({ length: rows + 1 }, (_, i) => i / rows), 1.0001], cols, (u, k, row) => {
    const [x, y] = edge(k * TAU), r = Math.min(1, u);
    return row > rows ? [x * 0.9, y * 0.9, -thick * 0.4] : [x * r, y * r, thick * Math.sqrt(Math.max(0, 1 - r * r * 0.96))];
  }, ink && ((u, k) => ink(Math.min(1, u), k * TAU)), true);
}
/** A leaf that bends, with its veins: standing on the origin, `long` up. */
const leaf = (long: number, wide: number, bend: number, dark: string, light: string, cup = 0.3) => [1, -1].map((face) => sheet(14, 10, (u, k) => {
  const s = k * 2 - 1, w = wide * Math.pow(Math.sin(PI * Math.min(0.995, Math.pow(u, 0.75))), 0.8);
  return [s * w, long * u, bend * u * u * long - Math.abs(s) * w * cup + face * 0.004 * (1 - Math.abs(s))];
}, (u, k) => { const s = Math.abs(k * 2 - 1); return mix(dark, light, 0.35 + 0.65 * bump(s, 0.13) + 0.25 * Math.max(0, Math.cos((u * 7 - s * 1.6) * TAU)) - s * 0.2); }, face < 0));
/** A cherry blossom of five notched petals, open towards +z. */
export function blossom(r: number, white: number, rows = 5): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < 5; i++) {
    const g = sheet(rows, 6, (u, k) => {
      const s = k * 2 - 1, w = 0.40 * Math.pow(Math.sin(PI * Math.min(0.93, 0.10 + u * 0.80)), 0.75), notch = u > 0.8 ? (1 - Math.abs(s)) * (u - 0.8) * 0.9 : 0;
      return [s * w * r, (0.10 + u * 0.90 - notch) * r, (0.10 + 0.30 * u * u - 0.16 * s * s * u) * r];
    }, (u) => mix('#e8467f', white ? '#fff4f7' : '#ffc0d6', 0.25 + u * 1.1));
    const under = g.clone();
    under.setIndex(Array.from(g.index!.array).reverse());
    under.attributes.normal!.applyMatrix4(new THREE.Matrix4().makeScale(-1, -1, -1));
    for (const f of [g, under]) parts.push(paint(f.rotateZ((i / 5) * TAU), '#ffffff', 0.7, '#ff9ec0', 0.10));
  }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; parts.push(paint(ball([Math.sin(a) * r * 0.17, Math.cos(a) * r * 0.17, r * 0.26], r * 0.055, [1, 1, 1], 6), '#ffd75a', 0.5, '#ffb020', 0.3)); }
  parts.push(paint(ball([0, 0, r * 0.13], r * 0.10, [1, 1, 0.8], 8), '#d8386e', 0.6));
  return parts;
}
export const moved = (parts: Part[], at: V3, r: V3 = [0, 0, 0], size = 1): Part[] => parts.map((p) => ({ ...p, geometry: place(p.geometry, at, r, size) }));
/** A small round bell with its slot. */
const bell = (at: V3, r: number): Part[] => [
  gold(ball(at, r, [1, 0.95, 1], 16), '#ffd060'), gold(new THREE.TorusGeometry(r * 1.01, r * 0.10, 6, 22).rotateX(PI / 2).translate(...at), '#ffe59a'),
  paint(ball([at[0], at[1] - r * 0.45, at[2] + r * 0.80], r * 0.16, [1, 1.7, 0.6], 8), '#3a2410'),
];
export const tassel = (at: V3, long: number, color: string, light: string): Part[] => [
  gold(ball(at, long * 0.17, [1, 0.9, 1], 12)),
  ...Array.from({ length: 9 }, (_, i): Part => { const a = i * 2.4, r = long * 0.10 * Math.sqrt((i + 0.5) / 9); return paint(cord([[at[0] + Math.sin(a) * r, at[1] - long * 0.10, at[2] + Math.cos(a) * r], [at[0] + Math.sin(a) * r * 2, at[1] - long * 0.55, at[2] + Math.cos(a) * r * 2], [at[0] + Math.sin(a) * r * 2.4, at[1] - long * (1 + 0.05 * (i % 3)), at[2] + Math.cos(a) * r * 2.4]], long * 0.052, 5, 5), i % 3 ? color : light, 0.7); }),
];

// --- bands --------------------------------------------------------------------------------------------------------------
/** Cloth, one hand wide, wound around the head and knotted behind; the red sun on the forehead. */
function hachimaki(bald: boolean): Part[] {
  const parts: Part[] = [], id = 'hachimaki';
  // The last row comes back to the first one on the side of the head: the band is seen from inside when nobody wears it.
  parts.push(paint(sheet([0, 0, 0.12, 0.25, 0.4, 0.5, 0.6, 0.75, 0.88, 1, 1, 0], 128, (u, k, row) => {
    const a = k * TAU, near = smoothstep(Math.cos(a), -1, -0.8), h = (0.082 - 0.030 * (1 - near)) * (u * 2 - 1), fold = Math.sin(u * 15 + Math.sin(a * 2) * 0.9) * 0.005 + 0.004 * Math.sin(a * 9 + u * 6);
    return onBand(id, a, bald, h, row === 0 || row >= 10 ? -0.02 : 0.013 + 0.010 * Math.sin(PI * u) + fold);
  }, (u, k) => mix('#fffdf6', '#d8cfc2', 0.35 + 0.45 * Math.sin(u * 15 + Math.sin(k * TAU * 2) * 0.9)), true), '#ffffff', 0.85, '#8a7f70', 0.10));
  parts.push(paint(sheet([0, 0.5, 0.9, 1], 40, (u, k) => { const r = u * 0.060; return onBand(id, (Math.sin(k * TAU) * r) / 0.55, bald, Math.cos(k * TAU) * r, 0.038 - 0.012 * u ** 6); }, undefined, true), '#d81f33', 0.8, '#d81f33', 0.12));
  // A red thread sewn along both edges, stitch by stitch.
  for (const e of [-1, 1]) for (let i = 0; i < 46; i++) {
    const a = ((i + 0.25) / 46) * TAU - PI, near = smoothstep(Math.cos(a), -1, -0.8);
    if (near < 0.9) continue;
    const at_ = (k: number) => onBand(id, a + k * 0.075, bald, e * 0.066, 0.0215);
    parts.push(paint(cord([at_(0), at_(0.5), at_(1)], 0.0036, 3, 4), '#d81f33', 0.7, '#d81f33', 0.08));
  }
  // The knot and the two ends that fall.
  const at = onBand(id, PI, bald, 0, 0.045);
  parts.push(paint(ball(at, 0.058, [1.1, 0.95, 0.75], 14), '#efe8dc', 0.85));
  for (const s of [-1, 1]) {
    parts.push(paint(cord([[at[0] + s * 0.03, at[1] + 0.01, at[2]], [at[0] + s * 0.10, at[1] + 0.055, at[2] - 0.02], [at[0] + s * 0.125, at[1] - 0.01, at[2] - 0.03], [at[0] + s * 0.04, at[1] - 0.02, at[2] - 0.02]], (t) => 0.022 + 0.012 * Math.sin(t * PI), 14, 8), '#fbf6ec', 0.85));
    for (const f of [1, -1]) parts.push(paint(sheet(14, 5, (u, k) => { const w = (0.030 + 0.024 * u) * (k * 2 - 1); return [at[0] + s * (0.03 + 0.13 * u) + w, at[1] - 0.03 - (0.42 - (s > 0 ? 0.08 : 0)) * u + w * s * 0.35, at[2] - 0.03 - 0.075 * Math.sin(u * 3.4) + f * 0.004]; }, (u) => mix('#fffdf6', u > 0.84 ? '#d81f33' : '#e6ddd0', u > 0.84 ? 1 : u), f > 0), '#ffffff', 0.85));
  }
  return parts;
}
/** The cord of a mask: around the head, a bow behind. */
function tie(id: string, bald: boolean, color: string): Part[] {
  const silk = (g: THREE.BufferGeometry) => paint(g, color, 0.55, color, 0.10);
  const parts = rope(Array.from({ length: 28 }, (_, i) => onBand(id, (i / 28) * TAU, bald, 0, 0.012)), 0.021, 34, 120, 5).map(silk);
  const at = onBand(id, PI, bald, 0, 0.035);
  parts.push(silk(ball(at, 0.034, [1.1, 1, 0.8], 10)));
  for (const s of [-1, 1]) {
    parts.push(silk(cord([at, [at[0] + s * 0.11, at[1] + 0.07, at[2] - 0.03], [at[0] + s * 0.16, at[1] - 0.01, at[2] - 0.04], [at[0] + s * 0.02, at[1] - 0.01, at[2] - 0.01]], 0.0135, 18, 6)));
    parts.push(silk(cord([at, [at[0] + s * 0.06, at[1] - 0.12, at[2] - 0.04], [at[0] + s * 0.075, at[1] - 0.27, at[2] - 0.03]], 0.0125, 10, 6)), ...tassel([at[0] + s * 0.075, at[1] - 0.285, at[2] - 0.03], 0.10, color, '#ff9a7a'));
  }
  return parts;
}

// --- masks --------------------------------------------------------------------------------------------------------------
interface MaskPlan { edge: (a: number) => readonly [number, number]; high: (x: number, y: number) => number; ink: (x: number, y: number) => THREE.Color; more: (on: (x: number, y: number, out?: number) => V3) => Part[] }
/** A carved mask, lacquered: about one tall, its face towards +z. */
export function mask({ edge, high, ink, more }: MaskPlan): Part[] {
  const deep = (x: number, y: number, r: number) => high(x, y) + 0.26 * Math.sqrt(Math.max(0, 1 - r * r * 0.97));
  const g = sheet(46, 84, (u, k) => { const [x, y] = edge(k * TAU); return [x * u, y * u, deep(x * u, y * u, u)]; }, (u, k) => { const [x, y] = edge(k * TAU); return ink(x * u, y * u); }, true);
  const inside = sheet(6, 40, (u, k) => { const [x, y] = edge(k * TAU); return [x * u * 0.99, y * u * 0.99, 0.26 * Math.sqrt(1 - u * u * 0.97) - 0.03]; });
  const rim = paint(cord(Array.from({ length: 40 }, (_, i): V3 => { const [x, y] = edge((i / 40) * TAU); return [x, y, deep(x, y, 1)]; }), 0.014, 80, 6, true), '#e9dccb', 0.4);
  const on = (x: number, y: number, out = 0): V3 => {
    const a = Math.atan2(x, y), [ex, ey] = edge(a < 0 ? a + TAU : a);
    return [x, y, deep(x, y, Math.min(1, Math.hypot(x, y) / Math.hypot(ex, ey))) + out];
  };
  return [paint(g, '#ffffff', 0.25, '#6a5a50', 0.10), paint(inside, '#7a4a30', 0.9), rim, ...more(on)];
}
/** Worn on the side of the head, a little up. */
const worn = (parts: Part[], bald: boolean, side = 1): Part[] => moved(parts, [side * (bald ? 0.345 : 0.385), 2.17, bald ? 0.29 : 0.345], [-0.34, side * 0.66, side * -0.20], 0.66);

const foxEdge = (a: number): readonly [number, number] => {
  const s = Math.sin(a), c = Math.cos(a), chin = Math.max(0, -c);
  return [s * 0.43 * (1 - 0.46 * chin * chin), c * (c > 0 ? 0.40 : 0.52)];
};
/** The muzzle, brows and cheeks of a fox. */
const foxHigh = (x: number, y: number) => 0.20 * bump(Math.hypot(x * 1.25, y + 0.20), 0.155) + 0.09 * bump(x, 0.075) * smoothstep(y, -0.2, 0) * (1 - smoothstep(y, 0.05, 0.25)) + 0.030 * bump(y - 0.10 - Math.abs(x) * 0.35, 0.05) * smoothstep(Math.abs(x), 0.06, 0.14) - 0.035 * bump(Math.abs(x) - 0.20, 0.10) * bump(y - 0.01 - Math.abs(x) * 0.25, 0.045);
function foxEar(s: number, inner: string, tip: string): Part[] {
  const shell = (w: number, h: number, d: number, f: number) => sheet(12, 12, (u, k) => { const b = (k * 2 - 1), t = 1 - Math.pow(u, 1.25); return [b * w * t, h * u, d * (1 - b * b) * t * f - 0.02 * u]; }, undefined, f > 0);
  const m = (g: THREE.BufferGeometry) => place(g, [s * 0.255, 0.29, 0.06], [-0.12, s * 0.18, s * -0.24]);
  const back = shell(0.125, 0.40, 0.085, -1), front = shell(0.125, 0.40, 0.03, 1), pink = shell(0.082, 0.30, 0.03, 1);
  const paintTip = (g: THREE.BufferGeometry) => { const p = g.attributes.position!, c: number[] = []; for (let i = 0; i < p.count; i++) c.push(...mix('#fffaf2', tip, smoothstep(p.getY(i), 0.26, 0.32)).toArray()); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
  return [paint(m(paintTip(back)), '#ffffff', 0.3), paint(m(paintTip(front)), '#ffffff', 0.3), paint(m(pink.translate(0, 0.025, 0.014)), inner, 0.4)];
}
/** The fox of the shrine: white lacquer, gold eyes that look sideways, red marks. */
const fox = () => mask({
  edge: foxEdge, high: foxHigh,
  ink: (x, y) => {
    const s = Math.abs(x), red = Math.max(bump(Math.hypot(x * 1.9, (y - 0.24) * 0.75), 0.052), bump(s - 0.075 - (y - 0.20) * 0.35, 0.018) * smoothstep(y, 0.16, 0.2) * (1 - smoothstep(y, 0.33, 0.37)), bump(y - 0.155 - s * 0.42, 0.017) * smoothstep(s, 0.10, 0.13) * (1 - smoothstep(s, 0.30, 0.34)), bump(y + 0.40, 0.035) * bump(s, 0.09));
    return mix('#fffaf1', '#f1d9cf', 0.8 * bump(Math.hypot(s - 0.28, y + 0.12), 0.10)).lerp(other.set('#d3202f'), clamp(red * 1.7 - 0.35, 0, 1));
  },
  more: (on) => [
    ...[-1, 1].flatMap((s): Part[] => [
      paint(cord([[0.085, 0.005], [0.15, 0.055], [0.235, 0.085], [0.325, 0.135]].map(([x, y]) => on(s * x!, y!, 0.004)), (t) => 0.020 * Math.sin(PI * (0.12 + 0.8 * t)) + 0.004, 16, 8), '#1c1218', 0.25),
      gold(cord([[0.115, 0.002], [0.17, 0.026], [0.25, 0.058]].map(([x, y]) => on(s * x!, y!, 0.006)), (t) => 0.021 * Math.sin(PI * (0.1 + 0.8 * t)), 12, 8), '#ffd24a'),
      paint(ball(on(s * 0.178, 0.029, 0.022), 0.016, [0.8, 1.2, 0.6], 10), '#1c1218', 0.2),
      ...[0, 1, 2].map((i): Part => paint(cord([on(s * 0.16, -0.17 - i * 0.050, 0.004), on(s * 0.235, -0.150 - i * 0.056, 0.006), on(s * 0.30, -0.115 - i * 0.066, 0.004)], (t) => 0.0085 * (1.1 - t), 8, 6), '#d3202f', 0.3)),
      ...foxEar(s, '#d3202f', '#d3202f'),
    ]),
    paint(ball(on(0, -0.225, 0.012), 0.040, [1.15, 0.8, 0.8], 16), '#1c1218', 0.12),
    paint(cord([on(-0.105, -0.315, 0.003), on(-0.045, -0.335, 0.004), on(0, -0.300, 0.004), on(0.045, -0.335, 0.004), on(0.105, -0.315, 0.003)], 0.0085, 18, 6), '#1c1218', 0.3),
    ...[0, 1, 2, 3].map((i): Part => gold(ball(on([-0.36, 0.36, -0.30, 0.30][i]!, [0.05, 0.05, -0.20, -0.20][i]!, 0.004), 0.013, [1, 1, 0.6], 8))),
  ],
});
/** The fox of the festival: it laughs, half blue and half rose, with flowers by the ear and a bell. */
const partyFox = () => mask({
  edge: foxEdge, high: (x, y) => foxHigh(x, y) + 0.030 * bump(Math.hypot(Math.abs(x) - 0.235, y + 0.10), 0.09),
  ink: (x, y) => {
    const s = Math.abs(x), wave = 0.23 + 0.05 * Math.sin(s * 22), blush = bump(Math.hypot(s - 0.245, y + 0.10), 0.075);
    const petal = Math.max(...[0, 1, 2, 3, 4].map((i) => bump(Math.hypot(x - 0.045 * Math.sin((i / 5) * TAU), y - 0.215 - 0.045 * Math.cos((i / 5) * TAU)), 0.024)));
    return mix('#fffaf4', x < 0 ? '#5aa9e8' : '#ff86ab', smoothstep(y, wave, wave + 0.03)).lerp(other.set('#ff7d92'), blush * 0.75).lerp(other.set('#ffd24a'), clamp(petal * 1.8 - 0.4, 0, 1));
  },
  more: (on) => [
    ...[-1, 1].flatMap((s): Part[] => [
      // Eyes closed by a smile.
      paint(cord([[0.085, 0.015], [0.13, 0.060], [0.20, 0.080], [0.27, 0.055], [0.31, 0.005]].map(([x, y]) => on(s * x!, y!, 0.005)), (t) => 0.0165 * Math.sin(PI * (0.14 + 0.72 * t)), 20, 8), '#2a1830', 0.25),
      ...[0, 1, 2].map((i): Part => paint(cord([on(s * 0.17, -0.18 - i * 0.050, 0.004), on(s * 0.29, -0.15 - i * 0.066, 0.004)], (t) => 0.0080 * (1.15 - t), 6, 6), s < 0 ? '#3f86c9' : '#e0547f', 0.3)),
      ...foxEar(s, s < 0 ? '#5aa9e8' : '#ff86ab', s < 0 ? '#5aa9e8' : '#ff86ab'),
    ]),
    paint(ball(on(0, -0.225, 0.012), 0.040, [1.15, 0.8, 0.8], 16), '#2a1830', 0.12),
    paint(cord([on(-0.12, -0.300, 0.004), on(-0.055, -0.345, 0.004), on(0, -0.300, 0.004), on(0.055, -0.345, 0.004), on(0.12, -0.300, 0.004)], 0.0095, 18, 6), '#2a1830', 0.3),
    paint(ball(on(0, -0.375, 0.002), 0.030, [1.1, 1, 0.5], 12), '#ff6a80', 0.4),
    ...moved(blossom(0.115, 0), [-0.33, 0.30, 0.17], [-0.2, -0.4, 0.3]), ...moved(blossom(0.090, 1), [-0.41, 0.17, 0.12], [0, -0.6, 0]), ...moved(blossom(0.075, 0), [-0.23, 0.40, 0.13], [-0.5, -0.2, 0.9]),
    ...bell([0.40, -0.10, 0.10], 0.055),
  ],
});
/** Hyottoko, the clown who blows on the fire: one eye wide and one half shut, lips pulled to a side, a spotted scarf. */
const hyottoko = () => mask({
  edge: (a) => { const s = Math.sin(a), c = Math.cos(a); return [s * (0.40 + 0.03 * Math.max(0, -c)), c * 0.49]; },
  high: (x, y) => 0.05 * bump(Math.hypot(Math.abs(x) - 0.20, y + 0.11), 0.12) + 0.055 * bump(y - (x > 0 ? 0.215 : 0.165) - 0.4 * x * x, 0.045) * smoothstep(Math.abs(x), 0.05, 0.1) * (1 - smoothstep(Math.abs(x), 0.27, 0.34)) + 0.06 * bump(Math.hypot(x - 0.09, y + 0.24), 0.11) - 0.035 * bump(Math.hypot(Math.abs(x) - 0.17, y - 0.08), 0.085),
  ink: (x, y) => {
    const cloth = smoothstep(y, 0.265, 0.275), spot = Math.max(...[-3, -2, -1, 0, 1, 2, 3].map((i) => bump(Math.hypot(x - i * 0.115, y - (i % 2 ? 0.415 : 0.335)), 0.026)));
    return mix('#f6cf9c', '#f0785c', 0.85 * bump(Math.hypot(Math.abs(x) - 0.23, y + 0.12), 0.085) + 0.45 * bump(Math.hypot(x, y - 0.0), 0.06)).lerp(mix2('#2f63b8', '#ffffff', clamp(spot * 2 - 0.6, 0, 1)), cloth);
  },
  more: (on) => [
    ...[-1, 1].flatMap((s): Part[] => {
      const wide = s > 0, e = on(s * 0.17, 0.085, -0.004);
      return [
        paint(ball(e, 0.066, [1.1, wide ? 1 : 0.55, 0.55], 18), '#fffdf4', 0.15), paint(ball([e[0] + 0.012, e[1] - 0.004, e[2] + 0.031], 0.027, [1, wide ? 1 : 0.8, 0.5], 12), '#1c1218', 0.1),
        paint(ball([e[0] + 0.020, e[1] + 0.010, e[2] + 0.044], 0.008, [1, 1, 0.5], 6), '#ffffff', 0.1, '#ffffff', 0.8),
        paint(cord([-0.08, -0.04, 0, 0.04, 0.08].map((d): V3 => [e[0] + d, e[1] + (wide ? 0.062 : 0.030) - d * d * 6, e[2] + 0.022 - d * d * 3]), 0.0105, 12, 6), '#2a1712', 0.4),
        paint(cord([0.07, 0.13, 0.20, 0.28].map((x) => on(s * x, (wide ? 0.232 : 0.178) - Math.abs(x - 0.17) * 0.35, 0.012)), (t) => 0.028 * Math.sin(PI * (0.15 + 0.7 * t)), 12, 8), '#2a1712', 0.8),
      ];
    }),
    paint(ball(on(0, -0.01, 0.022), 0.068, [1.15, 0.9, 0.95], 18), '#f2a883', 0.35), paint(ball(on(0.055, -0.035, 0.008), 0.035, [1, 0.9, 0.8], 12), '#f2a883', 0.35), paint(ball(on(-0.055, -0.035, 0.008), 0.035, [1, 0.9, 0.8], 12), '#f2a883', 0.35),
    // The mouth like a little trumpet.
    paint(cord([on(0.06, -0.235, -0.03), on(0.105, -0.245, 0.045), [on(0.15, -0.25)[0], -0.255, on(0.12, -0.25)[2] + 0.125]], (t) => 0.072 - 0.022 * t, 14, 16), '#ee8f6e', 0.35),
    paint(new THREE.TorusGeometry(0.040, 0.021, 10, 22).rotateY(0.45).translate(0.156, -0.256, on(0.12, -0.25)[2] + 0.130), '#d63a3f', 0.25), paint(ball([0.158, -0.256, on(0.12, -0.25)[2] + 0.128], 0.032, [1, 1, 0.4], 12), '#3a1014', 0.6),
    // A thin beard, the knot of the scarf.
    ...[-1, 0, 1].map((i): Part => paint(cord([on(i * 0.03, -0.44, 0.004), [i * 0.04, -0.52, on(0, -0.44)[2] + 0.015], [i * 0.055, -0.585, on(0, -0.44)[2]]], (t) => 0.012 * (1.1 - t), 6, 6), '#2a1712', 0.8)),
    paint(ball([-0.36, 0.36, 0.05], 0.055, [1, 0.9, 0.8], 12), '#2f63b8', 0.7),
    ...[0, 1].map((i): Part => paint(cord([[-0.36, 0.36, 0.05], [-0.45, 0.42 - i * 0.15, 0.03], [-0.53, 0.40 - i * 0.24, 0.0]], (t) => 0.020 + 0.022 * t, 8, 7), i ? '#2f63b8' : '#3f78d0', 0.7)),
  ],
});
const third = new THREE.Color();
const mix2 = (a: string, b: string, k: number) => third.set(a).lerp(new THREE.Color(b), k);

// --- ears, horns, halo, flowers -----------------------------------------------------------------------------------------
/** Over the top of the head, from an ear to the other. */
const arch = (s: number, out = 0): V3 => { const a = s * 1.42; return [Math.sin(a) * (0.585 + out), 1.80 + Math.cos(a) * (0.505 + out), Z - 0.02]; };
function catEars(bald: boolean): Part[] {
  const parts: Part[] = [], out = bald ? 0.005 : 0.085;
  parts.push(paint(cord(Array.from({ length: 9 }, (_, i) => arch((i / 4 - 1) * 0.98, out)), (t) => 0.024 + 0.006 * Math.sin(t * PI), 40, 10), '#231d29', 0.35));
  for (const s of [-1, 1]) {
    const root = arch(s * 0.52, out - 0.015), put = (g: THREE.BufferGeometry) => place(g, root, [-0.05, s * 0.22, s * -0.42]);
    const at = (w: number, h: number, d: number) => (u: number, k: number): V3 => { const b = k * 2 - 1, t = Math.pow(1 - Math.pow(u, 1.55), 0.9); return [b * w * t + s * 0.05 * u * u, h * u, d * (1 - b * b) * t - 0.055 * u * u]; };
    const fur = (u: number, k: number) => mix('#1d1822', '#4a3f56', 0.3 + 0.5 * u + 0.25 * Math.sin(k * 44 + u * 5));
    parts.push(paint(put(sheet(16, 24, at(0.165, 0.43, -0.115), fur)), '#ffffff', 0.75, '#3a3048', 0.15), paint(put(sheet(16, 24, at(0.165, 0.43, 0.012), fur, true)), '#ffffff', 0.75, '#3a3048', 0.15));
    parts.push(paint(put(sheet(12, 14, (u, k) => { const p = at(0.108, 0.32, 0.018)(u, k); return [p[0], p[1] + 0.02, p[2] + 0.010]; }, (u) => mix('#ff8fab', '#ffd0da', u), true)), '#ffffff', 0.6, '#ff8fab', 0.14));
    // Tufts of white fur at the root, longer inside.
    for (let i = 0; i < 9; i++) { const x = (i / 8) * 2 - 1; parts.push(paint(put(cord([[x * 0.100, -0.01, 0.014], [x * 0.080, 0.055 + 0.02 * (i % 2), 0.034], [x * 0.045 - s * 0.010, 0.105 + 0.045 * (1 - x * x) + 0.015 * (i % 3), 0.030]], (t) => 0.012 * (1.05 - t), 7, 5)), i % 2 ? '#fff6f0' : '#eadfe2', 0.9)); }
  }
  const at = arch(-0.80, out + 0.02);
  // A bow and a bell on one side.
  for (const s of [-1, 1]) for (const back of [0, PI]) parts.push(paint(place(pad((a) => [Math.sin(a) * 0.075 + s * 0.070, Math.cos(a) * (0.030 + 0.030 * (0.5 + 0.5 * Math.sin(a) * s))], 0.028).rotateY(back), [at[0], at[1], at[2] + 0.045], [0, -0.5, 0.5]), '#e2344a', 0.5, '#e2344a', 0.1));
  parts.push(paint(ball([at[0], at[1], at[2] + 0.055], 0.028, [1, 1, 0.8], 10), '#b8203a', 0.5), ...bell([at[0] - 0.01, at[1] - 0.070, at[2] + 0.070], 0.042));
  return parts;
}
/** Horns of an ogre: ridged, dark at the root and pale at the tip, with rings of gold, on a rope of straw and red silk. */
function oniHorns(bald: boolean): Part[] {
  const parts: Part[] = [], id = 'oni_horns';
  const horn = blend([[0, '#6b1420'], [0.35, '#c2302e'], [0.7, '#f0a05a'], [1, '#fff2d2']]);
  for (const s of [-1, 1]) {
    const y = bald ? -0.05 : 0, line: V3[] = [[s * 0.235, 2.19 + y, 0.22], [s * 0.33, 2.36 + y, 0.29], [s * 0.41, 2.55 + y, 0.27], [s * 0.42, 2.74 + y, 0.17], [s * 0.36, 2.88 + y, 0.09]];
    parts.push(paint(cord(line, (t) => 0.098 * Math.pow(1 - t, 0.75) * (1 + 0.075 * Math.sin(t * 58) * (1 - t)) + 0.006, 60, 18, false, (t) => horn(t).multiplyScalar(0.88 + 0.14 * Math.sin(t * 58))), '#ffffff', 0.32, '#7a2014', 0.10));
    const curve = new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(...p)));
    for (const [t, r, w] of [[0.10, 0.099, 0.018], [0.155, 0.095, 0.011], [0.52, 0.063, 0.010]] as const) {
      const g = new THREE.TorusGeometry(r, w, 8, 26).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangentAt(t)));
      parts.push(gold(g.translate(...curve.getPointAt(t).toArray())));
    }
  }
  const ring = (k: number, w: number, up: number, color: string) => rope(Array.from({ length: 28 }, (_, i) => onBand(id, (i / 28) * TAU, bald, up, 0.018)), w, k, 130, 6).map((g) => paint(g, color, 0.75));
  parts.push(...ring(30, 0.043, 0, '#c9a35c'), ...ring(30, 0.017, 0.040, '#d42a35'));
  // Paper streamers of the shrine.
  for (const a of [-0.62, 0.62, 2.2, -2.2]) {
    const [x, y, z] = onBand(id, a, bald, -0.02, 0.045);
    for (const f of [1, -1]) parts.push(paint(sheet([0, 0.33, 0.331, 0.66, 0.661, 1], 1, (u, k, row) => { const step = Math.floor(row / 2) * 0.030; return [k * 0.052 - 0.026 + step - 0.03, -u * 0.19, 0.012 * (row % 2) + f * 0.002]; }, undefined, f > 0).rotateY(a).translate(x, y, z), '#fffdf4', 0.8, '#8a8478', 0.15));
  }
  return parts;
}
/** The light of a spirit who has seen everything: two rings, flames of gold and a star of pearls. It does not touch the head. */
function halo(): Part[] {
  const parts: Part[] = [];
  const light = (g: THREE.BufferGeometry, color = '#ffd84a', shine = 0.62): Part => ({ geometry: g, color, roughness: 0.25, metalness: 0.25, glow: '#ffb82a', shine });
  parts.push(light(sheet(10, 72, (u, k) => { const b = u * TAU, r = 0.43 + Math.cos(b) * 0.040; return [Math.sin(k * TAU) * r, Math.sin(b) * 0.017, Math.cos(k * TAU) * r]; }, undefined, true)), light(new THREE.TorusGeometry(0.335, 0.011, 8, 60).rotateX(PI / 2), '#fff0b0', 0.8));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU, big = i % 2 === 0, l = big ? 0.19 : 0.095;
    const g = sheet(10, 8, (u, k) => { const b = k * TAU, w = (big ? 0.036 : 0.026) * Math.pow(1 - u, 0.8) * (0.55 + 1.2 * Math.sin(Math.min(1, u * 2.2) * PI * 0.5)) * 0.75; return [Math.cos(b) * w + (big ? 0.030 : 0.012) * Math.sin(u * 4.2), Math.sin(b) * w * 0.40, 0.462 + u * l]; }, (u) => mix('#ffc63a', '#fff6cf', u), true);
    parts.push(light(g.rotateY(a), '#ffffff', 0.55));
    if (!big) parts.push(paint(ball([Math.sin(a) * 0.383, 0.004, Math.cos(a) * 0.383], 0.018, [1, 1, 1], 10), '#ffffff', 0.12, '#ffe9b0', 0.6));
  }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; parts.push(paint(ball([Math.sin(a) * 0.43, 0.018, Math.cos(a) * 0.43], 0.028, [1, 0.8, 1], 12), '#ff6a5a', 0.1, '#ff3a2a', 0.45)); }
  return moved(parts, [0, 2.72, -0.06], [0.30, 0, 0]);
}
/** A crown of cherry: twisted twigs, flowers in bloom, buds, leaves, ribbons behind. */
function sakuraCrown(bald: boolean): Part[] {
  const parts: Part[] = [], id = 'path_sakura_hat';
  for (let k = 0; k < 3; k++) parts.push(paint(cord(Array.from({ length: 30 }, (_, i) => { const a = (i / 30) * TAU, w = a * 5 + (k / 3) * TAU; return onBand(id, a, bald, Math.sin(w) * 0.026, 0.020 + Math.cos(w) * 0.022); }), 0.0145 - k * 0.002, 110, 6, true), ['#6b4630', '#8a5c3c', '#543524'][k]!, 0.9));
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * TAU + 0.05, big = i % 3 === 0 ? 0.150 : i % 3 === 1 ? 0.112 : 0.128, up = i % 3 === 1 ? 0.045 : i % 3 === 2 ? -0.022 : 0.012, at = onBand(id, a, bald, up, 0.045);
    parts.push(...moved(blossom(big, i % 4 === 1 ? 1 : 0, i % 3 ? 4 : 5), at, [-0.35 - up * 3, a, i * 1.3]));
    if (i % 2) for (const [n, g] of leaf(0.15, 0.040, 0.35, '#3f8a3c', '#9fd86a').entries()) { void n; parts.push(paint(place(g, onBand(id, a + 0.20, bald, i % 4 === 1 ? 0.03 : -0.02, 0.030), [0.9, a + 0.2, i % 4 === 1 ? 0.7 : -2.3]), '#ffffff', 0.5)); }
    else { const b = onBand(id, a + 0.21, bald, 0.055, 0.030); parts.push(paint(ball(b, 0.030, [0.85, 1.2, 0.85], 10), '#f2608f', 0.5), paint(ball([b[0], b[1] - 0.026, b[2]], 0.019, [1, 0.9, 1], 8), '#6fae4a', 0.6)); }
  }
  const at = onBand(id, PI, bald, -0.02, 0.05);
  for (const s of [-1, 1]) for (const f of [1, -1]) parts.push(paint(sheet(18, 4, (u, k) => { const w = 0.034 * (k * 2 - 1); return [at[0] + s * (0.05 + 0.10 * u) + w, at[1] - (s > 0 ? 0.55 : 0.45) * u + (u > 0.95 ? Math.abs(k * 2 - 1) * -0.03 : 0), at[2] - 0.045 - 0.05 * Math.sin(u * 5.5) + f * 0.003]; }, (u) => mix('#ff9fc0', '#fff0f5', u), f > 0), '#ffffff', 0.55, '#ff9ec0', 0.12));
  return parts;
}

// --- hats ---------------------------------------------------------------------------------------------------------------
/** Straw of the pilgrims: threads from the top to the rim, rings of stitches, red cords under the chin. */
function kasa(): Part[] {
  const parts: Part[] = [], R = 1.0, H = 0.50;
  const high = (r: number) => H * (1 - Math.pow(r, 0.90)) - 0.035 * Math.sin(PI * r) - 0.03;
  const straw = new THREE.Color();
  parts.push(paint(sheet([0, 0.04, 0.12, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.96, 1], 132, (u, k) => { const a = k * TAU, r = u * R, rib = (Math.round(k * 132) % 2 ? 0.0045 : -0.0045) * u; return [Math.sin(a) * r, high(u) + rib, Math.cos(a) * r]; }, (u, k) => {
    const j = Math.round(k * 132);
    return straw.set('#e8c377').lerp(other.set('#b98643'), (j % 2 ? 0.05 : 0.42) + 0.22 * Math.sin(j * 2.7) * Math.sin(j * 0.9)).multiplyScalar(0.90 + 0.16 * u);
  }, false), '#ffffff', 0.85));
  parts.push(paint(sheet(5, 66, (u, k) => { const a = k * TAU, r = Math.max(0.001, u); return [Math.sin(a) * r * 0.985, high(u) - 0.022, Math.cos(a) * r * 0.985]; }, (_, k) => straw.set('#8a5f30').multiplyScalar(Math.round(k * 66) % 2 ? 0.8 : 1), true), '#ffffff', 0.95));
  const ringAt = (r: number, out: number): V3[] => Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * TAU; return [Math.sin(a) * r * R, high(r) + out, Math.cos(a) * r * R]; });
  for (const g of rope(ringAt(1, -0.004), 0.038, 56, 190, 5)) parts.push(paint(g, '#c4924c', 0.85));
  for (const r of [0.80, 0.60, 0.41, 0.24]) parts.push(paint(cord(ringAt(r, 0.006), 0.0085, 84, 5, true), '#6d3f22', 0.7));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; parts.push(paint(cord([0.05, 0.3, 0.6, 0.98].map((r): V3 => [Math.sin(a) * r, high(r) + 0.007, Math.cos(a) * r]), 0.0080, 14, 5), '#a8753a', 0.8)); }
  parts.push(paint(sheet(8, 20, (u, k) => { const a = k * TAU, r = [0.13, 0.135, 0.12, 0.09, 0.075, 0.062, 0.048, 0.03, 0][Math.round(u * 8)]!; return [Math.sin(a) * r, high(0.12) + 0.005 + u * 0.12, Math.cos(a) * r]; }, (_, k) => straw.set('#c58f49').multiplyScalar(0.85 + 0.2 * (Math.round(k * 20) % 2)), true), '#ffffff', 0.85), paint(new THREE.TorusGeometry(0.093, 0.014, 6, 24).rotateX(PI / 2).translate(0, high(0.12) + 0.055, 0), '#cf2b35', 0.6));
  return parts;
}
/** Red cords from the hat to the chin, in the space of the body. */
const chin = (color: string, y = 2.06, wide = 0.625): Part[] => [-1, 1].flatMap((s) => [
  paint(cord([[s * wide, y, 0.06], [s * 0.625, 1.80, 0.10], [s * 0.545, 1.50, 0.16], [s * 0.30, 1.285, 0.30], [s * 0.035, 1.235, 0.40]], 0.0155, 34, 7), color, 0.55, color, 0.08),
  ...(s > 0 ? [paint(ball([0, 1.235, 0.405], 0.036, [1.1, 0.9, 0.9], 12), color, 0.55)] : []),
  ...tassel([s * 0.035, 1.165, 0.42], 0.10, color, '#ff8a72'),
]);
function frog(): Part[] {
  const W = 0.695, H = 0.475, parts: Part[] = [];
  const skin = (t: number, a: number) => mix('#4aa53c', '#9be06a', 0.35 + 0.65 * t).lerp(other.set('#e9f6b0'), 0.75 * smoothstep(Math.cos(a), 0.45, 0.8) * (1 - smoothstep(t, 0.10, 0.26))).lerp(other.set('#2f8a34'), 0.55 * Math.max(...[[2.2, 0.55], [2.75, 0.28], [-2.3, 0.35], [-2.8, 0.62], [3.1, 0.70], [1.55, 0.35], [-1.6, 0.6]].map(([x, y]) => bump(Math.hypot((a > PI ? a - TAU : a) - x!, (t - y!) * 1.8), 0.16))));
  parts.push(paint(dome(W, H, 26, 72, skin, (t, a) => 0.028 * bump(Math.abs(a > PI ? a - TAU : a) - 0.56, 0.35) * bump(t - 0.18, 0.2)), '#ffffff', 0.42, '#2f7a24', 0.12), lining(W - 0.03, H - 0.03, '#2c5a26'));
  // The rim is a soft roll, with stitches.
  parts.push(paint(new THREE.TorusGeometry(W, 0.044, 12, 72).rotateX(PI / 2), '#5fbd48', 0.5, '#2f7a24', 0.1));
  for (let i = 0; i < 44; i++) { const a = (i / 44) * TAU; parts.push(paint(ball([Math.sin(a) * (W + 0.040), 0.018, Math.cos(a) * (W + 0.040)], 0.013, [1.5, 0.6, 0.6], 6).applyMatrix4(new THREE.Matrix4()), '#d9f5a8', 0.7)); }
  for (const s of [-1, 1]) {
    const e = onDome(W, H, s * 0.52, 0.60, 0.02), eye: V3 = [e[0], e[1] + 0.045, e[2]];
    parts.push(paint(ball(eye, 0.158, [1, 1, 0.95], 26), '#6cc950', 0.4, '#2f7a24', 0.12));
    const f = (k: number, x = 0, y = 0): V3 => [eye[0] + s * 0.012 + x, eye[1] + 0.018 + y, eye[2] + k];
    parts.push(paint(ball(f(0.062), 0.118, [1, 1, 0.9], 24), '#fffdf2', 0.12), paint(ball(f(0.150), 0.060, [1.25, 0.82, 0.5], 18), '#f2b52c', 0.1, '#c87a10', 0.3), paint(ball(f(0.166), 0.044, [1.35, 0.62, 0.5], 16), '#16120f', 0.08), paint(ball(f(0.186, 0.022, 0.024), 0.014, [1, 1, 0.6], 8), '#ffffff', 0.1, '#ffffff', 0.9));
    // Lids.
    parts.push(paint(sheet(8, 24, (u, k) => { const a = (k - 0.5) * PI * 1.1, t = 0.35 + u * 1.2; return [eye[0] + Math.sin(a) * Math.sin(t) * 0.170, eye[1] + Math.cos(t) * 0.170, eye[2] + Math.cos(a) * Math.sin(t) * 0.170 * (1 - 0.0 * u)]; }, undefined, false), '#4fae3e', 0.42, '#2f7a24', 0.1));
    parts.push(paint(place(pad((a) => [Math.sin(a) * 0.058, Math.cos(a) * 0.040], 0.016), onDome(W, H, s * 0.66, 0.20, 0.035), [-0.25, s * 0.66, 0]), '#ff8f9a', 0.6, '#ff8f9a', 0.15));
    parts.push(paint(ball(onDome(W, H, s * 0.075, 0.38, 0.012), 0.011, [1, 1.3, 0.6], 8), '#1f5a22', 0.5));
    // A small foot that holds the rim.
    const p = onDome(W, H, s * 1.02, 0.0, 0.045);
    for (let i = -1; i <= 1; i++) parts.push(paint(cord([[p[0], p[1] + 0.05, p[2]], [p[0] + i * 0.035 * Math.cos(s * 1.02), p[1] - 0.005, p[2] - i * 0.035 * Math.sin(s * 1.02) + 0.012]], (t) => 0.021 + 0.012 * smoothstep(t, 0.6, 1), 7, 8), '#8ad862', 0.42));
  }
  parts.push(paint(cord(Array.from({ length: 11 }, (_, i) => { const x = (i / 10) * 2 - 1; return onDome(W, H, x * 0.50, 0.185 + 0.10 * x * x, 0.030); }), (t) => 0.0125 * Math.sin(PI * (0.12 + 0.76 * t)) + 0.002, 34, 7), '#1f5a22', 0.4));
  // A lotus flower and its leaf on one side.
  const at = onDome(W, H, -1.25, 0.42, 0.03);
  for (const g of [pad((a) => { const r = 0.17 * (Math.abs(Math.sin(a / 2)) < 0.08 ? 0.35 : 1); return [Math.sin(a) * r, Math.cos(a) * r]; }, 0.02, (r, a) => mix('#2f8f55', '#6fd08a', r * 0.5 + 0.5 * bump(Math.sin(a * 5), 0.25)), 5, 44)]) parts.push(paint(place(g, at, [-0.65, -1.25, 0.4]), '#ffffff', 0.45));
  for (let r = 0; r < 2; r++) for (let i = 0; i < 7 - r; i++) for (const g of leaf(0.115 - r * 0.02, 0.030, -0.4 - r * 0.2, '#ff8fb4', '#fff2f6', -0.5)) parts.push(paint(place(g.rotateX(1.05 - r * 0.45).rotateY((i / (7 - r)) * TAU + r * 0.4).rotateX(PI / 2 - 0.0), [at[0] * 1.06, at[1] + 0.03, at[2] * 1.06], [-0.65, -1.25, 0]), '#ffffff', 0.5, '#ff9ec0', 0.12));
  parts.push(paint(ball([at[0] * 1.09, at[1] + 0.05, at[2] * 1.09], 0.024, [1, 1, 1], 10), '#ffd24a', 0.5));
  return parts;
}
/** The doll that always stands up again: papier-mâché, brows like cranes, a beard like a turtle, one eye still to paint. */
function daruma(): Part[] {
  const W = 0.715, H = 0.70, parts: Part[] = [];
  const round = (t: number, a: number) => 0.05 * Math.sin(PI * Math.min(1, t * 1.5)) - 0.055 * smoothstep(Math.cos(a), 0.72, 0.86) * bump(t - 0.40, 0.26);
  const at = (a: number, t: number, out = 0) => onDome(W, H, a, t, round(t, a) + out);
  const face = (t: number, a: number) => { const x = (a > PI ? a - TAU : a) / 0.60, y = (t - 0.385) / 0.225; return Math.pow(Math.abs(x), 2.6) + Math.pow(Math.abs(y), 2.6); };
  parts.push(paint(dome(W, H, 44, 96, (t, a) => mix('#a5121f', '#ec3a30', 0.25 + 0.75 * t).lerp(other.set('#ffe9cd'), 1 - smoothstep(face(t, a), 0.92, 1.06)), round), '#ffffff', 0.26, '#7a0c12', 0.16), lining(W - 0.04, H - 0.05, '#5a1018'));
  parts.push(paint(new THREE.TorusGeometry(W * 1.0, 0.040, 10, 72).rotateX(PI / 2), '#8f1420', 0.35), gold(new THREE.TorusGeometry(W + 0.020, 0.013, 8, 72).rotateX(PI / 2).translate(0, 0.036, 0)));
  const line = (pts: readonly (readonly [number, number])[], w: number | ((t: number) => number), color: string, metal = false, out = 0.008) => { const g = cord(pts.map(([a, t]) => at(a, t, out)), w, pts.length * 7, 7); parts.push(metal ? gold(g, color) : paint(g, color, 0.35)); };
  line(Array.from({ length: 41 }, (_, i) => { const b = (i / 40) * TAU, f = (k: number) => Math.sign(k) * Math.pow(Math.abs(k), 0.77); return [f(Math.sin(b)) * 0.60, 0.385 + f(Math.cos(b)) * 0.225] as const; }), 0.014, '#f0bb45', true);
  for (const s of [-1, 1]) {
    const e = at(s * 0.235, 0.415, -0.012);
    parts.push(paint(place(ball([0, 0, 0], 0.090, [1, 1, 0.45], 22), e, [-0.55, s * 0.235, 0]), '#fffdf6', 0.15));
    if (s < 0) parts.push(paint(place(ball([0, 0, 0.034], 0.046, [1, 1, 0.35], 16), e, [-0.55, s * 0.235, 0]), '#17110f', 0.1), paint(place(ball([-0.014, 0.018, 0.051], 0.012, [1, 1, 0.5], 8), e, [-0.55, s * 0.235, 0]), '#ffffff', 0.1, '#ffffff', 0.8));
    parts.push(paint(place(new THREE.TorusGeometry(0.089, 0.0085, 6, 30), [e[0], e[1], e[2]], [-0.55, s * 0.235, 0]).translate(0, 0.006, 0.012), '#17110f', 0.3));
    // Three strokes for each brow, three for the beard.
    for (let i = 0; i < 4; i++) {
      line([[s * (0.07 + i * 0.03), 0.505 + i * 0.006], [s * (0.22 + i * 0.03), 0.565 + i * 0.012], [s * (0.40 + i * 0.03), 0.545 - i * 0.035]], (t) => 0.019 * Math.sin(PI * (0.12 + 0.86 * t)), '#1a1210');
      line([[s * (0.035 + i * 0.012), 0.300 - i * 0.012], [s * (0.18 + i * 0.03), 0.285 - i * 0.022], [s * (0.36 + i * 0.035), 0.335 - i * 0.045]], (t) => 0.016 * Math.sin(PI * (0.10 + 0.88 * t)), '#1a1210');
    }
    // Clouds of gold on the robe.
    for (const [a0, t0, k] of [[1.02, 0.28, 1], [1.45, 0.50, 0.8], [2.05, 0.26, 1], [2.55, 0.52, 0.8]] as const) {
      line(Array.from({ length: 15 }, (_, i) => { const u = i / 14, b = u * TAU * 1.35, r = (0.15 - 0.10 * u) * k; return [s * (a0 + Math.sin(b) * r * 1.2), t0 + Math.cos(b) * r * 0.75] as const; }), (t) => 0.0145 * (1 - 0.45 * t), '#f0bb45', true);
      line([[s * (a0 - 0.02 * k), t0 + 0.11 * k], [s * (a0 + 0.22 * k), t0 + 0.05 * k], [s * (a0 + 0.36 * k), t0 - 0.07 * k]], (t) => 0.0145 * (1 - 0.7 * t), '#f0bb45', true);
    }
    parts.push(paint(place(pad((a) => [Math.sin(a) * 0.060, Math.cos(a) * 0.040], 0.010), at(s * 0.44, 0.325, 0.004), [-0.45, s * 0.44, 0]), '#ff9a86', 0.6));
  }
  parts.push(paint(place(ball([0, 0, 0], 0.040, [1.1, 0.8, 0.8], 14), at(0, 0.365, 0.006)), '#f7cfae', 0.4));
  line([[-0.10, 0.232], [0, 0.222], [0.10, 0.232]], (t) => 0.018 * Math.sin(PI * (0.1 + 0.8 * t)), '#c6262e');
  // A knot of red and white cord on the top.
  for (const [i, g] of rope(Array.from({ length: 16 }, (_, k) => onDome(W, H, (k / 16) * TAU, 0.885, 0.045)), 0.036, 12, 80, 6).entries()) parts.push(paint(g, i ? '#fff4e2' : '#e23a38', 0.6));
  parts.push(gold(ball([0, H + 0.045, 0], 0.052, [1, 0.85, 1], 16)));
  return parts;
}
/** A lantern of the festival, worn: oiled paper on rings of bamboo, black lacquer, the crest with three commas. */
function lanternHat(): Part[] {
  const parts: Part[] = [], T = 0.72, H0 = 0.025;
  const wide = (t: number) => 0.615 + 0.135 * Math.pow(Math.sin(PI * clamp(t * 0.86 + 0.08, 0, 1)), 0.75) - 0.16 * smoothstep(t, 0.72, 1);
  const wave = (t: number) => Math.abs(Math.sin(t * PI * 9));
  const at = (a: number, t: number, out = 0): V3 => { const r = wide(t) + 0.018 * wave(t) + out; return [Math.sin(a) * r, H0 + t * T, Math.cos(a) * r]; };
  parts.push(paint(sheet(72, 72, (u, k) => at(k * TAU, u), (u) => mix('#f2561c', '#ffc766', 0.10 + 0.90 * Math.sin(PI * u) ** 0.8).multiplyScalar(0.78 + 0.22 * wave(u)), true), '#ffffff', 0.7, '#ff8a2a', 0.36));
  // The crest is painted ahead and behind: a ring and three commas.
  const flat = (turnTo: number, x: number, y: number) => at(turnTo + x / 0.75, 0.5 + y / T, 0.014);
  for (const c of [0, PI]) {
    const red = (g: THREE.BufferGeometry) => parts.push(paint(g, '#a80f1c', 0.6, '#a80f1c', 0.12));
    parts.push(paint(sheet([0, 0.35, 0.7, 1], 48, (u, k) => { const p = flat(c, Math.sin(k * TAU) * u * 0.215, Math.cos(k * TAU) * u * 0.215); return [p[0] * 0.995, p[1], p[2] * 0.995]; }, undefined, true), '#fff1d0', 0.7, '#ffd9a0', 0.35));
    red(sheet(2, 60, (u, k) => flat(c, Math.sin(k * TAU) * (0.212 + u * 0.030), Math.cos(k * TAU) * (0.212 + u * 0.030)), undefined, true));
    for (let i = 0; i < 3; i++) red(sheet(26, 4, (u, k) => {
      const b = (i / 3) * TAU + u * 2.25, r = 0.088 + 0.085 * smoothstep(u, 0.1, 0.9), w = 0.058 * Math.sqrt(Math.max(0, 1 - ((u - 0.17) / 0.17) ** 2)) * (u < 0.17 ? 1 : 0) + (u >= 0.17 ? 0.058 * Math.pow(1 - (u - 0.17) / 0.83, 1.25) : 0), q = r + (k * 2 - 1) * w;
      const p = flat(c, Math.sin(b) * q, Math.cos(b) * q);
      return [p[0] * 1.004, p[1], p[2] * 1.004];
    }));
  }
  parts.push(lining(0.60, 0.5, '#7a3414'));
  const black = (g: THREE.BufferGeometry) => paint(g, '#211820', 0.22, '#2a2030', 0.2);
  const hoop = (r: number, y: number, h: number) => black(sheet([0, 0.1, 0.3, 0.7, 0.9, 1], 60, (u, k) => { const a = k * TAU, q = r + (u > 0.05 && u < 0.95 ? 0.022 : 0); return [Math.sin(a) * q, y + u * h, Math.cos(a) * q]; }, undefined, true));
  parts.push(hoop(0.640, -0.035, 0.085), gold(new THREE.TorusGeometry(0.664, 0.010, 6, 70).rotateX(PI / 2).translate(0, 0.035, 0)), hoop(0.495, T + 0.005, 0.085), black(new THREE.CylinderGeometry(0.46, 0.50, 0.02, 50).translate(0, T + 0.09, 0)), gold(new THREE.TorusGeometry(0.512, 0.010, 6, 60).rotateX(PI / 2).translate(0, T + 0.070, 0)));
  // The handle, and tassels at the sides.
  parts.push(black(cord([[-0.30, T + 0.09, 0], [-0.24, T + 0.21, 0], [0, T + 0.26, 0], [0.24, T + 0.21, 0], [0.30, T + 0.09, 0]], 0.018, 30, 8)), gold(ball([0, T + 0.265, 0], 0.036, [1.3, 0.9, 0.9], 12)));
  for (const s of [-1, 1]) parts.push(paint(cord([[s * 0.66, 0.0, 0.10], [s * 0.70, -0.09, 0.115], [s * 0.70, -0.20, 0.115]], 0.013, 10, 6), '#d2232f', 0.6), ...tassel([s * 0.70, -0.215, 0.115], 0.16, '#d2232f', '#ff7a5a'));
  return parts;
}
/** The helmet of a captain: plates riveted together, neck guard laced with red silk, a moon of gold on the forehead. */
function kabuto(): Part[] {
  const W = 0.705, H = 0.50, parts: Part[] = [], n = 20;
  const steel = (g: THREE.BufferGeometry, color = '#2c3358'): Part => ({ geometry: g, color, roughness: 0.24, metalness: 0.25, glow: '#3a4a90', shine: 0.16 });
  parts.push(steel(dome(W, H, 14, n * 4, (_, a) => mix('#20264a', '#4a5890', 0.5 + 0.5 * Math.cos(a * n)), (t, a) => 0.018 * Math.abs(Math.sin((a * n) / 2)) * (1 - t)), '#ffffff'), lining(W - 0.03, H - 0.03, '#3a1a20'));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    parts.push(gold(cord([0.03, 0.3, 0.6, 0.9].map((t) => onDome(W, H, a, t, 0.006)), (t) => 0.0125 * (1 - t * 0.55), 14, 6)));
    for (const t of [0.12, 0.28, 0.44, 0.60]) parts.push(gold(ball(onDome(W, H, a + PI / n, t, 0.026), 0.0135 * (1 - t * 0.4), [1, 1, 1], 7), '#ffe08a'));
  }
  // The flower of brass on the top.
  for (const [r, y, h] of [[0.105, H - 0.005, 0.022], [0.075, H + 0.018, 0.024], [0.045, H + 0.042, 0.03]] as const) parts.push(gold(new THREE.CylinderGeometry(r * 0.86, r, h, 16).translate(0, y, 0)));
  parts.push(gold(sheet(5, 16, (u, k) => { const a = k * TAU, r = [0.035, 0.03, 0.038, 0.034, 0.028, 0][Math.round(u * 5)]!; return [Math.sin(a) * r, H + 0.055 + u * 0.05, Math.cos(a) * r]; }, undefined, true)));
  parts.push(gold(new THREE.TorusGeometry(W + 0.006, 0.020, 8, 72).rotateX(PI / 2).translate(0, 0.012, 0)));
  // The visor.
  for (const f of [1, -1]) parts.push(steel(sheet(6, 40, (u, k) => { const a = (k - 0.5) * 2.1, r = W + 0.015 + u * 0.175 * Math.pow(Math.cos(a * 0.75), 0.6); return [Math.sin(a) * r, 0.012 - u * 0.055 - 0.04 * u * u + f * 0.007, Math.cos(a) * r]; }, undefined, f < 0), f > 0 ? '#343c68' : '#8f1f2a'));
  parts.push(gold(cord(Array.from({ length: 17 }, (_, i): V3 => { const a = (i / 16 - 0.5) * 2.1, r = W + 0.015 + 0.175 * Math.pow(Math.cos(a * 0.75), 0.6); return [Math.sin(a) * r, 0.012 - 0.095, Math.cos(a) * r]; }), 0.0115, 40, 6)));
  // The neck guard: five rows of lamellae, laced.
  for (let row = 0; row < 4; row++) {
    const r0 = W - 0.005 + row * 0.052, r1 = r0 + 0.075, y0 = 0.0 - row * 0.098, y1 = y0 - 0.115;
    for (const f of [1, -1]) parts.push({ ...paint(sheet(4, 90, (u, k) => { const a = PI + (k - 0.5) * 3.75, r = lerp(r0, r1, u) + f * 0.008 + 0.006 * Math.sin(k * 90 * PI) * f; return [Math.sin(a) * r, lerp(y0, y1, u), Math.cos(a) * r * 0.96]; }, (u, k) => mix('#e23a3c', '#8f1220', u * 0.8 + 0.2 * (Math.round(k * 90) % 2)).lerp(other.set('#fff0d0'), Math.abs(u - 0.5) < 0.1 && Math.round(k * 90) % 6 < 2 ? 0.8 : 0), f > 0), '#ffffff', 0.4, '#6a0c14', 0.14) });
    parts.push(gold(cord(Array.from({ length: 25 }, (_, i): V3 => { const a = PI + (i / 24 - 0.5) * 3.75; return [Math.sin(a) * r1, y1, Math.cos(a) * r1 * 0.96]; }), 0.0125, 60, 6)));
  }
  // Turned-back wings with a crest.
  for (const s of [-1, 1]) {
    const m = (g: THREE.BufferGeometry) => place(g, [s * 0.745, -0.035, 0.30], [0.05, s * 0.55, s * -0.18]);
    for (const back of [0, PI]) parts.push({ ...paint(m(pad((a) => { const x = Math.sin(a), y = Math.cos(a); return [Math.sign(x) * Math.pow(Math.abs(x), 0.6) * 0.115 * (1 + 0.25 * y), Math.sign(y) * Math.pow(Math.abs(y), 0.6) * 0.155]; }, 0.030, (r) => mix('#c9262f', '#7d101c', r), 5, 40).rotateY(back)), '#ffffff', 0.3, '#6a0c14', 0.2) });
    parts.push(gold(m(cord(Array.from({ length: 24 }, (_, i): V3 => { const a = (i / 24) * TAU, x = Math.sin(a), y = Math.cos(a); return [Math.sign(x) * Math.pow(Math.abs(x), 0.6) * 0.115 * (1 + 0.25 * y), Math.sign(y) * Math.pow(Math.abs(y), 0.6) * 0.155, 0.008]; }), 0.0125, 60, 6, true))));
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; parts.push(gold(m(ball([Math.sin(a) * 0.036, Math.cos(a) * 0.036, 0.034], 0.021, [1, 1, 0.5], 9)))); }
  }
  // The moon: a blade with an edge, and a red stone in a flower of gold.
  const moonAt = (k: number, side: number, z: number): V3 => { const a = (k * 2 - 1) * 2.18, w = 0.085 * Math.pow(Math.cos((k * 2 - 1) * PI * 0.5), 0.75) + 0.002; const r = 0.42 + side * w; return [Math.sin(a) * r * 0.98, 0.44 - Math.cos(a) * r * 1.0 - (side > 0 ? 0 : 0), z + 0.10 * Math.abs(k * 2 - 1) ** 2]; };
  for (const f of [1, -1]) parts.push({ ...gold(sheet(4, 60, (u, k) => { const side = u * 2 - 1, p = moonAt(k, side, W + 0.045); p[2] += f * 0.016 * (1 - Math.abs(side)); return p; }, (u) => mix('#fff0b0', '#f2b838', Math.abs(u * 2 - 1)), f < 0), '#ffffff') });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; parts.push(gold(ball([Math.sin(a) * 0.064, 0.045 + Math.cos(a) * 0.064, W + 0.060], 0.028, [1, 1, 0.6], 9), '#ffd96a')); }
  parts.push(paint(ball([0, 0.045, W + 0.066], 0.054, [1, 1, 0.65], 18), '#e01f33', 0.08, '#c00c20', 0.5));
  return parts;
}
/** A mushroom of the autumn woods: gills below, raised spots, moss, and a snail that travels for free. */
function mushroom(): Part[] {
  const W = 0.90, H = 0.60, parts: Part[] = [];
  const curl = (t: number) => (t < 0.16 ? -0.05 * (1 - t / 0.16) ** 2 : 0) + 0.02 * Math.sin(t * 9);
  const at = (a: number, t: number, out = 0) => onDome(W, H, a, t, curl(t) + out + 0.012 * Math.sin(a * 3 + 1) * (1 - t));
  parts.push(paint(sheet(28, 72, (u, k) => at(k * TAU, u), (u, k) => mix('#a50f1c', '#f0483a', 0.2 + 0.85 * u).multiplyScalar(0.96 + 0.04 * Math.sin(k * 90))), '#ffffff', 0.24, '#8a0c14', 0.16));
  parts[0]!.geometry.setIndex(Array.from(parts[0]!.geometry.index!.array).reverse());
  parts[0]!.geometry.attributes.normal!.applyMatrix4(new THREE.Matrix4().makeScale(-1, -1, -1));
  // Gills.
  parts.push(paint(sheet(3, 160, (u, k) => { const a = k * TAU, r = lerp(W * 0.945, 0.50, u), g = Math.round(k * 160) % 2 ? 0.022 : -0.012; return [Math.sin(a) * r, 0.008 + 0.075 * Math.sin(u * PI * 0.5) + g * Math.sin(PI * Math.min(1, u + 0.15)), Math.cos(a) * r]; }, (_, k) => mix('#fff2dc', '#d3ae86', Math.round(k * 160) % 2 ? 0 : 0.9), true), '#ffffff', 0.8, '#8a6a4a', 0.12));
  parts.push(paint(new THREE.TorusGeometry(W * 0.948, 0.016, 8, 72).rotateX(PI / 2).translate(0, 0.004, 0), '#ffe6d0', 0.6));
  for (const [a, t, r] of [[0.15, 0.30, 0.105], [0.75, 0.16, 0.070], [0.62, 0.52, 0.080], [1.35, 0.34, 0.095], [2.05, 0.20, 0.080], [2.15, 0.56, 0.085], [2.9, 0.33, 0.105], [3.6, 0.17, 0.070], [3.75, 0.55, 0.080], [4.4, 0.30, 0.095], [5.05, 0.15, 0.075], [5.15, 0.50, 0.090], [5.75, 0.28, 0.075], [0.0, 0.13, 0.045], [2.5, 0.12, 0.05], [4.75, 0.72, 0.05], [1.45, 0.70, 0.055]] as const)
    parts.push(paint(place(pad((b) => { const k = r * (1 + 0.10 * Math.sin(b * 3 + a * 5) + 0.05 * Math.sin(b * 5)); return [Math.sin(b) * k, Math.cos(b) * k]; }, r * 0.42, (q) => mix('#fffaf0', '#e3cfb8', q * q), 4, 20), at(a, t, 0.002), [-(t * PI) / 2 * 0.86, a, 0]), '#ffffff', 0.75, '#8a7a6a', 0.10));
  // Moss, two leaves of maple, the snail.
  for (let i = 0; i < 12; i++) { const a = 2.45 + Math.sin(i * 2.1) * 0.22, t = 0.72 + Math.cos(i * 1.7) * 0.09; parts.push(paint(ball(at(a, t, 0.01), 0.038 + 0.012 * (i % 3), [1, 0.8, 1], 7), i % 2 ? '#7cae3e' : '#5f8f30', 0.95)); }
  const snail: Part[] = [];
  snail.push(paint(cord([[-0.20, 0.016, 0], [-0.10, 0.030, 0], [0.04, 0.034, 0], [0.13, 0.055, 0], [0.165, 0.13, 0], [0.185, 0.165, 0]], (t) => 0.014 + 0.032 * Math.sin(PI * Math.min(1, t * 0.86 + 0.06)), 26, 12), '#f3d9ae', 0.35, '#a07040', 0.12));
  snail.push(paint(cord(Array.from({ length: 34 }, (_, i): V3 => { const u = i / 33, a = u * TAU * 2.6 + 2.2, r = 0.098 * (1 - u) + 0.006; return [-0.035 + Math.cos(a) * r, 0.140 + Math.sin(a) * r, 0.004 + u * 0.040]; }), (t) => 0.046 * (1 - t) + 0.012, 80, 12, false, (t) => mix('#c8662e', '#ffd99a', 0.5 + 0.5 * Math.sin(t * 60)).multiplyScalar(0.95)), '#ffffff', 0.25, '#7a3410', 0.12));
  snail.push(paint(ball([-0.035, 0.14, 0], 0.095, [1, 1, 0.38], 16), '#b8592a', 0.3));
  for (const z of [-0.026, 0.026]) snail.push(paint(cord([[0.185, 0.165, z * 0.5], [0.205, 0.215, z * 1.1], [0.215, 0.245, z * 1.4]], 0.0075, 6, 5), '#f3d9ae', 0.4), paint(ball([0.216, 0.250, z * 1.45], 0.017, [1, 1, 1], 10), '#1f1712', 0.1), paint(ball([0.226, 0.257, z * 1.45 + 0.008], 0.005, [1, 1, 1], 6), '#ffffff', 0.1, '#ffffff', 0.8));
  snail.push(paint(cord([[0.196, 0.142, 0.034], [0.208, 0.134, 0.020], [0.212, 0.133, 0], [0.208, 0.134, -0.02]], 0.004, 8, 5), '#7a4a2a', 0.5));
  parts.push(...moved(snail, at(0.42, 0.80, 0.0), [0.08, -0.35, -0.10], 1.15));
  return parts;
}
/** The rabbit children make with fresh snow: two leaves for ears, two red berries for eyes. */
function snowRabbit(): Part[] {
  const W = 0.715, H = 0.475, parts: Part[] = [];
  const lump = (t: number, a: number) => 0.012 * Math.sin(a * 5 + t * 9) * Math.cos(t * 7) + 0.006 * Math.sin(a * 17 + t * 31) + 0.05 * bump(a > PI ? a - TAU : a, 0.55) * bump(t - 0.28, 0.22);
  const at = (a: number, t: number, out = 0) => onDome(W, H, a, t, lump(t, a) + out);
  parts.push(paint(dome(W, H, 34, 84, (t, a) => mix('#bcd6f2', '#ffffff', 0.35 + 0.8 * t + 0.10 * Math.sin(a * 17 + t * 31)), lump), '#ffffff', 0.55, '#9fc4ee', 0.20), lining(W - 0.04, H - 0.04, '#7f9cc0'));
  // A rim of soft snow, with drops of ice.
  for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU, r = 0.066 + 0.018 * Math.sin(i * 2.7); parts.push(paint(ball([Math.sin(a) * (W + 0.005), 0.0 - 0.010 * Math.cos(i * 1.9), Math.cos(a) * (W + 0.005)], r, [1.15, 0.85, 1], 10), i % 2 ? '#ffffff' : '#eaf4ff', 0.6, '#9fc4ee', 0.18)); }
  for (let i = 0; i < 9; i++) { const a = PI + (i - 4) * 0.42, l = 0.07 + 0.05 * ((i * 7) % 3) / 2; parts.push(paint(cord([[Math.sin(a) * W, -0.03, Math.cos(a) * W], [Math.sin(a) * W * 1.01, -0.05 - l, Math.cos(a) * W * 1.01]], (t) => 0.020 * (1 - t) + 0.002, 6, 6), '#d8f0ff', 0.08, '#8fd0ff', 0.35)); }
  for (const s of [-1, 1]) {
    for (const [i, g] of leaf(0.62, 0.130, -0.30, '#1f7a3a', '#8fdc6a', 0.22).entries()) { void i; parts.push(paint(place(g, at(s * 0.80, 0.70, -0.01), [-0.22, s * 0.35, s * -0.34]), '#ffffff', 0.22, '#1f7a3a', 0.12)); }
    const e = at(s * 0.37, 0.345, 0.004);
    parts.push(paint(ball(e, 0.056, [1, 1, 0.9], 20), '#e01c2c', 0.08, '#b00c1c', 0.32), paint(ball([e[0] + 0.012, e[1] + 0.022, e[2] + 0.044], 0.013, [1, 1, 0.6], 8), '#ffffff', 0.1, '#ffffff', 0.9), paint(ball([e[0], e[1] - 0.052, e[2] + 0.012], 0.010, [1, 1, 1], 6), '#5a3a20', 0.8));
    parts.push(paint(place(pad((a) => [Math.sin(a) * 0.056, Math.cos(a) * 0.034], 0.010), at(s * 0.56, 0.205, 0.004), [-0.3, s * 0.56, 0]), '#ffb3c4', 0.7, '#ffb3c4', 0.15));
  }
  parts.push(paint(ball(at(0, 0.265, 0.004), 0.022, [1.25, 0.85, 0.7], 12), '#ff8fa8', 0.35));
  parts.push(paint(cord([[-0.085, 0.200], [-0.042, 0.178], [0, 0.205], [0.042, 0.178], [0.085, 0.200]].map(([a, t]) => at(a!, t!, 0.005)), 0.0075, 18, 6), '#7f90b0', 0.5));
  // The tail, a sprig of nandina with its berries, crystals of ice.
  for (let i = 0; i < 9; i++) { const d = i * 2.4, r = i ? 0.055 : 0, c = at(PI, 0.24, 0.05); parts.push(paint(ball([c[0] + Math.sin(d) * r, c[1] + Math.cos(d) * r, c[2] - (i ? 0 : 0.03)], 0.062, [1, 1, 1], 9), '#ffffff', 0.6, '#9fc4ee', 0.2)); }
  const root = at(1.55, 0.50, 0.01);
  for (let i = 0; i < 5; i++) for (const g of leaf(0.17, 0.036, 0.3, '#2f7a3a', i % 2 ? '#d8503a' : '#8fd068')) parts.push(paint(place(g, root, [0.2 - i * 0.12, 1.55, -1.5 + i * 0.72]), '#ffffff', 0.35));
  for (let i = 0; i < 8; i++) { const a = i * 2.4, r = 0.030 * Math.sqrt(i); parts.push(paint(ball([root[0] + 0.045 + 0.01 * (i % 2), root[1] + Math.cos(a) * r - 0.02, root[2] + Math.sin(a) * r], 0.027, [1, 1, 1], 10), i % 3 ? '#e01c2c' : '#ff5a4a', 0.1, '#b00c1c', 0.28)); }
  return parts;
}

/** Everything drawn in code for the head. `null`: not a hat of this file. */
export function hatParts(id: string | null | undefined, bald = false): Worn[] | null {
  const parts = drawnParts(id, bald);
  return parts && fitted(parts);
}
function drawnParts(id: string | null | undefined, bald: boolean): Worn[] | null {
  const won = PIT_MASKS[id ?? ''];
  if (won) return [...worn(won.make(), bald, won.side), ...tie('kitsune_mask', bald, won.cord)];
  switch (id) {
    case 'master_tengu': return tenguParts();
    case 'hachimaki': return hachimaki(bald);
    case 'kasa': return [...seated(id, kasa()), ...chin('#cf2b35')];
    case 'kitsune_mask': return [...worn(fox(), bald), ...tie(id, bald, '#c9202f')];
    case 'festival_mask': return [...worn(hyottoko(), bald, -1), ...tie(id, bald, '#2f63b8')];
    case 'path_matsuri_mask': return [...worn(partyFox(), bald), ...tie(id, bald, '#8a3fb0')];
    case 'cat_ears': return catEars(bald);
    case 'oni_horns': return oniHorns(bald);
    case 'halo': return halo();
    case 'isle_frog': return seated(id, frog());
    case 'isle_daruma': return seated(id, daruma());
    case 'isle_lantern': return seated(id, lanternHat());
    case 'isle_kabuto': return [...seated(id, kabuto()), ...chin('#f2ead8', 1.98, 0.66)];
    case 'path_sakura_hat': return sakuraCrown(bald);
    case 'path_momiji_mushroom': return seated(id, mushroom());
    case 'path_yuki_rabbit': return seated(id, snowRabbit());
    default: return null;
  }
}

/** Brush strokes of the paper charm, from thick to thin: x across (-1..1), y down (0..1), half width. */
const STROKES: readonly (readonly [number, number, number])[][] = [
  [[0.02, 0.25, 0.05], [-0.34, 0.33, 0.075], [-0.62, 0.36, 0.02]], [[0.02, 0.25, 0.05], [0.36, 0.325, 0.075], [0.64, 0.355, 0.03]],
  [[-0.32, 0.385, 0.05], [0.34, 0.375, 0.075]], [[0.02, 0.40, 0.07], [0.0, 0.50, 0.085], [-0.04, 0.57, 0.02]], [[-0.46, 0.455, 0.045], [0.44, 0.440, 0.08], [0.36, 0.505, 0.035]],
  // One long flourish, as who writes charms closes them.
  [[-0.40, 0.61, 0.05], [0.42, 0.60, 0.07], [-0.34, 0.675, 0.06], [0.38, 0.69, 0.065], [-0.24, 0.755, 0.055], [0.30, 0.775, 0.05], [0.02, 0.90, 0.012]],
];
/** Half the width and the height of the charm. */
const SLIP = [0.058, 0.30] as const;
/** How much ink there is in a point of the paper. */
function inked(x: number, y: number) {
  let ink = 0;
  for (const line of STROKES) for (let i = 1; i < line.length; i++) {
    const [ax, ay, aw] = line[i - 1]!, [bx, by, bw] = line[i]!, k = SLIP[1] / SLIP[0], dx = bx - ax, dy = (by - ay) * k;
    const t = clamp(((x - ax) * dx + (y - ay) * k * dy) / (dx * dx + dy * dy), 0, 1);
    ink = Math.max(ink, 1 - smoothstep(Math.hypot(x - ax - dx * t, (y - ay) * k - dy * t), lerp(aw, bw, t) * 1.1, lerp(aw, bw, t) * 1.1 + 0.11));
  }
  return ink;
}
/** The paper charm of who has just arrived: a slip of rice paper with a word in ink and a red seal, tied in the hair with a red cord. */
function newcomer(bald: boolean, hat: boolean): Worn[] {
  const [half, tall] = SLIP, a = -0.92, top = hat ? 1.965 : 2.035;
  const r = headAt(a, top) + (bald ? 0.012 : HAIR + 0.026), at: V3 = [Math.sin(a) * r, top, Z + Math.cos(a) * r];
  /** The head under it gets wider before it gets narrower: the paper lies on it, then falls straight. */
  const wider = Array.from({ length: 73 }, (_, i) => headAt(a, top - (i / 72) * tall) - headAt(a, top)).map((_, i, all) => Math.max(...all.slice(0, i + 1)));
  // It hangs straight, bends a little to follow the cheek and curls out at the end.
  const paper = (side: number) => sheet(side > 0 ? 72 : 24, side > 0 ? 24 : 2, (u, v, row) => {
    const x = (v - 0.5) * 2, bow = wider[side > 0 ? row : row * 3]! - 0.010 * x * x + 0.040 * u * u * u + 0.004 * Math.sin(u * 7 + x) + 0.003;
    return [x * half * (1 - 0.02 * Math.sin(u * 9)), -u * tall, bow + side * 0.0016];
  }, (u, v) => {
    const x = (v - 0.5) * 2, seal = Math.hypot(x, (u - 0.135) * tall / half), fibre = 0.05 * Math.sin(x * 23 + u * 61) * Math.sin(u * 37 - x * 9);
    const c = mix('#efe0ba', '#fffaf0', 0.55 + fibre * 2 - 0.35 * bump(1 - Math.abs(x), 0.10) - 0.3 * bump(u - 1, 0.05));
    if (side < 0) return c.clone();
    const ring = 1 - smoothstep(Math.abs(seal - 0.52), 0.07, 0.15), dot = 1 - smoothstep(Math.min(seal, Math.abs(seal - 0.2) + 0.1), 0.16, 0.26);
    return c.clone().lerp(new THREE.Color('#c62a22'), Math.max(ring, dot) * 0.95).lerp(new THREE.Color('#1c1822'), inked(x, u) * 0.94);
  }, side < 0);
  const tied = [cord([[-0.020, 0.012, -0.012], [0, 0.002, 0.012], [0.020, 0.012, -0.012]], 0.0085, 10, 8), ball([0, 0.004, 0.014], 0.0135, [1, 0.9, 0.8], 12),
    ...[-1, 1].map((s) => cord([[0, 0.004, 0.012], [s * 0.034, 0.030, 0.020], [s * 0.056, 0.010, 0.016], [s * 0.030, -0.008, 0.018], [0, 0.002, 0.014]], 0.0062, 18, 7)),
    ...[-1, 1].map((s) => cord([[0, 0.002, 0.016], [s * 0.018, -0.030, 0.024], [s * 0.026, -0.074, 0.018]], (t) => 0.0062 + 0.004 * bump(t - 1, 0.12), 12, 7))];
  const parts = [paint(paper(1), '#ffffff', 0.86, '#fff2d0', 0.07), paint(paper(-1), '#ffffff', 0.9), ...tied.map((g) => paint(place(g, [0, 0.016, 0]), '#d3242c', 0.5))];
  return moved(parts, at, [-0.05, a, 0.05]);
}

/** What a spirit wears on the head or holds, drawn in code in the space of its body. */
export const wornParts = (agent: AgentView): Worn[] => [
  ...(agent.level === 0 ? newcomer(agent.look.hair === 'bald', (agent.head ?? '') in SEATS) : []),
  ...(hatParts(agent.head, agent.look.hair === 'bald') ?? []),
  ...(heldParts(agent.accessory) ?? []),
];

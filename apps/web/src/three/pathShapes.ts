import * as THREE from 'three';
import { seeded } from '@towncoded/shared';
// `isleShapes` looks these tables up when a model is asked for, and these only use its tools inside functions: the two
// files may import each other in any order.
import { PI, TAU, ball, box as soft, cheeks, deep, gold, hood, lump, pipe, plate, ring, rod, turned, type Bit, type V3 } from './isleShapes';

/**
 * The twelve prizes of the season path (three for each season), modelled in code like the ones of the token shop: a
 * hat in the space of the detailed spirit, and decorations that stand on y = 0 inside about one tile.
 */

/** Rounded edges only where they can be seen: thin slats are plain boxes, 12 faces instead of 300. */
const box = (w: number, h: number, d: number, r?: number) => (Math.min(w, h, d) < 0.06 ? new THREE.BoxGeometry(w, h, d) : soft(w, h, d, r));

/** A cut-out with few faces: there are dozens of petals and leaves in one model. */
const thin = (draw: (s: THREE.Shape) => void, depth: number, bevel = 0) => {
  const s = new THREE.Shape();
  draw(s);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 3 }).translate(0, 0, -depth / 2);
};

/** A flower with five notched petals, looking along z. */
const blossom = (at: V3, r: number, turn: V3 = [0, 0, 0], c = '#ffc4d8', low = '#ff8fb3'): Bit[] => {
  const face = new THREE.Euler(...(turn as [number, number, number]));
  const out = (x: number, y: number, z: number): V3 => {
    const v = new THREE.Vector3(x, y, z).applyEuler(face);
    return [at[0] + v.x, at[1] + v.y, at[2] + v.z];
  };
  return [
    { g: thin((s) => {
      for (let i = 0; i < 5; i++) {
        const t = (i / 5) * TAU, p = (k: number, d: number): [number, number] => [Math.sin(t + d) * r * k, Math.cos(t + d) * r * k];
        if (!i) s.moveTo(...p(0.36, -0.63));
        s.bezierCurveTo(...p(0.95, -0.62), ...p(1.12, -0.3), ...p(1, -0.13));
        s.lineTo(...p(0.84, 0));
        s.lineTo(...p(1, 0.13));
        s.bezierCurveTo(...p(1.12, 0.3), ...p(0.95, 0.62), ...p(0.36, 0.63));
      }
    }, r * 0.14, r * 0.05), c, low, at, turn, glow: 0.08 },
    { g: ball(r * 0.24, 8, 5), c: '#ff6f9c', at: out(0, 0, r * 0.1), size: [1, 1, 0.8] },
    ...[0, 1, 2, 3, 4].map((i): Bit => ({ g: ball(r * 0.075, 4, 3), c: '#ffe07a', glow: 0.4, at: out(Math.sin(i * 1.257 + 0.6) * r * 0.36, Math.cos(i * 1.257 + 0.6) * r * 0.36, r * 0.16) })),
  ];
};

/** A maple leaf with seven points, looking along z. */
const mapleLeaf = (r: number) => thin((s) => {
  const tips = [0, 0.8, 1.55, 2.25];
  const reach = [1, 0.94, 0.78, 0.45];
  const pts: [number, number][] = [];
  for (const [side, order] of [[1, [0, 1, 2, 3]], [-1, [3, 2, 1]]] as const)
    for (const i of order) {
      const t = tips[i]! * side;
      pts.push([Math.sin(t) * r * reach[i]!, Math.cos(t) * r * reach[i]!]);
      const next = side > 0 ? (tips[i]! + (tips[i + 1] ?? PI)) / 2 : (tips[i]! + tips[i - 1]!) / 2;
      pts.push([Math.sin(next * side) * r * 0.36, Math.cos(next * side) * r * 0.36]);
    }
  pts.forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p)));
  s.closePath();
}, r * 0.12);

/** A round paper lantern with its two dark caps, hanging from its top. */
const lamp = (at: V3, r: number, c = '#ff6f5a', low = '#e8423f'): Bit[] => [
  { g: ball(r, 14, 10), c, low, glow: 0.7, at, size: [1, 1.12, 1] },
  ...[-0.5, 0, 0.5].map((k): Bit => ({ g: ring(r * Math.sqrt(1 - k * k) * 1.005, r * 0.035, TAU, 16), c: '#8f2a2c', at: [at[0], at[1] + k * r * 1.12, at[2]], turn: [PI / 2, 0, 0] })),
  ...[-1, 1].map((s): Bit => ({ g: rod(r * 0.45, r * 0.45, r * 0.2, 14), c: '#33262c', at: [at[0], at[1] + s * r * 1.1, at[2]] })),
];

const cup = (at: V3, c = '#8fbfae'): Bit[] => [
  { g: turned([[0.045, 0], [0.06, 0.02], [0.062, 0.09], [0.054, 0.09], [0.05, 0.03], [0, 0.03]], 16), c, low: '#5f9484', at },
  { g: rod(0.05, 0.05, 0.008, 14), c: '#b9cf6a', at: [at[0], at[1] + 0.074, at[2]] },
];

export const pathHats: Record<string, () => Bit[]> = {
  // A wreath of cherry flowers on a braided branch, two ribbons behind.
  path_sakura_hat: () => {
    const n = 11, y = 2.16, tilt = -0.2;
    const on = (t: number, r: number, up = 0): V3 => [Math.sin(t) * r, y + up - Math.cos(t) * r * Math.sin(tilt) * 0.9, Math.cos(t) * r - 0.05];
    return [
      ...[0, PI].map((k): Bit => ({ g: pipe(Array.from({ length: 25 }, (_, i): V3 => {
        const t = (i / 24) * TAU;
        return on(t, 0.665 + Math.sin(t * 6 + k) * 0.025, Math.cos(t * 6 + k) * 0.03);
      }), 0.032, 7), c: k ? '#8a5a44' : '#6f4636', low: '#5c382c' })),
      ...Array.from({ length: n }, (_, i): Bit[] => {
        const t = (i / n) * TAU, front = Math.cos(t) > 0.2;
        return blossom(on(t, 0.71, 0.02), i ? (i % 2 ? 0.145 : 0.17) : 0.215, [-0.22 * Math.cos(t), t, i * 0.7], i % 3 === 1 ? '#fff0f5' : '#ffc4d8', i % 3 === 1 ? '#ffbcd2' : front ? '#ff86ad' : '#ff9dbd');
      }).flat(),
      ...Array.from({ length: n }, (_, i): Bit[] => {
        const t = ((i + 0.5) / n) * TAU;
        return [
          { g: ball(0.05, 10, 8), c: '#ff9dbd', low: '#e85c88', at: on(t, 0.72, i % 2 ? 0.11 : -0.09), size: [0.85, 1.2, 0.85] },
          { g: plate((s) => {
            s.moveTo(0, -0.09);
            s.quadraticCurveTo(0.065, 0, 0, 0.11);
            s.quadraticCurveTo(-0.065, 0, 0, -0.09);
          }, 0.012, 0.004), c: '#a5d077', low: '#6aa552', at: on(t, 0.71, i % 2 ? -0.09 : 0.1), turn: [0, t, i % 2 ? 0.8 : -0.8] },
        ];
      }).flat(),
      ...[-1, 1].map((s): Bit => ({ g: pipe([[s * 0.06, y - 0.12, -0.74], [s * 0.2, y - 0.34, -0.8], [s * 0.15, y - 0.6, -0.76], [s * 0.27, y - 0.84, -0.82]], 0.032, 6), c: '#ff86ad', low: '#ffd3e0', size: [1, 1, 1] })),
    ];
  },

  // A white fox mask worn on the side of the head, as at the summer festivals, tied with a red cord.
  path_matsuri_mask: () => {
    const local: Bit[] = [
      { g: ball(0.42, 28, 20), c: '#fffaf0', low: '#f1ddc6', at: [0, 0, 0], size: [0.95, 0.98, 0.42] },
      { g: ball(0.2, 20, 14), c: '#fffdf8', low: '#f0dcc6', at: [0, -0.15, 0.15], size: [0.92, 0.7, 1.05] },
      { g: ball(0.05, 12, 9), c: '#2b1d22', at: [0, -0.1, 0.355], size: [1.15, 0.8, 0.7] },
      { g: ring(0.075, 0.011, PI, 14), c: '#2b1d22', at: [0, -0.175, 0.325], turn: [0.45, 0, PI] },
      { g: plate((s) => {
        s.moveTo(0, 0.15);
        s.quadraticCurveTo(0.055, 0.03, 0, -0.09);
        s.quadraticCurveTo(-0.055, 0.03, 0, 0.15);
      }, 0.012, 0.003), c: '#e2453d', at: [0, 0.24, 0.155], turn: [-0.5, 0, 0] },
      ...[-1, 1].flatMap((s): Bit[] => [
        { g: new THREE.ConeGeometry(0.15, 0.36, 4), c: '#fffaf0', low: '#f4e4d2', at: [s * 0.25, 0.46, 0], turn: [0, PI / 4, -s * 0.2], size: [1, 1, 0.55] },
        { g: new THREE.ConeGeometry(0.085, 0.24, 4), c: '#e2453d', low: '#ff8a76', at: [s * 0.248, 0.44, 0.05], turn: [0, PI / 4, -s * 0.2], size: [1, 1, 0.45] },
        // Long closed eyes, with the red line of the festival fox.
        { g: pipe([[s * 0.07, 0.03, 0.172], [s * 0.15, 0.085, 0.165], [s * 0.255, 0.125, 0.125]], 0.021, 7), c: '#2b1d22' },
        { g: pipe([[s * 0.09, 0.09, 0.18], [s * 0.18, 0.15, 0.155], [s * 0.29, 0.185, 0.1]], 0.013, 6), c: '#e2453d' },
        ...[0, 1, 2].map((i): Bit => ({ g: pipe([[s * 0.19, -0.1 - i * 0.055, 0.17 - i * 0.012], [s * 0.3, -0.07 - i * 0.075, 0.115]], 0.0115, 6), c: '#e2453d' })),
        { g: ball(0.032, 10, 8), c: gold, glow: 0.2, at: [s * 0.375, 0.03, 0.03] },
      ]),
    ];
    const place = new THREE.Matrix4().compose(new THREE.Vector3(0.5, 2.24, 0.3), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.42, 0.86, -0.1, 'YXZ')), new THREE.Vector3(1, 1, 1));
    return [
      // The pieces of the mask turned all together.
      ...local.map(({ at = [0, 0, 0], turn = [0, 0, 0], size = 1, ...bit }): Bit => {
        const own = new THREE.Matrix4().compose(
          new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(turn as [number, number, number]))),
          typeof size === 'number' ? new THREE.Vector3().setScalar(size) : new THREE.Vector3(...size),
        );
        return { ...bit, g: bit.g.clone().applyMatrix4(own.premultiply(place)) };
      }),
      { g: ring(0.655, 0.024, TAU, 46), c: '#e2453d', low: '#b3303a', at: [0, 2.06, -0.05], turn: [PI / 2 - 0.12, 0.12, 0] },
      { g: ball(0.055, 12, 9), c: '#e2453d', at: [-0.63, 2.0, -0.16] },
      ...[-1, 1].flatMap((s): Bit[] => [
        { g: ring(0.075, 0.021, TAU, 16), c: '#e2453d', at: [-0.68, 2.03 + s * 0.02, -0.16 + s * 0.085], turn: [s * 0.5, PI / 2, 0], size: [1, 0.7, 1] },
        { g: pipe([[-0.65, 1.97, -0.16], [-0.71, 1.82, -0.16 + s * 0.06], [-0.69, 1.66, -0.16 + s * 0.05]], 0.02, 6), c: '#e2453d' },
        { g: ball(0.036, 10, 8), c: gold, glow: 0.15, at: [-0.69, 1.63, -0.16 + s * 0.05] },
      ]),
    ];
  },

  // A big red mushroom cap with a small snail on it.
  path_momiji_mushroom: () => {
    const cap: [number, number][] = [[0.5, 2.1], [0.82, 2.06], [0.93, 2.15], [0.86, 2.42], [0.6, 2.72], [0.28, 2.86], [0, 2.89]];
    const skin = (t: number, k: number): V3 => {
      const [y, r] = ([[2.3, 0.915], [2.52, 0.79], [2.72, 0.6], [2.84, 0.33]] as const)[k]!;
      return [Math.sin(t) * r, y, Math.cos(t) * r - 0.03];
    };
    return [
      { g: turned(cap, 44), c: '#e8493c', low: '#b52b30', at: [0, 0, -0.03] },
      { g: turned([[0.5, 2.09], [0.86, 2.085]], 44, false), c: '#fff0d6', low: '#fff0d6', at: [0, 0, -0.03] },
      { g: ring(0.6, 0.055, TAU, 40), c: '#fff3dd', low: '#e8d0ab', at: [0, 2.1, -0.03], turn: [PI / 2, 0, 0] },
      ...Array.from({ length: 30 }, (_, i): Bit => {
        const t = (i / 30) * TAU;
        return { g: box(0.018, 0.03, 0.26, 0.006), c: '#e3c79c', at: [Math.sin(t) * 0.73, 2.072, Math.cos(t) * 0.73 - 0.03], turn: [0, t, 0] };
      }),
      ...([[0.15, 0, 0.15], [1.35, 0, 0.12], [2.6, 0, 0.14], [3.9, 0, 0.13], [5.1, 0, 0.12], [0.78, 1, 0.13], [2.05, 1, 0.15], [3.3, 1, 0.12], [4.5, 1, 0.14], [5.72, 1, 0.14], [0.2, 2, 0.12], [2.7, 2, 0.12], [4.3, 3, 0.11]] as const).map(([t, k, r]): Bit => {
        const at = skin(t, k);
        const n = new THREE.Vector3(at[0], [0.12, 0.42, 0.75, 1.2][k]! * 0.8, at[2] + 0.03).normalize();
        const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n));
        return { g: ball(r, 14, 10), c: '#fffaf0', low: '#f3e3cc', at, turn: [e.x, e.y, e.z], size: [1, 1, 0.3] };
      }),
      // The snail, seen from its side as it climbs over.
      { g: pipe([[-0.02, 2.9, 0.16], [0.12, 2.9, 0.2], [0.27, 2.87, 0.23], [0.36, 2.9, 0.25], [0.39, 2.99, 0.26]], 0.05, 9), c: '#ffe3b8', low: '#e6bd86' },
      { g: ball(0.062, 14, 10), c: '#ffe3b8', low: '#f0cd9a', at: [0.395, 3.0, 0.262] },
      { g: ball(0.165, 20, 14), c: '#e0934f', low: '#a85a2f', at: [0.13, 3.05, 0.2], turn: [0, -0.15, 0], size: [1, 1, 0.62] },
      ...[0.125, 0.08, 0.036].map((r, i): Bit => ({ g: ring(r, 0.024, TAU, 24), c: '#8f4a28', at: [0.13, 3.05, 0.247 + i * 0.022], turn: [0, -0.15, 0] })),
      ...[-1, 1].flatMap((s): Bit[] => [
        { g: pipe([[0.4, 3.04, 0.262 + s * 0.025], [0.44, 3.14, 0.262 + s * 0.055]], 0.011, 5), c: '#e6bd86' },
        { g: ball(0.023, 8, 6), c: '#3a2430', at: [0.445, 3.155, 0.262 + s * 0.058] },
      ]),
    ];
  },

  // A snow rabbit, as children make them: a white dome, leaves for ears, red berries for eyes.
  path_yuki_rabbit: () => [
    { g: hood(0.735, PI * 0.5), c: '#ffffff', low: '#cfe2f5', at: [0, 2.0, -0.07], turn: [-0.26, 0, 0], size: [1, 1.02, 1.06] },
    ...Array.from({ length: 18 }, (_, i): Bit => {
      const t = (i / 18) * TAU;
      return { g: ball(0.105 + (i % 3) * 0.012, 12, 9), c: '#ffffff', low: '#d3e5f6', at: [Math.sin(t) * 0.72, 2.0 + Math.cos(t) * 0.19, Math.cos(t) * 0.745 - 0.07] };
    }),
    ...[-1, 1].flatMap((s): Bit[] => {
      const leaf = (w: number, h: number) => plate((p) => {
        p.moveTo(0, 0);
        p.bezierCurveTo(w, h * 0.22, w * 0.85, h * 0.72, 0, h);
        p.bezierCurveTo(-w * 0.85, h * 0.72, -w, h * 0.22, 0, 0);
      }, 0.028, 0.014);
      return [
        { g: leaf(0.19, 0.68), c: '#7cbf63', low: '#3f8a4a', at: [s * 0.22, 2.62, 0.05], turn: [-0.32, s * 0.25, -s * 0.24] },
        { g: pipe([[0, 0.03, 0.03], [0, 0.32, 0.034], [0, 0.61, 0.03]], 0.013, 5), c: '#c7e8a4', at: [s * 0.22, 2.62, 0.05], turn: [-0.32, s * 0.25, -s * 0.24] },
        { g: ball(0.088, 16, 12), c: '#ee3f45', low: '#b8232f', at: [s * 0.27, 2.42, 0.5] },
        { g: ball(0.026, 8, 6), c: '#ffffff', glow: 0.9, at: [s * 0.27 + 0.03, 2.455, 0.575] },
      ];
    }),
    ...cheeks(0.4, 2.29, 0.545, 0.07),
    { g: ball(0.032, 10, 8), c: '#ff8b99', at: [0, 2.335, 0.655], size: [1.3, 0.8, 0.7] },
    { g: ball(0.15, 16, 12), c: '#ffffff', low: '#d3e5f6', at: [0, 2.14, -0.85] },
  ],
};

export const pathDecor: Record<string, () => Bit[]> = {
  // A cloth under the cherries: lunch boxes, three-colour dango, tea and petals.
  path_sakura_picnic: () => {
    const random = seeded('hanami');
    const dango = (at: V3, lean: number): Bit[] => [
      { g: rod(0.011, 0.011, 0.42, 6), c: '#d9b37a', at: [at[0], at[1] + 0.17, at[2]], turn: [0, 0, lean] },
      ...['#a5d077', '#fffaf0', '#ff9dbd'].map((c, i): Bit => ({ g: ball(0.062, 14, 10), c, at: [at[0] - Math.sin(lean) * (0.02 + i * 0.112), at[1] + 0.17 + Math.cos(lean) * (0.0 + i * 0.112), at[2]], size: [1, 0.94, 1] })),
    ];
    return [
      { g: box(1.3, 0.035, 1.0, 0.012), c: '#e4576a', low: '#c03f56', at: [0, 0.03, 0] },
      ...[-0.42, -0.14, 0.14, 0.42].map((x): Bit => ({ g: box(0.1, 0.006, 0.99, 0.002), c: '#fff3ea', at: [x * 1.12, 0.05, 0] })),
      ...[-0.3, 0, 0.3].map((z): Bit => ({ g: box(1.29, 0.006, 0.07, 0.002), c: '#ffc9d2', at: [0, 0.053, z] })),
      // The three-tier lunch box, its lid leaning on it.
      ...[0, 1, 2].flatMap((i): Bit[] => [
        { g: box(0.36, 0.115, 0.36, 0.02), c: i % 2 ? '#3a2430' : '#8f2433', low: i % 2 ? '#291922' : '#6d1a28', at: [-0.36, 0.115 + i * 0.118, -0.2], turn: [0, 0.2, 0] },
        { g: box(0.366, 0.018, 0.366, 0.006), c: gold, low: deep, glow: 0.1, at: [-0.36, 0.168 + i * 0.118, -0.2], turn: [0, 0.2, 0] },
      ]),
      ...([[-0.1, -0.09, '#fffaf0'], [0.09, -0.09, '#ffab6b'], [-0.1, 0.08, '#a5d077'], [0.09, 0.08, '#fffaf0'], [0, 0, '#ff7f8f']] as const).map(([x, z, c], i): Bit => ({ g: ball(0.078, 14, 10), c, at: [-0.36 + x, 0.425 + (i === 4 ? 0.035 : 0), -0.2 + z], size: [1, 0.75, 1] })),
      { g: box(0.37, 0.035, 0.37, 0.012), c: '#8f2433', low: '#6d1a28', at: [-0.1, 0.2, -0.25], turn: [0.1, 0.2, -1.2] },
      // Dango in a cup, two rice balls on a plate.
      { g: turned([[0.08, 0.05], [0.1, 0.08], [0.095, 0.2], [0.08, 0.2], [0.075, 0.08], [0, 0.08]], 18), c: '#6fa8c4', low: '#447f9d', at: [0.4, 0, -0.24] },
      ...dango([0.37, 0.2, -0.24], 0.3),
      ...dango([0.41, 0.22, -0.21], -0.08),
      ...dango([0.45, 0.19, -0.26], -0.42),
      { g: turned([[0, 0.055], [0.15, 0.06], [0.21, 0.085], [0.2, 0.095], [0.14, 0.075], [0, 0.07]], 26), c: '#fffaf0', low: '#d8e4ea', at: [0.12, 0, 0.2] },
      ...[-1, 1].flatMap((s): Bit[] => [
        { g: plate((p) => {
          p.moveTo(-0.075, 0);
          p.quadraticCurveTo(-0.13, 0, -0.1, 0.06);
          p.lineTo(-0.035, 0.165);
          p.quadraticCurveTo(0, 0.21, 0.035, 0.165);
          p.lineTo(0.1, 0.06);
          p.quadraticCurveTo(0.13, 0, 0.075, 0);
          p.closePath();
        }, 0.07, 0.02), c: '#ffffff', low: '#f0ece2', at: [0.12 + s * 0.09, 0.095, 0.2 + s * 0.03], turn: [-0.12, s * 0.35, 0] },
        { g: box(0.08, 0.085, 0.118, 0.008), c: '#2f4a3c', at: [0.12 + s * 0.09, 0.115, 0.2 + s * 0.03], turn: [-0.12, s * 0.35, 0] },
      ]),
      // The teapot and its cups.
      { g: turned([[0.08, 0.05], [0.14, 0.09], [0.15, 0.17], [0.09, 0.24], [0, 0.25]], 24), c: '#4b8a78', low: '#2f6256', at: [-0.38, 0, 0.27] },
      { g: ball(0.028, 10, 8), c: gold, glow: 0.1, at: [-0.38, 0.265, 0.27] },
      { g: pipe([[-0.26, 0.13, 0.27], [-0.19, 0.17, 0.27], [-0.16, 0.24, 0.27]], 0.026, 8), c: '#4b8a78', low: '#2f6256' },
      { g: ring(0.11, 0.013, PI, 18), c: '#c9a063', at: [-0.38, 0.235, 0.27] },
      ...cup([-0.12, 0.05, 0.37]),
      ...cup([0.44, 0.05, 0.34], '#ffb7cf'),
      // A branch in flower lent over the corner, and the petals around.
      { g: pipe([[0.62, 0.02, -0.44], [0.6, 0.42, -0.42], [0.5, 0.78, -0.36], [0.24, 1.02, -0.3]], 0.034, 7), c: '#7a5040', low: '#5c382c' },
      { g: pipe([[0.55, 0.6, -0.4], [0.68, 0.84, -0.34], [0.66, 1.0, -0.28]], 0.021, 6), c: '#7a5040' },
      ...([[0.24, 1.02, -0.26, 0.12], [0.4, 0.96, -0.24, 0.135], [0.53, 0.83, -0.28, 0.12], [0.66, 1.02, -0.22, 0.13], [0.7, 0.85, -0.25, 0.1], [0.5, 1.04, -0.36, 0.11], [0.6, 0.62, -0.33, 0.1]] as const).flatMap(([x, y, z, r], i) => blossom([x, y, z], r, [-0.25 + (i % 3) * 0.2, (i % 2 ? 0.45 : -0.35), i], i % 2 ? '#fff0f5' : '#ffc4d8')),
      ...Array.from({ length: 20 }, (_, i): Bit => ({ g: ball(0.026 + random() * 0.012, 6, 4), c: i % 3 ? '#ffc4d8' : '#fff0f5', at: [random() * 1.4 - 0.7, 0.06, random() * 1.1 - 0.55], turn: [0, random() * 6, 0], size: [1, 0.22, 0.62] })),
    ];
  },

  // An old weeping cherry in full flower, with lit lanterns among its branches.
  path_sakura_tree: () => {
    const random = seeded('shidare');
    const falls = Array.from({ length: 21 }, (_, i) => {
      const inner = i % 3 === 2;
      const t = (i / 21) * TAU + random() * 0.2;
      const r = inner ? 0.36 : 0.56 + random() * 0.12, top = inner ? 1.72 : 1.55 + random() * 0.12, down = inner ? 0.5 : 0.62 + random() * 0.32;
      return { t, r, top, down, inner };
    });
    return [
      { g: lump(0.5, 'cherry-mound', 0.1), c: '#9ed072', low: '#5f9e4f', at: [0, 0.02, 0], size: [1.3, 0.3, 1.2] },
      { g: pipe([[0.02, 0.08, 0], [0.1, 0.38, 0.03], [-0.05, 0.75, 0], [0.04, 1.12, -0.03], [0, 1.5, 0]], 0.105, 10), c: '#80543f', low: '#54342a' },
      ...[0.4, 2.4, 4.4].map((t): Bit => ({ g: pipe([[0, 0.22, 0], [Math.sin(t) * 0.16, 0.12, Math.cos(t) * 0.16], [Math.sin(t) * 0.32, 0.08, Math.cos(t) * 0.32]], 0.05, 7), c: '#6b4334', low: '#54342a' })),
      ...[0.3, 1.5, 2.8, 4, 5.2].map((t): Bit => ({ g: pipe([[0, 1.05, 0], [Math.sin(t) * 0.22, 1.45, Math.cos(t) * 0.22], [Math.sin(t) * 0.5, 1.6, Math.cos(t) * 0.5]], 0.038, 7), c: '#80543f', low: '#6b4334' })),
      // The crown.
      ...([[0, 1.82, 0, 0.4], [0.32, 1.7, 0.12, 0.3], [-0.3, 1.72, 0.14, 0.31], [0.08, 1.7, -0.34, 0.31], [-0.18, 1.7, -0.26, 0.28], [0.06, 1.68, 0.36, 0.29]] as const).map(([x, y, z, r], i): Bit => ({ g: lump(r, `crown-${i}`, 0.2), c: i % 2 ? '#ffd3e2' : '#ffc0d6', low: '#ff8fb3', at: [x, y, z], size: [1.12, 0.72, 1.12], glow: 0.06 })),
      ...Array.from({ length: 26 }, (_, i): Bit[] => {
        // Spread evenly over the upper half of the crown.
        const k = (i + 0.5) / 26, t = i * 2.4, up = 0.12 + k * 0.84, w = Math.sqrt(1 - up * up);
        const x = Math.sin(t) * w * 0.64, z = Math.cos(t) * w * 0.64;
        return blossom([x, 1.66 + up * 0.48, z], 0.075 + random() * 0.025, [-Math.asin(up) * 0.9, t, i], i % 3 ? '#ffd9e6' : '#fff3f7', '#ff8fb3').slice(0, 2);
      }).flat(),
      // The long branches, each a string of flowers that gets thinner.
      ...falls.flatMap(({ t, r, top, down }, i): Bit[] => {
        const at = (k: number): V3 => {
          const d = r + Math.sin(k * PI * 0.6) * 0.1;
          return [Math.sin(t) * d, top - k * down, Math.cos(t) * d];
        };
        return [
          { g: pipe([at(0), at(0.35), at(0.7), at(1)], 0.012, 3), c: '#a9707c' },
          ...Array.from({ length: 7 }, (_, j): Bit => {
            const k = j / 6;
            return { g: lump(0.088 - k * 0.042, `fall-${(i + j) % 5}`, 0.24, j < 3 ? 1 : 0), c: (i + j) % 3 ? '#ffc4d8' : '#ffe6ee', low: '#ff93b6', at: at(k), size: [1, 1.15, 1], glow: 0.08 };
          }),
        ];
      }),
      ...([[0.44, 1.06, 0.42], [-0.5, 1.2, 0.3], [0.1, 0.86, 0.6], [-0.3, 1.0, -0.5], [0.55, 1.2, -0.25]] as const).flatMap(([x, y, z], i): Bit[] => [
        { g: rod(0.006, 0.006, 0.42, 5), c: '#33262c', at: [x, y + 0.3, z] },
        ...lamp([x, y, z], i === 2 ? 0.105 : 0.09, i % 2 ? '#ffd08a' : '#ff8d9d', i % 2 ? '#ff9f4a' : '#f0506e'),
      ]),
      ...Array.from({ length: 24 }, (_, i): Bit => {
        const t = random() * TAU, d = 0.25 + random() * 0.4;
        return { g: ball(0.03, 6, 4), c: i % 3 ? '#ffc4d8' : '#fff0f5', at: [Math.sin(t) * d, 0.17 - d * d * 0.24, Math.cos(t) * d], turn: [0, t, 0], size: [1, 0.3, 0.65] };
      }),
    ];
  },

  // Goldfish scooping: a blue tub under a striped awning.
  path_matsuri_goldfish: () => {
    const fish = (at: V3, turn: number, c = '#ff5a3c', low = '#ff9a4a'): Bit[] => {
      const p = (x: number, y: number, z: number): V3 => [at[0] + x * Math.cos(turn) + z * Math.sin(turn), at[1] + y, at[2] - x * Math.sin(turn) + z * Math.cos(turn)];
      return [
        { g: ball(0.07, 14, 10), c, low, glow: 0.12, at: p(0, 0, 0), turn: [0, turn, 0], size: [0.72, 0.62, 1.2] },
        ...[-1, 1].map((s): Bit => ({ g: ball(0.05, 10, 7), c: '#ff9a6a', low: c, glow: 0.12, at: p(s * 0.032, 0.012, -0.115), turn: [0, turn + s * 0.5, 0], size: [0.5, 0.3, 1.1] })),
        ...[-1, 1].map((s): Bit => ({ g: ball(0.012, 7, 5), c: '#26202b', at: p(s * 0.038, 0.025, 0.05) })),
      ];
    };
    return [
      { g: box(1.16, 0.3, 0.76, 0.05), c: '#4a9fd8', low: '#2f74ad', at: [0, 0.19, 0.06] },
      { g: box(1.24, 0.07, 0.84, 0.03), c: '#f6fbff', low: '#cfe0ee', at: [0, 0.35, 0.06] },
      { g: box(1.06, 0.02, 0.66, 0.008), c: '#9ce6f5', low: '#5fc4e6', glow: 0.28, at: [0, 0.385, 0.06] },
      ...[-0.36, 0, 0.36].map((x): Bit => ({ g: ring(0.09, 0.02, PI, 16), c: '#f6fbff', at: [x, 0.17, 0.445], turn: [0, 0, 0] })),
      ...fish([-0.32, 0.405, 0.16], 0.7),
      ...fish([0.02, 0.405, 0.22], -1.1, '#ffffff', '#ffb09a'),
      ...fish([0.3, 0.405, 0.08], 2.5),
      ...fish([-0.1, 0.405, -0.08], 1.9, '#ff7a3c'),
      ...fish([0.36, 0.405, 0.28], -0.4, '#332a3a', '#5a4a62'),
      ...[[-0.2, 0.3], [0.17, -0.1], [-0.42, -0.04]].map(([x, z]): Bit => ({ g: ring(0.07, 0.006, TAU, 20), c: '#e9fbff', glow: 0.5, at: [x!, 0.398, z!], turn: [PI / 2, 0, 0] })),
      // The paper scoop on the edge and the little bag with a fish that was won.
      { g: ring(0.1, 0.014, TAU, 24), c: '#ff8fae', at: [-0.42, 0.42, 0.42], turn: [PI / 2 - 0.25, 0, 0] },
      { g: rod(0.094, 0.094, 0.006, 20), c: '#ffffff', glow: 0.1, at: [-0.42, 0.42, 0.42], turn: [-0.25, 0, 0] },
      { g: rod(0.013, 0.013, 0.2, 7), c: '#ff8fae', at: [-0.42, 0.37, 0.61], turn: [PI / 2 - 0.25, 0, 0] },
      // Posts, the striped awning with its waves, the lanterns.
      ...[[-0.56, -0.32], [0.56, -0.32], [-0.56, 0.4], [0.56, 0.4]].map(([x, z]): Bit => ({ g: rod(0.027, 0.03, z! < 0 ? 1.42 : 1.2, 9), c: '#a9744a', low: '#855634', at: [x!, z! < 0 ? 0.71 : 0.6, z!] })),
      ...Array.from({ length: 9 }, (_, i): Bit[] => {
        const c = i % 2 ? '#fff6e6' : '#e9473c', x = (i - 4) * 0.147;
        return [
          { g: box(0.149, 0.035, 0.98, 0.006), c, low: i % 2 ? '#eddcc3' : '#c2323a', at: [x, 1.36, 0.05], turn: [0.27, 0, 0] },
          { g: plate((s) => {
            s.moveTo(-0.073, 0);
            s.lineTo(0.073, 0);
            s.lineTo(0.073, -0.1);
            s.absarc(0, -0.1, 0.073, 0, PI, true);
            s.closePath();
          }, 0.014, 0.003), c, low: i % 2 ? '#eddcc3' : '#c2323a', at: [x, 1.235, 0.525] },
        ];
      }).flat(),
      ...lamp([-0.5, 0.96, 0.52], 0.1),
      ...lamp([0.5, 0.96, 0.52], 0.1),
      // The bag hanging from the awning.
      { g: rod(0.005, 0.005, 0.18, 5), c: '#e9473c', at: [0.08, 1.12, 0.5] },
      { g: turned([[0, 0.76], [0.09, 0.79], [0.1, 0.88], [0.05, 0.98], [0.02, 1.02], [0.045, 1.05]], 18), c: '#bff1fb', low: '#6fd0ec', glow: 0.35, at: [0.08, 0, 0.5] },
      ...fish([0.1, 0.87, 0.59], 1.2),
      // The sign with a fish, no words.
      { g: box(0.62, 0.26, 0.04, 0.015), c: '#fff6e6', low: '#eddcc3', at: [0, 1.62, -0.33] },
      { g: box(0.68, 0.045, 0.06, 0.015), c: '#855634', at: [0, 1.765, -0.33] },
      { g: ball(0.095, 16, 12), c: '#ff5a3c', low: '#ff9a4a', at: [-0.04, 1.62, -0.31], size: [1.3, 0.75, 0.3] },
      ...[-1, 1].map((s): Bit => ({ g: ball(0.07, 12, 8), c: '#ff8a5a', at: [0.12, 1.62 + s * 0.04, -0.31], turn: [0, 0, s * 0.5], size: [1.1, 0.45, 0.3] })),
      { g: ball(0.016, 8, 6), c: '#26202b', at: [-0.115, 1.64, -0.278] },
    ];
  },

  // The portable shrine of the summer festival, gold and red, on its carrying beams.
  path_matsuri_mikoshi: () => {
    /** One face of a curved roof, from the edge to the ridge. */
    const roof = (half: number, y: number, high: number): Bit[] => {
      const n = 8, at: number[] = [];
      const pt = (k: number, side: number): V3 => {
        const w = half * (1 - k) ** 1.0 + 0.075 * k;
        const lift = (1 - k) * Math.abs(side) ** 3 * 0.1;
        return [side * w, y + high * k ** 1.75 + lift, w];
      };
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const [a, b, c, d] = [pt(i / n, (j / n) * 2 - 1), pt(i / n, ((j + 1) / n) * 2 - 1), pt((i + 1) / n, ((j + 1) / n) * 2 - 1), pt((i + 1) / n, (j / n) * 2 - 1)] as const;
          at.push(...a, ...b, ...c, ...a, ...c, ...d);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
      g.computeVertexNormals();
      return [0, 1, 2, 3].flatMap((q): Bit[] => {
        const turn: V3 = [0, (q * PI) / 2, 0];
        return [
          { g: g.clone(), c: '#3d3248', low: '#231c2c', turn },
          { g: pipe(Array.from({ length: 9 }, (_, j) => pt(0, (j / 8) * 2 - 1)), 0.026, 7), c: gold, low: deep, glow: 0.14, turn },
          { g: pipe(Array.from({ length: 7 }, (_, i) => pt(i / 6, 1)), 0.024, 7), c: gold, low: deep, glow: 0.14, turn },
          { g: pipe([pt(0, 1), [pt(0, 1)[0] + 0.05, pt(0, 1)[1] + 0.05, pt(0, 1)[2] + 0.05], [pt(0, 1)[0] + 0.03, pt(0, 1)[1] + 0.12, pt(0, 1)[2] + 0.03]], 0.022, 7), c: gold, glow: 0.16, turn },
          { g: rod(0.07, 0.07, 0.02, 20), c: gold, glow: 0.2, at: turnBy([0, y + high * 0.24, half * 0.68], q), turn: [q % 2 ? 0 : (q ? -1 : 1) * 0.95, 0, q % 2 ? (q === 1 ? -1 : 1) * 0.95 : 0] },
        ];
      });
    };
    const turnBy = ([x, y, z]: V3, q: number): V3 => ([[x, y, z], [z, y, -x], [-x, y, -z], [-z, y, x]] as const)[q]!;
    const four = (at: V3, bit: Omit<Bit, 'at' | 'turn'>): Bit[] => [0, 1, 2, 3].map((q) => ({ ...bit, at: turnBy(at, q), turn: [0, (q * PI) / 2, 0] }));
    return [
      // Two trestles and four long beams.
      ...[-0.44, 0.44].flatMap((x): Bit[] => [
        { g: box(0.09, 0.05, 0.66, 0.015), c: '#8b5a3c', low: '#6f452e', at: [x, 0.05, 0] },
        ...[-0.22, 0.22].map((z): Bit => ({ g: box(0.07, 0.26, 0.07, 0.015), c: '#8b5a3c', low: '#6f452e', at: [x, 0.17, z] })),
        { g: box(0.09, 0.05, 0.62, 0.015), c: '#8b5a3c', at: [x, 0.3, 0] },
      ]),
      ...[-0.2, 0.2].flatMap((z): Bit[] => [
        { g: rod(0.036, 0.036, 1.5, 12), c: '#c98f57', low: '#a56d3c', at: [0, 0.36, z], turn: [0, 0, PI / 2] },
        ...[-1, 1].map((s): Bit => ({ g: rod(0.043, 0.043, 0.09, 12), c: gold, low: deep, glow: 0.14, at: [s * 0.72, 0.36, z], turn: [0, 0, PI / 2] })),
      ]),
      { g: box(0.72, 0.1, 0.72, 0.02), c: '#2f2430', low: '#1f1721', at: [0, 0.44, 0] },
      { g: box(0.76, 0.03, 0.76, 0.01), c: gold, low: deep, glow: 0.14, at: [0, 0.5, 0] },
      // The fence, the red body with its golden doors.
      ...four([0, 0.6, 0.34], { g: box(0.68, 0.025, 0.025, 0.008), c: '#e9473c' }),
      ...four([0.34, 0.585, 0.34], { g: box(0.045, 0.17, 0.045, 0.01), c: '#e9473c', low: '#b3303a' }),
      ...four([0.34, 0.69, 0.34], { g: ball(0.034, 10, 8), c: gold, glow: 0.2 }),
      ...[-0.17, 0, 0.17].flatMap((x) => four([x, 0.555, 0.34], { g: box(0.02, 0.09, 0.02, 0.005), c: '#e9473c' })),
      { g: box(0.44, 0.46, 0.44, 0.02), c: '#e9473c', low: '#b52d36', at: [0, 0.74, 0] },
      ...four([0, 0.72, 0.225], { g: box(0.26, 0.34, 0.02, 0.008), c: '#ffdf80', low: deep, glow: 0.16 }),
      ...four([0, 0.72, 0.238], { g: box(0.012, 0.32, 0.012, 0.004), c: '#8f2a2c' }),
      ...[-0.06, 0.06].flatMap((x) => four([x, 0.72, 0.238], { g: ring(0.03, 0.008, TAU, 14), c: '#8f2a2c' })),
      ...four([0.22, 0.74, 0.22], { g: rod(0.034, 0.034, 0.46, 10), c: gold, low: deep, glow: 0.12 }),
      ...four([0, 0.985, 0.26], { g: box(0.6, 0.045, 0.06, 0.012), c: gold, low: deep, glow: 0.12 }),
      ...roof(0.55, 1.03, 0.42),
      // Bells and purple cords at the corners.
      ...four([0.5, 0.93, 0.5], { g: ball(0.047, 12, 9), c: gold, low: deep, glow: 0.25 }),
      ...four([0.5, 1.03, 0.5], { g: rod(0.007, 0.007, 0.18, 5), c: '#7a4fa3' }),
      ...four([0.5, 0.81, 0.5], { g: new THREE.ConeGeometry(0.036, 0.15, 10), c: '#a06fd0', low: '#7a4fa3' }),
      // The twisted cord hanging under the roof.
      ...[0, 1, 2, 3].map((q): Bit => ({ g: pipe([[-0.46, 1.0, 0.5], [-0.24, 0.89, 0.53], [0, 0.97, 0.53], [0.24, 0.89, 0.53], [0.46, 1.0, 0.5]], 0.022, 7), c: '#a06fd0', low: '#7a4fa3', turn: [0, (q * PI) / 2, 0] })),
      // The phoenix on the top.
      { g: turned([[0.1, 1.42], [0.11, 1.46], [0.06, 1.5], [0.07, 1.54], [0, 1.56]], 18), c: gold, low: deep, glow: 0.14 },
      { g: ball(0.085, 16, 12), c: '#ffe08a', low: deep, glow: 0.2, at: [0, 1.65, 0], size: [0.7, 0.85, 1.2] },
      { g: pipe([[0, 1.67, 0.07], [0, 1.75, 0.13], [0, 1.83, 0.11]], 0.028, 8), c: '#ffe08a', low: gold, glow: 0.2 },
      { g: ball(0.042, 12, 9), c: '#ffe08a', glow: 0.2, at: [0, 1.85, 0.12] },
      { g: new THREE.ConeGeometry(0.017, 0.07, 8), c: '#e9473c', at: [0, 1.845, 0.18], turn: [PI / 2, 0, 0] },
      { g: plate((s) => {
        s.moveTo(-0.02, 0);
        s.lineTo(0.05, 0.08);
        s.lineTo(0.02, 0.0);
        s.closePath();
      }, 0.01, 0.003), c: '#e9473c', at: [0, 1.88, 0.11], turn: [0, PI / 2, 0] },
      ...[-1, 1].flatMap((s): Bit[] => [0, 1, 2].map((i): Bit => ({ g: ball(0.09, 12, 8), c: i === 1 ? '#ffe9a8' : gold, low: deep, glow: 0.2, at: [s * (0.1 + i * 0.05), 1.7 + i * 0.055, -0.01 - i * 0.02], turn: [0, 0, s * (0.75 - i * 0.12)], size: [1.35 - i * 0.12, 0.26, 0.6] }))),
      ...[-0.5, 0, 0.5].map((k): Bit => ({ g: pipe([[k * 0.04, 1.66, -0.08], [k * 0.14, 1.78, -0.2], [k * 0.26, 1.72, -0.34]], 0.024, 6), c: k ? gold : '#ffe9a8', low: deep, glow: 0.2 })),
    ];
  },

  // A small table for the autumn moon: dango in a pyramid, pampas grass, a rabbit and the full moon behind.
  path_momiji_moonview: () => {
    const grass = (at: V3, lean: number, back: number): Bit[] => [
      { g: pipe([at, [at[0] + lean * 0.3, at[1] + 0.35, at[2] + back * 0.3], [at[0] + lean, at[1] + 0.66, at[2] + back]], 0.011, 5), c: '#b6a35c', low: '#7c9150' },
      ...[0, 1, 2, 3].map((i): Bit => ({ g: ball(0.05 - i * 0.007, 10, 8), c: '#fff1d2', low: '#e2c48e', at: [at[0] + lean * (0.94 + i * 0.12), at[1] + 0.64 + i * 0.065 - i * i * 0.006, at[2] + back * (0.94 + i * 0.1)], turn: [0, 0, -lean * 2.2], size: [0.7, 1.5, 0.7] })),
    ];
    return [
      // The veranda.
      ...[-0.36, -0.12, 0.12, 0.36].map((z, i): Bit => ({ g: box(1.24, 0.07, 0.225, 0.015), c: i % 2 ? '#c08a56' : '#cb9660', low: '#99673c', at: [0, 0.2, z] })),
      ...[[-0.52, -0.36], [0.52, -0.36], [-0.52, 0.36], [0.52, 0.36]].map(([x, z]): Bit => ({ g: box(0.09, 0.18, 0.09, 0.02), c: '#855634', low: '#6b4329', at: [x!, 0.09, z!] })),
      // The moon in its round frame.
      { g: rod(0.44, 0.44, 0.035, 48), c: '#ffe07a', low: '#ffc247', glow: 0.75, at: [0.06, 0.86, -0.34], turn: [PI / 2, 0, 0] },
      { g: ring(0.46, 0.035, TAU, 48), c: '#855634', low: '#6b4329', at: [0.06, 0.86, -0.34] },
      ...[[-0.1, 0.12, 0.09], [0.14, 0.2, 0.06], [0.2, -0.1, 0.075], [-0.16, -0.12, 0.05]].map(([x, y, r]): Bit => ({ g: rod(r!, r!, 0.008, 22), c: '#f7bd4c', low: '#f0ac3a', glow: 0.5, at: [0.06 + x!, 0.86 + y!, -0.319], turn: [PI / 2, 0, 0] })),
      ...[-0.27, 0.39].map((x): Bit => ({ g: box(0.06, 0.4, 0.06, 0.015), c: '#855634', low: '#6b4329', at: [x, 0.4, -0.35] })),
      // The stand of white wood with fourteen dango and a lucky one.
      { g: box(0.3, 0.13, 0.3, 0.012), c: '#eed3a4', low: '#d0ab74', at: [0.08, 0.3, 0.1] },
      { g: rod(0.055, 0.055, 0.31, 18), c: '#a87b48', at: [0.08, 0.3, 0.1], turn: [PI / 2, 0, 0] },
      { g: box(0.46, 0.03, 0.46, 0.01), c: '#f5dfb6', low: '#deba84', at: [0.08, 0.38, 0.1] },
      { g: box(0.36, 0.006, 0.36, 0.002), c: '#ffffff', at: [0.08, 0.398, 0.1], turn: [0, PI / 4, 0] },
      ...[[3, 0], [2, 1], [1, 2]].flatMap(([n, lay]): Bit[] => Array.from({ length: n! * n! }, (_, i): Bit => ({
        g: ball(0.066, 16, 12), c: lay === 2 ? '#ffe28a' : '#fffaf0', low: lay === 2 ? '#ffc84d' : '#eadfca',
        at: [0.08 + ((i % n!) - (n! - 1) / 2) * 0.122, 0.455 + lay! * 0.095, 0.1 + (Math.floor(i / n!) - (n! - 1) / 2) * 0.122], size: [1, 0.94, 1],
      }))),
      // Pampas grass in a vase.
      { g: turned([[0.06, 0.23], [0.1, 0.28], [0.11, 0.38], [0.05, 0.48], [0.065, 0.53]], 22), c: '#5b6fa8', low: '#3b4b7d', at: [-0.42, 0, -0.18] },
      { g: ring(0.105, 0.01, TAU, 24), c: '#e8edff', at: [-0.42, 0.36, -0.18], turn: [PI / 2, 0, 0] },
      ...grass([-0.42, 0.5, -0.18], -0.2, 0.02),
      ...grass([-0.42, 0.5, -0.18], 0.02, -0.06),
      ...grass([-0.42, 0.5, -0.18], 0.17, 0.06),
      ...grass([-0.42, 0.5, -0.18], -0.1, 0.13),
      // The rabbit that looks up.
      { g: ball(0.125, 18, 13), c: '#ffffff', low: '#e6e0ea', at: [-0.3, 0.34, 0.24], size: [0.95, 0.92, 1.1] },
      { g: ball(0.095, 18, 13), c: '#ffffff', low: '#efe9f0', at: [-0.28, 0.49, 0.3], size: [1, 0.94, 1] },
      { g: ball(0.045, 10, 8), c: '#ffffff', at: [-0.32, 0.33, 0.11] },
      ...[-1, 1].flatMap((s): Bit[] => [
        { g: ball(0.05, 12, 9), c: '#ffffff', low: '#efe9f0', at: [-0.28 + s * 0.042, 0.64, 0.27], turn: [-0.12, 0, -s * 0.16], size: [0.58, 1.9, 0.42] },
        { g: ball(0.035, 10, 8), c: '#ffb3c2', at: [-0.28 + s * 0.042, 0.64, 0.283], turn: [-0.12, 0, -s * 0.16], size: [0.5, 1.8, 0.4] },
        { g: ball(0.016, 8, 6), c: '#a02636', at: [-0.28 + s * 0.045, 0.505, 0.388] },
        { g: ball(0.036, 9, 7), c: '#ffffff', low: '#e6e0ea', at: [-0.3 + s * 0.06, 0.26, 0.35], size: [1, 0.7, 1.3] },
      ]),
      { g: ball(0.012, 8, 6), c: '#ff8b99', at: [-0.28, 0.48, 0.397] },
      ...cup([0.42, 0.235, 0.32], '#a9546a'),
      ...[[0.5, 0.05, 1], [-0.05, 0.38, 2.4], [0.36, -0.08, 4]].map(([x, z, t], i): Bit => ({ g: mapleLeaf(0.075), c: i % 2 ? '#ff9d3c' : '#e8492f', low: '#c4312d', at: [x!, 0.245, z!], turn: [-PI / 2, 0, t!] })),
    ];
  },

  // A red bridge over a stream, under a maple in flames.
  path_momiji_bridge: () => {
    const random = seeded('momiji-bridge');
    const arc = (x: number) => 0.2 + 0.3 * (1 - (x / 0.72) ** 2);
    const deck = Array.from({ length: 13 }, (_, i) => (i - 6) * 0.112);
    return [
      // Banks and water.
      { g: lump(0.4, 'bank-l', 0.12), c: '#b9b45e', low: '#7d8a46', at: [-0.56, 0.02, -0.02], size: [0.72, 0.42, 1.55] },
      { g: lump(0.4, 'bank-r', 0.12), c: '#b9b45e', low: '#7d8a46', at: [0.56, 0.02, -0.02], size: [0.72, 0.42, 1.55] },
      { g: box(0.78, 0.05, 1.18, 0.02), c: '#7fd3ea', low: '#4aa9d2', glow: 0.2, at: [0, 0.04, 0] },
      ...[[-0.1, 0.42, 0.2], [0.12, -0.36, 0.24], [0.02, 0.1, 0.18], [0.14, 0.5, 0.14]].map(([x, z, w]): Bit => ({ g: box(w!, 0.008, 0.02, 0.004), c: '#e9fbff', glow: 0.4, at: [x!, 0.07, z!] })),
      ...[[-0.33, 0.5, 0.1], [0.34, 0.44, 0.12], [0.33, -0.48, 0.1], [-0.35, -0.42, 0.11], [-0.27, 0.36, 0.07]].map(([x, z, r], i): Bit => ({ g: lump(r!, `stone-${i}`, 0.2, 2), c: '#b3b5b0', low: '#7c8283', at: [x!, 0.07, z!], size: [1.1, 0.75, 1] })),
      // The bridge.
      ...deck.map((x): Bit => ({ g: box(0.108, 0.035, 0.44, 0.01), c: '#d9895a', low: '#b3643c', at: [x, arc(x), 0.12], turn: [0, 0, Math.atan((-0.6 * x) / 0.72 ** 2)] })),
      ...[-0.1, 0.34].flatMap((z): Bit[] => [
        { g: pipe(Array.from({ length: 9 }, (_, i): V3 => { const x = (i - 4) * 0.18; return [x, arc(x) - 0.045, z]; }), 0.034, 8), c: '#e2453d', low: '#a92c33' },
        { g: pipe(Array.from({ length: 9 }, (_, i): V3 => { const x = (i - 4) * 0.18; return [x, arc(x) + 0.26, z]; }), 0.026, 8), c: '#ee5747', low: '#b3303a' },
        { g: pipe(Array.from({ length: 9 }, (_, i): V3 => { const x = (i - 4) * 0.18; return [x, arc(x) + 0.14, z]; }), 0.016, 7), c: '#ee5747', low: '#b3303a' },
        ...[-0.7, -0.35, 0, 0.35, 0.7].flatMap((x, i): Bit[] => [
          { g: rod(0.03, 0.03, i % 4 ? 0.32 : 0.42, 10), c: '#ee5747', low: '#b3303a', at: [x, arc(x) + (i % 4 ? 0.14 : 0.13), z] },
          { g: turned([[0.034, 0], [0.036, 0.02], [0.03, 0.05], [0, 0.085]], 12), c: gold, low: deep, glow: 0.15, at: [x, arc(x) + (i % 4 ? 0.3 : 0.34), z] },
        ]),
      ]),
      // The maple.
      { g: pipe([[0.52, 0.1, -0.4], [0.44, 0.42, -0.42], [0.54, 0.72, -0.4], [0.4, 1.02, -0.36], [0.36, 1.25, -0.36]], 0.068, 9), c: '#7a4f3c', low: '#55352a' },
      { g: pipe([[0.5, 0.66, -0.4], [0.68, 0.86, -0.34], [0.7, 1.02, -0.3]], 0.035, 7), c: '#7a4f3c' },
      { g: pipe([[0.42, 0.98, -0.37], [0.16, 1.14, -0.28], [-0.08, 1.18, -0.2]], 0.035, 7), c: '#7a4f3c' },
      ...([[0.36, 1.45, -0.36, 0.33], [0.68, 1.18, -0.3, 0.25], [0.06, 1.3, -0.26, 0.27], [-0.18, 1.18, -0.16, 0.19], [0.48, 1.24, -0.12, 0.23], [0.22, 1.18, -0.52, 0.23]] as const).flatMap(([x, y, z, r], i): Bit[] => [
        { g: lump(r, `maple-${i}`, 0.26), c: ['#f0632f', '#e2453d', '#ff8d36', '#f0632f', '#ffa53f', '#d8392f'][i]!, low: '#b52a2e', at: [x, y, z], size: [1.15, 0.68, 1.1], glow: 0.06 },
        // Leaves that stand out of the mass, so the tree is a maple also from afar.
        ...Array.from({ length: 9 }, (_, j): Bit => {
          const t = j * 0.7 + i, up = random() * 0.9 - 0.25;
          const w = Math.cos(up) * r * 1.13;
          return { g: mapleLeaf(0.085 + random() * 0.03), c: ['#ff7a35', '#ef4a36', '#ffb04a'][j % 3]!, low: '#d23a30', at: [x + Math.sin(t) * w, y + Math.sin(up) * r * 0.75, z + Math.cos(t) * w], turn: [-up * 0.7, t, random() * 6] };
        }),
      ]),
      // Fallen leaves on the deck, the banks and the water.
      ...Array.from({ length: 15 }, (_, i): Bit => {
        const x = random() * 1.3 - 0.65, z = i % 3 ? random() * 0.9 - 0.3 : 0.12;
        const y = i % 3 === 0 ? arc(x) + 0.028 : Math.abs(x) < 0.34 ? 0.075 : 0.19 - Math.abs(z) * 0.08;
        return { g: mapleLeaf(0.058), c: ['#ff7a35', '#e2453d', '#ffb04a'][i % 3]!, low: '#d23a30', at: [x, y, z], turn: [-PI / 2, 0, random() * 6] };
      }),
    ];
  },

  // A warm table with its quilt, mandarins on top and a cat that sleeps.
  path_yuki_kotatsu: () => {
    const quilt = turned([[0.5, 0.42], [0.56, 0.36], [0.6, 0.22], [0.7, 0.06], [0.76, 0.03]], 44);
    const p = quilt.attributes.position!;
    // From round to square, with folds at the hem.
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = Math.atan2(x, z), d = Math.hypot(x, z);
      const square = 1 / Math.max(Math.abs(Math.sin(t)), Math.abs(Math.cos(t)));
      const k = d * Math.min(square, 1.27) * 0.86 * (1 + Math.sin(t * 14) * 0.028 * Math.max(0, (0.4 - y) / 0.4));
      p.setXYZ(i, Math.sin(t) * k, y, Math.cos(t) * k);
    }
    quilt.computeVertexNormals();
    return [
      { g: box(1.5, 0.03, 1.5, 0.012), c: '#d3c98c', low: '#b1a565', at: [0, 0.02, 0] },
      ...[-1, 1].map((s): Bit => ({ g: box(0.07, 0.034, 1.5, 0.01), c: '#3f6b57', at: [s * 0.72, 0.022, 0] })),
      { g: quilt, c: '#5b8fd0', low: '#345a9c' },
      // White flakes sewn on the quilt.
      ...Array.from({ length: 12 }, (_, i): Bit[] => {
        const q = Math.floor(i / 3), u = ((i % 3) - 1) * 0.36, a = (q * PI) / 2;
        const at: V3 = [Math.sin(a) * 0.6 + Math.cos(a) * u, 0.2, Math.cos(a) * 0.6 - Math.sin(a) * u];
        return [0, PI / 3, (2 * PI) / 3].map((r): Bit => {
          const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.42, a, 0, 'YXZ')).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, r))));
          return { g: box(0.022, 0.13, 0.014, 0.005), c: '#ffffff', at, turn: [e.x, e.y, e.z] };
        });
      }).flat(),
      { g: box(1.0, 0.065, 1.0, 0.025), c: '#a96a42', low: '#7f4a2c', at: [0, 0.46, 0] },
      { g: box(0.86, 0.01, 0.86, 0.004), c: '#c48653', at: [0, 0.495, 0] },
      // The bowl of mandarins.
      { g: turned([[0.08, 0.5], [0.1, 0.52], [0.21, 0.58], [0.23, 0.63], [0.2, 0.62], [0.1, 0.55], [0, 0.55]], 28), c: '#e4574a', low: '#9c2f38', at: [0.12, 0, -0.14] },
      ...[[-0.09, -0.05], [0.08, -0.07], [0, 0.085], [0.005, -0.005, 0.1]].flatMap(([x, z, y = 0]): Bit[] => [
        { g: ball(0.09, 16, 12), c: '#ffab3d', low: '#ee7d24', at: [0.12 + x!, 0.65 + y, -0.14 + z!], size: [1, 0.84, 1] },
        { g: ball(0.018, 7, 5), c: '#5d9b4a', at: [0.12 + x!, 0.725 + y, -0.14 + z!], size: [1.3, 0.6, 1.3] },
      ]),
      { g: ball(0.075, 16, 12), c: '#ffab3d', low: '#ee7d24', at: [0.36, 0.565, 0.16], size: [1, 0.84, 1] },
      ...cup([-0.36, 0.5, -0.3], '#e9e2d3'),
      ...[0, 1].map((i): Bit => ({ g: pipe([[-0.36, 0.63, -0.3], [-0.34 - i * 0.04, 0.72, -0.3], [-0.38 + i * 0.05, 0.81, -0.3], [-0.35, 0.89, -0.3]], 0.008, 5), c: '#ffffff', glow: 0.35 })),
      // The cat, rolled up on the corner of the table.
      { g: ball(0.21, 22, 16), c: '#fff6ea', low: '#ecd6bb', at: [-0.2, 0.61, 0.2], size: [1.15, 0.68, 0.95] },
      { g: ball(0.13, 16, 12), c: '#f2a154', low: '#de8238', at: [-0.31, 0.665, 0.13], size: [1.05, 0.68, 0.9] },
      { g: ball(0.09, 14, 10), c: '#5a4038', at: [-0.12, 0.7, 0.13], size: [1.1, 0.5, 0.9] },
      { g: ball(0.125, 20, 14), c: '#fff6ea', low: '#f2dfc6', at: [-0.03, 0.625, 0.33], size: [1.05, 0.86, 0.92] },
      { g: ball(0.07, 12, 9), c: '#f2a154', at: [-0.085, 0.69, 0.33], size: [0.95, 0.6, 1] },
      ...[-1, 1].flatMap((s): Bit[] => [
        { g: new THREE.ConeGeometry(0.045, 0.085, 4), c: s < 0 ? '#f2a154' : '#5a4038', at: [-0.03 + s * 0.075, 0.745, 0.32], turn: [0, PI / 4, -s * 0.22] },
        { g: ring(0.026, 0.0065, PI, 10), c: '#4a3030', at: [-0.03 + s * 0.05, 0.63, 0.447], turn: [0, s * 0.35, PI] },
      ]),
      { g: ball(0.013, 8, 6), c: '#ff8b99', at: [-0.03, 0.608, 0.452] },
      { g: pipe([[-0.42, 0.56, 0.16], [-0.42, 0.55, 0.34], [-0.26, 0.55, 0.43], [-0.12, 0.55, 0.45]], 0.036, 8), c: '#f2a154', low: '#de8238' },
      // Cushions on two sides.
      { g: box(0.42, 0.09, 0.3, 0.045), c: '#e4574a', low: '#b8363c', at: [0.0, 0.075, 0.82], turn: [0, 0.06, 0] },
      { g: box(0.3, 0.09, 0.42, 0.045), c: '#f0b440', low: '#cf8d2a', at: [0.82, 0.075, 0], turn: [0, 0.05, 0] },
    ];
  },

  // The snow house of the northern festivals, lit from inside.
  path_yuki_kamakura: () => {
    // A dome open at the front: the part of the ball inside the door is left out.
    const shell = (r: number, open: number) => {
      const g = new THREE.SphereGeometry(r, 54, 30, 0, TAU, 0, PI / 2).toNonIndexed();
      const q = g.attributes.position!, at: number[] = [];
      for (let i = 0; i < q.count; i += 3) {
        const x = (q.getX(i) + q.getX(i + 1) + q.getX(i + 2)) / 3, y = (q.getY(i) + q.getY(i + 1) + q.getY(i + 2)) / 3, z = (q.getZ(i) + q.getZ(i + 1) + q.getZ(i + 2)) / 3;
        if (z > 0 && (y < 0.3 ? Math.abs(x) < open : Math.hypot(x, y - 0.3) < open)) continue;
        for (let j = 0; j < 3; j++) at.push(q.getX(i + j), q.getY(i + j), q.getZ(i + j));
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
      // The normals of a ball, smooth again.
      out.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((v) => v / r), 3));
      return out;
    };
    const R = 0.66, D = 0.27;
    const edge = (x: number, y: number) => Math.sqrt(Math.max(0, R * R - x * x - y * y));
    const door: V3[] = [
      ...[0.02, 0.15, 0.3].map((y): V3 => [-D, y, edge(D, y)]),
      ...Array.from({ length: 7 }, (_, i): V3 => { const t = PI - ((i + 1) / 8) * PI; const x = Math.cos(t) * D, y = 0.3 + Math.sin(t) * D; return [x, y, edge(x, y)]; }),
      ...[0.3, 0.15, 0.02].map((y): V3 => [D, y, edge(D, y)]),
    ];
    const random = seeded('kamakura');
    return [
      { g: lump(0.62, 'snow-floor', 0.06), c: '#ffffff', low: '#cfe2f3', at: [0, 0.0, 0.04], size: [1.2, 0.13, 1.22] },
      { g: shell(R, D), c: '#ffffff', low: '#cfe2f5', at: [0, 0.02, 0], size: [1.04, 1.12, 1] },
      { g: shell(R * 0.9, D * 1.02), c: '#ffd49a', low: '#ffb35c', glow: 0.55, at: [0, 0.02, 0], size: [1.04, 1.12, 1] },
      { g: pipe(door.map(([x, y, z]): V3 => [x * 1.04, y * 1.12 + 0.02, z]), 0.072, 12), c: '#ffffff', low: '#dcebf8' },
      // Snow on top and at the foot.
      { g: lump(0.4, 'snow-top', 0.12), c: '#ffffff', low: '#e6f1fb', at: [-0.03, 0.66, -0.04], size: [1.15, 0.38, 1.1] },
      ...Array.from({ length: 13 }, (_, i): Bit => {
        const t = 0.62 + (i / 12) * (TAU - 1.24);
        return { g: lump(0.13 + random() * 0.05, `drift-${i % 4}`, 0.16), c: '#ffffff', low: '#d3e5f6', at: [Math.sin(t) * 0.68, 0.06, Math.cos(t) * 0.66], size: [1.2, 0.62, 1] };
      }),
      // Inside: a red mat, a low table with a pot, a candle in a niche.
      { g: rod(0.43, 0.43, 0.02, 34), c: '#e4574a', low: '#b8363c', glow: 0.15, at: [0, 0.095, 0.06] },
      { g: box(0.26, 0.03, 0.2, 0.01), c: '#a96a42', low: '#7f4a2c', glow: 0.1, at: [0, 0.2, 0.06] },
      ...[-0.1, 0.1].map((x): Bit => ({ g: box(0.03, 0.09, 0.16, 0.008), c: '#7f4a2c', at: [x, 0.145, 0.06] })),
      { g: turned([[0.05, 0.215], [0.085, 0.235], [0.09, 0.28], [0.03, 0.31], [0, 0.312]], 20), c: '#4a5470', low: '#2f374e', glow: 0.08, at: [0, 0, 0.06] },
      { g: ball(0.018, 8, 6), c: gold, glow: 0.3, at: [0, 0.325, 0.06] },
      { g: box(0.22, 0.17, 0.04, 0.02), c: '#fff0cf', glow: 0.7, at: [0, 0.48, -0.53] },
      { g: rod(0.022, 0.022, 0.08, 10), c: '#fffaf0', glow: 0.4, at: [0, 0.44, -0.49] },
      { g: ball(0.026, 10, 8), c: '#ffb03a', low: '#ff7a2a', glow: 1, at: [0, 0.505, -0.49], size: [0.75, 1.5, 0.75] },
      // The lantern of the title: a stone foot, a light, a cap of snow.
      { g: rod(0.018, 0.022, 0.72, 8), c: '#7a5440', low: '#5c3d30', at: [0.6, 0.4, 0.46] },
      { g: pipe([[0.6, 0.74, 0.46], [0.67, 0.79, 0.46], [0.75, 0.75, 0.46]], 0.014, 6), c: '#7a5440' },
      ...lamp([0.75, 0.62, 0.46], 0.088, '#ffd08a', '#ff8a4a'),
      { g: lump(0.07, 'snow-cap', 0.12), c: '#ffffff', at: [0.6, 0.79, 0.46], size: [1.2, 0.5, 1] },
      // Three small candle holes in the snow, and a snow rabbit at the door.
      ...[[-0.52, 0.5], [-0.36, 0.62]].flatMap(([x, z]): Bit[] => [
        { g: lump(0.1, 'mini', 0.1), c: '#ffffff', low: '#d3e5f6', at: [x!, 0.12, z!], size: [1, 0.95, 1] },
        { g: ball(0.05, 12, 9), c: '#ffcf7a', low: '#ff9a4a', glow: 1, at: [x!, 0.125, z! + 0.065], size: [0.9, 1, 0.6] },
      ]),
      { g: ball(0.075, 16, 12), c: '#ffffff', low: '#dcebf8', at: [0.24, 0.13, 0.72], size: [1, 0.85, 1.3] },
      ...[-1, 1].flatMap((s): Bit[] => [
        { g: ball(0.03, 10, 7), c: '#6fb35c', low: '#3f8a4a', at: [0.24 + s * 0.03, 0.215, 0.72], turn: [-0.5, 0, -s * 0.25], size: [0.5, 1.7, 0.3] },
        { g: ball(0.012, 7, 5), c: '#e02f3b', at: [0.24 + s * 0.035, 0.15, 0.803] },
      ]),
    ];
  },
};

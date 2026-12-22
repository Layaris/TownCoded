import * as THREE from 'three';
import { seeded } from '@towncoded/shared';
import { ball, bellBits, box, facets, keep, lump, pipe, plate, ring, rod, shapeBits, shrink, turned, type Bit, type V3 } from './isleShapes';

/**
 * The things of the sky course, modelled in code like those of the games: one painted mesh each. Steps are one tile in
 * radius with their top at y = 0, so the scene only has to place and scale them.
 */
const PI = Math.PI, TAU = PI * 2;
/** A plain box: where the round edge would be smaller than a pixel. */
const slab = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
/** A smooth lump with few faces: there are many of each. */
const puff = (r: number, seed: string, rough: number) => lump(r, seed, rough, 2, true);
const around = (t: number, r: number, y: number): V3 => [Math.sin(t) * r, y, Math.cos(t) * r];

/** Rock hanging under a step: a cone with a broken skin. */
function roots(r: number, deep: number, seed: string, sides = 11): THREE.BufferGeometry {
  const g = turned([[r * 0.94, -0.08], [r * 0.97, -deep * 0.16], [r * 0.74, -deep * 0.4], [r * 0.52, -deep * 0.62], [r * 0.2, -deep * 0.88], [0, -deep]], sides, false);
  const random = seeded(seed);
  const p = g.attributes.position!;
  const moved = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const key = `${x.toFixed(2)}:${y.toFixed(2)}:${z.toFixed(2)}`;
    if (!moved.has(key)) moved.set(key, random());
    const k = y > -0.1 ? 1 : 0.84 + moved.get(key)! * 0.32;
    p.setXYZ(i, x * k, y + (y > -0.1 ? 0 : (moved.get(key)! - 0.5) * deep * 0.16), z * k);
  }
  return facets(g);
}
/** The lawn on top: a soft edge that hangs over the rock. */
const turf = (r: number, seed: string, snowy: boolean): Bit[] => {
  const random = seeded(seed);
  const [light, dark] = snowy ? ['#ffffff', '#cfe0ee'] : ['#9ad46c', '#5f9e4c'];
  const lawn = turned([[0, -0.2], [r * 0.9, -0.22], [r * 1.02, -0.13], [r * 0.99, -0.03], [r * 0.86, 0], [0, 0.004]], 30, true, 0, TAU, 14);
  const p = lawn.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y > -0.02) continue;
    const t = Math.atan2(p.getX(i), p.getZ(i));
    p.setY(i, y - Math.max(0, Math.sin(t * 7 + 1) + Math.sin(t * 11)) * 0.05);
  }
  lawn.computeVertexNormals();
  return [
    { g: lawn, c: light!, low: dark! },
    ...Array.from({ length: snowy ? 5 : 15 }, (_, i): Bit => {
      const t = random() * TAU, d = r * (0.62 + random() * 0.32);
      return { g: new THREE.ConeGeometry(0.03, 0.13 + random() * 0.08, 5), c: snowy ? '#ffffff' : i % 3 ? '#b4e383' : '#7fbf5a', at: around(t, d, 0.05), turn: [random() * 0.6 - 0.3, 0, random() * 0.6 - 0.3] };
    }),
    ...(snowy ? [] : Array.from({ length: 4 }, (_, i): Bit[] => {
      const t = 1 + i * 1.7 + random(), at = around(t, r * 0.78, 0.07);
      return [
        { g: ball(0.055, 7, 4), c: i % 2 ? '#fff4fa' : '#ffb3cd', at, size: [1, 0.55, 1] },
        { g: ball(0.025, 6, 5), c: '#ffd45e', at: [at[0], 0.1, at[2]] },
      ];
    }).flat()),
  ];
};
const vines = (r: number, seed: string): Bit[] => {
  const random = seeded(seed);
  return Array.from({ length: 5 }, (_, i): Bit => {
    const t = i * 1.3 + random(), long = 0.4 + random() * 0.5;
    const [x, , z] = around(t, r * 0.97, 0);
    return { g: pipe([[x, -0.1, z], [x * 1.05, -0.1 - long * 0.5, z * 1.05], [x * 0.98, -0.1 - long, z * 0.98]], 0.016, 4, 5), c: '#6fae5b', low: '#4d8a4a' };
  });
};

export const stoneStep = (snowy: boolean) => keep(`sky:stone:${snowy}`, () => [
  { g: roots(1, 1.05, 'sky-stone'), c: '#d6d0c1', low: '#a29a92', glow: 0.09 },
  ...turf(1, 'sky-turf', snowy),
  ...vines(1, 'sky-vine'),
  { g: lump(0.15, 'sky-pebble', 0.2, 2), c: '#c9c6bb', low: '#8f949a', at: [0.66, 0.02, -0.34], size: [1.2, 0.7, 1] },
]);

/** Paved, with a stone lantern on its far edge: a fall comes back here. */
export const lanternStep = (snowy: boolean) => keep(`sky:lantern:${snowy}`, () => [
  { g: roots(1, 1.25, 'sky-lantern'), c: '#d6d0c1', low: '#a29a92', glow: 0.09 },
  ...turf(1, 'sky-lantern-turf', snowy),
  ...vines(1, 'sky-lantern-vine'),
  ...[[0, 0, 0.27], ...Array.from({ length: 6 }, (_, i) => [Math.sin(i * 1.047) * 0.52, Math.cos(i * 1.047) * 0.52, 0.22])].map(([x, z, r], i): Bit => ({ g: facets(new THREE.CylinderGeometry(r! * 0.94, r!, 0.05, 7)), c: i % 2 ? '#dcd7ca' : '#c9c5ba', low: '#9a978f', at: [x!, 0.015, z!], turn: [0, i * 0.8, 0] })),
  ...shapeBits('lantern').map((b) => shrink(b, 0.62, [0, 0, 0.74])),
]);

/** A cloud flat enough to stand on. */
export const cloudStep = () => keep('sky:cloud', () => {
  const random = seeded('sky-cloud');
  return [
    { g: turned([[0, -0.3], [0.6, -0.28], [0.92, -0.14], [0.9, -0.03], [0.7, 0], [0, 0.01]], 24, true, 0, TAU, 12), c: '#ffffff', low: '#cfe2f8', glow: 0.12 },
    ...Array.from({ length: 13 }, (_, i): Bit => {
      const t = (i / 13) * TAU, r = 0.24 + random() * 0.13;
      return { g: puff(r, `puff-${i}`, 0.08), c: '#ffffff', low: i % 3 ? '#b9d3f4' : '#e6c9ee', glow: 0.12, at: around(t, 0.82 + random() * 0.08, -0.13 - random() * 0.06), size: [1.1, 0.72, 1.1] };
    }),
    ...Array.from({ length: 6 }, (_, i): Bit => ({ g: puff(0.32, `under-${i}`, 0.1), c: '#eaf3ff', low: '#a9c6ee', glow: 0.1, at: around(i * 1.05, 0.42, -0.3), size: [1.1, 0.7, 1.1] })),
    // A small swirl, as clouds are drawn on kimonos.
    { g: ring(0.16, 0.022, PI * 1.5, 22), c: '#bcd6f7', at: [0.1, 0.015, 0], turn: [PI / 2, 0, 0.4] },
    { g: ring(0.3, 0.022, PI * 1.2, 26), c: '#bcd6f7', at: [0.02, 0.012, 0.02], turn: [PI / 2, 0, 1.6] },
  ];
});

/** Old planks held by a rope: they give way a moment after being touched. */
export const plankStep = () => keep('sky:plank', () => [
  ...Array.from({ length: 6 }, (_, i): Bit => {
    const z = -0.78 + i * 0.312, w = 2 * Math.sqrt(1 - Math.min(0.72, z * z)) * 0.98;
    return { g: box(w - (i % 2) * 0.12, 0.11, 0.27, 0.03), c: ['#e07a55', '#cf6547', '#e58a5f'][i % 3]!, low: '#9c4034', at: [(i % 3) * 0.05 - 0.05, -0.055 - (i % 2) * 0.012, z], turn: [0, (i % 2 ? 1 : -1) * 0.035, (i % 3 - 1) * 0.02] };
  }),
  ...[-0.5, 0.5].flatMap((x): Bit[] => [
    { g: slab(0.1, 0.09, 1.7), c: '#7c4a38', low: '#58332a', at: [x, -0.15, 0] },
    ...Array.from({ length: 6 }, (_, i): Bit => ({ g: new THREE.TorusGeometry(0.085, 0.022, 5, 8), c: '#f0dfb4', low: '#cdb67f', at: [x, -0.06, -0.78 + i * 0.312], turn: [0, PI / 2, 0], size: [1.5, 1, 1] })),
  ]),
  // Cracks, and strips of paper hanging below.
  ...[[0.18, 0.1, 0.5], [-0.3, -0.38, -0.4], [0.32, -0.5, 1.1]].map(([x, z, t]): Bit => ({ g: slab(0.34, 0.006, 0.022), c: '#5c2a26', at: [x!, 0.004, z!], turn: [0, t!, 0] })),
  ...[-0.7, -0.1, 0.55].map((x, i): Bit => ({ g: plate((s) => {
    s.moveTo(-0.05, 0);
    s.lineTo(0.05, 0);
    s.lineTo(0.02, -0.1);
    s.lineTo(0.07, -0.1);
    s.lineTo(0.02, -0.26);
    s.lineTo(-0.05, -0.13);
    s.lineTo(0, -0.12);
    s.closePath();
  }, 0.012, 0), c: '#fffdf2', at: [x, -0.18, 0.72 - i * 0.62], turn: [0, i, 0] })),
]);

/** Where the stem of the mushroom ends and the cap tops out, for a cap one tile wide. */
export const CAP = 0.588;
export const mushroom = (snowy: boolean) => keep(`sky:mushroom:${snowy}`, () => {
  const dome: [number, number][] = [[0.9, 0.15], [1, 0.19], [0.95, 0.32], [0.76, 0.46], [0.42, 0.56], [0, CAP]];
  const line = new THREE.SplineCurve(dome.map((p) => new THREE.Vector2(...p)));
  const spot = (k: number, t: number, r: number): Bit => {
    const p = line.getPointAt(k), d = line.getTangentAt(k);
    // Lying on the cap, whatever its slope.
    const g = ball(r, 11, 5).scale(1, 0.3, 1).rotateX(Math.atan2(d.y, -d.x)).rotateY(t);
    return { g, c: '#fffaf0', low: '#ffe9dc', glow: 0.06, at: around(t, p.x * 0.985, p.y) };
  };
  return [
    { g: roots(0.62, 0.7, 'sky-shroom', 9), c: '#d6d0c1', low: '#a29a92', glow: 0.09, at: [0, -0.02, 0] },
    { g: turned([[0.1, -0.14], [0.66, -0.13], [0.7, -0.06], [0.5, 0], [0, 0.02]], 20, true, 0, TAU, 9), c: snowy ? '#ffffff' : '#93cf66', low: snowy ? '#cfe0ee' : '#5f9e4c' },
    { g: turned([[0.36, -0.02], [0.27, 0.06], [0.25, 0.14], [0.36, 0.22]], 18, true, 0, TAU, 8), c: '#fff3dd', low: '#ead3b0' },
    { g: turned([[0.3, 0.17], [0.6, 0.15], [0.92, 0.16]], 30, true, 0, TAU, 6), c: '#ffe6cf', low: '#f0c3a4' },
    ...Array.from({ length: 22 }, (_, i): Bit => ({ g: slab(0.5, 0.05, 0.012), c: '#eebf9f', at: around((i / 22) * TAU, 0.62, 0.135), turn: [0, (i / 22) * TAU + PI / 2, 0] })),
    { g: turned(dome, 36, true, 0, TAU, 16), c: '#ff5a4a', low: '#d32f3c', glow: 0.05 },
    { g: new THREE.TorusGeometry(0.965, 0.045, 6, 36), c: '#ff7a63', at: [0, 0.18, 0], turn: [PI / 2, 0, 0] },
    ...Array.from({ length: 5 }, (_, i) => spot(0.56, i * 1.257 + 0.3, 0.13)),
    ...Array.from({ length: 7 }, (_, i) => spot(0.3, i * 0.898, 0.095)),
    { g: ball(0.17, 16, 8), c: '#fffaf0', low: '#ffe9dc', glow: 0.06, at: [0, CAP - 0.02, 0], size: [1, 0.24, 1] },
    // A small face under the cap, looking out.
    ...[-1, 1].map((s): Bit => ({ g: ball(0.03, 8, 6), c: '#4a3038', at: [s * 0.09, 0.075, 0.255], size: [0.8, 1.2, 0.5] })),
  ];
});

/** The boulder where the climb starts: `h` tall, on the grass, with two steps cut in it. */
export const startRock = (r: number, h: number, snowy: boolean) => keep(`sky:start:${r}:${h}:${snowy}`, () => {
  const side = facets(turned([[r * 1.14, -h - 0.05], [r * 1.05, -h * 0.55], [r * 0.98, -0.1]], 13, false));
  return [
    { g: side, c: '#cbc7ba', low: '#8b9196' },
    ...turf(r, 'sky-start', snowy),
    ...[[1.28, 0.3, 0.16], [-1.22, 0.7, 0.2], [0.5, -1.36, 0.22], [-0.7, -1.25, 0.15]].map(([x, z, s], i): Bit => ({ g: lump(s! * 1.6, `start-${i}`, 0.2, 2), c: '#bcb9ae', low: '#81878c', at: [x!, -h + 0.08, z!] })),
    ...Array.from({ length: 5 }, (_, i): Bit => ({ g: facets(new THREE.CylinderGeometry(0.25, 0.27, 0.05, 7)), c: i % 2 ? '#dcd7ca' : '#c9c5ba', low: '#9a978f', at: [Math.sin(i * 1.257) * 0.42, 0.015, Math.cos(i * 1.257) * 0.42], turn: [0, i, 0] })),
    // Two poles with a rope and paper strips, open towards the next step.
    ...[-1, 1].flatMap((s): Bit[] => [
      { g: rod(0.05, 0.06, 1.5, 10), c: '#d8503f', low: '#97322f', at: [s * 0.92, 0.72, -0.62] },
      { g: rod(0.075, 0.075, 0.09, 10), c: '#3b3440', at: [s * 0.92, 0.06, -0.62] },
      { g: ball(0.075, 10, 8), c: '#ffd15c', glow: 0.25, at: [s * 0.92, 1.5, -0.62] },
    ]),
    { g: pipe([[-0.92, 1.34, -0.62], [-0.4, 1.17, -0.62], [0, 1.12, -0.62], [0.4, 1.17, -0.62], [0.92, 1.34, -0.62]], 0.035, 8), c: '#f1e2b8', low: '#cdb67f' },
    ...[-0.45, 0, 0.45].map((x): Bit => ({ g: plate((p) => {
      p.moveTo(-0.055, 0);
      p.lineTo(0.055, 0);
      p.lineTo(0.02, -0.11);
      p.lineTo(0.08, -0.11);
      p.lineTo(0.02, -0.27);
      p.lineTo(-0.06, -0.14);
      p.lineTo(-0.005, -0.13);
      p.closePath();
    }, 0.012, 0), c: '#fffdf2', glow: 0.1, at: [x, 1.14 + Math.abs(x) * 0.08, -0.62] })),
    // Two clouds painted on a board: this way up.
    { g: box(0.5, 0.36, 0.05, 0.03), c: '#a8764c', low: '#82573a', at: [0, 0.42, -1.02] },
    { g: rod(0.035, 0.04, 0.5, 8), c: '#82573a', at: [0, 0.16, -1.05] },
    { g: plate((p) => {
      p.moveTo(0, 0.12);
      p.lineTo(0.11, -0.01);
      p.lineTo(0.045, -0.01);
      p.lineTo(0.045, -0.11);
      p.lineTo(-0.045, -0.11);
      p.lineTo(-0.045, -0.01);
      p.lineTo(-0.11, -0.01);
      p.closePath();
    }, 0.02, 0.004), c: '#fff2c4', glow: 0.4, at: [0, 0.42, -0.985] },
  ];
});

/** The islet over the clouds. The last step is on the side of +z: a small torii stands there, the bell in front of it. */
export const summit = (r: number, snowy: boolean) => keep(`sky:top:${r}:${snowy}`, () => {
  const random = seeded('sky-top');
  const red = '#dd4f3f', dark = '#9b2f31';
  const blossom = snowy ? ['#ffffff', '#d9e8f6'] : ['#ffc4d8', '#f08fb2'];
  return [
    { g: roots(r, 2.7, 'sky-top', 15), c: '#d6d0c1', low: '#a29a92', glow: 0.09 },
    ...turf(r, 'sky-top-turf', snowy),
    ...vines(r, 'sky-top-vine'),
    ...vines(r * 0.98, 'sky-top-vine-2'),
    // The way from the torii to the bell.
    ...Array.from({ length: 6 }, (_, i): Bit => ({ g: facets(new THREE.CylinderGeometry(0.27, 0.3, 0.05, 7)), c: i % 2 ? '#dcd7ca' : '#cbc6ba', low: '#9a978f', at: [(i % 2 ? 1 : -1) * 0.12, 0.015, 1.75 - i * 0.46], turn: [0, i * 1.3, 0] })),
    ...[-1, 1].flatMap((s): Bit[] => [
      { g: rod(0.075, 0.095, 1.95, 14), c: red, low: dark, at: [s * 0.82, 0.95, 1.86], turn: [0, 0, s * 0.035] },
      { g: rod(0.12, 0.13, 0.14, 14), c: '#3b3440', at: [s * 0.85, 0.07, 1.86] },
    ]),
    { g: box(2.35, 0.13, 0.17, 0.04), c: '#3b3440', at: [0, 2.05, 1.86] },
    { g: box(2.2, 0.11, 0.14, 0.03), c: red, low: dark, at: [0, 1.94, 1.86] },
    { g: box(1.86, 0.1, 0.1, 0.03), c: red, low: dark, at: [0, 1.58, 1.86] },
    { g: box(0.2, 0.3, 0.06, 0.02), c: '#ffe08a', glow: 0.2, at: [0, 1.76, 1.88] },
    ...bellBits('frame').map((b) => shrink(b, 1.12, [0, 0, -0.85])),
    // A cherry tree bent by the wind.
    { g: pipe([[-1.5, 0, -0.5], [-1.62, 0.5, -0.45], [-1.42, 0.95, -0.55], [-1.55, 1.4, -0.6]], 0.085, 9), c: '#8d6247', low: '#5f3f33' },
    { g: pipe([[-1.5, 0.85, -0.5], [-1.2, 1.1, -0.3], [-1.02, 1.28, -0.22]], 0.045, 7), c: '#7c543d' },
    ...([[-1.6, 1.62, -0.62, 0.5], [-1.05, 1.42, -0.2, 0.33], [-1.95, 1.42, -0.42, 0.34], [-1.4, 1.95, -0.6, 0.32]] as const).map(([x, y, z, s], i): Bit => ({ g: lump(s, `cherry-${i}`, 0.2), c: blossom[0]!, low: blossom[1]!, glow: 0.05, at: [x, y, z], size: [1.1, 0.75, 1.05] })),
    ...Array.from({ length: 14 }, (): Bit => ({ g: ball(0.035, 6, 4), c: blossom[0]!, at: around(random() * TAU, random() * r * 0.8, 0.012), size: [1, 0.25, 0.7] })),
    ...[[1.55, -0.5], [1.3, 1.05]].flatMap(([x, z]) => shapeBits('lantern').map((b) => shrink(b, 0.6, [x!, 0, z!]))),
  ];
});
/** What swings when it rings, around the point where it hangs. */
export const summitBell = () => keep('sky:bell', () => bellBits('bell').map((b) => shrink(b, 1.12, [0, 0, 0])));

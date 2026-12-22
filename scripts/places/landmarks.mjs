// The public places of the island. +z is the front; sizes in tiles, a spirit is 1.55 tall. Same footprints as ever: people walk around them.
import { boulder } from './kit.mjs';
import { awning, bank, barrel, blades, bowl, crate, curls, hip, lights, noren, pine, stool, tray, trunk, C, TAU, V, ball, beam, box, chochin, clamp, cylinder, flower, foliage, footing, gable, grain, jar, lathe, lerp, mossy, nail, noise, planks, plaque, post, rgb, rock, rope, sheet, shimenawa, shoji, smoothstep, steps, toro, tube, wall } from './parts.mjs';
import * as THREE from 'three';
import { blobs, crease, sculpt } from './kit.mjs';

/** Rafters and purlins under a gable: the frame that carries the roof. */
const frame = (m, x, z, y, { w = 0.07, h = 0.085, color = C.dark, out = 0.12 } = {}) => {
  for (const s of [-1, 1]) {
    m.put(beam([[-x - out, y, s * z], [x + out, y, s * z]], w, h), color, { paint: grain('x') });
    m.put(beam([[s * x, y - h * 0.9, -z - out], [s * x, y - h * 0.9, z + out]], w * 0.9, h * 0.9), color, { paint: grain('z') });
    for (const t of [-1, 1]) nail(m, [s * x, y, t * (z + w / 2)], 0.014);
  }
};

export const landmarks = {
  'lantern-post': (m) => {
    m.put(lathe([[0, 0], [0.185, 0], [0.20, 0.02], [0.195, 0.065], [0.13, 0.085], [0.125, 0.16], [0.10, 0.18], [0, 0.18]], 8, { hard: 0.4 }), C.stone, { paint: mossy(0.8) });
    m.put(box(0.095, 1.0, 0.095, { n: 7 }).translate(0, 0.12, 0), C.dark, { paint: grain('y') });
    for (const y of [0.18, 0.3]) m.put(box(0.112, 0.022, 0.112).translate(0, y, 0), C.iron, { mat: 'iron' });
    m.put(beam([[-0.08, 1.045, 0], [0.13, 1.05, 0], [0.37, 1.075, 0]], 0.062, 0.062, { n: 6 }), C.dark, { paint: grain('x') });
    m.put(beam([[0.03, 0.80, 0], [0.13, 0.94, 0], [0.24, 1.03, 0]], 0.038, 0.045, { n: 5 }), C.wood);
    nail(m, [0, 1.045, 0.05], 0.016);
    m.at([0.10, 0, 0], 0, () => gable(m, { w: 0.255, d: 0.185, top: 1.27, eave: 1.135, color: C.green, cols: 6, rows: 3, rafters: 4, high: 0.05, ends: 0.62, thick: 0.018, lift: 0.025 }));
    m.put(box(0.40, 0.05, 0.06).translate(0.10, 1.09, 0), C.wood);
    m.at([0.271, 1.055, 0], 0, () => chochin(m, 0.128, 0.24, { ribs: 8, cord: 0.02 }));
  },
  well: (m) => {
    // Rings of cut stone, each block a little out of line.
    const r = m.random;
    for (let k = 0; k < 4; k++) {
      const n = 13, high = 0.105, out = 0.455 - k * 0.012;
      for (let i = 0; i < n; i++) {
        const a = ((i + (k % 2) * 0.5) / n) * TAU;
        m.put(box(TAU * out / n - 0.012, high - 0.008, 0.15 + r() * 0.012, { b: 0.020, n: 2 }).rotateX((r() - 0.5) * 0.05).translate(0, k * high + 0.05, out + (r() - 0.5) * 0.012).rotateY(a), r() > 0.75 ? C.stone2 : C.stone, { vary: 0.12, paint: mossy(0.7) });
      }
    }
    m.put(lathe([[0.37, 0.02], [0.60, 0], [0.61, 0.03], [0.54, 0.065], [0.37, 0.065]], 22, { hard: 0.5, wave: (a) => 1 + 0.025 * Math.sin(a * 5) }), C.stone2, { paint: mossy(0.8) });
    for (let i = 0; i < 9; i++) m.put(box(TAU * 0.46 / 9 - 0.01, 0.05, 0.19, { b: 0.017, n: 3 }).translate(0, 0.47, 0.452).rotateY((i / 9) * TAU), '#bcbdb0', { vary: 0.08, paint: mossy(0.35) });
    m.put(lathe([[0.36, 0.5], [0.37, 0.05]], 22, { hard: 0 }).scale(1, 1, 1), '#6d7168', { mat: 'leaf' });
    m.put(new THREE.CircleGeometry(0.385, 26).rotateX(-Math.PI / 2).translate(0, 0.30, 0), '#5fa39a', { mat: 'water', vary: 0, ao: 0.4 });
    for (const s of [-1, 1]) {
      m.put(box(0.10, 1.32, 0.10, { n: 8 }).translate(s * 0.52, 0.02, 0), C.dark, { paint: grain('y') });
      m.put(box(0.118, 0.06, 0.118).translate(s * 0.52, 0.50, 0), C.iron, { mat: 'iron' });
      m.put(beam([[s * 0.52, 1.10, -0.02], [s * 0.52, 1.24, -0.2]], 0.04, 0.045), C.wood); m.put(beam([[s * 0.52, 1.10, 0.02], [s * 0.52, 1.24, 0.2]], 0.04, 0.045), C.wood);
      m.put(beam([[s * 0.52, 1.285, -0.27], [s * 0.52, 1.285, 0.27]], 0.065, 0.06), C.dark, { paint: grain('z') });
      nail(m, [s * 0.52, 1.05, 0.055]);
    }
    // The pulley, its rope and the bucket.
    m.put(cylinder(0.032, 0.032, 1.2, 10).rotateZ(Math.PI / 2).translate(0.6, 1.05, 0), C.wood);
    m.put(lathe([[0, -0.05], [0.10, -0.05], [0.105, -0.035], [0.075, -0.012], [0.075, 0.012], [0.105, 0.035], [0.10, 0.05], [0, 0.05]], 16).rotateZ(Math.PI / 2).translate(0, 1.05, 0), C.wood);
    m.put(rope([[0.01, 1.05, 0.078], [0.012, 0.9, 0.078], [0.0, 0.76, 0.03]], 0.022, 9, { n: 20, sides: 4 }), C.straw);
    m.put(tube([[-0.105, 0.63, 0.02], [-0.095, 0.73, 0.02], [0, 0.785, 0.02], [0.095, 0.73, 0.02], [0.105, 0.63, 0.02]], 0.009, { n: 12, sides: 6 }), C.iron, { mat: 'iron' });
    for (let i = 0; i < 14; i++) m.put(beam([[0, 0.47, 0.082], [0, 0.645, 0.108]], 0.044, 0.014, { b: 0.003, n: 2 }).rotateY((i / 14) * TAU).translate(0, 0, 0.02), C.pale, { vary: 0.13, paint: grain('y') });
    for (const [y, k] of [[0.505, 0.091], [0.60, 0.105]]) m.put(new THREE.TorusGeometry(k, 0.007, 5, 20).rotateX(Math.PI / 2).translate(0, y, 0.02), C.gold, { mat: 'brass' });
    m.put(cylinder(0.082, 0.082, 0.02, 14).translate(0, 0.475, 0.02), C.wood);
    gable(m, { w: 0.605, d: 0.34, top: 1.545, eave: 1.315, color: C.green, cols: 11, rows: 4, rafters: 7, high: 0.07, ends: 0.8, thick: 0.026, lift: 0.045 });
    m.put(beam([[-0.60, 1.475, 0], [0.60, 1.475, 0]], 0.055, 0.06), C.dark);
    for (const s of [-1, 1]) m.put(box(0.05, 0.16, 0.05).translate(s * 0.52, 1.30, 0), C.dark);
    // By the well: a ladle on a stone, a jar, flat stones to step on.
    m.put(rock(0.13, r, { squash: [1.15, 0.28, 0.8] }).translate(-0.52, 0.03, 0.40), C.stone, { paint: mossy(0.9) });
    jar(m, [0.42, 0, 0.41], 0.085, 0.17, { color: '#a5633f', clay: '#8a4b31' });
  },
  'island-shrine': (m) => {
    // The stone floor, the steps, the veranda.
    footing(m, 2.78, 2.02, 0.13, { z: -0.10, size: 0.30 });
    steps(m, 1.05, 0.40, 0.20, 2, 0.88);
    m.put(box(0.95, 0.19, 0.16, { n: 6 }).translate(0, 0, 0.86), C.stone);
    planks(m, -1.24, 1.24, -1.0, 0.80, 0.245, { across: 0.14, thick: 0.035 });
    for (const [a, b] of [[[-1.26, 0.19, 0.80], [1.26, 0.19, 0.80]], [[-1.26, 0.19, -1.0], [1.26, 0.19, -1.0]]]) m.put(beam([a, b], 0.05, 0.075), C.wood, { paint: grain('x') });
    for (const s of [-1, 1]) m.put(beam([[s * 1.25, 0.19, -1.0], [s * 1.25, 0.19, 0.80]], 0.05, 0.075), C.wood, { paint: grain('z') });
    // Vermilion pillars, with black feet.
    for (const x of [-1.04, 1.04]) for (const z of [-0.82, 0.66]) post(m, [x, 0.245, z], 1.02, 0.115, { round: true, color: C.vermilion, base: false });
    for (const x of [-0.42, 0.42]) post(m, [x, 0.245, 0.66], 1.0, 0.10, { round: true, color: C.vermilion, base: false });
    frame(m, 1.04, 0.66, 1.285, { color: C.vermilion, w: 0.075 });
    for (const s of [-1, 1]) m.put(beam([[-1.16, 1.285, -0.82], [1.16, 1.285, -0.82]], 0.075, 0.085), C.vermilion);
    m.put(beam([[-1.10, 1.14, 0.66], [1.10, 1.14, 0.66]], 0.045, 0.06), C.vermilion);
    // Brackets on the pillars, painted at the ends.
    for (const x of [-1.04, -0.42, 0.42, 1.04]) for (const [y, w] of [[1.335, 0.10], [1.375, 0.20]]) { m.put(box(w, 0.036, 0.10, { b: 0.008 }).translate(x, y, 0.68), C.wood); if (w > 0.1) for (const s of [-1, 1]) m.put(box(0.012, 0.026, 0.07, { b: 0.003 }).translate(x + s * w / 2, y + 0.005, 0.68), C.cream); }
    // The hall.
    m.at([0, 0.245, -0.22], 0, () => {
      for (const s of [-1, 1]) m.at([s * 0.68, 0, 0], 0, () => wall(m, 0.60, 1.04, { skirt: 0.26 }));
      m.put(beam([[-0.99, 0.93, 0.03], [0.99, 0.93, 0.03]], 0.05, 0.06), C.dark); m.put(beam([[-0.40, 0.03, 0.03], [0.40, 0.03, 0.03]], 0.06, 0.05), C.dark);
    });
    for (const s of [-1, 1]) m.at([s * 1.0, 0.245, -0.53], Math.PI / 2, () => wall(m, 0.58, 1.04, { skirt: 0.26 }));
    m.at([0, 0.245, -0.82], 0, () => wall(m, 2.0, 1.04, { skirt: 0.26 }));
    for (const s of [-1, 1]) m.at([s * 0.60, 0.29, -0.155], 0, () => shoji(m, 0.40, 0.84, { cols: 3, rows: 5, skirt: 0.16 }));
    // Inside, in the half light: the altar with its mirror between two branches.
    m.put(box(0.62, 0.30, 0.26).translate(0, 0.245, -0.60), '#7a3b2a', { mat: 'lacquer' });
    m.put(box(0.70, 0.03, 0.30).translate(0, 0.545, -0.60), C.gold, { mat: 'brass' });
    m.put(lathe([[0, 0], [0.12, 0], [0.13, 0.012], [0.12, 0.024], [0, 0.024]], 20).rotateX(Math.PI / 2).translate(0, 0.74, -0.58), '#e9dfb4', { mat: 'brass' });
    m.put(box(0.10, 0.06, 0.06).translate(0, 0.575, -0.58), C.dark);
    for (const s of [-1, 1]) { jar(m, [s * 0.22, 0.575, -0.58], 0.04, 0.09, { color: C.white, lid: null }); foliage(m, [s * 0.22, 0.74, -0.58], 0.075, { squash: [0.7, 1, 0.6], tufts: 22, long: 0.5 }); }
    // The offering box: slats on top, brass corners, then the bell with its long cord.
    m.at([0, 0.245, 0.42], 0, () => {
      m.put(box(0.58, 0.24, 0.30, { b: 0.012 }), '#8a4a2f', { paint: grain('x') });
      for (let i = 0; i < 9; i++) m.put(beam([[lerp(-0.25, 0.25, i / 8), 0.255, -0.13], [lerp(-0.25, 0.25, i / 8), 0.255, 0.13]], 0.026, 0.024), C.pale, { vary: 0.1 });
      for (const s of [-1, 1]) { m.put(beam([[-0.30, 0.262, s * 0.145], [0.30, 0.262, s * 0.145]], 0.03, 0.04), C.dark); m.put(beam([[s * 0.292, 0.262, -0.15], [s * 0.292, 0.262, 0.15]], 0.03, 0.04), C.dark); for (const y of [0.01, 0.17]) m.put(box(0.06, 0.05, 0.316).translate(s * 0.275, y, 0), C.gold, { mat: 'brass' }); }
      flower(m, 0.065, { y: 0.13, z: 0.155, color: C.gold });
    });
    m.put(rope([[0, 1.13, 0.70], [0.004, 0.9, 0.71], [0, 0.66, 0.72]], 0.05, 5, { n: 26, sides: 5, strands: 3 }), '#d9b98a');
    m.put(rope([[0.0, 1.13, 0.705], [0.006, 0.9, 0.715], [0, 0.66, 0.725]], 0.052, 5.2, { n: 26, sides: 5, strands: 1 }), '#c33d2e');
    m.put(ball(0.085, [1, 0.92, 1], 16).translate(0, 1.20, 0.70), C.gold, { mat: 'brass' });
    m.put(new THREE.TorusGeometry(0.086, 0.009, 6, 20).rotateX(Math.PI / 2).translate(0, 1.195, 0.70), '#b57f2a', { mat: 'brass' });
    m.put(box(0.10, 0.012, 0.03).translate(0, 1.135, 0.76), C.ink);
    m.put(lathe([[0, 0], [0.034, 0], [0.045, 0.06], [0.030, 0.09], [0, 0.09]], 10).translate(0, 0.575, 0.722), '#c33d2e');
    // The straw rope between the middle pillars, the plaque, the lanterns.
    shimenawa(m, [-0.40, 1.10, 0.735], [0.40, 1.10, 0.735], { drop: 0.07, thick: 0.062, papers: 4, tassels: 3 });
    m.at([0, 1.40, 1.0], [0.16, 0, 0], () => plaque(m, 0.26, 0.20, { face: '#a5322a' }));
    for (const s of [-1, 1]) m.at([s * 1.04, 1.25, 0.80], 0, () => chochin(m, 0.088, 0.20, { cord: 0.05 }));
    gable(m, { w: 1.36, d: 0.98, z: -0.05, top: 1.945, eave: 1.40, back: 1.02, color: C.green, cols: 22, rows: 8, rafters: 15, high: 0.10, lift: 0.075 });
    // Closing the ends under the roof.
    for (const s of [-1, 1]) m.put(gableEnd(s * 1.03, -0.88, 0.76, 1.33, 1.86), C.plaster, { mat: 'leaf' });
    for (const s of [-1, 1]) m.put(beam([[s * 1.045, 1.36, -0.06], [s * 1.045, 1.80, -0.06]], 0.06, 0.05, { up: [0, 0, 1] }), C.vermilion);
    m.at([-1.21, 0, 0.99], 0.2, () => toro(m, 0.62)); m.at([1.21, 0, 0.99], -0.2, () => toro(m, 0.62));
  },

  arcade: (m) => {
    const PURPLE = '#5d4378', DEEP = '#3b2b52', NEON = '#ff9ae0', SKY = '#8fd4ff';
    footing(m, 2.64, 1.80, 0.10, { size: 0.3, z: 0.02 });
    planks(m, -1.27, 1.27, -0.83, 0.88, 0.14, { across: 0.13, thick: 0.04 });
    for (const x of [-1.16, 1.16]) for (const z of [-0.72, 0.70]) post(m, [x, 0.14, z], 1.36, 0.10, { base: false, color: DEEP });
    for (const x of [-1.16, 1.16]) m.at([x, 0.14, -0.05], Math.PI / 2, () => wall(m, 1.30, 1.36, { color: PURPLE, skirt: 0.3, frame: C.gold }));
    m.at([0, 0.14, -0.72], 0, () => wall(m, 2.24, 1.36, { color: PURPLE, skirt: 0.3, frame: C.gold }));
    // The front: two bright windows and the way in between them.
    m.at([0, 0.14, 0.30], 0, () => {
      for (const s of [-1, 1]) m.at([s * 0.80, 0, 0], 0, () => { wall(m, 0.66, 1.36, { color: PURPLE, skirt: 0.28, frame: C.gold }); m.at([0, 0.34, 0.04], 0, () => shoji(m, 0.50, 0.62, { cols: 3, rows: 3, color: DEEP, lit: 'cool', paper: '#f3b5dd', back: false })); });
      for (const s of [-1, 1]) m.put(box(0.08, 1.36, 0.09, { n: 7 }).translate(s * 0.44, 0, 0.01), DEEP);
      m.put(box(1.0, 0.09, 0.1).translate(0, 1.0, 0.01), DEEP); m.put(box(0.88, 0.28, 0.05).translate(0, 1.09, 0), PURPLE);
      m.at([0, 0.99, 0.055], 0, () => noren(m, 0.84, 0.26, { strips: 4, color: '#8a5fb0' }));
      // Neon around the two windows and up the posts of the door.
      for (const s of [-1, 1]) { const x = s * 0.80, w = 0.275, y0 = 0.325, y1 = 0.975, z = 0.075; m.put(tube([[x - w, y0, z], [x - w, y1, z], [x + w, y1, z], [x + w, y0, z], [x - w, y0, z]].flatMap(([a, b, c], i, all) => (i ? [[lerp(all[i - 1][0], a, 0.03), lerp(all[i - 1][1], b, 0.03), c], [lerp(all[i - 1][0], a, 0.97), lerp(all[i - 1][1], b, 0.97), c]] : [])), 0.009, { n: 44, sides: 6 }), s < 0 ? NEON : SKY, { mat: 'cool', ao: 0 }); m.put(tube([[s * 0.44, 0.04, 0.064], [s * 0.44, 0.96, 0.064]], 0.008, { n: 3, sides: 6 }), '#ffe08a', { mat: 'cool', ao: 0 }); }
    });
    // Two cabinets inside, their screens on, and a machine of toys by the door.
    for (const s of [-1, 1]) m.at([s * 0.21, 0.14, -0.35], 0, () => cabinet(m, s < 0 ? '#c4486b' : '#3f79b8', s < 0 ? SKY : '#ffd0f0'));
    m.at([-0.86, 0.14, 0.62], 0.12, () => {
      m.put(box(0.22, 0.20, 0.20), '#c4486b', { mat: 'lacquer' }); m.put(box(0.07, 0.05, 0.02).translate(-0.04, 0.04, 0.10), C.ink); m.put(cylinder(0.024, 0.024, 0.02, 10).rotateX(Math.PI / 2).translate(0.05, 0.12, 0.10), C.gold, { mat: 'brass' });
      m.put(box(0.20, 0.20, 0.18, { b: 0.03 }).translate(0, 0.20, 0), '#d9ecf2', { mat: 'glaze' }); m.put(box(0.23, 0.05, 0.21).translate(0, 0.40, 0), '#c4486b', { mat: 'lacquer' });
      for (let i = 0; i < 9; i++) m.put(ball(0.032, [1, 1, 1], 8).translate(-0.065 + (i % 3) * 0.065, 0.235 + Math.floor(i / 3) * 0.055, 0.082), ['#ffcf56', '#7fd0c0', '#ff8fa8', '#8fb2ff'][i % 4], { mat: 'lacquer' });
    });
    m.put(box(0.80, 0.012, 0.42, { b: 0.004, n: 5 }).translate(0, 0.14, 0.62), '#a8405a'); for (const s of [-1, 1]) m.put(box(0.80, 0.014, 0.03, { b: 0.003 }).translate(0, 0.14, 0.62 + s * 0.18), C.gold);
    // The small roof over the door with its bulbs, the great roof, the sign with a star.
    m.at([0, 0, 0], 0, () => half(m, { w: 1.29, y0: 1.24, z0: 0.40, y1: 1.05, z1: 0.93, color: C.navy, cols: 21, rows: 3 }));
    for (const s of [-1, 1]) { m.put(beam([[s * 1.16, 1.0, 0.70], [s * 1.16, 1.13, 0.40]], 0.05, 0.05), DEEP); m.at([s * 0.99, 1.02, 0.80], 0, () => chochin(m, 0.075, 0.17, { cord: 0.03, paper: '#ffd9ee', band: '#a13f86' })); }
    lights(m, [-1.20, 1.03, 0.955], [1.20, 1.03, 0.955], 15, { drop: 0.012, r: 0.018, colors: [NEON, SKY, '#ffe08a'], mat: 'cool' });
    for (const s of [-1, 1]) m.put(beam([[-1.24, 1.48, s * 0.70], [1.24, 1.48, s * 0.70]], 0.08, 0.09), DEEP);
    gable(m, { w: 1.29, d: 0.80, back: 0.84, top: 1.98, eave: 1.52, color: C.navy, cols: 21, rows: 6, rafters: 13, high: 0.10, lift: 0.065 });
    for (const s of [-1, 1]) m.put(gableEnd(s * 1.14, -0.72, 0.72, 1.5, 1.92), PURPLE, { mat: 'leaf' });
    m.at([0, 1.60, 0.80], [-0.05, 0, 0], () => {
      m.put(box(0.76, 0.27, 0.05).translate(0, -0.135, 0), DEEP, { mat: 'lacquer' });
      for (const s of [-1, 1]) { m.put(box(0.80, 0.022, 0.07).translate(0, s * 0.135 - 0.011, 0), C.gold, { mat: 'brass' }); m.put(box(0.022, 0.27, 0.07).translate(s * 0.39, -0.135, 0), C.gold, { mat: 'brass' }); }
      star(m, 0.088, 0, 0, 0.035, NEON); for (const s of [-1, 1]) star(m, 0.030, s * 0.115, -0.06, 0.035, '#ffe08a');
      // Two small monsters of the old games, one dot of light at a time, and a tube of neon all around.
      const PIXELS = ['.#....#.', '..#..#..', '.######.', '.##..##.', '########', '#.####.#', '#.#..#.#', '..#..#..'];
      for (const s of [-1, 1]) PIXELS.forEach((line, y) => [...line].forEach((dot, x) => { if (dot === '#') m.put(box(0.0175, 0.0175, 0.014, { b: 0.002, n: 1 }).translate(s * 0.255 + (x - 3.5) * 0.0195, 0.060 - y * 0.0195, 0.034), s < 0 ? SKY : '#a8ffcf', { mat: 'cool', ao: 0, dirt: 0 }); }));
      m.put(tube([[-0.362, -0.112, 0.036], [0.362, -0.112, 0.036]], 0.0065, { n: 4, sides: 6 }), NEON, { mat: 'cool', ao: 0 }); m.put(tube([[-0.362, 0.106, 0.036], [0.362, 0.106, 0.036]], 0.0065, { n: 4, sides: 6 }), NEON, { mat: 'cool', ao: 0 });
      for (const s of [-1, 1]) m.put(tube([[s * 0.366, -0.112, 0.036], [s * 0.366, 0.106, 0.036]], 0.0065, { n: 2, sides: 6 }), SKY, { mat: 'cool', ao: 0 });
    });
  },
  'covered-market': (m) => {
    footing(m, 4.40, 2.62, 0.13, { size: 0.36 });
    planks(m, -2.08, 2.08, -1.19, 1.19, 0.18, { across: 0.17, thick: 0.05 });
    m.put(box(0.62, 0.07, 0.16, { n: 4 }).translate(0, 0.10, 1.24), C.wood);
    for (const x of [-2.0, 0, 2.0]) for (const z of [-1.08, 0.98]) if (x || z > 0) post(m, [x, 0.18, z], 1.62, 0.13, { base: false });
    m.at([0, 0.18, -1.08], 0, () => wall(m, 3.88, 1.60, { skirt: 0.5 }));
    for (const s of [-1, 1]) m.at([s * 2.0, 0.18, -0.55], Math.PI / 2, () => wall(m, 0.96, 1.60, { skirt: 0.5 }));
    // Shelves behind, with jars and folded cloth.
    for (const y of [0.98, 1.30]) { m.put(box(3.5, 0.03, 0.24, { n: 12 }).translate(0, y, -0.94), C.pale, { paint: grain('x') }); for (const x of [-1.6, -0.6, 0.6, 1.6]) m.put(beam([[x, y - 0.12, -1.04], [x, y - 0.01, -0.86]], 0.03, 0.03), C.wood); }
    for (let i = 0; i < 9; i++) { const x = -1.6 + i * 0.4; if (i % 3 !== 2) jar(m, [x, 1.01, -0.93], 0.075, 0.18, { color: ['#7f9fb8', '#b8694c', '#6f9c8c', '#c79a4a'][i % 4] }); else for (let k = 0; k < 4; k++) m.put(box(0.24, 0.035, 0.17).translate(x, 1.01 + k * 0.036, -0.93), ['#b8566a', '#5f7fae', '#d9b25c', '#6f9c7c'][k]); }
    for (let i = 0; i < 8; i++) m.put(tube([[-1.65 + i * 0.47, 1.33, -0.93], [-1.65 + i * 0.47, 1.33, -0.80]], 0.05, { n: 3, sides: 8 }), ['#b8566a', '#5f7fae', '#d9b25c'][i % 3]);
    // The two counters.
    for (const [x, set] of [[-1.05, 0], [1.05, 1]]) m.at([x, 0.18, 0.42], 0, () => {
      m.put(box(1.42, 0.05, 0.56, { n: 8 }).translate(0, 0.44, 0), C.pale, { paint: grain('x') });
      for (let i = 0; i < 10; i++) m.put(box(0.135, 0.42, 0.03, { b: 0.005, n: 3 }).translate(-0.63 + i * 0.14, 0.02, 0.22), C.wood, { vary: 0.14, paint: grain('y') });
      for (const s of [-1, 1]) m.put(box(0.06, 0.44, 0.48).translate(s * 0.66, 0, 0), C.dark);
      if (!set) { for (let i = 0; i < 4; i++) jar(m, [-0.50 + i * 0.25, 0.49, 0.02 + (i % 2) * 0.1], 0.085, 0.17 + (i % 2) * 0.03, { color: ['#4f9a94', '#c0603f', '#c79a4a', '#7389b8'][i] }); bowl(m, [0.55, 0.49, 0.08], 0.085, { color: '#4f7fae', food: null }); }
      else { tray(m, [-0.44, 0.49, 0.04], 0.40, 0.34, '#e08a2f', { leaf: '#4f8a42' }); tray(m, [0.02, 0.49, 0.04], 0.40, 0.34, '#c8443a', { leaf: '#4f8a42' }); tray(m, [0.47, 0.49, 0.04], 0.36, 0.34, '#8fb05a', { r: 0.05, n: 3 }); }
    });
    crate(m, [-1.72, 0.18, 0.92], 0.34, 0.20, 0.26, { turn: 0.15 }); crate(m, [-1.70, 0.38, 0.90], 0.26, 0.16, 0.20, { turn: -0.2 }); crate(m, [1.62, 0.18, 0.98], 0.32, 0.20, 0.26, { turn: -0.2 });
    barrel(m, [1.78, 0.18, 0.62], 0.13, 0.32, { mark: '#c94f3d' }); barrel(m, [0.0, 0.18, -0.72], 0.17, 0.42, { mark: '#4f7fae' }); barrel(m, [0.37, 0.18, -0.74], 0.17, 0.42, { mark: '#c94f3d' });
    for (const s of [-1, 1]) m.at([s * 0.28, 0.18, 0.70], 0, () => sack(m, 0.13, 0.24, s < 0 ? '#e9dcb4' : '#d2a15c'));
    // Beams, the awning in stripes, the great roof, the lanterns.
    frame(m, 2.0, 1.03, 1.80, { w: 0.10, h: 0.11 });
    for (const x of [-1, 1]) m.put(beam([[x, 1.76, -1.08], [x, 1.76, 0.98]], 0.07, 0.08), C.dark);
    awning(m, 2.14, [1.86, 1.02], [1.66, 1.36], ['#f0dcae', '#c65a47', '#f0dcae', '#5f9a84'], { stripes: 16, drop: 0.12 });
    for (const s of [-1.5, 1.5, -0.5, 0.5]) m.at([s, 1.72, 0.84], 0, () => chochin(m, 0.105, 0.22, { cord: 0.05 }));
    gable(m, { w: 2.16, d: 1.20, back: 1.24, z: -0.03, top: 2.53, eave: 1.87, color: C.green, cols: 27, rows: 8, rafters: 19, high: 0.13, lift: 0.09 });
    for (const s of [-1, 1]) m.put(gableEnd(s * 1.96, -1.05, 1.0, 1.84, 2.44), C.plaster, { mat: 'leaf' });
    for (const s of [-1, 1]) { m.put(beam([[s * 1.98, 1.95, -0.6], [s * 1.98, 1.95, 0.6]], 0.05, 0.07), C.dark); m.put(box(0.05, 0.5, 0.07).translate(s * 1.98, 1.88, -0.03), C.dark); }
    m.at([0, 1.86, 1.20], [0.1, 0, 0], () => plaque(m, 0.42, 0.26, { face: '#2f6a55' }));
  },
  'ferry-pier': (m) => {
    // The deck stands at 0.15; the feet go down into the edge of the island and into the void.
    planks(m, -0.66, 0.66, -0.52, 3.08, 0.15, { across: 0.165, thick: 0.05, n: 1, along: 'x', color: '#b98254' });
    for (const s of [-1, 1]) m.put(beam([[s * 0.60, 0.075, -0.54], [s * 0.60, 0.075, 3.10]], 0.09, 0.10, { n: 14 }), C.wood, { paint: grain('z') });
    for (const s of [-1, 1]) for (const z of [-0.40, 0.90, 2.05, 2.98]) m.at([s * 0.68, 0, z], 0, () => {
      m.put(box(0.115, 0.52, 0.115, { n: 4 }).translate(0, 0.06, 0), C.dark, { paint: grain('y') });
      m.put(box(0.135, 0.035, 0.135).translate(0, 0.50, 0), C.gold, { mat: 'brass' }); m.put(lathe([[0.07, 0.58], [0.065, 0.60], [0.02, 0.64], [0, 0.645]], 8), C.dark);
      m.put(rock(0.13, m.random, { squash: [0.95, 0.75, 0.95], detail: 1 }).translate(0, -0.02, 0), C.stone2); m.put(rock(0.10, m.random, { squash: [0.95, 0.9, 0.95], detail: 1 }).translate(0, -0.17, 0), C.stone);
    });
    for (const s of [-1, 1]) for (const [a, b] of [[-0.40, 0.90], [0.90, 2.05], [2.05, 2.98]]) for (const y of [0.45, 0.31]) m.put(rope([0, 0.25, 0.5, 0.75, 1].map((t) => [s * 0.68, y - 0.07 * 4 * t * (1 - t), lerp(a, b, t)]), 0.032, 12, { n: 20, sides: 4 }), C.straw);
    for (let i = 0; i < 3; i++) m.put(box(1.4 - i * 0.05, 0.06, 0.24, { b: 0.015, n: 6 }).translate(0, 0.015 + i * 0.022, -1.08 + i * 0.22), C.stone, { paint: mossy(0.7) });
    for (const s of [-1, 1]) { post(m, [s * 0.56, 0.15, 0.09], 1.03, 0.10, { base: false }); m.put(beam([[s * 0.56, 0.98, 0.10], [s * 0.56, 1.13, -0.10]], 0.045, 0.05), C.wood); m.put(beam([[s * 0.56, 0.98, 0.08], [s * 0.56, 1.13, 0.28]], 0.045, 0.05), C.wood); m.put(beam([[s * 0.56, 1.165, -0.42], [s * 0.56, 1.165, 0.30]], 0.06, 0.055), C.dark); }
    m.put(beam([[-0.74, 1.10, 0.09], [0.74, 1.10, 0.09]], 0.08, 0.09), C.dark, { paint: grain('x') });
    gable(m, { w: 0.80, d: 0.36, z: -0.17, top: 1.41, eave: 1.215, color: C.green, cols: 13, rows: 4, rafters: 9, high: 0.075, ends: 0.8, thick: 0.026, lift: 0.045 });
    m.at([0, 1.24, 0.21], [0.05, 0, 0], () => plaque(m, 0.27, 0.16, { face: '#2f6a55' }));
    for (const s of [-1, 1]) m.at([s * 0.62, 1.06, 0.15], 0, () => chochin(m, 0.082, 0.18, { cord: 0.04 }));
    crate(m, [-0.42, 0.15, 1.02], 0.32, 0.18, 0.26, { turn: 0.1 }); crate(m, [-0.40, 0.33, 1.0], 0.22, 0.14, 0.18, { turn: -0.25 }); jar(m, [0.46, 0.15, 0.90], 0.105, 0.19, { color: '#5f9a8a' });
    m.put(new THREE.TorusGeometry(0.10, 0.022, 6, 18).rotateX(Math.PI / 2).translate(0.40, 0.175, 2.55), C.straw); m.put(new THREE.TorusGeometry(0.085, 0.022, 6, 16).rotateX(Math.PI / 2).translate(0.405, 0.21, 2.545), C.straw);
    m.put(cylinder(0.06, 0.05, 0.20, 12).translate(-0.42, 0.15, 2.60), C.iron, { mat: 'iron' }); m.put(cylinder(0.078, 0.078, 0.04, 12).translate(-0.42, 0.33, 2.60), C.iron, { mat: 'iron' }); m.put(new THREE.TorusGeometry(0.065, 0.017, 6, 16).rotateX(Math.PI / 2 + 0.1).translate(-0.42, 0.24, 2.60), C.straw);
  },
  'greater-torii': (m) => {
    const RED = C.vermilion;
    for (const s of [-1, 1]) {
      // The feet hold the pillars in the open sky.
      // Each on its own crag: boulders packed around a dark core, a worn base stone, moss and grass on top.
      m.at([s * 1.63, 0, 0], s * 0.6, () => {
        m.put(lathe([[0, -0.86], [0.10, -0.80], [0.27, -0.45], [0.36, -0.12], [0.30, 0.0], [0, 0.0]], 12, { hard: 0 }), '#5a5048', { dirt: 0 });
        for (const [y, r, n, k] of [[-0.13, 0.36, 8, 0.36], [-0.38, 0.27, 6, 0.34], [-0.62, 0.15, 4, 0.30]]) for (let i = 0; i < n; i++) {
          const a = (i + (y < -0.3 ? 0.5 : 0) + 0.3 * m.random()) / n * TAU, w = k * (0.85 + 0.35 * m.random());
          m.put(boulder(m.random, { detail: 2 }).scale(w, w * 0.92, w * 0.82).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * r, y - 0.03 * m.random(), Math.sin(a) * r), i % 3 ? '#b3aca0' : '#c4bbaa', { vary: 0.10, paint: mossy(1.1) });
        }
        for (const [x, z, h] of [[0.02, 0.0, 0.42], [-0.12, 0.09, 0.28]]) m.put(boulder(m.random, { detail: 2 }).scale(0.20, h, 0.19).translate(x, -0.86, z), '#a8a196', { vary: 0.08 });
        m.put(lathe([[0, 0.02], [0.36, 0.02], [0.385, 0.06], [0.38, 0.13], [0.33, 0.20], [0.295, 0.26], [0.29, 0.31], [0.24, 0.33], [0, 0.33]], 26, { hard: 0.12, wave: (a, y) => 1 + 0.02 * Math.sin(a * 4 + y * 5) }), C.stone, { paint: mossy(0.7) });
        for (let i = 0; i < 9; i++) { const a = i * 2.4, e = 0.40 + 0.05 * m.random(); foliage(m, [Math.cos(a) * e, 0.03, Math.sin(a) * e], 0.07 + 0.03 * m.random(), { squash: [1.3, 0.75, 1.1], tufts: 14, long: 0.45, mat: 'matte' }); }
      });
      const x = (y) => s * lerp(1.63, 1.42, y / 3.9);
      m.put(tube([[x(0.30), 0.30, 0], [x(2.0), 2.0, 0], [x(3.86), 3.86, 0]], (t) => lerp(0.235, 0.195, t), { n: 12, sides: 20, tip: false }), RED, { mat: 'lacquer', paint: (p, _n, c) => { if (p.y < 1.12) c.set(C.ink); } });
      for (const [y, k] of [[1.13, 0.245], [0.36, 0.26]]) m.put(lathe([[k - 0.03, 0], [k, 0.012], [k, 0.05], [k - 0.03, 0.062]], 20).translate(x(y), y, 0), C.gold, { mat: 'brass' });
      m.put(lathe([[0.19, 0], [0.27, 0.05], [0.27, 0.09], [0.2, 0.10]], 18).translate(x(3.80), 3.77, 0), C.ink, { mat: 'lacquer' });
      for (const d of [-1, 1]) m.put(beam([[x(2.7) + d * 0.23, 2.86, 0], [x(2.7) + d * 0.23, 3.06, 0]], 0.10, 0.17, { up: [0, 0, 1] }), C.ink);
      m.at([s * 2.0, 2.90, 0], 0, () => chochin(m, 0.135, 0.31, { cord: 0.30, ribs: 10 }));
    }
    const curve = (y, w, lift) => Array.from({ length: 9 }, (_, i) => { const t = i / 4 - 1; return [t * w, y + lift * Math.abs(t) ** 2.6, 0]; });
    m.put(beam([[-2.10, 2.96, 0], [2.10, 2.96, 0]], 0.20, 0.24, { b: 0.025, n: 12 }), RED, { mat: 'lacquer' }); for (const s of [-1, 1]) m.put(box(0.03, 0.27, 0.23, { b: 0.01 }).translate(s * 2.10, 2.825, 0), C.gold, { mat: 'brass' });
    m.put(beam(curve(3.80, 2.42, 0.42), 0.34, 0.24, { b: 0.03, n: 16 }), RED, { mat: 'lacquer' }); m.put(beam(curve(3.945, 2.50, 0.43), 0.40, 0.055, { b: 0.012, n: 16 }), C.gold, { mat: 'brass' });
    m.put(beam(curve(4.06, 2.54, 0.44), 0.44, 0.18, { b: 0.03, n: 16 }), '#7c4a34', { mat: 'lacquer' });
    // Copper plates over the top beam, and the crests at the ends.
    m.put(beam(curve(4.185, 2.60, 0.45), 0.52, 0.09, { b: 0.035, n: 18 }), C.slate, { mat: 'roof' }); m.put(beam(curve(4.245, 2.58, 0.45), 0.13, 0.07, { b: 0.025, n: 18 }), C.slate, { mat: 'roof' });
    for (let i = -7; i <= 7; i++) { const t = i / 7.6; m.put(box(0.035, 0.018, 0.53, { b: 0.006 }).rotateZ(Math.sign(t) * Math.abs(t) ** 1.6 * 0.42).translate(t * 2.6, 4.23 + 0.45 * Math.abs(t) ** 2.6, 0), rgb(C.slate).multiplyScalar(1.3), { mat: 'roof' }); }
    for (const s of [-1, 1]) { m.put(box(0.05, 0.34, 0.50, { b: 0.015 }).rotateZ(-s * 0.36).translate(s * 2.575, 4.33, 0), C.gold, { mat: 'brass' }); }
    m.put(box(0.34, 0.60, 0.12).translate(0, 3.08, 0), RED);
    for (const z of [-1, 1]) m.at([0, 3.40, z * 0.10], z > 0 ? 0 : Math.PI, () => m.at([0, 0, 0.06], [-0.08, 0, 0], () => plaque(m, 0.56, 0.72, { face: '#3a2320' })));
    shimenawa(m, [-1.30, 2.72, 0.26], [1.30, 2.72, 0.26], { drop: 0.30, thick: 0.135, papers: 5, tassels: 4 });
    for (const s of [-1, 1]) m.put(new THREE.TorusGeometry(0.235, 0.045, 7, 20).rotateX(Math.PI / 2).translate(s * 1.485, 2.72, 0), C.straw);
    for (const [x, z, k] of [[-1.95, 0.22, 0.10], [1.36, 0.30, 0.09], [1.98, -0.12, 0.08]]) foliage(m, [x, 0.02, z], k, { squash: [1.2, 0.7, 1.1], tufts: 26, long: 0.4, mat: 'matte' });
  },
  'home-scaffold': (m) => scaffolding(m, 1.22, 0.92, 1.70, { home: true }),
  scaffold: (m) => scaffolding(m, 0.60, 0.43, 1.40, {}),
  'market-courtyard': (m) => {
    footing(m, 1.98, 0.86, 0.09, { size: 0.26 });
    planks(m, -0.92, 0.92, -0.38, 0.38, 0.15, { across: 0.155, thick: 0.06, along: 'z' });
    for (const s of [-1, 1]) for (const z of [-0.34, 0.34]) { m.put(box(0.07, 0.30, 0.07).translate(s * 0.90, 0.09, z), C.dark); m.put(box(0.09, 0.022, 0.09).translate(s * 0.90, 0.37, z), C.gold, { mat: 'brass' }); }
    for (const s of [-1, 1]) m.put(beam([[s * 0.90, 0.32, -0.40], [s * 0.90, 0.32, 0.40]], 0.045, 0.05), C.wood);
    crate(m, [-0.62, 0.15, -0.12], 0.38, 0.28, 0.34, { turn: 0.05 }); crate(m, [-0.18, 0.15, -0.16], 0.38, 0.27, 0.32, { turn: -0.06, color: '#c58d56' }); crate(m, [0.28, 0.15, -0.12], 0.40, 0.29, 0.33, { turn: 0.08 }); crate(m, [-0.24, 0.42, -0.14], 0.31, 0.21, 0.26, { turn: 0.2 });
    tray(m, [-0.50, 0.15, 0.24], 0.30, 0.20, '#e08a2f', { n: 4, k: 2, r: 0.038, leaf: '#4f8a42' }); m.at([0.02, 0.15, 0.24], 0, () => sack(m, 0.105, 0.20, '#e9dcb4')); m.at([0.22, 0.15, 0.26], 0, () => sack(m, 0.09, 0.16, '#d2a15c'));
    jar(m, [0.63, 0.15, 0.12], 0.10, 0.24, { color: '#5f9a8a' }); barrel(m, [-0.80, 0.15, 0.22], 0.10, 0.24, { mark: '#c94f3d' });
    m.at([0.78, 0, -0.06], 0, () => { m.put(cylinder(0.12, 0.12, 0.17, 8), C.stone); m.at([0, 0.15, 0], 0.3, () => toro(m, 0.62)); });
    for (const [x, z, k] of [[-1.03, -0.12, 0.15], [-0.98, 0.14, 0.12], [1.04, 0.10, 0.15], [0.98, 0.30, 0.13], [1.02, -0.2, 0.11]]) foliage(m, [x, 0.22 + (k - 0.12), z], k, { squash: [1, 0.95, 1], tufts: 60, long: 0.32, color: '#4b8a55', tip: '#a8c96a' });
    for (const [x, y, z] of [[-1.10, 0.33, -0.05], [-0.98, 0.30, 0.24], [1.10, 0.33, 0.18], [0.98, 0.33, 0.40]]) m.at([x, y, z], [-0.5, x > 0 ? 0.6 : -0.6, 0], () => flower(m, 0.045, { color: '#f0a5b5' }));
  },
  'resting-courtyard': (m) => {
    m.put(box(1.90, 0.09, 1.30, { b: 0.03, n: 9 }).translate(0, -0.05, 0), C.stone2);
    for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) { const w = 0.31, d = 0.315; m.put(box(w - 0.014 - m.random() * 0.012, 0.045, d - 0.014, { b: 0.014, n: 2 }).translate(-0.79 + i * 0.316, 0.035 + m.random() * 0.006, -0.475 + k * 0.317), m.random() > 0.7 ? C.stone2 : C.stone, { vary: 0.1, paint: mossy(0.6) }); }
    // The bench with its armrests, a cushion and a parcel; behind it the old pine.
    m.at([0, 0.075, -0.10], 0, () => {
      for (const s of [-1, 1]) { m.put(box(0.10, 0.36, 0.42, { b: 0.02 }).translate(s * 0.56, 0, 0), C.stone, { paint: mossy(0.6) }); m.put(beam([[s * 0.66, 0.36, -0.20], [s * 0.66, 0.72, -0.27]], 0.05, 0.05), C.dark); m.put(beam([[s * 0.68, 0.56, -0.24], [s * 0.68, 0.56, 0.18]], 0.055, 0.035), C.wood); m.put(box(0.045, 0.20, 0.045).translate(s * 0.68, 0.37, 0.15), C.dark); }
      for (let i = 0; i < 4; i++) m.put(beam([[-0.74, 0.385, -0.16 + i * 0.112], [0.74, 0.385, -0.16 + i * 0.112]], 0.100, 0.045, { b: 0.01, n: 8 }), C.board, { vary: 0.12, paint: grain('x') });
      for (let i = 0; i < 3; i++) m.put(beam([[-0.74, 0.50 + i * 0.095, -0.225 - i * 0.018], [0.74, 0.50 + i * 0.095, -0.225 - i * 0.018]], 0.032, 0.072, { b: 0.008, n: 8 }), C.board, { vary: 0.12, paint: grain('x') });
      m.put(box(0.32, 0.06, 0.32, { b: 0.026 }).translate(0.34, 0.405, 0.0), '#b8566a'); crate(m, [-0.30, 0.408, 0.02], 0.22, 0.11, 0.16, { turn: 0.2 }); bowl(m, [0.06, 0.408, 0.08], 0.05, { color: '#5f9a8a', food: '#a9b85a' });
    });
    m.put(box(0.46, 0.06, 0.20, { b: 0.02, n: 4 }).translate(0, 0.07, 0.42), '#c8c0a6');
    for (const [x, z, k] of [[-0.70, 0.30, 0.16], [0.70, 0.32, 0.18]]) { m.put(lathe([[0, 0], [0.09, 0], [0.13, 0.05], [0.145, 0.15], [0.16, 0.17], [0.15, 0.20], [0.12, 0.20], [0.12, 0.17], [0, 0.17]], 18, { hard: 0.8 }).translate(x, 0.08, z), '#4f8a86', { mat: 'glaze' }); foliage(m, [x, 0.38, z], k, { squash: [1.05, 0.9, 1.05], tufts: 85, long: 0.3, color: '#4b8a55', tip: '#a8c96a' }); for (let i = 0; i < 5; i++) { const a = i * 1.9; m.at([x + Math.cos(a) * k * 0.95, 0.42 + 0.05 * Math.sin(i * 2.3), z + Math.sin(a) * k * 0.95], [0, Math.PI / 2 - a, 0], () => flower(m, 0.04, { color: x < 0 ? '#f0a5b5' : C.cream })); } }
    for (const [x, z, k] of [[0.80, -0.56, 0.14], [0.45, -0.66, 0.11], [0.62, -0.42, 0.09]]) m.put(rock(k, m.random).translate(x, 0.06, z), C.stone2, { paint: mossy(0.8) });
    oldPine(m, 0.62, -0.68);
  },
  'shrine-courtyard': (m) => {
    m.put(lathe([[0, -0.04], [1.18, -0.04], [1.16, 0.10], [1.06, 0.19], [0.98, 0.19], [0.94, 0.09], [0, 0.09]], 30, { hard: 0.6, wave: (a) => 1 + 0.03 * Math.sin(a * 5) }).scale(1, 1, 0.80).translate(0, 0, 0.02), '#7f7a68', { paint: mossy(0.5) });
    m.put(lathe([[1.0, 0.02], [1.0, 0.19]], 30, { hard: 0 }).scale(0.97, 1, 0.75), '#6c6a5c', { mat: 'leaf' });
    m.put(pool(0.98, 0.72, 0.186), '#5f9f92', { mat: 'water', vary: 0, ao: 0.3 });
    bank(m, 1.03, 0.80, 19, 0.155, { y: 0.10, z: 0.02 });
    for (const [x, z, a, k] of [[-0.18, 0.20, 0.4, 1], [0.30, -0.10, 2.3, 0.85]]) koi(m, x, 0.19, z, a, 0.13 * k, k === 1 ? '#e8623c' : '#f3efe4');
    for (const [x, z, r] of [[0.42, 0.34, 0.085], [0.55, 0.22, 0.065], [-0.50, 0.02, 0.08], [-0.60, 0.16, 0.055]]) { m.put(pad(r, m.random() * 6).translate(x, 0.197, z), '#5f9a55', { mat: 'leaf', dirt: 0 }); if (r > 0.075) lotus(m, x + 0.02, 0.20, z, 0.055); }
    m.at([0.91, 0.10, -0.25], 0.3, () => toro(m, 0.68));
    for (const [x, z, k] of [[-0.84, 0.36, 0.14], [-0.98, 0.20, 0.11], [0.86, 0.26, 0.13], [-0.94, -0.46, 0.15]]) foliage(m, [x, 0.24, z], k, { squash: [1.1, 0.8, 1], tufts: 65, long: 0.32, color: '#4b8a55', tip: '#a8c96a' });
    blades(m, [0.70, 0.16, 0.52], 0.32, 12, {}); blades(m, [-0.42, 0.16, 0.66], 0.24, 9, {}); blades(m, [0.30, 0.16, -0.66], 0.30, 10, {});
    m.put(tube([[-1.0, 0.36, 0.52], [-0.72, 0.38, 0.40]], 0.022, { n: 4, sides: 9 }), C.bamboo);
    oldPine(m, 0.05, -0.62);
  },
  'night-market': (m) => {
    footing(m, 2.16, 1.44, 0.09, { size: 0.28 });
    planks(m, -1.02, 1.02, -0.66, 0.66, 0.13, { across: 0.13, thick: 0.045 });
    for (const x of [-0.98, 0.98]) for (const z of [-0.60, 0.60]) post(m, [x, 0.13, z], z > 0 ? 1.27 : 1.45, 0.075, { base: false });
    m.at([0, 0.13, -0.60], 0, () => { for (const s of [-1, 1]) m.at([s * 0.74, 0, 0], 0, () => wall(m, 0.42, 1.38, { skirt: 0.4 })); m.at([0, 0.44, 0], 0, () => shoji(m, 1.06, 0.88, { cols: 6, rows: 4 })); m.at([0, 0, 0], 0, () => wall(m, 1.06, 0.44, { skirt: 0.40 })); });
    for (const s of [-1, 1]) m.at([s * 0.98, 0.13, -0.32], Math.PI / 2, () => wall(m, 0.50, 0.95, { skirt: 0.4 }));
    m.at([0, 0.13, 0.36], 0, () => {
      m.put(box(1.76, 0.05, 0.46, { n: 11 }).translate(0, 0.52, 0), C.pale, { paint: grain('x') }); for (const s of [-1, 1]) m.put(box(0.10, 0.52, 0.38).translate(s * 0.72, 0, 0), C.dark);
      m.put(sheet(7, 24, (u, v) => [lerp(-0.80, 0.80, v), 0.53 - u * 0.40, 0.235 + 0.014 * Math.sin(v * 46) * (0.3 + u)]), '#6d4684', { mat: 'leaf', paint: (p, _n, c) => { if (p.y < 0.20) c.set('#e3b04c'); } });
      for (const x of [-0.45, 0, 0.45]) m.at([x, 0.36, 0.262], 0, () => star(m, 0.07, 0, 0, 0, '#ffe08a', 'matte'));
      for (const [i, c] of ['#a5633f', '#5d4684', '#4f9a86', '#b8704c', '#4f7fae', '#c79a4a'].entries()) jar(m, [-0.72 + i * 0.29, 0.57, (i % 2) * 0.10 - 0.04], 0.095 - (i % 3) * 0.012, 0.20 + (i % 2) * 0.03, { color: c });
      masks(m, [-0.42, 0.98, -0.93]);
    });
    m.put(box(1.20, 0.016, 0.24, { b: 0.005, n: 8 }).translate(0, 0.0, 0.79), '#6d4684'); for (const x of [-0.4, 0, 0.4]) m.at([x, 0.018, 0.79], [-Math.PI / 2, 0, 0], () => star(m, 0.06, 0, 0, 0, '#e9d19a', 'matte'));
    crate(m, [-0.86, 0.13, 0.50], 0.24, 0.18, 0.20, { turn: 0.1 }); crate(m, [0.90, 0.0, 0.79], 0.26, 0.19, 0.22, { turn: -0.1 });
    for (const s of [-1, 1]) m.put(beam([[s * 0.98, 1.60, -0.68], [s * 0.98, 1.38, 0.66]], 0.06, 0.065), C.dark); for (const [y, z] of [[1.58, -0.6], [1.39, 0.6]]) m.put(beam([[-1.08, y, z], [1.08, y, z]], 0.06, 0.065), C.dark);
    awning(m, 1.13, [1.69, -0.66], [1.46, 0.74], ['#f0dcae', '#9c4f7c', '#f0dcae', '#6f8fb0'], { stripes: 12, drop: 0.12, mat: 'roof', sag: 0.02 });
    m.put(sheet(4, 6, (u, v) => [lerp(-1.12, 1.12, v), lerp(1.67, 1.44, u), lerp(-0.65, 0.73, u)], null, true), '#cdb98e', { mat: 'leaf' });
    lights(m, [-1.05, 1.52, 0.80], [1.05, 1.52, 0.80], 9, { drop: 0.05, r: 0.034, colors: ['#ffd58c', '#ffb3c4', '#ffe9b0'] });
    for (const s of [-1, 1]) m.at([s * 0.98, 1.34, 0.69], 0, () => chochin(m, 0.105, 0.23, { cord: 0.04, band: '#8a3f7c' })); m.at([0, 1.56, 0.80], [-0.1, 0, 0], () => { plaque(m, 0.30, 0.22, { face: '#4b2f63', mark: false }); star(m, 0.075, 0, 0, 0.02, '#ffe08a', 'brass'); });
  },
  'notice-board': (m) => board(m, 0.60, 1.18, { papers: [[-0.40, 0.78, 0.17, 0.26], [-0.16, 0.86, 0.20, 0.42], [0.10, 0.76, 0.20, 0.40], [0.36, 0.76, 0.19, 0.34]], h: [0.50, 1.06], roof: { w: 0.70, d: 0.24, top: 1.52, eave: 1.375 }, foot: [1.34, 0.42] }),
  orders: (m) => {
    board(m, 1.42, 1.66, { papers: [[-1.10, 0.96, 0.18, 0.28], [-0.84, 1.10, 0.18, 0.46], [-0.56, 1.03, 0.19, 0.42], [-0.28, 0.98, 0.20, 0.34], [0.02, 0.90, 0.20, 0.28], [0.36, 1.02, 0.20, 0.48], [0.70, 0.98, 0.18, 0.42], [1.02, 0.92, 0.19, 0.36]], h: [0.66, 1.42], roof: { w: 1.58, d: 0.40, top: 2.05, eave: 1.845 }, foot: [3.18, 0.70], wide: true });
    crate(m, [-1.0, 0.13, 0.26], 0.36, 0.20, 0.26, { turn: 0.06 }); crate(m, [-0.48, 0.13, 0.28], 0.34, 0.18, 0.26, { turn: -0.08 }); crate(m, [0.12, 0.13, 0.26], 0.38, 0.20, 0.28, { turn: 0.04 }); crate(m, [0.10, 0.33, 0.25], 0.28, 0.16, 0.20, { turn: -0.15 });
    jar(m, [-1.32, 0.13, 0.22], 0.10, 0.20, { color: '#5f9a8a' }); jar(m, [0.86, 0.13, 0.26], 0.10, 0.22, { color: '#7389b8' }); barrel(m, [1.22, 0.13, 0.22], 0.12, 0.28, { mark: '#c94f3d' });
  },
  onsen: (m) => {
    // The pool: seats are in the water (places.ts), the water stays where it was.
    m.put(lathe([[0, 0.01], [1.22, 0.01], [1.24, 0.12], [1.10, 0.20], [1.03, 0.20], [1.0, 0.05], [0, 0.05]], 34, { hard: 0.6, wave: (a) => 1 + 0.025 * Math.sin(a * 4 + 1) }).scale(1, 1, 0.72).translate(0, 0, 0.08), '#8b8a7e', { paint: mossy(0.5) });
    m.put(pool(1.06, 0.66, 0.25).translate(0, 0, 0.08), '#6fb5ab', { mat: 'water', vary: 0, ao: 0.25 });
    bank(m, 1.15, 0.78, 22, 0.185, { y: 0.08, z: 0.09, moss: 0.5 });
    for (const [x, z, k] of [[-1.26, 0.40, 0.15], [1.28, 0.30, 0.14], [0.98, 0.72, 0.12], [-0.82, 0.80, 0.12]]) m.put(rock(k, m.random).translate(x, 0.06, z), C.stone2, { paint: mossy(0.9) });
    // The fence of split bamboo behind, under its own roof.
    for (let i = 0; i < 30; i++) { const x = -1.23 + i * 0.0848, h = 0.86 + m.random() * 0.07; m.put(tube([[x, 0.05, -0.76], [x, 0.4, -0.76], [x, 0.05 + h, -0.76]], 0.036, { n: 6, sides: 7 }), '#c3ad62', { vary: 0.16, paint: (p, _n, c) => { const k = Math.abs((((p.y + i * 0.37) * 3.2) % 1) - 0.5); if (k < 0.10) c.multiplyScalar(0.66); } }); }
    for (const y of [0.24, 0.52, 0.80]) for (const s of [-1, 1]) m.put(tube([[-1.30, y, -0.76 + s * 0.045], [0, y, -0.76 + s * 0.045], [1.30, y, -0.76 + s * 0.045]], 0.022, { n: 5, sides: 7 }), '#8a6a3a');
    for (let i = 0; i < 8; i++) for (const y of [0.24, 0.52, 0.80]) m.put(box(0.03, 0.05, 0.13, { b: 0.006 }).translate(-1.15 + i * 0.33, y - 0.025, -0.76), C.ink);
    for (const s of [-1, 1]) { post(m, [s * 1.27, 0, -0.74], 1.13, 0.11, {}); m.put(beam([[s * 1.27, 1.115, -1.0], [s * 1.27, 1.115, -0.44]], 0.07, 0.07), C.dark); m.put(beam([[s * 1.27, 0.90, -0.73], [s * 1.27, 1.09, -0.50]], 0.045, 0.05), C.wood); }
    m.put(beam([[-1.40, 1.06, -0.74], [1.40, 1.06, -0.74]], 0.08, 0.09), C.dark, { paint: grain('x') });
    gable(m, { w: 1.40, d: 0.32, z: -0.72, top: 1.27, eave: 1.115, color: C.green, cols: 23, rows: 4, rafters: 15, high: 0.08, ends: 0.8, thick: 0.026, lift: 0.045 });
    m.at([0, 1.03, -0.54], 0, () => { plaque(m, 0.27, 0.23, { face: '#2f6a63', mark: false }); curls(m, 0.16, { z: 0.016 }); }); for (const s of [-1, 1]) m.at([s * 1.20, 1.04, -0.56], 0, () => chochin(m, 0.082, 0.17, { cord: 0.05 }));
    // Bamboo spout, deck with bucket and jars, towels, ladle, a duck.
    m.put(tube([[-0.10, 0.62, -0.74], [-0.09, 0.60, -0.60], [-0.08, 0.53, -0.42]], 0.030, { n: 6, sides: 9 }), C.bamboo); m.put(tube([[-0.08, 0.53, -0.42], [-0.078, 0.44, -0.375], [-0.075, 0.25, -0.36]], (t) => 0.016 + t * 0.008, { n: 6, sides: 7 }), '#bfe4e4', { mat: 'glaze' });
    planks(m, -1.50, -1.10, -0.66, 0.14, 0.13, { across: 0.1, thick: 0.04 }); for (const z of [-0.6, 0.08]) m.put(box(0.38, 0.09, 0.05).translate(-1.30, 0.01, z), C.dark);
    jar(m, [-1.40, 0.13, -0.50], 0.085, 0.17, { color: '#b8693f' }); jar(m, [-1.38, 0.13, -0.28], 0.075, 0.15, { color: '#5f9a8a' }); barrel(m, [-1.34, 0.13, -0.02], 0.085, 0.10, { lid: false });
    for (let k = 0; k < 3; k++) m.put(tube([[0.88, 0.35 + k * 0.055 - (k === 2 ? 0 : 0), 0.62 + (k === 1 ? 0.09 : 0)], [1.12, 0.35 + k * 0.055 - (k === 1 ? 0.055 : 0), 0.50 + (k === 1 ? 0.09 : 0)]].map((p) => p), 0.034, { n: 3, sides: 9 }), [C.white, '#e9b9b9', '#cfe3dc'][k]);
    m.put(ball(0.05, [1.2, 0.8, 0.9], 10).translate(0.34, 0.275, 0.36), '#f4c94a', { mat: 'lacquer' }); m.put(ball(0.033, [1, 1, 1], 9).translate(0.385, 0.33, 0.36), '#f4c94a', { mat: 'lacquer' }); m.put(ball(0.014, [1.5, 0.6, 1], 6).translate(0.422, 0.325, 0.36), '#e27a2f');
    blades(m, [1.32, 0.02, -0.30], 0.34, 12, {}); blades(m, [-1.18, 0.02, 0.62], 0.26, 9, {});
  },
  'ramen-alley': (m) => {
    for (const [x, color, cloth, face] of [[0, C.red, '#b8433a', '#a5382e'], [1.82, C.navy, '#3f6f8a', '#2f6a63']]) m.at([x, 0, 0], 0, () => {
      footing(m, 1.70, 1.02, 0.09, { size: 0.25 });
      planks(m, -0.80, 0.80, -0.46, 0.46, 0.13, { across: 0.12, thick: 0.045 });
      for (const s of [-1, 1]) for (const z of [-0.38, 0.38]) post(m, [s * 0.70, 0.13, z], 1.06, 0.075, { base: false });
      m.at([0, 0.13, -0.38], 0, () => { wall(m, 1.36, 1.05, { skirt: 0.30 }); m.at([0, 0.46, 0.03], 0, () => shoji(m, 0.72, 0.42, { cols: 5, rows: 3, back: false })); });
      for (const s of [-1, 1]) m.at([s * 0.70, 0.13, -0.20], Math.PI / 2, () => wall(m, 0.30, 1.05, { skirt: 0.30 }));
      // The kitchen: a shelf with pots, the great kettle on its stove.
      m.put(box(1.1, 0.02, 0.12, { n: 6 }).translate(0, 0.53, -0.29), C.pale); for (const [i, c] of ['#5f9a8a', '#c79a4a', '#b8693f'].entries()) jar(m, [-0.42 + i * 0.13, 0.55, -0.29], 0.045, 0.10, { color: c });
      m.put(box(0.30, 0.32, 0.22).translate(0.36, 0.13, -0.18), '#8b8378'); m.put(lathe([[0, 0], [0.115, 0], [0.125, 0.03], [0.125, 0.15], [0.14, 0.16], [0.12, 0.165], [0, 0.16]], 16).translate(0.36, 0.45, -0.18), C.iron, { mat: 'iron' });
      m.at([0, 0.13, 0.12], 0, () => {
        m.put(box(1.34, 0.045, 0.30, { n: 9 }).translate(0, 0.38, 0.02), C.pale, { paint: grain('x') }); for (let i = 0; i < 9; i++) m.put(box(0.142, 0.38, 0.03, { b: 0.005, n: 3 }).translate(-0.592 + i * 0.148, 0, -0.02), C.wood, { vary: 0.14, paint: grain('y') });
        for (const [k, c] of [[-0.42, '#c94f3d'], [0.0, '#3f6f9a'], [0.42, '#c94f3d']]) bowl(m, [k, 0.425, 0.05], 0.072, { color: c }); jar(m, [-0.21, 0.425, 0.0], 0.03, 0.085, { color: '#7a3b2a', lid: null }); jar(m, [0.22, 0.425, 0.0], 0.03, 0.085, { color: C.cream, lid: null });
      });
      for (const k of [-0.40, 0, 0.40]) stool(m, [k, 0.13, 0.36], 0.235, 0.085);
      m.put(beam([[-0.80, 1.17, 0.38], [0.80, 1.17, 0.38]], 0.06, 0.07), C.dark, { paint: grain('x') }); m.put(beam([[-0.80, 1.17, -0.38], [0.80, 1.17, -0.38]], 0.06, 0.07), C.dark); for (const s of [-1, 1]) m.put(beam([[s * 0.70, 1.13, -0.46], [s * 0.70, 1.13, 0.46]], 0.05, 0.06), C.dark);
      m.at([0, 1.13, 0.47], 0, () => noren(m, 1.12, 0.31, { strips: 5, color: cloth, sign: () => m.at([0, -0.16, 0.022], 0, () => { m.put(new THREE.CircleGeometry(0.062, 16, Math.PI, Math.PI).translate(0, 0, 0.012), C.cream, { dirt: 0 }); m.put(box(0.15, 0.012, 0.006, { b: 0.001 }).translate(0, -0.005, 0.012), C.cream); m.at([0, 0.05, 0.012], 0, () => curls(m, 0.085)); }) }));
      m.at([-0.70, 1.13, 0.46], 0, () => chochin(m, 0.082, 0.18, { cord: 0.05 }));
      m.at([0.80, 0.98, 0.44], 0, () => { m.put(box(0.13, 0.36, 0.035).translate(0, -0.18, 0), face, { mat: 'lacquer' }); for (const y of [-0.185, 0.165]) m.put(box(0.15, 0.022, 0.05).translate(0, y, 0), C.gold, { mat: 'brass' }); m.at([0, 0.03, 0.02], 0, () => curls(m, 0.10)); m.put(new THREE.CircleGeometry(0.042, 14, Math.PI, Math.PI).translate(0, -0.05, 0.022), C.cream); });
      gable(m, { w: 0.86, d: 0.50, z: 0.02, top: 1.52, eave: 1.265, color, cols: 14, rows: 5, rafters: 10, high: 0.08, ends: 0.85, thick: 0.028, lift: 0.05 });
      for (const s of [-1, 1]) m.put(gableEnd(s * 0.72, -0.40, 0.42, 1.2, 1.48), C.plaster, { mat: 'leaf' });
    });
    jar(m, [0.91, 0.0, 0.40], 0.085, 0.20, { color: '#5f9a8a' }); barrel(m, [0.91, 0.0, 0.10], 0.09, 0.24, { mark: '#c94f3d' });
  },
  'sky-bridge': (m) => {
    // It hangs from one island to the next: 12.6 tiles, sinking in the middle. People do not walk on it, they look at it.
    const y = (z) => 0.05 - 0.42 * Math.sin(Math.PI * clamp(z / 12.58, 0, 1)) ** 1.25;
    for (let i = 0; i < 56; i++) { const z = 0.12 + i * 0.2245, t = (y(z + 0.05) - y(z - 0.05)) / 0.1; m.put(box(0.90 + m.random() * 0.03, 0.042, 0.196, { b: 0.009, n: 3 }).rotateX(-Math.atan(t)).translate((m.random() - 0.5) * 0.02, y(z) - 0.021, z), C.board, { vary: 0.17, paint: grain('x') }); }
    for (const s of [-1, 1]) {
      const line = (dy, x = 0.40) => Array.from({ length: 13 }, (_, i) => { const z = lerp(-0.02, 12.60, i / 12); return [s * x, y(z) + dy, z]; });
      m.put(tube(line(-0.065, 0.33), 0.030, { n: 34, sides: 6 }), '#8a6a45');
      for (let i = 0; i <= 14; i++) { const z = lerp(0.02, 12.56, i / 14), big = i % 14 === 0; if (!big) { m.put(box(0.055, 0.45, 0.055, { n: 2 }).translate(s * 0.47, y(z) - 0.08, z), C.dark, { paint: grain('y') }); m.put(box(0.07, 0.022, 0.07).translate(s * 0.47, y(z) + 0.35, z), C.gold, { mat: 'brass' }); } }
      for (const [h, w] of [[0.33, 0.034], [0.16, 0.028]]) for (let i = 0; i < 14; i++) { const a = lerp(0.02, 12.56, i / 14), b = lerp(0.02, 12.56, (i + 1) / 14); m.put(rope([0, 0.5, 1].map((t) => { const z = lerp(a, b, t); return [s * 0.47, lerp(y(a), y(b), t) + h - 0.045 * 4 * t * (1 - t), z]; }), w, 7, { n: 9, sides: 3 }), C.straw); }
      for (const z of [0, 12.58]) { m.put(box(0.11, 0.70, 0.11, { n: 5 }).translate(s * 0.505, -0.10, z), C.vermilion, { mat: 'lacquer' }); m.put(box(0.13, 0.10, 0.13).translate(s * 0.505, -0.10, z), C.ink); m.put(box(0.14, 0.035, 0.14).translate(s * 0.505, 0.56, z), C.gold, { mat: 'brass' }); m.put(lathe([[0.052, 0.59], [0.045, 0.60], [0.052, 0.615], [0.02, 0.638], [0, 0.64]], 9).translate(s * 0.505, 0, z), C.slate, { mat: 'roof' }); m.at([s * 0.505, 0.47, z + (z ? -0.085 : 0.085)], 0, () => chochin(m, 0.05, 0.11, { cord: 0.02, ribs: 6, sides: 12 })); }
    }
    for (const z of [0, 12.58]) { for (let i = 0; i < 3; i++) m.put(box(0.33, 0.10, 0.28, { b: 0.02 }).translate(-0.34 + i * 0.34, -0.07, z), C.stone, { paint: mossy(0.7) }); }
  },
  'sky-ferry': (m) => {
    // The bow looks along +x. The hull: ribs of a boat, planked.
    const half = (t) => 0.50 * Math.pow(Math.max(0, Math.sin(Math.PI * clamp(0.10 + t * 0.90, 0, 1))), 0.62) * (t > 0.8 ? 1 - (t - 0.8) * 2.6 : 1), rail = (t) => 0.72 + 0.20 * Math.abs(t * 2 - 1) ** 2.4, keel = (t) => 0.09 + 0.36 * Math.abs(t * 2 - 1.0) ** 3.0, X = (t) => lerp(-1.76, 1.90, t);
    const hull = (t, a0, k = 1) => { const a = Math.min(1, a0); const c = Math.cos(a * Math.PI / 2), s = Math.sin(a * Math.PI / 2); return [X(t) + (t > 0.5 ? 0.06 : -0.02) * a * 0.8, lerp(keel(t), rail(t), 1 - Math.pow(c, 1.25)), half(t) * Math.pow(s, 0.72) * k + 0.004]; };
    const STRAKES = 7;
    for (const side of [1, -1]) for (let i = 0; i < STRAKES; i++) {
      const g = sheet(3, 26, (u, v) => { const [x, y, z] = hull(v, (i + u * 1.02) / STRAKES); return [x, y - u * 0.004, side * (z + (1 - u) * 0.016)]; });
      m.put(g, i < 3 ? '#5a3423' : i === 5 ? '#4f8a80' : '#a9683f', { mat: 'leaf', vary: 0.09, paint: grain('x') });
    }
    for (const side of [1, -1]) { m.put(beam(Array.from({ length: 14 }, (_, i) => { const [x, y, z] = hull(i / 13, 1); return [x, y + 0.012, side * z]; }), 0.075, 0.05, { n: 26 }), C.pale, { paint: grain('x') }); m.put(beam(Array.from({ length: 14 }, (_, i) => { const [x, y, z] = hull(i / 13, 0.72); return [x, y, side * (z + 0.014)]; }), 0.035, 0.04, { n: 26 }), C.gold, { mat: 'brass' }); }
    m.put(beam([[-1.80, 0.92, 0], [-1.70, 0.55, 0], [-1.35, 0.20, 0], [-0.4, 0.09, 0], [0.6, 0.085, 0], [1.45, 0.24, 0], [1.86, 0.62, 0], [1.98, 1.02, 0]], 0.075, 0.075, { n: 24 }), C.dark);
    m.put(lathe([[0, 0], [0.05, 0], [0.065, 0.04], [0.03, 0.09], [0, 0.095]], 9).translate(1.975, 0.99, 0), C.gold, { mat: 'brass' });
    for (let i = 0; i < 9; i++) { const t0 = 0.07 + i * 0.094; for (let k = 0; k < 6; k++) { const v = (k + 0.5) / 6 * 2 - 1, w = half(t0 + 0.047) * 0.94; m.put(box((X(1) - X(0)) * 0.094 - 0.008, 0.025, w / 3 - 0.006, { b: 0.004, n: 2 }).translate(X(t0 + 0.047), 0.655, v * w), C.board, { vary: 0.14, paint: grain('x') }); } }
    // The cabin at the stern.
    m.at([-0.865, 0.68, 0], 0, () => {
      for (const x of [-0.42, 0.42]) for (const z of [-0.33, 0.33]) m.put(box(0.05, 0.46, 0.05).translate(x, 0, z), C.dark);
      for (const s of [-1, 1]) m.at([0, 0.02, s * 0.33], s > 0 ? 0 : Math.PI, () => shoji(m, 0.78, 0.36, { cols: 6, rows: 3 })); m.at([-0.42, 0, 0], Math.PI / 2, () => wall(m, 0.60, 0.42, { skirt: 0.14 })); m.at([0.43, 0.42, 0], Math.PI / 2, () => noren(m, 0.58, 0.24, { strips: 3, color: '#2f6a63' }));
      for (const s of [-1, 1]) m.put(beam([[-0.52, 0.46, s * 0.33], [0.52, 0.46, s * 0.33]], 0.05, 0.05), C.dark);
      gable(m, { w: 0.55, d: 0.44, top: 0.71, eave: 0.475, color: C.green, cols: 9, rows: 5, rafters: 6, high: 0.07, ends: 0.75, thick: 0.024, lift: 0.045 });
    });
    // Mast, sail with its battens, streamer, ropes.
    m.put(tube([[0.42, 0.62, 0], [0.42, 1.5, 0], [0.42, 2.50, 0]], (t) => 0.045 - t * 0.014, { n: 8, sides: 10 }), C.dark, { paint: grain('y') }); m.put(ball(0.05, [1, 1, 1], 10).translate(0.42, 2.535, 0), C.gold, { mat: 'brass' });
    const sail = (u, v) => [0.50 + 0.26 * Math.sin(Math.PI * clamp(u, 0, 1)) * (1 - 0.25 * (v * 2 - 1) ** 2), lerp(2.24, 1.24, u), lerp(-0.84, 0.84, v) * lerp(0.95, 1, u)];
    m.put(sheet(18, 22, sail), C.cream, { mat: 'leaf', vary: 0, dirt: 0, paint: (p, _n, c) => { const v = Math.abs((((p.z + 0.84) / 0.24) % 1) - 0.5); c.multiplyScalar(0.93 + 0.07 * smoothstep(v, 0.0, 0.2)); } });
    for (const u of [0, 0.25, 0.5, 0.75, 1]) m.put(tube([0, 0.25, 0.5, 0.75, 1].map((v) => { const [x, y, z] = sail(u, lerp(-0.03, 1.03, v)); return [x - 0.012, y, z]; }), u % 1 ? 0.012 : 0.024, { n: 12, sides: 6 }), C.wood);
    for (const s of [-1, 1]) { const at = sail(0.46, 0.5); m.at([at[0] + s * 0.012, at[1], 0], s * Math.PI / 2, () => { m.put(new THREE.CircleGeometry(0.25, 28), '#b8433a', { dirt: 0 }); flower(m, 0.20, { z: 0.006, color: C.cream, deep: 0.05 }); }); }
    for (const s of [-1, 1]) { m.put(tube([[0.42, 2.40, 0], [0.10, 1.5, s * 0.24], [-0.25, 0.76, s * 0.46]], 0.008, { n: 5, sides: 4 }), C.straw); m.put(tube([[0.42, 2.40, 0], [1.1, 1.65, s * 0.10], [1.72, 0.90, s * 0.10]], 0.008, { n: 5, sides: 4 }), C.straw); m.put(tube([[0.52, 1.24, s * 0.84], [0.2, 1.0, s * 0.68], [-0.10, 0.74, s * 0.47]], 0.008, { n: 5, sides: 4 }), C.straw); }
    m.put(sheet(2, 16, (u, v) => [0.39 - v * 0.74, 2.44 - u * 0.17 * (1 - v * 0.35) - v * 0.05, 0.05 * Math.sin(v * 9)]), '#b8433a', { mat: 'leaf' });
    // Wings of cloth on the sides, with their ribs; oars; the load.
    for (const s of [-1, 1]) {
      const fin = (u, v) => { const reach = lerp(0.46, 1.38, u), k = lerp(-0.62, 0.66, v) * (1 - u * 0.36) - u * 0.10; return [k + 0.14, 0.52 - 0.18 * Math.sin(u * 1.5) + 0.02 * Math.sin(v * Math.PI * 6), s * reach]; };
      m.put(sheet(8, 24, fin), '#a9cfc4', { mat: 'leaf', dirt: 0, paint: (p, _n, c) => c.multiplyScalar(0.82 + 0.22 * Math.abs(p.z) / 1.38) });
      for (let i = 0; i <= 6; i++) m.put(tube([0, 0.5, 1].map((u) => { const [x, y, z] = fin(u, i / 6); return [x, y + 0.008, z]; }), (t) => 0.017 * (1 - t * 0.5), { n: 5, sides: 6 }), C.pale); m.put(tube([0, 0.33, 0.66, 1].map((v) => fin(1, v)), 0.013, { n: 8, sides: 6 }), '#4f8a80');
      m.put(tube([[0.95, 0.78, s * 0.32], [1.05, 0.62, s * 0.62], [1.12, 0.48, s * 0.90]], 0.014, { n: 4, sides: 6 }), C.wood); m.put(ball(0.05, [0.9, 0.35, 2.2], 8).rotateX(s * 0.45).translate(1.14, 0.43, s * 1.0), C.wood);
    }
    crate(m, [0.86, 0.67, 0.10], 0.24, 0.16, 0.20, { turn: 0.1 }); crate(m, [-0.12, 0.67, -0.18], 0.20, 0.14, 0.17, { turn: -0.2 }); jar(m, [1.17, 0.67, -0.12], 0.075, 0.19, { color: '#5f9a8a' }); barrel(m, [0.02, 0.67, 0.24], 0.09, 0.20, { mark: '#c94f3d' });
    m.at([-1.56, 1.16, 0], 0, () => { m.put(tube([[0.10, 0.02, 0], [0.04, 0.06, 0], [0, 0.0, 0]], 0.012, { n: 5, sides: 6 }), C.dark); chochin(m, 0.088, 0.20, { cord: 0.03 }); }); m.put(tube([[1.74, 0.80, 0], [1.72, 1.12, 0], [1.68, 1.18, 0]], 0.014, { n: 5, sides: 6 }), C.dark); m.at([1.66, 1.17, 0], 0, () => chochin(m, 0.078, 0.18, { cord: 0.03 }));
  },
  'sky-pagoda': (m) => {
    footing(m, 4.40, 4.40, 0.16, { size: 0.42 }); m.put(box(4.0, 0.16, 4.0, { b: 0.03, n: 12 }), C.stone2); footing(m, 3.80, 3.80, 0.30, { size: 0.36 }); m.put(box(3.4, 0.30, 3.4, { b: 0.02, n: 10 }), C.stone);
    steps(m, 1.15, 0.55, 0.28, 3, 1.88); for (const s of [-1, 1]) m.put(beam([[s * 0.68, 0.34, 1.80], [s * 0.68, 0.10, 2.42]], 0.15, 0.11, { b: 0.03 }), C.stone, { paint: mossy(0.5) });
    const halves = [1.42, 1.25, 1.08, 0.92, 0.76], reach = [2.08, 1.86, 1.64, 1.43, 1.22], colors = [C.red, C.green, C.red, C.green, C.navy];
    let y = 0.30;
    for (let i = 0; i < 5; i++) {
      const a = halves[i], h = [0.92, 0.80, 0.76, 0.72, 0.68][i], next = halves[i + 1] ?? 0.12, top = y + h + (i === 4 ? 0.62 : 0.40);
      m.at([0, y, 0], 0, () => {
        if (i) {
          // The balcony, its rail with the raised ends.
          m.put(box(a * 2 + 0.44, 0.05, a * 2 + 0.44, { b: 0.012, n: 6 }).translate(0, 0.0, 0), C.wood);
          for (let q = 0; q < 4; q++) m.at([0, 0, 0], q * Math.PI / 2, () => { for (const [k, w] of [[0.27, 0.04], [0.17, 0.026]]) m.put(beam([[-a - 0.26, k + 0.018, a + 0.18], [-a, k, a + 0.18], [0, k, a + 0.18], [a, k, a + 0.18], [a + 0.26, k + 0.018, a + 0.18]], w, w, { n: 6 }), C.vermilion, { mat: 'lacquer' }); for (let k = 0; k < 6; k++) m.put(box(0.032, 0.24, 0.032, { n: 1 }).translate(lerp(-a - 0.18, a + 0.18, k / 5), 0.04, a + 0.18), C.vermilion); });
        } else planks(m, -1.70, 1.70, -1.70, 1.70, 0.045, { across: 0.21, thick: 0.045, n: 6 });
        for (let q = 0; q < 4; q++) m.at([0, 0.045, 0], q * Math.PI / 2, () => {
          m.at([0, 0, a - 0.02], 0, () => { wall(m, a * 2 - 0.10, h - 0.05, { skirt: 0.18, inside: false }); const w = a * 1.20; m.at([0, 0.20, 0.035], 0, () => shoji(m, w, h - 0.38, { cols: Math.round(w / 0.17), rows: 3, back: false })); });
          if (!i && !q) { m.at([0, 0.02, a + 0.02], 0, () => { for (const s of [-1, 1]) { m.put(box(0.36, 0.72, 0.045).translate(s * 0.185, 0, 0.02), '#8a4a2f', { mat: 'lacquer', paint: grain('y') }); for (let k = 0; k < 4; k++) for (let e = 0; e < 3; e++) nail(m, [s * 0.185 + (e - 1) * 0.11, 0.12 + k * 0.16, 0.048], 0.014); } m.put(box(0.86, 0.07, 0.08).translate(0, 0.72, 0.02), C.vermilion); for (const s of [-1, 1]) m.put(box(0.06, 0.72, 0.08).translate(s * 0.40, 0, 0.02), C.vermilion); }); }
          for (const x of [-a + 0.02, -a * 0.66, a * 0.66]) m.put(cylinder(0.05, 0.048, h, 12).translate(x, 0, a), C.vermilion, { mat: 'lacquer' });
          m.put(beam([[-a - 0.10, h - 0.04, a], [a + 0.10, h - 0.04, a]], 0.09, 0.08), C.vermilion);
          // Brackets carry the eaves.
          for (let k = 0; k < 4; k++) { const x = lerp(-a + 0.02, a - 0.02, k / 3); for (const [dy, d, w] of [[-0.06, 0.07, 0.12], [-0.02, 0.15, 0.20], [0.02, 0.23, 0.28]]) m.put(box(w, 0.036, 0.09, { b: 0.008, n: 1 }).translate(x, h + dy - 0.02, a + d * 0.8), dy > 0.0 ? C.cream : dy > -0.05 ? C.wood : C.vermilion); }
        });
      });
      m.at([0, 0, 0], 0, () => hip(m, { up: [next + 0.02, next + 0.02], down: [reach[i], reach[i]], top, eave: y + h + 0.02, color: colors[i], pitch: 0.21, rows: 4 + (i === 0 || i === 4 ? 1 : 0), rafters: Math.round(reach[i] * 5.5), high: 0.085, lift: 0.17, bend: 0.62, size: 0.036 }));
      for (const x of [-1, 1]) for (const z of [-1, 1]) if (i < 4) { const e = reach[i] - 0.14; m.at([x * e, y + h + 0.06, z * e], 0, () => { if (i % 2 === 0) chochin(m, 0.085, 0.19, { cord: 0.05, ribs: 7, sides: 12 }); else bell(m); }); }
      y = top - 0.03;
    }
    // The spire stands on the roof: a bowl, nine rings, the flame and the jewel.
    y = 5.98 > y ? y : y; const s0 = y;
    m.put(box(0.34, 0.13, 0.34, { b: 0.02 }).translate(0, s0 - 0.05, 0), C.gold, { mat: 'brass' }); m.put(ball(0.17, [1, 0.62, 1], 16).translate(0, s0 + 0.08, 0), C.gold, { mat: 'brass' });
    const tip = 7.50; m.put(tube([[0, s0 + 0.1, 0], [0, (s0 + tip) / 2, 0], [0, tip - 0.10, 0]], (t) => 0.034 - t * 0.016, { n: 6, sides: 9 }), C.gold, { mat: 'brass' });
    for (let k = 0; k < 9; k++) { const t = k / 8; m.put(lathe([[0.03, 0], [lerp(0.20, 0.09, t), 0], [lerp(0.215, 0.10, t), 0.018], [lerp(0.20, 0.09, t), 0.036], [0.03, 0.036]], 18).translate(0, lerp(s0 + 0.26, tip - 0.42, t), 0), C.gold, { mat: 'brass' }); }
    for (let q = 0; q < 4; q++) m.put(sheet(6, 3, (u, v) => { const w = 0.13 * Math.sin(Math.PI * u) * (1 - u * 0.4); return [v * w, tip - 0.36 + u * 0.22, 0]; }).rotateY(q * Math.PI / 2), C.gold, { mat: 'leaf' }); m.put(ball(0.042, [1, 1.25, 1], 12).translate(0, tip - 0.055, 0), '#f4d27a', { mat: 'brass' });
  },
  traveler: (m) => traveler(m),
  'wayside-shrine': (m) => {
    m.put(box(2.60, 0.07, 0.62, { b: 0.02, n: 12 }).translate(0, 0, 1.36), C.stone2, { paint: mossy(0.6) }); footing(m, 2.62, 1.92, 0.12, { z: -0.13, size: 0.28 });
    steps(m, 0.92, 0.34, 0.18, 2, 0.80); m.put(box(0.88, 0.17, 0.14).translate(0, 0, 0.78), C.stone);
    planks(m, -1.18, 1.18, -0.98, 0.72, 0.22, { across: 0.135, thick: 0.035 }); m.put(beam([[-1.20, 0.17, 0.72], [1.20, 0.17, 0.72]], 0.05, 0.07), C.wood); for (const s of [-1, 1]) m.put(beam([[s * 1.19, 0.17, -0.98], [s * 1.19, 0.17, 0.72]], 0.05, 0.07), C.wood);
    for (const x of [-0.98, 0.98]) for (const z of [-0.80, 0.58]) post(m, [x, 0.22, z], 0.90, 0.10, { round: true, color: C.vermilion, base: false }); frame(m, 0.98, 0.58, 1.12, { color: C.vermilion }); m.put(beam([[-1.10, 1.12, -0.80], [1.10, 1.12, -0.80]], 0.07, 0.085), C.vermilion);
    m.at([0, 0.22, -0.18], 0, () => { for (const s of [-1, 1]) { m.at([s * 0.72, 0, 0], 0, () => wall(m, 0.46, 0.92, { skirt: 0.22 })); m.at([s * 0.32, 0.03, 0.03], 0, () => shoji(m, 0.32, 0.76, { cols: 3, rows: 5, skirt: 0.14 })); } m.put(beam([[-0.96, 0.83, 0.03], [0.96, 0.83, 0.03]], 0.05, 0.06), C.dark); });
    for (const s of [-1, 1]) m.at([s * 0.95, 0.22, -0.48], Math.PI / 2, () => wall(m, 0.60, 0.92, { skirt: 0.22 })); m.at([0, 0.22, -0.80], 0, () => wall(m, 1.90, 0.92, { skirt: 0.22 }));
    m.at([0, 0.22, 0.36], 0, () => { m.put(box(0.46, 0.19, 0.24), '#8a4a2f', { paint: grain('x') }); for (let i = 0; i < 7; i++) m.put(beam([[-0.19 + i * 0.0633, 0.20, -0.10], [-0.19 + i * 0.0633, 0.20, 0.10]], 0.022, 0.02), C.pale); for (const s of [-1, 1]) { m.put(beam([[-0.24, 0.205, s * 0.115], [0.24, 0.205, s * 0.115]], 0.026, 0.034), C.dark); m.put(box(0.05, 0.05, 0.256).translate(s * 0.21, 0.12, 0), C.gold, { mat: 'brass' }); } flower(m, 0.05, { y: 0.10, z: 0.125, color: C.gold }); });
    m.put(ball(0.07, [1, 0.92, 1], 14).translate(0, 1.04, 0.62), C.gold, { mat: 'brass' }); m.put(rope([[0, 0.98, 0.62], [0.004, 0.8, 0.625], [0, 0.56, 0.63]], 0.042, 5, { n: 22, sides: 5, strands: 3 }), '#d9b98a');
    for (const s of [-1, 1]) m.at([s * 1.02, 1.09, 0.70], 0, () => chochin(m, 0.078, 0.17, { cord: 0.04 }));
    gable(m, { w: 1.27, d: 0.90, back: 0.98, z: -0.10, top: 1.70, eave: 1.215, color: C.green, cols: 21, rows: 7, rafters: 14, high: 0.095, lift: 0.07 }); for (const s of [-1, 1]) m.put(gableEnd(s * 0.96, -0.86, 0.66, 1.16, 1.63), C.plaster, { mat: 'leaf' });
    m.at([0, 1.26, 0.86], [0.14, 0, 0], () => plaque(m, 0.23, 0.18, { face: '#a5322a' }));
    // The torii before the steps.
    m.at([0, 0.07, 1.42], 0, () => torii(m, 0.80, 1.02)); m.at([-1.15, 0, 0.86], 0.2, () => toro(m, 0.52)); m.at([1.15, 0, 0.86], -0.2, () => toro(m, 0.52));
    for (const s of [-1, 1]) m.at([s * 0.56, 0.12, 0.98], 0, () => foxStatue(m, s));
  },
  'wish-lantern': (m) => {
    // Paper on a frame of bamboo; the flame shows through from below.
    const R = 0.198, lo = 0.012, hi = 0.452;
    m.put(sheet(9, 32, (u, v) => { const a = v * TAU, q = 1 / Math.pow(Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5, 0.2), r = R * (0.80 + 0.22 * Math.sin(Math.PI * (0.12 + u * 0.72))) * lerp(1, q, 0.75) * 0.93; return [Math.sin(a) * r, lerp(lo, hi, u), Math.cos(a) * r]; }, null, true), '#ffdca6', { mat: 'lamp', vary: 0, dirt: 0, ao: 0.15, paint: (p, _n, c) => { const t = (p.y - lo) / (hi - lo); c.lerp(rgb('#f08a3c'), 0.55 * (1 - t) ** 2.2); } });
    for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2; m.at([0, 0, 0], a, () => { m.put(beam([0, 0.25, 0.5, 0.75, 1].map((u) => { const k = R * (0.80 + 0.22 * Math.sin(Math.PI * (0.12 + u * 0.72))) * lerp(1, 1 / Math.pow(2 * Math.SQRT1_2 ** 5, 0.2), 0.75) * 0.93 * Math.SQRT1_2 + 0.002; return [-k, lerp(lo, hi, u), k]; }), 0.016, 0.016, { n: 8 }), C.wood); m.at([0, 0.25, 0.196], [0.02, 0, 0], () => flower(m, 0.085, { color: '#c9493a', deep: 0.10 })); for (const [y, w] of [[lo, 0.166], [hi, 0.174]]) m.put(beam([[-w - 0.012, y, w], [w + 0.012, y, w]], 0.024, 0.024), C.dark); }); }
    m.put(box(0.42, 0.026, 0.42, { b: 0.01, n: 4 }).translate(0, 0.455, 0), C.dark); m.put(box(0.30, 0.012, 0.30, { b: 0.005 }).translate(0, 0.468, 0), C.gold, { mat: 'brass' });
    m.put(cylinder(0.06, 0.05, 0.03, 12).translate(0, 0.0, 0), C.dark); m.put(lathe([[0, 0.02], [0.028, 0.03], [0.034, 0.06], [0.018, 0.11], [0, 0.16]], 10), '#ffb24a', { mat: 'lamp', dirt: 0, ao: 0 }); for (const a of [0, Math.PI / 2]) m.put(box(0.34, 0.012, 0.02).rotateY(a).translate(0, 0.0, 0), C.wood);
    m.put(rope([[0, 0.0, 0], [0, -0.05, 0]], 0.02, 3, { n: 6, sides: 4 }), '#c9493a'); m.put(ball(0.022, [1, 1, 1], 9).translate(0, -0.062, 0), C.gold, { mat: 'brass' }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; m.put(tube([[0, -0.075, 0], [Math.cos(a) * 0.012, -0.12, Math.sin(a) * 0.012], [Math.cos(a) * 0.02, -0.185, Math.sin(a) * 0.02]], 0.0065, { n: 4, sides: 4 }), '#c9493a'); }
  },
};
/** The triangle under the roof at the end of a building. */
export const gableEnd = (x, z0, z1, y0, y1) => sheet(6, 8, (u, v) => { const k = lerp(-1, 1, v), z = lerp(z0, z1, v); return [x, lerp(y0, y0 + (y1 - y0) * (1 - Math.abs(k)) * (0.78 + 0.22 * (1 - Math.abs(k))), u), z]; });

/** A slope of tiles alone, over a door. */
function half(m, { w, y0, z0, y1, z1, color, cols, rows }) {
  // The slope behind is hidden in the wall: only a thin ridge shows.
  gable(m, { w, d: z1 - z0, back: 0.05, backEave: y0 - 0.03, top: y0, eave: y1, z: z0, color, cols, rows, rafters: 11, high: 0.05, ends: 0.5, thick: 0.022, lift: 0.03, bend: 0.3 });
}
export function star(m, r, x, y, z, color, mat = 'cool') {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i / 10) * TAU, k = i % 2 ? r * 0.46 : r; shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k); }
  shape.closePath();
  m.put(crease2(new THREE.ExtrudeGeometry(shape, { depth: 0.008, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 })).translate(x, y, z), color, { mat, dirt: 0, ao: 0.2 });
}
const crease2 = (g) => crease(g, 0.4);
/** An arcade cabinet, facing +z. */
function cabinet(m, color, glow) {
  const side = new THREE.Shape(); side.moveTo(-0.15, 0); side.lineTo(0.14, 0); side.lineTo(0.14, 0.36); side.lineTo(0.17, 0.42); side.lineTo(0.05, 0.50); side.lineTo(0.0, 0.76); side.lineTo(0.10, 0.80); side.lineTo(0.08, 0.92); side.lineTo(-0.15, 0.92); side.closePath();
  for (const s of [-1, 1]) m.put(crease(new THREE.ExtrudeGeometry(side, { depth: 0.022, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.004, bevelSegments: 1 }), 0.4).rotateY(-Math.PI / 2).translate(s * 0.155 + 0.011, 0, 0), color, { mat: 'lacquer' });
  m.put(box(0.29, 0.36, 0.27), C.ink); m.put(box(0.29, 0.92, 0.10).translate(0, 0, -0.09), C.ink); m.put(box(0.29, 0.03, 0.15).rotateX(0.45).translate(0, 0.40, 0.10), '#2d2438');
  m.put(box(0.25, 0.22, 0.012).rotateX(-0.19).translate(0, 0.52, 0.035), glow, { mat: 'cool', ao: 0.1 }); m.put(box(0.28, 0.10, 0.03).rotateX(0.12).translate(0, 0.80, 0.075), '#ffd77a', { mat: 'cool', ao: 0.1 });
  m.put(tube([[-0.07, 0.43, 0.11], [-0.075, 0.47, 0.105]], 0.007, { n: 2, sides: 6 }), C.iron, { mat: 'iron' }); m.put(ball(0.02, [1, 1, 1], 9).translate(-0.076, 0.485, 0.103), '#e5484d', { mat: 'glaze' }); for (let i = 0; i < 4; i++) m.put(cylinder(0.012, 0.012, 0.012, 9, 0.003).rotateX(0.45).translate(0.02 + (i % 2) * 0.05 , 0.43 - Math.floor(i / 2) * 0.015, 0.09 + Math.floor(i / 2) * 0.045), ['#ffcf56', '#7fd0c0', '#ff8fa8', '#8fb2ff'][i], { mat: 'glaze' });
}
export function sack(m, r, h, grainColor) {
  m.put(lathe([[0, 0], [0.86, 0], [1.02, 0.16], [1.04, 0.45], [0.94, 0.78], [0.90, 0.88], [0.98, 0.95], [0.92, 1.0], [0.80, 0.96], [0.76, 0.86]].map(([a, b]) => [a * r, b * h]), 16, { hard: 0.9, wave: (a, y) => 1 + 0.035 * Math.sin(a * 5 + y * 30) }), '#cfb98d');
  m.put(ball(r * 0.80, [1, 0.32, 1], 12).translate(0, h * 0.86, 0), grainColor);
}
export const pool = (rx, rz, y) => new THREE.CircleGeometry(1, 34).rotateX(-Math.PI / 2).scale(rx, 1, rz).translate(0, y, 0);
/** A lily pad with its cut. */
export const pad = (r, turn) => new THREE.CircleGeometry(r, 14, 0.3, TAU - 0.6).rotateX(-Math.PI / 2).rotateY(turn);
export function lotus(m, x, y, z, r, color = '#f2b6c6') {
  for (const [n, tilt, k] of [[7, 0.55, 1], [5, 1.05, 0.8]]) for (let i = 0; i < n; i++) m.put(ball(r * 0.5 * k, [0.55, 0.22, 1], 7).translate(0, 0, r * 0.45 * k).rotateX(-tilt).rotateY((i / n) * TAU + tilt).translate(x, y + r * 0.12, z), color, { vary: 0.06, dirt: 0 });
  m.put(ball(r * 0.18, [1, 1, 1], 7).translate(x, y + r * 0.30, z), C.gold);
}
export function koi(m, x, y, z, turn, k, color) {
  m.at([x, y, z], turn, () => {
    m.put(tube([[-1.0 * k, 0, 0.12 * k], [-0.4 * k, 0, -0.06 * k], [0.3 * k, 0, 0.05 * k], [0.9 * k, 0, 0]], (t) => k * 0.24 * Math.sin(Math.PI * (0.10 + t * 0.80)) ** 0.8, { n: 10, sides: 8 }).scale(1, 0.4, 1), color, { dirt: 0, paint: (p, _n, c) => { if (Math.sin(p.x / k * 5 + 1) > 0.45) c.set(C.white); } });
    m.put(sheet(3, 4, (u, v) => [-0.9 * k - u * 0.55 * k, 0.004, 0.10 * k + (v - 0.5) * 0.62 * k * u]), C.white, { mat: 'leaf', dirt: 0 });
  });
}
/** The leaning pine of the courtyards: as high and wide as before (its top is at 1.77). */
function oldPine(m, x, z) {
  m.at([x, 0, z], 0, () => pine(m, [[-0.30, 1.62, -0.02, 0.42], [-0.52, 1.24, 0.06, 0.40], [0.22, 1.16, 0.02, 0.44], [-0.30, 0.94, 0.16, 0.30], [0.00, 1.42, -0.18, 0.34]].map(([a, b, c, r]) => [a, b, c, r * 0.95]), [[0, 0, 0], [0.04, 0.30, 0.0], [-0.10, 0.62, 0.02], [-0.04, 0.95, 0], [-0.22, 1.28, -0.02], [-0.28, 1.52, -0.02]], 0.095, 0.042, {}));
}
/** Poles tied with rope, planks, a ladder: it is stretched in height while the work goes on. */
function scaffolding(m, x, z, h, { home }) {
  const POLE = '#c79a5a', tie = (p, r = 0.045) => { for (const a of [0.7, -0.7]) m.put(new THREE.TorusGeometry(r, 0.0095, 4, 10).rotateX(Math.PI / 2 + a).translate(...p), C.straw); };
  const pole = (a, b, r = 0.030) => m.put(tube([a, a.map((v, i) => (v + b[i]) / 2 + (m.random() - 0.5) * 0.012), b], r, { n: 6, sides: 8 }), POLE, { vary: 0.14, paint: (p, _n, c) => c.multiplyScalar(0.80 + 0.30 * noise(p.x * 24, p.y * 7, p.z * 24)) });
  for (const a of [-1, 1]) for (const b of [-1, 1]) { m.put(rock(0.10, m.random, { squash: [1.15, 0.6, 1.15], detail: 1 }).translate(a * x, 0.05, b * z), C.stone); pole([a * x, 0.06, b * z], [a * x, h, b * z], 0.040); m.put(tube([[a * x, h - 0.02, b * z], [a * x, h + 0.03, b * z]], 0.044, { n: 2, sides: 8 }), C.dark); }
  const levels = home ? [0.62, 1.12, h - 0.10] : [0.46, 0.90, h - 0.12];
  for (const y of levels) { for (const s of [-1, 1]) { pole([-x - 0.10, y, s * (z + 0.045)], [x + 0.10, y, s * (z + 0.045)]); pole([s * (x + 0.045), y + 0.05, -z - 0.08], [s * (x + 0.045), y + 0.05, z + 0.08]); for (const t of [-1, 1]) tie([s * x, y, t * z], 0.062); } }
  for (const s of [-1, 1]) { pole([s * (x + 0.07), 0.12, -z], [s * (x + 0.07), levels[1], z], 0.022); pole([-x * s, 0.12, -z - 0.07], [x * s, levels[1], -z - 0.07 - s * 0.02], 0.022); }
  // Boards on the second level, tools and stones waiting.
  if (home) { for (const s of [-1, 1]) planks(m, -x, x, s * z - 0.13, s * z + 0.13, levels[1] + 0.075, { across: 0.13, thick: 0.03, n: 7 }); planks(m, -x - 0.12, -x + 0.12, -z, z, levels[1] + 0.105, { across: 0.12, thick: 0.03, along: 'z', n: 6 }); }
  else planks(m, -x, x, -z, z, levels[1] + 0.075, { across: 0.11, thick: 0.03, n: 5 });
  const lx = home ? 0.74 : -0.36, lz = home ? 1.16 : 0.50, ly = home ? 1.32 : 1.02;
  for (const s of [-1, 1]) m.put(tube([[lx + s * 0.10, 0.01, lz], [lx + s * 0.095, ly / 2, lz - 0.09], [lx + s * 0.085, ly, lz - 0.17]], 0.019, { n: 6, sides: 7 }), C.pale); for (let i = 0; i < 8; i++) { const t = (i + 0.7) / 8.4; m.put(tube([[lx - 0.12, ly * t, lz - 0.17 * t], [lx + 0.12, ly * t, lz - 0.17 * t]], 0.013, { n: 2, sides: 6 }), C.wood); }
  if (home) { crate(m, [-1.02, 0.02, 0.60], 0.30, 0.18, 0.24, { turn: 0.1 }); for (let i = 0; i < 4; i++) m.put(beam([[-0.62, 0.045 + (i % 2) * 0.05, 0.62 + i * 0.05], [0.10, 0.045 + (i % 2) * 0.05, 0.66 + i * 0.05]], 0.055, 0.045), C.board, { vary: 0.13, paint: grain('x') }); jar(m, [-1.18, 0.02, 0.36], 0.075, 0.17, { color: '#5f9a8a' }); m.put(cylinder(0.06, 0.075, 0.12, 12).translate(-0.1, levels[1] + 0.09, z), C.pale); }
  else { m.put(box(1.30, 0.05, 0.94, { b: 0.015, n: 6 }), C.stone2, { paint: mossy(0.4) }); crate(m, [0.38, 0.05, 0.26], 0.30, 0.22, 0.26, { turn: 0.05 }); for (let i = 0; i < 5; i++) m.put(box(0.16, 0.07, 0.10, { b: 0.015 }).translate(-0.10 + (i % 3) * 0.17 - Math.floor(i / 3) * -0.08, 0.05 + Math.floor(i / 3) * 0.07, -0.22), C.stone); m.at([0.30, h - 0.08, z + 0.055], 0, () => { m.put(sheet(5, 8, (u, v) => [lerp(-0.19, 0.19, v), 0.01 - u * 0.20, 0.012 * Math.sin(v * 8 + u * 2)]), '#b8433a', { mat: 'leaf' }); m.at([0, -0.09, 0.016], 0, () => flower(m, 0.055)); }); }
  // A hanging pulley with its bucket, and the lamp of the workers.
  const px = home ? -0.55 : 0.18, py = h - 0.10; pole([px, py + 0.05, -z], [px, py + 0.05, z + (home ? 0.24 : 0.10)], 0.024); m.put(rope([[px, py, z + (home ? 0.20 : 0.06)], [px, py - 0.35, z + (home ? 0.20 : 0.06)]], 0.018, 7, { n: 14, sides: 3 }), C.straw); m.put(lathe([[0, 0], [0.05, 0], [0.066, 0.10], [0.056, 0.10], [0.044, 0.02], [0, 0.02]], 12).translate(px, py - 0.46, z + (home ? 0.20 : 0.06)), C.pale); m.put(new THREE.TorusGeometry(0.055, 0.006, 5, 12, Math.PI).translate(px, py - 0.37, z + (home ? 0.20 : 0.06)), C.iron, { mat: 'iron' });
  m.at(home ? [x, 1.56, z + 0.07] : [x + 0.02, 1.09, z + 0.07], 0, () => chochin(m, 0.066, 0.13, { cord: 0.02, ribs: 7, sides: 12 }));
}
/** The boards where orders and missions hang. */
function board(m, x, high, { papers, h, roof, foot, wide }) {
  footing(m, foot[0], foot[1], 0.08, { size: 0.24 }); if (wide) footing(m, foot[0] - 0.2, foot[1] - 0.14, 0.13, { size: 0.24 });
  const y0 = wide ? 0.13 : 0.08; for (const s of [-1, 1]) { post(m, [s * x, y0, 0], high + 0.06, 0.09, {}); m.put(beam([[s * x, high - 0.14, 0.02], [s * x, high + 0.10, roof.d * 0.72]], 0.04, 0.045), C.wood); m.put(beam([[s * x, high - 0.14, -0.02], [s * x, high + 0.10, -roof.d * 0.72]], 0.04, 0.045), C.wood); m.put(beam([[s * x, high + 0.145, -roof.d * 0.85], [s * x, high + 0.145, roof.d * 0.85]], 0.055, 0.05), C.dark); }
  m.put(beam([[-x - 0.10, high + 0.09, 0], [x + 0.10, high + 0.09, 0]], 0.07, 0.08), C.dark, { paint: grain('x') });
  const n = Math.round((x * 2) / 0.17); for (let i = 0; i < n; i++) m.put(box((x * 2 - 0.10) / n - 0.004, h[1] - h[0], 0.028, { b: 0.004, n: 5 }).translate(lerp(-x + 0.05, x - 0.05, (i + 0.5) / n), h[0], 0), C.board, { vary: 0.12, paint: grain('y') });
  // Seen from behind too: one dark board closes the joints, two battens and a brace hold the planks.
  m.put(box(x * 2 - 0.08, h[1] - h[0] - 0.02, 0.012, { b: 0.002, n: 2 }).translate(0, h[0] + 0.01, -0.012), C.dark, { paint: grain('x') });
  for (const s of [-1, 1]) m.put(box((x * 2 - 0.12) / 2, h[1] - h[0] - 0.05, 0.012, { b: 0.003, n: 3 }).translate(s * (x - 0.06) / 2, h[0] + 0.025, -0.020), C.wood, { vary: 0.1, paint: grain('x') });
  for (const k of [-0.62, 0, 0.62]) m.put(beam([[k * x, h[0] + 0.02, -0.034], [k * x, h[1] - 0.02, -0.034]], 0.055, 0.022, { b: 0.005 }), C.dark, { paint: grain('y') });
  for (const y of [h[0], h[1]]) m.put(beam([[-x + 0.02, y, 0.004], [x - 0.02, y, 0.004]], 0.06, 0.055), C.dark, { paint: grain('x') });
  // Sheets of paper, a little curled, with lines of ink, seals and pins.
  for (const [i, [px, py, w, l]] of papers.entries()) m.at([px, py + l / 2 - 0.02, 0.020], [0, 0, (m.random() - 0.5) * 0.08], () => {
    m.put(sheet(6, 3, (u, v) => [(v - 0.5) * w, -u * l, 0.006 + 0.026 * u ** 4 + 0.006 * (v * 2 - 1) ** 2]), ['#f6ecd2', '#f1dfb6', '#efd3cf', '#dfe6d6'][i % 4], { mat: 'leaf', vary: 0.03, dirt: 0 });
    m.put(ball(0.013, [1, 1, 0.7], 8).translate(0, -0.022, 0.018), i % 2 ? '#c9493a' : C.gold, { mat: 'lacquer' }); const lines = Math.floor((l - 0.10) / 0.042); for (let k = 0; k < lines; k++) m.put(box(w * (k % 3 === 2 ? 0.42 : 0.66), 0.009, 0.002, { b: 0.0006, n: 1 }).translate(k % 3 === 2 ? -w * 0.12 : 0, -0.062 - k * 0.042, 0.0140 + 0.026 * ((0.062 + k * 0.042) / l) ** 4), '#5b4a48', { dirt: 0 });
    m.put(box(0.030, 0.030, 0.002, { b: 0.0008, n: 1 }).translate(w * 0.28, -l + 0.022, 0.037), '#c9493a', { dirt: 0 });
  });
  for (const s of [-1, 1]) m.at([s * x, high - 0.02, 0.115], 0, () => { m.put(beam([[0, 0.01, -0.08], [0, 0.01, 0.015]], 0.02, 0.02), C.iron, { mat: 'iron' }); chochin(m, wide ? 0.082 : 0.066, wide ? 0.17 : 0.14, { cord: 0.03, ribs: 7, sides: 14 }); });
  gable(m, { ...roof, color: C.green, cols: Math.round(roof.w * 17), rows: wide ? 5 : 4, rafters: Math.round(roof.w * 11), high: 0.07, ends: 0.8, thick: 0.026, lift: 0.045 });
  m.at([0, roof.eave - 0.035, roof.d * 0.62], [0.08, 0, 0], () => plaque(m, wide ? 0.34 : 0.22, wide ? 0.19 : 0.13, { face: '#2f6a55' }));
}
/** A small torii between two pillars `x` from the middle, `h` high. */
export function torii(m, x, h, { rope: withRope = true } = {}) {
  const curve = (y, w, lift) => Array.from({ length: 7 }, (_, i) => { const t = i / 3 - 1; return [t * w, y + lift * Math.abs(t) ** 2.4, 0]; });
  for (const s of [-1, 1]) { m.put(tube([[s * x, 0.02, 0], [s * x * 0.96, h * 0.5, 0], [s * x * 0.93, h, 0]], h * 0.066, { n: 7, sides: 14 }), C.vermilion, { mat: 'lacquer', paint: (p, _n, c) => { if (p.y < h * 0.2) c.set(C.ink); } }); m.put(lathe([[0, 0], [h * 0.13, 0], [h * 0.12, h * 0.045], [0.0, h * 0.05]], 12).translate(s * x, 0, 0), C.stone); m.put(lathe([[h * 0.06, 0], [h * 0.085, h * 0.02], [h * 0.06, h * 0.035]], 14).translate(s * x * 0.935, h * 0.94, 0), C.ink); }
  m.put(beam([[-x * 1.22, h * 0.76, 0], [x * 1.22, h * 0.76, 0]], h * 0.075, h * 0.09, { n: 8 }), C.vermilion, { mat: 'lacquer' }); m.put(beam(curve(h * 1.0, x * 1.34, h * 0.075), h * 0.12, h * 0.085, { n: 12 }), C.vermilion, { mat: 'lacquer' }); m.put(beam(curve(h * 1.075, x * 1.42, h * 0.08), h * 0.17, h * 0.07, { n: 12 }), C.slate, { mat: 'roof' });
  m.put(box(h * 0.09, h * 0.2, h * 0.06).translate(0, h * 0.78, 0), C.vermilion); m.at([0, h * 0.88, h * 0.055], 0, () => plaque(m, h * 0.17, h * 0.17, { face: '#3a2320' })); if (withRope) shimenawa(m, [-x * 0.90, h * 0.68, h * 0.075], [x * 0.90, h * 0.68, h * 0.075], { drop: h * 0.06, thick: h * 0.055, papers: 4, tassels: 3 });
}
/** A stone fox with its red bib, looking ahead. */
function foxStatue(m, s) {
  m.put(box(0.17, 0.12, 0.17, { b: 0.018 }), C.stone, { paint: mossy(0.6) }); const G = '#c9c8bc';
  m.put(ball(0.062, [0.85, 1.35, 1], 10).rotateX(0.25).translate(0, 0.195, -0.01), G); m.put(ball(0.052, [1, 0.9, 1], 10).translate(0, 0.30, 0.025), G); m.put(ball(0.022, [0.9, 0.8, 1.7], 8).translate(0, 0.287, 0.075), G);
  for (const k of [-1, 1]) { m.put(new THREE.ConeGeometry(0.018, 0.055, 6).translate(k * 0.028, 0.358, 0.012), G); m.put(tube([[k * 0.03, 0.22, 0.04], [k * 0.032, 0.16, 0.055], [k * 0.032, 0.125, 0.065]], 0.016, { n: 4, sides: 7 }), G); } m.put(tube([[0, 0.15, -0.06], [s * 0.05, 0.20, -0.095], [s * 0.03, 0.30, -0.10]], (t) => 0.018 + 0.022 * Math.sin(Math.PI * t), { n: 7, sides: 8 }), G);
  m.put(ball(0.05, [1, 0.75, 0.55], 9).translate(0, 0.235, 0.038), '#c03a30');
}
/** A small bronze bell at the corner of a roof. */
function bell(m) { m.put(tube([[0, 0, 0], [0, -0.05, 0]], 0.005, { n: 1, sides: 4 }), C.ink); m.put(lathe([[0.045, -0.15], [0.042, -0.13], [0.034, -0.08], [0.018, -0.055], [0, -0.05]], 10), C.gold, { mat: 'brass' }); m.put(box(0.03, 0.05, 0.004, { b: 0.001, n: 1 }).translate(0, -0.21, 0), C.gold, { mat: 'brass' }); }
/** Three masks of the fair on the wall: the fox, the red ogre, the round woman. */
function masks(m, [x, y, z]) {
  for (const [i, c] of [C.white, '#c9443a', '#f3dcc4'].entries()) m.at([x + i * 0.42, y, z], 0, () => { m.put(ball(0.085, [1, 1.12, 0.45], 12), c, { mat: 'lacquer' }); for (const s of [-1, 1]) { m.put(ball(0.014, [1.7, 0.6, 0.6], 6).rotateZ(s * 0.35).translate(s * 0.034, 0.012, 0.040), C.ink); if (i < 2) m.put(new THREE.ConeGeometry(0.022, 0.07, 6).rotateZ(-s * 0.2).translate(s * 0.05, 0.105, 0.0), i ? C.cream : c); else m.put(ball(0.018, [1, 0.8, 0.4], 6).translate(s * 0.045, -0.025, 0.036), '#ec9a8f'); } m.put(ball(0.012, [1.8, 0.7, 0.6], 6).translate(0, -0.05, 0.036), '#a5322a'); });
}
/** The spirit who travels: a round tanuki with a straw hat, a cape, a pack taller than its head, a staff with a lantern. */
function traveler(m) {
  const FUR = '#a9795a', DARKER = '#6d4a3a', MASK = '#8a6250', BELLY = '#ecd6b2', CAPE = '#4f8480';
  const body = blobs([[0, 0.42, 0, 0.30, 1, 1.05, 0.92], [0, 0.26, 0.02, 0.29, 1.06, 0.8, 0.98], [0, 0.80, 0.03, 0.255, 1.08, 0.92, 1], [0, 0.76, 0.17, 0.11, 1.5, 0.8, 1], [-0.215, 0.965, 0.0, 0.065], [0.215, 0.965, 0.0, 0.065]], 26);
  // The colours of the coat melt one into the other: light belly and cheeks, dark around the eyes.
  const soft = (v, a, b) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, dye = new THREE.Color();
  m.put(sculpt(body, [-0.45, 0, -0.42], [0.45, 1.1, 0.42], 0.0125), '#ffffff', { vary: 0, dirt: 0, paint: (p, n, c) => {
    c.set(FUR).lerp(dye.set(DARKER), 0.45 * soft(-p.z, 0, 0.3) + 0.6 * soft(p.y, 0.93, 1.0));
    if (p.y < 0.62) c.lerp(dye.set(BELLY), soft(p.z, 0.06, 0.16) * (1 - soft(Math.abs(p.x), 0.15, 0.21)) * soft(p.y, 0.08, 0.16));
    else {
      const x = Math.abs(p.x), front = soft(p.z, 0.06, 0.15), eye = Math.hypot((x - 0.125) / 1.35, (p.y - 0.792) / 0.80 + (x - 0.125) * 0.35);
      c.lerp(dye.set(BELLY), front * Math.max(1 - soft(p.y, 0.755, 0.80), (1 - soft(x, 0.020, 0.045)) * (1 - soft(p.y, 0.86, 0.95))));
      c.lerp(dye.set(MASK), front * (1 - soft(eye, 0.066, 0.086)));
      c.lerp(dye.set('#f6e3c2'), front * (1 - soft(Math.hypot((x - 0.115) / 1.5, p.y - 0.893), 0.018, 0.034)));
      c.lerp(dye.set('#e79a80'), front * 0.55 * (1 - soft(Math.hypot((x - 0.195) / 1.2, p.y - 0.725), 0.015, 0.045)));
    }
    c.multiplyScalar(0.97 + 0.05 * Math.sin(p.y * 60 + Math.sin(p.x * 30) * 2 + n.x * 3) * (p.y < 0.62 && p.z > 0.1 ? 0.3 : 1));
  } });
  for (const s of [-1, 1]) {
    // Big eyes, wet, with two lights in them.
    m.at([s * 0.112, 0.806, 0.272], [0, s * 0.30, 0], () => { m.put(ball(0.046, [0.86, 1.16, 0.55], 18), '#2a1a16', { mat: 'glaze' }); m.put(ball(0.030, [0.86, 0.80, 0.4], 14).translate(0, -0.018, 0.0165), '#7a4526', { mat: 'glaze', ao: 0 }); m.put(ball(0.0145, [1, 1.1, 0.5], 10).translate(0.011, 0.021, 0.0225), C.white, { ao: 0, glow: 0.3 }); m.put(ball(0.007, [1, 1, 0.5], 8).translate(-0.013, -0.022, 0.0255), C.white, { ao: 0, glow: 0.3 }); });
    for (const k of [0, 1]) m.put(tube([[s * 0.150, 0.742 - k * 0.022, 0.262], [s * 0.225, 0.742 - k * 0.034, 0.262], [s * 0.285, 0.728 - k * 0.044, 0.235]], (t) => 0.0032 * (1 - t * 0.6), { n: 5, sides: 4 }), DARKER);
    // Feet in straw sandals.
    m.put(ball(0.095, [0.92, 0.62, 1.25], 14).translate(s * 0.125, 0.068, 0.085), DARKER); m.put(ball(0.105, [0.95, 0.20, 1.28], 16).translate(s * 0.125, 0.018, 0.09), C.straw);
    m.put(tube([[s * 0.125 - 0.075, 0.03, 0.09], [s * 0.125 - 0.03, 0.105, 0.135], [s * 0.125, 0.085, 0.185], [s * 0.125 + 0.03, 0.105, 0.135], [s * 0.125 + 0.075, 0.03, 0.09]], 0.010, { n: 12, sides: 5 }), '#c9443a');
    // Sleeves with a gold hem, and round hands.
    const hand = [s > 0 ? 0.375 : -0.215, s > 0 ? 0.52 : 0.42, 0.245], cuff = [s * (s > 0 ? 0.36 : 0.24), s > 0 ? 0.505 : 0.42, 0.205];
    m.put(tube([[s * 0.22, 0.585, 0.0], [s * 0.31, 0.505, 0.06], [s * 0.335, 0.475, 0.12], cuff], (t) => 0.060 + t * 0.018, { n: 10, sides: 14 }), CAPE); m.put(tube([[s * 0.335, 0.475, 0.12].map((v, i) => lerp(v, cuff[i], 0.72)), cuff.map((v, i) => v + [0, 0.002, 0.004][i])], 0.082, { n: 2, sides: 14 }), '#e3b04c');
    m.put(ball(0.058, [1, 0.95, 1], 14).translate(...hand), DARKER); m.put(ball(0.022, [1, 1, 1], 8).translate(hand[0] - s * 0.036, hand[1] + 0.034, hand[2] + 0.022), DARKER);
  }
  // Plum flowers sewn on the band of the cape.
  for (let i = 0; i < 9; i++) { const a = lerp(0.62, TAU - 0.62, i / 8), u = (0.655 - 0.261) / 0.495, v = (a - 0.36) / (TAU - 0.72), r = (0.235 + 0.135 * Math.sin(u * 1.9)) * (1 + 0.035 * Math.sin(v * 44) * u) + 0.004; m.at([Math.sin(a) * r * 1.05, 0.261, Math.cos(a) * r * 0.98], [0, a, 0], () => { for (let k = 0; k < 5; k++) { const q = k * TAU / 5; m.put(ball(0.0105, [1, 1, 0.35], 8).translate(Math.sin(q) * 0.0125, Math.cos(q) * 0.0125, 0), '#f1e3c4'); } m.put(ball(0.006, [1, 1, 0.6], 6).translate(0, 0, 0.003), '#e3b04c'); }); }
  // A thick tail with its rings.
  m.put(tube([[0.17, 0.16, -0.24], [0.33, 0.12, -0.30], [0.47, 0.20, -0.26], [0.52, 0.35, -0.20]], (t) => 0.055 + 0.075 * Math.sin(Math.PI * Math.min(1, t * 0.82 + 0.12)), { n: 26, sides: 16 }), FUR, { vary: 0, dirt: 0, paint: (p, _n, c) => { const t = Math.hypot(p.x - 0.17, (p.y - 0.14) * 1.1); c.set(FUR).lerp(dye.set(DARKER), soft(Math.sin(t * 38), -0.1, 0.4)); } });
  m.put(ball(0.030, [1.3, 0.85, 0.8], 14).translate(0, 0.774, 0.314), C.ink, { mat: 'glaze' }); m.put(ball(0.008, [1.5, 0.7, 0.5], 8).translate(0.004, 0.788, 0.334), C.white, { ao: 0 });
  m.put(tube([[0, 0.750, 0.318], [0, 0.728, 0.314]], 0.0045, { n: 2, sides: 5 }), C.ink); for (const s of [-1, 1]) m.put(tube([[0, 0.729, 0.314], [s * 0.026, 0.713, 0.306], [s * 0.052, 0.727, 0.288]], 0.0052, { n: 7, sides: 5 }), C.ink);
  // The cape, open in front, with a border and a knot.
  const cape = (k) => sheet(26, 120, (u, v) => { const a = lerp(0.36, TAU - 0.36, v), y = lerp(0.655, 0.16, u), r = (0.235 + 0.135 * Math.sin(u * 1.9)) * (1 + 0.035 * Math.sin(v * 44) * u) + k; return [Math.sin(a) * r * 1.05, y, Math.cos(a) * r * 0.98]; }); m.put(cape(0), CAPE, { mat: 'leaf', vary: 0, paint: (p, _n, c) => { const a = Math.atan2(p.x, p.z), fold = 0.90 + 0.14 * Math.sin((a / TAU) * 44 + 1.2); if (p.y < 0.205) c.set('#e3b04c'); else if (p.y < 0.222 || (p.y > 0.300 && p.y < 0.312)) c.set('#f1e3c4'); else if (p.y < 0.300) c.set('#3b6663'); else if (p.y > 0.60) c.multiplyScalar(0.75); c.multiplyScalar(fold); } });
  m.put(tube([[-0.22, 0.63, 0.13], [-0.10, 0.60, 0.245], [0, 0.595, 0.27], [0.10, 0.60, 0.245], [0.22, 0.63, 0.13]], 0.032, { n: 12, sides: 8 }), '#c9583f'); for (const s of [-1, 1]) m.put(ball(0.045, [1.25, 0.7, 0.5], 8).rotateZ(s * 0.5).translate(s * 0.05, 0.585, 0.30), '#c9583f'); m.put(ball(0.024, [1, 1, 0.7], 8).translate(0, 0.592, 0.315), '#a8432f');
  // The hat of straw, woven in rings.
  m.at([0.02, 0.99, 0.0], [0.05, 0, -0.04], () => { const hat = (d) => lathe(Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [0.40 * (1 - t) ** 0.92 + 0.006, d + 0.245 * t ** 1.05 + (i % 2) * 0.005]; }), 30, { hard: 0 }); m.put(hat(-0.03), '#dcb869', { vary: 0, dirt: 0, paint: (p, _n, c) => { const a = Math.atan2(p.x, p.z); c.multiplyScalar(0.90 + 0.13 * Math.sin(a * 24) * Math.min(1, Math.hypot(p.x, p.z) * 6)); } }); m.put(sheet(3, 30, (u, v) => { const a = v * TAU, r = lerp(0.395, 0.10, u); return [Math.sin(a) * r, lerp(-0.034, 0.10, u), Math.cos(a) * r]; }), '#a5834a', { mat: 'leaf' }); m.put(new THREE.TorusGeometry(0.398, 0.013, 6, 34).rotateX(Math.PI / 2).translate(0, -0.03, 0), '#b98d45'); m.put(new THREE.TorusGeometry(0.165, 0.014, 6, 24).rotateX(Math.PI / 2).translate(0, 0.128, 0), '#c9443a'); });
  // On its back a chest of drawers, a rolled mat, a gourd.
  m.at([0, 0.36, -0.36], 0, () => { m.put(box(0.42, 0.50, 0.20, { b: 0.015, n: 4 }), C.wood, { paint: grain('x') }); for (let i = 0; i < 4; i++) { m.put(box(0.36, 0.095, 0.02).translate(0, 0.035 + i * 0.112, -0.102), C.pale, { vary: 0.12 }); m.put(ball(0.013, [1, 1, 1], 7).translate(0, 0.082 + i * 0.112, -0.118), C.gold, { mat: 'brass' }); } m.put(tube([[-0.27, 0.56, 0], [0, 0.56, 0], [0.27, 0.56, 0]], 0.075, { n: 5, sides: 14 }), '#c9b06a'); for (const s of [-1, 1]) m.put(new THREE.TorusGeometry(0.078, 0.010, 5, 16).rotateY(Math.PI / 2).translate(s * 0.15, 0.56, 0), '#c9443a'); for (const s of [-1, 1]) m.put(beam([[s * 0.15, 0.50, 0.08], [s * 0.19, 0.36, 0.34], [s * 0.17, 0.12, 0.40]], 0.04, 0.014, { n: 6 }), DARKER); });
  m.put(lathe([[0, 0], [0.05, 0.005], [0.066, 0.05], [0.032, 0.10], [0.044, 0.14], [0.018, 0.18], [0, 0.182]], 12).translate(-0.29, 0.30, -0.33), '#c9803f', { mat: 'glaze' });
  // The staff and its lantern.
  m.put(tube([[0.40, 0.0, 0.26], [0.405, 0.6, 0.255], [0.395, 1.10, 0.25], [0.405, 1.36, 0.245]], 0.023, { n: 12, sides: 8 }), C.wood, { paint: grain('y') }); m.put(tube([[0.40, 1.30, 0.247], [0.46, 1.345, 0.245], [0.50, 1.31, 0.245]], 0.012, { n: 6, sides: 6 }), C.iron, { mat: 'iron' }); m.at([0.495, 1.315, 0.245], 0, () => chochin(m, 0.082, 0.17, { cord: 0.03 })); m.put(rope([[0.375, 0.72, 0.255], [0.43, 0.725, 0.255]], 0.02, 1, { n: 4, sides: 4 }), C.straw);
  // What it sells, at its feet.
  crate(m, [-0.42, 0, 0.02], 0.30, 0.19, 0.24, { turn: 0.25 }); jar(m, [-0.44, 0.205, 0.0], 0.075, 0.15, { color: '#5f8a9a' }); m.put(tube([[-0.38, 0.23, 0.08], [-0.28, 0.23, 0.05]], 0.022, { n: 2, sides: 8 }), C.cream);
}

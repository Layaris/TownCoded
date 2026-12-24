import * as THREE from 'three';
import type { SeasonTheme } from '@towncoded/shared';
import { seeded } from './voxel';

/**
 * What lies on the lawn, drawn once by the page as seen from above: daisies, buttercups and clover from spring to summer,
 * petals under the cherries, maple and ginkgo leaves in autumn. One reading of one picture, no object and no draw call.
 * Alpha is how easily a thing is found there: the lawn shows only those above a line that goes up and down with the patches.
 */
const SIZE = 1024;
/** Tiles of lawn covered by one picture. */
export const LITTER_SPAN = 4.6;
export type Strewn = Exclude<SeasonTheme, 'yuki'>;
type Pen = CanvasRenderingContext2D;
const TURN = Math.PI * 2;

const oval = (pen: Pen, x: number, y: number, a: number, b: number, turn = 0) => {
  pen.beginPath();
  pen.ellipse(x, y, a, b, turn, 0, TURN);
  pen.fill();
};
const pick = <T,>(random: () => number, list: readonly T[]) => list[Math.floor(random() * list.length)]!;

/** Each is drawn around the origin, one unit wide more or less. */
const THINGS = {
  daisy(pen: Pen, random: () => number) {
    const petals = 9 + Math.floor(random() * 4), white = pick(random, ['#fbf8f0', '#f6eef2', '#fff6e2']);
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * TURN;
      pen.fillStyle = i % 2 ? white : '#dfe0e2';
      oval(pen, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.2, 0.085, a);
    }
    pen.fillStyle = '#c98a14';
    oval(pen, 0.01, 0.02, 0.14, 0.14);
    pen.fillStyle = '#f5c531';
    oval(pen, -0.015, -0.02, 0.11, 0.11);
  },
  buttercup(pen: Pen, random: () => number) {
    const lit = pick(random, ['#f8cf2e', '#fbdc4a']);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TURN;
      pen.fillStyle = i % 2 ? lit : '#e6b31c';
      oval(pen, Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.2, 0.17, a);
    }
    pen.fillStyle = '#a97a10';
    oval(pen, 0, 0, 0.08, 0.08);
  },
  violet(pen: Pen, random: () => number) {
    const c = pick(random, ['#8f7bd8', '#a58be4', '#7c86dc']);
    for (const [a, r] of [[-0.6, 0.2], [0.6, 0.2], [2, 0.18], [-2, 0.18], [Math.PI, 0.24]] as const) {
      pen.fillStyle = c;
      oval(pen, Math.sin(a) * 0.2, -Math.cos(a) * 0.2, r, r * 0.8, a);
    }
    pen.fillStyle = '#f7e07a';
    oval(pen, 0, 0.03, 0.07, 0.07);
  },
  clover(pen: Pen, random: () => number) {
    const c = pick(random, ['#5f9a45', '#6ba84c', '#548f46']);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TURN;
      pen.fillStyle = c;
      oval(pen, Math.cos(a) * 0.22 - Math.sin(a) * 0.08, Math.sin(a) * 0.22 + Math.cos(a) * 0.08, 0.2, 0.13, a);
      oval(pen, Math.cos(a) * 0.22 + Math.sin(a) * 0.08, Math.sin(a) * 0.22 - Math.cos(a) * 0.08, 0.2, 0.13, a);
      pen.fillStyle = 'rgba(214,236,170,.55)';
      oval(pen, Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0.05, 0.15, a);
    }
  },
  petal(pen: Pen, random: () => number) {
    pen.fillStyle = pick(random, ['#f9c6d6', '#f4aec6', '#fbdbe4']);
    pen.beginPath();
    pen.moveTo(0, 0.5);
    pen.bezierCurveTo(-0.5, 0.2, -0.42, -0.42, -0.1, -0.46);
    pen.lineTo(0, -0.34);
    pen.lineTo(0.1, -0.46);
    pen.bezierCurveTo(0.42, -0.42, 0.5, 0.2, 0, 0.5);
    pen.fill();
    pen.fillStyle = 'rgba(226,120,156,.5)';
    oval(pen, 0, 0.3, 0.08, 0.17);
  },
  maple(pen: Pen, random: () => number) {
    const c = pick(random, ['#c8371f', '#d9541f', '#e8832a', '#b02a24', '#e39a35']);
    pen.fillStyle = c;
    pen.beginPath();
    // Seven fingers, the middle one the longest.
    const long = [0.3, 0.42, 0.5, 0.56, 0.5, 0.42, 0.3];
    long.forEach((r, i) => {
      const a = -Math.PI / 2 + (i - 3) * 0.72, between = a + 0.36;
      if (!i) pen.moveTo(Math.cos(a - 0.36) * 0.14, Math.sin(a - 0.36) * 0.14);
      pen.quadraticCurveTo(Math.cos(a - 0.2) * r * 0.72, Math.sin(a - 0.2) * r * 0.72, Math.cos(a) * r, Math.sin(a) * r);
      pen.quadraticCurveTo(Math.cos(a + 0.2) * r * 0.72, Math.sin(a + 0.2) * r * 0.72, Math.cos(between) * 0.17, Math.sin(between) * 0.17);
    });
    pen.fill();
    pen.strokeStyle = 'rgba(90,24,10,.55)';
    pen.lineWidth = 0.035;
    pen.beginPath();
    long.forEach((r, i) => {
      const a = -Math.PI / 2 + (i - 3) * 0.72;
      pen.moveTo(0, 0);
      pen.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
    });
    pen.moveTo(0, 0);
    pen.lineTo(0.05, 0.46);
    pen.stroke();
  },
  ginkgo(pen: Pen, random: () => number) {
    pen.fillStyle = pick(random, ['#eebb34', '#f4cf55', '#dba02a']);
    pen.beginPath();
    pen.moveTo(0, 0.3);
    pen.quadraticCurveTo(-0.3, 0.1, -0.5, -0.12);
    pen.quadraticCurveTo(-0.34, -0.42, -0.04, -0.36);
    pen.lineTo(0, -0.14);
    pen.lineTo(0.04, -0.36);
    pen.quadraticCurveTo(0.34, -0.42, 0.5, -0.12);
    pen.quadraticCurveTo(0.3, 0.1, 0, 0.3);
    pen.fill();
    pen.strokeStyle = 'rgba(150,96,14,.5)';
    pen.lineWidth = 0.025;
    pen.beginPath();
    for (const x of [-0.36, -0.2, 0.2, 0.36]) {
      pen.moveTo(0, 0.28);
      pen.lineTo(x, -0.24);
    }
    pen.moveTo(0, 0.28);
    pen.lineTo(0.03, 0.52);
    pen.stroke();
  },
  oak(pen: Pen, random: () => number) {
    pen.fillStyle = pick(random, ['#96602c', '#aa7336', '#7e4e28']);
    oval(pen, 0, 0, 0.22, 0.46);
    pen.strokeStyle = 'rgba(60,34,14,.6)';
    pen.lineWidth = 0.03;
    pen.beginPath();
    pen.moveTo(0, -0.42);
    pen.lineTo(0, 0.55);
    for (const y of [-0.2, 0, 0.2]) {
      pen.moveTo(-0.16, y - 0.1);
      pen.lineTo(0, y);
      pen.lineTo(0.16, y - 0.1);
    }
    pen.stroke();
  },
};
type Thing = keyof typeof THINGS;
/** What, how many in a picture, how wide in tiles. The last ones lie over the others. */
const SEASONS: Record<Strewn, [Thing, number, number][]> = {
  sakura: [['clover', 420, 0.095], ['petal', 760, 0.05], ['violet', 110, 0.075], ['daisy', 230, 0.1]],
  matsuri: [['clover', 620, 0.1], ['buttercup', 210, 0.075], ['daisy', 210, 0.105]],
  momiji: [['oak', 260, 0.12], ['ginkgo', 420, 0.11], ['maple', 760, 0.145]],
};
/** How much of the lawn is under them where they are thickest: the wash of colour that is left of them from afar. */
const COVER: Record<Strewn, number> = { sakura: 0.16, matsuri: 0.12, momiji: 0.5 };

const made = new Map<Strewn, { map: THREE.Texture; mean: THREE.Color; cover: number }>();
export function litterOf(season: Strewn) {
  const old = made.get(season);
  if (old) return old;
  const random = seeded(`litter-${season}`);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const pen = canvas.getContext('2d', { willReadFrequently: true })!, rank = document.createElement('canvas');
  rank.width = rank.height = SIZE;
  const order = rank.getContext('2d', { willReadFrequently: true })!;
  const unit = SIZE / LITTER_SPAN;
  for (const [what, many, wide] of SEASONS[season]) for (let i = 0; i < many; i++) {
    const x = random() * SIZE, y = random() * SIZE, turn = random() * TURN, k = wide * unit * (0.75 + random() * 0.5), flat = 0.72 + random() * 0.28, level = Math.round(70 + random() * 185);
    // Drawn again on the other side of a border it crosses: the picture repeats without a seam.
    const xs = [0, ...(x < k ? [SIZE] : x > SIZE - k ? [-SIZE] : [])], ys = [0, ...(y < k ? [SIZE] : y > SIZE - k ? [-SIZE] : [])];
    const again = seeded(`${season}-${what}-${i}`), dice = Array.from({ length: 6 }, again);
    for (const ox of xs) for (const oy of ys) {
      const place = (on: Pen) => {
        on.save();
        on.translate(x + ox, y + oy);
        on.rotate(turn);
        on.scale(k, k * flat);
      };
      const throwing = () => { let n = 0; return () => dice[n++ % dice.length]!; };
      // A breath of shade under it lifts it from the grass.
      place(pen);
      pen.fillStyle = 'rgba(30,44,16,.5)';
      oval(pen, 0.06, 0.09, 0.44, 0.44);
      THINGS[what](pen, throwing());
      pen.restore();
      place(order);
      order.fillStyle = `rgb(${level},0,0)`;
      // The same outline, all of one value.
      order.beginPath();
      if (what === 'maple' || what === 'daisy' || what === 'clover') {
        const n = what === 'maple' ? 7 : what === 'daisy' ? 12 : 3, inner = what === 'maple' ? 0.27 : what === 'daisy' ? 0.44 : 0.3;
        for (let a = 0; a <= 72; a++) {
          const t = (a / 72) * TURN, r = inner + (0.52 - inner) * (0.5 + 0.5 * Math.cos((t + Math.PI / 2) * n));
          order.lineTo(Math.cos(t) * r, Math.sin(t) * r);
        }
      } else if (what === 'oak') order.ellipse(0, 0, 0.26, 0.5, 0, 0, TURN);
      else if (what === 'ginkgo') order.ellipse(0, -0.05, 0.5, 0.36, 0, 0, TURN);
      else order.ellipse(0, 0, 0.42, 0.44, 0, 0, TURN);
      order.fill();
      order.restore();
    }
  }
  const paint = pen.getImageData(0, 0, SIZE, SIZE).data, level = order.getImageData(0, 0, SIZE, SIZE).data;
  const sum = [0, 0, 0];
  let all = 0;
  for (let i = 0; i < paint.length; i += 4) if (level[i]! > 60 && paint[i + 3]! > 200) {
    for (let c = 0; c < 3; c++) sum[c]! += paint[i + c]!;
    all++;
  }
  const mean = sum.map((s) => s / Math.max(1, all));
  const data = new Uint8Array(paint.length);
  for (let i = 0; i < paint.length; i += 4) {
    const on = paint[i + 3]! / 255;
    // Nothing there: the usual colour, so that no dark border is mixed in from afar.
    for (let c = 0; c < 3; c++) data[i + c] = paint[i + c]! * on + mean[c]! * (1 - on);
    data[i + 3] = level[i]! * Math.min(1, on * 1.6);
  }
  const map = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.needsUpdate = true;
  const it = { map, mean: new THREE.Color().setRGB(mean[0]! / 255, mean[1]! / 255, mean[2]! / 255, THREE.SRGBColorSpace), cover: COVER[season] };
  made.set(season, it);
  return it;
}

export const LITTER = `
  uniform sampler2D townLitter; uniform vec4 litterWash; uniform float litterTree;
  // Patches of the lawn and, around a great tree (litterTree), what falls from it.
  float litterAt(vec2 at) {
    float far = length(at), n = texture2D(townNoise, at * .061 + .61).r;
    return clamp(smoothstep(.46, .70, n) * .85 + litterTree * (1. - smoothstep(2.6, 8.2, far + (n - .5) * 5.)), 0., 1.);
  }
  vec3 strewn(vec3 lawn, vec2 at) {
    vec2 on = at / ${LITTER_SPAN.toFixed(2)};
    vec4 what = texture2D(townLitter, on);
    float many = litterAt(at), far = smoothstep(.006, .022, max(length(dFdx(on)), length(dFdy(on)))), line = mix(1.04, .22, many);
    float there = smoothstep(line - .05, line + .05, what.a) * (1. - far);
    // Half hidden by the blades that grow through it.
    vec3 lies = what.rgb * (.55 + .75 * turfAt(at + .13).r);
    return mix(mix(lawn, litterWash.rgb * .82, many * litterWash.a * far), lies, there);
  }
`;
/** Hands the picture of a season to a ground; `tree`: how much falls from the great tree in the middle. */
export function litterFor(shader: { uniforms: Record<string, THREE.IUniform> }, season: Strewn, tree: number) {
  const { map, mean, cover } = litterOf(season);
  shader.uniforms.townLitter = { value: map };
  shader.uniforms.litterWash = { value: new THREE.Vector4(mean.r, mean.g, mean.b, cover) };
  shader.uniforms.litterTree = { value: tree };
}

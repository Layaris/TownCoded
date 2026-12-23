import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { RingTheme } from '@towncoded/shared';
import { islandReach } from './layout';

/**
 * What a walk leaves behind: prints in the snow, petals after straw sandals, small flames after thunder clogs, and the
 * sparks, petals and puffs that go with them. One draw call for all of them, faded by the graphics card.
 */
export type PrintKind = 'snow' | 'petals' | 'flame' | 'fox' | 'tiger' | 'lion';
export type FlakeKind = 'petal' | 'leaf' | 'spark' | 'fire' | 'foxfire' | 'puff' | 'twinkle' | 'frost';

/** Cells of the atlas, four a row. */
const CELL = { snow: 0, swirl: 1, scorch: 2, fox: 3, tiger: 4, lion: 5, petal: 6, leaf: 7, spark: 8, fire: 9, foxfire: 10, puff: 11, twinkle: 12, frost: 13, ice: 14 } as const;
const COLS = 4, ROWS = 4, PIXELS = 128;
const MAX = 360;

interface Queue {
  at: THREE.InstancedBufferAttribute;
  how: THREE.InstancedBufferAttribute;
  go: THREE.InstancedBufferAttribute;
}
let queue: Queue | null = null;
let next = 0;
let foot = 1;
const born = performance.now();
const clock = () => (performance.now() - born) / 1000;

function put(x: number, y: number, z: number, yaw: number, size: number, cell: number, life: number, v: readonly [number, number, number] | null, late = 0) {
  if (!queue) return;
  const i = next++ % MAX;
  queue.at.setXYZW(i, x, y, z, clock() + late);
  // Lying on the ground, or (life below zero) facing the camera and flying.
  queue.how.setXYZW(i, yaw, size, cell, v ? -life : life);
  queue.go.setXYZ(i, ...(v ?? ([0, 0, 0] as const)));
  for (const a of [queue.at, queue.how, queue.go]) {
    a.addUpdateRange(i * a.itemSize, a.itemSize);
    a.needsUpdate = true;
  }
}

const FLAKE: Record<FlakeKind, { size: number; life: number; up: number; out: number }> = {
  petal: { size: 0.17, life: 1.5, up: 0.7, out: 0.5 },
  leaf: { size: 0.19, life: 1.5, up: 0.7, out: 0.5 },
  spark: { size: 0.1, life: 0.55, up: 1.4, out: 0.7 },
  fire: { size: 0.24, life: 0.55, up: 0.9, out: 0.16 },
  foxfire: { size: 0.26, life: 0.7, up: 0.8, out: 0.18 },
  puff: { size: 0.42, life: 0.6, up: 0.5, out: 1.5 },
  twinkle: { size: 0.2, life: 0.8, up: 1, out: 1.2 },
  frost: { size: 0.12, life: 0.9, up: 0.6, out: 0.4 },
};
/** A handful of flying things from one point. `wide` spreads them, `push` throws them harder. */
export function flakes(kind: FlakeKind, n: number, x: number, y: number, z: number, wide = 0.12, push = 1) {
  const f = FLAKE[kind];
  for (let i = 0; i < n; i++) {
    const t = Math.random() * 6.283, d = Math.random();
    put(x + Math.sin(t) * wide * d, y, z + Math.cos(t) * wide * d, Math.random() * 6.283, f.size * (0.75 + Math.random() * 0.5), CELL[kind], f.life * (0.8 + Math.random() * 0.4),
      [Math.sin(t) * f.out * push * (0.4 + d), f.up * push * (0.6 + Math.random() * 0.8), Math.cos(t) * f.out * push * (0.4 + d)]);
  }
}

/** One foot (or paw) on the ground, left and right in turn. `y` is the ground under it, `yaw` where the walker looks. */
export function leavePrint(kind: PrintKind, x: number, y: number, z: number, yaw: number) {
  if (!queue) return;
  foot = -foot;
  const paw = kind === 'fox' || kind === 'tiger' || kind === 'lion';
  const side = foot * (paw ? 0.17 : 0.115);
  const px = x + Math.cos(yaw) * side, pz = z - Math.sin(yaw) * side, h = y + 0.03 + (next % 5) * 0.0012;
  if (kind === 'snow') put(px, h, pz, yaw, 0.36, CELL.snow, 9, null);
  else if (kind === 'petals') {
    put(px, h, pz, yaw + Math.random() * 6.283, 0.62, CELL.swirl, 1.9, null);
    flakes(Math.random() < 0.6 ? 'petal' : 'leaf', 2, px, y + 0.1, pz);
  } else if (kind === 'flame') {
    put(px, h, pz, yaw, 0.46, CELL.scorch, 1.7, null);
    flakes('fire', 1, px, y + 0.13, pz, 0.05, 0.6);
    flakes('spark', 2, px, y + 0.08, pz, 0.08);
  } else if (kind === 'fox') {
    put(px, h, pz, yaw, 0.44, CELL.fox, 2.2, null);
    flakes('foxfire', 1, px, y + 0.13, pz, 0.06, 0.7);
  } else if (kind === 'tiger') {
    put(px, h, pz, yaw, 0.56, CELL.tiger, 2.4, null);
    flakes('spark', 2, px, y + 0.08, pz, 0.12);
  } else {
    put(px, h, pz, yaw, 0.6, CELL.lion, 3, null);
    flakes('frost', 2, px, y + 0.1, pz, 0.14);
  }
}

/** The island under the feet, told by the scene: beyond it the paws of the snow lion make their own ice. */
export const shore: { land: ((x: number, z: number) => boolean) | null } = { land: null };
/** One paw of a mount, exactly where it comes down. At a walk only the print; on the run the sparks too. */
export function pawPrint(kind: 'fox' | 'tiger' | 'lion', x: number, y: number, z: number, yaw: number, size: number, running: boolean) {
  const h = y + 0.03 + (next % 5) * 0.0012;
  if (kind === 'lion' && y < 0.1 && shore.land && !shore.land(x, z)) {
    put(x, h - 0.05, z, Math.random() * 6.283, 1.7 * size, CELL.ice, 1.5, null);
    flakes('frost', 2, x, y + 0.05, z, 0.5);
  }
  put(x, h, z, yaw, (kind === 'fox' ? 0.36 : 0.46) * size, CELL[kind], running ? 1.6 : 2.6, null);
  if (running) flakes(kind === 'fox' ? 'foxfire' : kind === 'tiger' ? 'spark' : 'frost', 1, x, y + 0.1, z, 0.08, 0.7);
}

/** Shoes that leave a trail of their own. In the snow everybody leaves footprints. */
const TRAIL: Readonly<Record<string, PrintKind>> = { waraji_wind: 'petals', geta_thunder: 'flame' };
let white = false;
/** Rings of land with the theme of snow: always white. */
let whiteRings: [from: number, to: number][] = [];
export const inSnow = (x: number, z: number) => white || whiteRings.some(([from, to]) => Math.hypot(x, z) > from && Math.hypot(x, z) < to);
export const trailOf = (shoes: string | null | undefined, x: number, z: number): PrintKind | null => TRAIL[shoes ?? ''] ?? (inSnow(x, z) ? 'snow' : null);

const TAU = Math.PI * 2;
function atlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = COLS * PIXELS;
  c.height = ROWS * PIXELS;
  const g = c.getContext('2d')!;
  const cell = (i: number, draw: () => void) => {
    g.save();
    // The middle of the cell is the origin, the edge is at 1, ahead is up.
    g.translate(((i % COLS) + 0.5) * PIXELS, (Math.floor(i / COLS) + 0.5) * PIXELS);
    g.scale(PIXELS / 2, PIXELS / 2);
    g.beginPath();
    g.rect(-0.98, -0.98, 1.96, 1.96);
    g.clip();
    draw();
    g.restore();
  };
  const oval = (x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, turn = 0) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, turn, 0, TAU);
    g.fillStyle = fill;
    g.fill();
  };
  const haze = (r: number, stops: [number, string][], x = 0, y = 0) => {
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach(([at, color]) => f.addColorStop(at, color));
    oval(x, y, r, r, f);
  };
  const petal = (r: number, fill: string) => {
    g.beginPath();
    g.moveTo(0, r);
    g.bezierCurveTo(-r * 0.95, r * 0.3, -r * 0.7, -r * 0.8, -r * 0.18, -r * 0.92);
    g.lineTo(0, -r * 0.7);
    g.lineTo(r * 0.18, -r * 0.92);
    g.bezierCurveTo(r * 0.7, -r * 0.8, r * 0.95, r * 0.3, 0, r);
    g.fillStyle = fill;
    g.fill();
  };
  const leaf = (r: number, fill: string, vein: string) => {
    g.beginPath();
    g.moveTo(0, -r);
    g.quadraticCurveTo(r * 0.9, -r * 0.1, 0, r);
    g.quadraticCurveTo(-r * 0.9, -r * 0.1, 0, -r);
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = vein;
    g.lineWidth = 0.05;
    g.beginPath();
    g.moveTo(0, -r * 0.8);
    g.lineTo(0, r * 0.9);
    g.stroke();
  };
  const paw = (light: string, deep: string, claws: string | null) => {
    haze(0.95, [[0, deep.replace('1)', '0.55)')], [0.6, deep.replace('1)', '0.22)')], [1, deep.replace('1)', '0)')]]);
    const pads: [number, number, number, number, number][] = [[0, 0.24, 0.36, 0.29, 0], [-0.44, -0.12, 0.14, 0.2, -0.35], [-0.17, -0.4, 0.15, 0.21, -0.1], [0.17, -0.4, 0.15, 0.21, 0.1], [0.44, -0.12, 0.14, 0.2, 0.35]];
    for (const [x, y, rx, ry, t] of pads) oval(x, y, rx * 1.16, ry * 1.16, deep, t);
    for (const [x, y, rx, ry, t] of pads) oval(x, y, rx * 0.82, ry * 0.82, light, t);
    if (claws) for (const [x, y, , ry, t] of pads.slice(1)) oval(x + Math.sin(t) * ry * 1.5, y - ry * 1.55, 0.035, 0.1, claws, t);
  };
  const flame = (outer: string, mid: string, core: string) => {
    haze(0.95, [[0, outer.replace('1)', '0.5)')], [1, outer.replace('1)', '0)')]], 0, 0.15);
    ([[1, outer], [0.68, mid], [0.36, core]] as const).forEach(([k, fill]) => {
      g.beginPath();
      g.moveTo(0, 0.62 - 1.42 * k);
      g.bezierCurveTo(0.2 * k, 0.1 - 0.6 * k, 0.62 * k, 0.45 - 0.5 * k, 0.44 * k, 0.62 - 0.1 * k);
      g.quadraticCurveTo(0, 0.62 + 0.28 * k, -0.44 * k, 0.62 - 0.1 * k);
      g.bezierCurveTo(-0.6 * k, 0.4 - 0.4 * k, -0.2 * k, 0.4 - 0.4 * k, 0, 0.62 - 1.42 * k);
      g.fillStyle = fill;
      g.fill();
    });
  };
  cell(CELL.snow, () => {
    // Pressed snow: a blue hollow with a lit edge.
    for (const [y, rx, ry] of [[-0.2, 0.36, 0.5], [0.56, 0.27, 0.27]] as const) {
      oval(0.05, y + 0.06, rx * 1.14, ry * 1.1, 'rgba(255,255,255,0.75)');
      oval(0, y, rx, ry, 'rgba(120,152,196,0.75)');
      oval(-0.03, y - 0.05, rx * 0.8, ry * 0.82, 'rgba(92,124,172,0.55)');
    }
  });
  cell(CELL.swirl, () => {
    g.lineCap = 'round';
    for (const [r, from, w, color] of [[0.72, 0.2, 0.07, 'rgba(255,255,255,0.75)'], [0.5, 2.4, 0.055, 'rgba(190,240,205,0.8)'], [0.3, 4.2, 0.05, 'rgba(255,255,255,0.8)']] as const) {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, r, from, from + 2.3);
      g.stroke();
    }
    const bits: [number, number, number][] = [[0.3, 0.55, 0.3], [2.5, 0.62, 0.26], [4.4, 0.45, 0.28]];
    bits.forEach(([t, d, r], i) => {
      g.save();
      g.translate(Math.sin(t) * d, Math.cos(t) * d);
      g.rotate(t * 1.7);
      if (i === 1) leaf(r, '#8fd46a', '#5fa748');
      else petal(r, i ? '#ffd9e6' : '#ffb1cb');
      g.restore();
    });
  });
  cell(CELL.scorch, () => {
    haze(0.95, [[0, 'rgba(255,214,102,0.95)'], [0.3, 'rgba(255,138,46,0.8)'], [0.62, 'rgba(226,70,34,0.4)'], [1, 'rgba(200,50,30,0)']]);
    // The two teeth of the clog.
    g.fillStyle = 'rgba(255,248,214,0.95)';
    for (const y of [-0.36, 0.2]) g.fillRect(-0.34, y, 0.68, 0.17);
  });
  cell(CELL.fox, () => paw('rgba(226,252,255,1)', 'rgba(56,170,255,1)', null));
  cell(CELL.tiger, () => paw('rgba(255,232,150,1)', 'rgba(255,104,34,1)', 'rgba(255,214,120,1)'));
  cell(CELL.lion, () => paw('rgba(255,255,255,1)', 'rgba(140,196,240,1)', 'rgba(235,248,255,1)'));
  cell(CELL.petal, () => {
    petal(0.86, '#ffb4cd');
    g.globalAlpha = 0.6;
    petal(0.5, '#ffe3ec');
  });
  cell(CELL.leaf, () => leaf(0.86, '#9bdc74', '#63ad4c'));
  cell(CELL.spark, () => haze(0.95, [[0, 'rgba(255,255,240,1)'], [0.25, 'rgba(255,226,120,1)'], [0.55, 'rgba(255,140,50,0.55)'], [1, 'rgba(255,90,40,0)']]));
  cell(CELL.fire, () => flame('rgba(255,96,38,1)', 'rgba(255,172,58,1)', 'rgba(255,246,190,1)'));
  cell(CELL.foxfire, () => flame('rgba(54,140,255,1)', 'rgba(116,214,255,1)', 'rgba(240,255,255,1)'));
  cell(CELL.puff, () => haze(0.95, [[0, 'rgba(255,255,255,0.85)'], [0.5, 'rgba(255,255,255,0.5)'], [1, 'rgba(255,255,255,0)']]));
  cell(CELL.twinkle, () => {
    haze(0.95, [[0, 'rgba(255,236,160,0.9)'], [0.3, 'rgba(255,214,110,0.4)'], [1, 'rgba(255,200,90,0)']]);
    g.fillStyle = '#fffbe8';
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? 0.14 : 0.85, t = (i * Math.PI) / 4;
      g[i ? 'lineTo' : 'moveTo'](Math.sin(t) * r, Math.cos(t) * r);
    }
    g.fill();
  });
  cell(CELL.frost, () => {
    haze(0.9, [[0, 'rgba(255,255,255,0.9)'], [1, 'rgba(190,226,255,0)']]);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 0.13;
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(Math.sin(i * 1.047) * 0.8, Math.cos(i * 1.047) * 0.8);
      g.lineTo(-Math.sin(i * 1.047) * 0.8, -Math.cos(i * 1.047) * 0.8);
      g.stroke();
    }
  });
  cell(CELL.ice, () => {
    // A plate of ice with six uneven sides, cracked in the middle.
    const at = (i: number, r: number) => [Math.sin(i * 1.047 + 0.3) * r * (0.86 + 0.1 * Math.cos(i * 2.4)), Math.cos(i * 1.047 + 0.3) * r * (0.86 + 0.1 * Math.cos(i * 2.4))] as const;
    for (const [r, fill] of [[1, 'rgba(255,255,255,0.95)'], [0.9, 'rgba(158,218,246,0.9)'], [0.66, 'rgba(206,240,255,0.75)']] as const) {
      g.beginPath();
      for (let i = 0; i < 6; i++) g[i ? 'lineTo' : 'moveTo'](...at(i, r));
      g.closePath();
      g.fillStyle = fill;
      g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineWidth = 0.035;
    for (let i = 0; i < 6; i += 1) {
      const [x, y] = at(i, 0.86), [mx, my] = at(i + 0.4, 0.4);
      g.beginPath();
      g.moveTo(0.06, -0.04);
      g.lineTo(mx, my);
      g.lineTo(x, y);
      g.stroke();
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const vertex = /* glsl */ `
  attribute vec4 at; attribute vec4 how; attribute vec3 go;
  uniform float t; varying vec2 vUv; varying float vA;
  void main() {
    float life = abs(how.w), age = t - at.w, k = age / life;
    vA = k < 0.0 || k > 1.0 ? 0.0 : how.w < 0.0 ? min(1.0, k * 12.0) * (1.0 - k * k) : min(1.0, k * 30.0) * (1.0 - smoothstep(0.45, 1.0, k));
    float cell = how.z;
    vUv = (vec2(mod(cell, 4.0), 3.0 - floor(cell / 4.0)) + clamp(uv, 0.01, 0.99)) / 4.0;
    vec3 p = at.xyz;
    vec2 q = position.xy * how.y;
    if (vA <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    if (how.w < 0.0) {
      float turn = how.x + (cell == 6.0 || cell == 7.0 ? age * 3.0 : 0.0);
      if (cell == 9.0 || cell == 10.0) turn = 0.0;
      q *= cell == 11.0 ? 0.6 + k : cell == 9.0 || cell == 10.0 ? 1.0 - k * 0.6 : 1.0;
      float slow = (1.0 - exp(-age * 2.2)) / 2.2;
      p += go * slow; p.y -= cell == 6.0 || cell == 7.0 ? age * age * 0.25 : 0.0;
      vec4 v = viewMatrix * vec4(p, 1.0);
      // Never a petal as big as the screen.
      vA *= smoothstep(1.2, 4.5, -v.z);
      v.xy += mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q;
      gl_Position = projectionMatrix * v;
    } else {
      float c = cos(how.x), s = sin(how.x);
      // Ahead (up in the drawing) is where the walker looks: x sin, z cos.
      p.x += -q.x * c + q.y * s; p.z += q.x * s + q.y * c;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }
  }`;
const fragment = /* glsl */ `
  uniform sampler2D map; uniform float dim; varying vec2 vUv; varying float vA;
  void main() {
    vec4 c = texture2D(map, vUv);
    gl_FragColor = vec4(c.rgb * dim, c.a * vA);
    if (gl_FragColor.a < 0.01) discard;
    #include <colorspace_fragment>
  }`;

/** `night`: snow and petals get darker, not quite as much as the ground. */
export function Prints({ night, snowy, land, themes = [] }: { night: number; snowy: boolean; land: (x: number, z: number) => boolean; themes?: (RingTheme | null)[] }) {
  white = snowy;
  shore.land = land;
  whiteRings = themes.flatMap((theme, ring) => (theme === 'snow' ? [[islandReach(ring), islandReach(ring + 1)] as [number, number]] : []));
  const mesh = useMemo(() => {
    const quad = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position!);
    g.setAttribute('uv', quad.attributes.uv!);
    const row = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    const q: Queue = { at: row(4), how: row(4), go: row(3) };
    for (let i = 0; i < MAX; i++) {
      q.at.setW(i, -999);
      q.how.setW(i, 1);
    }
    g.setAttribute('at', q.at);
    g.setAttribute('how', q.how);
    g.setAttribute('go', q.go);
    g.instanceCount = MAX;
    const m = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, dim: { value: 1 }, map: { value: null } }, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const o = new THREE.Mesh(g, m);
    o.frustumCulled = false;
    o.raycast = () => {};
    o.renderOrder = 3;
    o.name = 'Footprints';
    o.visible = false;
    return { o, m, q };
  }, []);
  useFrame(() => {
    // Nothing is drawn, nor even painted, until somebody walks.
    queue = mesh.q;
    const now = clock();
    if (next && !mesh.m.uniforms.map!.value) mesh.m.uniforms.map!.value = atlas();
    let last = -999;
    if (next) last = mesh.q.at.getW((next - 1) % MAX);
    mesh.o.visible = now - last < 10;
    mesh.m.uniforms.t!.value = now;
    mesh.m.uniforms.dim!.value = 1 - night * 0.25;
  });
  return <primitive object={mesh.o} dispose={null} />;
}

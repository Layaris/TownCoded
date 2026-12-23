import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RINGS, ringRoom, ringSites, seeded, type RingPiece, type RingSite, type RingTheme } from '@towncoded/shared';
import { pairDetail } from './FarDetail';
import { GraphicAsset } from './GraphicAssetBoundary';
import { SOLID } from './leafAtlas';
import { RIMS, rimAt, ringShape, type Trim } from './ringShapes';
import { ringAir, ringClay, ringDrift, ringSpots, ringWater } from './ringLand';
import { useRingModel, useRingModels, type ModelPiece, type PieceModel, type Poured } from './ringModels';
import { useReducedMotion } from './useReducedMotion';

/**
 * A ring of land with a character: groves, snow, fire or sea. The skin of the ground is in ringLand.ts, the big pieces
 * are models (ringModels.ts), the small ones shapes (ringShapes.ts); here they are put in their places (ringSites, shared
 * with the walk) and poured into very few meshes: the things in twelve slices (six on light devices), each with a coarse
 * copy for when it is far (FarDetail.tsx), the spots of shadow and light, the waters, what floats in the air.
 */

const TAU = Math.PI * 2;
interface Placed {
  clay: Poured;
  /** The same seen from afar. */
  far?: Poured;
  x: number;
  y: number;
  z: number;
  yaw: number;
  size: number;
  /** How wide and how tall, when the piece is not as it was sculpted. A negative width: seen in a mirror. */
  wide?: number;
  tall?: number;
}

/** Small things around the big ones: how many on a ring, how large. */
const TRIMS: Record<RingTheme, [Trim, number, number][]> = {
  bamboo: [['fern', 28, 1], ['mossStone', 16, 0.95]],
  snow: [['drift', 34, 0.8]],
  volcano: [['cinder', 26, 1], ['redGrass', 24, 0.9]],
  sea: [['duneGrass', 26, 1], ['shells', 20, 1.15], ['beachStone', 14, 0.95]],
};
/** Spots under and around the big pieces: how wide the shadow, colour and width of the light, how much of it by day. */
const LIGHT: Partial<Record<RingPiece, { shade: number; color?: string; wide?: number; day?: number }>> = {
  grove: { shade: 1.75, color: '#7f9a2c', wide: 2.5 },
  basin: { shade: 1.2 },
  stoneLamp: { shade: 0.6, color: '#b98a3a', wide: 2.3 },
  firs: { shade: 1.6 },
  crystals: { shade: 1.05, color: '#2f86c8', wide: 2.6 },
  igloo: { shade: 1.6, color: '#b8742e', wide: 2.6 },
  snowman: { shade: 0.85 },
  snowLamp: { shade: 0.6, color: '#b8742e', wide: 1.8 },
  cone: { shade: 2.3, color: '#b23a08', wide: 3.3, day: 0.25 },
  columns: { shade: 1.5, color: '#a83206', wide: 2.1, day: 0.5 },
  maple: { shade: 1.6, color: '#7a2410', wide: 2 },
  hotSpring: { shade: 1.9, color: '#0d5a5c', wide: 2.7 },
  brazier: { shade: 0.5, color: '#d8601a', wide: 2.7, day: 0.16 },
  palms: { shade: 1.6 },
  lagoon: { shade: 0.1, color: '#a8501c', wide: 2.4 },
  boat: { shade: 1.5 },
  tidePool: { shade: 0.1, color: '#0b6a70', wide: 2.3 },
  seaPine: { shade: 1.5 },
  seaRocks: { shade: 1.35 },
  floatLamp: { shade: 0.35, color: '#128a80', wide: 2.1 },
};
/** Waters: half width, half depth, kind (see ringWater), height over the ground, where along the depth. */
const POOLS: Partial<Record<RingPiece, [number, number, number, number, number]>> = {
  basin: [0.3, 0.3, 3, 0.425, 0.16],
  icePond: [1.55, 1.3, 1, 0.03, 0],
  hotSpring: [1.32, 1.24, 2, 0.06, 0],
  lagoon: [1.62, 1.45, 0, 0.03, 0],
  tidePool: [1.25, 1.12, 0, 0.03, 0],
  boat: [1.25, 0.85, 0, 0.03, -0.75],
};

const turnAt = (s: RingSite, lx: number, lz: number) => {
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw), k = s.size;
  return [s.x + (lx * c + lz * n) * k, s.z + (lz * c - lx * n) * k] as const;
};

/** Many shapes in one mesh, in world coordinates. */
function pour(list: Placed[], afar: boolean): THREE.BufferGeometry {
  const shapes = list.map((p) => (afar && p.far) || p.clay);
  const vertices = shapes.reduce((n, p) => n + p.at.length / 3, 0), corners = shapes.reduce((n, p) => n + p.index.length, 0);
  const at = new Float32Array(vertices * 3), normal = new Int8Array(vertices * 4), color = new Uint16Array(vertices * 4), fx = new Float32Array(vertices * 2), uv = new Uint16Array(vertices * 2);
  const index = new Uint32Array(corners);
  let v = 0, k = 0;
  for (const [j, { x, y, z, yaw, size, wide = 1, tall = 1 }] of list.entries()) {
    const c = Math.cos(yaw), s = Math.sin(yaw), { at: a, normal: n, color: d, index: ix, fx: f, uv: leaf } = shapes[j]!, w = size * Math.abs(wide), h = size * tall, side = Math.sign(wide);
    for (let i = 0; i < ix.length; i++) index[k++] = v + ix[i]!;
    fx.set(f, v * 2);
    for (let i = 0; i < f.length; i++) uv[v * 2 + i] = (leaf?.[i] ?? SOLID[i % 2]!) * 65535;
    for (let i = 0; i < a.length; i += 3, v++) {
      const ax = a[i]! * side, nx = n[i]! * side, o = v * 4;
      at[v * 3] = x + (ax * c + a[i + 2]! * s) * w;
      at[v * 3 + 1] = y + a[i + 1]! * h;
      at[v * 3 + 2] = z + (a[i + 2]! * c - ax * s) * w;
      normal[o] = (nx * c + n[i + 2]! * s) * 127;
      normal[o + 1] = n[i + 1]! * 127;
      normal[o + 2] = (n[i + 2]! * c - nx * s) * 127;
      for (let q = 0; q < 3; q++) color[o + q] = Math.min(1, d[i + q]!) * 65535;
      color[o + 3] = 65535;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(color, 4, true));
  g.setAttribute('fx', new THREE.BufferAttribute(fx, 2));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  return g;
}

/** Between the lots of the widest ring and on the narrow strip inside it the pieces are lower: how wide, how tall. */
const LOWER: Partial<Record<RingPiece, [number, number]>> = { grove: [1, 0.78], firs: [0.94, 0.76], palms: [1, 0.76], maple: [0.84, 0.84], seaPine: [0.79, 0.79], tidePool: [0.82, 1] };
/** Those without a front may be turned at will, so that no two look the same. */
const ROUND = new Set<RingPiece>(['grove', 'firs', 'crystals', 'cone', 'columns', 'maple', 'palms']);
/** Details that the coarse copy has lost, in tiles: about one pixel wide when the two are swapped. */
const AFAR_CELL = 0.02;

function things(island: number, ring: number, theme: RingTheme, sites: RingSite[], lite: boolean, model: (kind: ModelPiece, version: number) => PieceModel): THREE.BufferGeometry[] {
  const at = RINGS[ring]!, random = seeded(`ring-trims:${island}:${ring}:${theme}`), room = ringRoom(ring);
  const placed: Placed[] = sites.flatMap((s, i) => {
    if (s.kind === 'icePond') return [];
    const { near, far } = model(s.kind, i), [wide, tall] = (s.size < 0.85 || ring > 0) && LOWER[s.kind] || [1, 1], mirror = i % 3 === 1 && s.kind !== 'floatLamp' ? -1 : 1;
    const yaw = s.yaw + (ROUND.has(s.kind) ? i * 2.4 : s.kind === 'floatLamp' && i % 2 ? Math.PI : 0);
    return [{ clay: near, far, x: s.x, y: at.y, z: s.z, yaw, size: s.size, wide: wide * mirror, tall }];
  });
  for (const [kind, count, size] of TRIMS[theme]) {
    const many = Math.round(count * (ring ? 1.2 : 1) * (lite ? 0.45 : 1));
    for (let made = 0, tries = 0; made < many && tries < many * 14; tries++) {
      // More of them near the outer edge and between the lots.
      const a = random() * TAU, d = random() < 0.62 ? at.outer - 0.7 - random() * 1.5 : at.lane + (random() - 0.35) * 9;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!room(x, z, 0.34) || sites.some((s) => Math.hypot(s.x - x, s.z - z) < (POOLS[s.kind]?.[0] ?? (LIGHT[s.kind]?.shade ?? 1) * 0.62) * s.size + 0.38)) continue;
      placed.push({ clay: ringShape(kind, made % 3, lite), x, y: at.y, z, yaw: random() * TAU, size: size * (0.75 + random() * 0.5) });
      made++;
    }
  }
  if (theme === 'snow') for (let i = 0, n = lite ? 24 : ring ? 64 : 52; i < n; i++) {
    const a = ((i + random() * 0.6) / n) * TAU, d = rimAt(ring, a) - 0.05;
    placed.push({ clay: ringShape('icicles', i % 3, lite), x: Math.cos(a) * d, y: at.y + 0.02, z: Math.sin(a) * d, yaw: -a + Math.PI / 2, size: 0.8 + random() * 0.6 });
  }
  const slices = lite ? 6 : 12;
  return Array.from({ length: slices }, (_, k) => {
    const slice = placed.filter((p) => Math.floor(((Math.atan2(p.z, p.x) / TAU + 1) % 1) * slices) === k), near = pour(slice, false);
    pairDetail(near, pour(slice, true), AFAR_CELL);
    return near;
  });
}

function spots(ring: number, sites: RingSite[]): THREE.BufferGeometry {
  const y = RINGS[ring]!.y + 0.012, at: number[] = [], uv: number[] = [], light: number[] = [], dim: number[] = [], index: number[] = [], color = new THREE.Color();
  const spot = (x: number, z: number, r: number, c: string | null, dark: number, day: number, lift = 0) => {
    const i = at.length / 3;
    color.set(c ?? '#000000');
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
      at.push(x + (u * 2 - 1) * r, y + lift, z - (v * 2 - 1) * r);
      uv.push(u, v);
      light.push(color.r, color.g, color.b);
      dim.push(dark, day);
    }
    index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  for (const s of sites) {
    const l = LIGHT[s.kind];
    if (!l) continue;
    if (l.shade > 0.2) spot(s.x - 0.08, s.z - 0.08, l.shade * s.size, null, 0.3, 0);
    // The light of a house or a lamp that looks at the lane falls in front of it.
    const [x, z] = turnAt(s, 0, s.kind === 'igloo' ? 1.5 : s.kind === 'snowLamp' ? 0.5 : 0);
    if (l.color) spot(x, z, l.wide! * s.size, l.color, 0, l.day ?? 0, 0.004);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('light', new THREE.Float32BufferAttribute(light, 3));
  g.setAttribute('dim', new THREE.Float32BufferAttribute(dim, 2));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

function waters(island: number, ring: number, theme: RingTheme, sites: RingSite[], last: boolean, lite: boolean): THREE.BufferGeometry | null {
  const y = RINGS[ring]!.y, at: number[] = [], normal: number[] = [], wave: number[] = [], index: number[] = [];
  const grid = (rows: number, cols: number, closed: boolean, point: (row: number, col: number) => [number, number, number, number], kind: number) => {
    const first = at.length / 3, across = closed ? cols : cols + 1;
    for (let j = 0; j <= rows; j++) for (let i = 0; i < across; i++) {
      const [x, h, z, e] = point(j, i);
      at.push(x, h, z);
      normal.push(0, 1, 0);
      wave.push(e, kind);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const a = first + j * across + i, b = first + j * across + ((i + 1) % across);
      index.push(a, b, a + across, b, b + across, a + across);
    }
  };
  const random = seeded(`ring-water:${island}:${ring}`);
  for (const s of sites) {
    const pool = POOLS[s.kind];
    if (!pool) continue;
    const [rx, rz, kind, lift, back] = pool, w1 = random() * TAU, w2 = random() * TAU, rough = kind === 2 || kind === 3 ? 0 : 0.085;
    const rows = lite || ring ? 3 : 5, sides = lite ? 14 : ring ? 22 : 30;
    grid(rows, sides, true, (j, i) => {
      const a = (i / sides) * TAU, e = j / rows, r = e * (1 + rough * Math.sin(a * 2 + w1) + rough * 0.7 * Math.sin(a * 3 + w2));
      const [x, z] = turnAt(s, Math.cos(a) * rx * r, back + Math.sin(a) * rz * r);
      return [x, y + lift * (kind === 3 ? s.size : 1), z, e];
    }, kind);
  }
  if (theme === 'sea') {
    // Surf along the outer edge, then the sea falls into the sky (not where another ring begins).
    const { at: corners, from } = RIMS[ring]!, n = corners.length, wide = 1.95;
    const edge = (i: number) => {
      const a = ((from + ((i % n) * 360) / n) * Math.PI) / 180;
      return [Math.cos(a), Math.sin(a), corners[i % n]!] as const;
    };
    grid(lite ? 3 : 4, n, true, (j, i) => {
      const [c, s, r] = edge(i), d = r - wide * (1 - j / (lite ? 3 : 4)) + 0.02;
      return [c * d, y + 0.022, s * d, j / (lite ? 3 : 4)];
    }, 4);
    if (last) grid(lite ? 3 : 4, n, true, (j, i) => {
      const [c, s, r] = edge(i), h = j / (lite ? 3 : 4), d = r + 0.02 + 0.3 * Math.sqrt(h);
      return [c * d, y + 0.022 - 3.1 * h * h - 0.3 * h, s * d, h];
    }, 5);
  }
  if (!index.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('wave', new THREE.Float32BufferAttribute(wave, 2));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

const [LEAF, SNOW, FIREFLY, EMBER, PUFF, GLINT, FLAME] = [0, 1, 2, 3, 4, 5, 6];
function floating(island: number, ring: number, theme: RingTheme, sites: RingSite[], lite: boolean): THREE.InstancedBufferGeometry {
  const at = RINGS[ring]!, random = seeded(`ring-air:${island}:${ring}:${theme}`), many = (n: number) => Math.round(n * (ring ? 1.4 : 1) * (lite ? 0.45 : 1));
  const origin: number[] = [], kind: number[] = [], tone: number[] = [], color = new THREE.Color();
  const put = (x: number, y: number, z: number, k: number, size: number, high: number, c: string) => {
    origin.push(x, y, z);
    kind.push(k, size, random(), high);
    color.set(c).toArray(tone, tone.length);
  };
  const anywhere = (k: number, n: number, size: number, high: number, colors: string[], inner: number = at.lane - 1, outer: number = at.outer - 0.3) => {
    for (let i = 0; i < n; i++) {
      const a = random() * TAU, d = Math.sqrt(inner ** 2 + random() * (outer ** 2 - inner ** 2));
      put(Math.cos(a) * d, at.y + random() * high, Math.sin(a) * d, k, size * (0.7 + random() * 0.6), high, colors[Math.floor(random() * colors.length)]!);
    }
  };
  if (theme === 'bamboo') {
    anywhere(LEAF, many(90), 0.3, 6, ['#c9d66a', '#8fb84c', '#e2cf6c']);
    anywhere(FIREFLY, many(80), 0.34, 2, ['#d9ff7a', '#fff0a0']);
  } else if (theme === 'snow') anywhere(SNOW, many(520), 0.13, 9, ['#ffffff', '#e4f1ff']);
  else if (theme === 'volcano') {
    anywhere(EMBER, many(90), 0.13, 4.5, ['#ff8a2a', '#ffb84a', '#ff5a1c']);
    for (const s of sites) {
      if (s.kind === 'cone') for (let i = 0; i < (lite ? 5 : 11); i++) put(s.x, at.y + 2 * s.size, s.z, PUFF, 2.1, 5.2, i % 3 ? '#a3969c' : '#d2c0bc');
      if (s.kind === 'cone') for (let i = 0; i < (lite ? 4 : 10); i++) put(s.x + (random() - 0.5) * 0.4, at.y + 1.95 * s.size, s.z + (random() - 0.5) * 0.4, EMBER, 0.2, 2.6, '#ff9a3a');
      if (s.kind === 'hotSpring') for (let i = 0; i < (lite ? 5 : 11); i++) put(s.x + (random() - 0.5) * 1.8, at.y + 0.1, s.z + (random() - 0.5) * 1.7, PUFF, 0.95, 1.9, '#f4fbfa');
      if (s.kind === 'brazier') put(s.x, at.y + 0.93 * s.size, s.z, FLAME, 0.62, 0.86, '#ff8a2a');
      if (s.kind === 'brazier') for (let i = 0; i < (lite ? 1 : 3); i++) put(s.x, at.y + 1.1, s.z, EMBER, 0.12, 1.5, '#ffb24a');
    }
  } else {
    anywhere(GLINT, many(120), 0.42, 0.06, ['#ffffff', '#c8fff4'], at.outer - 1.1, at.outer);
    for (const s of sites) if (s.kind === 'lagoon' || s.kind === 'tidePool') for (let i = 0; i < 5; i++) put(s.x + (random() - 0.5) * 1.6, at.y + 0.07, s.z + (random() - 0.5) * 1.5, GLINT, 0.36, 0, '#ffffff');
    anywhere(FIREFLY, many(46), 0.26, 1.5, ['#6fffe6', '#9fe8ff'], at.outer - 2.4, at.outer);
  }
  const plane = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.setIndex(plane.getIndex());
  g.setAttribute('position', plane.getAttribute('position'));
  g.setAttribute('origin', new THREE.InstancedBufferAttribute(new Float32Array(origin), 3));
  g.setAttribute('kind', new THREE.InstancedBufferAttribute(new Float32Array(kind), 4));
  g.setAttribute('tone', new THREE.InstancedBufferAttribute(new Float32Array(tone), 3));
  g.instanceCount = kind.length / 4;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), at.outer + 5);
  return g;
}

const none = () => {};

function RingThings({ island, ring, theme, sites, lite }: { island: number; ring: number; theme: RingTheme; sites: RingSite[]; lite: boolean }) {
  const model = useRingModels(theme);
  const made = useMemo(() => things(island, ring, theme, sites, lite, model), [island, ring, theme, sites, lite, model]);
  useEffect(() => () => made.forEach((g) => g.dispose()), [made]);
  return <>{made.map((g, i) => <mesh key={i} name={`ring-theme:things:${ring}:${i}`} geometry={g} material={ringClay()} receiveShadow raycast={none} />)}</>;
}
/** One piece alone, for the pictures of the catalogue. */
export function RingPieceModel({ file, afar = false }: { file: string; afar?: boolean }) {
  const { near, far } = useRingModel(file);
  const geometry = useMemo(() => pour([{ clay: afar ? far : near, x: 0, y: 0, z: 0, yaw: 0, size: 1 }], false), [near, far, afar]);
  return <mesh geometry={geometry} material={ringClay()} />;
}

/** `ring` counts from 0. `last`: no other ring of land around it. */
export function ThemedRing({ island, ring, theme, night, snowy, lite, last }: {
  island: number; ring: number; theme: RingTheme; night: number; snowy: boolean; lite: boolean; last: boolean;
}) {
  const still = useReducedMotion();
  const made = useMemo(() => {
    const sites = ringSites(island, ring, theme);
    return {
      sites,
      spots: spots(ring, sites),
      waters: waters(island, ring, theme, sites, last, lite),
      air: floating(island, ring, theme, sites, lite),
    };
  }, [island, ring, theme, last, lite]);
  useEffect(() => () => {
    for (const g of [made.spots, made.waters, made.air]) g?.dispose();
  }, [made]);
  useEffect(() => {
    ringAir.night.value = night;
    ringAir.snow.value = Number(snowy);
  }, [night, snowy]);
  // One clock for all the rings: the inner one turns it.
  useFrame((_, dt) => {
    if (!still && last) ringAir.time.value = (ringAir.time.value + Math.min(dt, 0.1)) % 3600;
  });
  return (
    <group name={`Anello: ${theme}`}>
      <GraphicAsset fallback={null}><RingThings island={island} ring={ring} theme={theme} sites={made.sites} lite={lite} /></GraphicAsset>
      <mesh name={`ring-theme:spots:${ring}`} geometry={made.spots} material={ringSpots()} renderOrder={1} raycast={none} />
      {made.waters && <mesh name={`ring-theme:water:${ring}`} geometry={made.waters} material={ringWater()} renderOrder={2} raycast={none} />}
      <mesh name={`ring-theme:air:${ring}`} geometry={made.air} material={ringDrift()} renderOrder={5} raycast={none} />
    </group>
  );
}

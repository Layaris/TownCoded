import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Spirits, pagodas and houses have tens of thousands of triangles, most of them smaller than a pixel on the island
 * view. Such a mesh is drawn with a coarser copy whose details are never wider than about one pixel of the screen, so
 * the picture stays the same; coming closer brings the full model back. Every further copy loses details almost twice as
 * large as the one before and is made the first time the mesh is far enough to need it.
 */
const HEAVY = 1500;
const HIDE_PX = 1.5;
const SHOW_PX = 2;
/** Main-thread time given to coarser copies in one frame. */
const BUDGET_MS = 3;

/** Copies of a model from fine to coarse. `cell`: the size of the details each has lost, 0 for the full one. */
export interface Detail {
  levels: { shape: THREE.BufferGeometry; cell: number }[];
  /** The cell of the next copy to try, 0 when no other would help. */
  next: number;
  /** While the copies free each other. */
  freeing?: boolean;
}
const MOST_LEVELS = 7;
const FURTHER = 1.7;
/** Below this a model costs less than looking for a smaller one. */
const LIGHT = 220;

type Plain = THREE.BufferAttribute;
const triangles = (g: THREE.BufferGeometry) => (g.index?.count ?? g.attributes.position?.count ?? 0) / 3;

/** Typical edge length: the size below which a model has only fine relief. */
function grain(geometry: THREE.BufferGeometry): number {
  const p = geometry.attributes.position!;
  const index = geometry.index;
  const count = triangles(geometry);
  const step = Math.max(1, Math.floor(count / 400));
  const edges: number[] = [];
  const at = (corner: number) => index ? index.getX(corner) : corner;
  for (let t = 0; t < count; t += step) {
    const a = at(t * 3);
    const b = at(t * 3 + 1);
    const length = Math.hypot(p.getX(a) - p.getX(b), p.getY(a) - p.getY(b), p.getZ(a) - p.getZ(b));
    if (length > 0) edges.push(length);
  }
  edges.sort((a, b) => a - b);
  return edges[edges.length >> 1] ?? 0;
}

/** Sprays of leaves are squares: they stay whole, a part of them goes away and the others grow to fill the crown. */
const NOWHERE = 0xffffffff;
const LEAF_SHARE = .5;
function thinSprays(geometry: THREE.BufferGeometry, cell: number) {
  const { uv, position } = geometry.attributes as Record<string, Plain>, index = geometry.index;
  // Only the places on the picture of the leaves (painted.ts) are kept this way: any other `uv` is not foliage.
  if (!uv?.normalized || !index) return null;
  const leaf = (v: number) => !(uv.getX(v) > .755 && uv.getY(v) > .51);
  // The corners of one square, found through the triangles they share.
  const chief = Uint32Array.from({ length: position!.count }, (_, v) => v);
  const find = (v: number) => { while (chief[v] !== v) v = chief[v] = chief[chief[v]!]!; return v; };
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    if (!leaf(a)) continue;
    chief[find(index.getX(i + 1))] = find(a);
    chief[find(index.getX(i + 2))] = find(a);
  }
  const middle = new Map<number, number[]>();
  for (let v = 0; v < position!.count; v++) {
    if (!leaf(v)) continue;
    const c = find(v), m = middle.get(c) ?? [0, 0, 0, 0];
    if (!m[3]) middle.set(c, m);
    m[0]! += position!.getX(v); m[1]! += position!.getY(v); m[2]! += position!.getZ(v); m[3]! += 1;
  }
  /** Where a corner goes, or null when its square is one of those that leave. */
  return (v: number): [number, number, number] | null | undefined => {
    if (!leaf(v)) return undefined;
    const c = find(v), m = middle.get(c)!;
    const at = [position!.getX(v), position!.getY(v), position!.getZ(v)] as const, mid = [m[0]! / m[3]!, m[1]! / m[3]!, m[2]! / m[3]!] as const;
    if (Math.hypot(at[0] - mid[0], at[1] - mid[1], at[2] - mid[2]) > cell * 5) return [...at];
    // A chance that depends on the place, so that the tree keeps its shape.
    const luck = Math.abs(Math.sin(mid[0] * 127.1 + mid[1] * 311.7 + mid[2] * 74.7) * 43758.5453) % 1;
    if (luck > LEAF_SHARE) return null;
    return [0, 1, 2].map((k) => mid[k]! + (at[k]! - mid[k]!) * 1.36) as [number, number, number];
  };
}

/**
 * Join the vertices that share a small cube, a facing and a color. Null when it would not help.
 * `kin` says it otherwise: vertices with a different number (0 to 511) never join, whatever their color.
 */
export function coarsen(geometry: THREE.BufferGeometry, cell: number, kin?: (vertex: number) => number): THREE.BufferGeometry | null {
  const position = geometry.attributes.position as Plain | undefined;
  const normal = geometry.attributes.normal as Plain | undefined;
  if (!position || !normal || !(cell > 0)) return null;
  if (Object.values(geometry.attributes).some((a) => !(a as Plain).isBufferAttribute)) return null;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  if (Math.max(max.x - min.x, max.y - min.y, max.z - min.z) / cell > 2000) return null;
  const color = kin ? undefined : (geometry.attributes.paint ?? geometry.attributes.color) as Plain | undefined;
  const clusters = new Map<number, number>();
  const first: number[] = [];
  const sums: number[] = [];
  const owner = new Uint32Array(position.count);
  const sprays = thinSprays(geometry, cell);
  for (let v = 0; v < position.count; v++) {
    const spray = sprays?.(v);
    if (spray !== undefined) {
      owner[v] = spray ? first.length : NOWHERE;
      if (spray) {
        first.push(v);
        sums.push(...spray, normal.getX(v), normal.getY(v), normal.getZ(v), 1);
      }
      continue;
    }
    const x = position.getX(v), y = position.getY(v), z = position.getZ(v);
    const nx = normal.getX(v), ny = normal.getY(v), nz = normal.getZ(v);
    let key = Math.floor((x - min.x) / cell) * 4194304 + Math.floor((y - min.y) / cell) * 2048 + Math.floor((z - min.z) / cell);
    key = key * 8 + (nx > 0 ? 1 : 0) + (ny > 0 ? 2 : 0) + (nz > 0 ? 4 : 0);
    if (kin) key = key * 512 + kin(v);
    if (color) key = key * 64 + Math.min(3, Math.floor(Math.sqrt(color.getX(v)) * 4)) + Math.min(3, Math.floor(Math.sqrt(color.getY(v)) * 4)) * 4 + Math.min(3, Math.floor(Math.sqrt(color.getZ(v)) * 4)) * 16;
    let id = clusters.get(key);
    if (id === undefined) {
      clusters.set(key, id = first.length);
      first.push(v);
      sums.push(0, 0, 0, 0, 0, 0, 0);
    }
    owner[v] = id;
    const s = id * 7;
    sums[s]! += x; sums[s + 1]! += y; sums[s + 2]! += z;
    sums[s + 3]! += nx; sums[s + 4]! += ny; sums[s + 5]! += nz;
    sums[s + 6]! += 1;
  }
  const index = geometry.index;
  const corners = index?.count ?? position.count;
  const kept: number[] = [];
  for (let i = 0; i < corners; i += 3) {
    const a = owner[index ? index.getX(i) : i]!, b = owner[index ? index.getX(i + 1) : i + 1]!, c = owner[index ? index.getX(i + 2) : i + 2]!;
    if (a !== NOWHERE && a !== b && b !== c && a !== c) kept.push(a, b, c);
  }
  if (!kept.length || kept.length > corners * .6) return null;
  const n = first.length;
  const out = new THREE.BufferGeometry();
  const places = new Float32Array(n * 3);
  const facings = new Int16Array(n * 4);
  for (let i = 0; i < n; i++) {
    const s = i * 7;
    const m = sums[s + 6]!;
    places.set([sums[s]! / m, sums[s + 1]! / m, sums[s + 2]! / m], i * 3);
    const length = Math.hypot(sums[s + 3]!, sums[s + 4]!, sums[s + 5]!) || 1;
    facings.set([sums[s + 3]! / length * 32767, sums[s + 4]! / length * 32767, sums[s + 5]! / length * 32767], i * 4);
  }
  for (const [name, source] of Object.entries(geometry.attributes) as [string, Plain][]) {
    if (name === 'position') out.setAttribute(name, new THREE.BufferAttribute(places, 3));
    else if (name === 'normal') out.setAttribute(name, new THREE.BufferAttribute(facings, 4, true));
    else {
      const size = source.itemSize;
      const values = new (source.array.constructor as Float32ArrayConstructor)(n * size);
      for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) values[i * size + k] = source.array[first[i]! * size + k]!;
      out.setAttribute(name, new THREE.BufferAttribute(values, size, source.normalized));
    }
  }
  out.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(kept), 1) : new THREE.BufferAttribute(new Uint16Array(kept), 1));
  out.computeBoundingSphere();
  return out;
}

const details = new WeakMap<THREE.BufferGeometry, Detail>();
const detailOf = (full: THREE.BufferGeometry): Detail => pairDetail(full, null, grain(full));

/** A model that may bring its own first coarse copy (scripts/places). `cell`: the size of the details that the copy has lost, or the first to try. */
export function pairDetail(full: THREE.BufferGeometry, far: THREE.BufferGeometry | null, cell: number): Detail {
  const detail: Detail = { levels: [], next: far ? cell * FURTHER : cell };
  enter(detail, full, 0);
  if (far && far !== full) enter(detail, far, cell);
  return detail;
}
function enter(detail: Detail, shape: THREE.BufferGeometry, cell: number) {
  detail.levels.push({ shape, cell });
  details.set(shape, detail);
  // Whoever owns the model frees all the copies on the graphics card. They stay in the model: a shared one is drawn again by the next scene.
  shape.addEventListener('dispose', () => {
    if (detail.freeing) return;
    detail.freeing = true;
    for (const other of detail.levels) if (other.shape !== shape) other.shape.dispose();
    detail.freeing = false;
  });
}
/** Makes the next copy, or finds out that this size does not help and that a larger one must be tried. */
export function furtherLevel(detail: Detail) {
  const last = detail.levels.at(-1);
  if (!last || !(detail.next > 0)) return;
  const shape = coarsen(last.shape, detail.next);
  if (shape) enter(detail, shape, detail.next);
  detail.next = detail.levels.length >= MOST_LEVELS || triangles(shape ?? last.shape) < LIGHT || detail.next > last.cell * 20 && last.cell > 0 ? 0 : detail.next * FURTHER;
}
/** Which copy to draw when a unit of the model is `pixels` wide on the screen, given the one drawn now. */
export function levelFor(detail: Detail, now: number, pixels: number): number {
  const { levels } = detail;
  let best = 0;
  while (best + 1 < levels.length && levels[best + 1]!.cell * pixels < HIDE_PX) best++;
  return best > now || (levels[now]?.cell ?? 0) * pixels > SHOW_PX ? best : now;
}

const center = new THREE.Vector3();
const eye = new THREE.Vector3();

export function FarDetail() {
  const state = useRef({ heavy: [] as THREE.Mesh[], look: 0, check: 0 });
  useFrame(({ scene, camera, gl }, dt) => {
    const s = state.current;
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    if ((s.look -= dt) <= 0) {
      s.look = 1;
      s.heavy = [];
      scene.traverse((node) => {
        if (!(node instanceof THREE.Mesh) || node instanceof THREE.InstancedMesh || node instanceof THREE.SkinnedMesh) return;
        if (details.has(node.geometry) || triangles(node.geometry) >= HEAVY) s.heavy.push(node);
      });
    }
    if ((s.check -= dt) > 0) return;
    s.check = .15;
    const pixels = gl.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV()) / 2));
    eye.setFromMatrixPosition(camera.matrixWorld);
    const until = performance.now() + BUDGET_MS;
    for (const mesh of s.heavy) {
      let detail = details.get(mesh.geometry);
      if (!detail) {
        if (performance.now() > until) { s.check = 0; continue; }
        detail = detailOf(mesh.geometry);
      }
      const full = detail.levels[0]?.shape;
      if (!full || (detail.levels.length < 2 && !detail.next)) continue;
      const sphere = full.boundingSphere ?? (full.computeBoundingSphere(), full.boundingSphere!);
      const scale = mesh.matrixWorld.getMaxScaleOnAxis();
      const distance = Math.max(camera.near, center.copy(sphere.center).applyMatrix4(mesh.matrixWorld).distanceTo(eye) - sphere.radius * scale);
      const size = scale * pixels / distance;
      while (detail.next > 0 && detail.next * size < HIDE_PX) {
        if (performance.now() > until) { s.check = 0; break; }
        furtherLevel(detail);
      }
      const now = Math.max(0, detail.levels.findIndex(({ shape }) => shape === mesh.geometry)), best = levelFor(detail, now, size);
      if (best !== now) mesh.geometry = detail.levels[best]!.shape;
    }
  });
  return null;
}

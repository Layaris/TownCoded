import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { coarsenRaw, nextCell } from './coarse';
import type { CoarseReply, CoarseTask } from './coarse-worker';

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
  /** While the worker makes the next ones. */
  asked?: boolean;
}
const FURTHER = 1.7;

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

type Raw = NonNullable<ReturnType<typeof coarsenRaw>>;
/** The numbers of a model, or null when they are not laid out simply. */
function rawOf(geometry: THREE.BufferGeometry): Raw | null {
  const parts: Raw['parts'] = {};
  for (const [name, a] of Object.entries(geometry.attributes) as [string, Plain][]) {
    if (!a.isBufferAttribute) return null;
    // Sent to the worker with the whole memory behind it: a small window on a large file is copied out first.
    const own = a.array.byteLength * 2 > a.array.buffer.byteLength;
    parts[name] = { array: (own ? a.array : a.array.slice()) as Float32Array, size: a.itemSize, normalized: a.normalized };
  }
  return { parts, index: (geometry.index?.array as Uint16Array | undefined) ?? null };
}
function shapeOf({ parts, index, sphere }: Raw): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const [name, { array, size, normalized }] of Object.entries(parts)) out.setAttribute(name, new THREE.BufferAttribute(array, size, normalized));
  if (index) out.setIndex(new THREE.BufferAttribute(index, 1));
  if (sphere) out.boundingSphere = new THREE.Sphere(new THREE.Vector3(sphere[0], sphere[1], sphere[2]), sphere[3]);
  return out;
}
/**
 * Join the vertices that share a small cube, a facing and a color. Null when it would not help.
 * `kin` says it otherwise: vertices with a different number (0 to 511) never join, whatever their color.
 */
export function coarsen(geometry: THREE.BufferGeometry, cell: number, kin?: (vertex: number) => number): THREE.BufferGeometry | null {
  const raw = rawOf(geometry), copy = raw && coarsenRaw(raw, cell, kin);
  return copy && shapeOf(copy);
}

let worker: Worker | null | undefined;
const asked = new Map<number, Detail>();
let sequence = 0;
function coarseWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./coarse-worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<CoarseReply>) => {
      const detail = asked.get(data.id);
      asked.delete(data.id);
      if (!detail) return;
      detail.asked = false;
      for (const { shape, cell } of data.made) enter(detail, shapeOf(shape), cell);
      detail.next = data.next;
    };
    // Without it the page makes the copies by itself, a little at a time.
    worker.onerror = (event) => {
      event.preventDefault();
      worker?.terminate();
      worker = null;
      for (const detail of asked.values()) detail.asked = false;
      asked.clear();
    };
  } catch {
    worker = null;
  }
  return worker;
}
/** Asks the worker for every copy with details smaller than `finest`. False when there is no worker. */
function ask(detail: Detail, finest: number): boolean {
  const maker = coarseWorker(), last = detail.levels.at(-1)!;
  if (!maker) return false;
  const shape = rawOf(last.shape);
  if (!shape) { detail.next = 0; return true; }
  const id = ++sequence;
  const task: CoarseTask = { id, shape, making: { levels: detail.levels.length, cell: last.cell, next: detail.next }, finest };
  maker.postMessage(task);
  asked.set(id, detail);
  detail.asked = true;
  return true;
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
  const making = { levels: detail.levels.length, cell: last.cell, next: detail.next };
  const shape = coarsen(last.shape, detail.next);
  if (shape) enter(detail, shape, detail.next);
  detail.next = nextCell(making, triangles(shape ?? last.shape), !!shape);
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
      while (!detail.asked && detail.next > 0 && detail.next * size < HIDE_PX) {
        if (performance.now() > until) { s.check = 0; break; }
        if (ask(detail, HIDE_PX / size)) break;
        furtherLevel(detail);
      }
      const now = Math.max(0, detail.levels.findIndex(({ shape }) => shape === mesh.geometry)), best = levelFor(detail, now, size);
      if (best !== now) mesh.geometry = detail.levels[best]!.shape;
    }
  });
  return null;
}

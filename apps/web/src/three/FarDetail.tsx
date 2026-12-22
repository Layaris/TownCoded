import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Spirits, pagodas and houses have tens of thousands of triangles, most of them smaller than a pixel on the island
 * view. Such a mesh is drawn with a coarser copy whose details are never wider than about one pixel of the screen, so
 * the picture stays the same; coming closer brings the full model back.
 */
const HEAVY = 1500;
const HIDE_PX = 1.15;
const SHOW_PX = 1.6;
/** Main-thread time given to coarser copies in one frame. */
const BUDGET_MS = 3;

export interface Detail { full: THREE.BufferGeometry; far: THREE.BufferGeometry | null; cell: number }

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
  for (let v = 0; v < position.count; v++) {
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
    if (a !== b && b !== c && a !== c) kept.push(a, b, c);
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
function detailOf(full: THREE.BufferGeometry): Detail {
  const cell = grain(full) * 2;
  return pairDetail(full, coarsen(full, cell), cell);
}
/** A model that brings its own coarse copy (scripts/places). `cell`: the size of the details that the copy has lost. */
export function pairDetail(full: THREE.BufferGeometry, far: THREE.BufferGeometry | null, cell: number): Detail {
  const detail: Detail = { full, far, cell };
  details.set(full, detail);
  if (far) {
    details.set(far, detail);
    // Whoever owns the model frees both copies.
    let freeing = false;
    const free = () => {
      if (freeing) return;
      freeing = true;
      full.dispose();
      far.dispose();
      freeing = false;
    };
    full.addEventListener('dispose', free);
    far.addEventListener('dispose', free);
  }
  return detail;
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
      if (!detail.far) continue;
      const sphere = detail.full.boundingSphere ?? (detail.full.computeBoundingSphere(), detail.full.boundingSphere!);
      const scale = mesh.matrixWorld.getMaxScaleOnAxis();
      const distance = Math.max(camera.near, center.copy(sphere.center).applyMatrix4(mesh.matrixWorld).distanceTo(eye) - sphere.radius * scale);
      const size = detail.cell * scale * pixels / distance;
      if (mesh.geometry === detail.full) { if (size < HIDE_PX) mesh.geometry = detail.far; }
      else if (size > SHOW_PX) mesh.geometry = detail.full;
    }
  });
  return null;
}

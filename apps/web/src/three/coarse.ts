/**
 * The sums behind the coarser copies of the models (FarDetail.tsx). No three.js here: `coarse-worker.ts` does them away from the page,
 * because a large model takes longer than a frame.
 */
type Numbers = Float32Array | Float64Array | Uint8Array | Int8Array | Uint16Array | Int16Array | Uint32Array | Int32Array;
export interface RawPart { array: Numbers; size: number; normalized: boolean }
export interface RawShape { parts: Record<string, RawPart>; index: Numbers | null; sphere?: [number, number, number, number] }

const MOST_LEVELS = 7;
const FURTHER = 1.7;
/** Below this a model costs less than looking for a smaller one. */
const LIGHT = 220;

/** What a normalized number is divided by. */
const unit = ({ array, normalized }: RawPart) => !normalized ? 1 : array instanceof Uint8Array ? 255 : array instanceof Uint16Array ? 65535
  : array instanceof Uint32Array ? 4294967295 : array instanceof Int8Array ? 127 : array instanceof Int16Array ? 32767 : array instanceof Int32Array ? 2147483647 : 1;
/** Its first three numbers, as three.js reads them. */
function triples(part: RawPart): Float64Array {
  const { array, size } = part, by = unit(part), n = array.length / size, signed = by !== 1 && !(array instanceof Uint8Array || array instanceof Uint16Array || array instanceof Uint32Array);
  const out = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3 && k < size; k++) {
    const v = array[i * size + k]! / by;
    out[i * 3 + k] = signed && v < -1 ? -1 : v;
  }
  return out;
}

/** Sprays of leaves are squares: they stay whole, a part of them goes away and the others grow to fill the crown. */
const NOWHERE = 0xffffffff;
const LEAF_SHARE = .5;
function thinSprays({ parts, index }: RawShape, position: Float64Array, cell: number) {
  const uv = parts.uv;
  // Only the places on the picture of the leaves (painted.ts) are kept this way: any other `uv` is not foliage.
  if (!uv?.normalized || !index) return null;
  const by = unit(uv), count = position.length / 3;
  const leaf = (v: number) => !(uv.array[v * uv.size]! / by > .755 && uv.array[v * uv.size + 1]! / by > .51);
  // The corners of one square, found through the triangles they share.
  const chief = Uint32Array.from({ length: count }, (_, v) => v);
  const find = (v: number) => { while (chief[v] !== v) v = chief[v] = chief[chief[v]!]!; return v; };
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i]!;
    if (!leaf(a)) continue;
    chief[find(index[i + 1]!)] = find(a);
    chief[find(index[i + 2]!)] = find(a);
  }
  const middle = new Map<number, number[]>();
  for (let v = 0; v < count; v++) {
    if (!leaf(v)) continue;
    const c = find(v), m = middle.get(c) ?? [0, 0, 0, 0];
    if (!m[3]) middle.set(c, m);
    m[0]! += position[v * 3]!; m[1]! += position[v * 3 + 1]!; m[2]! += position[v * 3 + 2]!; m[3]! += 1;
  }
  /** Where a corner goes, or null when its square is one of those that leave. */
  return (v: number): [number, number, number] | null | undefined => {
    if (!leaf(v)) return undefined;
    const m = middle.get(find(v))!;
    const at = [position[v * 3]!, position[v * 3 + 1]!, position[v * 3 + 2]!] as const, mid = [m[0]! / m[3]!, m[1]! / m[3]!, m[2]! / m[3]!] as const;
    if (Math.hypot(at[0] - mid[0], at[1] - mid[1], at[2] - mid[2]) > cell * 5) return [...at];
    // A chance that depends on the place, so that the tree keeps its shape.
    const luck = Math.abs(Math.sin(mid[0] * 127.1 + mid[1] * 311.7 + mid[2] * 74.7) * 43758.5453) % 1;
    if (luck > LEAF_SHARE) return null;
    return [0, 1, 2].map((k) => mid[k]! + (at[k]! - mid[k]!) * 1.36) as [number, number, number];
  };
}

/** The ball around a shape, as three.js makes it: the middle of its box, then the furthest vertex. */
function ballOf(places: Float32Array): [number, number, number, number] {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < places.length; i++) {
    const k = i % 3, v = places[i]!;
    if (v < min[k]!) min[k] = v;
    if (v > max[k]!) max[k] = v;
  }
  const [x, y, z] = [0, 1, 2].map((k) => (min[k]! + max[k]!) / 2) as [number, number, number];
  let far = 0;
  for (let i = 0; i < places.length; i += 3) far = Math.max(far, (places[i]! - x) ** 2 + (places[i + 1]! - y) ** 2 + (places[i + 2]! - z) ** 2);
  return [x, y, z, Math.sqrt(far)];
}

/** `coarsen()` of FarDetail.tsx on plain lists of numbers. */
export function coarsenRaw(shape: RawShape, cell: number, kin?: (vertex: number) => number): RawShape | null {
  if (!shape.parts.position || !shape.parts.normal || !(cell > 0)) return null;
  const position = triples(shape.parts.position), normal = triples(shape.parts.normal), count = position.length / 3;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i++) {
    const k = i % 3, v = position[i]!;
    if (v < min[k]!) min[k] = v;
    if (v > max[k]!) max[k] = v;
  }
  if (Math.max(max[0]! - min[0]!, max[1]! - min[1]!, max[2]! - min[2]!) / cell > 2000) return null;
  const paint = kin ? undefined : shape.parts.paint ?? shape.parts.color;
  const color = paint && triples(paint);
  const shade = (v: number) => Math.min(3, Math.floor(Math.sqrt(color![v]!) * 4));
  const clusters = new Map<number, number>();
  const first = new Uint32Array(count);
  const sums = new Float64Array(count * 7);
  const owner = new Uint32Array(count);
  const sprays = thinSprays(shape, position, cell);
  let n = 0;
  for (let v = 0; v < count; v++) {
    const p = v * 3, spray = sprays?.(v);
    const nx = normal[p]!, ny = normal[p + 1]!, nz = normal[p + 2]!;
    if (spray !== undefined) {
      owner[v] = spray ? n : NOWHERE;
      if (spray) {
        first[n] = v;
        sums.set([...spray, nx, ny, nz, 1], n++ * 7);
      }
      continue;
    }
    const x = position[p]!, y = position[p + 1]!, z = position[p + 2]!;
    let key = Math.floor((x - min[0]!) / cell) * 4194304 + Math.floor((y - min[1]!) / cell) * 2048 + Math.floor((z - min[2]!) / cell);
    key = key * 8 + (nx > 0 ? 1 : 0) + (ny > 0 ? 2 : 0) + (nz > 0 ? 4 : 0);
    if (kin) key = key * 512 + kin(v);
    if (color) key = key * 64 + shade(p) + shade(p + 1) * 4 + shade(p + 2) * 16;
    let id = clusters.get(key);
    if (id === undefined) {
      clusters.set(key, id = n);
      first[n++] = v;
    }
    owner[v] = id;
    const s = id * 7;
    sums[s]! += x; sums[s + 1]! += y; sums[s + 2]! += z;
    sums[s + 3]! += nx; sums[s + 4]! += ny; sums[s + 5]! += nz;
    sums[s + 6]! += 1;
  }
  const { index } = shape;
  const corners = index?.length ?? count;
  const kept = new Uint32Array(corners);
  let k = 0;
  for (let i = 0; i + 2 < corners; i += 3) {
    const a = owner[index ? index[i]! : i]!, b = owner[index ? index[i + 1]! : i + 1]!, c = owner[index ? index[i + 2]! : i + 2]!;
    if (a === NOWHERE || a === b || b === c || a === c) continue;
    kept[k++] = a; kept[k++] = b; kept[k++] = c;
  }
  if (!k || k > corners * .6) return null;
  const places = new Float32Array(n * 3);
  const facings = new Int16Array(n * 4);
  for (let i = 0; i < n; i++) {
    const s = i * 7, m = sums[s + 6]!;
    const length = Math.hypot(sums[s + 3]!, sums[s + 4]!, sums[s + 5]!) || 1;
    for (let j = 0; j < 3; j++) {
      places[i * 3 + j] = sums[s + j]! / m;
      facings[i * 4 + j] = sums[s + 3 + j]! / length * 32767;
    }
  }
  const parts: RawShape['parts'] = {};
  for (const [name, { array, size, normalized }] of Object.entries(shape.parts)) {
    if (name === 'position') parts[name] = { array: places, size: 3, normalized: false };
    else if (name === 'normal') parts[name] = { array: facings, size: 4, normalized: true };
    else {
      const values = new (array.constructor as Float32ArrayConstructor)(n * size);
      for (let i = 0; i < n; i++) for (let j = 0; j < size; j++) values[i * size + j] = array[first[i]! * size + j]!;
      parts[name] = { array: values, size, normalized };
    }
  }
  return { parts, index: n > 65535 ? kept.slice(0, k) : Uint16Array.from(kept.subarray(0, k)), sphere: ballOf(places) };
}

/** Where a model is in making its copies: how many there are, the cell of the last one and of the next to try (0: no more). */
export interface Making { levels: number; cell: number; next: number }
/** The next size to try after one that gave `made`, or nothing. */
export function nextCell({ levels, cell, next }: Making, triangles: number, made: boolean): number {
  return levels + (made ? 1 : 0) >= MOST_LEVELS || triangles < LIGHT || next > cell * 20 && cell > 0 ? 0 : next * FURTHER;
}
/** All the copies with details smaller than `finest`, each made from the one before. */
export function copiesBelow(shape: RawShape, making: Making, finest: number) {
  const made: { shape: RawShape; cell: number }[] = [];
  const now = { ...making };
  while (now.next > 0 && now.next < finest) {
    const copy = coarsenRaw(shape, now.next);
    if (copy) made.push({ shape: shape = copy, cell: now.next });
    const next = nextCell(now, (shape.index?.length ?? shape.parts.position!.array.length / shape.parts.position!.size) / 3, !!copy);
    if (copy) { now.levels++; now.cell = now.next; }
    now.next = next;
  }
  return { made, next: now.next };
}

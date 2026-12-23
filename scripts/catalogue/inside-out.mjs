// Finds, in the GLB files of the game, the closed pieces whose triangles look inwards: the game does not draw the side of a
// triangle that looks away, so of such a piece one sees the far wall from inside. Prints how many triangles each file has.
//   node scripts/catalogue/inside-out.mjs [text ...]      only the files whose path contains one of the texts
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptDecoder } from 'meshoptimizer';

const root = fileURLToPath(new URL('../../apps/web/public/assets/', import.meta.url));
const only = process.argv.slice(2);
const ARRAYS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
await MeshoptDecoder.ready;

/** The numbers of an accessor, whatever way they are packed. */
export function reader(raw) {
  const size = raw.readUInt32LE(12);
  const g = JSON.parse(raw.subarray(20, 20 + size).toString());
  const bin = raw.subarray(28 + size), views = new Map();
  const view = (i) => {
    if (views.has(i)) return views.get(i);
    const v = g.bufferViews[i], x = v.extensions?.EXT_meshopt_compression;
    let bytes;
    if (x) {
      bytes = new Uint8Array(x.count * x.byteStride);
      MeshoptDecoder.decodeGltfBuffer(bytes, x.count, x.byteStride, bin.subarray(x.byteOffset ?? 0, (x.byteOffset ?? 0) + x.byteLength), x.mode, x.filter);
    } else bytes = Uint8Array.from(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
    const it = { bytes, stride: x?.byteStride ?? v.byteStride };
    views.set(i, it);
    return it;
  };
  const read = (i) => {
    const a = g.accessors[i], { bytes, stride } = view(a.bufferView), n = WIDTH[a.type], T = ARRAYS[a.componentType];
    const step = stride ?? n * T.BYTES_PER_ELEMENT, out = new T(a.count * n), from = new DataView(bytes.buffer);
    const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    for (let k = 0; k < a.count; k++) for (let j = 0; j < n; j++) out[k * n + j] = from[get]((a.byteOffset ?? 0) + k * step + j * T.BYTES_PER_ELEMENT, true);
    return out;
  };
  return { g, read };
}

/** For each triangle whether it must be turned, in the pieces that are closed. `P` positions, `I` indices. */
export function insideOut(P, I) {
  const ids = new Map(), at = new Uint32Array(P.length / 3);
  for (let i = 0; i < at.length; i++) {
    const k = `${P[i * 3]},${P[i * 3 + 1]},${P[i * 3 + 2]}`;
    let n = ids.get(k);
    if (n === undefined) ids.set(k, (n = ids.size));
    at[i] = n;
  }
  const n = I.length / 3, edges = new Map(), sound = new Uint8Array(n), beside = Array.from({ length: n }, () => []), open = new Uint8Array(n);
  for (let t = 0; t < n; t++) {
    const v = [at[I[t * 3]], at[I[t * 3 + 1]], at[I[t * 3 + 2]]];
    if (v[0] === v[1] || v[1] === v[2] || v[2] === v[0]) continue;
    sound[t] = 1;
    for (let e = 0; e < 3; e++) {
      const a = v[e], b = v[(e + 1) % 3], k = a < b ? a * 4294967 + b : b * 4294967 + a;
      const l = edges.get(k);
      if (l) l.push(t, a < b ? 1 : 0); else edges.set(k, [t, a < b ? 1 : 0]);
    }
  }
  for (const l of edges.values()) {
    if (l.length !== 4) { for (let i = 0; i < l.length; i += 2) open[l[i]] = 1; continue; }
    const against = l[1] === l[3];
    beside[l[0]].push(l[2], against); beside[l[2]].push(l[0], against);
  }
  const turn = new Int8Array(n).fill(-1), out = new Uint8Array(n);
  for (let first = 0; first < n; first++) {
    if (!sound[first] || turn[first] >= 0) continue;
    const piece = [first];
    turn[first] = 0;
    let shut = true, volume = 0;
    for (let q = 0; q < piece.length; q++) {
      const t = piece[q];
      if (open[t]) shut = false;
      for (let i = 0; i < beside[t].length; i += 2) if (turn[beside[t][i]] < 0) { turn[beside[t][i]] = turn[t] ^ (beside[t][i + 1] ? 1 : 0); piece.push(beside[t][i]); }
    }
    if (!shut) continue;
    const o = I[first * 3] * 3;
    for (const t of piece) {
      const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((d) => P[I[t * 3 + k] * 3 + d] - P[o + d]));
      const s = a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
      volume += turn[t] ? -s : s;
    }
    for (const t of piece) out[t] = volume < 0 ? 1 - turn[t] : turn[t];
  }
  return { out, open: open.reduce((a, b) => a + b, 0) };
}

/**
 * The same question for the pieces that are not quite closed (a tube without its ends, a stone under its cap): from the middle of
 * a triangle one looks where it faces; if the way is barred by the piece itself, once or three times, that side was the inside.
 * Gives the pieces that look inwards: how many triangles, how sure (0.5 to 1), where.
 */
export function inwards(P, I, looks = 28) {
  const ids = new Map(), at = new Uint32Array(P.length / 3);
  let low = Infinity, high = -Infinity;
  for (const x of P) { if (x < low) low = x; if (x > high) high = x; }
  const grain = (high - low) / 30_000 || 1;
  for (let i = 0; i < at.length; i++) {
    const k = [0, 1, 2].map((d) => Math.round(P[i * 3 + d] / grain)).join();
    let n = ids.get(k);
    if (n === undefined) ids.set(k, (n = ids.size));
    at[i] = n;
  }
  const up = Uint32Array.from({ length: ids.size }, (_, i) => i);
  const top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < I.length; t += 3) { up[top(at[I[t]])] = top(at[I[t + 1]]); up[top(at[I[t + 1]])] = top(at[I[t + 2]]); }
  const pieces = new Map(), found = [];
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [at[I[t]], at[I[t + 1]], at[I[t + 2]]];
    if (a === b || b === c || c === a) continue;
    const k = top(a);
    if (pieces.has(k)) pieces.get(k).push(t); else pieces.set(k, [t]);
  }
  const corner = (t, k) => [P[I[t + k] * 3], P[I[t + k] * 3 + 1], P[I[t + k] * 3 + 2]];
  const less = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (const list of pieces.values()) {
    if (list.length < 8) continue;
    const sides = list.map((t) => { const a = corner(t, 0); return [a, less(corner(t, 1), a), less(corner(t, 2), a)]; });
    let odd = 0, all = 0, middle = null, whole = 0;
    // The looks are shared out by surface: a hundred tiny knots weigh less than the wall they sit on.
    const until = sides.map(([, u, v]) => (whole += Math.hypot(...cross(u, v))));
    for (let k = 0, mine = 0; k < looks; k++) {
      while (mine < sides.length - 1 && until[mine] < ((k + 0.37) / looks) * whole) mine++;
      const [a, u, v] = sides[mine], n = cross(u, v), long = Math.hypot(...n);
      if (!long) continue;
      const from = [0, 1, 2].map((d) => a[d] + u[d] * 0.31 + v[d] * 0.36), dir = n.map((x) => x / long);
      middle ??= from;
      let hits = 0;
      for (let i = 0; i < sides.length; i++) {
        if (i === mine) continue;
        const [o, e, f] = sides[i], h = cross(dir, f), det = dot(e, h);
        if (Math.abs(det) < 1e-12 * long) continue;
        const s = less(from, o), x = dot(s, h) / det;
        if (x < 0 || x > 1) continue;
        const q = cross(s, e), y = dot(dir, q) / det;
        if (y < 0 || x + y > 1) continue;
        if (dot(f, q) / det > grain * 2) hits++;
      }
      all++; odd += hits % 2;
    }
    if (all && odd / all > 0.6) found.push({ triangles: list.length, area: whole, sure: odd / all, at: middle.map((x) => +x.toFixed(3)) });
  }
  return found;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = [];
  for (const name of readdirSync(root, { recursive: true })) {
    if (!String(name).endsWith('.glb') || (only.length && !only.some((t) => name.includes(t)))) continue;
    const { g, read } = reader(readFileSync(join(root, name)));
    let bad = 0, all = 0, open = 0;
    const hollow = [];
    for (const m of g.meshes ?? []) for (const p of m.primitives) {
      if (p.indices == null) continue;
      const I = read(p.indices), P = read(p.attributes.POSITION), r = insideOut(P, I);
      hollow.push(...inwards(P, I));
      bad += r.out.reduce((a, b) => a + b, 0); all += I.length / 3; open += r.open;
    }
    const inside = Math.max(bad, hollow.reduce((n, h) => n + h.triangles, 0));
    if (inside) found.push([inside / all, inside, all, open, `${name}  ${hollow.length} pieces ${process.env.WHERE ? JSON.stringify(hollow.sort((a, b) => b.area - a.area).slice(0, 6).map((h) => [h.triangles, +h.sure.toFixed(2), h.at])) : ""}`]);
  }
  found.sort((a, b) => b[0] - a[0]);
  for (const [k, bad, all, open, name] of found) console.log(`${(k * 100).toFixed(1).padStart(5)}%  ${String(bad).padStart(6)} of ${String(all).padEnd(6)} (open edges on ${open})  ${name}`);
  console.log(`${found.length} files`);
}

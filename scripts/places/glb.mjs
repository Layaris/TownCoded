// Writes the pieces of `Model.finish()` as a small GLB (EXT_meshopt_compression). `raw` leaves it plain, for loaders without the decoder.
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
/** Fewer triangles where nobody would see the difference in shape, light or colour. */
export function lighten(piece, error, { paint = 1.1, facing = 0.5, sloppy = false } = {}) {
  const n = piece.at.length / 3, size = piece.w ? 7 : 6, extra = new Float32Array(n * size), at = Float32Array.from(piece.at);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) [extra[i * size + k], extra[i * size + 3 + k]] = [piece.n[i * 3 + k], Math.sqrt(piece.c[i * 3 + k])];
  if (piece.w) piece.w.forEach((w, i) => { extra[i * size + 6] = w; });
  const [index] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(piece.index), at, 3, extra, size, [facing, facing, facing, paint, paint, paint, ...(piece.w ? [0.5] : [])], sloppy ? null : piece.lock ?? null, 0, error, sloppy ? ['ErrorAbsolute', 'Prune'] : ['ErrorAbsolute']);
  return { ...piece, index: [...index] };
}
/** Cloth and leaves get a back of their own, so that they stay in the one mesh of the model: no second draw call. */
export function twoFaces(piece) {
  if (!piece.look.both) return piece;
  const n = piece.at.length / 3, back = [];
  for (let i = 0; i < piece.index.length; i += 3) back.push(piece.index[i] + n, piece.index[i + 2] + n, piece.index[i + 1] + n);
  return { ...piece, look: { ...piece.look, both: false }, at: [...piece.at, ...piece.at], n: [...piece.n, ...[...piece.n].map((v) => -v)], c: [...piece.c, ...piece.c], ...(piece.m ? { m: [...piece.m, ...piece.m] } : {}), index: [...piece.index, ...back] };
}
/**
 * Sprays of leaves (`fronds`) are cut out of a picture: they cannot be simplified. From afar every other one goes and the rest grow.
 * Each is six corners and four triangles, see `sprays()` in parts.mjs.
 */
export function thinSprays(piece) {
  const at = [...piece.at], index = [];
  for (let i = 0; i < piece.index.length; i += 24) {
    const card = piece.index.slice(i, i + 12), own = [...new Set(card)];
    for (let k = 0; k < 3; k++) {
      const mid = own.reduce((s, v) => s + piece.at[v * 3 + k], 0) / own.length;
      for (const v of own) at[v * 3 + k] = mid + (piece.at[v * 3 + k] - mid) * 1.36;
    }
    index.push(...card);
  }
  return { ...piece, at, index };
}
/** From afar no grain is seen: corners made twice only for it become one again. */
export function smooth(piece) {
  if (!piece.m) return piece;
  const seen = new Map(), out = { ...piece, at: [], n: [], c: [], m: [], w: piece.w && [], uv: piece.uv && [], lock: piece.lock && [], index: [] };
  const map = Array.from({ length: piece.at.length / 3 }, (_, v) => {
    const of = (list, k) => Array.from(list.slice(v * k, v * k + k)), at = of(piece.at, 3), n = of(piece.n, 3), c = of(piece.c, 3), key = [...at, ...n.map((x) => x.toFixed(2)), ...c.map((x) => x.toFixed(3)), piece.uv ? v : ''].join();
    let id = seen.get(key);
    if (id === undefined) {
      seen.set(key, id = out.at.length / 3);
      out.at.push(...at); out.n.push(...n); out.c.push(...c); out.m.push(0, 0, 0);
      out.w?.push(piece.w[v]); out.uv?.push(...of(piece.uv, 2)); out.lock?.push(piece.lock[v]);
    }
    return id;
  });
  out.index = Array.from(piece.index, (v) => map[v]);
  if (out.lock) out.lock = Uint8Array.from(out.lock);
  return out;
}
export function glb(name, near, raw = false, coarse = null) {
  const pieces = [...near, ...(coarse ?? [])];
  const chunks = [], views = [], accessors = [];
  let at = 0, loose = 0;
  const push = (bytes) => {
    const pad = -at & 3;
    if (pad) chunks.push(Buffer.alloc(pad));
    at += pad;
    chunks.push(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    at += bytes.byteLength;
    return at - bytes.byteLength;
  };
  const view = (data, count, stride, mode, filter) => {
    const target = mode === 'TRIANGLES' ? { target: 34963 } : { byteStride: stride, target: 34962 };
    if (raw) return views.push({ buffer: 0, byteOffset: push(data), byteLength: data.byteLength, ...target }) - 1;
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const packed = mode === 'TRIANGLES' ? MeshoptEncoder.encodeIndexBuffer(bytes, count, stride) : MeshoptEncoder.encodeVertexBuffer(bytes, count, stride);
    loose = (loose + 3) & ~3;
    views.push({ buffer: 1, byteOffset: loose, byteLength: count * stride, ...target, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: push(packed), byteLength: packed.length, byteStride: stride, count, mode, ...(filter ? { filter } : {}) } } });
    loose += count * stride;
    return views.length - 1;
  };
  const accessor = (a) => accessors.push(a) - 1;
  let reach = 0;
  for (const m of pieces) for (const v of m.at) reach = Math.max(reach, Math.abs(v));
  // Half a millimetre of the island is enough: small numbers pack much better.
  reach = Math.max(reach, 32767 * 0.0006);
  const primitives = pieces.map((m, i) => {
    const material = near.findIndex((other) => other.name === m.name);
    const index = new Uint32Array(m.index), [remap, used] = MeshoptEncoder.reorderMesh(index, true, true);
    const pos = new Int16Array(used * 4), normal = new Float32Array(used * 4), color = new Uint16Array(used * 4), uv = m.uv ? new Uint16Array(used * 2) : null, lie = m.m ? new Int16Array(used * 4) : null, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let v = 0; v < remap.length; v++) {
      const to = remap[v] * 4;
      if (remap[v] === 0xffffffff) continue;
      for (let k = 0; k < 3; k++) {
        const q = Math.round((m.at[v * 3 + k] / reach) * 32767);
        pos[to + k] = q;
        lo[k] = Math.min(lo[k], q);
        hi[k] = Math.max(hi[k], q);
        normal[to + k] = m.n[v * 3 + k];
        // Fine steps in the dark, wide ones in the light: that is how the eye sees, and it packs better.
        const c = m.c[v * 3 + k], step = c > 0.25 ? 1024 : c > 0.06 ? 512 : c > 0.015 ? 256 : 128;
        color[to + k] = Math.min(65535, Math.round((c * 65535) / step) * step);
      }
      if (lie) lie.set([Math.round(m.m[v * 3] * 125) * 8, Math.round(m.m[v * 3 + 1] * 125) * 8, m.m[v * 3 + 2]], to);
      if (uv) for (let k = 0; k < 2; k++) uv[remap[v] * 2 + k] = Math.round(m.uv[v * 2 + k] * 65535);
      color[to + 3] = m.w ? Math.round(Math.min(2, m.w[v]) * 127.5) * 257 : 65535;
    }
    let facing;
    if (raw) {
      facing = new Int8Array(used * 4);
      for (let i = 0; i < facing.length; i++) facing[i] = Math.round(normal[i] * 127);
    } else facing = MeshoptEncoder.encodeFilterOct(normal, used, 4, 8);
    const wide = used > 65535 ? Uint32Array : Uint16Array, corners = wide.from(index);
    return {
      attributes: {
        POSITION: accessor({ bufferView: view(pos, used, 8, 'ATTRIBUTES'), componentType: 5122, normalized: true, count: used, type: 'VEC3', min: lo, max: hi }),
        NORMAL: accessor({ bufferView: view(facing, used, 4, 'ATTRIBUTES', 'OCTAHEDRAL'), componentType: 5120, normalized: true, count: used, type: 'VEC3' }),
        COLOR_0: accessor({ bufferView: view(color, used, 8, 'ATTRIBUTES'), componentType: 5123, normalized: true, count: used, type: 'VEC4' }),
        ...(uv ? { TEXCOORD_0: accessor({ bufferView: view(uv, used, 4, 'ATTRIBUTES'), componentType: 5123, normalized: true, count: used, type: 'VEC2' }) } : {}),
        // Place on the shared picture of the materials, read by painted.ts.
        ...(lie ? { _GRAIN: accessor({ bufferView: view(lie, used, 8, 'ATTRIBUTES'), componentType: 5122, count: used, type: 'VEC4' }) } : {}),
      },
      indices: accessor({ bufferView: view(corners, corners.length, wide.BYTES_PER_ELEMENT, 'TRIANGLES'), componentType: used > 65535 ? 5125 : 5123, count: corners.length, type: 'SCALAR' }),
      material,
    };
  });
  if (at & 3) push(new Uint8Array(-at & 3));
  const used = ['KHR_mesh_quantization', ...(raw ? [] : ['EXT_meshopt_compression'])];
  const g = {
    asset: { version: '2.0', generator: 'TownCoded scripts/places' }, extensionsUsed: used, extensionsRequired: used, scene: 0, scenes: [{ nodes: coarse ? [0, 1] : [0] }],
    nodes: [near, ...(coarse ? [coarse] : [])].map((_, i) => ({ name: i ? 'from-afar' : name, mesh: i, scale: [reach, reach, reach] })),
    meshes: [near, ...(coarse ? [coarse] : [])].map((list, i) => ({ name: i ? 'from-afar' : name, primitives: primitives.slice(i * near.length, i * near.length + list.length) })),
    materials: near.map(({ name: n, look }) => ({ name: n, pbrMetallicRoughness: { ...(look.opacity ? { baseColorFactor: [1, 1, 1, look.opacity] } : {}), metallicFactor: look.metallic ?? 0.02, roughnessFactor: look.roughness }, ...(look.opacity ? { alphaMode: 'BLEND' } : {}), ...(look.both ? { doubleSided: true } : {}), ...(look.emissive ? { emissiveFactor: look.emissive } : {}) })),
    accessors, bufferViews: views, buffers: [{ byteLength: at }, ...(raw ? [] : [{ byteLength: loose, extensions: { EXT_meshopt_compression: { fallback: true } } }])],
  };
  let json = Buffer.from(JSON.stringify(g));
  json = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)]);
  const body = Buffer.concat(chunks), head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + body.length, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16);
  mid.writeUInt32LE(body.length, 0); mid.write('BIN\0', 4);
  return Buffer.concat([head, json, mid, body]);
}

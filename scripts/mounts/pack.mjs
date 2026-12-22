// Compresses a mount for the game: small numbers, EXT_meshopt_compression, and a lighter skin (`body_far`) for when it is far.
//   node scripts/mounts/pack.mjs out/fox_celestial.glb [more.glb ...]
// Writes apps/web/public/assets/towncoded-3d-v1/cavalcature/<name>.glb and copies the pictures of the other looks (<name>-last.webp).
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const FAR = 0.24;
/** Size in tiles of the details that a thing standing on the island loses from afar (`painted()` finds the copy, `FarDetail` shows it). */
const AFAR = 0.03;
const out = process.env.OUT ?? join(dirname(fileURLToPath(import.meta.url)), '../../apps/web/public/assets/towncoded-3d-v1/cavalcature');
const ARRAYS = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
mkdirSync(out, { recursive: true });
for (const file of process.argv.slice(2)) {
  const n = pack(file);
  console.log(`${basename(file)}: ${Math.round(n / 1024)} KB`);
  for (const end of ['-last.webp', '-last-fin.webp']) {
    const look = file.replace(/\.glb$/, end);
    if (existsSync(look)) copyFileSync(look, join(out, basename(look)));
  }
}

function pack(file) {
  const raw = readFileSync(file);
  const size = raw.readUInt32LE(12);
  const g = JSON.parse(raw.subarray(20, 20 + size).toString());
  const bin = raw.subarray(28 + size);
  const read = (i) => {
    const a = g.accessors[i];
    const v = g.bufferViews[a.bufferView];
    const n = a.count * WIDTH[a.type];
    const bytes = bin.subarray(v.byteOffset, v.byteOffset + n * ARRAYS[a.componentType].BYTES_PER_ELEMENT);
    return new ARRAYS[a.componentType](bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  };
  const chunks = [];
  let at = 0;
  const views = [];
  const accessors = [];
  const push = (bytes) => {
    const pad = -at & 3;
    if (pad) chunks.push(Buffer.alloc(pad));
    at += pad;
    const start = at;
    chunks.push(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    at += bytes.byteLength;
    return start;
  };
  let loose = 0;
  /** Compressed view: the plain copy lives in a second, empty buffer, as the extension asks. */
  const squeeze = (data, count, stride, mode, filter) => {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const packed = mode === 'TRIANGLES' ? MeshoptEncoder.encodeIndexBuffer(bytes, count, stride) : MeshoptEncoder.encodeVertexBuffer(bytes, count, stride);
    loose = (loose + 3) & ~3;
    views.push({ buffer: 1, byteOffset: loose, byteLength: count * stride, ...(mode === 'TRIANGLES' ? { target: 34963 } : { byteStride: stride, target: 34962 }),
      extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: push(packed), byteLength: packed.length, byteStride: stride, count, mode, ...(filter ? { filter } : {}) } } });
    loose += count * stride;
    return views.length - 1;
  };
  const accessor = (a) => accessors.push(a) - 1;

  // One size for all: the skin's matrices undo it, because the place of a skinned mesh is ignored.
  let reach = 0;
  for (const m of g.meshes) for (const v of read(m.primitives[0].attributes.POSITION)) reach = Math.max(reach, Math.abs(v));
  const scale = reach * 1.0001;
  const skin = g.skins?.[0];
  if (skin) {
    const inverse = read(skin.inverseBindMatrices);
    for (let i = 0; i < inverse.length; i++) if (i % 16 < 12) inverse[i] *= scale;
    views.push({ buffer: 0, byteOffset: push(inverse), byteLength: inverse.byteLength });
    skin.inverseBindMatrices = accessor({ bufferView: 0, componentType: 5126, count: inverse.length / 16, type: 'MAT4' });
  } else for (const n of g.nodes) if (n.mesh !== undefined) n.scale = [scale, scale, scale];

  for (const { samplers } of g.animations ?? []) for (const sampler of samplers) for (const key of ['input', 'output']) {
    const data = read(sampler[key]);
    const { count, type } = g.accessors[sampler[key]];
    views.push({ buffer: 0, byteOffset: push(data), byteLength: data.byteLength });
    sampler[key] = accessor({ bufferView: views.length - 1, componentType: 5126, count, type, ...(key === 'input' ? { min: [data[0]], max: [data.at(-1)] } : {}) });
  }

  const meshes = [];
  const extra = [];
  const afar = [];
  const count = { near: 0, far: 0 };
  for (const [index, m] of g.meshes.entries()) {
    const p = m.primitives[0];
    const src = Object.fromEntries(Object.entries(p.attributes).map(([k, i]) => [k, { data: read(i), wide: WIDTH[g.accessors[i].type] }]));
    let indices = new Uint32Array(read(p.indices));
    const [remap, used] = MeshoptEncoder.reorderMesh(indices, true, true);
    const move = (a, wide) => {
      const r = new a.constructor(used * wide);
      for (let v = 0; v < remap.length; v++) if (remap[v] !== 0xffffffff) r.set(a.subarray(v * wide, v * wide + wide), remap[v] * wide);
      return r;
    };
    const attributes = {};
    const place = move(src.POSITION.data, 3);
    const pos = new Int16Array(used * 4);
    const lo = [1, 1, 1], hi = [-1, -1, -1];
    for (let v = 0; v < used; v++)
      for (let k = 0; k < 3; k++) {
        const q = Math.round((place[v * 3 + k] / scale) * 32767);
        pos[v * 4 + k] = q;
        lo[k] = Math.min(lo[k], q);
        hi[k] = Math.max(hi[k], q);
      }
    attributes.POSITION = accessor({ bufferView: squeeze(pos, used, 8, 'ATTRIBUTES'), componentType: 5122, normalized: true, count: used, type: 'VEC3', min: lo, max: hi });
    const normal = move(src.NORMAL.data, 3);
    const four = new Float32Array(used * 4);
    for (let v = 0; v < used; v++) four.set(normal.subarray(v * 3, v * 3 + 3), v * 4);
    attributes.NORMAL = accessor({ bufferView: squeeze(MeshoptEncoder.encodeFilterOct(four, used, 4, 8), used, 4, 'ATTRIBUTES', 'OCTAHEDRAL'), componentType: 5120, normalized: true, count: used, type: 'VEC3' });
    for (const [k, code, wide] of [['JOINTS_0', 5121, 4], ['WEIGHTS_0', 5121, 4], ['COLOR_0', 5123, 4]])
      if (src[k]) {
        const a = move(src[k].data, wide);
        attributes[k] = accessor({ bufferView: squeeze(a, used, wide * a.BYTES_PER_ELEMENT, 'ATTRIBUTES'), componentType: code, ...(k === 'JOINTS_0' ? {} : { normalized: true }), count: used, type: 'VEC4' });
      }
    if (src.TEXCOORD_0) {
      const uv = Uint16Array.from(move(src.TEXCOORD_0.data, 2), (v) => Math.round(Math.min(1, Math.max(0, v)) * 65535));
      attributes.TEXCOORD_0 = accessor({ bufferView: squeeze(uv, used, 4, 'ATTRIBUTES'), componentType: 5123, normalized: true, count: used, type: 'VEC2' });
    }
    const wide = used > 65535 ? Uint32Array : Uint16Array;
    const triangles = (list) => {
      const a = wide.from(list);
      return accessor({ bufferView: squeeze(a, a.length, a.BYTES_PER_ELEMENT, 'TRIANGLES'), componentType: used > 65535 ? 5125 : 5123, count: a.length, type: 'SCALAR' });
    };
    meshes[index] = { name: m.name, primitives: [{ attributes, indices: triangles(indices), material: p.material }] };
    if (process.env.AFAR && !skin) {
      const looks = new Float32Array(used * 6);
      const paint = src.COLOR_0 ? move(src.COLOR_0.data, 4) : null;
      for (let v = 0; v < used; v++) for (let k = 0; k < 3; k++) {
        looks[v * 6 + k] = normal[v * 3 + k];
        looks[v * 6 + 3 + k] = paint ? Math.sqrt(paint[v * 4 + k] / 65535) : 1;
      }
      const [light] = MeshoptSimplifier.simplifyWithAttributes(indices, place, 3, looks, 6, [0.06, 0.06, 0.06, 0.3, 0.3, 0.3], null, 0, AFAR, ['ErrorAbsolute', 'Prune']);
      if (light.length) afar.push({ attributes, indices: triangles(light), material: p.material });
      count.near += indices.length / 3;
      count.far += light.length / 3;
    }
    if (m.name === 'body') {
      const [light] = MeshoptSimplifier.simplify(indices, place, 3, Math.round((indices.length * FAR) / 3) * 3, 0.05, []);
      // The same vertices in a shorter list: nothing else to download.
      extra.push({ name: 'body_far', primitives: [{ attributes, indices: triangles(light), material: p.material }] });
      console.log(`  body ${indices.length / 3} triangles, far ${light.length / 3}`);
    }
  }
  g.meshes = [...meshes, ...extra];
  if (afar.length) {
    g.meshes.push({ name: 'from-afar', primitives: afar });
    g.nodes.push({ name: 'from-afar', mesh: g.meshes.length - 1, scale: [scale, scale, scale] });
    g.scenes[0].nodes.push(g.nodes.length - 1);
    console.log(`  ${count.near} triangles, from afar ${count.far}`);
  }
  for (const [i, e] of extra.entries()) {
    g.nodes.push({ name: e.name, skin: 0, mesh: meshes.length + i });
    g.scenes[0].nodes.push(g.nodes.length - 1);
  }
  for (const im of g.images ?? []) {
    const v = g.bufferViews[im.bufferView];
    const bytes = bin.subarray(v.byteOffset, v.byteOffset + v.byteLength);
    views.push({ buffer: 0, byteOffset: push(bytes), byteLength: bytes.length });
    im.bufferView = views.length - 1;
  }
  if (at & 3) push(new Uint8Array(-at & 3));
  g.accessors = accessors;
  g.bufferViews = views;
  g.buffers = [{ byteLength: at }, { byteLength: loose, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  g.extensionsUsed = [...new Set([...(g.extensionsUsed ?? []), 'EXT_meshopt_compression', 'KHR_mesh_quantization'])];
  g.extensionsRequired = [...new Set([...(g.extensionsRequired ?? []), 'EXT_meshopt_compression', 'KHR_mesh_quantization'])];
  let json = Buffer.from(JSON.stringify(g));
  json = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)]);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  const body = Buffer.concat(chunks);
  head.writeUInt32LE(28 + json.length + body.length, 8);
  head.writeUInt32LE(json.length, 12);
  head.write('JSON', 16);
  const mid = Buffer.alloc(8);
  mid.writeUInt32LE(body.length, 0);
  mid.write('BIN\0', 4);
  const all = Buffer.concat([head, json, mid, body]);
  writeFileSync(join(out, basename(file)), all);
  return all.length;
}

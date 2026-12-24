// Compresses the animals for the game: small numbers, EXT_meshopt_compression, and a shorter list of triangles for when they are far.
//   node scripts/creatures/pack.mjs out/neko.glb [more.glb ...]        OUT=<folder> to write elsewhere
// Writes apps/web/public/assets/towncoded-3d-v1/creature/<name>.glb
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const FAR = 0.2, MOST = Number(process.env.MOST ?? 12500);
// Alone in their room and as tall as it: a little more.
const LORDS = /heike|gasha|orochi|octopus|rider|fujin/;
/** A picture larger than this is written again, a little lighter. */
const HEAVY = 105 * 1024;
const out = process.env.OUT ?? join(dirname(fileURLToPath(import.meta.url)), '../../apps/web/public/assets/towncoded-3d-v1/creature');
const ARRAYS = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
mkdirSync(out, { recursive: true });
for (const file of process.argv.slice(2)) await pack(file);

async function pack(file) {
  const raw = readFileSync(file);
  const size = raw.readUInt32LE(12);
  const g = JSON.parse(raw.subarray(20, 20 + size).toString());
  const bin = raw.subarray(28 + size);
  const read = (i) => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], Kind = ARRAYS[a.componentType];
    const from = bin.byteOffset + v.byteOffset;
    return new Kind(bin.buffer.slice(from, from + a.count * WIDTH[a.type] * Kind.BYTES_PER_ELEMENT));
  };
  const chunks = [], views = [], accessors = [];
  let at = 0, loose = 0;
  const push = (bytes) => {
    const pad = -at & 3;
    if (pad) chunks.push(Buffer.alloc(pad));
    at += pad;
    const start = at;
    chunks.push(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    at += bytes.byteLength;
    return start;
  };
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

  const p = g.meshes[0].primitives[0];
  const src = Object.fromEntries(Object.entries(p.attributes).map(([k, i]) => [k, { data: read(i), wide: WIDTH[g.accessors[i].type] }]));
  let scale = 0;
  for (const v of src.POSITION.data) scale = Math.max(scale, Math.abs(v));
  scale *= 1.0001;
  // One size for all: the matrices of the skin undo it, because the place of a skinned mesh is ignored.
  const inverse = read(g.skins[0].inverseBindMatrices);
  for (let i = 0; i < inverse.length; i++) if (i % 16 < 12) inverse[i] *= scale;
  views.push({ buffer: 0, byteOffset: push(inverse), byteLength: inverse.byteLength });
  g.skins[0].inverseBindMatrices = accessor({ bufferView: 0, componentType: 5126, count: inverse.length / 16, type: 'MAT4' });

  let indices = new Uint32Array(read(p.indices));
  // A large one has more triangles than anybody can see: the flattest ones go, the picture and its relief keep the detail.
  const most = LORDS.test(basename(file)) ? 16_000 : MOST;
  if (indices.length / 3 > most) {
    // Eyes, signs and blades are coloured at their corners: a corner of another colour is worth as much as an edge.
    const paint = src.COLOR_0, all = new Float32Array(src.POSITION.data.length * 2);
    const top = paint.data instanceof Uint16Array ? 65535 : paint.data instanceof Uint8Array ? 255 : 1;
    for (let v = 0; v < all.length / 6; v++) {
      all.set(src.NORMAL.data.subarray(v * 3, v * 3 + 3), v * 6);
      for (let k = 0; k < 3; k++) all[v * 6 + 3 + k] = paint.data[v * paint.wide + k] / top;
    }
    indices = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(indices), src.POSITION.data, 3, all, 6, [.35, .35, .35, 1.2, 1.2, 1.2], null, most * 3, .012, [])[0];
  }
  const [remap, used] = MeshoptEncoder.reorderMesh(indices, true, true);
  const move = ({ data, wide }) => {
    const r = new data.constructor(used * wide);
    for (let v = 0; v < remap.length; v++) if (remap[v] !== 0xffffffff) r.set(data.subarray(v * wide, v * wide + wide), remap[v] * wide);
    return r;
  };
  const attributes = {};
  const place = move(src.POSITION);
  const pos = new Int16Array(used * 4), lo = [1, 1, 1], hi = [-1, -1, -1];
  for (let v = 0; v < used; v++) for (let k = 0; k < 3; k++) {
    const q = Math.round((place[v * 3 + k] / scale) * 32767);
    pos[v * 4 + k] = q;
    lo[k] = Math.min(lo[k], q);
    hi[k] = Math.max(hi[k], q);
  }
  attributes.POSITION = accessor({ bufferView: squeeze(pos, used, 8, 'ATTRIBUTES'), componentType: 5122, normalized: true, count: used, type: 'VEC3', min: lo, max: hi });
  const normal = move(src.NORMAL), four = new Float32Array(used * 4);
  for (let v = 0; v < used; v++) four.set(normal.subarray(v * 3, v * 3 + 3), v * 4);
  attributes.NORMAL = accessor({ bufferView: squeeze(MeshoptEncoder.encodeFilterOct(four, used, 4, 8), used, 4, 'ATTRIBUTES', 'OCTAHEDRAL'), componentType: 5120, normalized: true, count: used, type: 'VEC3' });
  for (const [k, code, bytes] of [['JOINTS_0', 5121, 4], ['WEIGHTS_0', 5121, 4], ['COLOR_0', 5123, 8], ['_FX', 5121, 4]])
    attributes[k] = accessor({ bufferView: squeeze(move(src[k]), used, bytes, 'ATTRIBUTES'), componentType: code, ...(k === 'JOINTS_0' ? {} : { normalized: true }), count: used, type: 'VEC4' });
  const uv = Uint16Array.from(move(src.TEXCOORD_0), (v) => Math.round(Math.min(1, Math.max(0, v)) * 65535));
  attributes.TEXCOORD_0 = accessor({ bufferView: squeeze(uv, used, 4, 'ATTRIBUTES'), componentType: 5123, normalized: true, count: used, type: 'VEC2' });
  const triangles = (list) => {
    const a = Uint16Array.from(list);
    return accessor({ bufferView: squeeze(a, a.length, 2, 'TRIANGLES'), componentType: 5123, count: a.length, type: 'SCALAR' });
  };
  if (used > 65535) throw new Error(`${file}: too many points`);
  const [far] = MeshoptSimplifier.simplify(indices, place, 3, Math.round((indices.length * FAR) / 3) * 3, 0.05, []);
  const mesh = (name, list) => ({ name, primitives: [{ attributes, indices: triangles(list), material: 0 }] });
  // The same vertices in a shorter list: nothing else to download.
  g.meshes = [mesh('skin', indices), mesh('far', far)];
  g.nodes.push({ name: 'far', skin: 0, mesh: 1 });
  g.scenes[0].nodes.push(g.nodes.length - 1);
  // Tongues of living fire (`fire()` in beast.py) ask for a paint of their own: see `FIRE` in creature.ts.
  const fx = src._FX.data;
  for (let v = 0; v < fx.length; v += 4) if (fx[v] > 63 && fx[v] < 191 && fx[v + 1] === 255 && fx[v + 2] > 200 && fx[v + 3] > 4) { g.materials[0].extras = { fire: true }; break; }
  for (const im of g.images) {
    const v = g.bufferViews[im.bufferView];
    let bytes = bin.subarray(v.byteOffset, v.byteOffset + v.byteLength);
    if (bytes.length > HEAVY) bytes = await sharp(bytes).webp({ quality: bytes.length > 165 * 1024 ? 63 : 71, alphaQuality: 60, exact: true, effort: 6 }).toBuffer();
    views.push({ buffer: 0, byteOffset: push(bytes), byteLength: bytes.length });
    im.bufferView = views.length - 1;
  }
  if (at & 3) push(new Uint8Array(-at & 3));
  g.accessors = accessors;
  g.bufferViews = views;
  g.buffers = [{ byteLength: at }, { byteLength: loose, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  g.extensionsUsed = ['EXT_texture_webp', 'EXT_meshopt_compression', 'KHR_mesh_quantization'];
  g.extensionsRequired = [...g.extensionsUsed];
  let json = Buffer.from(JSON.stringify(g));
  json = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)]);
  const body = Buffer.concat(chunks);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + json.length + body.length, 8);
  head.writeUInt32LE(json.length, 12);
  head.write('JSON', 16);
  mid.writeUInt32LE(body.length, 0);
  mid.write('BIN\0', 4);
  writeFileSync(join(out, basename(file)), Buffer.concat([head, json, mid, body]));
  console.log(`${basename(file)}: ${Math.round((28 + json.length + body.length) / 1024)} KB, ${indices.length / 3} triangles, far ${far.length / 3}`);
}

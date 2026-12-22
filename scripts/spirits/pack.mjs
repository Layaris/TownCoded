// Compresses the parts of the spirits for the game: small numbers and EXT_meshopt_compression.
//   node scripts/spirits/pack.mjs out/*.glb        writes apps/web/public/assets/towncoded-3d-v1/spiriti/<name>.glb
// Each mesh gets two lighter copies for who is far away (and for the shadows): other triangles on the same vertices.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const out = process.env.OUT ?? join(dirname(fileURLToPath(import.meta.url)), '../../apps/web/public/assets/towncoded-3d-v1/spiriti');
const ARRAYS = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
/** How many of the triangles stay, and how far the shape may move (of its size). */
const LIGHTER = [[0.30, 0.02], [0.10, 0.06]];
mkdirSync(out, { recursive: true });
let all = 0;
for (const file of process.argv.slice(2)) {
  const raw = readFileSync(file);
  const size = raw.readUInt32LE(12);
  const g = JSON.parse(raw.subarray(20, 20 + size).toString());
  const bin = raw.subarray(28 + size);
  const read = (i) => {
    const a = g.accessors[i];
    const v = g.bufferViews[a.bufferView];
    const start = v.byteOffset, n = a.count * WIDTH[a.type] * ARRAYS[a.componentType].BYTES_PER_ELEMENT;
    const copy = new Uint8Array(bin.subarray(start, start + n));
    return new ARRAYS[a.componentType](copy.buffer);
  };
  const chunks = [], views = [], accessors = [];
  let at = 0, loose = 0;
  const squeeze = (data, count, stride, mode, filter) => {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const packed = mode === 'TRIANGLES' ? MeshoptEncoder.encodeIndexBuffer(bytes, count, stride) : MeshoptEncoder.encodeVertexBuffer(bytes, count, stride);
    const pad = -at & 3;
    if (pad) chunks.push(Buffer.alloc(pad));
    at += pad;
    loose = (loose + 3) & ~3;
    views.push({ buffer: 1, byteOffset: loose, byteLength: count * stride, ...(mode === 'TRIANGLES' ? { target: 34963 } : { byteStride: stride, target: 34962 }),
      extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: at, byteLength: packed.length, byteStride: stride, count, mode, ...(filter ? { filter } : {}) } } });
    chunks.push(Buffer.from(packed));
    at += packed.length;
    loose += count * stride;
    return views.length - 1;
  };
  const accessor = (a) => accessors.push(a) - 1;
  const extra = [];
  g.meshes = g.meshes.map((m) => {
    const p = m.primitives[0];
    const src = Object.fromEntries(Object.entries(p.attributes).map(([k, i]) => [k, { data: read(i), wide: WIDTH[g.accessors[i].type] }]));
    const indices = new Uint32Array(read(p.indices));
    const [remap, used] = MeshoptEncoder.reorderMesh(indices, true, true);
    const move = ({ data, wide }) => {
      const r = new data.constructor(used * wide);
      for (let v = 0; v < remap.length; v++) if (remap[v] !== 0xffffffff) r.set(data.subarray(v * wide, v * wide + wide), remap[v] * wide);
      return r;
    };
    const attributes = {};
    // Places in steps of a tenth of a millimetre: the game divides by 8192 (spiritParts.ts).
    const place = move(src.POSITION);
    const pos = new Int16Array(used * 4), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let v = 0; v < used; v++) for (let k = 0; k < 3; k++) {
      const q = Math.round(place[v * 3 + k] * 8192);
      pos[v * 4 + k] = q;
      lo[k] = Math.min(lo[k], q);
      hi[k] = Math.max(hi[k], q);
    }
    attributes.POSITION = accessor({ bufferView: squeeze(pos, used, 8, 'ATTRIBUTES'), componentType: 5122, count: used, type: 'VEC3', min: lo, max: hi });
    const normal = move(src.NORMAL), four = new Float32Array(used * 4);
    for (let v = 0; v < used; v++) four.set(normal.subarray(v * 3, v * 3 + 3), v * 4);
    attributes.NORMAL = accessor({ bufferView: squeeze(MeshoptEncoder.encodeFilterOct(four, used, 4, 8), used, 4, 'ATTRIBUTES', 'OCTAHEDRAL'), componentType: 5120, normalized: true, count: used, type: 'VEC3' });
    for (const [k, code] of [['JOINTS_0', 5121], ['WEIGHTS_0', 5121]]) attributes[k] = accessor({ bufferView: squeeze(move(src[k]), used, 4, 'ATTRIBUTES'), componentType: code, ...(k === 'JOINTS_0' ? {} : { normalized: true }), count: used, type: 'VEC4' });
    attributes.COLOR_0 = accessor({ bufferView: squeeze(move(src.COLOR_0), used, 8, 'ATTRIBUTES'), componentType: 5123, normalized: true, count: used, type: 'VEC4' });
    const flow = Int16Array.from(move(src._FLOW), (v) => Math.max(-32768, Math.min(32767, Math.round(v * 512))));
    attributes._FLOW = accessor({ bufferView: squeeze(flow, used, 8, 'ATTRIBUTES'), componentType: 5122, count: used, type: 'VEC4' });
    const mesh = (from, more) => {
      const list = Uint16Array.from(from);
      return { name: m.name, ...more, primitives: [{ attributes, material: p.material, indices: accessor({ bufferView: squeeze(list, list.length, 2, 'TRIANGLES'), componentType: 5123, count: list.length, type: 'SCALAR' }) }] };
    };
    LIGHTER.forEach(([part, error], i) => {
      // Hair brings its own: a lock loses joints, never its place.
      const own = m.extras?.far && Uint32Array.from(read(m.extras.far[i]), (v) => remap[v]);
      const [far] = own ? [own] : MeshoptSimplifier.simplify(indices, place, 3, Math.round((indices.length * part) / 3) * 3, error, ['Prune']);
      extra.push(mesh(far, { extras: { far: i + 1 } }));
    });
    return mesh(indices);
  });
  for (const m of extra) {
    g.scenes[0].nodes.push(g.nodes.push({ name: m.name, mesh: g.meshes.push(m) - 1 }) - 1);
  }
  if (at & 3) { const pad = -at & 3; chunks.push(Buffer.alloc(pad)); at += pad; }
  Object.assign(g, { accessors, bufferViews: views, buffers: [{ byteLength: at }, { byteLength: loose, extensions: { EXT_meshopt_compression: { fallback: true } } }] });
  g.extensionsUsed = g.extensionsRequired = ['EXT_meshopt_compression', 'KHR_mesh_quantization'];
  for (const k of ['images', 'textures', 'samplers']) delete g[k];
  let json = Buffer.from(JSON.stringify(g));
  json = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8), body = Buffer.concat(chunks);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + json.length + body.length, 8);
  head.writeUInt32LE(json.length, 12);
  head.write('JSON', 16);
  mid.writeUInt32LE(body.length, 0);
  mid.write('BIN\0', 4);
  const done = Buffer.concat([head, json, mid, body]);
  writeFileSync(join(out, basename(file)), done);
  all += done.length;
  console.log(`${basename(file)}: ${Math.round(done.length / 1024)} KB, ${[0, 1, 2].map((k) => g.meshes.filter((m) => (m.extras?.far ?? 0) === k).reduce((n, m) => n + accessors[m.primitives[0].indices].count / 3, 0)).join(' / ')} triangles`);
}
console.log(`all: ${Math.round(all / 1024)} KB`);

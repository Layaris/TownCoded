// Compresses what the scripts of this folder made: small numbers and EXT_meshopt_compression.
//   node scripts/homes/pack.mjs out/home_2.glb=catalogo/home_2-v3 [out/futon.glb=interni/futon-v2 ...]
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptEncoder } from 'meshoptimizer';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../apps/web/public/assets/towncoded-3d-v1');
const ARRAYS = { 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC3: 3, VEC4: 4 };
await MeshoptEncoder.ready;
for (const job of process.argv.slice(2)) {
  const [file, name] = job.split('=');
  console.log(`${name}: ${Math.round(pack(file, join(root, `${name}.glb`)) / 1024)} KB`);
}

function pack(file, to) {
  const raw = readFileSync(file);
  const size = raw.readUInt32LE(12);
  const g = JSON.parse(raw.subarray(20, 20 + size).toString());
  const bin = raw.subarray(28 + size);
  const read = (i) => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], Kind = ARRAYS[a.componentType];
    const bytes = bin.subarray(v.byteOffset, v.byteOffset + a.count * WIDTH[a.type] * Kind.BYTES_PER_ELEMENT);
    return new Kind(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  };
  const chunks = [], views = [], accessors = [];
  let at = 0, loose = 0;
  const push = (bytes) => {
    const pad = -at & 3;
    if (pad) chunks.push(Buffer.alloc(pad));
    chunks.push(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    at += pad + bytes.byteLength;
    return at - bytes.byteLength;
  };
  /** Compressed view: the plain copy lives in a second, empty buffer, as the extension asks. */
  const squeeze = (data, count, stride, mode, filter) => {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength), list = mode === 'TRIANGLES';
    const packed = list ? MeshoptEncoder.encodeIndexBuffer(bytes, count, stride) : MeshoptEncoder.encodeVertexBuffer(bytes, count, stride);
    loose = (loose + 3) & ~3;
    views.push({ buffer: 1, byteOffset: loose, byteLength: count * stride, ...(list ? { target: 34963 } : { byteStride: stride, target: 34962 }),
      extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: push(packed), byteLength: packed.length, byteStride: stride, count, mode, ...(filter ? { filter } : {}) } } });
    loose += count * stride;
    return views.length - 1;
  };
  const accessor = (a) => accessors.push(a) - 1;
  let reach = 0;
  for (const m of g.meshes) for (const v of read(m.primitives[0].attributes.POSITION)) reach = Math.max(reach, Math.abs(v));
  const scale = reach * 1.0001;
  for (const n of g.nodes) n.scale = [scale, scale, scale];
  for (const m of g.meshes) {
    const p = m.primitives[0], indices = read(p.indices);
    const [remap, used] = MeshoptEncoder.reorderMesh(indices, true, true);
    const move = (i) => {
      const a = read(i), wide = WIDTH[g.accessors[i].type], r = new a.constructor(used * wide);
      for (let v = 0; v < remap.length; v++) if (remap[v] !== 0xffffffff) r.set(a.subarray(v * wide, v * wide + wide), remap[v] * wide);
      return r;
    };
    const place = move(p.attributes.POSITION), normal = move(p.attributes.NORMAL), four = new Float32Array(used * 4), pos = new Int16Array(used * 4);
    const min = [32767, 32767, 32767], max = [-32767, -32767, -32767];
    for (let v = 0; v < used; v++) for (let k = 0; k < 3; k++) {
      const q = pos[v * 4 + k] = Math.round((place[v * 3 + k] / scale) * 32767);
      min[k] = Math.min(min[k], q); max[k] = Math.max(max[k], q);
      four[v * 4 + k] = normal[v * 3 + k];
    }
    // Eight steps of colour are plenty in the last bits: it packs better.
    const paint = Uint16Array.from(move(p.attributes.COLOR_0), (v) => Math.min(65535, (v + 32) & ~63));
    p.attributes = {
      POSITION: accessor({ bufferView: squeeze(pos, used, 8, 'ATTRIBUTES'), componentType: 5122, normalized: true, count: used, type: 'VEC3', min, max }),
      NORMAL: accessor({ bufferView: squeeze(MeshoptEncoder.encodeFilterOct(four, used, 4, 8), used, 4, 'ATTRIBUTES', 'OCTAHEDRAL'), componentType: 5120, normalized: true, count: used, type: 'VEC3' }),
      COLOR_0: accessor({ bufferView: squeeze(paint, used, 8, 'ATTRIBUTES'), componentType: 5123, normalized: true, count: used, type: 'VEC4' }),
      _GRAIN: accessor({ bufferView: squeeze(move(p.attributes._GRAIN), used, 8, 'ATTRIBUTES'), componentType: 5122, count: used, type: 'VEC4' }),
    };
    const wide = used > 65535 ? Uint32Array : Uint16Array, list = wide.from(indices);
    p.indices = accessor({ bufferView: squeeze(list, list.length, list.BYTES_PER_ELEMENT, 'TRIANGLES'), componentType: used > 65535 ? 5125 : 5123, count: list.length, type: 'SCALAR' });
  }
  if (at & 3) push(new Uint8Array(-at & 3));
  g.accessors = accessors;
  g.bufferViews = views;
  g.buffers = [{ byteLength: at }, { byteLength: loose, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  g.extensionsUsed = g.extensionsRequired = ['EXT_meshopt_compression', 'KHR_mesh_quantization'];
  let json = Buffer.from(JSON.stringify(g));
  json = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8), body = Buffer.concat(chunks);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + body.length, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16);
  mid.writeUInt32LE(body.length, 0); mid.write('BIN\0', 4);
  const all = Buffer.concat([head, json, mid, body]);
  writeFileSync(to, all);
  return all.length;
}

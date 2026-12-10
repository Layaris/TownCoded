import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { MeshRequest, MeshResponse } from './mesh-worker';
import { MeshoptDecoder } from './meshopt-reference';

type Decode = typeof MeshoptDecoder.decodeGltfBufferAsync;
type Pending = { resolve: (asset: Uint8Array) => void; reject: (error: unknown) => void; local: () => Promise<Uint8Array> };

const pending = new Map<number, Pending>();
let worker: Worker | null | undefined;
let sequence = 0;

function decoderWorker() {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./mesh-worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<MeshResponse>) => {
      const call = pending.get(data.id);
      if (!call) return;
      pending.delete(data.id);
      if ('error' in data) call.reject(new Error(data.error));
      else call.resolve(data.data);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      worker?.terminate();
      worker = null;
      const interrupted = [...pending.values()];
      pending.clear();
      for (const call of interrupted) void Promise.resolve().then(call.local).then(call.resolve, call.reject);
    };
  } catch {
    worker = null;
  }
  return worker;
}

const decode: Decode = (count, stride, source, mode, filter) => {
  const local = () => MeshoptDecoder.decodeGltfBufferAsync(count, stride, source, mode, filter);
  const decoder = decoderWorker();
  if (!decoder) return Promise.resolve().then(local);
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const copy = new Uint8Array(source);
    const task: MeshRequest = { id, count, stride, source: copy, mode, filter };
    pending.set(id, { resolve, reject, local });
    try {
      decoder.postMessage(task, [copy.buffer]);
    } catch {
      pending.delete(id);
      void Promise.resolve().then(local).then(resolve, reject);
    }
  });
};

// Decode on the local worker with a plain JavaScript fallback. Neither path needs
// WebAssembly or a change to the site's script policy.
const decoder = { ...MeshoptDecoder, useWorkers: decoderWorker, decodeGltfBufferAsync: decode };

export const enableMeshopt = (loader: GLTFLoader) => loader.setMeshoptDecoder(decoder);

import { MeshoptDecoder } from './meshopt-reference';

export interface MeshRequest {
  id: number;
  count: number;
  stride: number;
  source: Uint8Array;
  mode: string;
  filter?: string;
}

export type MeshResponse = { id: number; data: Uint8Array } | { id: number; error: string };

const worker = globalThis as unknown as {
  onmessage: (message: MessageEvent<MeshRequest>) => void;
  postMessage: (response: MeshResponse, transfer?: Transferable[]) => void;
};
worker.onmessage = ({ data: { id, count, stride, source, mode, filter } }) => {
  try {
    const data = new Uint8Array(count * stride);
    MeshoptDecoder.decodeGltfBuffer(data, count, stride, source, mode, filter);
    worker.postMessage({ id, data }, [data.buffer]);
  } catch (error) {
    worker.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};

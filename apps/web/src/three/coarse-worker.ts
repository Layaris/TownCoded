import { copiesBelow, type Making, type RawShape } from './coarse';

export interface CoarseTask { id: number; shape: RawShape; making: Making; finest: number }
export interface CoarseReply { id: number; made: { shape: RawShape; cell: number }[]; next: number }

const worker = globalThis as unknown as {
  onmessage: (message: MessageEvent<CoarseTask>) => void;
  postMessage: (response: CoarseReply, transfer: Transferable[]) => void;
};
worker.onmessage = ({ data: { id, shape, making, finest } }) => {
  let reply: CoarseReply;
  // A model that cannot be made smaller stays as it is.
  try { reply = { id, ...copiesBelow(shape, making, finest) }; } catch { reply = { id, made: [], next: 0 }; }
  const buffers = reply.made.flatMap(({ shape: { parts, index } }) => [...Object.values(parts).map((p) => p.array.buffer), ...(index ? [index.buffer] : [])]);
  worker.postMessage(reply, buffers as ArrayBuffer[]);
};

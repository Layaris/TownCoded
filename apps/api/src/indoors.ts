import type { IndoorsMessage, WorldSnapshot } from '@towncoded/shared';

/** Who steers a walking socket. Kept in the attachment of the socket: it ends with it and is never stored. */
export interface Walker {
  handle: string;
  name: string;
  island: number;
  owner: number;
  /** The home this spirit is walking in; missing on the island. */
  home?: string;
}

export const walkerOf = (ws: WebSocket) => ws.deserializeAttachment() as Walker | null;
/** On the island, where duels and games happen. */
export const outside = (ws: WebSocket) => {
  const w = walkerOf(ws);
  return !!w && !w.home;
};
export const indoors = (w: Walker, at?: IndoorsMessage['at']): string =>
  JSON.stringify({ type: 'indoors', handle: w.handle, home: w.home ?? null, ...(at ? { at } : {}) } satisfies IndoorsMessage);

/** Only homes that stand on the island of the walker have a door. */
export const isHome = (world: WorldSnapshot, handle: string) => {
  const tag = world.agents.find((a) => a.handle === handle && a.status !== 'visitor')?.ownerTag;
  return tag != null && world.plots.some((p) => p.ownerTag === tag);
};

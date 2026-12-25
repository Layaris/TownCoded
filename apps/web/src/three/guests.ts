import { useSyncExternalStore } from 'react';
import type { AgentView, ArenaBody, GuestsMessage, Look } from '@towncoded/shared';

/** A spirit nobody keeps the books of: only what is needed to draw it. */
export const spirit = (handle: string, name: string, look: Look, over: Partial<AgentView>): AgentView => ({
  handle, name, look, model: 'claude', level: 4, tasks: 0, hours: 0, ki: 0, founderNo: null, archetype: 'saver', trade: null, workshop: null,
  outfit: null, head: null, accessory: null, status: 'home', since: 0, island: 0, plot: null, ownerTag: handle, emote: null, emoteUntil: 0,
  glowUntil: 0, cheers: 0, clan: null, badges: 0, stars: 0, streak: 0, visit: null, ais: [{ label: null, model: 'claude', working: over.status === 'working', minutes: 900 }], ...over,
});

/**
 * Who walks on this island without living on it: guests without an account, and players who came for the free duels. The world tells the pages who
 * they are on their live line, never in the snapshot. Kept outside React like the walkers, that say where each one is.
 */
const bodies = new Map<string, { view: AgentView; guest: boolean }>();
/** The one steered from this page: it stays when the line drops. */
let own: string | null = null;
let list: AgentView[] = [];
const watchers = new Set<() => void>();
const changed = () => {
  list = [...bodies.values()].map((b) => b.view);
  watchers.forEach((f) => f());
};
const put = (b: ArenaBody) => void bodies.set(b.handle, { view: spirit(b.handle, b.name, b.look, { ...b.worn, status: 'visitor' }), guest: b.guest });

export function hearGuests(m: GuestsMessage) {
  if (m.type === 'guests') {
    for (const h of [...bodies.keys()]) if (h !== own) bodies.delete(h);
    m.all.forEach(put);
  } else if (m.type === 'guest') put(m.body);
  else if (m.handle !== own) bodies.delete(m.handle);
  changed();
}
export function setOwnGuest(b: ArenaBody | null) {
  if (own && own !== b?.handle) bodies.delete(own);
  own = b?.handle ?? null;
  if (b) put(b);
  changed();
}
export const forgetGuests = () => hearGuests({ type: 'guests', all: [] });
export const isGuest = (handle: string) => !!bodies.get(handle)?.guest;
export const useGuests = () => useSyncExternalStore((f) => (watchers.add(f), () => void watchers.delete(f)), () => list);

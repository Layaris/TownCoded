import { useSyncExternalStore } from 'react';
import { homeWord, type IndoorsMessage, type StrollStep } from '@towncoded/shared';
import { WALK_TIMEOUT, dropWalker, putWalker, walkFrom, walkers, type Walk } from './walkers';
import { sayWord } from './fights';

/**
 * Who walks inside which home. The `walkers` everything else reads (duels, games, throws, sounds, the characters) hold
 * only the spirits that are where this page's spirit is: the others wait here, with their last position, until this
 * page goes where they are or they come out.
 */
interface Away {
  home: string | null;
  walk: Walk | null;
  seen: number;
}
/** Everybody indoors, and, while this page is indoors, whoever walks outside. */
const away = new Map<string, Away>();
let here: { me: string; home: string; body: Walk; before: Walk | undefined; quiet: boolean } | null = null;
let names = '';
const watchers = new Set<() => void>();

function changed() {
  const now = [...[...away].filter(([, a]) => a.home).map(([h]) => h), ...(here ? [here.me] : [])].sort().join(',');
  if (now === names) return;
  names = now;
  watchers.forEach((f) => f());
}
/** Everybody inside some home, joined by commas: the island does not draw them. */
export const useIndoors = () => useSyncExternalStore((f) => (watchers.add(f), () => void watchers.delete(f)), () => names);
export const homeOf = (handle: string): string | null => (here?.me === handle ? here.home : away.get(handle)?.home ?? null);

/** Puts one heard spirit where it belongs: among the walkers when it is where this page is. */
function settle(handle: string, home: string | null, at: StrollStep | null) {
  if (here?.me === handle || walkers.get(handle)?.local) return;
  const mine = here?.home ?? null;
  const known = away.get(handle);
  // Through a door: the last position belongs to the other side of it.
  const moved = (known?.home ?? null) !== home;
  const together = home === mine;
  const walk = at ? walkFrom(at) : moved ? null : known?.walk ?? null;
  if (together && walk) putWalker(handle, walk);
  else if (!together || moved) dropWalker(handle);
  if (home || mine) away.set(handle, { home, walk, seen: Date.now() });
  else away.delete(handle);
  changed();
}

export function hearIndoors(m: IndoorsMessage) {
  // Somebody comes in: say again where this spirit stands, so it is seen at once.
  if (here && m.handle !== here.me && m.home === here.home && away.get(m.handle)?.home !== m.home) greet = true;
  settle(m.handle, m.home, m.at ?? null);
}
/** A position on the island, or the end of a walk wherever it was. */
export function hearWalk(handle: string, at: StrollStep | null) {
  if (at) return settle(handle, null, at);
  away.delete(handle);
  if (!walkers.get(handle)?.local) dropWalker(handle);
  changed();
}
export function forgetIndoors(all = true) {
  for (const [handle, a] of away) if (all || Date.now() - a.seen > WALK_TIMEOUT) away.delete(handle);
  changed();
}

let greet = false;
/** True once after somebody came in. */
export const greeted = () => greet && !(greet = false);

/** The spirit of this page goes through the door: its body from now on is the one in the rooms. `quiet`: the server knows already (the pagoda). */
export function enterHome(me: string, home: string, body: Walk, quiet = false) {
  if (here) leaveHome(me);
  here = { me, home, body, before: walkers.get(me), quiet };
  if (!quiet) sayWord(homeWord(home));
  move(null, home);
  putWalker(me, body);
  changed();
}
export function leaveHome(me: string) {
  if (here?.me !== me) return;
  const { home, body, before, quiet } = here;
  here = null;
  if (!quiet) sayWord(homeWord(null));
  // Gone meanwhile: the walk itself is over.
  if (walkers.get(me) === body) {
    if (before) putWalker(me, before);
    else dropWalker(me);
  }
  move(home, null);
  changed();
}
/** The walkers of the place left behind wait in `away`, those of the new one come out. */
function move(from: string | null, to: string | null) {
  for (const [handle, w] of [...walkers])
    if (!w.local) {
      away.set(handle, { home: from, walk: w, seen: Date.now() });
      dropWalker(handle);
    }
  for (const [handle, a] of [...away]) {
    if (a.home !== to) continue;
    if (a.walk) putWalker(handle, a.walk);
    if (!to) away.delete(handle);
  }
}
/** For a socket that has just opened: where this spirit is. Null on the island, where every socket starts. */
export const whereabouts = () => (here && !here.quiet ? homeWord(here.home) : null);

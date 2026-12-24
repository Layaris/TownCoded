// Development-only page (not part of the production build): the monsters of the dungeons to come fight against players made of numbers, by the real rules.
//   /foes-play.html?foes=shark,jelly,jelly&party=2&skill=great&seed=5   &floor=1 (the room)   &boss=tengu (whose room, for the lords)
//   &clock=stop : window.draw(seconds) draws one instant. Used by scripts/creatures/play.mjs
import { createRoot } from 'react-dom/client';
import { FIGHT_STYLES, HEROES, RULES, YOKAI, abyssFloor, lordArrives, type AbyssEvent, type AbyssRun, type AbyssView, type FoeKind, type HeroView, type NextLord } from '@towncoded/shared';
import { SKILLS, descending } from '../../../api/test/engine/abyssBot';
import { AbyssScene } from '../three/AbyssScene';
import { hearAbyss, usePit } from '../three/abyss';
import { preloadFoes } from '../three/PitFoes';
import { walkers } from '../three/walkers';
import { newSteering, turn } from '../three/walkGround';
import { ME, trialWorld } from '../pages/trialWorld';

const query = new URLSearchParams(location.search), number = (key: string, or: number) => Number(query.get(key) ?? or);
const kinds = (query.get('foes') ?? 'jelly,jelly').split(',') as FoeKind[], lord = kinds.find((k): k is NextLord => k in RULES.abyss.next.lords);
const HOME: Record<NextLord, string> = { heike: 'umibozu', gasha: 'nurikabe', orochi: 'tengu' };
const floor = number('floor', lord ? 6 : 1), wanted = query.get('boss') ?? (lord ? HOME[lord] : 'kappa');
const week = Array.from({ length: YOKAI.length }, (_, i) => i + number('week', 0)).find((w) => abyssFloor(w, floor - 1).boss === wanted) ?? 0;
preloadFoes(kinds);
const party = Math.min(HEROES - 1, number('party', lord ? 3 : 2));
// `zones=fire:disc,curse:cone:1200`: no monster, only these blows side by side (look, shape, how long they stay).
const zones = query.get('zones')?.split(',').map((z) => z.split(':')) ?? null;
function* waves(r: AbyssRun) {
  while (zones) yield 200;
  if (lord) {
    const f = lordArrives(r, lord);
    while (r.standing().includes(f)) yield 150;
    return;
  }
  // In front of who comes in.
  const { x, z, yaw } = r.map.start, ahead = number('ahead', 6.5);
  kinds.forEach((kind, i) => {
    const side = (i - (kinds.length - 1) / 2) * 2.1;
    r.spawn(kind, x + Math.sin(yaw) * ahead + Math.cos(yaw) * side, z + Math.cos(yaw) * ahead - Math.sin(yaw) * side);
  });
  while (r.standing().length) yield 200;
  yield 4000;
}
const steps = descending(week, party, SKILLS[(query.get('skill') ?? 'great') as 'great'], number('seed', 7), false, floor - 1, false, undefined, { script: waves });

// Whoever watches is out of the fight: the view follows the first player still standing. Its place is the first one, so all the others go up by one.
const ghost: HeroView = { handle: ME, name: '', aura: null, style: 'fists', hp: 0, max: 100, ki: 0, state: 'out', lifts: 0, charm: false, ofuda: [], picked: true };
const LOOKS = ['Hoshi', 'Sora', 'Tanuki'], AURAS = ['aura_golden', 'aura_azure', 'aura_crimson'];
const up = (i: number | null | undefined) => (typeof i === 'number' && i >= 0 && i < HEROES ? i + 1 : i);
const moved = (e: AbyssEvent): AbyssEvent => ({ ...e, ...('who' in e ? { who: up(e.who) } : {}), ...('by' in e ? { by: up(e.by as number) } : {}), ...('like' in e ? { like: up(e.like) } : {}), ...('a' in e ? { a: up(e.a), b: up(e.b) } : {}) }) as AbyssEvent;
const steering = { current: newSteering() };
const blows = (): AbyssEvent[] => zones!.map(([look, form, stay], i) => {
  const { x, z, yaw: y } = map0!, wide = Math.min(zones!.length, 5), side = ((i % 5) - (wide - 1) / 2) * 3.7, ahead = number('off', 2.2) + Math.floor(i / 5) * 5;
  const at = { x: x + Math.sin(y) * ahead + Math.cos(y) * side, z: z + Math.cos(y) * ahead - Math.sin(y) * side };
  const shape = form === 'cone' ? { s: 'cone' as const, ...at, yaw: y, r: 4.4, half: 0.42 } : form === 'line' ? { s: 'line' as const, ...at, yaw: y, long: 4.6, wide: 1.8 } : form === 'wave' ? { s: 'wave' as const, ...at, r: 0.6, speed: 4, max: 6 } : { s: 'disc' as const, x: at.x + Math.sin(y) * 2, z: at.z + Math.cos(y) * 2, r: 1.7 };
  return { k: 'danger', id: 900 + i, by: HEROES + 1, shape, look: look as never, ms: 800, stay: Number(stay ?? 0) };
});
let map0: AbyssRun['map']['start'] | null = null;
let phase = '', yaw = NaN, turnNow = 0;
function step() {
  const o = steps.next();
  if (o.done) return;
  const { run, now, said } = o.value, view = run.view(now);
  const v: AbyssView = { ...view, id: 1, who: [ghost, ...view.who.map((h, i) => ({ ...h, handle: `trial-${LOOKS[i]}`, name: LOOKS[i]!, aura: AURAS[i]!, style: FIGHT_STYLES[i % 2]! }))] };
  if (query.has('log')) for (const e of said) console.log((turnNow / 20).toFixed(2), JSON.stringify(e));
  const p = run.places();
  hearAbyss({ type: 'abyss', me: 0, v, ...(view.phase !== phase ? { foes: run.standing().map((f) => run.about(f)) } : {}) });
  phase = view.phase;
  map0 = run.map.start;
  if (zones && turnNow === 20) hearAbyss({ type: 'abyss_fx', e: blows() });
  if (said.length) hearAbyss({ type: 'abyss_fx', e: said.map(moved) });
  hearAbyss({ type: 'abyss_at', f: p.f, p: p.p.map(([i, ...rest]) => [i + 1, ...rest] as [number, ...number[]]) });
  // Nobody wants to see the body of who watches: under the boards.
  const own = walkers.get(ME);
  if (own) own.y = -15;
  // The eye behind the player, towards who is nearest.
  const me = run.heroes.find((h) => h.state === 'up')?.f, near = me && run.standing().sort((a, b) => Math.hypot(a.f.x - me.x, a.f.z - me.z) - Math.hypot(b.f.x - me.x, b.f.z - me.z))[0];
  const want = me && near ? Math.atan2(me.x - near.f.x, me.z - near.f.z) + number('aside', 0.75) : run.map.start.yaw + Math.PI;
  yaw = Number.isNaN(yaw) ? want : turn(yaw, want, 0.045);
  Object.assign(steering.current, { yaw, pitch: number('pitch', 0.36), distance: number('near', lord ? 11 : 7.5), looked: Infinity });
}
/** Up to this moment of the clock, twenty steps a second. `skip`: seconds of waiting left out at the beginning. */
const skip = number('skip', 3.6);
declare global { interface Window { live?: (ms: number) => void; ready?: boolean } }
for (let i = 0; i < skip * 20; i++) step();
window.live = (ms) => {
  while (turnNow * 50 < ms) {
    turnNow++;
    step();
  }
};
import('@react-three/fiber').then(({ _roots }) => Object.assign(window, { roots: _roots }));
if (query.get('clock') !== 'stop') setInterval(() => window.live!(performance.now()), 25);
const world = trialWorld(0, 'Prova', 'winter' as never);
function Page() {
  const p = usePit();
  return p && <AbyssScene p={p} world={world} handle={ME} steering={steering} lite={query.has('lite')} still onReady={() => (window.ready = true)} />;
}
createRoot(document.getElementById('root')!).render(<Page />);

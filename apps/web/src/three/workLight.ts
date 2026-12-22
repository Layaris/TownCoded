import { RULES, type WorldSnapshot } from '@towncoded/shared';
import { walkers } from './walkers';

/**
 * The AIs change the island: whoever has one at work stands in a pool of light, wherever the spirit is, and the light makes
 * who passes faster for a while. Here is where the lights are; WorkLight.tsx draws them, WalkRig feels them.
 */
export interface Light {
  handle: string;
  x: number;
  z: number;
  r: number;
  /** AIs at work with this spirit. */
  ais: number;
}
export const lights: Light[] = [];
/** Lights the graphics card knows how to draw at once. */
export const MOST = 24;

/** The color of each AI family: its lights in the great tree. */
const COLORS: Record<string, string> = {
  claude: '#ff9350', chatgpt: '#5fe0a8', gemini: '#6fa8ff', copilot: '#b98bff', grok: '#dfe6ff', llama: '#ffd05e', mistral: '#6fdcff', deepseek: '#5f7bff', qwen: '#ff8fc9',
};
export const lightColor = (model: string) => COLORS[model] ?? '#ffe08a';

export const reachOf = (ais: number) => Math.min(RULES.light.max, RULES.light.r + RULES.light.grow * (ais - 1));
/** Share added to the pace by a light of this many AIs. */
export const paceOf = (ais: number) => Math.min(RULES.light.top, RULES.light.pace + RULES.light.more * (ais - 1));

/** Who works here, with the AIs at work: the models as they are, one for each AI. */
export function atWork(world: WorldSnapshot): { handle: string; models: string[] }[] {
  return world.agents
    .filter((a) => a.status === 'working')
    .map((a) => ({ handle: a.handle, models: (a.ais ?? []).filter((k) => k.working).map((k) => k.model) }))
    .map((a) => (a.models.length ? a : { ...a, models: ['other'] }))
    .slice(0, MOST);
}

/** The lights go where their spirits are: at the great tree, or on a walk with their human. */
export function moveLights(at: ReadonlyMap<string, { x: number; z: number }>): void {
  for (const l of lights) {
    const w = walkers.get(l.handle) ?? at.get(l.handle);
    if (w) [l.x, l.z] = [w.x, w.z];
  }
}

/** The best light over this point: how many AIs feed it, or 0. */
export function lightOver(x: number, z: number): number {
  let best = 0;
  for (const l of lights) if (l.ais > best && Math.hypot(l.x - x, l.z - z) < l.r) best = l.ais;
  return best;
}

/** The pace a spirit took from the light, and how long it lasts still. */
export const lit = { left: 0, more: 0 };
/** One frame of a walk. True when a light has just been entered. */
export function warm(x: number, y: number, z: number, dt: number): boolean {
  const ais = y > -0.5 && y < 1.5 ? lightOver(x, z) : 0;
  const before = lit.left;
  lit.left = Math.max(0, lit.left - dt);
  if (!ais) return false;
  // A stronger light counts at once, a weaker one only when the other is over.
  lit.more = before > 0 ? Math.max(lit.more, paceOf(ais)) : paceOf(ais);
  lit.left = RULES.light.seconds;
  return before <= 0;
}

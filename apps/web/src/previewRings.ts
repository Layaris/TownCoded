import { RING_THEMES, RULES, type RingTheme, type WorldSnapshot } from '@towncoded/shared';

/** `?rings=2&ring=volcano,sea`: shows an island with those rings of land. Only on this screen: nothing is sent. */
const query = new URLSearchParams(globalThis.location?.search ?? '');
const asked = query.has('rings') ? Math.min(RULES.ringCosts.length, Math.max(0, Math.floor(Number(query.get('rings')) || 0))) : null;
const themes = (query.get('ring') ?? '').split(',').map((x) => RING_THEMES.find((t) => t === x) ?? null);

export function previewRings(world: WorldSnapshot): WorldSnapshot {
  if (asked == null) return world;
  const ringThemes: (RingTheme | null)[] = Array.from({ length: asked }, (_, i) => themes[i] ?? world.island.ringThemes?.[i] ?? null);
  return { ...world, island: { ...world.island, rings: asked, capacity: RULES.ringPlots[asked], ringThemes } };
}

import { describe, expect, it } from 'vitest';
import { ITEMS } from '@towncoded/shared';
import { AURAS, auraMotes, auraSolid, auraStreams, spiritAura } from '../src/three/SpiritAuraDesigns';
import { ribbonTrails, trailCounts, trailDragon, trailMotif, type TrailId } from '../src/three/SpiritTrailDesigns';

const sound = (g: { attributes: Record<string, { array: ArrayLike<number> }> } | null) => {
  if (!g) return;
  expect(Array.from(g.attributes.position!.array).every(Number.isFinite)).toBe(true);
};

describe('auras and trails', () => {
  it('draws every aura of the shop, each with a shape of its own', () => {
    const sold = ITEMS.filter((i) => i.slot === 'aura').map((i) => i.id);
    expect(sold.filter((id) => !spiritAura(id))).toEqual([]);
    expect(new Set(sold.map((id) => `${AURAS[id as keyof typeof AURAS].veil}:${AURAS[id as keyof typeof AURAS].motes.kind}`)).size).toBe(sold.length);
    for (const id of sold) {
      sound(auraMotes(id));
      sound(auraSolid(id));
    }
    sound(auraStreams());
  });
  it('keeps what is solid behind the back', () => {
    for (const id of Object.keys(AURAS)) {
      const g = auraSolid(id);
      if (!g) continue;
      g.computeBoundingBox();
      expect(g.boundingBox!.max.z).toBeLessThan(-0.15);
    }
  });
  it('draws every trail of the shop', () => {
    for (const { id } of ITEMS.filter((i) => i.slot === 'trail')) {
      if (id === 'trail_dragon') Object.values(trailDragon()).forEach(sound);
      else if (id in trailCounts) sound(trailMotif(id as TrailId));
      else expect(id in ribbonTrails).toBe(true);
    }
  });
});

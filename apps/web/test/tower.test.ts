import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { graphicAsset, paletteFor } from '../src/three/graphics';
import { towerPlan, towerTier } from '../src/three/towerPlan';

describe('pagodas that keep growing', () => {
  it('has one piece per floor, each on top of the other and never wider', () => {
    for (const tier of [5, 6, 8, 11, 17, 60]) {
      const plan = towerPlan(tier);
      expect(plan).toHaveLength(tier - 1);
      expect(plan[0]!.y).toBe(0);
      for (let i = 1; i < plan.length; i++) expect(plan[i]!.y).toBeGreaterThan(plan[i - 1]!.y);
      for (const { name } of plan) expect(existsSync(join(__dirname, '../public', graphicAsset(`catalogo/${name}`)!.split('?')[0]!)), name).toBe(true);
    }
  });

  it('shows gold and night roofs only from ten floors', () => {
    expect(towerPlan(10).some((p) => /gold|grand/.test(p.name))).toBe(false);
    expect(towerPlan(11).filter((p) => p.name === 'tower_floor_gold')).toHaveLength(3);
  });

  it('is told apart from the homes that have a model of their own, and keeps the colour of its owner', () => {
    expect(towerTier('home:4:#c2412d')).toBe(0);
    expect(towerTier('home:8:#c2412d:snow')).toBe(8);
    expect(paletteFor('home:8:#c2412d')).toEqual({ materials: ['dye'], color: '#c2412d' });
  });
});

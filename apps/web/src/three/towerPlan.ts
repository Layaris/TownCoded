/** Pagodas of more than three floors grow without end: they are piled up from the pieces of `scripts/homes/homes.py`. */
export interface TowerPiece { name: string; y: number; /** How much wider and higher than authored. */ wide: number; high: number }

/** Where the first balcony of the base is, and how high one floor is. */
const BASE = 1.53;
const FLOOR = .96;
/** From the fourth floor on they are lower, so a tall tower stays in proportion. */
const LOW = .8;
/** From ten floors the roofs are the colour of the night and one floor in three has a golden roof. */
export const GRAND = 10;

/** The tier of a tall pagoda in the name of a model (`home:8:#c2412d:snow`), or 0. */
export function towerTier(model: string): number {
  const tier = Number(/^home:(\d+)(:|$)/.exec(model)?.[1] ?? 0);
  return tier > 4 ? tier : 0;
}

/** Same numbers as the cubes of `homeParts`: 3 floors at tier 4, one more for each tier; each a little narrower. */
export function towerPlan(tier: number): TowerPiece[] {
  const floors = Math.max(3, tier - 1);
  const grand = floors >= GRAND ? '_grand' : '';
  const half = (floor: number) => 1.34 * (Math.max(7, 14 - floor * (7 / floors)) + 6) / 20;
  const out: TowerPiece[] = [{ name: `tower_base${grand}`, y: 0, wide: 1, high: 1 }];
  let y = BASE;
  for (let i = 1; i < floors - 1; i++) {
    const high = i < 3 ? 1 : LOW / FLOOR;
    out.push({ name: grand && i % 3 === 2 ? 'tower_floor_gold' : `tower_floor${grand}`, y, wide: half(i) / 1.1, high });
    y += FLOOR * high;
  }
  out.push({ name: `tower_top${grand}`, y, wide: half(floors - 1) / .9, high: 1 });
  return out;
}

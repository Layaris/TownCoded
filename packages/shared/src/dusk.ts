/** Only one active trip and one night of offers per spirit. */
export type DuskState = {
  second?: string;
  trip?: { key: number; model: string; route: number; until: number };
  sent?: string;
  story?: { model: string; route: number; material: string; tale: number };
  finds?: number[];
  explored?: string;
  night?: string;
  bargains?: number[];
  bought?: number;
};
export type DuskView = {
  now: number;
  day: string;
  open: boolean;
  state: DuskState;
  active: string | null;
  auras: string[];
  pets: { id: number; model: string; label: string | null; busy: number }[];
  stalls: { item: string | null; price: number; revealed: boolean }[];
  trace: number[];
  milestones: number[];
  hours: number;
  island: string;
  seed: number;
  balance: number;
  canSend: boolean;
};
// The middle column always leaves a path through each of the three rows.
export function ruinBlock(seed: number, row: number) {
  return (Math.floor(seed / (row + 1)) % 2) * 2;
}
export function validRuinPath(seed: number, path: unknown[]) {
  return path.length === 3 && path.every((cell, row) => typeof cell === 'number' && Number.isInteger(cell) &&
    cell >= 0 && cell <= 2 && cell !== ruinBlock(seed, row) && (!row || Math.abs(cell - Number(path[row-1])) <= 1));
}

export function collectiveHours(world: import('./types.js').WorldSnapshot) {
  return world.agents.reduce((sum, a) => sum + (a.island === world.island.id && a.status !== 'visitor' ? a.hours : 0), 0);
}

export const dragonSteps = [0, 10, 50, 200, 600] as const;
export function dragonStage(hours: number) {
  return dragonSteps.filter(at => hours >= at).length;
}

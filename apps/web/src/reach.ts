/** Whom the player wants to join on foot: asked from any page, granted by the island as soon as it sees that spirit walking. */
let goal: { handle: string; until: number } | null = null;
export const askReach = (handle: string) => void (goal = { handle, until: performance.now() + 20_000 });
export function reaching(): string | null {
  if (goal && performance.now() > goal.until) goal = null;
  return goal?.handle ?? null;
}
export const reached = () => void (goal = null);

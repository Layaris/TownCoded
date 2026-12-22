/** What stopped the world, told in one word. Never the message itself: it could carry something of the data. */
export type DayLimit = 'requests' | 'duration' | 'rows_read' | 'rows_written' | 'limit';

/** The daily allowance of the hosting plan is over (it opens again at 00:00 UTC). Null for every other error. */
export function dayLimit(err: unknown): DayLimit | null {
  const m = String((err as { message?: unknown } | null)?.message ?? err).toLowerCase();
  if (!/free[- ]tier|free plan|exceeded allowed|daily (free )?limit/.test(m)) return null;
  if (/rows?[ _]read/.test(m)) return 'rows_read';
  if (/rows?[ _]written/.test(m)) return 'rows_written';
  if (/duration/.test(m)) return 'duration';
  return /request/.test(m) ? 'requests' : 'limit';
}

/** A word safe to show for an error nobody expected: the step of the start that failed, or the code of SQLite. */
export function faultOf(err: unknown): string {
  const m = String((err as { message?: unknown } | null)?.message ?? err);
  return /\bstart:[a-z_]+/i.exec(m)?.[0] ?? /SQLITE_[A-Z_]+/.exec(m)?.[0] ?? (/overloaded/i.test(m) ? 'overloaded' : /reset|code was updated/i.test(m) ? 'reset' : /cpu/i.test(m) ? 'cpu' : /memory/i.test(m) ? 'memory' : 'unknown');
}

export const RESTING = { error: 'world_resting', message: 'The town has used up its daily allowance. It opens again at 00:00 UTC.' };
/** Seconds to the next midnight UTC. */
export const toMidnight = (now: number) => Math.ceil((86_400_000 - (now % 86_400_000)) / 1000);

import type { DatabaseSync } from 'node:sqlite';

/** Tables that get longer day after day, or with everybody who comes. Reading one of them whole costs more every month. */
const LONG = [
  'ledger', 'events', 'daily', 'notices', 'trades', 'contributions', 'audit', 'prizes', 'weekly', 'clan_weeks', 'clan_help', 'clan_progress', 'badges', 'ended_sessions', 'bets',
  'guestbook', 'fights', 'album', 'inventory', 'path_days', 'island_diary', 'island_income', 'friendships', 'duels', 'agent_keys', 'home_things', 'extras',
];
const seen = new Set<string>();

/**
 * Looks once at how SQLite answers each query: a long table read from end to end stops the test. The free plan reads five million rows a day and
 * then the town is shut (2026-12-22). Either give the query an index, or, if it runs once an hour or less, say it in the query itself with
 * a comment that begins with `whole:` and tells when. The rules are in docs/BUDGET.md.
 */
export function lookAtPlan(db: DatabaseSync, query: string): void {
  if (seen.has(query)) return;
  seen.add(query);
  if (/\/\*\s*whole:/.test(query) || !/^\s*(SELECT|WITH|UPDATE|DELETE|INSERT)\b/i.test(query)) return;
  const names = new Map<string, string>();
  for (const [, table, as] of query.matchAll(/\b(?:FROM|JOIN|UPDATE|INTO|,)\s+(\w+)(?:\s+(?:AS\s+)?(\w+))?/gi)) {
    names.set(table!, table!);
    if (as) names.set(as, table!);
  }
  if (![...names.values()].some((t) => LONG.includes(t))) return;
  // Only what the game asks, not what a test looks up by itself. Fixes of old data run once, at a start: they are inside the constructor.
  const had = Error.stackTraceLimit;
  Error.stackTraceLimit = 60;
  const from = new Error().stack!;
  Error.stackTraceLimit = had;
  if (!/src\/engine\/core/.test(from) || from.includes('new Engine')) return;
  const plan = db.prepare(`EXPLAIN QUERY PLAN ${query}`).all() as { detail: string }[];
  for (const { detail } of plan) {
    const table = names.get(/^SCAN (\w+)/.exec(detail)?.[1] ?? '');
    if (table && LONG.includes(table)) throw new Error(`This query reads the whole of \`${table}\`, which grows for ever (docs/BUDGET.md): ${query.replace(/\s+/g, ' ')}`);
  }
}

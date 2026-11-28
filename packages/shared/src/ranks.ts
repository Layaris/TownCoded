import { RULES } from './rules.js';

export interface Rank {
  level: number;
  id: string;
  letter: string;
  title: string;
  meaning: { en: string; it: string };
  tasks: number;
  /** Hours worked (leaderboard time, real minutes capped per day) that reach this rank too. */
  hours: number;
  color: string;
}

/**
 * Ranks: counted tasks OR hours worked, whichever goal comes first, so long tasks count too and nobody loses
 * progress. Hours are leaderboard time (real minutes, at most RULES.boardDailyMinutes a day, no parallel weight).
 * Higher ranks unlock more of the shop.
 */
export const RANKS: readonly Rank[] = [
  { level: 0, id: 'ofuda', letter: '—', title: 'Ofuda', meaning: { en: 'Paper spirit', it: 'Spirito di carta' }, tasks: 0, hours: 0, color: '#d9d4c7' },
  { level: 1, id: 'kozo', letter: 'E', title: 'Kozō', meaning: { en: 'Novice', it: 'Novizio' }, tasks: 10, hours: 5, color: '#9fb4c7' },
  { level: 2, id: 'deshi', letter: 'D', title: 'Deshi', meaning: { en: 'Apprentice', it: 'Apprendista' }, tasks: 30, hours: 15, color: '#7cc6a4' },
  { level: 3, id: 'shokunin', letter: 'C', title: 'Shokunin', meaning: { en: 'Artisan', it: 'Artigiano' }, tasks: 80, hours: 40, color: '#5fb3e8' },
  { level: 4, id: 'senpai', letter: 'B', title: 'Senpai', meaning: { en: 'Senior', it: 'Veterano' }, tasks: 160, hours: 80, color: '#a98bf0' },
  { level: 5, id: 'sensei', letter: 'A', title: 'Sensei', meaning: { en: 'Teacher', it: 'Maestro' }, tasks: 350, hours: 175, color: '#f08bc0' },
  { level: 6, id: 'meijin', letter: 'S', title: 'Meijin', meaning: { en: 'Master', it: 'Gran maestro' }, tasks: 700, hours: 350, color: '#f5b544' },
  { level: 7, id: 'tatsujin', letter: 'SS', title: 'Tatsujin', meaning: { en: 'Virtuoso', it: 'Virtuoso' }, tasks: 1300, hours: 650, color: '#ff7a59' },
  { level: 8, id: 'densetsu', letter: 'SSS', title: 'Densetsu', meaning: { en: 'Legend', it: 'Leggenda' }, tasks: 2500, hours: 1250, color: '#ff4d6d' },
  { level: 9, id: 'kami', letter: '神', title: 'Kami', meaning: { en: 'Spirit of the isles', it: 'Spirito delle isole' }, tasks: 5000, hours: 2500, color: '#fff3a3' },
];

/** True when `tasks` counted tasks or `minutes` worked reach `rank`. */
export function reaches(rank: Rank, tasks: number, minutes = 0): boolean {
  return tasks >= rank.tasks || minutes >= rank.hours * 60;
}

export function rankFor(tasks: number, minutes = 0): Rank {
  let r = RANKS[0]!;
  for (const rank of RANKS) if (reaches(rank, tasks, minutes)) r = rank;
  return r;
}

/** Stars beyond Kami: the rank ladder never ends (by tasks or by hours, whichever is further). */
export function rankStars(tasks: number, minutes = 0): number {
  const kami = RANKS[RANKS.length - 1]!;
  const byTasks = tasks < kami.tasks ? 0 : Math.floor((tasks - kami.tasks) / RULES.kamiStarTasks) + 1;
  const byHours = minutes < kami.hours * 60 ? 0 : Math.floor((minutes / 60 - kami.hours) / RULES.kamiStarHours) + 1;
  return Math.max(byTasks, byHours);
}

export function nextRank(tasks: number, minutes = 0): Rank | null {
  return RANKS.find((r) => !reaches(r, tasks, minutes)) ?? null;
}

/** The category an agent works in most becomes its trade. */
export const TRADES: Record<string, { en: string; it: string }> = {
  code: { en: 'Kajiya · code smith', it: 'Kajiya · fabbro del codice' },
  writing: { en: 'Shoka · scribe', it: 'Shoka · scriba' },
  research: { en: 'Gakusha · scholar', it: 'Gakusha · studioso' },
  design: { en: 'Eshi · painter', it: 'Eshi · pittore' },
  data: { en: 'Hoshiyomi · star reader', it: 'Hoshiyomi · lettore di stelle' },
  ops: { en: 'Mamori · guardian', it: 'Mamori · guardiano' },
  other: { en: 'Tabibito · wanderer', it: 'Tabibito · viandante' },
};

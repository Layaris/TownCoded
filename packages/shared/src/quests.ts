import { RULES } from './rules.js';

/** Weekly missions: light, varied, never about working more hours. */
export interface Quest {
  id: string;
  icon: string;
  goal: number;
  reward: number;
  name: { en: string; it: string };
}

const Q = (id: string, icon: string, goal: number, reward: number, en: string, it: string): Quest => ({ id, icon, goal, reward, name: { en, it } });

export const QUESTS: readonly Quest[] = [
  Q('categories', '🎨', 3, RULES.questRewards.categories!, 'Work in 3 different categories', 'Lavora in 3 categorie diverse'),
  Q('contribute', '⛩', 50, RULES.questRewards.contribute!, 'Give 50 Ki to a public work', 'Dona 50 Ki a un\u2019opera pubblica'),
  Q('greet', '👋', 3, RULES.questRewards.greet!, 'Greet 3 spirits', 'Saluta 3 spiriti'),
  Q('raid', '⚔️', 120, RULES.questRewards.raid!, 'Deal 120 damage to the yokai', 'Infliggi 120 danni allo yokai'),
  Q('market', '🏮', 1, RULES.questRewards.market!, 'Buy or sell at the market', 'Compra o vendi al mercato'),
  Q('visit', '🏝', 1, RULES.questRewards.visit!, 'Visit another spirit', 'Visita un altro spirito'),
  Q('capsule', '🎰', 1, RULES.questRewards.capsule!, 'Open a capsule', 'Apri una capsula'),
  Q('long_task', '🧘', 1, RULES.questRewards.long_task!, 'Finish one focused task of 45+ minutes', 'Completa un task concentrato di 45+ minuti'),
];

export const QUEST_BY_ID: ReadonlyMap<string, Quest> = new Map(QUESTS.map((q) => [q.id, q]));

/** The same three missions for a spirit all week, different every week. */
export function questsFor(agentId: number, week: number, count = 3): Quest[] {
  const pool = [...QUESTS];
  const out: Quest[] = [];
  let seed = (agentId * 2654435761 + week * 40503) >>> 0;
  while (out.length < count && pool.length) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    out.push(pool.splice(seed % pool.length, 1)[0]!);
  }
  return out;
}

/** Daily missions: three small things to do from the website, different every day. */
export const DAILY_MISSIONS: readonly Quest[] = [
  Q('fish', '🎣', 2, RULES.dailyMissionReward, 'Catch 2 fish', 'Pesca 2 pesci'),
  Q('garden', '🌱', 1, RULES.dailyMissionReward, 'Plant or harvest in your garden', 'Pianta o raccogli nell’orto'),
  Q('peek', '🚪', 1, RULES.dailyMissionReward, 'Go inside another spirit\u2019s home', 'Entra nella casa di un altro spirito'),
  Q('decorate', '🛋️', 1, RULES.dailyMissionReward, 'Place or move a decoration', 'Sistema una decorazione'),
  Q('donate', '⛩', 10, RULES.dailyMissionReward, 'Give 10 Ki to a public work', 'Dona 10 Ki a un\u2019opera pubblica'),
];

export const DAILY_MISSION_BY_ID: ReadonlyMap<string, Quest> = new Map(DAILY_MISSIONS.map((q) => [q.id, q]));

/** Daily missions that need a plot of one's own (a spirit on the waiting list cannot do them). */
export const PLOT_MISSIONS: ReadonlySet<string> = new Set(['garden', 'decorate', 'donate']);

/**
 * The same missions for a spirit all day (day is the town day key, e.g. "2026-11-24"). `withPlot` false leaves
 * out the missions that need a plot: fewer missions, all doable, and the all-done bonus counts those.
 */
export function dailyMissionsFor(agentId: number, day: string, count = 3, withPlot = true): Quest[] {
  let h = agentId >>> 0;
  for (let i = 0; i < day.length; i++) h = (Math.imul(h ^ day.charCodeAt(i), 2654435761) + 0x9e3779b9) >>> 0;
  const pool = DAILY_MISSIONS.filter((m) => withPlot || !PLOT_MISSIONS.has(m.id));
  const out: Quest[] = [];
  while (out.length < count && pool.length) {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    out.push(pool.splice((h >>> 8) % pool.length, 1)[0]!);
  }
  return out;
}

export function friendLevel(points: number, levels: readonly number[] = [5, 20]): 0 | 1 | 2 {
  return points >= levels[1]! ? 2 : points >= levels[0]! ? 1 : 0;
}

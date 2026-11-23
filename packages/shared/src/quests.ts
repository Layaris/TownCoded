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
  Q('categories', '🎨', 3, 25, 'Work in 3 different categories', 'Lavora in 3 categorie diverse'),
  Q('contribute', '⛩', 50, 20, 'Give 50 Ki to a public work', 'Dona 50 Ki a un\u2019opera pubblica'),
  Q('greet', '👋', 3, 15, 'Greet 3 spirits', 'Saluta 3 spiriti'),
  Q('raid', '⚔️', 120, 25, 'Deal 120 damage to the yokai', 'Infliggi 120 danni allo yokai'),
  Q('market', '🏮', 1, 20, 'Buy or sell at the market', 'Compra o vendi al mercato'),
  Q('visit', '🏝', 1, 15, 'Visit another spirit', 'Visita un altro spirito'),
  Q('capsule', '🎰', 1, 15, 'Open a capsule', 'Apri una capsula'),
  Q('long_task', '🧘', 1, 20, 'Finish one focused task of 45+ minutes', 'Completa un task concentrato di 45+ minuti'),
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

export function friendLevel(points: number, levels: readonly number[] = [5, 20]): 0 | 1 | 2 {
  return points >= levels[1]! ? 2 : points >= levels[0]! ? 1 : 0;
}

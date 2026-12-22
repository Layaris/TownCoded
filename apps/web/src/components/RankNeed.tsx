import { RANKS } from '@towncoded/shared';
import type { ReactNode } from 'react';
import { useLang } from '../i18n';
import { Hint } from './Hint';

/** Words about a needed rank: hover, focus or tap them to read how to reach it and, with `agent`, what is still missing. */
export function RankNeed({ level, agent, children }: { level: number; agent?: { tasks: number; hours?: number } | null; children: ReactNode }) {
  const { t } = useLang();
  const rank = RANKS[level];
  if (!rank) return <>{children}</>;
  const tasks = rank.tasks - (agent?.tasks ?? 0);
  const hours = Math.ceil(rank.hours - (agent?.hours ?? 0));
  const missing = agent && tasks > 0 && hours > 0 ? ` ${t.ranks.missing(tasks, hours)}` : '';
  return <Hint text={t.ranks.how(rank.title, rank.tasks, rank.hours) + missing}>{children}</Hint>;
}

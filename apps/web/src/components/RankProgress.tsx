import { nextRank, RANKS, type AgentView } from '@towncoded/shared';
import { fmt, useLang } from '../i18n';
import { Hint } from './Hint';

export function RankProgress({ agent }: { agent: AgentView }) {
  const { t, lang } = useLang();
  const hours = agent.hours ?? 0;
  const next = nextRank(agent.tasks, hours * 60);
  if (!next) return null;
  const rank = RANKS[agent.level]!;
  const route = (label: string, have: number, start: number, goal: number) => ({
    label, have, goal, progress: Math.max(0, Math.min(1, (have - start) / Math.max(1, goal - start))),
  });
  const paths = [
    route(t.ranks.tasks, agent.tasks, rank.tasks, next.tasks),
    route(t.ranks.hours, hours, rank.hours, next.hours),
  ];
  return (
    <section className="rank-progress stack">
      <b>
        {t.agent.next(Math.max(0, next.tasks - agent.tasks), Math.max(0, next.hours - hours), next.title)}
        <Hint text={t.hintsUi.rank} />
      </b>
      {paths.map(({ label, have, goal, progress }, i) => (
        <div className="rank-path" key={i} data-closer={progress > paths[1-i]!.progress}>
          <div className="row">
            <span>{label}{progress > paths[1-i]!.progress && <small>{t.finish.closer}</small>}</span>
            <b>{fmt(have, lang)}/{fmt(goal, lang)}</b>
          </div>
          <progress max={1} value={progress} aria-label={label} />
        </div>
      ))}
    </section>
  );
}

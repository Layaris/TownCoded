import { WORKSHOP_NAMES, type Workshop } from '@towncoded/shared';
import type { Lang, strings } from '../i18n';

type Dict = ReturnType<typeof strings>;

/** One line for the profile: "Forge · level 2 · 55/120 tasks", or when it opens. */
export function workshopLine(w: Workshop, t: Dict, lang: Lang): string {
  const name = WORKSHOP_NAMES[w.trade]?.[lang] ?? w.trade;
  return w.level > 0 ? t.agent.workshopValue(name, w.level, w.tasks, w.next) : t.agent.workshopSoon(name, w.tasks, w.next ?? 0);
}

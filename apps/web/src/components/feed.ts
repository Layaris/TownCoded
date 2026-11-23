import { ITEM_BY_ID, RANKS, WORK_BY_ID, YOKAI, type FeedEvent } from '@towncoded/shared';
import type { Lang } from '../i18n';

/** Turns a raw feed event into display data with localized names. */
export function enrich(e: FeedEvent, lang: Lang): Record<string, unknown> {
  const d: Record<string, unknown> = { ...e.data };
  if (typeof d.item === 'string') d.itemName = ITEM_BY_ID.get(d.item)?.name[lang] ?? d.item;
  if (typeof d.work === 'string') d.workName = WORK_BY_ID.get(d.work)?.name[lang] ?? d.work;
  if (typeof d.yokai === 'string') d.yokaiName = YOKAI.find((y) => y.id === d.yokai)?.name[lang] ?? d.yokai;
  if (typeof d.level === 'number') d.levelTitle = RANKS[d.level]?.title;
  return d;
}

import { ACHIEVEMENT_BY_ID, ALBUM_BY_ID, familiarFor, isRingTheme, ITEM_BY_ID, QUEST_BY_ID, RANKS, WORKSHOP_NAMES, WORK_BY_ID, YOKAI, type FeedEvent, type RingTheme } from '@towncoded/shared';
import type { Lang } from '../i18n';
import { modelName } from '../modelName';

/** Turns a raw feed event into display data with localized names. */
export function enrich(e: FeedEvent, lang: Lang): Record<string, unknown> {
  const d: Record<string, unknown> = { ...e.data };
  if (typeof d.item === 'string') d.itemName = ITEM_BY_ID.get(d.item)?.name[lang] ?? d.item;
  // Other item fields of swaps and expeditions.
  for (const k of ['pet', 'got', 'gave', 'give', 'want'] as const) if (typeof d[k] === 'string') d[`${k}Name`] = ITEM_BY_ID.get(d[k] as string)?.name[lang] ?? d[k];
  if (typeof d.species === 'string') {
    const f = ALBUM_BY_ID.get(d.species);
    d.speciesName = f ? `${f.icon} ${f.name[lang]}` : d.species;
  }
  if (typeof d.work === 'string') d.workName = WORK_BY_ID.get(d.work)?.name[lang] ?? d.work;
  if (typeof d.yokai === 'string') d.yokaiName = YOKAI.find((y) => y.id === d.yokai)?.name[lang] ?? d.yokai;
  if (typeof d.level === 'number') d.levelTitle = RANKS[d.level]?.title;
  if (typeof d.trade === 'string') d.workshopName = WORKSHOP_NAMES[d.trade]?.[lang] ?? d.trade;
  if (typeof d.badge === 'string') {
    const a = ACHIEVEMENT_BY_ID.get(d.badge);
    d.badgeName = a ? `${a.icon} ${a.name[lang]}` : d.badge;
  }
  if (typeof d.rarity === 'string') d.rarityName = RARITY[lang][d.rarity] ?? d.rarity;
  if (typeof d.quest === 'string') d.questName = QUEST_BY_ID.get(d.quest)?.name[lang] ?? d.quest;
  // Familiars (thefts, legendary forms): the species' name for the AI family in `model`.
  if (typeof d.model === 'string') d.familiarName = familiarFor(d.model).name[lang];
  if (typeof d.model === 'string' && e.type === 'familiar_legend') d.familiarName = familiarFor(d.model).legend[lang];
  if (typeof d.model === 'string') d.modelName = modelName(d.model);
  if (isRingTheme(d.theme)) d.themeName = RING_NAME[lang][d.theme];
  if (typeof d.emote === 'string') d.emoteIcon = EMOTE_ICON[d.emote] ?? '👋';
  return d;
}

const RING_NAME: Record<Lang, Record<RingTheme, string>> = {
  en: { bamboo: 'bamboo', snow: 'snow', volcano: 'volcano', sea: 'sea' },
  it: { bamboo: 'bambù', snow: 'neve', volcano: 'vulcano', sea: 'mare' },
};

export const RARITY: Record<Lang, Record<string, string>> = {
  en: { common: 'common', rare: 'rare', epic: 'epic', legendary: 'legendary' },
  it: { common: 'comune', rare: 'rara', epic: 'epica', legendary: 'leggendaria' },
};

export const EMOTE_ICON: Record<string, string> = { wave: '👋', bow: '🙇', cheer: '🎉', think: '💭', sleep: '💤', dance: '💃', heart: '💖', sweat: '💦' };

import { HOME_PART_BY_ID, ITEM_BY_ID, RANKS, RULES, TACK, YOKAI, type Perk } from '@towncoded/shared';

/** Fewest and most pieces the forge asks for a saddle or an ornament. */
export const TACK_PIECES = [Math.min(...TACK.map((t) => t.pieces)), Math.max(...TACK.map((t) => t.pieces))] as const;
export const MOUNT_SKILL: Record<'en' | 'it', Record<string, string>> = {
  en: {
    fox_celestial: 'dashes twice in a row', lion_snow: 'runs a little way past the shore, on its own ice', tiger_royal: 'the longest leap',
    dragon_sky: 'flies highest and farthest', koi_sky: 'swims in the air and climbs the waterfall', nue_abyss: 'flies low, wrapped in its own night', lion_azure: 'jumps again in the air, on a small cloud',
  },
  it: {
    fox_celestial: 'scatta due volte di fila', lion_snow: 'corre un po’ oltre la riva, sul suo ghiaccio', tiger_royal: 'il balzo più lungo',
    dragon_sky: 'vola più in alto e più lontano', koi_sky: 'nuota in aria e risale la cascata', nue_abyss: 'vola bassa, avvolta nella sua notte', lion_azure: 'salta di nuovo in aria, su una nuvoletta',
  },
};
/** One line per perk of an item or room (RULES.perks), in the reader's language. */
export function gearLines(id: string, lang: 'en' | 'it'): string[] {
  const g = RULES.stroll.gear[id];
  const pct = (n: number) => `+${Math.round(n * 100)}%`;
  return [
    ...(g?.speed ? [lang === 'it' ? `${pct(g.speed)} velocità quando cammini` : `${pct(g.speed)} speed when walking`] : []),
    ...(g?.jump ? [lang === 'it' ? `${pct(g.jump)} altezza del salto` : `${pct(g.jump)} jump height`] : []),
    ...(g?.air ? [lang === 'it' ? 'secondo salto mentre sei in aria' : 'a second jump in mid-air'] : []),
    ...(g?.glide ? [lang === 'it' ? 'tieni premuto salto e scendi planando' : 'hold jump to glide down'] : []),
    ...(MOUNT_SKILL[lang][id] ? [MOUNT_SKILL[lang][id]!] : []),
    ...(RULES.mounts.eggTasks[id] ? [lang === 'it' ? `arriva in un uovo: ${RULES.mounts.eggTasks[id]} task per schiudersi` : `comes in an egg: ${RULES.mounts.eggTasks[id]} tasks to hatch`] : []),
    ...(id === 'cloud_nimbus' ? [lang === 'it' ? 'vola anche oltre il bordo dell’isola' : 'flies past the edge of the island too'] : []),
  ];
}
export function perkLines(perk: Perk | undefined, lang: 'en' | 'it'): string[] {
  if (!perk) return [];
  const pc = (v: number) => `${Math.round(v * 100)}%`;
  const out: string[] = [];
  const en = lang === 'en';
  if (perk.fishCasts) out.push(en ? `+${perk.fishCasts} fishing cast a day` : `+${perk.fishCasts} pescata al giorno`);
  if (perk.gardenSeeds) out.push(en ? `+${perk.gardenSeeds} seed a day in the garden` : `+${perk.gardenSeeds} seme al giorno nell’orto`);
  if (perk.gardenSpeed) out.push(en ? `the garden grows ${pc(perk.gardenSpeed)} faster` : `l’orto cresce il ${pc(perk.gardenSpeed)} più in fretta`);
  if (perk.workshopSpeed) out.push(en ? `the workshop makes pieces ${pc(perk.workshopSpeed)} faster` : `la bottega fa i pezzi il ${pc(perk.workshopSpeed)} più in fretta`);
  if (perk.expeditionMinutes) out.push(en ? `expeditions come back ${perk.expeditionMinutes} minutes sooner` : `le spedizioni tornano ${perk.expeditionMinutes} minuti prima`);
  if (perk.luck) out.push(en ? `the omamori turns up ${pc(perk.luck)} more often` : `l’omamori si trova il ${pc(perk.luck)} più spesso`);
  return out;
}
export const partName = (id: unknown, lang: 'en' | 'it') => HOME_PART_BY_ID.get(String(id))?.name[lang] ?? String(id);
export type AttackRule = { cost: number; chance: number; max: number; perWeek: number };
export const pctOf = (p: number, lang: 'en' | 'it') => `${(Math.round(p * 1000) / 10).toLocaleString(lang)}%`;

export type Lang = 'en' | 'it';
/** `2026-12` as December or dicembre. */
export const monthName = (key: unknown, lang: Lang) => new Date(`${key}-15T12:00:00Z`).toLocaleDateString(lang, { month: 'long', timeZone: 'UTC' });

export const yokaiName = (id: unknown, lang: Lang) => YOKAI.find((y) => y.id === id)?.name[lang] ?? String(id);

/** Home prices and rank needs straight from the catalog, so the tutorial never goes stale. */
export const homeLine = (id: string, name: string, num: (n: number) => string, any: string) => {
  const item = ITEM_BY_ID.get(id);
  if (!item) return name;
  return `${name} ${num(item.price)} Ki (${item.minLevel > 0 ? RANKS[item.minLevel]!.title : any})`;
};
export const numEn = (n: number) => n.toLocaleString('en-US');
export const numIt = (n: number) => n.toLocaleString('it-IT');

export const cardRanks = ['Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King'];
export const cardRanksIt = ['Asso', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Fante', 'Donna', 'Re'];
export function fmt(n: number, lang: Lang): string {
  return n.toLocaleString(lang === 'it' ? 'it-IT' : 'en-US');
}

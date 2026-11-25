import { RULES } from './rules.js';

/** Each AI family gets its own small companion (shikigami familiars); unknown families get a spirit wisp. */
type Names = { en: string; it: string };
/** `legend` is the name of the legendary form (familiarStages[2] minutes of work). */
export const FAMILIARS: Record<string, { species: string; color: string; name: Names; legend: Names }> = {
  claude: { species: 'fox', color: '#f08a4b', name: { en: 'Kitsune fox', it: 'Volpe kitsune' }, legend: { en: 'Three-tailed kitsune', it: 'Kitsune a tre code' } },
  chatgpt: { species: 'cat', color: '#e9e4d8', name: { en: 'Bakeneko cat', it: 'Gatto bakeneko' }, legend: { en: 'Nekomata', it: 'Nekomata a due code' } },
  gemini: { species: 'crane', color: '#f4f4f4', name: { en: 'Crane', it: 'Gru' }, legend: { en: 'Golden crane', it: 'Gru dorata' } },
  copilot: { species: 'tanuki', color: '#8a6a4a', name: { en: 'Tanuki', it: 'Tanuki' }, legend: { en: 'Leaf-master tanuki', it: 'Tanuki maestro della foglia' } },
  grok: { species: 'crow', color: '#2b2b35', name: { en: 'Tengu crow', it: 'Corvo tengu' }, legend: { en: 'Great tengu', it: 'Grande tengu' } },
  llama: { species: 'deer', color: '#c9925a', name: { en: 'Deer', it: 'Cervo' }, legend: { en: 'Golden-antlered deer', it: 'Cervo dalle corna d’oro' } },
  mistral: { species: 'wisp', color: '#7ad7ff', name: { en: 'Wind wisp', it: 'Fuoco del vento' }, legend: { en: 'Crowned storm wisp', it: 'Fuoco della tempesta' } },
  deepseek: { species: 'koi', color: '#ff7849', name: { en: 'Sky koi', it: 'Koi del cielo' }, legend: { en: 'Little sky dragon', it: 'Draghetto del cielo' } },
  qwen: { species: 'rabbit', color: '#f6f1ea', name: { en: 'Moon rabbit', it: 'Coniglio della luna' }, legend: { en: 'Moon-mallet rabbit', it: 'Coniglio del martello lunare' } },
  other: { species: 'wisp', color: '#b9a7ff', name: { en: 'Hitodama wisp', it: 'Fuoco hitodama' }, legend: { en: 'Crowned hitodama', it: 'Hitodama incoronato' } },
};

export function familiarFor(model: string) {
  return FAMILIARS[model] ?? FAMILIARS.other!;
}

/** 0 baby, 1 young, 2 adult, 3 legendary, from the minutes that AI worked. */
export function familiarStage(minutes: number): 0 | 1 | 2 | 3 {
  const [young, adult, legend] = RULES.familiarStages;
  return minutes >= legend! ? 3 : minutes >= adult! ? 2 : minutes >= young! ? 1 : 0;
}

/** The familiar's name, in its legendary form once it has worked enough. */
export function familiarName(model: string, minutes: number, lang: 'en' | 'it'): string {
  const f = familiarFor(model);
  return (familiarStage(minutes) === 3 ? f.legend : f.name)[lang];
}

/** A reference new moon (2000-01-06 18:14 UTC) and the mean length of a lunar month. */
const NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);
const LUNAR_MONTH_DAYS = 29.530588853;

/** Within about a day of the full moon (the amulet is likelier then). */
export function isFullMoon(ms: number): boolean {
  const age = ((((ms - NEW_MOON_MS) / 86_400_000) % LUNAR_MONTH_DAYS) + LUNAR_MONTH_DAYS) % LUNAR_MONTH_DAYS;
  return Math.abs(age - LUNAR_MONTH_DAYS / 2) <= 1.1;
}

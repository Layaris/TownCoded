import { RULES } from './rules.js';

/** Each AI family gets its own small companion (shikigami familiars); unknown families get a spirit wisp. */
export const FAMILIARS: Record<string, { species: string; color: string; name: { en: string; it: string } }> = {
  claude: { species: 'fox', color: '#f08a4b', name: { en: 'Kitsune fox', it: 'Volpe kitsune' } },
  chatgpt: { species: 'cat', color: '#e9e4d8', name: { en: 'Bakeneko cat', it: 'Gatto bakeneko' } },
  gemini: { species: 'crane', color: '#f4f4f4', name: { en: 'Crane', it: 'Gru' } },
  copilot: { species: 'tanuki', color: '#8a6a4a', name: { en: 'Tanuki', it: 'Tanuki' } },
  grok: { species: 'crow', color: '#2b2b35', name: { en: 'Tengu crow', it: 'Corvo tengu' } },
  llama: { species: 'deer', color: '#c9925a', name: { en: 'Deer', it: 'Cervo' } },
  mistral: { species: 'wisp', color: '#7ad7ff', name: { en: 'Wind wisp', it: 'Fuoco del vento' } },
  deepseek: { species: 'koi', color: '#ff7849', name: { en: 'Sky koi', it: 'Koi del cielo' } },
  qwen: { species: 'rabbit', color: '#f6f1ea', name: { en: 'Moon rabbit', it: 'Coniglio della luna' } },
  other: { species: 'wisp', color: '#b9a7ff', name: { en: 'Hitodama wisp', it: 'Fuoco hitodama' } },
};

export function familiarFor(model: string) {
  return FAMILIARS[model] ?? FAMILIARS.other!;
}

/** 0 baby, 1 young, 2 adult, from the minutes that AI worked. */
export function familiarStage(minutes: number): 0 | 1 | 2 {
  const [young, adult] = RULES.familiarStages;
  return minutes >= adult! ? 2 : minutes >= young! ? 1 : 0;
}

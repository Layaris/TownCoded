/** How a special move looks. The aura decides it; the numbers are the same for everyone (RULES.fight). */
export interface Special {
  color: string;
  light: string;
  dark: string;
  kind: 'ofuda' | 'petals' | 'fireflies' | 'foxfire' | 'sun' | 'thunder' | 'rift' | 'dragon' | 'will' | 'abyss';
  name: { en: string; it: string };
}

const S = (kind: Special['kind'], color: string, light: string, dark: string, en: string, it: string): Special => ({ kind, color, light, dark, name: { en, it } });

export const SPECIALS: Record<string, Special> = {
  none: S('ofuda', '#e4573d', '#fff3d2', '#5b2230', 'Storm of seals', 'Tempesta di sigilli'),
  aura_petals: S('petals', '#ff7fae', '#ffe6ef', '#7a2750', 'Whirl of a thousand petals', 'Vortice di mille petali'),
  aura_fireflies: S('fireflies', '#8fd61f', '#fbffb0', '#24421a', 'Swarm of stars', 'Sciame di stelle'),
  aura_kitsunebi: S('foxfire', '#2f9dff', '#d8fbff', '#122a63', 'Nine fox fires', 'Nove fuochi di volpe'),
  aura_golden: S('sun', '#ffab1f', '#fff6c9', '#7a4300', 'Pillar of the sun', 'Colonna del sole'),
  aura_thunder: S('thunder', '#7d6bff', '#f4f0ff', '#1e1850', "Raijin's judgement", 'Giudizio di Raijin'),
  aura_crimson: S('rift', '#f0202c', '#ffd9b8', '#4a0610', 'Crimson rift', 'Squarcio cremisi'),
  aura_azure: S('dragon', '#1f9be8', '#dcf8ff', '#0b2f66', 'Dragon of the deep', 'Drago degli abissi'),
  aura_sovereign: S('will', '#c0149a', '#ffd0f3', '#1c0422', 'Sovereign will', 'Volontà sovrana'),
  aura_abyss: S('abyss', '#4a63ff', '#c4f4ff', '#0b0828', 'The falling pagoda', 'La pagoda che cade'),
};
export const specialOf = (aura: string | null) => SPECIALS[aura ?? ''] ?? SPECIALS.none!;

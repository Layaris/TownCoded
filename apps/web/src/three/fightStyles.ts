import { readMoveLook, type FighterInfo, type MoveShape, type MoveVoice } from '@towncoded/shared';

/** How a special move looks. The aura decides it; the numbers are the same for everyone (RULES.fight). */
export interface Special {
  color: string;
  light: string;
  dark: string;
  kind: 'ofuda' | 'petals' | 'fireflies' | 'foxfire' | 'sun' | 'thunder' | 'rift' | 'dragon' | 'will' | 'abyss' | MoveShape;
  /** The sound of a special made by a player; without it the kind has its own. */
  voice?: MoveVoice;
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

/** The colours of the specials made by the players, in the order of RULES.fight.move.colors: heart, light, dark. */
export const MOVE_COLORS: readonly { color: string; light: string; dark: string; en: string; it: string }[] = [
  { color: '#ff6a1f', light: '#fff0b0', dark: '#6b1604', en: 'fire', it: 'di fuoco' },
  { color: '#35b6ff', light: '#eafcff', dark: '#0b3a6b', en: 'ice', it: 'di ghiaccio' },
  { color: '#2fce7a', light: '#e4ffd8', dark: '#0b4a35', en: 'jade', it: 'di giada' },
  { color: '#ff6fae', light: '#ffeaf3', dark: '#7a2750', en: 'blossom', it: 'di petali' },
  { color: '#ffb51f', light: '#fffbd8', dark: '#7a4300', en: 'sun', it: 'di sole' },
  { color: '#8a5bff', light: '#f4ecff', dark: '#231058', en: 'thunder', it: 'di tuono' },
  { color: '#cfe0ff', light: '#ffffff', dark: '#3a4a7c', en: 'moon', it: 'di luna' },
  { color: '#7a1fd0', light: '#ff9df0', dark: '#0a0316', en: 'shadow', it: 'd’ombra' },
];
const SHAPE_NAMES: Record<MoveShape, { en: string; it: string }> = { ray: { en: 'ray', it: 'Raggio' }, orb: { en: 'orb', it: 'Sfera' }, wave: { en: 'wave', it: 'Onda' }, rain: { en: 'rain', it: 'Pioggia' } };
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const made = new Map<string, Special>();
/** The special of a fighter: the one it made, or the one of its aura. What burns around it always keeps the colours of the aura. */
export function specialFor(who: Pick<FighterInfo, 'aura' | 'move'> | null | undefined): Special {
  const m = who?.move ? readMoveLook(who.move) : null;
  if (!m) return specialOf(who?.aura ?? null);
  let s = made.get(who!.move!);
  if (!s) {
    const c = MOVE_COLORS[m.color]!, n = SHAPE_NAMES[m.shape];
    made.set(who!.move!, s = { kind: m.shape, voice: m.voice, color: c.color, light: c.light, dark: c.dark, name: { en: `${capital(c.en)} ${n.en}`, it: `${n.it} ${c.it}` } });
  }
  return s;
}

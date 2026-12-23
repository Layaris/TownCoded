import { CROPS } from './album.js';
import { TACK_BY_ID, type MountLook } from './mounts.js';
import { RULES } from './rules.js';

/**
 * The dye works: colours made once with the tints of the design workshop and a harvest of the garden, then worn on any
 * clothes and saddle as often as one likes. Prices in RULES.dyes. Looks only.
 */
export interface Dye {
  id: string;
  color: string;
  /** What the garden must give. */
  crops: Readonly<Record<string, number>>;
  name: { en: string; it: string };
}
const D = (id: string, color: string, crops: Dye['crops'], en: string, it: string): Dye => ({ id, color, crops, name: { en, it } });
export const DYES: readonly Dye[] = [
  D('shiro', '#f1ece0', { daikon: 1 }, 'Snow white', 'Bianco neve'),
  D('sora', '#5aa9e0', { cabbage: 1 }, 'Sky blue', 'Azzurro cielo'),
  D('matcha', '#7da44a', { cucumber: 1 }, 'Matcha green', 'Verde matcha'),
  D('murasaki', '#7c4bb0', { eggplant: 1 }, 'Wisteria violet', 'Viola glicine'),
  D('kaki', '#e5762e', { sweet_potato: 1 }, 'Persimmon', 'Arancio cachi'),
  D('beni', '#c8283a', { tomato: 1 }, 'Lacquer red', 'Rosso lacca'),
  D('yamabuki', '#f2b52c', { corn: 1 }, 'Globeflower yellow', 'Giallo ginestra'),
  D('sakura', '#f29ab8', { tomato: 1, daikon: 1 }, 'Cherry blossom', 'Rosa ciliegio'),
  D('ai', '#24407f', { eggplant: 1, cabbage: 1 }, 'Deep indigo', 'Indaco profondo'),
  D('sumi', '#26242c', { eggplant: 2, sweet_potato: 1 }, 'Ink black', 'Nero inchiostro'),
  D('kin', '#d9a441', { strawberry: 1 }, 'Gold of the fields', 'Oro dei campi'),
];
export const DYE_BY_ID: ReadonlyMap<string, Dye> = new Map(DYES.map((d) => [d.id, d]));
export const isDye = (id: unknown): id is string => typeof id === 'string' && DYE_BY_ID.has(id);
/** Every crop named above exists: a typo would make a dye impossible. */
export const dyeCrops = () => DYES.flatMap((d) => Object.keys(d.crops)).every((c) => CROPS.some((x) => x.id === c));

/** A dyed saddle is kept as `saddle_jade~ai`. */
export function saddleOf(text: string | null | undefined): { saddle: string; dye: string | null } | null {
  const [saddle, dye] = (text ?? '').split('~');
  return saddle && TACK_BY_ID.get(saddle)?.what === 'saddle' ? { saddle, dye: isDye(dye) ? dye : null } : null;
}
const mix = (a: string, b: string, k: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
/** The colours of a saddle: a dye changes cloth, cords and lining, and leaves leather and metal alone. */
export function saddlePaints(text: string | null | undefined): readonly string[] | null {
  const s = saddleOf(text), paints = s && TACK_BY_ID.get(s.saddle)?.paints;
  if (!paints) return null;
  const c = s.dye && DYE_BY_ID.get(s.dye)!.color;
  return c ? [c, paints[1], paints[2], paints[3], mix(c, '#ffffff', 0.28), mix(c, '#000000', 0.5)] : paints;
}

/** What the dye works show: colours already made, what there is to make more, and what they are on now. */
export interface DyeView {
  have: string[];
  /** Tints of the design workshop, and pieces of all the others together. */
  tints: number;
  others: number;
  /** The harvest in the pantry. */
  pantry: Record<string, number>;
  cloth: string | null;
  /** The saddle worn by the mount in use, dye included (`saddleOf`). */
  saddle: string | null;
  mount: MountLook | null;
}
/** What a colour takes from the workshops: tints first, the missing ones paid with other pieces. Null: not enough. */
export function tintsFor(tints: number, others: number): { tints: number; others: number } | null {
  const own = Math.min(tints, RULES.dyes.tints), rest = (RULES.dyes.tints - own) * RULES.dyes.swap;
  return rest <= others ? { tints: own, others: rest } : null;
}
export const cropsFor = (d: Dye, pantry: Readonly<Record<string, number>>) => Object.entries(d.crops).every(([c, n]) => (pantry[c] ?? 0) >= n);

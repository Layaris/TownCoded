import { ITEM_BY_ID, type Item } from './catalog.js';
import { RULES } from './rules.js';

/**
 * The mounts of the island: bought (or found) as an egg that hatches with the tasks of the spirit, then grown by the
 * hours its AI really works. Ridden with the key of the flying cloud. Numbers in RULES.mounts and RULES.stroll.gear.
 */
export const MOUNT_KINDS = ['fox_celestial', 'lion_snow', 'tiger_royal', 'dragon_sky', 'koi_sky', 'nue_abyss', 'lion_azure'] as const;
export type MountKind = (typeof MOUNT_KINDS)[number];
export const isMountKind = (v: unknown): v is MountKind => MOUNT_KINDS.includes(v as MountKind);

export type MountStage = 'cub' | 'adult' | 'elder';
export function mountStage(minutes: number): MountStage {
  const [adult, elder] = RULES.mounts.growHours;
  return minutes >= elder! * 60 ? 'elder' : minutes >= adult! * 60 ? 'adult' : 'cub';
}
/** Hours of work that the next stage needs, or null when it has grown up. */
export function nextStageHours(minutes: number): number | null {
  return RULES.mounts.growHours.find((h) => minutes < h * 60) ?? null;
}

type Names = Item['name'];
/** Made at the forge with pieces of any workshop. Cloth, trim, leather, metal, cords, lining: the colours the page paints. */
export interface Tack {
  id: string;
  what: 'saddle' | 'bells' | 'banner';
  pieces: number;
  name: Names;
  paints?: readonly [string, string, string, string, string, string];
}
export const TACK: readonly Tack[] = [
  { id: 'saddle_crimson', what: 'saddle', pieces: 8, name: { en: 'Crimson saddle', it: 'Sella cremisi' }, paints: ['#b8202c', '#f0b040', '#8a4526', '#ffb52e', '#e2402f', '#6e1420'] },
  { id: 'saddle_indigo', what: 'saddle', pieces: 12, name: { en: 'Indigo saddle', it: 'Sella indaco' }, paints: ['#26438f', '#e9eef8', '#4b3328', '#cfd8e6', '#3f74d6', '#14224d'] },
  { id: 'saddle_sakura', what: 'saddle', pieces: 16, name: { en: 'Sakura saddle', it: 'Sella di sakura' }, paints: ['#ee8fb0', '#fff1e6', '#7a4436', '#ffd48a', '#ff6f9f', '#a94a70'] },
  { id: 'saddle_jade', what: 'saddle', pieces: 16, name: { en: 'Jade saddle', it: 'Sella di giada' }, paints: ['#2c8a68', '#f3d98b', '#5a3a26', '#f0c65a', '#58c89a', '#123f31'] },
  { id: 'saddle_night', what: 'saddle', pieces: 24, name: { en: 'Starry night saddle', it: 'Sella della notte stellata' }, paints: ['#2a2350', '#b79cff', '#26202e', '#dcd3ff', '#8f7bff', '#120e28'] },
  { id: 'saddle_gold', what: 'saddle', pieces: 40, name: { en: 'Golden saddle', it: 'Sella d’oro' }, paints: ['#e6a72a', '#fff3cf', '#7a2f1e', '#ffd35c', '#c5302b', '#8c4c12'] },
  { id: 'bells', what: 'bells', pieces: 10, name: { en: 'Collar of bells', it: 'Collare di sonagli' } },
  { id: 'banner', what: 'banner', pieces: 15, name: { en: 'Clan banner', it: 'Stendardo del clan' } },
];
export const TACK_BY_ID: ReadonlyMap<string, Tack> = new Map(TACK.map((t) => [t.id, t]));

/** What everyone sees of the mount a spirit uses (in the world snapshot). */
export interface MountLook {
  kind: MountKind;
  stage: MountStage;
  saddle?: string;
  bells?: boolean;
  banner?: boolean;
}
/** The egg that hatches next, shown in the stable. */
export interface EggLook {
  kind: MountKind;
  done: number;
  need: number;
}
export interface MountView {
  kind: MountKind;
  /** Tasks still missing before it hatches (0 = hatched). Eggs hatch one at a time, the oldest first. */
  egg: number;
  need: number;
  minutes: number;
  stage: MountStage;
  saddle: string | null;
  bells: boolean;
  banner: boolean;
  used: boolean;
}
export interface StableView {
  mounts: MountView[];
  tack: string[];
  /** Pieces of all workshops together. */
  pieces: number;
  clan: boolean;
}
export const eggNeed = (kind: string): number => RULES.mounts.eggTasks[kind] ?? 10;
export const mountItem = (kind: MountKind): Item => ITEM_BY_ID.get(kind)!;

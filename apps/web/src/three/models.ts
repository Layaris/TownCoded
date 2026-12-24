import type { Look } from '@towncoded/shared';
import { type Part, mix, seeded, shade } from './voxel';

/** Box centered on x/z, standing on y. */
const B = (cx: number, y: number, cz: number, w: number, h: number, d: number, c: string): Part => [cx - w / 2, y, cz - d / 2, w, h, d, c];

// ---------------------------------------------------------------------------
// Characters: chibi spirits. Front is +z. Units: voxels (1/8 of a tile).

interface OutfitColors {
  torso: string;
  trim?: string;
  sleeve: string;
  legs: string;
  wideLegs?: boolean;
  belt?: string;
}

const OUTFITS: Record<string, OutfitColors> = {
  none: { torso: '#ece7f7', sleeve: '#ece7f7', legs: '#4a4868' },
  happi: { torso: '#e5484d', trim: '#ffffff', sleeve: '#e5484d', legs: '#2f2d45' },
  hakama: { torso: '#f4f1ea', trim: '#c9c2b0', sleeve: '#f4f1ea', legs: '#3e63dd', wideLegs: true },
  kimono: { torso: '#f06aa7', trim: '#ffd6e8', sleeve: '#f06aa7', legs: '#f06aa7', belt: '#ffd166', wideLegs: true },
  haori: { torso: '#2b2d42', trim: '#12a594', sleeve: '#12a594', legs: '#5c5f7a' },
  kitsune_robe: { torso: '#f76b15', trim: '#fff4e6', sleeve: '#fff4e6', legs: '#fff4e6', belt: '#c2185b', wideLegs: true },
  starlight_robe: { torso: '#5b3fa8', trim: '#ffd166', sleeve: '#7b5fd0', legs: '#3d2a7a', belt: '#ffd166', wideLegs: true },
  yukata: { torso: '#4361ee', trim: '#ffffff', sleeve: '#4361ee', legs: '#4361ee', belt: '#ffb703', wideLegs: true },
};

export function outfitOf(id: string | null): OutfitColors {
  return OUTFITS[id ?? 'none'] ?? OUTFITS.none!;
}

export function characterBody(look: Look, outfit: string | null, head: string | null, paper = false): Part[] {
  const o = outfitOf(outfit);
  const skin = look.skin;
  const hc = look.hairColor;
  const p: Part[] = [];
  // Torso (y 3..7)
  p.push(B(0, 3, 0, 5, 4, 3, o.torso));
  if (o.trim) {
    p.push(B(-0.9, 3.4, 1.45, 0.6, 3.6, 0.2, o.trim));
    p.push(B(0.9, 3.4, 1.45, 0.6, 3.6, 0.2, o.trim));
  }
  if (o.belt) p.push(B(0, 4.2, 0, 5.2, 0.9, 3.2, o.belt));
  // Head (y 7..13)
  p.push(B(0, 7, 0, 6, 6, 6, skin));
  if (paper) {
    // Paper spirit (rank 0): the chosen look from day one, plus an ofuda talisman tucked in the hair.
    p.push(B(-3.55, 9.2, 1.4, 0.2, 3.4, 1.4, '#f5f1e6'));
    p.push(B(-3.68, 9.8, 1.4, 0.1, 1.8, 0.35, '#d62828'));
  }
  // Big anime eyes
  for (const s of [-1, 1]) {
    p.push(B(s * 1.45, 8.6, 3.0, 1.3, 2.0, 0.2, look.eyes));
    p.push(B(s * 1.45, 9.9, 3.05, 1.3, 0.7, 0.2, '#1a1426'));
    p.push(B(s * 1.45 - 0.3, 10.0, 3.12, 0.45, 0.45, 0.2, '#ffffff'));
    p.push(B(s * 2.35, 8.1, 3.0, 0.9, 0.45, 0.2, '#ff9fb3'));
  }
  p.push(B(0, 7.9, 3.0, 0.7, 0.3, 0.2, '#7a3b3b'));
  // Beard (the mouth is drawn again in front of it so the face keeps its smile)
  const beard = look.beard ?? 'none';
  if (beard !== 'none') {
    if (beard === 'mustache' || beard === 'goatee' || beard === 'short' || beard === 'full') p.push(B(0, 8.25, 3.12, 2.8, 0.5, 0.3, hc));
    if (beard === 'goatee') p.push(B(0, 6.5, 3.0, 1.8, 1.4, 0.6, hc));
    if (beard === 'short') {
      p.push(B(0, 6.9, 3.05, 5.2, 1.1, 0.5, hc));
      for (const s of [-1, 1]) p.push(B(s * 2.75, 7.4, 1.6, 0.6, 1.8, 2.8, hc));
    }
    if (beard === 'full') {
      p.push(B(0, 5.9, 2.5, 5.6, 2.3, 1.6, hc));
      for (const s of [-1, 1]) p.push(B(s * 2.85, 6.6, 1.4, 0.7, 2.8, 3.4, hc));
    }
    p.push(B(0, 7.9, 3.36, 0.7, 0.3, 0.1, '#7a3b3b'));
  }
  if (look.hair === 'bald') {
    // Bald: a little shine on top, nothing else.
    p.push(B(-1, 12.95, 0.6, 1.4, 0.1, 1.4, '#ffffff'));
    return headwear(p, head);
  }
  // Hair
  p.push(B(0, 12.4, 0, 6.5, 1.4, 6.5, hc));
  p.push(B(0, 8.2, -2.95, 6.5, 5.4, 1.1, hc));
  for (const s of [-1, 1]) p.push(B(s * 3.05, 9.4, -0.4, 0.7, 3.6, 5.6, hc));
  p.push(B(0, 11.6, 3.0, 6.5, 1.2, 0.6, hc));
  p.push(B(-1.9, 10.7, 3.0, 1.6, 1.0, 0.6, hc));
  p.push(B(0.6, 10.9, 3.0, 1.4, 0.8, 0.6, hc));
  p.push(B(2.4, 10.5, 3.0, 1.0, 1.2, 0.6, hc));
  const r = seeded(`hair${look.hair}${hc}`);
  switch (look.hair) {
    case 'spiky':
      for (let i = 0; i < 7; i++) p.push(B(-2.4 + r() * 4.8, 13.6, -2.4 + r() * 4.8, 1.3, 1.2 + r() * 1.6, 1.3, hc));
      for (const s of [-1, 1]) p.push(B(s * 3.4, 11.5, -1, 1, 1.4, 1.4, hc));
      break;
    case 'bob':
      for (const s of [-1, 1]) p.push(B(s * 3.1, 7.6, 0, 0.8, 3, 5, hc));
      p.push(B(0, 7.4, -2.95, 6.5, 1.2, 1.1, hc));
      break;
    case 'long':
      p.push(B(0, 3.6, -2.7, 6.4, 5, 1.0, hc));
      for (const s of [-1, 1]) p.push(B(s * 3.05, 6.4, -0.6, 0.7, 3.2, 3.8, hc));
      break;
    case 'twintails':
      for (const s of [-1, 1]) {
        p.push(B(s * 3.9, 10.6, -1.2, 1.4, 1.4, 1.4, '#ff6fae'));
        p.push(B(s * 4.1, 5.2, -1.4, 1.7, 5.6, 1.7, hc));
        p.push(B(s * 4.1, 4.4, -1.4, 1.2, 1, 1.2, hc));
      }
      break;
    case 'curly':
    case 'curly_long':
      // Round curls all over the top and around the sides.
      for (let x = -2.6; x <= 2.6; x += 1.3) for (let z = -2.6; z <= 2.6; z += 1.3) p.push(B(x + (r() - 0.5) * 0.3, 13.4 + r() * 0.6, z, 1.4, 1.3, 1.4, hc));
      for (const s of [-1, 1]) for (let y = 8.6; y <= 12; y += 1.2) p.push(B(s * 3.45, y, -0.8 + (r() - 0.5), 1.0, 1.2, 1.2, hc));
      for (let x = -2.4; x <= 2.4; x += 1.2) p.push(B(x, 11.9, 3.2, 1.1, 1.1, 0.8, hc));
      if (look.hair === 'curly_long') {
        for (let y = 4.2; y < 8.5; y += 1.10) {
          for (const side of [-1, 1]) {
            p.push(B(side * (3.25 + r() * 0.25), y, 0.9 + r() * 0.2, 1.30, 1.32, 2.5, hc));
          }
          for (let x = -2.8; x <= 2.8; x += 1.4) p.push(B(x, y, -2.88, 1.6, 1.30, 1.7, hc));
        }
      }
      break;
    case 'bun':
      p.push(B(0, 13.6, -1.2, 2.8, 2.4, 2.8, hc));
      p.push(B(0, 13.5, -1.2, 3.1, 0.5, 3.1, '#e63946'));
      break;
    default: // messy
      for (let i = 0; i < 6; i++) p.push(B(-2.6 + r() * 5.2, 13.5, -2.6 + r() * 5.2, 1.6, 0.8 + r(), 1.6, hc));
      p.push(B(-3.3, 11.8, 2.2, 1, 1, 1, hc));
  }
  return headwear(p, head);
}

/** Hats and headbands drawn over the head (shared by every hair style, bald included). */
function headwear(p: Part[], head: string | null): Part[] {
  // Headwear
  switch (head) {
    case 'hachimaki':
      p.push(B(0, 11.3, 0, 6.8, 0.8, 6.8, '#ffffff'));
      p.push(B(0, 11.25, 3.42, 1, 0.9, 0.2, '#e5484d'));
      p.push(B(-1.2, 10.4, -3.6, 0.6, 1.6, 0.4, '#ffffff'));
      p.push(B(0.2, 10.2, -3.6, 0.6, 1.8, 0.4, '#ffffff'));
      break;
    case 'kasa':
      p.push(B(0, 13.3, 0, 11, 0.7, 11, '#d8b46a'));
      p.push(B(0, 14, 0, 7.6, 0.8, 7.6, '#cfa65a'));
      p.push(B(0, 14.8, 0, 4.4, 0.8, 4.4, '#c49a50'));
      p.push(B(0, 15.6, 0, 1.6, 0.6, 1.6, '#b08640'));
      break;
    case 'kitsune_mask':
      p.push(B(3.45, 8.8, 0.2, 0.6, 3.4, 3.4, '#fafafa'));
      p.push(B(3.8, 10.1, 1.1, 0.2, 0.5, 0.9, '#d62828'));
      p.push(B(3.8, 10.1, -0.7, 0.2, 0.5, 0.9, '#d62828'));
      p.push(B(3.45, 12.2, 1.3, 0.6, 1.2, 0.8, '#fafafa'));
      p.push(B(3.45, 12.2, -0.9, 0.6, 1.2, 0.8, '#fafafa'));
      break;
    case 'cat_ears':
      for (const s of [-1, 1]) {
        p.push(B(s * 2.1, 13.6, 0.4, 1.8, 1.9, 1.1, '#2b2b2b'));
        p.push(B(s * 2.1, 13.8, 0.98, 0.9, 1.1, 0.2, '#ff9fb3'));
      }
      break;
    case 'oni_horns':
      for (const s of [-1, 1]) {
        p.push(B(s * 1.9, 13.6, 0.6, 1.2, 1.4, 1.2, '#e5484d'));
        p.push(B(s * 2.1, 15, 0.6, 0.7, 1.1, 0.7, '#ffd166'));
      }
      break;
    case 'festival_mask':
      p.push(B(-3.45, 8.8, 0.2, 0.6, 3.4, 3.4, '#ffe8a3'));
      p.push(B(-3.8, 10.3, 1.0, 0.2, 0.5, 0.6, '#1a1426'));
      p.push(B(-3.8, 10.3, -0.6, 0.2, 0.5, 0.6, '#1a1426'));
      p.push(B(-3.8, 9.1, 0.2, 0.2, 0.7, 0.7, '#e5484d'));
      break;
    case 'halo':
      p.push(B(0, 15.6, -2.2, 5, 0.6, 0.7, '#ffe066'));
      p.push(B(0, 15.6, 2.2, 5, 0.6, 0.7, '#ffe066'));
      p.push(B(-2.2, 15.6, 0, 0.7, 0.6, 3.8, '#ffe066'));
      p.push(B(2.2, 15.6, 0, 0.7, 0.6, 3.8, '#ffe066'));
      break;
  }
  return p;
}

/** A leg hanging from the hip (origin at the hip, extends down 3 voxels). */
export function characterLeg(outfit: string | null): Part[] {
  const o = outfitOf(outfit);
  const w = o.wideLegs ? 2.6 : 2;
  return [B(0, -3, 0, w, 2.4, w, o.legs), B(0, -3, 0.2, 2, 0.7, 2.4, '#3a2b2b')];
}

/** An arm hanging from the shoulder (origin at the shoulder). */
export function characterArm(outfit: string | null, skin: string): Part[] {
  const o = outfitOf(outfit);
  return [B(0, -2.4, 0, 1.6, 2.4, 1.6, o.sleeve), B(0, -3.4, 0, 1.4, 1.1, 1.4, skin)];
}

export function accessoryParts(id: string | null): Part[] {
  switch (id) {
    case 'fan':
      return [B(0, -4.2, 1.2, 0.3, 0.8, 0.3, '#5a3a2a'), B(0, -4.4, 2.4, 0.3, 2.8, 2.4, '#ff8fab'), B(0, -3.2, 2.4, 0.32, 0.4, 2.4, '#ffffff')];
    case 'lantern':
      return [B(0, -4.0, 1.2, 0.3, 0.3, 1.6, '#5a3a2a'), B(0, -6.2, 2.0, 1.8, 2.2, 1.8, '#ff9f1c'), B(0, -6.4, 2.0, 1.4, 0.3, 1.4, '#3a2b2b')];
    case 'scroll':
      return [B(0, -4.6, 1.2, 1.2, 1.2, 3.4, '#f1e3c2'), B(0, -4.6, 1.2, 1.3, 1.3, 0.4, '#b5651d')];
    case 'bokken':
      return [B(0, -4.2, 1.0, 0.7, 0.7, 7.5, '#a0703c'), B(0, -4.35, 2.0, 1.2, 1.0, 0.3, '#2b2b2b')];
    case 'spirit_orb':
      return [B(1.6, -2.0, 1.6, 1.8, 1.8, 1.8, '#7ee0ff')];
    case 'goldfish_bag':
      return [B(0, -4.4, 1.2, 0.3, 1, 0.3, '#e5484d'), B(0, -6.6, 1.6, 2.2, 2.4, 2.2, '#bde0fe'), B(0, -6.0, 1.8, 0.9, 0.6, 0.5, '#ff7b54')];
    default:
      return [];
  }
}

// ---------------------------------------------------------------------------
// Pets (origin at feet)

export function petParts(id: string): Part[] {
  const seasonal: Record<string, string> = {
    ltd_snow_fox: 'kitsune', ltd_lucky_crane: 'kitsune', ltd_silver_tanuki: 'tanuki', ltd_sakura_rabbit: 'moon_rabbit',
  };
  id = seasonal[id] ?? id;
  switch (id) {
    case 'ltd_uguisu':
      return [
        // A ground-perching bush warbler: olive back, cream throat and a long, narrow tail.
        ...[-1, 1].flatMap((side) => [
          B(side * 0.7, 0, 0.2, 0.5, 0.3, 1.5, '#a27b59'),
          B(side * 0.7, 0.2, 0, 0.4, 1.1, 0.4, '#835e47'),
        ]),
        B(0, 1.05, 0, 2.7, 2.5, 3.6, '#9a9a61'),
        B(0, 1.2, 1.3, 2.25, 1.8, 1.6, '#dbcca0'),
        B(0, 2.85, 1.1, 2.45, 2.2, 2.5, '#8b8c53'),
        B(0, 4.94, 1.05, 1.95, 0.34, 1.85, '#9b9861'),
        B(0, 2.9, 2.16, 2, 0.82, 0.58, '#eee2bb'),
        B(0, 3.78, 2.62, 0.68, 0.42, 0.95, '#795c3a'),
        B(0, 3.86, 3.19, 0.42, 0.24, 0.32, '#584735'),
        ...[-1, 1].flatMap((side) => [
          B(side * 1.35, 2.05, -0.3, 0.55, 1.1, 3.1, '#757745'),
          B(side * 1.55, 2.64, -0.35, 0.28, 0.23, 1.75, '#8e9260'),
          B(side * 1.28, 3.9, 1.72, 0.12, 0.46, 0.46, '#282c22'),
          B(side * 1.35, 4.15, 1.82, 0.04, 0.14, 0.13, '#fff0d1'),
          B(side * 1.24, 4.38, 1.6, 0.1, 0.18, 1, '#d5c793'),
        ]),
        B(0, 2.3, -2.1, 1.5, 0.72, 2.35, '#787848'),
        B(0, 2.62, -3.55, 1, 0.48, 1.75, '#6a6d40'),
      ];
    case 'neko':
      return [
        B(0, 1, 0, 3, 2.4, 4.4, '#f4a261'),
        B(0, 2.4, 2.4, 3.2, 2.8, 2.8, '#f4a261'),
        B(-1, 5.2, 2.6, 0.9, 1, 0.9, '#f4a261'),
        B(1, 5.2, 2.6, 0.9, 1, 0.9, '#f4a261'),
        B(-0.7, 3.8, 3.82, 0.5, 0.6, 0.2, '#1a1426'),
        B(0.7, 3.8, 3.82, 0.5, 0.6, 0.2, '#1a1426'),
        B(0, 3.2, 3.82, 0.5, 0.3, 0.2, '#ff9fb3'),
        B(0, 2.4, -2.6, 0.8, 3, 0.8, '#e07b39'),
        ...[-1, 1].flatMap((s) => [B(s * 0.9, 0, 1.4, 0.9, 1, 0.9, '#f4a261'), B(s * 0.9, 0, -1.4, 0.9, 1, 0.9, '#f4a261')]),
      ];
    case 'tanuki':
      return [
        B(0, 1, 0, 3.6, 2.8, 4.4, '#8b6b4a'),
        B(0, 2.6, 2.4, 3.4, 2.8, 2.8, '#8b6b4a'),
        B(0, 3.6, 3.82, 3.0, 0.9, 0.2, '#3a2b20'),
        B(-0.7, 3.9, 3.9, 0.5, 0.5, 0.2, '#ffffff'),
        B(0.7, 3.9, 3.9, 0.5, 0.5, 0.2, '#ffffff'),
        B(-1.1, 5.4, 2.6, 0.9, 0.8, 0.8, '#6b4f36'),
        B(1.1, 5.4, 2.6, 0.9, 0.8, 0.8, '#6b4f36'),
        B(0, 1.6, -2.9, 1.8, 1.8, 1.8, '#6b4f36'),
        B(0, 1.6, -3.9, 1.8, 1.8, 0.6, '#3a2b20'),
        ...[-1, 1].flatMap((s) => [B(s * 1, 0, 1.4, 1, 1, 1, '#3a2b20'), B(s * 1, 0, -1.4, 1, 1, 1, '#3a2b20')]),
      ];
    case 'shiba':
      return [
        B(0, 1.2, 0, 3, 2.4, 4.8, '#e9a15b'),
        B(0, 1.2, 1.2, 2.2, 1.4, 2.4, '#fff4e6'),
        B(0, 2.6, 2.6, 3, 2.6, 2.6, '#e9a15b'),
        B(0, 2.6, 3.9, 1.6, 1.2, 1, '#fff4e6'),
        B(0, 3.5, 4.45, 0.6, 0.4, 0.2, '#1a1426'),
        B(-0.7, 4.1, 3.92, 0.45, 0.5, 0.2, '#1a1426'),
        B(0.7, 4.1, 3.92, 0.45, 0.5, 0.2, '#1a1426'),
        B(-0.9, 5.2, 2.6, 0.9, 1.1, 0.8, '#e9a15b'),
        B(0.9, 5.2, 2.6, 0.9, 1.1, 0.8, '#e9a15b'),
        B(0, 3.4, -2.6, 1.4, 1.4, 1.2, '#e9a15b'),
        B(0, 4.6, -2.2, 1.2, 1, 1, '#fff4e6'),
        ...[-1, 1].flatMap((s) => [B(s * 0.9, 0, 1.6, 0.9, 1.2, 0.9, '#e9a15b'), B(s * 0.9, 0, -1.6, 0.9, 1.2, 0.9, '#e9a15b')]),
      ];
    case 'kitsune':
      return [
        B(0, 1.2, 0, 3, 2.6, 5, '#ff7b00'),
        B(0, 1.2, 1.4, 2.2, 1.6, 2, '#fff4e6'),
        B(0, 2.8, 2.8, 3.2, 2.8, 2.8, '#ff7b00'),
        B(0, 2.8, 4.4, 1.6, 1.2, 1.2, '#fff4e6'),
        B(0, 3.6, 5.0, 0.6, 0.4, 0.2, '#1a1426'),
        B(-0.7, 4.3, 4.22, 0.5, 0.5, 0.2, '#1a1426'),
        B(0.7, 4.3, 4.22, 0.5, 0.5, 0.2, '#1a1426'),
        B(-1, 5.6, 2.8, 1, 1.6, 0.8, '#ff7b00'),
        B(1, 5.6, 2.8, 1, 1.6, 0.8, '#ff7b00'),
        B(0, 2.4, -3.6, 2.4, 2.4, 3.2, '#ff7b00'),
        B(0, 3.4, -5.4, 2, 2, 1.6, '#fff4e6'),
        ...[-1, 1].flatMap((s) => [B(s * 0.9, 0, 1.8, 0.9, 1.2, 0.9, '#2b2b2b'), B(s * 0.9, 0, -1.6, 0.9, 1.2, 0.9, '#2b2b2b')]),
      ];
    case 'baby_dragon':
      return [
        B(0, 2, 0, 3.2, 3, 4.6, '#4cc9f0'),
        B(0, 2.2, 1.2, 2.2, 2.2, 2, '#caf0f8'),
        B(0, 4.2, 2.6, 3.2, 3, 3.2, '#4cc9f0'),
        B(-0.8, 5.6, 4.22, 0.6, 0.7, 0.2, '#1a1426'),
        B(0.8, 5.6, 4.22, 0.6, 0.7, 0.2, '#1a1426'),
        B(-1, 7.2, 2.2, 0.6, 1.4, 0.6, '#ffd166'),
        B(1, 7.2, 2.2, 0.6, 1.4, 0.6, '#ffd166'),
        B(-2.8, 4, -0.4, 2.6, 0.4, 3, '#90e0ef'),
        B(2.8, 4, -0.4, 2.6, 0.4, 3, '#90e0ef'),
        B(0, 2.6, -3.4, 1.4, 1.4, 2.6, '#4cc9f0'),
        B(0, 3.2, -4.8, 0.8, 0.8, 1.4, '#4cc9f0'),
      ];
    case 'red_panda':
      return [
        B(0, 1, 0, 3, 2.4, 4.4, '#c1440e'),
        B(0, 2.4, 2.4, 3.2, 2.8, 2.8, '#c1440e'),
        B(0, 2.6, 3.82, 2.4, 1.2, 0.2, '#fff4e6'),
        B(-0.7, 3.7, 3.85, 0.5, 0.5, 0.2, '#1a1426'),
        B(0.7, 3.7, 3.85, 0.5, 0.5, 0.2, '#1a1426'),
        B(-1.2, 5.2, 2.4, 1, 0.9, 0.8, '#fff4e6'),
        B(1.2, 5.2, 2.4, 1, 0.9, 0.8, '#fff4e6'),
        B(0, 1.8, -3.2, 1.6, 1.6, 2.6, '#c1440e'),
        B(0, 1.8, -4.2, 1.7, 1.7, 0.6, '#5a2a0a'),
        ...[-1, 1].flatMap((s) => [B(s * 0.9, 0, 1.4, 0.9, 1, 0.9, '#2b1a14'), B(s * 0.9, 0, -1.4, 0.9, 1, 0.9, '#2b1a14')]),
      ];
    case 'moon_rabbit':
      return [
        B(0, 1, 0, 3, 2.6, 3.6, '#e9ecff'),
        B(0, 2.6, 2, 2.8, 2.6, 2.6, '#e9ecff'),
        B(-0.8, 5.2, 2, 0.8, 3.2, 0.7, '#e9ecff'),
        B(0.8, 5.2, 2, 0.8, 3.2, 0.7, '#e9ecff'),
        B(-0.8, 5.6, 2.36, 0.4, 2.2, 0.1, '#ffc8dd'),
        B(0.8, 5.6, 2.36, 0.4, 2.2, 0.1, '#ffc8dd'),
        B(-0.6, 3.8, 3.32, 0.5, 0.6, 0.2, '#c2185b'),
        B(0.6, 3.8, 3.32, 0.5, 0.6, 0.2, '#c2185b'),
        B(0, 1.8, -2.2, 1.4, 1.4, 1.2, '#ffffff'),
        B(0, 8.6, 2, 1.4, 1.4, 0.3, '#ffe066'),
      ];
    default:
      return [B(0, 0, 0, 3, 3, 3, '#cccccc')];
  }
}

// ---------------------------------------------------------------------------
// Homes (origin at ground center, door faces +z). Footprint up to ~26 voxels.

/** Snow resting on the upper surfaces of a model (winter, or while it snows where the viewer is). */
export function snowCap(parts: readonly Part[]): Part[] {
  const top = Math.max(...parts.map((p) => p[1] + p[4]));
  const caps = parts
    .filter((p) => p[1] + p[4] >= top * 0.45 && p[3] * p[5] >= 6)
    .map((p): Part => [p[0] - 0.2, p[1] + p[4], p[2] - 0.2, p[3] + 0.4, 0.7, p[5] + 0.4, '#f4f8ff']);
  return [...parts, ...caps];
}

export function homeParts(tier: number, accent: string): Part[] {
  const p: Part[] = [];
  switch (tier) {
    case 0: {
      // Tent
      // Striped in the owner's color, so every tent can be told apart from afar.
      const c = '#e9e1cf';
      for (let i = 0; i < 6; i++) p.push(B(0, i * 1.6, 0, 14 - i * 2.3, 1.6, 14, i % 2 ? c : accent));
      p.push(B(0, 0, 7.05, 3, 5, 0.3, '#3a2b2b'));
      p.push(B(0, 9.6, 0, 0.8, 2, 0.8, '#8d6e4a'));
      p.push(B(0, 11.2, 0.8, 0.2, 1.6, 2, accent));
      break;
    }
    case 1: {
      // Thatched hut
      p.push(B(0, 0, 0, 16, 1, 14, '#8d6e4a'));
      p.push(B(0, 1, 0, 14, 7, 12, '#c9a66b'));
      for (const x of [-7, 7]) for (const z of [-6, 6]) p.push(B(x, 1, z, 1.2, 7, 1.2, '#6b4f3a'));
      p.push(B(0, 1, 6.05, 3.4, 5.4, 0.3, '#3a2b2b'));
      p.push(B(0, 4.6, 6.2, 3.8, 2, 0.3, accent));
      p.push(B(-4.5, 3.5, 6.05, 2.4, 2, 0.3, '#ffe8a3'));
      for (let i = 0; i < 5; i++) p.push(B(0, 8 + i * 1.4, 0, 18 - i * 3.4, 1.5, 16 - i * 2.2, i % 2 ? '#d8b46a' : '#c49a50'));
      break;
    }
    case 2: {
      // Minka farmhouse
      p.push(B(0, 0, 0, 22, 1.4, 18, '#6b4f3a'));
      p.push(B(0, 1.4, 0.5, 20, 0.6, 18, '#a0703c')); // engawa
      p.push(B(0, 2, -1, 18, 8, 14, '#efe6d2'));
      for (const x of [-9, -3, 3, 9]) p.push(B(x, 2, 6.1, 1, 8, 1, '#5a3a2a'));
      for (const x of [-9, 9]) p.push(B(x, 2, -7.9, 1, 8, 1, '#5a3a2a'));
      p.push(B(0, 6, 6.1, 18, 0.8, 0.8, '#5a3a2a'));
      p.push(B(0, 2, 6.1, 4, 5.6, 0.3, '#3a2b2b'));
      p.push(B(0, 5.2, 6.3, 4.4, 2.4, 0.3, accent));
      for (const x of [-6, 6]) p.push(B(x, 3.4, 6.1, 3.6, 2.6, 0.3, '#ffe8a3'));
      for (let i = 0; i < 6; i++) p.push(B(0, 10 + i * 1.5, -1, 24 - i * 3.8, 1.6, 20 - i * 2.6, i % 2 ? '#7a5b3a' : '#6a4d31'));
      p.push(B(0, 19, -1, 3, 1.5, 12, '#4a3524'));
      break;
    }
    case 3: {
      // Machiya: two storeys, lattice front, tiled roof
      p.push(B(0, 0, 0, 20, 1.2, 18, '#5a5a66'));
      p.push(B(0, 1.2, 0, 18, 8, 15, '#4a3a2e'));
      for (let x = -7.5; x <= 7.5; x += 1.5) p.push(B(x, 1.6, 7.6, 0.5, 6.8, 0.4, '#a0703c'));
      p.push(B(0, 2, 7.7, 3.6, 5.6, 0.3, accent));
      p.push(B(0, 9.2, 0.5, 21, 1.2, 17, '#3d4250'));
      p.push(B(0, 10.4, -0.5, 17, 6.5, 13, '#efe6d2'));
      for (const x of [-5, 0, 5]) p.push(B(x, 11.6, 6.1, 3, 3.6, 0.4, '#ffe8a3'));
      for (const x of [-5, 0, 5]) p.push(B(x, 11.6, 6.3, 0.3, 3.6, 0.3, '#5a3a2a'));
      for (let i = 0; i < 4; i++) p.push(B(0, 16.9 + i * 1.4, -0.5, 21 - i * 4.4, 1.4, 17 - i * 3, i % 2 ? '#3d4250' : '#2f3340'));
      p.push(B(-6, 1.2, 9, 1.2, 4, 1.2, '#2b2b2b'));
      p.push(B(-6, 5.2, 9, 2, 2.4, 2, '#ff6b35'));
      break;
    }
    default: {
      // Pagoda: 3 floors at tier 4, one more floor for every tier after that, forever.
      // Floors shrink gently and settle at a minimum width, so the tower keeps rising.
      const floors = Math.max(3, tier - 1);
      const grand = floors >= 10;
      p.push(B(0, 0, 0, 20, 1.6, 20, '#8a8a95'));
      if (floors > 6) p.push(B(0, 1.6, 0, 18, 0.8, 18, '#b5b5ad'));
      let y = 1.6;
      for (let i = 0; i < floors; i++) {
        const s = Math.max(7, 14 - i * (floors > 3 ? 7 / floors : 3));
        const wall = grand && i % 3 === 2 ? '#d4a017' : '#c2412d';
        // The first three floors are full height; extra floors are lower so tall towers stay in proportion.
        const h = i < 3 ? 6 : 4;
        p.push(B(0, y, 0, s, h, s, wall));
        for (const x of [-s / 2, s / 2]) for (const z of [-s / 2, s / 2]) p.push(B(x, y, z, 1, h, 1, '#7a1f12'));
        if (i === 0) {
          p.push(B(0, y, s / 2 + 0.05, 3.6, 5, 0.3, '#2b1a14'));
          p.push(B(0, y + 3.4, s / 2 + 0.3, 4, 2, 0.3, accent));
        } else {
          p.push(B(0, y + 1, s / 2 + 0.05, 2.4, Math.min(2.4, h - 1.5), 0.3, '#ffe8a3'));
          if (s > 9) p.push(B(0, y + 1, -s / 2 - 0.05, 2.4, Math.min(2.4, h - 1.5), 0.3, '#ffe8a3'));
        }
        y += h;
        p.push(B(0, y, 0, s + 6, 1.2, s + 6, grand ? '#3a2f55' : '#2f3340'));
        p.push(B(0, y + 1.2, 0, s + 2, 1, s + 2, '#3d4250'));
        // Upturned eave tips, a little touch of anime temple style.
        for (const x of [-(s + 6) / 2, (s + 6) / 2]) for (const z of [-(s + 6) / 2, (s + 6) / 2]) p.push(B(x, y + 1.0, z, 1, 1, 1, '#ffd166'));
        y += 2.2;
      }
      p.push(B(0, y, 0, 0.8, 7, 0.8, '#ffd166'));
      for (let i = 0; i < 4; i++) p.push(B(0, y + 1.5 + i * 1.3, 0, 2.2, 0.4, 2.2, '#ffd166'));
      if (grand) {
        // A golden crown and a floating jewel for towers of ten floors or more.
        p.push(B(0, y + 7, 0, 3.4, 1, 3.4, '#ffd166'));
        p.push(B(0, y + 9.5, 0, 1.6, 1.6, 1.6, '#7ee0ff'));
      }
    }
  }
  return p;
}

// ---------------------------------------------------------------------------
// Decorations (origin at ground center)

export function decorParts(id: string, season = 'sakura'): Part[] {
  const seasonal: Record<string, string> = {
    ltd_snow_lantern: 'stone_lantern', ltd_winter_camellia: 'bonsai', ltd_kadomatsu: 'bamboo',
    ltd_dragon_kite: 'koinobori', ltd_plum_tree: 'sakura_tree', ltd_setsubun_altar: 'bonsai',
    ltd_hina_dolls: 'bonsai', ltd_sakura_gate: 'torii',
  };
  id = seasonal[id] ?? id;
  // Forged items: shiny ones are gilded on a golden plinth, mythic ones turn starry violet-gold
  // on a plinth with a crystal (they also float, see Island).
  if (id.startsWith('shiny_') || id.startsWith('mythic_')) {
    const mythic = id.startsWith('mythic_');
    const base = decorParts(id.slice(mythic ? 'mythic_'.length : 'shiny_'.length), season);
    const lift = 0.8;
    const tint = mythic ? '#c9a0ff' : '#ffd166';
    const parts: Part[] = [
      B(0, 0, 0, 5.2, lift, 5.2, mythic ? '#5a2a9c' : '#e0b400'),
      ...base.map(([x, y, z, w, h, d, c]): Part => [x, y + lift, z, w, h, d, mix(shade(c, 1.12), tint, mythic ? 0.45 : 0.35)]),
    ];
    if (mythic) parts.push(B(0, lift, 0, 5.6, 0.3, 5.6, '#ffd166'));
    return parts;
  }
  const r = seeded(id);
  switch (id) {
    case 'ltd_kiri_seed_chest':
      return [
        B(0, 0, 0, 7.8, 0.55, 4.8, '#8e6349'),
        B(0, 0.55, 0, 7.4, 2.4, 4.4, '#ddb783'),
        B(0, 2.65, 0, 7.2, 0.36, 4.2, '#715243'),
        // The upright lid and paper seed packets keep the open chest legible at plot scale.
        B(0, 2.75, -1.94, 7.5, 3.7, 0.48, '#bd9266'),
        B(0, 3.15, -1.67, 6.7, 2.9, 0.15, '#edcc9c'),
        // A small paulownia crest, visible above the packets.
        B(0, 4.95, -1.53, 0.32, 0.74, 0.14, '#856278'),
        ...[-1, 1].map((side) => B(side * 0.36, 5.12, -1.53, 0.42, 0.35, 0.14, '#af899a')),
        B(0, 2.83, 1.98, 7.45, 0.48, 0.52, '#efcd99'),
        ...[-1, 1].flatMap((side) => [
          B(side * 3.48, 2.8, 0, 0.48, 0.52, 4.35, '#efcd99'),
          B(side * 2.7, 0.48, 2.22, 0.55, 2.43, 0.16, '#745547'),
        ]),
        ...[-2.2, 0, 2.2].flatMap((x, i) => [
          B(x, 3, 0.1, 1.7, 1.65 + i * 0.25, 0.46, '#f1dcaa'),
          B(x, 3.4 + i * 0.25, 0.35, 0.2, 0.66, 0.1, '#709163'),
          B(x - 0.24, 3.8 + i * 0.25, 0.35, 0.46, 0.25, 0.1, '#93a777'),
          B(x + 0.22, 3.98 + i * 0.25, 0.35, 0.42, 0.3, 0.1, ['#9975a3', '#6b9064', '#ae6655'][i]!),
        ]),
        B(0, 1.45, 2.26, 1.5, 0.7, 0.18, '#665549'),
        B(0, 1.62, 2.4, 0.87, 0.26, 0.2, '#deba6c'),
      ];
    case 'ltd_nishijin_loom':
      return [
        ...[-1, 1].flatMap((side) => [
          B(side * 3.25, 0, 0, 0.95, 0.65, 7, '#795541'),
          B(side * 3.25, 0.65, -2.6, 0.7, 7.65, 0.82, '#9d704e'),
          B(side * 3.25, 0.65, 2, 0.7, 3.7, 0.8, '#9d704e'),
          B(side * 3.25, 2.8, -0.3, 0.75, 0.55, 5.5, '#c09064'),
        ]),
        B(0, 7.7, -2.6, 7.6, 0.8, 0.9, '#c29360'),
        B(0, 3.5, 2, 7.65, 0.8, 0.9, '#71523f'),
        // Warp threads hang behind the beater; the finished indigo brocade hangs over the front beam.
        ...[-2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4].map((x) => B(x, 3.7, -2.6, 0.18, 4.05, 0.18, '#ebd8a1')),
        B(0, 3.65, -0.2, 5.2, 0.42, 4.68, '#535c8b'),
        B(0, 1.4, 2.55, 5.2, 2.68, 0.36, '#4a527e'),
        B(0, 1.75, 2.76, 5.2, 0.22, 0.12, '#d5ab5e'),
        ...[-1.5, 0, 1.5].flatMap((x) => [
          B(x, 2.5, 2.76, 0.98, 0.38, 0.12, '#e5b6a2'),
          B(x, 2.27, 2.76, 0.45, 0.85, 0.12, '#e5b6a2'),
        ]),
        B(0, 5, -2.5, 5.65, 0.45, 0.4, '#bd9867'),
        B(1.1, 4.1, 0.35, 2, 0.32, 0.55, '#d6af68'),
      ];
    case 'bamboo': {
      const p: Part[] = [];
      for (let i = 0; i < 5; i++) {
        const x = -3 + r() * 6;
        const z = -3 + r() * 6;
        const h = 14 + r() * 8;
        p.push(B(x, 0, z, 1, h, 1, '#5bb450'));
        for (let y = 3; y < h; y += 3.5) p.push(B(x, y, z, 1.2, 0.4, 1.2, '#3f8f3a'));
        p.push(B(x + 1, h - 3, z, 2.4, 0.4, 1, '#7ccf6a'));
      }
      return p;
    }
    case 'stone_lantern':
      return [
        B(0, 0, 0, 4, 1.2, 4, '#8f8f88'),
        B(0, 1.2, 0, 1.6, 3.4, 1.6, '#a8a8a0'),
        B(0, 4.6, 0, 3.4, 0.8, 3.4, '#9a9a92'),
        B(0, 5.4, 0, 2.6, 2.4, 2.6, '#b5b5ad'),
        B(0, 5.9, 0, 2.7, 1.4, 1.4, '#ffd27a'),
        B(0, 7.8, 0, 4.4, 1, 4.4, '#8f8f88'),
        B(0, 8.8, 0, 1.4, 1, 1.4, '#8f8f88'),
      ];
    case 'bonsai':
      return [
        B(0, 0, 0, 5, 1.8, 3.4, '#8c3b2a'),
        B(0, 1.8, 0, 0.9, 3.2, 0.9, '#6b4f3a'),
        B(0.9, 4, 0, 2, 0.8, 0.8, '#6b4f3a'),
        B(-1, 4.6, 0, 3.4, 1.6, 3, '#3f8f3a'),
        B(1.8, 5, 0.2, 2.6, 1.4, 2.4, '#4caf50'),
        B(0.2, 6.2, -0.2, 2.4, 1.2, 2.2, '#5bbf5f'),
      ];
    case 'wind_chime':
      return [B(0, 0, 0, 0.8, 9, 0.8, '#6b4f3a'), B(1.4, 8.4, 0, 3.6, 0.6, 0.6, '#6b4f3a'), B(2.6, 6, 0, 1.6, 1.8, 1.6, '#9ad0ec'), B(2.6, 4.4, 0, 0.4, 1.6, 0.4, '#ffffff'), B(2.6, 3.6, 0, 1, 0.9, 0.2, '#ff8fab')];
    case 'sakura_tree':
      return treeParts('sakura', season, 'small');
    case 'koi_pond': {
      const p: Part[] = [B(0, 0, 0, 12, 0.6, 9, '#7d7d76')];
      p.push(B(0, 0.2, 0, 10.4, 0.6, 7.4, '#3fa7d6'));
      p.push(B(-2, 0.82, 1, 2, 0.2, 0.9, '#ff7f3f'));
      p.push(B(2.5, 0.82, -1.5, 1.8, 0.2, 0.8, '#ffffff'));
      p.push(B(2.9, 0.83, -1.5, 0.6, 0.2, 0.8, '#ff4d4d'));
      p.push(B(-4, 0.82, -2, 1.6, 0.2, 1.6, '#4caf50'));
      for (let i = 0; i < 6; i++) p.push(B(-6 + r() * 12, 0.4, (r() > 0.5 ? 4 : -4.4) + r() * 0.4, 1.6, 1, 1.4, '#9a9a92'));
      return p;
    }
    case 'torii':
      return [
        B(-4.5, 0, 0, 1.4, 12, 1.4, '#d62828'),
        B(4.5, 0, 0, 1.4, 12, 1.4, '#d62828'),
        B(0, 9, 0, 11, 1, 1.2, '#d62828'),
        B(0, 11.6, 0, 14, 1.3, 1.8, '#2b2b2b'),
        B(0, 11, 0, 13, 0.8, 1.6, '#d62828'),
        B(0, 9.8, 0.75, 1.6, 1.8, 0.2, '#ffd166'),
        B(-4.5, 0, 0, 1.8, 1, 1.8, '#2b2b2b'),
        B(4.5, 0, 0, 1.8, 1, 1.8, '#2b2b2b'),
      ];
    case 'ramen_stall':
      return [
        B(0, 0, 0, 12, 5, 5, '#a0703c'),
        B(0, 5, 0, 12.6, 0.6, 5.6, '#6b4f3a'),
        B(-5.6, 5.6, -2.2, 0.8, 6, 0.8, '#6b4f3a'),
        B(5.6, 5.6, -2.2, 0.8, 6, 0.8, '#6b4f3a'),
        B(0, 11.4, 0, 14, 1, 7, '#e9c46a'),
        B(0, 12.4, 0, 12, 1, 5, '#d4a73c'),
        B(0, 9, 2.6, 11, 2.4, 0.3, '#e5484d'),
        B(-6.6, 8, 2.6, 1.6, 2.2, 1.6, '#ff6b35'),
        B(3, 5.6, 0.5, 1.8, 1.2, 1.8, '#f4f1ea'),
        B(-2.5, 0, 4, 1.6, 2.6, 1.6, '#6b4f3a'),
        B(2.5, 0, 4, 1.6, 2.6, 1.6, '#6b4f3a'),
      ];
    case 'arcade_cabinet':
      return [
        B(0, 0, 0, 4.6, 9, 4, '#7209b7'),
        B(0, 9, -0.6, 4.6, 2, 2.8, '#560bad'),
        B(0, 5, 2.05, 3.4, 3, 0.2, '#4cc9f0'),
        B(0, 3.6, 2.2, 4, 0.9, 1.2, '#3a0ca3'),
        B(-0.8, 4.5, 2.4, 0.6, 0.6, 0.6, '#ff006e'),
        B(0.8, 4.5, 2.4, 0.6, 0.6, 0.6, '#ffd166'),
        B(0, 9.4, 0.85, 4, 1.2, 0.2, '#f72585'),
      ];
    case 'golden_lantern':
      return [
        B(0, 0, 0, 4.4, 1.2, 4.4, '#b8860b'),
        B(0, 1.2, 0, 1.6, 4, 1.6, '#daa520'),
        B(0, 5.2, 0, 3.8, 0.8, 3.8, '#daa520'),
        B(0, 6, 0, 3, 3, 3, '#ffd166'),
        B(0, 9, 0, 4.8, 1, 4.8, '#b8860b'),
        B(0, 10, 0, 2, 1, 2, '#daa520'),
        B(0, 11, 0, 0.8, 1.2, 0.8, '#ffd166'),
      ];
    case 'firework_stand':
      return [
        B(0, 0, 0, 9, 4, 4, '#a0703c'),
        B(0, 4, -1.6, 9.6, 0.6, 1, '#6b4f3a'),
        B(-4.2, 4, 1.6, 0.6, 5, 0.6, '#6b4f3a'),
        B(4.2, 4, 1.6, 0.6, 5, 0.6, '#6b4f3a'),
        B(0, 9, 0, 10, 0.8, 5, '#f72585'),
        B(-2.5, 4.2, 0.5, 1, 2.4, 1, '#ffd166'),
        B(0, 4.2, 0.5, 1, 3, 1, '#4cc9f0'),
        B(2.5, 4.2, 0.5, 1, 2, 1, '#80ed99'),
      ];
    case 'daruma':
      return [B(0, 0, 0, 4, 4, 4, '#d62828'), B(0, 1.4, 2.02, 2.6, 2, 0.2, '#fff4e6'), B(-0.6, 2.2, 2.12, 0.5, 0.5, 0.2, '#1a1426'), B(0, 4, 0, 3, 1, 3, '#d62828'), B(0, 0.4, 2.05, 3, 0.4, 0.2, '#ffd166')];
    case 'maneki_neko':
    case 'golden_maneki': {
      const c = id === 'golden_maneki' ? '#ffd166' : '#ffffff';
      return [
        B(0, 0, 0, 3.6, 3, 3, c),
        B(0, 3, 0, 3.4, 3, 3, c),
        B(-1.1, 6, 0, 0.9, 1, 0.8, c),
        B(1.1, 6, 0, 0.9, 1, 0.8, c),
        B(-0.7, 4.4, 1.52, 0.5, 0.5, 0.2, '#1a1426'),
        B(0.7, 4.4, 1.52, 0.5, 0.5, 0.2, '#1a1426'),
        B(0, 2.6, 1.55, 3.4, 0.5, 0.2, '#e5484d'),
        B(0, 2.0, 1.6, 0.8, 0.8, 0.2, '#ffd166'),
        B(2, 4.2, 0.6, 0.9, 2.4, 0.9, c),
      ];
    }
    case 'teru_bozu':
      return [B(0, 0, 0, 0.6, 8, 0.6, '#6b4f3a'), B(1.4, 7.6, 0, 3, 0.4, 0.4, '#6b4f3a'), B(2.6, 5, 0, 2.6, 2.6, 2.6, '#f8f9fa'), B(2.6, 3.4, 0, 3.2, 1.6, 3.2, '#e9ecef'), B(2.2, 6.2, 1.32, 0.4, 0.4, 0.1, '#1a1426'), B(3, 6.2, 1.32, 0.4, 0.4, 0.1, '#1a1426')];
    case 'onigiri_lamp':
      return [B(0, 0, 0, 4, 1.5, 3, '#fafafa'), B(0, 1.5, 0, 3, 1.5, 3, '#fafafa'), B(0, 3, 0, 1.6, 1, 3, '#fafafa'), B(0, 0.4, 1.52, 2.6, 1.4, 0.2, '#1b4332')];
    case 'koinobori':
      return [
        B(0, 0, 0, 0.6, 16, 0.6, '#6b4f3a'),
        B(0.3, 14, -0.5, 6, 1.6, 1, '#3a86ff'),
        B(0.3, 11.5, -0.5, 5, 1.4, 1, '#e5484d'),
        B(0.3, 9.2, -0.5, 4, 1.2, 1, '#ffd166'),
        B(5.6, 14.3, -0.6, 0.6, 1, 1.2, '#ffffff'),
        B(-0.4, 16, -0.4, 1.4, 1, 1.4, '#ffd166'),
      ];
    case 'taiko_drum':
      return [B(0, 0, 0, 1, 2.5, 1, '#6b4f3a'), B(0, 2.5, 0, 5, 5, 3, '#a0522d'), B(0, 3, 1.52, 4, 4, 0.2, '#f1e3c2'), B(0, 4.6, 1.62, 1.2, 1.2, 0.2, '#d62828'), B(0, 2.5, -1.6, 5.4, 0.4, 0.4, '#ffd166')];
    case 'spirit_fox_statue':
      return [
        B(0, 0, 0, 5, 1.5, 4, '#9a9a92'),
        B(0, 1.5, 0, 3, 3, 4, '#fff4e6'),
        B(0, 4.5, 1, 2.8, 2.6, 2.6, '#fff4e6'),
        B(-0.8, 7, 1, 0.8, 1.4, 0.6, '#fff4e6'),
        B(0.8, 7, 1, 0.8, 1.4, 0.6, '#fff4e6'),
        B(0, 4.8, 2.32, 2.4, 0.4, 0.2, '#d62828'),
        B(0, 3.2, -2.4, 2, 3, 1.6, '#fff4e6'),
        B(0, 3.6, 1.6, 3.2, 0.6, 1.6, '#d62828'),
      ];
    // Album prizes: light voxel drafts until the graphics models arrive (docs/MODELLI-DA-FARE.md).
    case 'paired_lantern':
      return [[-3,0,-2,6,1,4,'#465557'], [-.5,1,-.5,1,7,1,'#765338'], [-3.5,7,-.55,7,1,1.1,'#846544'],
        ...[-2.6,2.6].flatMap((x): Part[] => [[x-.8,4,-.8,1.6,2.4,1.6,'#ffd68b'],[x-1.2,6.3,-1.1,2.4,.5,2.2,'#406666'],[x-.9,3.7,-.9,1.8,.4,1.8,'#ab6848']])];
    case 'album_aquarium':
      return [
        B(0, 0, 0, 6, 1, 3.6, '#b8860b'),
        B(0, 1, 0, 5.6, 3.6, 3.2, '#9ad0ec'),
        B(-1.2, 2.2, 0, 1.4, 0.8, 0.6, '#ff7b54'),
        B(1.2, 3.2, 0.4, 1.2, 0.7, 0.5, '#ffd166'),
        B(0, 4.6, 0, 6, 0.6, 3.6, '#daa520'),
      ];
    case 'album_scarecrow':
      return [
        B(0, 0, 0, 0.8, 7, 0.8, '#8b5a2b'),
        B(0, 4.6, 0, 6, 0.6, 0.6, '#8b5a2b'),
        B(0, 3, 0, 2.6, 3.2, 1.4, '#e9c46a'),
        B(0, 6.4, 0, 1.8, 1.8, 1.6, '#f4e3b2'),
        B(0, 8.2, 0, 3, 0.5, 3, '#c2a15a'),
        B(-1.6, 0, 1.6, 1, 1, 1, '#e76f51'),
      ];
    case 'album_cabinet':
      return [
        B(0, 0, 0, 5, 7, 2.6, '#8b5a2b'),
        B(0, 1.2, 1.35, 4.2, 1.8, 0.1, '#bde0fe'),
        B(0, 3.6, 1.35, 4.2, 1.8, 0.1, '#bde0fe'),
        B(-1, 4, 0.6, 0.9, 0.9, 0.9, '#d62828'),
        B(1, 1.6, 0.6, 0.9, 0.9, 0.9, '#ffd166'),
        B(0, 7, 0, 5.6, 0.6, 3, '#5a3a2a'),
      ];
    case 'album_kennel':
      return [
        B(0, 0, 0, 5, 3, 4, '#c2412d'),
        B(0, 0, 2.05, 1.8, 2, 0.1, '#2b1a14'),
        B(0, 3, 0, 6, 0.8, 5, '#3d4250'),
        B(0, 3.8, 0, 3.6, 1.6, 3, '#c2412d'),
        B(0, 5.4, 0, 4.4, 0.6, 3.8, '#3d4250'),
        B(0, 6, 0, 0.6, 1.2, 0.6, '#ffd166'),
      ];
    default:
      return [B(0, 0, 0, 3, 3, 3, '#cccccc')];
  }
}

/** Ground positions of decor spots on a plot (local tile units, front = +z). */
export const DECOR_SPOTS: readonly [number, number][] = [
  [-2.6, -1.2],
  [2.6, -1.2],
  [-2.6, 0.6],
  [2.6, 0.6],
  [-2.2, 2.2],
  [2.2, 2.2],
  [-1.2, -2.7],
  [1.2, -2.7],
];

// ---------------------------------------------------------------------------
// Trees

/** Only in spring a grove is of cherry trees: maples in autumn, bare branches with berries under the snow. */
export const leafy = (kind: 'sakura' | 'pine' | 'round', season: string) => (kind === 'sakura' && season !== 'sakura' ? 'round' : kind);
export function treeParts(kind: 'sakura' | 'pine' | 'round', season: string, size: 'small' | 'medium' | 'giant' = 'medium'): Part[] {
  const r = seeded(`${kind}${size}${season}`);
  const scale = size === 'giant' ? 3.2 : size === 'small' ? 0.7 : 1;
  const p: Part[] = [];
  const trunkH = 10 * scale;
  const tw = (size === 'giant' ? 2.4 : 1.6) * scale;
  const trunk = '#6b4f3a';
  p.push(B(0, 0, 0, tw, trunkH, tw, trunk));
  let leaf = '#4caf50';
  let leaf2 = '#5bbf5f';
  if (kind === 'sakura') {
    if (season === 'sakura') [leaf, leaf2] = ['#ffb7c5', '#ff9fb8'];
    else if (season === 'matsuri') [leaf, leaf2] = ['#57b65a', '#6fcf72'];
    else if (season === 'momiji') [leaf, leaf2] = ['#ff7a3d', '#e5484d'];
    else [leaf, leaf2] = ['#f2f6ff', '#dfe8f5'];
  } else if (kind === 'pine') {
    [leaf, leaf2] = season === 'yuki' ? ['#e9f1fb', '#2f6b3b'] : ['#2f6b3b', '#3a7d46'];
  } else if (season === 'momiji') [leaf, leaf2] = ['#f4a261', '#e76f51'];
  else if (season === 'yuki') [leaf, leaf2] = ['#eaf2fb', '#cfdced'];

  if (kind === 'pine') {
    for (let i = 0; i < 4; i++) p.push(B(0, trunkH * 0.5 + i * 3 * scale, 0, (12 - i * 3) * scale, 3 * scale, (12 - i * 3) * scale, i % 2 ? leaf : leaf2));
    return p;
  }
  // The giant tree: branches and a fluffy dome of small clusters.
  if (size === 'giant') {
    p.push(B(-3 * scale, trunkH * 0.7, 0, 6 * scale, tw * 0.6, tw * 0.6, trunk));
    p.push(B(2.5 * scale, trunkH * 0.8, 1, tw * 0.6, tw * 0.6, 5 * scale, trunk));
    p.push(B(0, 0, 0, tw * 1.8, 1.4 * scale, tw * 1.8, shade(trunk, 0.85)));
    const R = 8.5 * scale;
    for (let i = 0; i < 70; i++) {
      const th = r() * Math.PI * 2;
      const ph = Math.acos(1 - r() * 1.15);
      const rr = R * (0.75 + r() * 0.3);
      const w = (2.4 + r() * 2.4) * scale;
      const x = Math.sin(ph) * Math.cos(th) * rr;
      const z = Math.sin(ph) * Math.sin(th) * rr;
      const y = trunkH + 1 * scale + Math.cos(ph) * rr * 0.75;
      p.push(B(x, y, z, w, w * 0.8, w, r() > 0.45 ? leaf : leaf2));
    }
    p.push(B(0, trunkH + 1.5 * scale, 0, R * 1.5, R * 0.9, R * 1.5, leaf));
    return p;
  }
  const n = 9;
  for (let i = 0; i < n; i++) {
    const w = (4 + r() * 4) * scale;
    p.push(B((r() - 0.5) * 9 * scale, trunkH + (r() - 0.3) * 4 * scale, (r() - 0.5) * 9 * scale, w, (3 + r() * 2.4) * scale, w, r() > 0.5 ? leaf : leaf2));
  }
  p.push(B(0, trunkH + 1.5 * scale, 0, 9 * scale, 4 * scale, 9 * scale, leaf));
  return p;
}

// ---------------------------------------------------------------------------
// Public works (origin at ground center)

export function workParts(id: string): Part[] {
  switch (id) {
    case 'paper_lantern_post':
      return [B(0, 0, 0, 0.8, 10, 0.8, '#5a3a2a'), B(1.2, 9.4, 0, 2.6, 0.5, 0.5, '#5a3a2a'), B(2.2, 6.4, 0, 2.2, 3, 2.2, '#ff8a5b'), B(2.2, 6.2, 0, 1.6, 0.3, 1.6, '#2b2b2b'), B(2.2, 9.4, 0, 1.6, 0.3, 1.6, '#2b2b2b')];
    case 'well':
      return [
        B(0, 0, 0, 8, 4, 8, '#9a9a92'),
        B(0, 3.6, 0, 6, 0.6, 6, '#2f6fa3'),
        B(-3.4, 4, 0, 0.8, 7, 0.8, '#6b4f3a'),
        B(3.4, 4, 0, 0.8, 7, 0.8, '#6b4f3a'),
        B(0, 10.6, 0, 9.4, 0.8, 4, '#7a5b3a'),
        B(0, 11.4, 0, 7, 0.8, 3, '#6a4d31'),
        B(0, 7.5, 0, 6.4, 0.5, 0.5, '#5a3a2a'),
        B(0.6, 5.6, 0, 1.4, 1.6, 1.4, '#a0703c'),
      ];
    case 'notice_board':
      return [
        B(-4.5, 0, 0, 1, 11, 1, '#6b4f3a'),
        B(4.5, 0, 0, 1, 11, 1, '#6b4f3a'),
        B(0, 4, 0, 9, 6, 0.6, '#a0703c'),
        B(-2.5, 5, 0.35, 2.4, 3, 0.2, '#f1e3c2'),
        B(0.6, 6, 0.35, 2.2, 2.8, 0.2, '#fff3b0'),
        B(3, 4.8, 0.35, 1.8, 2.4, 0.2, '#ffd6e8'),
        B(0, 10.6, 0, 11, 1, 2.4, '#7a5b3a'),
      ];
    case 'shrine':
      return [
        B(0, 0, 0, 22, 2, 18, '#9a9a92'),
        B(0, 2, 0, 16, 1, 14, '#a0703c'),
        B(0, 3, -1, 14, 8, 10, '#f4f1ea'),
        ...[-7, 7].flatMap((x) => [B(x, 3, 4, 1.2, 8, 1.2, '#d62828'), B(x, 3, -6, 1.2, 8, 1.2, '#d62828')]),
        B(0, 3, 4.2, 4, 3, 1.4, '#6b4f3a'),
        B(0, 6.4, 4.4, 2.6, 2.6, 0.6, '#ffd166'),
        B(0, 11, -1, 20, 1.4, 16, '#2f6b3b'),
        B(0, 12.4, -1, 15, 1.4, 12, '#2a5e34'),
        B(0, 13.8, -1, 9, 1.4, 8, '#245030'),
        B(0, 15.2, -1, 18, 1, 1.4, '#ffd166'),
        B(-9, 0, 10, 3, 5, 3, '#a8a8a0'),
        B(9, 0, 10, 3, 5, 3, '#a8a8a0'),
        B(-9, 5, 10, 2.4, 2.4, 3.4, '#b5b5ad'),
        B(9, 5, 10, 2.4, 2.4, 3.4, '#b5b5ad'),
      ];
    case 'ramen_alley':
      return [...decorParts('ramen_stall'), ...decorParts('ramen_stall').map((q) => [q[0] + 15, q[1], q[2], q[3], q[4], q[5], q[6] === '#e5484d' ? '#3e63dd' : q[6]] as Part)];
    case 'onsen': {
      const p: Part[] = [B(0, 0, 0, 22, 1, 16, '#7d7d76'), B(0, 0.4, 0, 18, 1, 12, '#8fd3e8')];
      const r = seeded('onsen');
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        p.push(B(Math.cos(a) * 10, 0.6, Math.sin(a) * 7, 2.4 + r() * 1.6, 1.6 + r() * 1.6, 2.4, '#9a9a92'));
      }
      p.push(B(0, 0, -9, 20, 8, 1, '#a0703c'));
      p.push(B(0, 8, -9, 22, 1, 3, '#6a4d31'));
      p.push(B(-8, 1.4, 4, 2, 0.4, 3, '#ffffff'));
      return p;
    }
    case 'arcade_hall':
      return [
        B(0, 0, 0, 20, 12, 14, '#3a0ca3'),
        B(0, 12, 0, 21, 1.2, 15, '#240046'),
        B(0, 0, 7.05, 5, 7, 0.3, '#10002b'),
        B(0, 8.4, 7.1, 16, 3, 0.3, '#f72585'),
        B(-6.5, 2, 7.1, 3.6, 4, 0.3, '#4cc9f0'),
        B(6.5, 2, 7.1, 3.6, 4, 0.3, '#4cc9f0'),
        B(-9.8, 13.2, 6, 1, 4, 1, '#ffd166'),
        B(9.8, 13.2, 6, 1, 4, 1, '#ffd166'),
      ];
    case 'great_torii':
      return decorParts('torii').map((q) => [q[0] * 3, q[1] * 3, q[2] * 3, q[3] * 3, q[4] * 3, q[5] * 3, q[6]] as Part);
    case 'sky_pagoda':
      return homeParts(4, '#ffd166').map((q) => [q[0] * 1.8, q[1] * 1.8, q[2] * 1.8, q[3] * 1.8, q[4] * 1.8, q[5] * 1.8, q[6]] as Part);
    case 'sky_bridge': {
      const p: Part[] = [];
      for (let i = 0; i < 26; i++) {
        const z = i * 4;
        const sag = Math.sin((i / 25) * Math.PI) * -3;
        p.push(B(0, sag, z, 8, 0.8, 3.2, i % 2 ? '#a0703c' : '#8d6e4a'));
        if (i % 3 === 0) for (const x of [-4.2, 4.2]) p.push(B(x, sag, z, 0.6, 5, 0.6, '#6b4f3a'));
      }
      for (const x of [-4.2, 4.2]) for (let i = 0; i < 26; i++) p.push(B(x, Math.sin((i / 25) * Math.PI) * -3 + 4.4, i * 4, 0.3, 0.3, 4, '#d8b46a'));
      return p;
    }
    default:
      return [];
  }
}

// ---------------------------------------------------------------------------
// Yokai bosses: big, chunky, a little silly.

export function yokaiParts(id: string, color: string): Part[] {
  const dark = shade(color, 0.6);
  const p: Part[] = [B(0, 0, 0, 18, 16, 16, color), B(0, 16, 0, 14, 4, 12, dark)];
  // Eyes and mouth
  for (const s of [-1, 1]) {
    p.push(B(s * 4, 9, 8.05, 4, 4, 0.4, '#ffffff'));
    p.push(B(s * 4, 9.6, 8.3, 2, 2.4, 0.4, '#1a1426'));
  }
  p.push(B(0, 4, 8.05, 8, 2, 0.4, '#1a1426'));
  for (const x of [-3, 0, 3]) p.push(B(x, 5.2, 8.2, 1.4, 1, 0.4, '#ffffff'));
  switch (id) {
    case 'bakeneko':
      for (const s of [-1, 1]) p.push(B(s * 5.5, 20, 0, 4, 5, 4, color));
      p.push(B(0, 6, -11, 3, 3, 6, dark), B(0, 9, -15, 3, 8, 3, color));
      break;
    case 'kappa':
      p.push(B(0, 20, 0, 10, 1.4, 10, '#e9f5db'), B(0, 6, -9, 16, 12, 3, '#386641'));
      break;
    case 'tengu':
      p.push(B(0, 8, 10, 2.4, 2.4, 8, '#9d0208'), B(0, 20, 0, 16, 1.4, 16, '#2b2b2b'));
      for (const s of [-1, 1]) p.push(B(s * 14, 6, -2, 10, 12, 1.4, '#2b2b2b'));
      break;
    case 'nurikabe':
      p.push(B(0, 0, 0, 26, 22, 6, '#8d99ae'));
      for (let i = 0; i < 6; i++) p.push(B(-10 + i * 4, 18, 3.2, 2, 1, 0.4, '#d90429'));
      break;
    case 'jorogumo':
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) p.push(B(s * (11 + i), -6 + i * 2, -6 + i * 4, 10, 1.4, 1.4, dark));
      break;
    default:
      p.push(B(0, -6, 0, 22, 6, 20, '#0077b6'));
  }
  return p;
}

// ---------------------------------------------------------------------------

export function cloudParts(seed: string): Part[] {
  const r = seeded(seed);
  const p: Part[] = [];
  const n = 5 + Math.floor(r() * 6);
  for (let i = 0; i < n; i++) {
    const w = 8 + r() * 12;
    p.push(B((r() - 0.5) * 30, r() * 4, (r() - 0.5) * 14, w, 3 + r() * 4, w * 0.7, r() > 0.3 ? '#ffffff' : '#eef1ff'));
  }
  return p;
}

/** Familiars: small companions of the linked AIs (one model per species, tinted by `color`). `legend`: legendary form. */
export function familiarParts(species: string, color: string, legend = false): Part[] {
  const base = familiarBase(species, color);
  return legend ? [...base, ...legendParts(species, color)] : base;
}

/** What the legendary form adds: more tails, a second tail with a ghost flame, golden wings, horns and whiskers... */
function legendParts(species: string, color: string): Part[] {
  const gold = '#ffd166';
  switch (species) {
    case 'fox':
      // Two more tails fanned out, each with a golden tip.
      return [B(-1.3, 2.6, -2.4, 1.2, 1.2, 2, color), B(-1.8, 3, -3.4, 0.9, 0.9, 0.8, gold), B(1.3, 2.6, -2.4, 1.2, 1.2, 2, color), B(1.8, 3, -3.4, 0.9, 0.9, 0.8, gold), B(0, 2.6, -3.6, 1, 1, 0.8, gold)];
    case 'cat':
      // Nekomata: a second tail and two small purple ghost flames.
      return [B(0.9, 2.6, -2.6, 0.6, 2.4, 0.6, color), B(-0.9, 5.4, -2.6, 0.8, 0.9, 0.8, '#b98cff'), B(0.9, 5.4, -2.6, 0.8, 0.9, 0.8, '#b98cff')];
    case 'crane':
      return [B(-1.7, 2.6, -0.2, 0.5, 2, 3.2, gold), B(1.7, 2.6, -0.2, 0.5, 2, 3.2, gold), B(0, 7.6, 1.8, 1, 0.6, 1, gold)];
    case 'crow':
      // Great tengu: long red nose, a little tokin cap.
      return [B(0, 6.4, 3.4, 0.5, 0.5, 1.6, '#e5484d'), B(0, 7.6, 1.8, 0.8, 0.6, 0.8, '#1a1426'), B(-1.7, 2.6, -0.4, 0.4, 2.2, 3.6, shade(color, 0.2)), B(1.7, 2.6, -0.4, 0.4, 2.2, 3.6, shade(color, 0.2))];
    case 'tanuki':
      // The magic leaf on its head and a round belly.
      return [B(0, 5.2, 2.2, 1.6, 0.3, 1.2, '#5bb450'), B(0, 5.5, 2.2, 0.3, 0.6, 0.3, '#3f8f3a'), B(0, 1.2, 1.6, 2, 1.6, 0.6, '#e8d2b0')];
    case 'deer':
      return [B(-1.1, 6.6, 2.2, 0.4, 2.2, 0.4, gold), B(1.1, 6.6, 2.2, 0.4, 2.2, 0.4, gold), B(-1.6, 7.8, 2.2, 1, 0.4, 0.4, gold), B(1.6, 7.8, 2.2, 1, 0.4, 0.4, gold)];
    case 'koi':
      // A little sky dragon: horns, whiskers, a mane and a longer tail.
      return [B(-0.6, 4.2, 1.6, 0.3, 1.2, 0.3, gold), B(0.6, 4.2, 1.6, 0.3, 1.2, 0.3, gold), B(-1.3, 2.4, 2.4, 1, 0.2, 0.2, gold), B(1.3, 2.4, 2.4, 1, 0.2, 0.2, gold), B(0, 4.2, -0.6, 0.5, 0.8, 2.4, '#5bc0be'), B(0, 2.3, -4.2, 0.4, 1.8, 1.6, shade(color, -0.2))];
    case 'rabbit':
      // The moon mallet and a golden crescent.
      return [B(1.8, 1, 1.6, 0.3, 2.6, 0.3, '#8a6a4a'), B(1.8, 3.4, 1.6, 1.4, 1, 1, '#c9925a'), B(0, 1.2, -2.8, 1.6, 1.6, 0.3, gold)];
    default:
      // Wisps get a golden crown.
      return [B(0, 4.9, -0.3, 1.8, 0.5, 1.8, gold), B(-0.6, 5.4, -0.3, 0.4, 0.5, 0.4, gold), B(0.6, 5.4, -0.3, 0.4, 0.5, 0.4, gold)];
  }
}

function familiarBase(species: string, color: string): Part[] {
  const dark = shade(color, -0.35);
  const eye = '#1a1426';
  switch (species) {
    case 'crane':
    case 'crow':
      // A bird: body, neck, head with beak, folded wings, thin legs.
      return [
        B(0, 2, 0, 2.4, 2.2, 3.4, color),
        B(0, 4, 1.4, 1, 2.4, 1, color),
        B(0, 6, 1.8, 1.8, 1.6, 1.8, species === 'crane' ? color : dark),
        B(0, 6.3, 3, 0.5, 0.4, 1.2, species === 'crane' ? '#f2a900' : '#3a3a44'),
        B(-0.5, 6.6, 2.7, 0.4, 0.4, 0.2, eye),
        B(0.5, 6.6, 2.7, 0.4, 0.4, 0.2, eye),
        ...(species === 'crane' ? [B(0, 7.6, 1.8, 0.8, 0.4, 0.8, '#e5484d')] : []),
        B(-1.4, 2.4, -0.2, 0.4, 1.6, 3, dark),
        B(1.4, 2.4, -0.2, 0.4, 1.6, 3, dark),
        B(-0.5, 0, 0, 0.3, 2, 0.3, '#3a3a44'),
        B(0.5, 0, 0, 0.3, 2, 0.3, '#3a3a44'),
      ];
    case 'koi':
      // A floating sky koi.
      return [
        B(0, 2, 0, 2, 2.2, 4, color),
        B(0, 2.4, 1.6, 1.6, 1.4, 1.2, '#ffffff'),
        B(0, 2.1, -2.6, 0.4, 2.6, 1.6, dark),
        B(-0.7, 2.8, 1.8, 0.3, 0.4, 0.3, eye),
        B(0.7, 2.8, 1.8, 0.3, 0.4, 0.3, eye),
        B(0, 3.4, -0.4, 0.3, 1, 1.6, dark),
      ];
    case 'wisp':
      // A hitodama: a soft flame with a little face.
      return [
        B(0, 1.5, 0, 2.6, 2.6, 2.6, color),
        B(0, 3.6, -0.3, 1.8, 1.8, 1.8, shade(color, 0.25)),
        B(0, 5, -0.8, 0.9, 1.4, 0.9, shade(color, 0.45)),
        B(-0.5, 2.6, 1.32, 0.4, 0.5, 0.1, eye),
        B(0.5, 2.6, 1.32, 0.4, 0.5, 0.1, eye),
      ];
    default: {
      // Four-legged friends: fox, cat, tanuki, deer, rabbit.
      const ears: Part[] =
        species === 'rabbit'
          ? [B(-0.6, 5.4, 2.2, 0.6, 2.6, 0.5, color), B(0.6, 5.4, 2.2, 0.6, 2.6, 0.5, color)]
          : species === 'deer'
            ? [B(-0.9, 5.6, 2.2, 0.3, 1.8, 0.3, '#d8c3a5'), B(0.9, 5.6, 2.2, 0.3, 1.8, 0.3, '#d8c3a5')]
            : [B(-0.8, 5, 2.3, 0.8, 1.2, 0.6, color), B(0.8, 5, 2.3, 0.8, 1.2, 0.6, color)];
      const tail: Part[] =
        species === 'fox'
          ? [B(0, 2.4, -2.6, 1.4, 1.4, 2, color), B(0, 2.6, -3.6, 1, 1, 0.8, '#ffffff')]
          : species === 'rabbit'
            ? [B(0, 2, -2.3, 1, 1, 0.8, '#ffffff')]
            : species === 'tanuki'
              ? [B(0, 2.2, -2.5, 1.4, 1.4, 1.6, dark), B(0, 2.2, -3.1, 1.5, 0.5, 0.4, '#3a2a1f')]
              : [B(0, 2.6, -2.6, 0.6, 2.4, 0.6, color)];
      return [
        B(0, 1, 0, 2.6, 2.2, 4, color),
        B(0, 2.4, 2.2, 2.8, 2.6, 2.6, color),
        B(0, 2.8, 3.6, 1.4, 1, 0.6, species === 'fox' ? '#ffffff' : shade(color, 0.2)),
        B(-0.6, 3.6, 3.52, 0.4, 0.5, 0.2, eye),
        B(0.6, 3.6, 3.52, 0.4, 0.5, 0.2, eye),
        ...(species === 'tanuki' ? [B(0, 3.6, 3.5, 2.4, 0.8, 0.15, dark)] : []),
        ...ears,
        ...tail,
        ...[-1, 1].flatMap((s) => [B(s * 0.8, 0, 1.3, 0.7, 1, 0.7, dark), B(s * 0.8, 0, -1.3, 0.7, 1, 0.7, dark)]),
      ];
    }
  }
}

/** A Japanese grave (haka) for a familiar at rest: stepped base, upright stone, incense, flowers; the cap takes its color. */
export function tombParts(color: string): Part[] {
  const stone = '#9a9ea8';
  const light = '#b4b8c1';
  return [
    B(0, 0, 0, 9, 1.4, 7, '#7c808a'),
    B(0, 1.4, -0.6, 7, 1.4, 5, stone),
    B(0, 2.8, -1, 4.6, 7.4, 2.8, light),
    B(0, 10.2, -1, 5, 0.8, 3.2, shade(color, 0.85)),
    B(0, 2.8, 1.6, 2.2, 0.8, 1.2, '#5b5f69'),
    B(-0.5, 3.6, 1.6, 0.2, 1.8, 0.2, '#e8c07a'),
    B(0.5, 3.6, 1.6, 0.2, 1.4, 0.2, '#e8c07a'),
    B(-3.1, 1.4, 1.6, 1, 1.6, 1, '#5b5f69'),
    B(3.1, 1.4, 1.6, 1, 1.6, 1, '#5b5f69'),
    B(-3.1, 3, 1.6, 1.4, 0.8, 1.4, '#e5484d'),
    B(3.1, 3, 1.6, 1.4, 0.8, 1.4, '#ffd166'),
  ];
}

/** A small bamboo pen next to the home, where the familiars of AIs that are not working wait. */
export function penParts(): Part[] {
  const post = '#8a6a3a';
  const rail = '#c9a56a';
  const p: Part[] = [B(0, 0, 0, 11, 0.3, 9, '#9ccc65')];
  for (const [x, z] of [
    [-5, -4],
    [5, -4],
    [-5, 4],
    [5, 4],
    [0, -4],
    [0, 4],
    [-5, 0],
    [5, 0],
  ] as const)
    p.push(B(x, 0, z, 0.8, 3.4, 0.8, post));
  for (const y of [1.2, 2.6]) {
    p.push(B(0, y, -4, 10.4, 0.5, 0.4, rail), B(0, y, 4, 10.4, 0.5, 0.4, rail));
    p.push(B(-5, y, 0, 0.4, 0.5, 8.4, rail), B(5, y, 0, 0.4, 0.5, 8.4, rail));
  }
  return p;
}

/** A garden bed: soil, then a sprout, a bush, and ripe vegetables by stage (1-3). */
export function gardenParts(stage: number): Part[] {
  const p: Part[] = [B(0, 0, 0, 7, 0.8, 4, '#6b4a2f'), B(0, 0.8, 0, 6.4, 0.2, 3.4, '#4e3522')];
  // As tall as the sculpted beds, that are fitted to these.
  if (!stage) p.push(B(-2.4, 1, -0.8, 0.6, 1.4, 0.2, '#e0bd8a'));
  for (const x of [-2.2, 0, 2.2]) {
    if (stage === 1) p.push(B(x, 1, 0, 0.5, 0.8, 0.5, '#7ccf6a'));
    if (stage >= 2) p.push(B(x, 1, 0, 1.6, stage === 3 ? 1.8 : 2.6, 1.6, '#4caf50'));
    if (stage === 3) p.push(B(x, 2.8, 0, 0.9, 1.1, 0.9, x === 0 ? '#ff7849' : '#e5484d'));
  }
  return p;
}

/** A clan banner on a pole (winners of last week's clan war). */
export function bannerParts(color: string): Part[] {
  return [B(0, 0, 0, 0.6, 18, 0.6, '#8a6a4a'), B(2.6, 11, 0, 4.6, 6, 0.3, color), B(2.6, 10.4, 0, 4.6, 0.6, 0.4, shade(color, 0.7)), B(0, 18, 0, 1.2, 1.2, 1.2, '#ffd166')];
}

/** Event props: a night-market stall and the travelling spirit with its pack. */
export function eventParts(kind: 'night_market' | 'traveler'): Part[] {
  if (kind === 'night_market') {
    return [
      B(0, 0, 0, 10, 4, 5, '#8a5a3a'),
      B(0, 4, 0, 10.6, 0.6, 5.6, '#a0703c'),
      B(-4.6, 4.6, 2.4, 0.5, 5, 0.5, '#5b3a29'),
      B(4.6, 4.6, 2.4, 0.5, 5, 0.5, '#5b3a29'),
      B(0, 9.6, 1.2, 11.6, 1, 6.6, '#e5484d'),
      B(0, 10.6, 1.2, 9, 0.8, 4, '#c2185b'),
      B(-3, 7.2, 2.8, 1.4, 1.8, 1.4, '#ffd166'),
      B(0, 7.2, 2.8, 1.4, 1.8, 1.4, '#ffb347'),
      B(3, 7.2, 2.8, 1.4, 1.8, 1.4, '#ffd166'),
      B(-2.5, 4.6, 0, 1.6, 1, 1.6, '#ff7849'),
      B(2, 4.6, 0, 1.6, 1.2, 1.6, '#4f8cff'),
    ];
  }
  return [
    B(0, 0, 0, 3, 6, 2.4, '#3e4a6b'),
    B(0, 6, 0, 3.4, 3.2, 3.2, '#f5cfa8'),
    B(0, 9.2, 0, 7, 0.6, 7, '#d8b46a'),
    B(0, 9.8, 0, 3, 1.2, 3, '#c49a50'),
    B(-0.7, 7.4, 1.62, 0.4, 0.5, 0.1, '#1a1426'),
    B(0.7, 7.4, 1.62, 0.4, 0.5, 0.1, '#1a1426'),
    B(0, 3, -2.4, 3.6, 5, 2.4, '#8a5a3a'),
    B(0, 8.2, -2.4, 2.4, 1.2, 1.8, '#e5484d'),
    B(1.9, 0, 1, 0.3, 9, 0.3, '#5b3a29'),
  ];
}

/**
 * Trade workshop next to the home: one small building per trade (see WORKSHOP_NAMES), with more
 * details at each level (1-5): a sign, lanterns, a roof ornament, a banner and a golden crest.
 */
export function workshopParts(trade: string, level: number): Part[] {
  const wood = '#8a5a3a';
  const roof = { code: '#5b3a29', writing: '#3e63dd', research: '#12a594', design: '#d6409f', data: '#3a2a6b', ops: '#6b6b74', other: '#c49a50' }[trade] ?? '#5b3a29';
  const p: Part[] = [
    B(0, 0, 0, 8, 0.6, 6, '#a8a8a0'),
    B(0, 0.6, -0.6, 7, 4.4, 4.2, '#efe3c8'),
    B(-3.3, 0.6, 1.4, 0.6, 5, 0.6, wood),
    B(3.3, 0.6, 1.4, 0.6, 5, 0.6, wood),
    B(0, 5, 0, 8.6, 0.8, 6.4, roof),
    B(0, 5.8, 0, 6, 0.8, 4.4, shade(roof, 0.85)),
    B(0, 1.8, 1.55, 2.4, 2.4, 0.2, '#5b3a29'),
  ];
  // The tool of the trade, in front of the workshop.
  switch (trade) {
    case 'code': // forge: anvil and a glowing hearth
      p.push(B(-2, 0.6, 2.2, 1.8, 1, 1, '#4a4a52'), B(-2, 1.6, 2.2, 2.6, 0.6, 1.2, '#5c5c66'), B(2.2, 0.6, 2.2, 1.8, 1.4, 1.4, '#6b4a2f'), B(2.2, 2, 2.2, 1.2, 0.6, 1, '#ff7849'));
      break;
    case 'writing': // scribe: desk with a scroll and ink
      p.push(B(-1.6, 0.6, 2.2, 3, 1.4, 1.4, wood), B(-1.6, 2, 2.2, 2.4, 0.3, 1, '#f1e3c2'), B(-0.6, 2, 2.4, 0.4, 0.6, 0.4, '#1b1b1f'));
      break;
    case 'research': // scholar: stacked books
      p.push(B(-2, 0.6, 2.2, 1.8, 0.6, 1.2, '#e5484d'), B(-2, 1.2, 2.2, 1.6, 0.6, 1.1, '#3e63dd'), B(-2, 1.8, 2.2, 1.7, 0.6, 1.2, '#12a594'), B(2, 0.6, 2.2, 1.2, 2.4, 0.8, '#f1e3c2'));
      break;
    case 'design': // painter: easel with a canvas
      p.push(B(-2, 0.6, 2.3, 0.3, 3.6, 0.3, wood), B(-2, 2, 2.5, 2.4, 2, 0.2, '#ffffff'), B(-2.4, 2.6, 2.62, 0.8, 0.6, 0.05, '#ff7849'), B(-1.6, 2.4, 2.62, 0.6, 0.8, 0.05, '#4f8cff'));
      break;
    case 'data': // star reader: telescope
      p.push(B(-2, 0.6, 2.2, 0.4, 2, 0.4, '#5c5c66'), B(-1.6, 2.6, 2.2, 2.6, 0.8, 0.8, '#ffd166'), B(-0.4, 2.8, 2.2, 0.6, 0.5, 0.5, '#7ee0ff'));
      break;
    case 'ops': // guardian: shield and gong
      p.push(B(-2, 0.6, 2.2, 0.3, 2.8, 0.3, wood), B(-2, 2.2, 2.4, 1.8, 1.8, 0.2, '#c2412d'), B(2, 0.6, 2.2, 1.6, 2, 0.4, '#a0703c'), B(2, 1.2, 2.45, 1.2, 1.2, 0.1, '#ffd166'));
      break;
    default: // wanderer: a cart with bundles
      p.push(B(-1.6, 1, 2.3, 3, 1, 1.6, wood), B(-2.8, 0.4, 2.3, 0.4, 1.2, 1.8, '#5b3a29'), B(-1.6, 2, 2.3, 1.4, 1, 1.2, '#d8b46a'));
  }
  if (level >= 2) p.push(B(0, 4, 1.62, 3.4, 1, 0.2, '#f1e3c2'), B(0, 4.2, 1.74, 2.6, 0.6, 0.05, roof));
  if (level >= 3) p.push(B(-3.3, 3.2, 1.9, 0.9, 1.2, 0.9, '#ff9f1c'), B(3.3, 3.2, 1.9, 0.9, 1.2, 0.9, '#ff9f1c'));
  if (level >= 4) p.push(B(3.6, 6.6, -2, 0.3, 4, 0.3, wood), B(4.6, 8.2, -2, 1.8, 2.2, 0.2, roof));
  if (level >= 5) p.push(B(0, 6.6, 0, 1.4, 1.4, 1.4, '#ffd166'), B(0, 8, 0, 0.7, 0.7, 0.7, '#fff3a3'));
  return p;
}

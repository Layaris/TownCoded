import { RULES, type WorldSnapshot } from '@towncoded/shared';
import { BENCHES, LANTERN_POSTS, PLAZA_LIGHTS, plotToWorld } from './layout';
import { DECOR_SPOTS } from './models';
import { RADIUS, boxOf, touch, type Solid } from './touch';

export { RADIUS, boxOf, touch, type Solid } from './touch';

type Shape = readonly [half: number, deep: number, tall: number] | readonly [round: number, tall: number];
/** What the decorations take on the ground: half width, half depth, height; or, when round, radius and height. Missing: walked over (ponds, picnics, bridges). */
const DECOR: Readonly<Record<string, Shape>> = {
  bamboo: [0.3, 2.6], stone_lantern: [0.2, 1.2], bonsai: [0.3, 0.17, 0.9], wind_chime: [0.06, 1.1], sakura_tree: [0.16, 2], ramen_stall: [0.76, 0.42, 1.7],
  arcade_cabinet: [0.28, 0.28, 1.4], golden_lantern: [0.2, 1.5], firework_stand: [0.6, 0.28, 1.2], ltd_snow_lantern: [0.22, 1.2], ltd_winter_camellia: [0.3, 0.17, 0.9],
  ltd_kadomatsu: [0.32, 1.2], ltd_dragon_kite: [0.05, 2], ltd_plum_tree: [0.16, 1.5], ltd_setsubun_altar: [0.33, 0.18, 0.95], ltd_hina_dolls: [0.34, 0.21, 0.8],
  ltd_kiri_seed_chest: [0.47, 0.29, 0.8], ltd_nishijin_loom: [0.45, 0.32, 1], daruma: [0.23, 0.55], maneki_neko: [0.17, 0.7], golden_maneki: [0.17, 0.7], teru_bozu: [0.14, 1],
  onigiri_lamp: [0.17, 0.42], koinobori: [0.05, 2.1], taiko_drum: [0.36, 0.18, 0.9], spirit_fox_statue: [0.22, 0.28, 0.9], paired_lantern: [0.44, 0.13, 1],
  isle_snowman: [0.44, 1.4], isle_ghost_jar: [0.42, 1.1], isle_cup: [0.3, 1.5], gyotaku_board: [0.72, 0.08, 1.6], sky_bell: [0.6, 0.4, 1.9], path_sakura_tree: [0.35, 2.1],
  path_matsuri_goldfish: [0.62, 0.42, 1.7], path_matsuri_mikoshi: [0.6, 0.42, 1.9], path_momiji_moonview: [0.55, 0.36, 1.3], path_yuki_kotatsu: [0.47, 0.47, 0.5],
  path_yuki_kamakura: [0.75, 0.62, 0.8], album_aquarium: [0.36, 0.2, 0.67], album_scarecrow: [0.1, 1.1], album_cabinet: [0.34, 0.17, 0.9], album_kennel: [0.36, 0.3, 0.9],
  abyss_lantern: [0.26, 0.3],
};
/** Gates: one passes between their two posts. */
const GATES: Readonly<Record<string, number>> = { torii: 0.66, ltd_sakura_gate: 0.8 };
const LIVING = new Set(['sakura_tree', 'bamboo', 'bonsai']);

/**
 * The small things that stop a spirit on a walk: decorations of the gardens, benches, lamp posts, signs. Not there in runs,
 * duels and games, where the ground has to be the same for everybody.
 */
export function thingsOf(world: WorldSnapshot): Solid[] {
  const out: Solid[] = [];
  const box = (x: number, z: number, hx: number, hz: number, ry: number, h: number) => out.push({ x, z, r: Math.hypot(hx, hz), h, box: boxOf(hx, hz, ry), soft: true });
  const round = (x: number, z: number, r: number, h: number) => out.push({ x, z, r, h, soft: true });
  if (world.island.fair) for (const b of BENCHES) box(b.x, b.z, 0.62, 0.2, b.ry, 0.85);
  for (const p of PLAZA_LIGHTS) round(p.x, p.z, 0.2, 0.75);
  if (world.island.completed.includes('paper_lanterns')) for (const p of LANTERN_POSTS) round(p.x, p.z, 0.13, 1.35);
  for (const p of world.plots) {
    const front = plotToWorld(p.slot, 0, 1), middle = plotToWorld(p.slot, 0, 0);
    const ry = Math.atan2(front.x - middle.x, front.z - middle.z);
    const sign = plotToWorld(p.slot, 1.9, 2.1);
    box(sign.x, sign.z, 0.36, 0.07, ry, 0.86);
    for (const d of p.decor ?? []) {
      const spot = DECOR_SPOTS[d.spot];
      // Mythic ones float.
      if (!spot || d.spot >= RULES.islet.firstSpot || d.item.startsWith('mythic_')) continue;
      const id = d.item.replace(/^shiny_/, '');
      const at = plotToWorld(p.slot, spot[0], spot[1]);
      const gate = GATES[id];
      if (gate) {
        for (const side of [-gate, gate]) {
          const post = plotToWorld(p.slot, spot[0] + side, spot[1]);
          round(post.x, post.z, 0.09, 1.6);
        }
        continue;
      }
      const shape = DECOR[id];
      if (!shape) continue;
      // Drawn larger as they grow, or when they are rare.
      const grown = LIVING.has(id) ? 0.75 + Math.min(1, (d.age ?? 0) / 60) * 0.5 : RARE[id] ?? 1;
      if (shape.length === 2) round(at.x, at.z, shape[0] * grown, shape[1] * grown);
      else box(at.x, at.z, shape[0] * grown, shape[1] * grown, ry, shape[2] * grown);
    }
  }
  return out;
}
/** As Island.tsx draws them: the epic prizes of the capsules once and a half as large. */
const RARE: Readonly<Record<string, number>> = { golden_maneki: 1.5, spirit_fox_statue: 1.5 };

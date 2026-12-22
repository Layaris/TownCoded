import { existsSync, readFileSync, statSync } from 'node:fs';
import { ALBUM_BY_ID, CROPS, FISH, SKY_FISH, YOKAI } from '@towncoded/shared';
import { describe, expect, it } from 'vitest';
import { albumArt } from '../src/albumArt';
import { creatureFor } from '../src/three/creature';

const file = (url: string) => new URL(`../public${url.split('?')[0]}`, import.meta.url);

describe('yokai, ghost and fish', () => {
  it('each has its own sculpted model, light enough for a phone', () => {
    const models = [...YOKAI.map((y) => `yokai:${y.id}`), ...[...FISH, ...SKY_FISH].map((f) => `fish:${f.id}`), 'isle:ghost'];
    const urls = models.map((m) => creatureFor(m)?.url ?? m);
    for (const url of urls) {
      expect(existsSync(file(url)), url).toBe(true);
      expect(statSync(file(url)).size, url).toBeLessThan(320_000);
    }
    expect(new Set(urls).size).toBe(models.length);
  });

  it('every fish and vegetable of the album has its drawing', () => {
    for (const { id } of [...FISH, ...CROPS]) {
      expect(ALBUM_BY_ID.has(id)).toBe(true);
      expect(existsSync(file(albumArt(id))), id).toBe(true);
    }
  });

  it('the graveyard shows the same animals in stone and as ghosts', () => {
    const [alive, stone, ghost] = ['familiar:fox:#f08a4b', 'familiar:fox:#a7abb4::stone', 'familiar:fox:#f08a4b:legend:ghost'].map((m) => creatureFor(m)!);
    expect([alive!.finish, stone!.finish, ghost!.finish]).toEqual([undefined, 'stone', 'ghost']);
    expect(stone!.url).toBe(alive!.url);
    expect(ghost!.url).toBe(creatureFor('familiar:fox:#f08a4b:legend')!.url);
  });

  it('the heavy things on the island carry a coarse copy', () => {
    for (const name of ['attivita/bait_stall-v2', 'ambiente/familiar_pen-v2', 'ambiente/familiar_tomb-v2']) {
      const raw = readFileSync(file(`/assets/towncoded-3d-v1/${name}.glb`));
      const { meshes, accessors } = JSON.parse(raw.subarray(20, 20 + raw.readUInt32LE(12)).toString()) as { meshes: { name: string; primitives: { indices: number }[] }[]; accessors: { count: number }[] };
      const corners = (far: boolean) => meshes.filter((m) => (m.name === 'from-afar') === far).flatMap((m) => m.primitives).reduce((n, p) => n + accessors[p.indices]!.count, 0);
      expect(corners(true), name).toBeGreaterThan(0);
      expect(corners(true), name).toBeLessThan(corners(false) * 0.35);
    }
  });
});

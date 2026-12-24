import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FIGHT_STYLES, ITEMS, MOUNT_KINDS, NEXT_DUNGEONS, RULES, SEASON_THEMES } from '@towncoded/shared';
import { PACKS } from '../src/audio/packs';
import { SCALES, VERSE, answer, strings } from '../src/score';
import { singer } from '../src/nature';
import { twin } from '../src/audio/mixer';
import { SPECIALS } from '../src/three/fightStyles';

const publicDir = join(__dirname, '../public');
const clips = new Set(Object.values(PACKS).flatMap((p) => Object.keys(p.clips)));

describe('recordings', () => {
  it('are where packs.ts says, one after the other, each a whole MP3', () => {
    for (const { file, clips } of Object.values(PACKS)) {
      expect(existsSync(join(publicDir, file)), file).toBe(true);
      const bytes = readFileSync(join(publicDir, file));
      const cuts = Object.values(clips as Record<string, readonly (readonly [number, number])[]>).flat();
      let at = 0;
      for (const [from, size] of cuts) {
        expect(from).toBe(at);
        // The first bytes of an MPEG frame.
        expect(bytes[from]).toBe(0xff);
        expect(bytes[from + 1]! & 0xe0).toBe(0xe0);
        at += size;
      }
      expect(at).toBe(bytes.length);
    }
    expect(readdirSync(join(publicDir, 'assets/suoni')).length).toBe(Object.keys(PACKS).length);
  });
  it('stay light: what a first walk downloads, and all of them together', () => {
    const size = (file: string) => readFileSync(join(publicDir, file)).length / 1024;
    expect(size(PACKS.core.file)).toBeLessThan(300);
    // The pagoda is a place of its own: its voices come home only at its gate.
    const { abyss, dread, ...island } = PACKS;
    expect(size(abyss.file)).toBeLessThan(720);
    expect(size(dread.file)).toBeLessThan(640);
    expect(Object.values(island).reduce((sum, p) => sum + size(p.file), 0)).toBeLessThan(3600);
  });
  it('give a voice to every pet, mount, weapon and special move', () => {
    for (const i of ITEMS.filter((i) => i.slot === 'pet')) expect(clips, i.id).toContain(`pets/${i.id}`);
    for (const k of MOUNT_KINDS) for (const say of ['call', 'act']) expect(clips).toContain(`mounts/${k}.${say}`);
    for (const s of FIGHT_STYLES.filter((s) => s !== 'fists')) for (const b of ['swing', 'kick', 'hit', 'smash', 'strike']) expect(clips).toContain(`fight/${s}.${b}`);
    for (const s of Object.values(SPECIALS)) for (const half of ['rise', 'land']) expect(clips).toContain(`special/${s.kind}.${half}`);
    for (const k of Object.values(NEXT_DUNGEONS).flat()) expect(clips).toContain(`dread/${k}`);
    for (const k of Object.keys(RULES.abyss.next.lords)) expect(clips).toContain(`dread/${k}.last`);
  });
});

describe('the island by itself', () => {
  const heard = (o: Parameters<typeof singer>[0]) => new Set([...Array(200)].map(() => singer(o)?.clip));
  it('has birds by day, crickets by night and nobody in the rain', () => {
    expect(heard({ season: 'sakura', hour: 12 })).toEqual(new Set(['nature/song', 'nature/call']));
    expect(heard({ season: 'yuki', hour: 23 })).toEqual(new Set(['nature/cricket']));
    expect(heard({ season: 'momiji', hour: 23 })).toEqual(new Set(['nature/cricket', 'nature/bell']));
    for (const weather of ['rain', 'snow', 'storm']) expect(heard({ season: 'sakura', hour: 12, weather })).toEqual(new Set([undefined]));
  });
  it('never sings without a rest', () => {
    for (const hour of [2, 6, 12, 19]) for (let i = 0; i < 100; i++) expect(singer({ season: 'matsuri', hour })!.rest).toBeGreaterThan(2.9);
  });
});

describe('two copies of a sound in one instant', () => {
  it('are one sound, unless the second is much closer', () => {
    const heard = new Map();
    expect(twin(heard, 'fight/hit', 1, 0.5)).toBe(false);
    expect(twin(heard, 'fight/hit', 1.01, 0.5)).toBe(true);
    expect(twin(heard, 'fight/hit', 1.01, 0.9)).toBe(false);
    expect(twin(heard, 'fight/kick', 1.01, 0.5)).toBe(false);
    expect(twin(heard, 'fight/hit', 1.1, 0.5)).toBe(false);
  });
});

describe('verse of the music', () => {
  it('is answered by a flute in the scale of the season, over strings that never shout', () => {
    for (const season of SEASON_THEMES) {
      let notes = 0;
      for (let bar = 0; bar < VERSE; bar++) {
        for (const n of answer(bar, { season, hour: 12 })) {
          notes++;
          expect(SCALES[season]).toContain(((Math.round(12 * Math.log2(n.freq / 293.665)) % 12) + 12) % 12);
        }
        expect(strings(bar)).toBeGreaterThanOrEqual(0);
        expect(strings(bar)).toBeLessThanOrEqual(1);
      }
      expect(notes).toBeGreaterThan(0);
    }
  });
});

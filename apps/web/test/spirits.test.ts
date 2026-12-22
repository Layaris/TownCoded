import { describe, expect, it } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { BEARDS, HAIR_STYLES } from '@towncoded/shared';
import { spiritFiles } from '../src/three/spiritParts';

const OUTFITS = ['haori', 'happi', 'hakama', 'kimono', 'yukata', 'kitsune_robe', 'starlight_robe'];
const files = new Set<string>();
for (const hair of HAIR_STYLES) for (const beard of BEARDS) for (const outfit of OUTFITS) {
  for (const f of spiritFiles({ level: 1, outfit, look: { hair, beard } } as unknown as Parameters<typeof spiritFiles>[0])) files.add(f.url);
}

describe('the files of the spirits', () => {
  it.each([...files])('%s is there, light, with its two copies for who is far', (url) => {
    const path = join(__dirname, '../public', url);
    expect(statSync(path).size).toBeLessThan(500_000);
    const raw = readFileSync(path), g = JSON.parse(raw.subarray(20, 20 + raw.readUInt32LE(12)).toString());
    const count = (far: number) => g.meshes.filter((m: { extras?: { far?: number } }) => (m.extras?.far ?? 0) === far)
      .reduce((n: number, m: { primitives: { indices: number }[] }) => n + g.accessors[m.primitives[0]!.indices].count / 3, 0);
    expect(count(0)).toBeLessThan(40_000);
    expect(count(1)).toBeLessThan(count(0) * 0.65);
    expect(count(2)).toBeLessThan(count(1));
    expect(count(2)).toBeGreaterThan(0);
  });
});

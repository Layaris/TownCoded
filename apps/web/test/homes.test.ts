import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { graphicAsset } from '../src/three/graphics';
import { windowOrder } from '../src/three/RoofSnow';
import { shopThumbPath } from '../src/shopThumbs';

const site = join(__dirname, '../public');
/** The description at the head of a GLB file. */
const head = (url: string) => {
  const file = readFileSync(join(site, url));
  return JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as { materials: { name: string }[] };
};

describe('homes sculpted by scripts/homes', () => {
  it('names what the game lights, colours and covers with snow', () => {
    for (const home of [0, 1, 2, 3, 4]) {
      const names = head(graphicAsset(`catalogo/home_${home}`)!.split('?')[0]!).materials.map((m) => m.name);
      expect(names, `home ${home}`).toContain('dye');
      expect(names.filter((n) => windowOrder(n) !== null).length, `windows of home ${home}`).toBeGreaterThan(1);
      if (home) expect(names.some((n) => n === 'roof' || n === 'thatch'), `roof of home ${home}`).toBe(true);
    }
  });

  it('knows which window lights first', () => {
    expect(windowOrder('window-10')).toBe(10);
    expect(windowOrder('glow')).toBe(0);
    expect(windowOrder('roof')).toBeNull();
  });

  it('has a shop picture for each home and floor', () => {
    for (const id of ['home_hut', 'home_minka', 'home_machiya', 'home_pagoda', 'pagoda_floor', 'floor_1', 'floor_2']) expect(existsSync(join(site, shopThumbPath(id))), id).toBe(true);
  });
});

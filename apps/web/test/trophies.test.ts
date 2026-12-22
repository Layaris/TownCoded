import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'vitest';
import { ITEMS } from '@towncoded/shared';
import { shopThumbPath } from '../src/shopThumbs';
import { replacementFor } from '../src/three/graphics';

const file = (url: string) => new URL(`../public${url}`, import.meta.url);

test('every decoration of the game has its sculpted model', () => {
  const decor = ITEMS.filter((i) => i.slot === 'decor');
  assert.ok(decor.length > 40);
  // The lantern of the pagoda is read from the models of the pagoda itself (`trophyModel`).
  assert.ok(existsSync(file('/assets/towncoded-3d-v1/abissi/decor.glb')));
  for (const item of decor.filter((i) => !i.seals)) for (const season of ['sakura', 'yuki']) {
    const url = replacementFor(`decor:${item.id}:${season}`);
    assert.ok(url && existsSync(file(url)), item.id);
  }
});

test('trophies and season prizes have a new picture and a light model', () => {
  const won = ITEMS.filter((i) => i.slot === 'decor' && (i.tokens || i.path || i.id === 'gyotaku_board' || i.id === 'sky_bell'));
  assert.ok(won.length >= 12);
  for (const item of won) {
    assert.ok(existsSync(file(shopThumbPath(item.id))), item.id);
    assert.ok(readFileSync(file(replacementFor(`decor:${item.id}:sakura`)!)).length < 700_000, item.id);
  }
});

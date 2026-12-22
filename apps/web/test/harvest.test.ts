import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'vitest';
import { CROPS } from '@towncoded/shared';
import { albumArt } from '../src/albumArt';
import { graphicAsset } from '../src/three/graphics';

const file = (url: string) => new URL(`../public${url}`, import.meta.url);

test('every vegetable has its new picture', () => {
  for (const crop of CROPS) assert.ok(albumArt(crop.id).endsWith('.webp') && existsSync(file(albumArt(crop.id))), crop.id);
});

test('the pieces of the treasure are there', () => {
  for (const piece of ['hole', 'spade', 'chest', 'chest_lid']) assert.ok(existsSync(file(graphicAsset(`tesoro/${piece}`)!)), piece);
});

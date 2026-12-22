import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'vitest';
import { CROPS } from '@towncoded/shared';
import { albumPicture } from '../src/albumPictures';
import { graphicAsset } from '../src/three/graphics';

const file = (url: string) => new URL(`../public${url}`, import.meta.url);

test('every vegetable has its new picture', () => {
  for (const crop of CROPS) assert.ok(albumPicture(crop.id).endsWith('.webp') && existsSync(file(albumPicture(crop.id))), crop.id);
});

test('the pieces of the treasure are there', () => {
  for (const piece of ['hole', 'spade', 'chest', 'chest_lid']) assert.ok(existsSync(file(graphicAsset(`tesoro/${piece}`)!)), piece);
});

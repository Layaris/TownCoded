import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'vitest';
import * as THREE from 'three';
import { ITEMS } from '@towncoded/shared';
import { forgedScene, gild } from '../src/three/forged';
import { forgeOf, plinthOf, replacementFor } from '../src/three/graphics';

const file = (url: string) => new URL(`../public${url}`, import.meta.url);

test('every forged decoration is drawn from the model of its plain item, on a plinth', () => {
  const forged = ITEMS.filter((i) => i.forgedFrom);
  assert.ok(forged.length > 0);
  for (const item of forged) {
    const model = `decor:${item.id}:sakura`;
    const kind = forgeOf(model)!;
    const url = replacementFor(model);
    assert.ok(url, item.id);
    assert.equal(url, replacementFor(`decor:${item.id.slice(kind.length + 1)}:sakura`));
    assert.ok(existsSync(file(url)) && existsSync(file(plinthOf(kind))), item.id);
  }
});

test('the metal keeps light and dark apart, and never touches the plain model', () => {
  const light = (c: THREE.Color) => c.r + c.g + c.b;
  for (const kind of ['shiny', 'mythic'] as const) assert.ok(light(gild(new THREE.Color('#ffffff'), kind)) > light(gild(new THREE.Color('#222222'), kind)) * 2);
  const scene = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: '#d02020' });
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(.4, .6, .4).translate(.1, .3, 0), red));
  const plinth = new THREE.Group();
  plinth.add(new THREE.Mesh(new THREE.BoxGeometry(.54, .08, .54).translate(0, .04, 0), new THREE.MeshStandardMaterial()));
  const gold = forgedScene(scene, plinth, 'shiny');
  assert.equal(gold, forgedScene(scene, plinth, 'shiny'));
  assert.notEqual(gold, forgedScene(scene, plinth, 'mythic'));
  assert.equal(red.color.getHexString(), 'd02020');
  const box = new THREE.Box3().setFromObject(gold);
  assert.ok(Math.abs(box.min.y) < 1e-6 && box.max.y > .67);
  assert.ok(Math.abs(box.min.x + box.max.x) < 1e-6, 'the feet are in the middle of the plinth');
});

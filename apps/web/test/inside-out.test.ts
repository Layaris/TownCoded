import type * as THREE from 'three';
import { expect, test } from 'vitest';
import { ITEMS } from '@towncoded/shared';
// @ts-expect-error a script without types: the same eyes that look at the files
import { inwards } from '../../../scripts/catalogue/inside-out.mjs';
import { heldParts } from '../src/three/heldShapes';
import { dojoModel, tenguModel } from '../src/three/masterShapes';
import { ROOM_OF, beamsOf } from '../src/three/pitAir';
import { PIT_MASKS, abyssBlade } from '../src/three/pitMasks';
import { beads, bokken, cuff, fan, spear } from '../src/three/Weapons';
import { hatParts } from '../src/three/wornShapes';

/** The game does not draw the side of a triangle that looks away: a piece turned inside out shows its far wall, or nothing. */
test('no shape made in code is turned inside out', () => {
  const wrong: string[] = [];
  const look = (name: string, shape: THREE.BufferGeometry | readonly { geometry: THREE.BufferGeometry; glass?: unknown; lining?: true }[] | null) => {
    if (!shape) return;
    for (const g of 'attributes' in shape ? [shape] : shape.filter((p) => !p.glass && !p.lining).map((p) => p.geometry)) {
      const at = g.attributes.position!.array, index = g.index?.array ?? Uint32Array.from({ length: at.length / 3 }, (_, i) => i);
      for (const piece of inwards(at, index, 12)) wrong.push(`${name}: ${piece.triangles} triangles near ${piece.at}`);
    }
  };
  look('tengu', tenguModel());
  look('dojo', dojoModel());
  look('pagoda beams', beamsOf([{ x: -3, z: 0, h: 5 }, { x: 3, z: 1, h: 5 }], [[0, 1]]));
  for (const [lord, room] of Object.entries(ROOM_OF)) room.things.forEach((o, i) => look(`room of ${lord} ${i}`, o.shape()));
  look('blade', abyssBlade());
  for (const [name, mask] of Object.entries(PIT_MASKS)) look(name, mask.make());
  for (const [name, make] of Object.entries({ bokken, fan, spear, beads, cuff })) look(name, make());
  for (const { id } of ITEMS) {
    look(`hat ${id}`, hatParts(id));
    look(`in the hand ${id}`, heldParts(id));
  }
  expect(wrong).toEqual([]);
}, 60_000);

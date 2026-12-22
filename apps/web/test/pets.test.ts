import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ITEM_BY_ID } from '@towncoded/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import { CreatureBody, creatureFor } from '../src/three/creature';
import { PetMind, type PetAct } from '../src/three/petMotion';
import type { Build } from '../src/three/petRig';

const SPECIES = ['cat', 'crane', 'crow', 'deer', 'fox', 'koi', 'rabbit', 'tanuki', 'wisp'];
/** All the pets of the shop: a new one that was not sculpted makes the tests fail. */
const ITEMS = [...ITEM_BY_ID.values()].filter((i) => i.slot === 'pet').map((i) => i.id);
const models = [...SPECIES.flatMap((s) => [`familiar:${s}:#f08a4b`, `familiar:${s}:#f08a4b:legend`]), ...ITEMS.map((id) => `pet:${id}`)];
const loaded = new Map<string, { scene: THREE.Group; build: Build }>();

beforeAll(async () => {
  (globalThis as { self?: unknown }).self ??= globalThis;
  await MeshoptDecoder.ready;
  // Node cannot open pictures: the shapes are enough here.
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.register((parser) => {
    parser.loadTextureImage = async () => new THREE.Texture();
    return { name: 'no-pictures' };
  });
  for (const model of models) {
    const b = readFileSync(new URL(`../public${creatureFor(model)!.url.split('?')[0]}`, import.meta.url));
    const { scene, asset } = await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, '');
    loaded.set(model, { scene, build: (asset.extras as { build: Build }).build });
  }
}, 30_000);

const body = (model: string) => {
  const { scene, build } = loaded.get(model)!;
  return new CreatureBody(scene, build, { tint: null, castShadow: false, receiveShadow: false });
};
const life = (b: CreatureBody) => {
  let seed = 11;
  return new PetMind(b, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
};
/** The bones that really carry some skin. */
const carrying = ({ near }: CreatureBody) => {
  const used = new Set<string>();
  const { skinIndex, skinWeight, position } = near.geometry.attributes;
  for (let i = 0; i < position!.count; i++) for (let c = 0; c < 4; c++) {
    if (skinWeight!.getComponent(i, c) > 0.2) used.add(near.skeleton.bones[skinIndex!.getComponent(i, c)]!.name);
  }
  return used;
};
const FOX = 'familiar:fox:#f08a4b';

describe('the sculpted animals', () => {
  it('every animal has its own legs, head, tail and wings', () => {
    const both = (n: string) => [`${n}L`, `${n}R`];
    const joints = (n: string) => [...both(n), `${n}Lb`, `${n}Rb`];
    const needs: Record<Build, string[]> = {
      paws: ['body', 'head', 'tail', 'tip', 'end', ...joints('front'), ...joints('back'), ...both('ear')],
      sitter: ['body', 'head', 'tail', 'tip', 'end', ...both('front'), ...both('back'), ...both('ear')],
      hopper: ['body', 'head', 'tail', ...both('front'), ...both('back'), ...joints('ear')],
      bird: ['body', 'head', 'tail', ...joints('back'), ...joints('wing')],
      dragon: ['body', 'head', 'tail', 'tip', 'end', ...both('front'), ...both('back'), ...joints('wing')],
      koi: ['body', 'head', 'tail', 'tip', 'end', ...both('wing')],
      wisp: ['body', 'tail', 'tip', 'end', ...both('wing')],
    };
    for (const model of models) {
      const b = body(model);
      const used = carrying(b);
      expect([model, needs[b.shape.build].filter((n) => !used.has(n))]).toEqual([model, []]);
      expect([model, b.bones.eyes.parent]).toEqual([model, b.bones.head]);
    }
  });

  it('left is left: the bones of a side stand on that side', () => {
    for (const model of models) {
      const b = body(model);
      for (const n of ['front', 'back', 'ear', 'wing'] as const) if (b.near.skeleton.bones.includes(b.bones[`${n}L`])) {
        expect([model, n, b.rest(`${n}L`).x < 0, b.rest(`${n}R`).x > 0]).toEqual([model, n, true, true]);
      }
    }
  });

  it('is light: one mesh with one material, few triangles, far fewer from afar', () => {
    for (const model of models) {
      const { near, far, root } = body(model);
      const drawn: THREE.Mesh[] = [];
      root.traverse((o) => { if (o instanceof THREE.Mesh && o.visible) drawn.push(o); });
      expect([model, drawn.length, Array.isArray(near.material)]).toEqual([model, 1, false]);
      expect(near.geometry.index!.count / 3).toBeLessThan(14_000);
      expect(far.geometry.index!.count).toBeLessThan(near.geometry.index!.count * 0.25);
      expect(far.geometry.attributes.position).toBe(near.geometry.attributes.position);
    }
  });

  it('a legendary familiar is another animal, and both take the colour of their AI', () => {
    for (const s of SPECIES) {
      const [one, legend] = [creatureFor(`familiar:${s}:#123456`)!, creatureFor(`familiar:${s}:#123456:legend`)!];
      expect(legend.url).not.toBe(one.url);
      expect([one.tint, legend.tint]).toEqual(['#123456', '#123456']);
    }
  });

  it('birds keep their wings folded on the ground and open them in the air', () => {
    const wide = (b: CreatureBody) => {
      b.root.updateMatrixWorld(true);
      return b.more.get('wingRb')!.getWorldPosition(new THREE.Vector3()).x;
    };
    for (const model of ['familiar:crane:#f08a4b', 'pet:ltd_uguisu']) {
      const b = body(model);
      const mind = life(b);
      for (let i = 0; i < 90; i++) mind.step(1 / 60, 0.5, 0, 0.8);
      const folded = wide(b);
      let open = 0;
      for (let i = 0; i < 120; i++) {
        mind.step(1 / 60, 2, 0, 0.8, { air: true });
        open = Math.max(open, wide(b));
      }
      expect(open).toBeGreaterThan(folded * 1.3);
    }
  });
});

describe('how they move', () => {
  const acts: PetAct[] = [{}, { mood: 'asleep' }, { mood: 'joy' }, { mood: 'dig' }, { mood: 'sniff' }, { mood: 'drink' }, { air: true }, { look: { yaw: 2, up: 1 }, eager: 1 }];

  it('no bone is ever lost, whatever it does', () => {
    for (const model of models) {
      const b = body(model);
      const mind = life(b);
      for (const act of acts) for (const speed of [0, 0.6, 2.5, 6]) {
        for (let i = 0; i < 50; i++) mind.step(1 / 30, speed, i % 9 ? 0 : 3, 0.8, act);
        for (const bone of [...Object.values(b.bones), ...b.more.values()]) {
          expect([model, [...bone.position, bone.quaternion.length(), bone.scale.y].every(Number.isFinite)]).toEqual([model, true]);
          expect(bone.position.length()).toBeLessThan(2.5);
        }
      }
    }
  });

  it('walking, every leg swings and the paws on the ground go back with it', () => {
    const b = body('familiar:cat:#f08a4b');
    const mind = life(b);
    const speed = 0.9, scale = 0.8, dt = 1 / 120;
    for (let i = 0; i < 240; i++) mind.step(dt, speed, 0, scale);
    const leg = b.shape.leg;
    const range = new Map<string, [number, number]>();
    const slips: number[] = [];
    let before: Record<string, number> = {};
    for (let i = 0; i < 480; i++) {
      mind.step(dt, speed, 0, scale);
      const now: Record<string, number> = {};
      for (const n of ['frontL', 'frontR', 'backL', 'backR'] as const) {
        const bone = b.bones[n];
        const angle = bone.rotation.x;
        const [lo, hi] = range.get(n) ?? [angle, angle];
        range.set(n, [Math.min(lo, angle), Math.max(hi, angle)]);
        const z = bone.position.z - Math.sin(angle) * leg;
        // On the ground: compare with how fast the ground passes under it.
        if (before[n] !== undefined && bone.position.y <= b.rest(n).y + 1e-6) slips.push(Math.abs((z - before[n]!) * scale / dt + speed));
        now[n] = z;
      }
      before = now;
    }
    for (const [lo, hi] of range.values()) expect(hi - lo).toBeGreaterThan(0.5);
    slips.sort((a, c) => a - c);
    expect(slips[Math.floor(slips.length / 2)]!).toBeLessThan(speed * 0.25);
  });

  it('while its AI works it does not jump on the spot: it rests its paws and finds things to do', () => {
    const b = body(FOX);
    const mind = life(b);
    let highest = 0;
    let sat = false;
    for (let i = 0; i < 60 * 60; i++) {
      mind.step(1 / 60, 0, 0, 0.8, { eager: 1 });
      highest = Math.max(highest, b.bones.root.position.y - b.rest('root').y);
      sat ||= b.bones.backL.rotation.x < -1;
    }
    expect(highest).toBeLessThan(0.01);
    expect(sat).toBe(true);
  });

  it('asleep it closes its eyes, awake it blinks', () => {
    const b = body('pet:shiba');
    const mind = life(b);
    let least = 1;
    for (let i = 0; i < 600; i++) {
      mind.step(1 / 60, 0, 0, 0.8);
      least = Math.min(least, b.bones.eyes.scale.y);
    }
    expect(least).toBeLessThan(0.5);
    for (let i = 0; i < 180; i++) mind.step(1 / 60, 0, 0, 0.8, { mood: 'asleep' });
    expect(b.bones.eyes.scale.y).toBeLessThan(0.2);
  });
});

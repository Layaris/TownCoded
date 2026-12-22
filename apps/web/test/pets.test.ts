import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ITEM_BY_ID } from '@towncoded/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import { BONES, buildOf, PetBody, petPattern, type BoneName } from '../src/three/petRig';
import { PetMind, type PetAct } from '../src/three/petMotion';

const SPECIES = ['cat', 'crane', 'crow', 'deer', 'fox', 'koi', 'rabbit', 'tanuki', 'wisp'];
/** All the pets of the shop: a new one without bones makes the tests fail. */
const ITEMS = [...ITEM_BY_ID.values()].filter((i) => i.slot === 'pet').map((i) => i.id);
const dir = new URL('../public/assets/towncoded-3d-v1/', import.meta.url).pathname;
const models = [...SPECIES.map((s) => [`familiar:${s}`, `famigli/${s}`]), ...ITEMS.map((id) => [`pet:${id}`, `catalogo/${id}${id.startsWith('ltd_') ? '' : '-animated'}`])] as [string, string][];
const scenes = new Map<string, THREE.Group>();

beforeAll(async () => {
  (globalThis as { self?: unknown }).self ??= globalThis;
  await MeshoptDecoder.ready;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  for (const [model, file] of models) {
    const b = readFileSync(`${dir}${file}.glb`);
    scenes.set(model, (await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, '')).scene);
  }
}, 30_000);

const pattern = (model: string) => petPattern(scenes.get(model)!, buildOf(model)!, { key: 'test' });
const body = (model: string) => new PetBody(pattern(model), { castShadow: false, receiveShadow: false });
const life = (b: PetBody) => {
  let seed = 11;
  return new PetMind(b, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
};
/** The bones that really carry some skin. */
const carrying = (model: string) => {
  const used = new Set<BoneName>();
  for (const { geometry } of pattern(model).meshes) {
    const { skinIndex, skinWeight, position } = geometry.attributes;
    for (let i = 0; i < position!.count; i++) for (const c of [0, 1]) if (skinWeight!.getComponent(i, c) > 0.5) used.add(BONES[skinIndex!.getComponent(i, c)]!);
  }
  return used;
};

describe('bones of pets and familiars', () => {
  it('every animal has its own legs, head, tail, wings and eyes', () => {
    const both = (n: string) => [`${n}L`, `${n}R`];
    const needs: Record<string, string[]> = {
      paws: ['body', 'head', 'tail', 'tip', 'eyes', ...both('front'), ...both('back'), ...both('ear')],
      sitter: ['body', 'head', 'tail', 'tip', 'eyes', ...both('front'), ...both('back'), ...both('ear')],
      hopper: ['body', 'head', 'tail', 'eyes', ...both('front'), ...both('back'), ...both('ear')],
      bird: ['body', 'head', 'tail', 'eyes', ...both('back'), ...both('wing')],
      dragon: ['body', 'head', 'tail', 'tip', 'eyes', ...both('front'), ...both('back'), ...both('wing')],
      koi: ['body', 'head', 'tip', ...both('wing')],
      wisp: ['body', 'tail', 'tip', 'eyes', ...both('wing')],
    };
    for (const [model] of models) {
      const used = carrying(model);
      expect([model, needs[buildOf(model)!]!.filter((n) => !used.has(n as BoneName))]).toEqual([model, []]);
    }
  });

  it('weighs as before: one mesh for each side of the paint, few of them', () => {
    for (const [model] of models) expect([model, pattern(model).meshes.length + pattern(model).kept.length]).toEqual([model, 1]);
  });

  it('standing still it looks as it was authored', () => {
    const b = body('familiar:fox');
    b.root.updateMatrixWorld(true);
    const mesh = b.root.children.find((o) => o instanceof THREE.SkinnedMesh) as THREE.SkinnedMesh;
    const p = mesh.geometry.attributes.position!;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 97) {
      mesh.getVertexPosition(i, v);
      expect(v.distanceTo(new THREE.Vector3().fromBufferAttribute(p, i))).toBeLessThan(1e-4);
    }
  });
});

describe('how they move', () => {
  const acts: PetAct[] = [{}, { mood: 'asleep' }, { mood: 'joy' }, { mood: 'dig' }, { mood: 'sniff' }, { mood: 'drink' }, { air: true }, { look: { yaw: 2, up: 1 }, eager: 1 }];

  it('no bone is ever lost, whatever it does', () => {
    for (const [model] of models) {
      const b = body(model);
      const mind = life(b);
      for (const act of acts) for (const speed of [0, 0.6, 2.5, 6]) {
        for (let i = 0; i < 50; i++) mind.step(1 / 30, speed, i % 9 ? 0 : 3, 0.8, act);
        for (const bone of Object.values(b.bones)) {
          expect([model, [...bone.position, bone.quaternion.length(), bone.scale.y].every(Number.isFinite)]).toEqual([model, true]);
          expect(bone.position.length()).toBeLessThan(2.5);
        }
      }
    }
  });

  it('walking, every leg swings and the paws on the ground go back with it', () => {
    const b = body('familiar:cat');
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
    const b = body('familiar:fox');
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

import { readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CHAMPIONS, FOE_POSES, NEXT_DUNGEONS, RULES, type FoeKind } from '@towncoded/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import { modelOf } from '../src/three/PitFoes';
import { CreatureBody } from '../src/three/creature';
import { FOE_SCALE, FoeMind } from '../src/three/foeMotion';
import type { Build } from '../src/three/petRig';

const NEXT = Object.values(NEXT_DUNGEONS).flat() as FoeKind[];
const loaded = new Map<FoeKind, { scene: THREE.Group; build: Build; bytes: number }>();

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
  for (const kind of NEXT) {
    const file = new URL(`../public${modelOf(kind)!.url.split('?')[0]}`, import.meta.url), b = readFileSync(file);
    const { scene, asset } = await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, '');
    loaded.set(kind, { scene, build: (asset.extras as { build: Build }).build, bytes: statSync(file).size });
  }
}, 30_000);

describe('the monsters of the dungeons to come', () => {
  it('have a body each, light enough for a phone', () => {
    expect(new Set(NEXT.map((k) => modelOf(k)!.url)).size).toBe(NEXT.length);
    for (const kind of NEXT) {
      const { scene, bytes } = loaded.get(kind)!, body = new CreatureBody(scene, loaded.get(kind)!.build, { tint: null, castShadow: false, receiveShadow: false });
      expect(bytes, kind).toBeLessThan(kind in RULES.abyss.next.lords || CHAMPIONS.includes(kind) ? 520_000 : 460_000);
      expect(body.near.geometry.index!.count / 3, kind).toBeLessThan(14_000);
      expect(body.far.geometry.index!.count, kind).toBeLessThan(body.near.geometry.index!.count * 0.25);
      expect(FOE_SCALE[kind] ?? 1, kind).toBeGreaterThan(0.8);
    }
  });

  it('move in every pose, with no bone gone mad', () => {
    for (const kind of NEXT) {
      const { scene, build } = loaded.get(kind)!, body = new CreatureBody(scene, build, { tint: null, castShadow: false, receiveShadow: false }), mind = new FoeMind(body, kind);
      const bones = [...Object.values(body.bones), ...body.more.values()] as THREE.Object3D[], shapes = new Map<string, string>();
      for (const pose of FOE_POSES) {
        for (let t = 0; t < 1.6; t += 0.05) mind.move({ pose, t, now: t + 3, dt: 0.05, speed: pose === 'walk' ? 2 : 0, stride: t * 5, hurt: pose === 'hurt' ? 1 - t / 1.6 : 0, seed: 1.7 });
        for (const b of bones) expect([b.rotation.x, b.rotation.y, b.rotation.z, b.position.x, b.position.y, b.position.z].every(Number.isFinite), `${kind} ${pose} ${b.name}`).toBe(true);
        expect(Object.values(mind.stance).every(Number.isFinite), `${kind} ${pose}`).toBe(true);
        const shape = JSON.stringify([bones.map((b) => b.rotation.toArray().slice(0, 3).map((n) => Math.round((n as number) * 40))), Math.round(mind.stance.y * 30), Math.round(mind.stance.lean * 30)]);
        shapes.set(pose, shape);
      }
      // Those are told apart at a glance: waiting, walking, about to strike, striking, helpless, fallen.
      const told = ['idle', 'walk', 'wind', 'hit', 'stun', 'down'];
      expect(new Set(told.map((p) => shapes.get(p))).size, `${kind} ${told.filter((p, i) => told.findIndex((q) => shapes.get(q) === shapes.get(p)) !== i)}`).toBe(told.length);
    }
  });
});

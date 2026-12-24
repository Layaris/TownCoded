import { readdirSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Heap, bushShape, flowerShape, slabShape, stoneShape, tuftShape, wingShape } from '../src/three/gardenShapes';

const folder = new URL('../public/assets/towncoded-3d-v1/piazza/', import.meta.url);
function measure(file: string) {
  const bytes = readFileSync(new URL(file, folder));
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12))) as { materials: { name: string }[]; meshes: { primitives: { indices: number; attributes: { POSITION: number } }[] }[]; accessors: { count: number }[] };
  return { dyes: json.materials.map((m) => m.name), triangles: json.meshes.map((m) => m.primitives.reduce((n, p) => n + json.accessors[p.indices]!.count / 3, 0)) };
}

describe('the great square (scripts/places/square.mjs)', () => {
  it('every piece has only dyes that the game knows and a light copy', () => {
    // Who was sculpted again leaves the first file behind for the pages still open.
    const all = readdirSync(folder).filter((file) => file.endsWith('.glb')), files = [...new Map(all.sort().map((file) => [file.replace(/(-v\d)?\.glb$/, ''), file])).values()];
    // The four hosts of the fair are creatures now (scripts/creatures/hosts.py).
    expect(files.length).toBe(24);
    for (const file of files) {
      const { dyes, triangles } = measure(file);
      for (const dye of dyes) expect(['still', 'dye-a', 'dye-b', 'dye-c', 'accent', 'spark'], file).toContain(dye);
      expect(triangles[0], file).toBeLessThan(26000);
      expect(triangles[1], file).toBeLessThan(5000);
    }
  });
});

describe('small things of the lawn', () => {
  const shapes = { slab: slabShape(0), slab2: slabShape(3, false), stone: stoneShape(1), snow: stoneShape(1, true, true), flower: flowerShape(), daisy: flowerShape(8), tuft: tuftShape(), bush: bushShape(), wing: wingShape() };
  it('are whole: every corner has a place, a facing and a colour', () => {
    for (const [name, g] of Object.entries(shapes)) {
      const { position, normal, color } = g.attributes;
      expect(normal!.count, name).toBe(position!.count);
      expect(color!.count, name).toBe(position!.count);
      for (const a of [position!, normal!, color!]) expect(Array.from(a.array).every(Number.isFinite), name).toBe(true);
      expect(Math.max(...Array.from(g.index!.array)), name).toBeLessThan(position!.count);
    }
  });
  it('slabs and flowers look up', () => {
    for (const g of [shapes.slab, shapes.slab2, shapes.flower]) {
      const n = g.attributes.normal!;
      let up = 0;
      for (let i = 0; i < n.count; i++) up += n.getY(i);
      expect(up / n.count).toBeGreaterThan(.2);
    }
  });
  it('a heap keeps them where they were put, with their colour', () => {
    const heap = new Heap();
    heap.add(shapes.slab, new THREE.Matrix4().makeTranslation(5, 0, 0), '#ff0000');
    heap.add(shapes.stone, new THREE.Matrix4().makeTranslation(-5, 0, 0), '#0000ff');
    const g = heap.build();
    expect(g.attributes.position!.count).toBe(shapes.slab.attributes.position!.count + shapes.stone.attributes.position!.count);
    expect(g.attributes.position!.getX(0)).toBeGreaterThan(3);
    expect(g.attributes.color!.getX(0)).toBeGreaterThan(g.attributes.color!.getZ(0));
  });
});

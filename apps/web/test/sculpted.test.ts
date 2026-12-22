import { readFileSync } from 'node:fs';
import { RULES, SHAPES, climbCourse } from '@towncoded/shared';
import { describe, expect, it } from 'vitest';
import { HILL, hillRise } from '../src/three/isleShapes';
import { CAP } from '../src/three/skyShapes';
import { sculpted } from '../src/three/sculpted';

/** Sculpted a second time, with a new name (see AGAIN of scripts/places/models.mjs). */
const AGAIN = ['percorsi/stone', 'percorsi/stone-snow', 'giochi/lantern', 'giochi/bush', 'giochi/bonsai', 'giochi/rock'], THIRD = ['percorsi/lantern', 'percorsi/lantern-snow'];
/** Size and triangles of a model, read from the head of its file: near first, then the coarse copy. */
function measure(file: string) {
  const bytes = readFileSync(new URL(`../public/assets/towncoded-3d-v1/${file}${THIRD.includes(file) ? '-v3' : AGAIN.includes(file) ? '-v2' : ''}.glb`, import.meta.url));
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12))) as { meshes: { primitives: { indices: number; attributes: { POSITION: number } }[] }[]; nodes: { mesh?: number; scale: number[]; translation?: number[] }[]; accessors: { count: number; min?: number[]; max?: number[] }[] };
  return json.meshes.map(({ primitives }, i) => {
    const [p] = primitives;
    const { min, max } = json.accessors[p!.attributes.POSITION]!, node = json.nodes.find((n) => n.mesh === i)!;
    const at = (v: number[]) => v.map((k, j) => (k / 32767) * node.scale[j]! + (node.translation?.[j] ?? 0));
    return { parts: primitives.length, triangles: json.accessors[p!.indices]!.count / 3, min: at(min!), max: at(max!) };
  });
}

describe('things of the courses (scripts/places/sky.mjs)', () => {
  it('are as wide as the floor the rules know, in one mesh, with a light copy', () => {
    for (const name of ['stone', 'lantern', 'mushroom', 'cloud', 'plank', 'stone-snow', 'lantern-snow', 'mushroom-snow']) {
      const [near, far] = measure(`percorsi/${name}`);
      expect(near!.parts, name).toBe(1);
      expect(far!.triangles, name).toBeLessThan(1500);
      expect(near!.triangles, name).toBeLessThan(14000);
      for (const axis of [0, 2]) {
        expect(near!.max[axis], name).toBeGreaterThan(0.95);
        expect(near!.max[axis], name).toBeLessThan(1.15);
      }
    }
  });
  it('have their top where the feet land', () => {
    for (const name of ['mushroom', 'mushroom-snow']) expect(Math.abs(measure(`percorsi/${name}`)[0]!.max[1]! - CAP), name).toBeLessThan(0.02);
    for (const name of ['cloud', 'plank']) expect(measure(`percorsi/${name}`)[0]!.max[1], name).toBeLessThan(0.06);
  });
  it('the first rock and the last islet are drawn for the sizes of the course', () => {
    for (let week = 0; week < 30; week++) {
      const course = climbCourse(2900 + week, 1);
      expect(course[0]).toMatchObject({ y: 0.92, r: 1.35 });
      expect(course.at(-1)!.r).toBe(2.5);
    }
  });
});

describe('models on their way', () => {
  it('have normals before their file is here, or their shader would keep flat faces for good', () => {
    const { near, far } = sculpted('giochi/not-here');
    for (const g of [near, far]) for (const name of ['position', 'normal', 'color', 'glow']) expect(g.hasAttribute(name), name).toBe(true);
  });
});

describe('things of the games on the island (scripts/places/play.mjs)', () => {
  const all = [...SHAPES, 'hill', 'hill-snow', 'bomb', 'oni', 'crown'];
  it('are one mesh each, with a light copy for who looks from afar', () => {
    for (const name of all) {
      const [near, far] = measure(`giochi/${name}`);
      expect(near!.parts, name).toBe(1);
      expect(near!.triangles, name).toBeLessThan(15000);
      expect(far!.triangles, name).toBeLessThan(2500);
    }
  });
  it('the hill is as wide as its curve, with the flag above and the feet of the spirits on its grass', () => {
    const { r } = RULES.isle.hill;
    expect(hillRise(0, r)).toBe(HILL);
    for (const name of ['hill', 'hill-snow'])
      for (const { min, max } of measure(`giochi/${name}`)) {
        for (const axis of [0, 2]) expect(max[axis]! - min[axis]!, name).toBeGreaterThan(r * 2 * 1.2);
        for (const axis of [0, 2]) expect(max[axis]! - min[axis]!, name).toBeLessThan(r * 2 * 1.4);
        expect(max[1], name).toBeGreaterThan(HILL + 2);
      }
  });
  it('who hides as a thing covers its spirit, and the fuse ends where it sparks', () => {
    for (const name of SHAPES) {
      const [{ min, max }] = measure(`giochi/${name}`) as [ReturnType<typeof measure>[number]];
      expect(max[1], name).toBeGreaterThan(0.75);
      // The foot of a stone may go under the grass, not the thing itself.
      expect(min[1], name).toBeGreaterThan(-0.2);
      expect(Math.max(max[0]!, -min[0]!, max[2]!, -min[2]!), name).toBeLessThan(0.95);
    }
    expect(Math.abs(measure('giochi/bomb')[0]!.max[1]! - 0.63)).toBeLessThan(0.05);
  });
});

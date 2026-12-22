import { readFileSync } from 'node:fs';
import { climbCourse } from '@towncoded/shared';
import { describe, expect, it } from 'vitest';
import { CAP } from '../src/three/skyShapes';

/** Size and triangles of a model, read from the head of its file: near first, then the coarse copy. */
function measure(file: string) {
  const bytes = readFileSync(new URL(`../public/assets/towncoded-3d-v1/${file}.glb`, import.meta.url));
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

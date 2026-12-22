import { expect, it } from 'vitest';
import * as THREE from 'three';
import { boardGeometry } from '../src/three/boards';

it('dresses boxes as boards: same size, closed, every face looking out', () => {
  const geometry = boardGeometry([[1, 0, -2, 3, 0.2, 0.5, '#87553b'], [-60, 0, 0, 60, 4.5, 0.2, '#e3d3b0']], (c) => (c === '#87553b' ? 'wood' : 'plaster'), 2);
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  expect([min.x, min.z, max.x, max.y]).toEqual([-60, -2, 4, 4.5].map((v) => expect.closeTo(v, 4)));
  const at = geometry.attributes.position!, facing = geometry.attributes.normal!, index = geometry.index!;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], n = new THREE.Vector3(), mean = new THREE.Vector3();
  const edges = new Map<string, number>();
  for (let i = 0; i < index.count; i += 3) {
    const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(at, t[k]!));
    n.subVectors(b, a).cross(c.clone().sub(a));
    mean.set(0, 0, 0);
    for (const v of t) mean.add(new THREE.Vector3().fromBufferAttribute(facing, v));
    expect(n.dot(mean)).toBeGreaterThan(0);
    for (let k = 0; k < 3; k++) edges.set(`${t[k]}>${t[(k + 1) % 3]}`, 1);
  }
  // Every edge is shared with the triangle next to it, the other way round.
  for (const edge of edges.keys()) expect(edges.has(edge.split('>').reverse().join('>'))).toBe(true);
  // Even a very long wall keeps its place on the picture within the numbers of the file.
  const grain = geometry.attributes.grain!;
  for (let i = 24; i < 48; i++) expect(Math.abs(grain.getX(i))).toBeLessThan(32767);
});

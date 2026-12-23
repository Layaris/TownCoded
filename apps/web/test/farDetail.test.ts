import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { coarsen, furtherLevel, levelFor, pairDetail } from '../src/three/FarDetail';

const ball = () => {
  const g = new THREE.SphereGeometry(1, 96, 64);
  const n = g.attributes.position!.count;
  const paint = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) paint.set(g.attributes.position!.getY(i) > 0 ? [65535, 0, 0, 40000] : [0, 0, 65535, 20000], i * 4);
  g.setAttribute('paint', new THREE.BufferAttribute(paint, 4, true));
  return g;
};

describe('coarser copy of a far model', () => {
  it('keeps shape and colors with far fewer triangles', () => {
    const full = ball();
    const far = coarsen(full, .15)!;
    expect(far.index!.count).toBeLessThan(full.index!.count * .4);
    far.computeBoundingBox();
    expect(far.boundingBox!.max.x).toBeGreaterThan(.9);
    expect(far.boundingBox!.max.x).toBeLessThanOrEqual(1.0001);
    const { position, paint, normal } = far.attributes;
    for (let i = 0; i < position!.count; i++) {
      // No vertex mixes the two halves, and every normal still points outwards.
      if (Math.abs(position!.getY(i)) > .05) expect(paint!.getX(i)).toBe(position!.getY(i) > 0 ? 1 : 0);
      expect(position!.getX(i) * normal!.getX(i) + position!.getY(i) * normal!.getY(i) + position!.getZ(i) * normal!.getZ(i)).toBeGreaterThan(0);
    }
  });
  it('gives up when it would not help', () => {
    expect(coarsen(ball(), .0001)).toBeNull();
    expect(coarsen(new THREE.BoxGeometry(4, 4, 4), .1)).toBeNull();
  });
  it('makes coarser and coarser copies, and frees them together', () => {
    const full = ball(), detail = pairDetail(full, null, .02);
    for (let i = 0; i < 12; i++) furtherLevel(detail);
    expect(detail.next).toBe(0);
    const sizes = detail.levels.map(({ shape }) => shape.index!.count);
    expect(sizes.length).toBeGreaterThan(2);
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]!).toBeLessThan(sizes[i - 1]! * .6 + 1);
    let freed = 0;
    for (const { shape } of detail.levels) shape.addEventListener('dispose', () => void freed++);
    const many = detail.levels.length;
    detail.levels[1]!.shape.dispose();
    expect(freed).toBe(many);
  });
  it('never draws details lost that are wider than two pixels', () => {
    const detail = pairDetail(ball(), null, .05);
    for (let i = 0; i < 12; i++) furtherLevel(detail);
    let now = 0;
    for (const pixels of [2, 5, 9, 14, 20, 30, 80, 300, 40, 12, 6, 3]) {
      now = levelFor(detail, now, pixels);
      expect(detail.levels[now]!.cell * pixels).toBeLessThanOrEqual(2);
    }
    expect(levelFor(detail, 0, .5)).toBe(detail.levels.length - 1);
    expect(levelFor(detail, 2, 1000)).toBe(0);
  });

  it('a model freed by a scene that closes keeps its copies for the next one', () => {
    const full = ball(), detail = pairDetail(full, null, .02);
    for (let i = 0; i < 12; i++) furtherLevel(detail);
    const copies = [...detail.levels], freed = copies.map(() => 0);
    copies.forEach(({ shape }, i) => shape.addEventListener('dispose', () => freed[i]!++));
    copies.at(-1)!.shape.dispose();
    expect(copies.length).toBeGreaterThan(2);
    expect(freed).toEqual(copies.map(() => 1));
    expect(detail.levels).toEqual(copies);
  });
});

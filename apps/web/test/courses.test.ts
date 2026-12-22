// npm test -w @towncoded/web
import { expect, it } from 'vitest';
import { RULES, packCourse, readCourse, strollGear, validRun, type Piece } from '@towncoded/shared';
import { aimPiece, build, course, followCourse, leaveCourse, place, takeAway, tryDraft } from '../src/three/courses';
import { makeSky, live } from '../src/three/sky';
import { advance, startSlide, type Body } from '../src/three/walkGround';

const body = (x: number, z: number, y = 0): Body => ({ x, z, y, yaw: 0, speed: 0, vx: 0, vy: 0, vz: 0, grounded: y === 0, local: true, seen: 0 });
const start: Piece = { kind: 'start', x: 0, y: 0, z: 10 };
const ring = (x: number, y: number, z: number): Piece => ({ kind: 'ring', x, y, z });

it('puts pieces down and takes them away, and says why it refuses', () => {
  build([start]);
  const p = course.play!;
  p.kind = 'ring';
  const put = (x: number, z: number, y = 0) => (aimPiece(p, body(x, z, y), 0), place(() => true));
  for (let i = 0; i < RULES.courses.rings[1]!; i++) expect(put(i * 2, 8)).toBeNull();
  expect(put(-4, 8)).toBe('rings');
  p.kind = 'stone';
  expect(put(-4, 8, 2)).toBeNull();
  expect(put(-4, 8, 2)).toBe('busy');
  expect(p.world.pieces).toHaveLength(17);
  expect(p.world.sky.floors).toHaveLength(1);
  aimPiece(p, body(-4, 8, 2), 0);
  expect(takeAway()).toBe(true);
  expect(p.world.sky.floors).toHaveLength(0);
  // The start is moved, never removed, and stays on the ground.
  p.kind = 'start';
  aimPiece(p, body(0, 12, 5), 0);
  expect(place(() => false)).toBe('ground');
  expect(place(() => true)).toBeNull();
  expect(p.world.pieces[0]).toMatchObject({ kind: 'start', y: 0 });
  leaveCourse();
});

it('a run made on foot, with a hop on a stone, passes the check of the server', () => {
  live.sky = makeSky(0, 1);
  const pieces = readCourse(packCourse([start, ring(0, 0.9, 6), { kind: 'stone', x: 0, y: 0.9, z: 2 }, ring(0, 1.8, 2), ring(0, 0.9, -4)]), 40)!;
  expect(pieces).toHaveLength(5);
  tryDraft(pieces);
  const p = course.play!, b = body(0, 10);
  let end = '', t = 1000;
  // Stands on the start for a while: the clock waits.
  for (; t < 2000; t += 16) followCourse(p, b, t);
  expect(p.run.phase).toBe('ready');
  for (; t < 20_000 && end !== 'goal'; t += 16) {
    advance(b, { x: 0, z: -1 }, b.grounded && b.z < 4.6 && b.z > 3, [], () => true, 0.016, undefined, p.world.sky);
    end = followCourse(p, b, t) ?? end;
  }
  expect(end).toBe('goal');
  expect(validRun(pieces, p.run.ms, p.run.trace)).toBe(true);
  expect(validRun(pieces, p.run.ms / 3, p.run.trace)).toBe(false);
  leaveCourse();
  live.sky = null;
});

it('slides with the fastest shoes pass the check too', () => {
  const pieces = [start, ring(0, 0.9, 6), ring(0, 0.9, 0), ring(0, 0.9, -12)];
  for (const speed of [1, 1.3]) {
    tryDraft(pieces);
    const p = course.play!, b = body(0, 10), gear = { ...strollGear({}), speed };
    let end = '';
    for (let t = 1000; t < 20_000 && end !== 'goal'; t += 16) {
      startSlide(b, { x: 0, z: -1 });
      advance(b, { x: 0, z: -1 }, !b.slide && b.grounded, [], () => true, 0.016, gear, p.world.sky);
      end = followCourse(p, b, t) ?? end;
    }
    expect(end).toBe('goal');
    expect(validRun(pieces, p.run.ms, p.run.trace)).toBe(true);
    leaveCourse();
  }
});

it('a fall into the void goes back to the last firm place', () => {
  tryDraft([start, ring(0, 0.9, 6), ring(0, 0.9, 2), ring(0, 0.9, -4)]);
  const p = course.play!, b = body(0, 8);
  followCourse(p, b, 1000);
  b.z = 6;
  expect(followCourse(p, b, 1500)).toBe('ring');
  followCourse(p, b, 1516);
  Object.assign(b, { x: 30, y: -4, grounded: false });
  expect(followCourse(p, b, 2000)).toBe('back');
  expect(Math.hypot(b.x, b.z - 6)).toBeLessThan(0.1);
  leaveCourse();
});

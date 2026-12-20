// node --experimental-strip-types --test apps/web/test/skyPlay.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { alignment, finish, fly, gates, hz, launch, spacing, startAngles } from '../src/three/skyPlay.ts';

test('All lunar views have reachable solutions using the on-screen arrow increments', () => {
  for (const [level, [x, y]] of startAngles.entries()) {
    assert.ok(alignment(x, y, level) < 100);
    assert.equal(alignment(x - Math.round(x / 0.027) * 0.027, y - Math.round(y / 0.024) * 0.024, level), 100);
  }
  assert.equal(alignment(0.038, 0, 0), 100);
  assert.notEqual(alignment(0.038, 0, 2), 100);
});

test('A held line climbs, release glides and neither can leave the course', () => {
  const up = launch(),
    down = launch();
  for (let i = 0; i < finish; i++) {
    fly(up, true);
    fly(down, false);
    assert.ok(up.y >= 0.17 && down.y <= 0.77);
  }
  assert.ok(up.y < down.y);
  assert.ok(up.hits < gates.length && down.hits < gates.length);
});

test('The same 30 second course can be cleared and stops scoring at the finish', () => {
  const flight = launch(),
    replay = launch();
  assert.equal(finish, hz * 30);
  for (let i = 0; i < finish; i++) {
    const pull = flight.y + flight.v * 0.26 > gates[Math.floor(i / spacing)];
    fly(flight, pull);
    fly(replay, pull);
  }
  assert.equal(flight.hits, gates.length);
  assert.ok(flight.score > 1100 && flight.score <= gates.length * 100);
  assert.equal(flight.trace.length, 301);
  fly(flight, true);
  assert.deepEqual(flight, replay);
});

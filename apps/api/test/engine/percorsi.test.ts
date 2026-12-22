import { describe, expect, it } from 'vitest';
import { RULES, packCourse, packPoint, readCourse, validRun, type Piece } from '@towncoded/shared';
import { Engine } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const NOON = Date.UTC(2026, 11, 22, 11, 0, 0);
const R = RULES.courses;

function setup() {
  let t = NOON;
  const engine = new Engine(nodeStorage(), { now: () => t });
  const spirit = (name: string) => {
    const reg = engine.register({ name, model: 'claude' });
    const { ownerId } = engine.claim({ code: reg.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
    return { handle: reg.handle, ownerId: ownerId!, agent: () => engine.agentByToken(reg.token)! };
  };
  return { engine, spirit, advance: (ms: number) => (t += ms) };
}
const COURSE: Piece[] = [
  { kind: 'start', x: 0, y: 0, z: 9 },
  { kind: 'ring', x: 4, y: 1, z: 9 },
  { kind: 'stone', x: 6, y: 1, z: 9 },
  { kind: 'ring', x: 8, y: 2, z: 9 },
  { kind: 'ring', x: 12, y: 1, z: 9 },
];
/** Straight through the rings, `pace` tiles a sample. */
function run(pace: number, to = 12.5) {
  let trace = '';
  for (let x = 0; x <= to; x += pace) trace += packPoint(x, Math.abs(x - 8) < 1.5 ? 1 : 0.2, 9);
  return { ms: Math.round((trace.length / 6) * R.sampleMs), trace };
}
const code = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return (e as { code?: string }).code;
  }
};

describe('Courses of the players', () => {
  it('a course is only kinds and places, inside its limits', () => {
    const text = packCourse(COURSE);
    expect(readCourse(text, 17)).toEqual(COURSE);
    expect(readCourse(packCourse(COURSE.slice(0, 3)), 17)).toBeNull();
    expect(readCourse(packCourse(COURSE.slice(1)), 17)).toBeNull();
    expect(readCourse(packCourse([...COURSE, { kind: 'stone', x: 30, y: 1, z: 0 }]), 17)).toBeNull();
    expect(readCourse(packCourse([...COURSE, { kind: 'stone', x: 3, y: R.high + 5, z: 0 }]), 17)).toBeNull();
    expect(readCourse(packCourse([...COURSE, ...Array.from({ length: R.pieces }, (): Piece => ({ kind: 'stone', x: 1, y: 1, z: 1 }))]), 17)).toBeNull();
    for (const bad of [null, 3, '', 'hello', text + 'x', text.replace('r', 'q'), 'a' + text]) expect(readCourse(bad, 17)).toBeNull();
  });

  it('a run goes through every ring in order, as fast as a spirit can', () => {
    const { ms, trace } = run(0.8);
    expect(validRun(COURSE, ms, trace)).toBe(true);
    expect(validRun(COURSE, ms - 2000, trace)).toBe(false);
    expect(validRun(COURSE, run(5).ms, run(5).trace)).toBe(false);
    expect(validRun(COURSE, run(0.8, 9).ms, run(0.8, 9).trace)).toBe(false);
    // A pace that only a slide has, kept for a whole long course.
    const far: Piece[] = [COURSE[0]!, ...[20, 40, 60].map((x): Piece => ({ kind: 'ring', x, y: 1, z: 9 }))];
    expect(validRun(far, run(1.6, 61).ms, run(1.6, 61).trace)).toBe(true);
    expect(validRun(far, run(4, 61).ms, run(4, 61).trace)).toBe(false);
    // Backwards the rings do not count.
    expect(validRun([COURSE[0]!, ...COURSE.slice(1).reverse()], ms, trace)).toBe(false);
    // A fall: down, and back to the platform where it had been.
    const fell = trace.slice(0, 6 * 9) + [1, 2, 3].map((n) => packPoint(6.4, 1 - n * 1.5, 9)).join('') + trace.slice(6 * 8);
    expect(validRun(COURSE, (fell.length / 6) * R.sampleMs, fell)).toBe(true);
    // Never to a place where it has not been.
    const flew = trace.slice(0, 6 * 3) + trace.slice(6 * 9);
    expect(validRun(COURSE, (flew.length / 6) * R.sampleMs, flew)).toBe(false);
  });

  it('published by who finishes it, run by the others, tokens once, the record leaves its ghost', () => {
    const { engine, spirit, advance } = setup();
    const a = spirit('Ayame'), b = spirit('Botan'), c = spirit('Chiyo');
    const text = packCourse(COURSE), slow = run(0.4), fast = run(0.6), faster = run(0.9);
    expect(code(() => engine.courseSave(a.agent(), text, 5000, ''))).toBe('bad_run');
    expect(code(() => engine.courseSave(a.agent(), 'nope', slow.ms, slow.trace))).toBe('bad_course');
    const v = engine.courseSave(a.agent(), text, slow.ms, slow.trace);
    expect(v).toMatchObject({ pieces: text, card: { handle: a.handle, rings: 3, runs: 0, mine: slow.ms }, ghost: { handle: a.handle } });
    const { version } = v.card;
    expect(engine.courseList(b.agent()).courses).toMatchObject([{ handle: a.handle, mine: null }]);

    // Beats the builder at the first try: both tokens, one to the builder, and the builder hears about it.
    const r = engine.courseFinish(b.agent(), a.handle, version, fast.ms, fast.trace);
    expect(r).toMatchObject({ best: true, beat: 'Ayame', got: R.tokens.finish + R.tokens.beat, ghost: { handle: b.handle, trace: fast.trace }, card: { runs: 1 } });
    expect(engine.isleView(a.agent()).tokens.have).toBe(R.tokens.builder);
    expect(engine.courseFinish(b.agent(), a.handle, version, slow.ms, slow.trace)).toMatchObject({ best: false, beat: null, got: 0 });
    // The builder does not earn from their own course.
    expect(engine.courseFinish(a.agent(), a.handle, version, faster.ms, faster.trace)).toMatchObject({ best: true, beat: 'Botan', got: 0 });

    // Built again: times start over, tokens do not.
    advance(60_000);
    const again = engine.courseSave(a.agent(), text, slow.ms, slow.trace);
    expect(again.card.version).toBeGreaterThan(version);
    expect(again.board).toHaveLength(1);
    expect(code(() => engine.courseFinish(b.agent(), a.handle, version, fast.ms, fast.trace))).toBe('course_changed');
    expect(engine.courseFinish(b.agent(), a.handle, again.card.version, fast.ms, fast.trace).got).toBe(0);
    expect(engine.courseFinish(c.agent(), a.handle, again.card.version, slow.ms, slow.trace).got).toBe(R.tokens.finish);

    expect(engine.courseRemove(a.agent()).courses).toEqual([]);
    expect(code(() => engine.courseView(b.agent(), a.handle))).toBe('course_gone');
  });
});

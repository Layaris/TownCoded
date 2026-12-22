import { describe, expect, it } from 'vitest';
import { frameGap, isDue } from '../src/three/FramePace';

/** Frames drawn in a second on a screen of `hz`. */
function drawn(hz: number, gap: number) {
  let last = 0;
  let frames = 0;
  for (let i = 1; i <= hz; i++) if (isDue(i * 1000 / hz - last, gap)) { last = i * 1000 / hz; frames++; }
  return frames;
}

describe('frame pace', () => {
  it('halves the work of a phone left alone and keeps it smooth when touched', () => {
    expect(drawn(60, frameGap(false, true, true))).toBe(30);
    expect(drawn(60, frameGap(false, true, false))).toBe(60);
    expect(drawn(120, frameGap(false, true, false))).toBe(60);
  });
  it('never skips frames on a 60 Hz or 90 Hz computer, and never at all on high quality', () => {
    for (const hz of [60, 90]) expect(drawn(hz, frameGap(false, false, true))).toBe(hz);
    expect(drawn(144, frameGap(false, false, true))).toBe(72);
    expect(drawn(144, frameGap(false, false, false))).toBe(144);
    expect(drawn(144, frameGap(true, true, true))).toBe(144);
  });
});

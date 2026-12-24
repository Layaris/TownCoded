import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchLine } from '../src/line';

/** A line that looks open and carries nothing: what a phone is left with when it changes network. */
describe('a live line', () => {
  let back: () => void;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', { CONNECTING: 0, OPEN: 1 });
    vi.stubGlobal('window', { addEventListener: (_: string, f: () => void) => (back = f), removeEventListener: () => undefined });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const start = (answers: boolean) => {
    const seen = { again: 0, asked: 0 };
    const ws = { readyState: 1, send: () => (seen.asked++, answers && setTimeout(() => line.heard(), 40)) };
    const line = watchLine(() => ws as unknown as WebSocket, () => seen.again++);
    return { seen, ws, line };
  };

  it('is left alone as long as the town answers', () => {
    const { seen, line } = start(true);
    vi.advanceTimersByTime(3600_000);
    back();
    vi.advanceTimersByTime(10_000);
    expect(seen.again).toBe(0);
    expect(seen.asked).toBeLessThan(75);
    line.stop();
    vi.advanceTimersByTime(3600_000);
    expect(seen.asked).toBeLessThan(75);
  });

  it('that no longer answers is opened again, at once when the network comes back', () => {
    const slow = start(false);
    vi.advanceTimersByTime(101_000);
    expect(slow.seen.again).toBe(1);
    slow.line.stop();
    const quick = start(false);
    back();
    vi.advanceTimersByTime(4100);
    expect(quick.seen.again).toBe(1);
    quick.ws.readyState = 3;
    back();
    expect(quick.seen.again).toBe(2);
    // One that is being opened already is not opened twice.
    quick.ws.readyState = 0;
    back();
    vi.advanceTimersByTime(4100);
    expect(quick.seen.again).toBe(2);
    quick.line.stop();
  });
});

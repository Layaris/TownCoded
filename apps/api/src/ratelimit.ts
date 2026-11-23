/**
 * Fixed-window rate limiter kept in the Durable Object's memory. The world is a
 * single object, so limits are global. Memory is lost when the object is
 * evicted, which only makes limits more lenient, never stricter.
 */
export class RateLimiter {
  private windows = new Map<string, { count: number; resetAt: number }>();
  private lastSweep = 0;

  constructor(private readonly now: () => number = Date.now) {}

  allow(key: string, max: number, windowMs: number): boolean {
    const t = this.now();
    this.sweep(t);
    const w = this.windows.get(key);
    if (!w || w.resetAt <= t) {
      this.windows.set(key, { count: 1, resetAt: t + windowMs });
      return true;
    }
    if (w.count >= max) return false;
    w.count++;
    return true;
  }

  private sweep(t: number): void {
    if (t - this.lastSweep < 60_000 && this.windows.size < 50_000) return;
    this.lastSweep = t;
    for (const [k, w] of this.windows) if (w.resetAt <= t) this.windows.delete(k);
  }
}

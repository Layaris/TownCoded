import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

/** After this long without a touch the island is only being watched. */
const REST_MS = 4000;

/** Milliseconds between two frames; 0 = every frame of the screen. */
export function frameGap(smooth: boolean, lightweight: boolean, resting: boolean): number {
  if (smooth || (!lightweight && !resting)) return 0;
  return 1000 / (lightweight && resting ? 30 : 60);
}
/** Screens tick at their own rate: a frame slightly early is better than a skipped one. */
export const isDue = (elapsed: number, gap: number) => elapsed >= gap * .65;

/**
 * Draws the island at the pace it needs, because every frame costs battery. While someone moves it, it is as smooth as
 * the screen allows (60 a second on phones); left alone it goes on at 60, or 30 on phones. `smooth` never slows down.
 * The Canvas must use frameloop="never".
 */
export function FramePace({ hold, paused, smooth, lightweight, busy, shadows, stir }: {
  /** True while the materials of the first picture are being prepared. */
  hold?: { readonly current: boolean };
  paused: boolean; smooth: boolean; lightweight: boolean;
  /** Walking, watching or flying: always at full pace. */
  busy: boolean;
  shadows: boolean;
  /** Changes whenever the camera starts to move on its own. */
  stir: string;
}) {
  const advance = useThree((s) => s.advance);
  const clock = useThree((s) => s.clock);
  const gl = useThree((s) => s.gl);
  const touched = useRef(0);
  useEffect(() => { touched.current = performance.now(); }, [stir, busy]);
  useEffect(() => {
    const touch = () => { touched.current = performance.now(); };
    const kinds = ['pointerdown', 'pointermove', 'wheel', 'touchmove', 'keydown'];
    const options = { passive: true, capture: true };
    kinds.forEach((kind) => window.addEventListener(kind, touch, options));
    return () => kinds.forEach((kind) => window.removeEventListener(kind, touch, options));
  }, []);
  useEffect(() => {
    if (paused) return;
    let frame = 0;
    let last = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (hold?.current) return;
      const resting = !busy && now - touched.current > REST_MS;
      if (!isDue(now - last, frameGap(smooth, lightweight, resting))) return;
      const dt = last ? Math.min(.25, (now - last) / 1000) : 1 / 60;
      last = now;
      advance(clock.elapsedTime + dt);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [paused, smooth, lightweight, busy, advance, clock, hold]);

  // Shadows are up to half of the drawing: thirty times a second is enough for them, and twenty on phones, where
  // spirits and pets have a contact shadow instead.
  const since = useRef(1);
  useEffect(() => {
    if (!shadows || smooth) return;
    const map = gl.shadowMap;
    map.autoUpdate = false;
    map.needsUpdate = true;
    return () => { map.autoUpdate = true; };
  }, [gl, shadows, smooth]);
  useFrame((_, dt) => {
    if (gl.shadowMap.autoUpdate) return;
    since.current += dt;
    if (since.current < (lightweight ? .045 : .028)) return;
    since.current = 0;
    gl.shadowMap.needsUpdate = true;
  });
  return null;
}

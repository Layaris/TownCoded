import type { Camera, Object3D, Scene, WebGLRenderer } from 'three';

/** After this long the thing is shown anyway: a short stop is better than an empty place. */
const PATIENCE_MS = 3000;

/**
 * Prepares the materials of `what` before it is drawn the first time. The graphics card does it on its own while the island goes on;
 * drawing at once would stop the page until each of them is ready.
 */
export function warmed(gl: WebGLRenderer, what: Object3D, camera: Camera, scene: Scene): Promise<void> {
  return new Promise((done) => {
    const late = setTimeout(done, PATIENCE_MS);
    const ready = () => { clearTimeout(late); done(); };
    try {
      gl.compileAsync(what, camera, scene).then(ready, ready);
    } catch {
      ready();
    }
  });
}

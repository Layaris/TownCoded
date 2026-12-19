/** A single anonymous frame sample for the admin's own tab. No server-side telemetry. */
export type FrameSample = {
  at: number;
  fps: number;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  lite: boolean;
};
export function recordFrame(sample: FrameSample) {
  try {
    sessionStorage.setItem('tc_last_frame', JSON.stringify(sample));
  } catch {
    /* disabled storage */
  }
}
export function lastFrame(): FrameSample | null {
  try {
    return JSON.parse(sessionStorage.getItem('tc_last_frame') ?? 'null');
  } catch {
    return null;
  }
}

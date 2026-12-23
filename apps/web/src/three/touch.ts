/**
 * One thing against another, on the ground. Alone in its file, without three: every page follows the duels, and the pages made
 * of text must not download the 3D library for this.
 */

/** How wide a walking spirit is, from its middle. */
export const RADIUS = 0.34;

export interface Solid {
  x: number;
  z: number;
  /** As a circle: what the camera and whoever looks for a free place count on. */
  r: number;
  /** Height, for the camera (it never ends up inside a roof) and for who falls from the sky. Low things leave it out. */
  h?: number;
  /** Its real walls, when they are not round: half sizes, and how it is turned. */
  box?: { hx: number; hz: number; cos: number; sin: number };
  /** Something small of the walks: it moves a spirit out gently, and nobody bounces off its top. */
  soft?: boolean;
}
export const boxOf = (hx: number, hz: number, ry: number): NonNullable<Solid['box']> => ({ hx, hz, cos: Math.cos(ry), sin: Math.sin(ry) });

const push = { x: 0, z: 0, deep: 0 };
/** How deep something `room` wide is inside a solid, and which way is out (one object, used again at every call). Null when it does not touch. */
export function touch(s: Solid, x: number, z: number, room: number): typeof push | null {
  const dx = x - s.x, dz = z - s.z;
  if (!s.box) {
    const gap = s.r + room, far = dx * dx + dz * dz;
    if (far >= gap * gap) return null;
    const d = Math.sqrt(far);
    if (d > 0.001) [push.x, push.z] = [dx / d, dz / d];
    else [push.x, push.z] = [1, 0];
    push.deep = gap - d;
    return push;
  }
  const { hx, hz, cos, sin } = s.box;
  const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
  const ox = Math.abs(lx) - hx, oz = Math.abs(lz) - hz;
  if (ox >= room || oz >= room) return null;
  let nx = 0, nz = 0;
  if (ox > 0 && oz > 0) {
    // Around a corner, not into it.
    const d = Math.hypot(ox, oz);
    if (d >= room) return null;
    [nx, nz, push.deep] = [(Math.sign(lx) * ox) / d, (Math.sign(lz) * oz) / d, room - d];
  } else if (ox > oz) [nx, push.deep] = [Math.sign(lx) || 1, room - ox];
  else [nz, push.deep] = [Math.sign(lz) || 1, room - oz];
  push.x = nx * cos + nz * sin;
  push.z = nz * cos - nx * sin;
  return push;
}

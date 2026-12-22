import * as THREE from 'three';

/**
 * The hands of the spirits: sculpted open, they close around what they hold. The files know only the forearm; which finger a
 * point belongs to is found here, in the measures of the hand: `along` the fingers, to the `front`, `in` towards the body.
 */
type V3 = [number, number, number];
/** The right palm, in the space of the body. */
export const PALM = new THREE.Vector3(0.59, 0.57, 0.04);
const down = PALM.clone().sub(new THREE.Vector3(0.445, 0.87, 0.005)).normalize();
const inward = new THREE.Vector3().crossVectors(down, new THREE.Vector3(0, 0, 1)).normalize();
const front = new THREE.Vector3().crossVectors(inward, down);
const place = (a: number, f: number, i: number): V3 => PALM.clone().addScaledVector(down, a).addScaledVector(front, f).addScaledVector(inward, i).toArray() as V3;

/** Where the axis of a handle goes through the right hand. */
export const GRIP = place(0.050, 0, 0.050);
const KNUCKLES = place(0.040, 0, 0.004), MIDDLE = place(0.098, 0, 0.008), THUMB = place(-0.012, 0.050, 0.014);
const left = ([x, y, z]: readonly [number, number, number]): V3 => [-x, y, z];

export const HAND_BONES = {
  handL: ['foreL', ...left(GRIP)], fingL: ['handL', ...left(KNUCKLES)], tipL: ['fingL', ...left(MIDDLE)], thumbL: ['handL', ...left(THUMB)],
  handR: ['foreR', ...GRIP], fingR: ['handR', ...KNUCKLES], tipR: ['fingR', ...MIDDLE], thumbR: ['handR', ...THUMB],
} as const;
type HandBone = keyof typeof HAND_BONES | 'foreL' | 'foreR';
type Side = 'L' | 'R';

const { smoothstep } = THREE.MathUtils;
const p = new THREE.Vector3(), q = new THREE.Vector3(), line = new THREE.Line3();
const thumb = [place(-0.015, 0.055, 0.012), place(0.030, 0.098, 0.028), place(0.075, 0.108, 0.042)].map((v) => new THREE.Vector3(...v));
const index = [place(0.030, 0.058, 0), place(0.097, 0.060, 0.004), place(0.147, 0.056, 0.055)].map((v) => new THREE.Vector3(...v));
const away = (chain: THREE.Vector3[]) => Math.min(...chain.slice(1).map((b, i) => line.set(chain[i]!, b).closestPointToPoint(p, true, q).distanceTo(p)));

/** The bones that move a point of the skin of the hand, and how much. */
export function jointed([x, y, z]: V3, side: Side): [HandBone, number][] {
  p.set(side === 'R' ? x : -x, y, z);
  const mine = away(thumb), other = away(index);
  p.sub(PALM);
  const a = p.dot(down), f = p.dot(front);
  const hand = smoothstep(a, -0.13, -0.035);
  const onThumb = f > 0.045 && mine < other ? smoothstep(p.dot(down) + (f - 0.055), -0.01, 0.045) : 0;
  const finger = onThumb ? 0 : smoothstep(a, 0.024, 0.058), tip = smoothstep(a, 0.080, 0.112);
  if (onThumb) return [[`fore${side}`, 1 - hand], [`hand${side}`, hand * (1 - onThumb)], [`thumb${side}`, hand * onThumb]];
  return [[`fore${side}`, 1 - hand], [`hand${side}`, hand * (1 - finger)], [`fing${side}`, hand * finger * (1 - tip)], [`tip${side}`, hand * finger * tip]];
}

type Joints = Record<keyof typeof HAND_BONES, THREE.Object3D>;
const ahead = new THREE.Vector3(0, 0, 1), way = new THREE.Vector3(), turn = new THREE.Quaternion(), rest = new THREE.Quaternion();
const axis = { L: front.clone().multiply(new THREE.Vector3(-1, 1, 1)), R: front };
/** How far a wrist turns after a handle. */
const REACH = 1.0;

/** Closes a hand, from 0 (as sculpted) to 1 (a fist), and turns it so that the handle, that points like the z of `along`, lies across the palm. */
export function close(b: Joints, side: Side, grip: number, along: THREE.Quaternion | null) {
  const s = side === 'R' ? 1 : -1;
  b[`fing${side}`].quaternion.setFromAxisAngle(axis[side], -s * 0.85 * grip);
  b[`tip${side}`].quaternion.setFromAxisAngle(axis[side], -s * 1.45 * grip);
  b[`thumb${side}`].rotation.set(0.25 * grip, -s * 0.95 * grip, -s * 0.55 * grip);
  // A hand that holds is a little larger: the fingers go around handles made for heroes.
  b[`hand${side}`].scale.setScalar(along ? 1 + 0.22 * grip : 1);
  if (along && grip) {
    way.copy(ahead).applyQuaternion(along);
    turn.setFromUnitVectors(ahead, way);
    const angle = 2 * Math.acos(Math.min(1, Math.abs(turn.w)));
    b[`hand${side}`].quaternion.copy(rest.identity()).slerp(turn, grip * Math.min(1, REACH / Math.max(angle, 1e-4)));
  } else b[`hand${side}`].quaternion.identity();
}

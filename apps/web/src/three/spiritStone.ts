import { useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AgentView } from '@towncoded/shared';
import { cord } from './gearShapes';
import { enableMeshopt } from './gltf';
import { newSpirits } from './graphics';
import { hatModel } from './isleShapes';
import { stone, useFirstStone } from './OfudaRig';
import { BONES, BONE_NAMES, spiritFiles, spiritShape, type BoneName } from './spiritParts';

const SCALE = 0.76;
/** One arm up to the sky, the other on the hip, a step forward. */
const POSE: Partial<Record<BoneName, [number, number, number]>> = {
  rightArm: [-0.2, 0, 2.0], foreR: [-0.15, 0, 0.25], leftArm: [0.1, 0, -0.42], foreL: [-0.35, 0, 0.5], leftLeg: [-0.14, 0, -0.05], rightLeg: [0.12, 0, 0.05], shinR: [0.14, 0, 0], head: [-0.1, 0, 0], chest: [-0.05, 0, 0],
};

/** The face of the spirits is painted, and stone has no paint: brows, closed eyes and mouth are cut on the head as small ridges. */
function features(head: THREE.BufferGeometry) {
  const p = head.attributes.position!, mark = head.attributes.mark!, index = head.index!;
  const front: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    // 3 is the kind "face" of spiritPaint.ts.
    if (t.every((k) => mark.getX(k) === 3 && p.getZ(k) > 0)) front.push(...t);
  }
  const depth = (x: number, y: number) => {
    let z = 0;
    for (let i = 0; i < front.length; i += 3) {
      const [a, b, c] = [front[i]!, front[i + 1]!, front[i + 2]!];
      const x0 = p.getX(a), y0 = p.getY(a), x1 = p.getX(b) - x0, y1 = p.getY(b) - y0, x2 = p.getX(c) - x0, y2 = p.getY(c) - y0, det = x1 * y2 - x2 * y1;
      if (Math.abs(det) < 1e-12) continue;
      const u = ((x - x0) * y2 - x2 * (y - y0)) / det, v = (x1 * (y - y0) - (x - x0) * y1) / det;
      if (u >= -0.001 && v >= -0.001 && u + v <= 1.001) z = Math.max(z, p.getZ(a) * (1 - u - v) + p.getZ(b) * u + p.getZ(c) * v);
    }
    return z;
  };
  const line = (points: [number, number][], width: number) => cord(points.map(([x, y]) => [x, y, depth(x, y) + 0.001]), (t) => width * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, Math.max(0, t)))), 14, 6);
  const arc = (cx: number, cy: number, half: number, bend: number, tilt = 0): [number, number][] => [-1, -0.5, 0, 0.5, 1].map((k) => [cx + k * half, cy + bend * (1 - k * k) + tilt * k]);
  return [
    ...[-1, 1].flatMap((s) => [line(arc(s * 0.2, 1.66, 0.092, -0.042, s * 0.012), 0.0135), line(arc(s * 0.218, 1.842, 0.078, 0.022, s * -0.012), 0.012)]),
    line(arc(0, 1.488, 0.062, -0.022), 0.0085),
  ];
}

function carve(agent: AgentView, scenes: { role: ReturnType<typeof spiritFiles>[number]['role']; scene: THREE.Object3D }[]) {
  const { geometry, kept } = spiritShape(agent, scenes);
  // The same bones, set once.
  const bones = BONE_NAMES.map(() => new THREE.Object3D());
  const root = new THREE.Group();
  BONE_NAMES.forEach((name, i) => {
    const [up, x, y, z] = BONES[name], from = up ? BONES[up as BoneName] : null;
    bones[i]!.position.set(x - (from?.[1] ?? 0), y - (from?.[2] ?? 0), z - (from?.[3] ?? 0));
    bones[i]!.rotation.set(...(POSE[name] ?? [0, 0, 0]));
    (up ? bones[BONE_NAMES.indexOf(up as BoneName)]! : root).add(bones[i]!);
  });
  root.updateMatrixWorld(true);
  const moved = BONE_NAMES.map((name, i) => bones[i]!.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(-BONES[name][1], -BONES[name][2], -BONES[name][3])));
  const pieces: THREE.BufferGeometry[] = [];
  const finish = (position: Float32Array, normal: Float32Array, tone: (i: number) => number, index: ArrayLike<number>) => {
    const n = position.length / 3, color = new Float32Array(n * 3), g = new THREE.BufferGeometry();
    for (let i = 0; i < n; i++) {
      // Light from above, as on every shape of the island.
      const v = tone(i) * (0.86 + 0.14 * normal[i * 3 + 1]!);
      color.set([v, v * 1.005, v * 0.965], i * 3);
    }
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n), 1));
    g.setIndex(Array.from(index));
    pieces.push(g);
  };
  const v = new THREE.Vector3(), w = new THREE.Vector3(), sum = new THREE.Vector3();
  {
    const { position: p, normal: m, paint, mark, skinIndex: j, skinWeight: k } = geometry.attributes as Record<string, THREE.BufferAttribute>;
    const at = new Float32Array(p!.count * 3), up = new Float32Array(p!.count * 3);
    for (let i = 0; i < p!.count; i++) {
      for (const [from, to, point] of [[p!, at, true], [m!, up, false]] as const) {
        v.fromBufferAttribute(from, i);
        sum.set(0, 0, 0);
        for (let b = 0; b < 4; b++) {
          const weight = k!.getComponent(i, b);
          if (!weight) continue;
          const matrix = moved[j!.getComponent(i, b)]!;
          sum.addScaledVector(point ? w.copy(v).applyMatrix4(matrix) : w.copy(v).transformDirection(matrix), weight);
        }
        (point ? sum : sum.normalize()).toArray(to, i * 3);
      }
    }
    // The folds stay dark, as where the rain does not wash.
    finish(at, up, (i) => stone(paint!.getX(i), paint!.getY(i), paint!.getZ(i)) * (0.72 + 0.28 * mark!.getY(i)), geometry.index!.array);
  }
  const head = moved[BONE_NAMES.indexOf('head')]!;
  const add = (g: THREE.BufferGeometry, matrix: THREE.Matrix4, tone: number) => {
    const c = g.attributes.color, own = g.clone().applyMatrix4(matrix), n = own.attributes.position!.count;
    const list = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => Float32Array.from({ length: n * 3 }, (_, i) => a.getComponent(Math.floor(i / 3), i % 3));
    finish(list(own.attributes.position!), list(own.attributes.normal!), (i) => (c && !tone ? stone(c.getX(i), c.getY(i), c.getZ(i)) : tone || 0.6), own.index ? own.index.array : Array.from({ length: n }, (_, i) => i));
    own.dispose();
  };
  for (const g of features(geometry)) {
    add(g, head, 0.36);
    g.dispose();
  }
  const hat = hatModel(agent.head);
  if (hat) add(hat, head, 0);
  // What has a picture on it, plain.
  for (const { geometry: g, bone } of kept) if (g.attributes.normal) add(g, new THREE.Matrix4().copy(moved[BONE_NAMES.indexOf(bone)]!).multiply(new THREE.Matrix4().makeTranslation(BONES[bone][1], BONES[bone][2], BONES[bone][3])), 0.62);
  const whole = mergeGeometries(pieces)!.scale(SCALE, SCALE, SCALE);
  for (const g of [...pieces, geometry, ...kept.map((k) => k.geometry)]) g.dispose();
  return whole;
}

function useNewStone(agent: AgentView): THREE.BufferGeometry {
  const files = spiritFiles(agent);
  const models = useLoader(GLTFLoader, files.map((f) => f.url), enableMeshopt);
  const key = JSON.stringify([files.map((f) => f.url), agent.look, agent.head]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const carved = useMemo(() => carve(agent, models.map((m, i) => ({ role: files[i]!.role, scene: m.scene }))), [models, key]);
  useEffect(() => () => carved.dispose(), [carved]);
  return carved;
}
/** The spirit carved in stone: one geometry with painted vertices for `isleMaterial()`. */
export const useStone = newSpirits ? useNewStone : useFirstStone;

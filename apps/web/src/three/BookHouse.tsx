import { useMemo, useRef, useEffect, useLayoutEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { Craft } from './Craft';

function cover(width: number) {
  const c = new Craft(),
    w = width + 0.7;
  for (const side of [-1, 1]) {
    const slope = side * 0.33;
    c.add(new T.BoxGeometry(w, 0.14, 2.47).rotateX(slope), '#334259', 0, 2.67, side * 1.14);
    for (let j = 0; j <= 20; j++)
      c.add(
        new T.CylinderGeometry(0.063, 0.063, 2.49, 7).rotateX(Math.PI / 2 + slope),
        j % 2 ? '#546578' : '#475971',
        (j / 20 - 0.5) * w,
        2.77,
        side * 1.14,
      );
    c.beam('#873e2d', 0, 2.24, side * 2.27, w, 0.12, 0.13);
    c.beam('#ecb96b', 0, 2.29, side * 2.34, w, 0.028, 0.024);
  }
  c.beam('#263648', 0, 3.14, 0, w + 0.15, 0.19, 0.22);
  for (const side of [-1, 1]) c.bead('#e7ad58', side * w * 0.5, 3.22, 0, 0.12);
  return c.finish()!;
}
function door(w: number, side: number) {
  const c = new Craft();
  c.beam('#ffdfaa', 0, 1.1, 0, w, 2.2, 0.067);
  for (let i = 0; i <= 8; i++) c.beam('#8e492c', w * (i / 8 - 0.5), 1.1, 0.046, 0.031, 2.2, 0.034);
  for (let i = 0; i <= 6; i++) c.beam('#83422d', 0, 0.42 + i * 0.29, 0.046, w, 0.037, 0.035);
  c.beam('#88452c', 0, 0.2, 0.05, w, 0.4, 0.07);
  for (const x of [-1, 1]) c.beam('#572e29', x * w * 0.49, 1.1, 0.07, 0.09, 2.2, 0.09);
  c.beam('#4e2924', -side * (w * 0.5 - 0.19), 1, 0.072, 0.085, 0.26, 0.06);
  c.bead('#fac163', -side * (w * 0.5 - 0.19), 1, 0.11, 0.037, 0.09, 0.02);
  c.bead('#bd4231', side * w * 0.29, 1.67, 0.19, 0.16, 0.245, 0.16);
  for (const y of [1.43, 1.91]) c.post('#603024', side * w * 0.29, y, 0.19, 0.093, 0.074);
  c.post('#cd833c', side * w * 0.29, 2.07, 0.19, 0.019, 0.31);
  return c.finish()!;
}
const ease = (n: number) => T.MathUtils.smootherstep(n, 0, 1);
export function BookHouse({ width, finish, target }: { width: number; finish: () => void; target: T.Vector3 }) {
  const roof = useRef<T.Mesh>(null),
    left = useRef<T.Mesh>(null),
    right = useRef<T.Mesh>(null);
  const parts = useMemo(() => [cover(width), door(width / 2, -1), door(width / 2, 1)] as const, [width]);
  useEffect(() => () => parts.forEach((p) => p.dispose()), [parts]);
  const age = useRef(0);
  const end = useMemo(() => new T.Vector3(), []);
  const start = useMemo(() => new T.Vector3(), []);
  useLayoutEffect(() => {
    age.current = 0;
  }, [width]);
  useFrame(({ camera }, dt) => {
    if (!roof.current || !left.current || !right.current) return;
    if (!age.current) {
      end.copy(camera.position);
      start
        .set(0.11, 0.29, 1)
        .normalize()
        .multiplyScalar(end.distanceTo(target) * 1.25)
        .add(target);
    }
    const t = (age.current += Math.min(dt, 0.16));
    roof.current.position.y = ease((t - 0.18) / 0.85) * 6;
    const slide = width * (0.25 + ease((t - 0.32) / 0.96) * 2.3);
    left.current.position.x = -slide;
    right.current.position.x = slide;
    camera.position.lerpVectors(start, end, ease((t - 0.34) / 1.08));
    camera.lookAt(target);
    if (t >= 1.43) finish();
  });
  return (
    <>
      <mesh ref={roof} geometry={parts[0]} position={[0, 0, 0.18]}>
        <meshStandardMaterial vertexColors />
      </mesh>
      <mesh ref={left} geometry={parts[1]} position={[-width / 4, 0, 2.1]}>
        <meshStandardMaterial vertexColors />
      </mesh>
      <mesh ref={right} geometry={parts[2]} position={[width / 4, 0, 2.1]}>
        <meshStandardMaterial vertexColors />
      </mesh>
    </>
  );
}

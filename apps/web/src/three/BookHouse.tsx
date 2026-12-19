import { useMemo, useRef, useEffect, useLayoutEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { Craft } from './Craft';

const blue = '#24384c',
  red = '#873e2c',
  brass = '#f2ba62',
  walnut = '#552c25';

function cover(width: number) {
  const c = new Craft(),
    w = width + 0.69;
  // Lift only the corners. Bend the tile seams and lip with the same profile.
  const bend = (g: T.BufferGeometry) => {
    const pos = g.getAttribute('position');
    for (let n = 0; n < pos.count; n++) {
      const x = pos.getX(n),
        z = pos.getZ(n);
      const lift = 0.18 * Math.pow((Math.abs(x) * 2) / w, 6) + 0.075 * Math.pow(Math.abs(z) / 2.25, 4);
      pos.setY(n, pos.getY(n) + lift);
    }
    g.computeVertexNormals();
    return g;
  };
  for (const s of [-1, 1]) {
    const slope = s * 0.346;
    // The lintel and corner brackets close the seam above the doors.
    c.beam(walnut, 0, 2.132, s * 1.965, w - 0.41, 0.264, 0.22);
    c.beam(red, 0, 2.181, s * 2.055, w - 0.42, 0.084, 0.12);
    for (const t of [-1, 1]) {
      c.beam(walnut, t * (width / 2 - 0.12), 2.206, s * 2.016, 0.213, 0.238, 0.44);
      c.beam(brass, t * (width / 2 - 0.12), 2.115, s * 2.232, 0.107, 0.107, 0.023, 0, Math.PI / 4);
    }
    const panel = new T.BoxGeometry(w, 0.105, 2.456, 18, 1, 6).rotateX(slope).translate(0, 2.558, s * 1.142);
    c.add(bend(panel), blue, 0, 0, 0);
    const tiles = Math.ceil(w / 0.207);
    for (let j = 0; j <= tiles; j++) {
      const x = (j / tiles - 0.5) * w;
      const tile = new T.CylinderGeometry(0.051, 0.057, 2.485, 8, 6).rotateX(Math.PI / 2 + slope).translate(x, 2.625, s * 1.142);
      c.add(bend(tile), j % 2 ? '#506278' : '#536980', 0, 0, 0);
      if (s === 1) {
        const y = 2.288 + 0.18 * Math.pow((Math.abs(x) * 2) / w, 6);
        c.add(new T.CylinderGeometry(0.062, 0.062, 0.058, 10).rotateX(Math.PI / 2), blue, x, y, 2.328);
        c.bead(j % 3 === 0 ? brass : '#7a8e98', x, y, 2.364, 0.026, 0.026, 0.012);
      }
    }
    c.add(bend(new T.BoxGeometry(w, 0.123, 0.108, 20).translate(0, 2.064, s * 2.286)), walnut, 0, 0, 0);
    c.add(bend(new T.BoxGeometry(w, 0.043, 0.121, 20).translate(0, 2.112, s * 2.292)), brass, 0, 0, 0);
  }
  c.add(bend(new T.BoxGeometry(w + 0.038, 0.158, 0.215, 20).translate(0, 3.046, 0)), blue, 0, 0, 0);
  for (const s of [-1, 1]) {
    c.beam(blue, s * w * 0.491, 3.23, 0, 0.215, 0.17, 0.249, 0, s * 0.3);
    c.bead(brass, s * w * 0.49, 3.267, 0.132, 0.063, 0.063, 0.032);
  }
  return c.finish()!;
}

function door(w: number, side: number) {
  const c = new Craft();
  const left = -w / 2;
  c.beam('#ffe5b8', 0, 1.087, 0, w, 2.17, 0.065);
  // The tall paper lights are framed by a pierced transom and a lacquer dado.
  const bays = Math.ceil(w / 0.37);
  for (let i = 0; i <= bays; i++) {
    c.beam('#81442d', left + (w * i) / bays, 1.204, 0.046, 0.027, 1.561, 0.038);
    if (i === bays) continue;
    const x = left + (w * (i + 0.5)) / bays;
    for (const s of [-1, 1]) {
      const dx = (w / bays) * 0.226;
      const angle = Math.atan2(0.203, 2 * dx);
      c.beam('#a6603a', x + s * dx, 1.84, 0.055, Math.hypot(0.203, 2 * dx), 0.022, 0.029, 0, -s * angle);
    }
  }
  for (const y of [0.541, 0.92, 1.308, 1.69, 1.978]) c.beam('#82452d', 0, y, 0.05, w, 0.038, 0.042);
  for (const y of [0.468, 1.675, 2.022]) c.beam(walnut, 0, y, 0.068, w, 0.066, 0.055);
  c.beam('#194951', 0, 0.23, 0.05, w, 0.46, 0.085);
  for (let j = 0; j < bays; j++) {
    const x = left + ((j + 0.5) * w) / bays;
    for (const scale of [0.17, 0.128, 0.086]) {
      c.add(new T.RingGeometry(scale - 0.013, scale, 9, 1, 0, Math.PI), j % 2 ? '#699588' : '#b49d69', x, 0.145, 0.099);
    }
  }
  c.beam(walnut, 0, 0.049, 0.073, w, 0.136, 0.085);
  for (const y of [0.125, 0.41, 1.669]) c.beam(brass, 0, y, 0.105, w, 0.017, 0.014);
  for (const x of [-1, 1]) {
    c.beam(walnut, x * (w * 0.5 - 0.045), 1.075, 0.078, 0.09, 2.153, 0.107);
    for (const y of [0.166, 1.943]) c.beam(brass, x * (w * 0.5 - 0.045), y, 0.14, 0.077, 0.077, 0.013, 0, Math.PI * 0.25);
  }
  const handle = -side * (w * 0.5 - 0.164);
  c.beam('#4d2e2b', handle, 1.049, 0.088, 0.125, 0.301, 0.057);
  c.add(new T.TorusGeometry(0.065, 0.016, 6, 12), brass, handle, 1.025, 0.14);
  c.bead(brass, handle, 1.095, 0.139, 0.031);
  const x = side * w * 0.318;
  c.post(walnut, x, 1.92, 0.247, 0.015, 0.346);
  c.bead('#d83523', x, 1.503, 0.245, 0.175, 0.25, 0.175);
  for (let i = -3; i <= 3; i++) {
    const y = i * 0.061;
    c.post(i === 0 ? '#ffb24c' : '#a02a1a', x, 1.503 + y, 0.245, 0.175 * Math.sqrt(1 - (y / 0.25) ** 2) + 0.004, 0.014);
  }
  for (const y of [1.276, 1.731]) {
    c.post(walnut, x, y, 0.245, 0.107, 0.06);
    c.post(brass, x, y, 0.245, 0.108, 0.014);
  }
  c.post('#c33620', x, 1.164, 0.245, 0.012, 0.165, 0.031);
  c.bead(brass, x, 1.22, 0.245, 0.032);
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
    roof.current.position.y = ease((t - 0.32) / 0.75) * 6;
    const slide = width * (0.25 + ease((t - 0.44) / 0.94) * 2.3);
    left.current.position.x = -slide;
    right.current.position.x = slide;
    camera.position.lerpVectors(start, end, ease((t - 0.43) / 1.04));
    camera.lookAt(target);
    if (t >= 1.48) finish();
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

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { seeded, type WorldSnapshot } from '@towncoded/shared';
import { isleSound, togetherSound } from '../sfx';
import { FLIGHT, OPEN_FOR, REACH, calm, craneNow, tellCrane, useCrane } from './crane';
import { dot, ease, useOwn } from './fightShapes';
import { ball, box, isleMaterial, model, pipe, turned, type Bit } from './isleShapes';
import { mapMarks } from './mapMarks';
import { live } from './sky';
import { touch } from './solids';
import { townLight } from './townLight';
import { glowTexture } from './voxel';
import { landUnder, solidsOf, thingsOf } from './walkGround';
import { aside, hearing, walkers } from './walkers';

const seconds = () => performance.now() / 1000;
const none = () => null;
/** Where the parcel leaves the claws: height over the lawn. */
const HANG = 2.3;
/** Big enough to be read from where the view of the walk stands. */
const SIZE = 1.4;
/** The part of the flight before the parcel is let go. */
const GO = FLIGHT - 0.85;

// ---------------------------------------------------------------------------
// The crane: one folded sheet. Every face is a flat triangle, the wings turn on the back.

type P = readonly [number, number, number];
const faces = (list: readonly (readonly [P, P, P])[]) => {
  const g = new THREE.BufferGeometry(), at: number[] = [], uv: number[] = [];
  for (const f of list) for (const p of f) {
    at.push(...p);
    // The print of the sheet, laid flat from above.
    uv.push(p[0] * 1.15 + 0.5, (p[2] + p[1] * 0.6) * 1.15 + 0.5);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
};
const both = (f: readonly [P, P, P]): (readonly [P, P, P])[] => [f, f.map(([x, y, z]) => [-x, y, z] as const) as unknown as readonly [P, P, P]];
const bodyShape = () => faces([
  // Keel, flanks and the hump of the back.
  ...both([[0, -0.2, 0.04], [0, 0.02, 0.36], [0.15, 0.06, 0.02]]), ...both([[0, -0.2, 0.04], [0.15, 0.06, 0.02], [0, 0.04, -0.36]]),
  ...both([[0, 0.24, 0], [0.15, 0.06, 0.02], [0, 0.02, 0.36]]), ...both([[0, 0.24, 0], [0, 0.04, -0.36], [0.15, 0.06, 0.02]]),
  // The neck, bent forward at the head.
  ...both([[0, -0.08, 0.2], [0.05, 0.1, 0.26], [0, 0.6, 0.56]]), ...both([[0.05, 0.1, 0.26], [0, 0.14, 0.2], [0, 0.6, 0.56]]),
  ...both([[0, 0.6, 0.54], [0.03, 0.5, 0.52], [0, 0.42, 0.82]]),
  // The tail, sharp and high.
  ...both([[0, -0.08, -0.18], [0.045, 0.1, -0.24], [0, 0.62, -0.72]]), ...both([[0.045, 0.1, -0.24], [0, 0.16, -0.16], [0, 0.62, -0.72]]),
]);
/** The right wing from its root at x = 0; the left one is its mirror. */
const wingShape = () => faces([
  [[0, 0, 0.3], [0.46, 0.05, 0.02], [0, 0.02, -0.3]],
  [[0, 0, 0.3], [0.62, 0.0, 0.16], [0.46, 0.05, 0.02]],
  [[0, 0.02, -0.3], [0.46, 0.05, 0.02], [0.6, 0.0, -0.18]],
  [[0.46, 0.05, 0.02], [0.62, 0, 0.16], [1.12, 0.02, -0.1]], [[0.46, 0.05, 0.02], [1.12, 0.02, -0.1], [0.6, 0, -0.18]],
]);

/** Washi with red waves and gold dust. */
function washi(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!, random = seeded('washi');
  g.fillStyle = '#fffaf0';
  g.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 18; row++)
    for (let i = -1; i < 9; i++) {
      const x = i * 32 + (row % 2) * 16, y = row * 16;
      for (const [r, color] of [[16, '#d8453b'], [13, '#fffaf0'], [10, '#d8453b'], [7, '#fffaf0'], [4, '#e9b949']] as const) {
        g.fillStyle = color;
        g.beginPath();
        g.arc(x, y, r, Math.PI, 0);
        g.fill();
      }
    }
  // One corner left white: the light side of the sheet.
  const fade = g.createLinearGradient(96, 0, 160, 0);
  fade.addColorStop(0, '#fffaf000');
  fade.addColorStop(0.5, '#fffaf0');
  fade.addColorStop(1, '#fffaf000');
  g.fillStyle = fade;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = i % 3 ? '#e9b94966' : '#ffffff';
    g.fillRect(random() * 256, random() * 256, 1 + random() * 2, 1 + random() * 2);
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// ---------------------------------------------------------------------------
// The parcel: a box in a knotted cloth

const CLOTH = '#7a3fa0', DARK = '#532a78', PETAL = '#ffd9ec', CORD = '#f2b83c';
const parcelBits = (): Bit[] => {
  const bits: Bit[] = [{ g: box(0.62, 0.4, 0.62, 0.11), c: CLOTH, low: DARK, at: [0, 0.2, 0] }];
  // The folds that climb from the corners to the knot.
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, x = Math.cos(a), z = Math.sin(a);
    bits.push({ g: pipe([[x * 0.39, 0.3, z * 0.39], [x * 0.3, 0.415, z * 0.3], [x * 0.14, 0.44, z * 0.14], [0, 0.46, 0]], 0.05, 8, 14), c: '#9458bd', low: CLOTH });
  }
  // Plum blossoms printed on the four sides and the top.
  const bloom = (x: number, y: number, z: number, turn: readonly [number, number, number], r: number) => {
    const face = new THREE.Euler(...turn), v = new THREE.Vector3();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      v.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyEuler(face);
      bits.push({ g: ball(r * 0.62, 9, 6), c: PETAL, at: [x + v.x, y + v.y, z + v.z], turn, size: [1, 1, 0.16] });
    }
    bits.push({ g: ball(r * 0.36, 8, 6), c: CORD, at: [x, y, z], turn, size: [1, 1, 0.5] });
  };
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    bloom(Math.sin(a) * 0.311 + Math.cos(a) * 0.12, 0.24, Math.cos(a) * 0.311 - Math.sin(a) * 0.12, [0, a, 0], 0.066);
    bloom(Math.sin(a) * 0.311 - Math.cos(a) * 0.15, 0.13, Math.cos(a) * 0.311 + Math.sin(a) * 0.15, [0, a, 0], 0.042);
  }
  // The knot and its two ears.
  bits.push({ g: ball(0.095, 16, 12), c: '#a468cc', low: CLOTH, at: [0, 0.48, 0], size: [1.15, 0.85, 1] });
  for (const s of [-1, 1]) {
    bits.push({ g: turned([[0.001, 0], [0.045, 0.03], [0.085, 0.13], [0.06, 0.24], [0.001, 0.32]], 14), c: '#b67bdb', low: CLOTH, at: [s * 0.04, 0.5, 0], turn: [0.1, 0.3 * s, -s * 0.85], size: [1, 1, 0.5] });
    bits.push({ g: turned([[0.001, 0], [0.04, 0.04], [0.06, 0.14], [0.001, 0.22]], 12), c: '#9458bd', low: DARK, at: [0, 0.48, s * 0.04], turn: [s * 1.15, 0, 0], size: [1, 1, 0.5] });
  }
  // A paper tag with a red seal.
  bits.push({ g: box(0.15, 0.2, 0.014, 0.006), c: '#fff8e6', at: [0.16, 0.34, 0.335], turn: [-0.12, 0, -0.16] }, { g: box(0.062, 0.062, 0.018, 0.006), c: '#d8453b', at: [0.166, 0.315, 0.337], turn: [-0.12, 0, -0.16] });
  return bits;
};
let parcelShape: THREE.BufferGeometry | null = null;
export const parcelModel = () => (parcelShape ??= model(parcelBits()));

/** A free place on the lawn a step away from this spirit, in front of it if possible. */
function spot(w: { x: number; z: number; yaw: number }, solids: ReturnType<typeof solidsOf>, land: (x: number, z: number) => boolean) {
  for (const far of [1.9, 1.3])
    for (const a of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, Math.PI]) {
      const x = w.x + Math.sin(w.yaw + a) * far, z = w.z + Math.cos(w.yaw + a) * far;
      if (land(x, z) && !solids.some((s) => touch(s, x, z, 0.45)) && !live.sky?.floors.some((f) => f.y < 2 && Math.hypot(f.x - x, f.z - z) < f.r + 0.5)) return { x, z };
    }
  return { x: w.x, z: w.z };
}

/** The paper crane that brings a parcel to who walks here, and the parcel until it is opened. */
export function CraneFx({ world, me }: { world: WorldSnapshot; me: string }) {
  const crane = useCrane();
  const solids = useMemo(() => [...solidsOf(world), ...thingsOf(world)], [world]);
  const land = useMemo(() => landUnder(world), [world.island.id, world.island.rings]);
  useFrame(() => {
    const c = craneNow(), w = walkers.get(me), now = seconds();
    if (!c || !w) return;
    if (c.phase === 'call') {
      // On the lawn, with nothing else going on.
      if (!calm.now || w.y > 0.25 || now - c.since < 0.8) return;
      togetherSound('friend', 0.8);
      tellCrane({ phase: 'fly', since: now, ...spot(w, solids, land) });
    } else if (c.phase === 'fly') {
      if (now - c.since > FLIGHT) tellCrane({ phase: 'down', since: now });
    } else if (c.phase === 'down') {
      const near = w.y < 1.2 && Math.hypot(w.x - c.x, w.z - c.z) < REACH;
      if (near !== c.near) tellCrane({ near });
    } else if (now - c.since > OPEN_FOR) tellCrane(null);
  });
  const here = crane && crane.phase !== 'call';
  const down = crane?.phase === 'down', x = crane?.x ?? 0, z = crane?.z ?? 0;
  useEffect(() => {
    if (!down) return;
    mapMarks.set('crane', { x, z, icon: '🎁', far: true });
    return () => void mapMarks.delete('crane');
  }, [down, x, z]);
  return here ? <Delivery key={`${x}:${z}`} at={{ x, z }} from={crane.phase === 'fly' ? crane.since : crane.since - FLIGHT} /> : null;
}

function Delivery({ at, from }: { at: { x: number; z: number }; from: number }) {
  // The first sight of it: later phases only change what the parcel does.
  const [born] = useState(from);
  const bird = useRef<THREE.Group>(null), right = useRef<THREE.Mesh>(null), left = useRef<THREE.Mesh>(null);
  const gift = useRef<THREE.Group>(null), bits = useRef<THREE.Group>(null), glow = useRef<THREE.Sprite>(null), cords = useRef<THREE.Group>(null);
  const thud = useRef(false);
  const [way] = useState(() => Math.random() * Math.PI * 2);
  const shapes = useMemo(() => ({ body: bodyShape(), wing: wingShape() }), []);
  const map = useMemo(washi, []);
  const m = useOwn(() => {
    const paper = new THREE.MeshStandardMaterial({ map, roughness: 0.82, side: THREE.DoubleSide, flatShading: true, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.3 });
    paper.onBeforeCompile = (shader) => townLight(shader);
    return {
      paper, string: new THREE.MeshStandardMaterial({ color: CORD, roughness: 0.6 }),
      a: new THREE.MeshBasicMaterial({ color: '#ffd76a', toneMapped: false }), b: new THREE.MeshBasicMaterial({ color: '#ff8fb8', toneMapped: false }), c: new THREE.MeshBasicMaterial({ color: '#fffaf0', toneMapped: false }),
      light: new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffd98c', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    };
  });
  useEffect(() => () => {
    shapes.body.dispose();
    shapes.wing.dispose();
    map.dispose();
  }, [shapes, map]);
  const v = useMemo(() => new THREE.Vector3(), []);
  /** A wide curve that comes down over the parcel and goes away on the other side. */
  const path = useMemo(() => {
    const s = Math.sin(way), c = Math.cos(way), p = (a: number, b: number, y: number) => new THREE.Vector3(at.x + s * a + c * b, y, at.z + c * a - s * b);
    return {
      come: new THREE.CatmullRomCurve3([p(-21, 9, 11), p(-12, 8, 7.4), p(-5, 4, 4.2), p(0, 0, HANG + 0.65)], false, 'centripetal'),
      leave: new THREE.CatmullRomCurve3([p(0, 0, HANG + 0.65), p(4, -2, 4), p(12, -2, 8), p(26, 4, 15)], false, 'centripetal'),
    };
  }, [at.x, at.z, way]);
  useFrame(() => {
    const now = seconds(), t = now - born, c = craneNow();
    const g = bird.current, p = gift.current;
    if (!g || !p) return;
    const going = t > GO;
    const k = going ? Math.min(1, ((t - GO) / 3.6) ** 1.5) : 1 - (1 - Math.min(1, Math.max(0, t / GO))) ** 1.7;
    const line = going ? path.leave : path.come;
    g.visible = k < 1 || !going;
    if (g.visible) {
      line.getPointAt(Math.min(1, k), g.position);
      line.getTangentAt(Math.min(0.995, k), v);
      const yaw = Math.atan2(v.x, v.z), slow = going ? Math.max(0, 1 - (t - GO) / 0.8) : ease((t - GO + 1) / 1);
      const beat = Math.sin(t * (going ? 11 : 7.5 + slow * 4)), lift = 0.12 + slow * 0.22;
      g.rotation.set(-v.y * 0.5 - slow * 0.18, yaw, going ? 0 : Math.sin(t * 1.4) * 0.12 * (1 - slow), 'YXZ');
      g.position.y += -beat * 0.07 + Math.sin(t * 2.2) * 0.05;
      g.scale.setScalar(SIZE * (going ? 1 - ease((k - 0.8) / 0.2) : 1));
      right.current!.rotation.z = beat * 0.55 + lift;
      left.current!.rotation.z = -beat * 0.55 - lift;
    }
    // The parcel: under the crane, then down with a bounce, then waiting.
    const fall = t - GO, fell = Math.min(1, Math.max(0, fall / 0.52));
    const open = c?.phase === 'open' ? now - c.since : -1;
    if (cords.current) cords.current.visible = !going && open < 0;
    if (!going) {
      p.position.copy(g.position).y -= 0.86 * SIZE;
      p.rotation.set(Math.sin(t * 2.6) * 0.14, way, Math.cos(t * 2.1) * 0.16);
      p.scale.setScalar(1);
    } else {
      const hop = fall > 0.52 ? Math.abs(Math.sin((fall - 0.52) * 7)) * 0.34 * Math.exp(-(fall - 0.52) * 4.5) : 0;
      const call = fall > 2 ? Math.max(0, Math.sin(now * 5.2)) ** 6 * 0.11 : 0;
      p.position.set(at.x, (HANG - 0.55) * (1 - fell * fell) + hop + call, at.z);
      const flat = fall > 0.52 ? 1 - 0.26 * Math.exp(-(fall - 0.52) * 7) * Math.cos((fall - 0.52) * 22) : 1.05;
      p.rotation.set(0, way, call ? Math.sin(now * 26) * 0.05 : 0);
      p.scale.set(2 - flat, flat, 2 - flat);
      if (fell === 1 && !thud.current) {
        thud.current = true;
        isleSound('tag', hearing(at.x, at.z), aside(at.x, at.z));
      }
    }
    if (open >= 0) {
      // It swells, bursts in coloured paper and leaves its light for a moment.
      const swell = open < 0.22 ? 1 + ease(open / 0.22) * 0.24 : 1.24 * (1 - ease((open - 0.22) / 0.18));
      p.scale.setScalar(Math.max(0.001, swell));
      p.position.y = Math.max(0, Math.sin(Math.min(1, open / 0.3) * Math.PI)) * 0.25;
    }
    if (glow.current) {
      const s = open >= 0 ? Math.max(0, 1 - Math.abs(open - 0.35) / 1.5) : fall > 0.6 ? 0.3 + Math.sin(now * 3) * 0.08 : 0;
      m.light.opacity = s * 0.85;
      glow.current.position.set(at.x, 0.55 + Math.max(0, open) * 0.3, at.z);
      glow.current.scale.setScalar(open >= 0 ? 2.2 + ease(open / 0.6) * 2.2 : 1.9);
      glow.current.visible = s > 0;
    }
    bits.current?.children.forEach((o, i) => {
      const life = open - 0.2 - (i % 4) * 0.02, q = life / (1.7 + (i % 5) * 0.16);
      o.visible = q > 0 && q < 1;
      if (!o.visible) return;
      const a = i * 2.4, far = (0.5 + (i % 6) * 0.2) * ease(q * 1.5);
      o.position.set(at.x + Math.cos(a) * far, 0.35 + ease(q * 2.2) * (1.1 + (i % 5) * 0.28) - q * q * 1.5, at.z + Math.sin(a) * far);
      o.rotation.set(life * (5 + (i % 3)), life * 4 + i, life * 3);
      o.scale.set(0.12, 0.17, 0.02).multiplyScalar(1 - q * q * 0.8);
    });
  });
  const inks = [m.a, m.b, m.c];
  return (
    <>
      <group ref={bird}>
        <mesh geometry={shapes.body} material={m.paper} castShadow raycast={none} />
        <mesh ref={right} position={[0.05, 0.14, 0]} geometry={shapes.wing} material={m.paper} castShadow raycast={none} />
        <mesh ref={left} position={[-0.05, 0.14, 0]} scale={[-1, 1, 1]} geometry={shapes.wing} material={m.paper} castShadow raycast={none} />
        <group ref={cords}>
          {[-1, 1].map((s) => <mesh key={s} position={[s * 0.02, -0.3, 0]} rotation={[0, 0, s * 0.08]} raycast={none} material={m.string}><cylinderGeometry args={[0.011, 0.011, 0.4, 6]} /></mesh>)}
        </group>
      </group>
      <group ref={gift}><mesh geometry={parcelModel()} material={isleMaterial()} dispose={null} castShadow receiveShadow raycast={none} /></group>
      <group ref={bits}>{Array.from({ length: 30 }, (_, i) => <mesh key={i} geometry={dot} material={inks[i % 3]!} visible={false} raycast={none} />)}</group>
      <sprite ref={glow} material={m.light} visible={false} raycast={none} />
    </>
  );
}

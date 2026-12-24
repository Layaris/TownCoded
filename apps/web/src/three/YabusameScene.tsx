import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RULES, doneAt, eyeAt, matoAt, paceAt, seeded, type AgentView, type Mato, type MatoKind, type SeasonTheme, type WorldSnapshot } from '@towncoded/shared';
import { Character } from './Character';
import { cliffs, roundCoast, turf } from './cliffs';
import { FarDetail } from './FarDetail';
import { Blades, stageMask } from './Grass';
import { flowerShape, Heap, stoneShape, tuftShape } from './gardenShapes';
import { ball, box, isleMaterial, model, pipe, ring, rod, type Bit } from './isleShapes';
import { Landmark } from './Landmarks';
import { landMaterial } from './lawn';
import { leafy, treeParts } from './models';
import { Sparks } from './pitLook';
import { CloudBanks, SkyDome } from './SkyDome';
import { skyLight } from './skyLight';
import { noiseTexture } from './townLight';
import { Vox } from './Vox';
import { useReducedMotion } from './useReducedMotion';
import type { Walk } from './walkers';
import { archers } from './archers';
import { gallopOn, letGo, onGallop, type Gallop } from './yabusame';
import { DeepPicture } from './DeepPicture';
import { Release } from './Release';
import { fightSound, footfall } from '../sfx';

/** The meadow of the yabusame: a ring of sand among the cherry trees, three laps at a gallop, targets on both sides. */
export interface YabusameSceneProps {
  g: Gallop;
  world: WorldSnapshot;
  agent: AgentView;
  /** Whoever has no mount rides a lent one. */
  lent: boolean;
  lite: boolean;
  onReady: () => void;
}
const HOUR = 17.7;
const RIDER = '~yabusame';
const Y = RULES.yabusame;

export function YabusameScene(props: YabusameSceneProps) {
  const { g, world, lite } = props;
  const season = world.season.theme, light = useMemo(() => skyLight(HOUR), []);
  return (
    <Canvas shadows={lite ? false : { type: THREE.PCFShadowMap }} dpr={[1, lite ? 1.25 : 1.75]} camera={{ fov: 58, near: 0.3, far: 420, position: [0, 4, 0] }}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping }}>
      <Release />
      <DeepPicture on={!lite} />
      <FarDetail />
      <fog attach="fog" args={[`#${light.horizon.clone().lerp(light.high, 0.35).getHexString()}`, 46, 190]} />
      <SkyDome light={light} night={0} still={false} />
      <CloudBanks seed="yabusame" light={light} night={0} lite={lite} />
      <Sun lite={lite} g={g} />
      <Meadow g={g} season={season} lite={lite} />
      <Track g={g} />
      <Suspense fallback={null}>
        <Festival g={g} season={season} world={world} lite={lite} />
        <Rider {...props} />
      </Suspense>
      <Targets g={g} />
      <Arrows g={g} />
      <Petals season={season} n={lite ? 120 : 380} />
      <Eye g={g} />
      <Ready onReady={props.onReady} />
    </Canvas>
  );
}
function Ready({ onReady }: { onReady: () => void }) {
  const left = useRef(5);
  useFrame(() => {
    if (left.current > 0 && !--left.current) onReady();
  });
  return null;
}

function Sun({ g, lite }: { g: Gallop; lite: boolean }) {
  const light = useMemo(() => skyLight(HOUR), []), key = useRef<THREE.DirectionalLight>(null);
  useFrame(() => {
    const l = key.current;
    if (!l) return;
    const at = g.ride.at(doneAt(g.t) + 6);
    l.position.set(at.x, 0, at.z).add(light.keyAt);
    l.target.position.set(at.x, 0, at.z);
    l.target.updateMatrixWorld();
  });
  return (
    <>
      <hemisphereLight args={[light.above, light.below, light.ambient]} />
      <directionalLight ref={key} color={light.key} intensity={light.keyPower} castShadow={!lite} shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-normalBias={0.04}>
        <orthographicCamera attach="shadow-camera" args={[-26, 26, 26, -26, 1, 110]} />
      </directionalLight>
      <directionalLight color={light.fill} intensity={light.fillPower} position={[-light.keyAt.x, 14, -light.keyAt.z]} />
    </>
  );
}

// ---------------------------------------------------------------------------
// The eye: over the shoulder, turned a little towards where one aims.

const dir = new THREE.Vector3(), turnTo = new THREE.Euler(0, 0, 0, 'YXZ'), ray = new THREE.Raycaster(), at2 = new THREE.Vector2();
function Eye({ g }: { g: Gallop }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera, size = useThree((s) => s.size), calm = useReducedMotion();
  const look = useRef({ x: 0, y: 0, kick: 0 });
  useEffect(() => onGallop((e) => void (e.k === 'shot' && (look.current.kick = 1))), []);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1), v = look.current;
    gallopOn(g, Math.min(raw, 0.25) * 1000);
    const e = eyeAt(g.ride, Math.max(0, g.t)), pace = g.t > 0 ? paceAt(g.t) / 11 : 0, beat = doneAt(g.t) / 3.7;
    v.x += (g.aim.x - v.x) * Math.min(1, dt * 7);
    v.y += (g.aim.y - v.y) * Math.min(1, dt * 7);
    v.kick = Math.max(0, v.kick - dt * 6);
    camera.position.set(e.x, e.y, e.z);
    // The bounce of the gallop is only in the turn of the head: arrows leave from where the server counts them.
    const bob = calm ? 0 : Math.sin(beat * Math.PI * 2) * 0.008 * pace;
    turnTo.set(-0.09 + v.y * 0.2 + bob + v.kick * 0.006, e.yaw + Math.PI - v.x * 0.62, calm ? 0 : -v.x * 0.02);
    camera.quaternion.setFromEuler(turnTo);
    // An upright phone sees more to the sides.
    const fov = (size.width < size.height ? 74 : 56) + pace * 5;
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    ray.setFromCamera(at2.set(g.aim.x, g.aim.y), camera);
    dir.copy(ray.ray.direction);
    const yaw = Math.atan2(dir.x, dir.z), pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
    if (g.loose && g.t - g.shot >= Y.drawMs) letGo(g, yaw, pitch);
    const mine = archers.get(RIDER), body = g.ride.at(doneAt(g.t));
    if (mine) {
      mine.yaw = THREE.MathUtils.euclideanModulo(yaw - body.yaw + Math.PI, Math.PI * 2) - Math.PI;
      mine.pitch = pitch;
      mine.draw = g.phase === 'go' ? THREE.MathUtils.smoothstep((g.t - g.shot) / Y.drawMs, 0.25, 1) : 0;
    }
  }, -2);
  return null;
}

// ---------------------------------------------------------------------------
// The rider

const hand = new THREE.Vector3(), other = new THREE.Vector3(), facing = new THREE.Vector3(), sideways = new THREE.Vector3(), upward = new THREE.Vector3(), basis = new THREE.Matrix4();
function Rider({ g, agent, lent }: YabusameSceneProps) {
  const body = useRef<Walk | null>({ x: 0, y: 0, z: 0, yaw: 0, speed: 0, cloud: true, local: true, seen: 0 });
  const mine = useMemo((): AgentView => ({
    ...agent, handle: RIDER, status: 'home', emote: null, accessory: null, gadget: null, ...(lent ? { mount: 'fox_celestial', steed: { kind: 'fox_celestial', stage: 'adult' } as AgentView['steed'] } : {}),
  }), [agent, lent]);
  const target = useMemo(() => new THREE.Vector3(), []);
  const group = useRef<THREE.Group>(null), bow = useRef<THREE.Group>(null), arrow = useRef<THREE.Mesh>(null), sparks = useMemo(() => new Sparks(), []);
  const step = useRef(0), size = useThree((s) => s.size), dpr = useThree((s) => s.viewport.dpr);
  const parts = useMemo(() => ({ bow: bowShape(), arrow: arrowShape() }), []);
  const string = useMemo(() => {
    const line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.LineBasicMaterial({ color: '#fff6e2' }));
    line.frustumCulled = false;
    return line;
  }, []);
  useEffect(() => {
    archers.set(RIDER, { yaw: 0, pitch: 0, draw: 0 });
    return () => {
      archers.delete(RIDER);
      parts.bow.dispose();
      parts.arrow.dispose();
      string.geometry.dispose();
      (string.material as THREE.Material).dispose();
      sparks.shape.dispose();
      sparks.material.dispose();
    };
  }, [parts, string, sparks]);
  useFrame(() => {
    const s = doneAt(g.t), p = g.ride.at(s), w = body.current!;
    Object.assign(w, { x: p.x, z: p.z, yaw: p.yaw, speed: g.t > 0 ? paceAt(g.t) : 0 });
    // The beat of the gallop, and sand behind it.
    const beat = Math.floor(s / 1.85);
    if (beat !== step.current && w.speed > 1) {
      step.current = beat;
      footfall('land', false, beat % 2 ? 0.34 : 0.22);
      sparks.throw(7, p.x - Math.sin(p.yaw) * 0.6, 0.1, p.z - Math.cos(p.yaw) * 0.6, { color: '#5e4632', wide: 0.9, up: 1.5, life: 0.9, size: 0.24, fall: 1.2, spread: 0.5 });
    }
  }, -1);
  useFrame(({ clock }) => {
    sparks.material.uniforms.uTime!.value = clock.elapsedTime;
    sparks.material.uniforms.uTall!.value = size.height * dpr;
    const left = group.current?.getObjectByName('handL'), right = group.current?.getObjectByName('handR'), aim = archers.get(RIDER), b = bow.current;
    if (!b || !aim) return;
    b.visible = string.visible = !!left && !!right;
    if (!left || !right) return;
    left.updateWorldMatrix(true, false);
    right.updateWorldMatrix(true, true);
    const yaw = body.current!.yaw + aim.yaw;
    facing.set(Math.sin(yaw) * Math.cos(aim.pitch), Math.sin(aim.pitch), Math.cos(yaw) * Math.cos(aim.pitch));
    left.getWorldPosition(hand);
    // The bow stands in the hand, a little leaned, its belly towards the archer.
    upward.set(0, 1, 0).addScaledVector(facing, -facing.y).normalize();
    sideways.crossVectors(upward, facing).normalize();
    b.matrixAutoUpdate = false;
    b.matrix.copy(basis.makeBasis(sideways, upward, facing).setPosition(hand));
    b.matrixWorldNeedsUpdate = true;
    // The string goes back to the cheek with the hand.
    right.getWorldPosition(other);
    const drawn = aim.draw > 0.4 ? THREE.MathUtils.clamp(-other.sub(hand).dot(facing), 0.16, 0.8) : 0.16 + aim.draw * 0.4, line = string.geometry.attributes.position as THREE.BufferAttribute;
    other.copy(hand).addScaledVector(facing, -drawn);
    TIPS.forEach((tip, i) => line.setXYZ(i * 2, ...(tip.clone().applyMatrix4(b.matrix).toArray() as [number, number, number])));
    line.setXYZ(1, other.x, other.y, other.z);
    line.needsUpdate = true;
    if (arrow.current) {
      arrow.current.visible = aim.draw > 0.12;
      arrow.current.position.set(0.02, 0.02, -drawn);
    }
  });
  return (
    <>
      <group ref={group}>
        <Character agent={mine} target={target} now={0} preview drive={body} showLabel={false} />
      </group>
      <group ref={bow} visible={false}>
        <mesh geometry={parts.bow} material={isleMaterial()} castShadow />
        <mesh ref={arrow} geometry={parts.arrow} material={isleMaterial()} />
      </group>
      <primitive object={string} />
      <points geometry={sparks.shape} material={sparks.material} frustumCulled={false} />
    </>
  );
}
/** The yumi: taller above the hand than below it. */
const TIPS = [new THREE.Vector3(0, 0.98, -0.15), new THREE.Vector3(0, -0.58, -0.13)] as const;
function bowShape() {
  const line = [[0, -0.58, -0.13], [0, -0.42, 0.0], [0, -0.16, 0.05], [0, 0.02, 0.03], [0, 0.34, 0.07], [0, 0.72, 0.0], [0, 0.98, -0.15]] as const;
  return model([
    { g: pipe(line, 0.021, 7, 40), c: '#7c2b22', low: '#4d1a16' },
    ...[-0.36, 0.3, 0.55, 0.8].map((y): Bit => ({ g: rod(0.027, 0.027, 0.035, 8), c: '#f0c867', at: [0, y, y > 0.7 ? -0.03 : y > 0.4 ? 0.045 : y > 0 ? 0.068 : 0.022] })),
    { g: rod(0.031, 0.031, 0.17, 10), c: '#f6efe0', at: [0, 0.02, 0.033] },
  ]);
}
/** Along +z, its tail at the origin. */
function arrowShape() {
  return model([
    { g: rod(0.009, 0.009, 0.86, 6), c: '#e9cf9a', at: [0, 0, 0.43], turn: [Math.PI / 2, 0, 0] },
    { g: rod(0.0, 0.026, 0.09, 6), c: '#d7dde4', at: [0, 0, 0.9], turn: [Math.PI / 2, 0, 0] },
    ...[0, 1, 2].map((i): Bit => ({ g: box(0.004, 0.07, 0.17, 0.001), c: i ? '#fff7ea' : '#d8432e', at: [Math.sin((i * Math.PI * 2) / 3) * 0.035, Math.cos((i * Math.PI * 2) / 3) * 0.035, 0.12], turn: [0, 0, -(i * Math.PI * 2) / 3] })),
  ]);
}

// ---------------------------------------------------------------------------
// Targets

/** The face of a target: rings of ink on pale wood, or on paper. */
function face(kind: MatoKind) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  const tones = kind === 'board' ? ['#f3e3bf', '#3d6fb5', '#f7edd6', '#d8402e'] : kind === 'fan' ? ['#d8402e', '#f9e2a0', '#d8402e', '#ffd34d'] : ['#fff2cf', '#ff8f4a', '#fff2cf', '#d8402e'];
  x.fillStyle = tones[0]!;
  x.fillRect(0, 0, 256, 256);
  if (kind === 'board') {
    x.strokeStyle = '#c9ad7a55';
    for (let i = 0; i < 26; i++) {
      x.lineWidth = 1 + (i % 3);
      x.beginPath();
      x.moveTo(0, i * 10 + 4);
      x.bezierCurveTo(80, i * 10 + ((i * 7) % 9) - 3, 170, i * 10 + ((i * 5) % 11), 256, i * 10 + 5);
      x.stroke();
    }
  }
  // Rings where the points change: outside, middle, heart.
  const disc = (r: number, color: string) => {
    x.fillStyle = color;
    x.beginPath();
    x.arc(128, 128, r, 0, 7);
    x.fill();
  };
  const R = 122;
  disc(R, tones[1]!);
  disc(R * 0.86, tones[2]!);
  disc(R * Y.middle, tones[1]!);
  disc(R * (Y.middle - 0.12), tones[2]!);
  disc(R * Y.heart, tones[3]!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
/** Its post: a stake with cords for the boards, a tall pole for the rest. */
function standShape(m: Mato) {
  const r = m.r, red = '#b3382b', wood = '#7a5236';
  if (m.kind === 'lantern') return model([{ g: rod(0.02, 0.02, m.y - r - 0.68, 6), c: '#efe4cc', at: [0, (m.y - r - 0.68) / 2, 0] }, { g: ball(0.14, 10, 8), c: '#8b8f98', at: [0, 0.08, 0] }]);
  const high = m.y + r + 0.2, wide = m.kind === 'fan' ? Y.swing.far + r + 0.25 : r + 0.12;
  return model([
    ...[-1, 1].map((s): Bit => ({ g: rod(0.05, 0.065, high, 9), c: m.kind === 'fan' ? red : wood, low: '#4a3224', at: [s * wide, high / 2, -0.06] })),
    { g: box(wide * 2 + 0.34, 0.09, 0.09, 0.02), c: m.kind === 'fan' ? red : wood, at: [0, high - 0.06, -0.06] },
    ...[-1, 1].map((s): Bit => ({ g: rod(0.062, 0.062, 0.05, 9), c: '#f0c867', at: [s * wide, high + 0.02, -0.06] })),
    ...[-1, 1].map((s): Bit => ({ g: box(0.11, 0.24, 0.012, 0.004), c: '#ffffff', at: [s * (wide - 0.24), high - 0.24, -0.02], turn: [0, 0, s * 0.12] })),
  ]);
}
const half = (kind: MatoKind, r: number, left: boolean) => {
  // Every face in two pieces, that part when it is hit. The square boards of the festival, round paper for the rest.
  const s = new THREE.Shape(), d = left ? -1 : 1;
  if (kind === 'board') {
    s.moveTo(0, -r);
    s.lineTo(d * r, -r);
    s.lineTo(d * r, r);
    s.lineTo(0, r);
    s.lineTo(r * 0.05, r * 0.3);
    s.lineTo(-r * 0.04, -r * 0.2);
  } else {
    s.moveTo(0, -r);
    s.absarc(0, 0, r, -Math.PI / 2, Math.PI / 2, left);
    s.lineTo(r * 0.05, r * 0.3);
    s.lineTo(-r * 0.04, -r * 0.2);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 20 }), uv = g.attributes.uv!, p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / r / 2, 0.5 + p.getY(i) / r / 2);
  return g;
};

function Targets({ g }: { g: Gallop }) {
  const set = useMemo(() => {
    const faces = Object.fromEntries((['board', 'fan', 'lantern'] as const).map((k) => {
      const map = face(k);
      return [k, { map, material: new THREE.MeshStandardMaterial({ map, roughness: 0.75, emissive: k === 'lantern' ? '#ff9a4a' : '#ffffff', emissiveMap: map, emissiveIntensity: k === 'lantern' ? 0.55 : 0.12, side: THREE.DoubleSide }), left: half(k, Y.kinds[k].place[4], true), right: half(k, Y.kinds[k].place[4], false) }];
    })) as unknown as Record<MatoKind, { map: THREE.Texture; material: THREE.Material; left: THREE.BufferGeometry; right: THREE.BufferGeometry }>;
    return { faces, stands: g.ride.targets.map(standShape) };
  }, [g.ride]);
  useEffect(() => () => {
    Object.values(set.faces).forEach((f) => {
      f.map.dispose();
      f.material.dispose();
      f.left.dispose();
      f.right.dispose();
    });
    set.stands.forEach((s) => s.dispose());
  }, [set]);
  const sparks = useMemo(() => new Sparks(), []);
  const size = useThree((s) => s.size), dpr = useThree((s) => s.viewport.dpr);
  useEffect(() => () => {
    sparks.shape.dispose();
    sparks.material.dispose();
  }, [sparks]);
  const burst = useRef(new Set<number>()), group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    sparks.material.uniforms.uTime!.value = clock.elapsedTime;
    sparks.material.uniforms.uTall!.value = size.height * dpr;
    if (!g.down.size) burst.current.clear();
    g.ride.targets.forEach((m, i) => {
      const o = group.current?.children[i];
      if (!o) return;
      const down = g.down.get(m.id), since = down ? (g.t - down.at) / 1000 : -1, at = matoAt(m, down ? Math.min(g.t, down.at) : Math.max(0, g.t));
      const [l, r] = o.children as [THREE.Object3D, THREE.Object3D];
      o.position.set(at.x, at.y, at.z);
      if (since < 0) {
        l.position.set(0, 0, 0);
        r.position.set(0, 0, 0);
        l.rotation.set(0, 0, 0);
        r.rotation.set(0, 0, 0);
        o.visible = true;
        return;
      }
      if (!burst.current.has(m.id)) {
        burst.current.add(m.id);
        const heart = down!.ring === 2;
        sparks.throw(heart ? 46 : 20, at.x, at.y, at.z, { color: heart ? '#ffd34d' : '#ffe9c4', wide: 3.2, up: 3.4, life: 1, size: 0.17, fall: 5, spread: m.r });
        sparks.throw(heart ? 26 : 12, at.x, at.y, at.z, { color: '#ff7fa8', wide: 2.2, up: 2.4, life: 1.5, size: 0.2, fall: 1.6, spread: m.r });
      }
      // The two halves fly apart and fall in the grass.
      [l, r].forEach((h, k) => {
        const s = k ? 1 : -1, y = 1.9 * since - 5.5 * since * since;
        h.position.set(s * since * 1.7, Math.max(-at.y + 0.1, y), -since * 2.4);
        h.rotation.set(since * 3, 0, -s * since * 3.4);
      });
      o.visible = since < 2.4;
    });
  });
  return (
    <>
      {g.ride.targets.map((m, i) => <mesh key={`s${i}`} geometry={set.stands[i]!} material={isleMaterial()} position={[m.x, 0, m.z]} rotation-y={m.yaw} castShadow receiveShadow />)}
      <group ref={group}>
        {g.ride.targets.map((m, i) => (
          <group key={i} rotation-y={m.yaw}>
            <group><mesh geometry={set.faces[m.kind].left} material={set.faces[m.kind].material} castShadow /></group>
            <group><mesh geometry={set.faces[m.kind].right} material={set.faces[m.kind].material} castShadow /></group>
          </group>
        ))}
      </group>
      <points geometry={sparks.shape} material={sparks.material} frustumCulled={false} />
    </>
  );
}

const tail = new THREE.Vector3(), tip = new THREE.Vector3();
function Arrows({ g }: { g: Gallop }) {
  const shape = useMemo(arrowShape, []), group = useRef<THREE.Group>(null);
  const glow = useMemo(() => new THREE.MeshBasicMaterial({ color: '#fff0c2', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }), []);
  const streak = useMemo(() => new THREE.CylinderGeometry(0.004, 0.03, 1, 6).rotateX(Math.PI / 2).translate(0, 0, -0.5), []);
  useEffect(() => () => {
    shape.dispose();
    glow.dispose();
    streak.dispose();
  }, [shape, glow, streak]);
  useFrame(() => {
    group.current?.children.forEach((o, i) => {
      const a = g.flying[i];
      o.visible = !!a;
      if (!a) return;
      tail.set(...a.from);
      tip.set(...a.to);
      const far = tail.distanceTo(tip), fly = Math.min(260, far * 7), k = Math.min(1, (g.t - a.at) / fly);
      // In a target it goes away with the pieces; in the grass it stays.
      if (k >= 1 && a.hit) return void (o.visible = false);
      o.position.lerpVectors(tail, tip, Math.max(0, k - 0.8 / far));
      o.lookAt(tip);
      o.children[1]!.visible = k < 1;
      o.children[1]!.scale.set(1, 1, 5 * k);
      o.scale.setScalar(k < 1 ? 1.5 : 1.25);
    });
  });
  return (
    <group ref={group}>
      {Array.from({ length: 12 }, (_, i) => (
        <group key={i} visible={false}>
          <mesh geometry={shape} material={isleMaterial()} />
          <mesh geometry={streak} material={glow} />
        </group>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// The place

/** Half the width of the sand. */
const LANE = 1.7;
function Track({ g }: { g: Gallop }) {
  const { shape, material, fence } = useMemo(() => {
    const { ride } = g, n = 240, at: number[] = [], uv: number[] = [], index: number[] = [];
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * ride.lap, p = ride.at(s);
      [-1, -0.5, 0, 0.5, 1].forEach((k) => {
        // Uneven edges, eaten by the grass.
        const w = LANE + Math.sin(i * 1.7 + k) * 0.08 + Math.sin(i * 0.61) * 0.1, wide = Math.abs(k) === 1 ? w + 0.12 : w;
        at.push(p.x + Math.cos(p.yaw) * k * wide, Math.abs(k) === 1 ? 0.004 : 0.03, p.z - Math.sin(p.yaw) * k * wide);
        uv.push(k, s);
      });
      if (i) for (let k = 0; k < 4; k++) {
        const a = (i - 1) * 5 + k, b = i * 5 + k;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    shape.setIndex(index);
    shape.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({ color: '#d9b98a', roughness: 1, side: THREE.DoubleSide, transparent: true, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    material.onBeforeCompile = (s) => {
      s.uniforms.grain = { value: noiseTexture() };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLane; varying vec3 vSand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLane = uv; vSand = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLane; varying vec3 vSand; uniform sampler2D grain;').replace('#include <color_fragment>', `#include <color_fragment>
        float big = texture2D(grain, vSand.xz * .11).r, fine = texture2D(grain, vSand.xz * .9).g, dust = texture2D(grain, vSand.xz * 3.3).b;
        // Combed by the rakes, trodden in the middle by the hooves.
        float comb = sin(vLane.x * 26. + big * 5.) * .5 + .5, prints = smoothstep(.52, .70, texture2D(grain, vec2(vLane.x * .8, vLane.y * .55)).r) * smoothstep(.75, .2, abs(vLane.x));
        diffuseColor.rgb *= .80 + .26 * big + .16 * fine + .10 * dust - .05 * comb - .22 * prints;
        diffuseColor.a *= smoothstep(1., .80, abs(vLane.x) + (fine - .5) * .34);`);
    };
    // Low rails of bamboo with a cord, all along both sides.
    const heap = new Heap(), o = new THREE.Object3D(), post = model([{ g: rod(0.045, 0.05, 0.62, 8), c: '#c9b56a', low: '#8e7a3e', at: [0, 0.31, 0] }, { g: rod(0.052, 0.052, 0.03, 8), c: '#7d6a34', at: [0, 0.36, 0] }, { g: rod(0.052, 0.052, 0.03, 8), c: '#7d6a34', at: [0, 0.6, 0] }]);
    const rail = model([{ g: new THREE.CylinderGeometry(0.026, 0.026, 1, 6).rotateX(Math.PI / 2), c: '#d8c880' }]);
    for (const m of [post, rail]) if (!m.index) m.setIndex([...Array(m.attributes.position!.count).keys()]);
    const steps = Math.round(ride.lap / 2.2);
    for (const side of [-1, 1]) for (let i = 0; i < steps; i++) {
      const spot = (k: number) => { const p = ride.at((k / steps) * ride.lap); return new THREE.Vector3(p.x + Math.cos(p.yaw) * side * (LANE + 0.65), 0, p.z - Math.sin(p.yaw) * side * (LANE + 0.65)); };
      const a = spot(i), b = spot(i + 1);
      o.position.copy(a);
      o.rotation.set(0, i, 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      heap.add(post, o.matrix, '#ffffff');
      o.position.copy(a).lerp(b, 0.5).setY(0.5);
      o.lookAt(b.x, 0.5, b.z);
      o.scale.set(1, 1, a.distanceTo(b));
      o.updateMatrix();
      heap.add(rail, o.matrix, '#ffffff');
    }
    const fence = heap.build();
    post.dispose();
    rail.dispose();
    return { shape, material, fence };
  }, [g.ride]);
  const paint = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), []);
  useEffect(() => () => {
    shape.dispose();
    material.dispose();
    fence.dispose();
  }, [shape, material, fence]);
  return (
    <>
      <mesh geometry={shape} material={material} receiveShadow renderOrder={1} />
      <mesh geometry={fence} material={paint} castShadow receiveShadow />
    </>
  );
}

/** How far a spot is from the middle of the sand. */
const apart = (g: Gallop, x: number, z: number) => {
  let near = Infinity;
  for (let s = 0; s < g.ride.lap; s += 1.5) {
    const p = g.ride.at(s);
    near = Math.min(near, Math.hypot(p.x - x, p.z - z));
  }
  return near;
};
const free = (g: Gallop, x: number, z: number, r: number) => g.ride.targets.every((m) => Math.hypot(m.x - x, m.z - z) > r);

function Meadow({ g, season, lite }: { g: Gallop; season: SeasonTheme; lite: boolean }) {
  const snowy = season === 'yuki';
  const made = useMemo(() => {
    const random = seeded(`meadow-${g.ride.week}`), n = 72;
    // The land follows the ring, some way outside it.
    const coast = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      let far = 0;
      for (let s = 0; s < g.ride.lap; s += 1) {
        const p = g.ride.at(s), off = Math.atan2(p.z, p.x) - a;
        if (Math.cos(off) > 0.97) far = Math.max(far, Math.hypot(p.x, p.z));
      }
      return { a, d: far + 15 + random() * 2.4 };
    });
    const edge = roundCoast(coast, 3), top = turf(edge, 0.18, 'yabusame:turf', snowy ? '#e4ebf2' : season === 'momiji' ? '#c2b974' : '#84b264', 90), rock = cliffs(edge, 11, 'yabusame:cliffs', 1.9);
    const heap = new Heap(), o = new THREE.Object3D();
    const put = (shape: THREE.BufferGeometry, x: number, z: number, size: readonly [number, number, number], color: string, y = 0) => {
      o.position.set(x, y, z);
      o.rotation.set(0, random() * 6, 0);
      o.scale.set(...size);
      o.updateMatrix();
      heap.add(shape, o.matrix, color);
    };
    const green = snowy ? ['#dfe8ee', '#c9d8dc'] : season === 'momiji' ? ['#b9a85c', '#cdbb6a', '#a58f4c'] : ['#7fae5c', '#9ac66c', '#6b9c54', '#b0d079'];
    const bloom = season === 'momiji' ? ['#e2703a', '#f0a64b', '#c94a34'] : ['#ffd0e0', '#fff3f7', '#ffe08a', '#c9b8ff'];
    for (let i = 0; i < (lite ? 900 : 1500); i++) {
      const s = random() * g.ride.lap, p = g.ride.at(s), side = random() < 0.5 ? -1 : 1, off = side * (LANE + 0.2 + random() ** 1.7 * 9), x = p.x + Math.cos(p.yaw) * off, z = p.z - Math.sin(p.yaw) * off;
      if (apart(g, x, z) < LANE + 0.15) continue;
      const tall = 0.07 + random() * 0.12;
      put(tuftShape(5), x, z, [tall * 1.4, tall, tall * 1.4], green[i % green.length]!);
      if (!snowy && i % 5 === 0) put(flowerShape(), x + 0.1, z + 0.08, [0.11, 0.11, 0.11], bloom[i % bloom.length]!, tall * 0.8);
    }
    for (let i = 0; i < 34; i++) {
      const p = g.ride.at(random() * g.ride.lap), off = (random() < 0.5 ? -1 : 1) * (7.6 + random() * 5), x = p.x + Math.cos(p.yaw) * off, z = p.z - Math.sin(p.yaw) * off, r = 0.35 + random() * 0.55;
      if (apart(g, x, z) < 6.5 || !free(g, x, z, 2.4)) continue;
      put(stoneShape(i), x, z, [r, r * 0.8, r], snowy ? '#e9eef4' : '#a9a7a3', -0.06);
    }
    const reach = Math.max(...coast.map((c) => c.d));
    const field = stageMask(reach, (ctx) => {
      // The track, and nothing past the edge of the land.
      ctx.lineWidth = LANE * 2 + 0.2;
      ctx.beginPath();
      for (let s = 0; s <= g.ride.lap; s += 0.5) { const p = g.ride.at(s); ctx.lineTo(p.x, p.z); }
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.rect(-reach, -reach, reach * 2, reach * 2);
      coast.forEach(({ a, d }, i) => ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * (d - 0.8), Math.sin(a) * (d - 0.8)));
      ctx.closePath();
      ctx.fill('evenodd');
    });
    return { field, top, rock, plants: heap.build() };
  }, [g.ride, season, snowy, lite]);
  const paint = useMemo(() => ({ land: landMaterial(null, snowy, undefined, season), plants: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }) }), [snowy, season]);
  useEffect(() => () => {
    made.top.dispose();
    made.rock.dispose();
    made.plants.dispose();
    made.field.mask.dispose();
  }, [made]);
  useEffect(() => () => {
    paint.land.dispose();
    paint.plants.dispose();
  }, [paint]);
  const calm = useReducedMotion();
  return (
    <>
      <Blades field={made.field} season={season} lite={lite} still={calm} green={snowy ? '#cfdbe0' : season === 'momiji' ? '#b9ae68' : '#7dab5c'} />
      <mesh geometry={made.top} material={paint.land} receiveShadow />
      <mesh geometry={made.rock} material={paint.land} />
      <mesh geometry={made.plants} material={paint.plants} receiveShadow />
    </>
  );
}

/** Banners of the festival: tall cloths on poles along the ring, all in one mesh. */
function bannersShape(g: Gallop) {
  const colors = ['#d8402e', '#f7efe0', '#3d6fb5', '#f0b63c'], bits: Bit[] = [];
  const many = 30;
  for (let i = 0; i < many; i++) {
    const s = ((i + 0.5) / many) * g.ride.lap, p = g.ride.at(s), side = i % 2 ? 1 : -1, off = side * 8.2, x = p.x + Math.cos(p.yaw) * off, z = p.z - Math.sin(p.yaw) * off;
    if (!free(g, x, z, 2) || apart(g, x, z) < 7) continue;
    const c = colors[i % colors.length]!, w = colors[(i + 1) % colors.length]!, spot = (dx: number, y: number): readonly [number, number, number] => [x + Math.cos(p.yaw + Math.PI) * dx * side, y, z - Math.sin(p.yaw + Math.PI) * dx * side];
    bits.push({ g: rod(0.03, 0.045, 3.6, 7), c: '#e9ddc2', low: '#8a6a44', at: [x, 1.8, z] }, { g: ball(0.07, 9, 7), c: '#f0c867', at: [x, 3.63, z] },
      { g: box(0.66, 0.035, 0.035, 0.01), c: '#5a3a26', at: spot(-0.3, 3.4), turn: [0, p.yaw, 0] },
      { g: box(0.56, 2.1, 0.02, 0.005), c, low: new THREE.Color(c).multiplyScalar(0.8).getStyle(), at: spot(-0.33, 2.33), turn: [0, p.yaw, 0] },
      { g: ring(0.16, 0.035, Math.PI * 2, 18), c: w, at: spot(-0.33, 2.75), turn: [0, p.yaw, 0] },
      { g: box(0.57, 0.12, 0.024, 0.005), c: w, at: spot(-0.33, 1.42), turn: [0, p.yaw, 0] });
  }
  return model(bits);
}

function Festival({ g, season, world, lite }: { g: Gallop; season: SeasonTheme; world: WorldSnapshot; lite: boolean }) {
  const snowy = season === 'yuki';
  const { trees, banners, crowd } = useMemo(() => {
    const random = seeded(`grove-${g.ride.week}`), trees: { x: number; z: number; s: number; kind: 'sakura' | 'pine' }[] = [];
    for (let i = 0; i < 900 && trees.length < (lite ? 20 : 34); i++) {
      const p = g.ride.at(random() * g.ride.lap), off = (random() < 0.72 ? 1 : -1) * (9.6 + random() * 4.6), x = p.x + Math.cos(p.yaw) * off, z = p.z - Math.sin(p.yaw) * off;
      if (apart(g, x, z) < 9.2 || !free(g, x, z, 4) || Math.hypot(x, z) < 6.5 || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 4.8)) continue;
      trees.push({ x, z, s: 2.3 + random() * 1.1, kind: random() < 0.8 ? 'sakura' : 'pine' });
    }
    // The spirits of the island come to watch, near the gate, on both sides.
    const crowd = world.agents.slice(0, 40).filter((a) => a.look).slice(0, lite ? 0 : 5).map((a, i) => {
      const side = i % 2 ? 1 : -1, p = g.ride.at(3.2 + i * 1.5), off = side * (LANE + 1.7);
      return { agent: { ...a, handle: `~crowd${i}`, status: 'home', mount: null, emote: i % 3 ? 'cheer' : 'wave', emoteUntil: Number.MAX_SAFE_INTEGER } as AgentView, x: p.x + Math.cos(p.yaw) * off, z: p.z - Math.sin(p.yaw) * off, yaw: p.yaw - (side * Math.PI) / 2 };
    });
    return { trees, banners: bannersShape(g), crowd };
  }, [g.ride, lite]);
  useEffect(() => () => banners.dispose(), [banners]);
  const gate = g.ride.at(1.2);
  return (
    <>
      <mesh geometry={banners} material={isleMaterial()} castShadow receiveShadow />
      {trees.map((t, i) => <Vox key={i} model={`tree:${leafy(t.kind, season)}:${season}`} parts={() => treeParts(leafy(t.kind, season), season, 'medium')} position={[t.x, 0, t.z]} scale={t.s} rotation={[0, i * 1.9, 0]} />)}
      <group position={[gate.x, 0, gate.z]} rotation-y={gate.yaw} scale={1.5}><Landmark id="great_torii" fallback={null} night={0.35} snowy={snowy} /></group>
      <group scale={1.1}><Landmark id="sky_pagoda" fallback={null} night={0.45} snowy={snowy} /></group>
      {crowd.map((c) => (
        <group key={c.agent.handle} position={[c.x, 0, c.z]} rotation-y={c.yaw}>
          <Character agent={c.agent} target={ORIGIN} now={1} preview showLabel={false} />
        </group>
      ))}
    </>
  );
}
const ORIGIN = new THREE.Vector3();

/** Petals, leaves or snow in the air around the rider: they fall in the shader, around the eye. */
export function Petals({ season, n }: { season: SeasonTheme; n: number }) {
  const { shape, material } = useMemo(() => {
    const shape = new THREE.BufferGeometry(), at = new Float32Array(n * 3), seed = new Float32Array(n), random = seeded('petals');
    for (let i = 0; i < n; i++) {
      at.set([random() * 40, random() * 12, random() * 40], i * 3);
      seed[i] = random();
    }
    shape.setAttribute('position', new THREE.BufferAttribute(at, 3));
    shape.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const colors = season === 'yuki' ? ['#ffffff', '#e6f0ff'] : season === 'momiji' ? ['#e8743a', '#f2b04e'] : ['#ffc2d4', '#fff0f4'];
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uTall: { value: 800 }, uA: { value: new THREE.Color(colors[0]) }, uB: { value: new THREE.Color(colors[1]) }, uRound: { value: season === 'yuki' ? 1 : 0 } },
      vertexShader: /* glsl */ `
        attribute float seed; uniform float uTime, uTall; uniform vec3 uA, uB; varying vec3 vTint; varying float vTurn, vFade;
        void main() {
          vec3 p = position; float t = uTime + seed * 60.;
          p.y = mod(p.y - uTime * (.5 + seed * .5), 12.); p.x += sin(t * .9) * .8 + uTime * .5; p.z += cos(t * .7) * .8;
          p.xz = mod(p.xz - cameraPosition.xz + 20., 40.) - 20. + cameraPosition.xz;
          vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m;
          vTint = mix(uA, uB, fract(seed * 13.)); vTurn = t * (1. + seed * 2.); vFade = smoothstep(1.5, 4., -m.z) * smoothstep(20., 14., -m.z);
          gl_PointSize = (.10 + .05 * fract(seed * 7.)) * uTall / -m.z;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vTint; varying float vTurn, vFade; uniform float uRound;
        void main() {
          vec2 q = (gl_PointCoord - .5) * 2.; float c = cos(vTurn), s = sin(vTurn); q = mat2(c, -s, s, c) * q; q.y *= mix(1.3 + 1.2 * abs(sin(vTurn * .7)), 1., uRound);
          float a = smoothstep(1., .8, length(q)) * vFade;
          gl_FragColor = vec4(vTint * (.86 + .2 * q.x), a * .95);
          #include <colorspace_fragment>
        }`,
    });
    return { shape, material };
  }, [season, n]);
  const size = useThree((s) => s.size), dpr = useThree((s) => s.viewport.dpr), calm = useReducedMotion();
  useEffect(() => () => {
    shape.dispose();
    material.dispose();
  }, [shape, material]);
  useFrame(({ clock }) => {
    material.uniforms.uTime!.value = calm ? 4 : clock.elapsedTime;
    material.uniforms.uTall!.value = size.height * dpr;
  });
  return <points geometry={shape} material={material} frustumCulled={false} renderOrder={6} />;
}

/** What an arrow says: the string, then the wood that splits. */
export function arrowSounds(e: Parameters<Parameters<typeof onGallop>[0]>[0]) {
  if (e.k !== 'shot') return;
  fightSound('swing', 0.8, 'bokken');
  const { hit } = e.loosed;
  if (hit) setTimeout(() => fightSound(hit.ring === 2 ? 'smash' : 'hit', hit.ring === 2 ? 0.7 : 0.85, 'bokken'), 150);
}

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RULES, seeded, type AgentView, type SeasonTheme, type WorldSnapshot } from '@towncoded/shared';
import { Character } from './Character';
import { cliffs, roundCoast, turf } from './cliffs';
import { FarDetail } from './FarDetail';
import { Blades, stageMask } from './Grass';
import { flowerShape, Heap, tuftShape } from './gardenShapes';
import { ball, box, isleMaterial, model, PI, ring, rod, TAU, turned, type Bit } from './isleShapes';
import { boardGeometry } from './boards';
import { paintMaterial } from './painted';
import type { Part } from './voxel';
import { Landmark } from './Landmarks';
import { landMaterial } from './lawn';
import { leafy, treeParts } from './models';
import { Sparks } from './pitLook';
import { CloudBanks, SkyDome } from './SkyDome';
import { skyLight } from './skyLight';
import { onDrum, songOn, type Drumming } from './taiko';
import { setPose } from './together';
import { useReducedMotion } from './useReducedMotion';
import { Vox } from './Vox';
import type { Walk } from './walkers';
import { Petals } from './YabusameScene';
import { DeepPicture } from './DeepPicture';
import { Release } from './Release';

/** The stage of the drum: a wooden platform under the lanterns, in the season and at the hour of the song of the week. */
export interface TaikoSceneProps {
  d: Drumming;
  world: WorldSnapshot;
  agent: AgentView;
  lite: boolean;
  onReady: () => void;
}
const PLAYER = '~taiko';
/** Top of the platform, the drum on it and where the spirit stands. */
const FLOOR = 0.62, SKIN = 0.86, RADIUS = 0.56, BACK = -0.98;
/** A row this long and the island dances. */
const PARTY = 10;

export function TaikoScene(props: TaikoSceneProps) {
  const { d, lite } = props, { season, hour } = d.song, light = useMemo(() => skyLight(hour), [hour]), night = hour > 18 ? 0.45 : 0;
  return (
    <Canvas shadows={lite ? false : { type: THREE.PCFShadowMap }} dpr={[1, lite ? 1.25 : 1.75]} camera={{ fov: 42, near: 0.2, far: 420, position: [2, 3.2, 6] }}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping }}>
      <Release />
      <DeepPicture on={!lite} />
      <FarDetail />
      <fog attach="fog" args={[`#${light.horizon.clone().lerp(light.high, 0.35).getHexString()}`, 34, 170]} />
      <SkyDome light={light} night={night} still={false} />
      <CloudBanks seed="taiko" light={light} night={night} lite={lite} />
      <hemisphereLight args={[light.above, light.below, light.ambient]} />
      <directionalLight color={light.key} intensity={light.keyPower} position={light.keyAt} castShadow={!lite} shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-13, 13, 13, -13, 1, 110]} />
      </directionalLight>
      <directionalLight color={light.fill} intensity={light.fillPower} position={[-light.keyAt.x, 14, -light.keyAt.z]} />
      <Ground season={season} lite={lite} />
      <Stage d={d} evening={hour > 18} />
      <Suspense fallback={null}>
        <Grove season={season} night={night} lite={lite} />
        <Crowd {...props} />
        <Player {...props} />
      </Suspense>
      <Petals season={season} n={lite ? 90 : 260} />
      <Eye d={d} />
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

/** The eye breathes with the bars and comes closer as the row grows. */
const target = new THREE.Vector3();
function Eye({ d }: { d: Drumming }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera, size = useThree((s) => s.size), calm = useReducedMotion();
  const v = useRef({ near: 0, kick: 0, turn: 0 });
  useEffect(() => onDrum((e) => void (e.k === 'stroke' && e.how && e.how !== 'wrong' && (v.current.kick = e.big ? 1 : 0.45))), []);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1), s = v.current, tall = size.height > size.width;
    songOn(d);
    s.kick = Math.max(0, s.kick - dt * 5);
    s.near += ((d.phase === 'on' ? Math.min(1, 0.35 + d.count.row / 40) : 0) - s.near) * Math.min(1, dt * 0.9);
    if (!calm) s.turn += dt * 0.1;
    const a = 0.5 + Math.sin(s.turn) * 0.26, far = (tall ? 8.6 : 6.9) - s.near * 1.1 - (calm ? 0 : s.kick * 0.07);
    camera.position.set(Math.sin(a) * far, FLOOR + 2.15 + (tall ? 0.7 : 0) - s.near * 0.2, Math.cos(a) * far);
    // The lane covers the top of the screen, on a phone the drum the bottom.
    camera.lookAt(target.set(0, FLOOR + (tall ? 0.62 : 1.12), -0.3));
    camera.updateMatrixWorld();
  }, -2);
  return null;
}

// ---------------------------------------------------------------------------
// The stage and the drum

const RED = '#b3382b', DARK = '#6a452c', GOLD = '#f0c867';
/** Poles of the roof of lanterns. */
const POLES = [[-3.3, -2.7], [3.3, -2.7], [3.3, 2.5], [-3.3, 2.5]] as const;
function stageShape() {
  const random = seeded('taiko-stage'), bits: Bit[] = [], wide = 6.9, deep = 5.6;
  // The boards of the floor and the steps, with the grain of the wood: every row is two or three planks, never the same.
  const boards: Part[] = [], rows = 15, row = deep / rows;
  for (let i = 0; i < rows; i++) for (let x = -wide / 2; x < wide / 2 - 0.01;) {
    const rest = wide / 2 - x, long = rest < 3.2 ? rest : 1.5 + random() * 1.6;
    boards.push([x + 0.004, FLOOR - 0.09, -deep / 2 - 0.1 + i * row, long - 0.008, 0.09, row - 0.014, `#${new THREE.Color('#cf9a66').multiplyScalar(0.86 + random() * 0.26).getHexString()}`]);
    x += long;
  }
  // The skirt: striped cloth of the festival between posts.
  for (const [x, z, long, turn] of [[0, deep / 2 - 0.12, wide, 0], [0, -deep / 2 - 0.08, wide, 0], [-wide / 2 + 0.02, -0.1, deep, PI / 2], [wide / 2 - 0.02, -0.1, deep, PI / 2]] as const) {
    const n = Math.round(long / 0.46), drop = FLOOR - 0.12;
    for (let i = 0; i < n; i++) {
      // Each stripe hangs in soft folds, wider towards the ground.
      const c = i % 2 ? '#faf4e8' : RED, cloth = new THREE.PlaneGeometry(long / n, drop, 8, 4), p = cloth.getAttribute('position');
      for (let v = 0; v < p.count; v++) {
        const along = -long / 2 + (i + 0.5) * (long / n) + p.getX(v), down = 0.5 - p.getY(v) / drop;
        p.setXYZ(v, along, p.getY(v), (0.012 + 0.03 * down) * Math.sin(along * 14.2) + 0.01 * Math.sin(along * 5.1 + down * 2));
      }
      cloth.computeVertexNormals();
      bits.push({ g: cloth, c, low: new THREE.Color(c).multiplyScalar(0.8).getStyle(), at: [x, drop / 2, z], turn: [0, turn, 0] });
    }
    bits.push({ g: box(long + 0.08, 0.07, 0.07, 0.015), c: DARK, at: [x, FLOOR - 0.09, z], turn: [0, turn, 0] });
  }
  for (const [x, z] of POLES) bits.push(
    { g: rod(0.055, 0.075, 3.9, 12), c: RED, low: '#7d251d', at: [x, 1.95, z] }, { g: rod(0.09, 0.09, 0.08, 12), c: GOLD, at: [x, 3.86, z] }, { g: ball(0.085, 14, 10), c: GOLD, at: [x, 3.98, z] },
    { g: rod(0.085, 0.1, 0.18, 12), c: '#2c2026', at: [x, FLOOR + 0.09, z] },
  );
  // A low rail at the back and at the sides.
  for (const [x, z, long, turn] of [[0, -2.7, 6.6, 0], [-3.3, -0.1, 5.2, PI / 2], [3.3, -0.1, 5.2, PI / 2]] as const) for (const y of [0.34, 0.6])
    bits.push({ g: rod(0.032, 0.032, long, 8), c: RED, at: [x, FLOOR + y, z], turn: turn ? [PI / 2, 0, 0] : [0, 0, PI / 2] });
  // Steps for who comes up.
  for (let i = 0; i < 3; i++) boards.push([-0.75, FLOOR - 0.2 * (i + 0.85) - 0.04, deep / 2 - 0.11 + i * 0.28, 1.5, 0.08, 0.32, i % 2 ? '#b98254' : '#a9744a']);
  return { stage: model(bits), boards: boardGeometry(boards, () => 'wood', 1, 0.012) };
}
/** The body of the drum: staves of keyaki, two rows of nails, a ring to carry it, on a stand of crossed beams. */
function drumShape() {
  const bits: Bit[] = [], h = SKIN - 0.24;
  const side = (y: number) => RADIUS + 0.1 * Math.cos(((y - h / 2) / h) * PI);
  const rows = Array.from({ length: 9 }, (_, i) => [side((i / 8) * h), (i / 8) * h] as const);
  for (let i = 0; i < 18; i++) bits.push({ g: turned(rows, 3, true, (i / 18) * TAU, TAU / 18 + 0.004), c: i % 2 ? '#a4512c' : '#93431f', low: '#5e2714', at: [0, FLOOR + 0.24, 0] });
  for (const y of [0.06, h - 0.06]) for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU;
    bits.push({ g: ball(0.02, 7, 5), c: GOLD, low: '#8d6420', at: [Math.sin(a) * side(y), FLOOR + 0.24 + y, Math.cos(a) * side(y)] });
  }
  for (const s of [-1, 1]) bits.push({ g: ring(0.085, 0.017, TAU, 20), c: '#3b343a', at: [s * (RADIUS + 0.12), FLOOR + 0.24 + h / 2 - 0.05, 0], turn: [0, PI / 2, 0] }, { g: ball(0.036, 10, 8), c: GOLD, at: [s * (RADIUS + 0.1), FLOOR + 0.24 + h / 2 + 0.035, 0] });
  for (const a of [PI / 4, -PI / 4]) bits.push({ g: box(1.36, 0.13, 0.11, 0.03), c: '#3a2622', low: '#241615', at: [0, FLOOR + 0.17, 0], turn: [0, a, 0] });
  for (let i = 0; i < 4; i++) bits.push({ g: box(0.11, 0.3, 0.11, 0.03), c: '#3a2622', low: '#241615', at: [Math.sin(PI / 4 + (i * PI) / 2) * 0.63, FLOOR + 0.15, Math.cos(PI / 4 + (i * PI) / 2) * 0.63] });
  bits.push({ g: new THREE.TorusGeometry(RADIUS - 0.004, 0.022, 10, 48), c: '#e9d6ac', at: [0, FLOOR + SKIN, 0], turn: [PI / 2, 0, 0] });
  return model(bits);
}
/** The skin, with the three commas of thunder. */
function skinPicture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d')!, glow = x.createRadialGradient(256, 256, 20, 256, 256, 256);
  glow.addColorStop(0, '#f8ecce');
  glow.addColorStop(0.7, '#efdcb2');
  glow.addColorStop(1, '#c9a873');
  x.fillStyle = glow;
  x.fillRect(0, 0, 512, 512);
  const random = seeded('skin');
  for (let i = 0; i < 260; i++) {
    x.strokeStyle = `rgba(140,96,50,${0.03 + random() * 0.06})`;
    x.lineWidth = 0.6 + random() * 1.6;
    x.beginPath();
    const a = random() * TAU, r = random() * 250;
    x.moveTo(256 + Math.cos(a) * r, 256 + Math.sin(a) * r);
    x.lineTo(256 + Math.cos(a + 0.12) * (r + 20), 256 + Math.sin(a + 0.12) * (r + 20));
    x.stroke();
  }
  x.fillStyle = '#2a2230';
  for (let i = 0; i < 3; i++) {
    x.save();
    x.translate(256, 256);
    x.rotate((i * TAU) / 3);
    x.beginPath();
    x.arc(0, -62, 46, 0, TAU);
    x.fill();
    // The tail bends around the others.
    x.beginPath();
    x.moveTo(40, -84);
    x.bezierCurveTo(104, -58, 118, 22, 74, 84);
    x.bezierCurveTo(92, 14, 74, -30, 22, -30);
    x.closePath();
    x.fill();
    x.restore();
  }
  x.strokeStyle = '#2a2230';
  x.lineWidth = 9;
  x.beginPath();
  x.arc(256, 256, 146, 0, TAU);
  x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** Paper lanterns on cords from pole to pole: they light up with the beat. */
function lanternShape() {
  const cords: Bit[] = [], paper: Bit[] = [], colors = ['#ff8a4c', '#ffd98a', '#ff6a5a', '#ffe9bd'];
  let k = 0;
  POLES.forEach(([x, z], i) => {
    const [u, w] = POLES[(i + 1) % 4]!, n = 7;
    for (let j = 0; j < n; j++) {
      const f = (j + 0.5) / n, sag = (q: number) => 3.72 - 0.5 * (1 - (2 * q - 1) ** 2), px = x + (u - x) * f, pz = z + (w - z) * f, y = sag(f);
      const long = Math.hypot(u - x, w - z) / n, slope = (sag((j + 1) / n) - sag(j / n)) / long;
      cords.push({ g: rod(0.009, 0.009, long * 1.01, 5), c: '#4a3a3a', at: [px, (sag(j / n) + sag((j + 1) / n)) / 2, pz], turn: i % 2 ? [PI / 2 + Math.atan(slope) * (w < z ? 1 : -1), 0, 0] : [0, 0, PI / 2 + Math.atan(slope) * (u < x ? -1 : 1)] });
      cords.push({ g: rod(0.055, 0.055, 0.03, 12), c: '#2c2026', at: [px, y - 0.09, pz] }, { g: rod(0.055, 0.055, 0.03, 12), c: '#2c2026', at: [px, y - 0.41, pz] });
      const c = colors[k++ % colors.length]!, body = Array.from({ length: 17 }, (_, q) => [0.055 + 0.088 * Math.sin((q / 16) * PI) ** 0.55 - (q % 2 ? 0 : 0.0055), -0.16 + (q / 16) * 0.31] as const);
      paper.push({ g: turned(body, 20, false), c, low: new THREE.Color(c).lerp(new THREE.Color('#fff4d0'), 0.35).getStyle(), at: [px, y - 0.25, pz] });
    }
  });
  return { cords: model(cords), paper: model(paper) };
}

function Stage({ d, evening }: { d: Drumming; evening: boolean }) {
  const made = useMemo(() => {
    const skin = skinPicture(), lamps = lanternShape();
    return {
      ...stageShape(), drum: drumShape(), lamps, skin,
      face: new THREE.MeshStandardMaterial({ map: skin, roughness: 0.62, emissive: '#ffffff', emissiveIntensity: 0 }),
      paper: new THREE.MeshBasicMaterial({ vertexColors: true }),
      wave: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true }),
      disc: new THREE.CircleGeometry(RADIUS - 0.01, 56).rotateX(-PI / 2), hoop: new THREE.RingGeometry(0.86, 1, 56).rotateX(-PI / 2),
    };
  }, []);
  const drum = useRef<THREE.Group>(null), wave = useRef<THREE.Mesh>(null), lamp = useRef<THREE.PointLight>(null);
  const hit = useRef({ at: -9, rim: false, power: 0 }), sparks = useMemo(() => new Sparks(), []), calm = useReducedMotion();
  const size = useThree((s) => s.size), dpr = useThree((s) => s.viewport.dpr), clock = useThree((s) => s.clock);
  useEffect(() => () => {
    [made.stage, made.boards, made.drum, made.lamps.cords, made.lamps.paper, made.disc, made.hoop, sparks.shape].forEach((g) => g.dispose());
    [made.face, made.paper, made.wave, made.skin, sparks.material].forEach((m) => m.dispose());
  }, [made, sparks]);
  useEffect(() => onDrum((e) => {
    const top = FLOOR + SKIN;
    if (e.k === 'end') for (let i = 0; i < 5; i++) sparks.throw(60, -4 + i * 2, 4.6 + (i % 2), -4, { color: ['#ffd34d', '#ff7fa8', '#9fdcff', '#ffb45a', '#c9b8ff'][i], wide: 4.2, up: 2.6, life: 1.7, size: 0.2, fall: 2.2, spread: 0.1 });
    if (e.k !== 'stroke') return;
    const fine = e.how === 'perfect' || e.how === 'good';
    hit.current = { at: clock.elapsedTime, rim: e.rim, power: e.big ? 1.6 : fine ? 1 : 0.4 };
    if (!fine) return;
    const color = e.big ? '#ffd34d' : e.rim ? '#6fc3ff' : '#ff8a5a';
    sparks.throw(e.big ? 60 : e.how === 'perfect' ? 22 : 9, 0, top + 0.05, 0, { color, wide: e.big ? 3 : 1.9, up: e.big ? 4.2 : 2.8, life: 0.75, size: 0.12, fall: 7, spread: e.rim ? RADIUS : 0.2 });
    // A long row lights the poles at the back.
    if (e.row >= PARTY) for (const x of [-3.3, 3.3]) sparks.throw(e.row >= 30 ? 10 : 5, x, 4.05, -2.7, { color: e.row >= 30 ? '#ffd34d' : '#ff9a5a', wide: 0.9, up: 3, life: 0.8, size: 0.13, fall: 3, spread: 0.05 });
  }), [sparks, clock]);
  useFrame(({ clock: { elapsedTime: now } }) => {
    const h = hit.current, t = now - h.at, k = Math.exp(-t * 8) * h.power;
    sparks.material.uniforms.uTime!.value = now;
    sparks.material.uniforms.uTall!.value = size.height * dpr;
    // The beat of the music in the lanterns: strong on the first of the bar.
    const step = d.phase === 'on' && d.t > 0 ? d.t / RULES.taiko.stepMs : now * 1.7, beat = step % 2, first = step % 16 < 2 ? 1 : 0.55;
    const pulse = calm ? 0.5 : Math.exp(-beat * 2.2) * first, row = Math.min(1, d.count.row / 30);
    made.paper.color.setScalar((evening ? 0.95 : 0.8) + pulse * (evening ? 0.75 : 0.35) + row * 0.25);
    if (lamp.current) lamp.current.intensity = (evening ? 13 : 3) * (0.8 + pulse * 0.5 + row * 0.4);
    made.face.emissive.set(h.rim ? '#4aa8ff' : '#ff6a3a');
    made.face.emissiveIntensity = Math.min(0.75, k * 0.5);
    if (drum.current) drum.current.scale.set(1 + k * 0.012, 1 - k * 0.035 * Math.cos(t * 46), 1 + k * 0.012);
    if (wave.current) {
      const grow = Math.min(1, t / 0.42);
      wave.current.scale.setScalar((h.rim ? 0.5 : 0.12) + grow * (h.rim ? 0.75 : 0.95) * Math.sqrt(h.power));
      made.wave.color.set(h.rim ? '#7cc8ff' : '#ffb27a');
      made.wave.opacity = (1 - grow) * 0.8 * Math.min(1, h.power);
    }
  });
  return (
    <>
      <mesh geometry={made.stage} material={isleMaterial()} castShadow receiveShadow />
      <mesh geometry={made.boards} material={paintMaterial(THREE.FrontSide, true)} castShadow receiveShadow />
      <mesh geometry={made.lamps.cords} material={isleMaterial()} castShadow />
      <mesh geometry={made.lamps.paper} material={made.paper} />
      <pointLight ref={lamp} color="#ffc182" position={[0, 3.4, 0.4]} distance={13} decay={1.7} />
      <group ref={drum}>
        <mesh geometry={made.drum} material={isleMaterial()} castShadow receiveShadow />
        <mesh geometry={made.disc} material={made.face} position-y={FLOOR + SKIN + 0.004} receiveShadow />
      </group>
      <mesh ref={wave} geometry={made.hoop} material={made.wave} position-y={FLOOR + SKIN + 0.03} />
      <points geometry={sparks.shape} material={sparks.material} frustumCulled={false} />
    </>
  );
}

// ---------------------------------------------------------------------------
// Who plays, and who dances

const hand = new THREE.Vector3(), arm = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
function stickShape() {
  return model([
    { g: turned([[0.0001, 0], [0.019, 0.004], [0.021, 0.2], [0.017, 0.4], [0.013, 0.46], [0.0001, 0.475]], 12), c: '#f1dcb0', low: '#d9b77c' },
    { g: rod(0.0225, 0.0225, 0.1, 12), c: RED, at: [0, 0.06, 0] },
  ]);
}
function Player({ d, agent }: TaikoSceneProps) {
  const body = useRef<Walk | null>({ x: 0, y: FLOOR, z: BACK, yaw: 0, speed: 0, local: true, seen: 0 });
  const mine = useMemo((): AgentView => ({ ...agent, handle: PLAYER, status: 'home', emote: null, accessory: null, gadget: null, mount: undefined, steed: undefined }), [agent]);
  const target = useMemo(() => new THREE.Vector3(), []);
  const group = useRef<THREE.Group>(null), sticks = useRef<THREE.Group>(null), shape = useMemo(stickShape, []);
  const swing = useRef({ at: -9, right: false });
  useEffect(() => {
    const off = onDrum((e) => {
      if (e.k !== 'stroke' && e.k !== 'count') return;
      setPose(PLAYER, 'drum');
      swing.current = { at: performance.now() / 1000, right: !swing.current.right };
    });
    return () => {
      off();
      setPose(PLAYER, null);
      shape.dispose();
    };
  }, [shape]);
  useFrame(() => {
    ['handL', 'handR'].forEach((name, i) => {
      const o = sticks.current?.children[i], h = group.current?.getObjectByName(name);
      if (!o) return;
      o.visible = !!h;
      if (!h) return;
      h.updateWorldMatrix(true, false);
      h.getWorldPosition(hand);
      // The stick goes on from the arm, a little more ahead: down on the skin with the stroke.
      const s = i ? 1 : -1;
      arm.copy(hand).sub(target.set(-s * 0.24, FLOOR + 1.02, BACK)).normalize();
      arm.x *= 0.35;
      arm.z += 0.75;
      arm.normalize();
      o.position.copy(hand).addScaledVector(arm, -0.07);
      o.quaternion.setFromUnitVectors(up, arm);
    });
  });
  return (
    <>
      <group ref={group}><Character agent={mine} target={target} now={0} preview drive={body} showLabel={false} /></group>
      <group ref={sticks}>{[0, 1].map((i) => <mesh key={i} geometry={shape} material={isleMaterial()} castShadow visible={false} />)}</group>
    </>
  );
}
/** The spirits of the island around the stage: they watch, and dance while the row lasts. */
const ORIGIN = new THREE.Vector3();
const PLACES = [[-4.7, 1.5], [4.6, 0.4], [-4.9, -0.7], [4.9, -1.9], [-4.4, -3], [4.2, -3.7]] as const;
function Crowd({ d, world, agent, lite }: TaikoSceneProps) {
  const [party, setParty] = useState(false);
  useEffect(() => onDrum((e) => setParty(e.k === 'end' || (e.k !== 'lost' && d.count.row >= PARTY))), [d]);
  const who = useMemo(() => world.agents.filter((a) => a.look && a.handle !== agent.handle).slice(0, lite ? 2 : PLACES.length), [lite, agent.handle]);
  const views = useMemo(() => who.map((a, i): AgentView => ({
    ...a, handle: `~dance${i}`, status: 'home', mount: undefined, steed: undefined, emote: party ? (i % 3 === 2 ? 'cheer' : 'dance') : null, emoteUntil: Number.MAX_SAFE_INTEGER,
  })), [who, party]);
  return (
    <>
      {views.map((a, i) => (
        <group key={a.handle} position={[PLACES[i]![0], 0, PLACES[i]![1]]} rotation-y={Math.atan2(-PLACES[i]![0], -PLACES[i]![1])}>
          <Character agent={a} target={ORIGIN} now={1} preview showLabel={false} />
        </group>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// The place

function Ground({ season, lite }: { season: SeasonTheme; lite: boolean }) {
  const snowy = season === 'yuki';
  const made = useMemo(() => {
    const random = seeded('taiko-ground'), coast = Array.from({ length: 48 }, (_, i) => ({ a: (i / 48) * TAU, d: 15.5 + random() * 2 }));
    const edge = roundCoast(coast, 3), top = turf(edge, 0.18, 'taiko:turf', snowy ? '#e4ebf2' : season === 'momiji' ? '#c2b974' : '#84b264', 60), rock = cliffs(edge, 10, 'taiko:cliffs', 1.9);
    const heap = new Heap(), o = new THREE.Object3D(), green = snowy ? ['#dfe8ee', '#c9d8dc'] : season === 'momiji' ? ['#b9a85c', '#cdbb6a', '#a58f4c'] : ['#7fae5c', '#9ac66c', '#6b9c54', '#b0d079'];
    const bloom = season === 'momiji' ? ['#e2703a', '#f0a64b'] : ['#ffd0e0', '#fff3f7', '#ffe08a', '#c9b8ff'];
    for (let i = 0; i < (lite ? 500 : 800); i++) {
      const a = random() * TAU, r = 3.4 + Math.sqrt(random()) * 11, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(x) < 3.7 && Math.abs(z) < 3.7) continue;
      const tall = 0.07 + random() * 0.12;
      o.position.set(x, 0, z);
      o.rotation.set(0, random() * 6, 0);
      o.scale.set(tall * 1.4, tall, tall * 1.4);
      o.updateMatrix();
      heap.add(tuftShape(5), o.matrix, green[i % green.length]!);
      if (snowy || i % 5) continue;
      o.position.set(x + 0.1, tall * 0.8, z + 0.08);
      o.scale.setScalar(0.11);
      o.updateMatrix();
      heap.add(flowerShape(), o.matrix, bloom[i % bloom.length]!);
    }
    return { field: stageMask(15, (ctx) => ctx.fillRect(-3.55, -3.0, 7.1, 6.4)), top, rock, plants: heap.build(), land: landMaterial(null, snowy, undefined, season), paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }) };
  }, [season, snowy, lite]);
  useEffect(() => () => {
    const { field, ...rest } = made;
    field.mask.dispose();
    Object.values(rest).forEach((m) => m.dispose());
  }, [made]);
  const calm = useReducedMotion();
  return (
    <>
      <Blades field={made.field} season={season} lite={lite} still={calm} green={snowy ? '#cfdbe0' : season === 'momiji' ? '#b9ae68' : '#7dab5c'} />
      <mesh geometry={made.top} material={made.land} receiveShadow />
      <mesh geometry={made.rock} material={made.land} />
      <mesh geometry={made.plants} material={made.paint} receiveShadow />
    </>
  );
}
function Grove({ season, night, lite }: { season: SeasonTheme; night: number; lite: boolean }) {
  const snowy = season === 'yuki';
  const trees = useMemo(() => {
    const random = seeded('taiko-grove');
    return Array.from({ length: lite ? 9 : 15 }, (_, i) => {
      // Behind the stage and at its sides: the eye stays in front.
      const a = PI * (0.94 + (i / (lite ? 8 : 14)) * 1.12), r = 8.4 + (i % 3) * 2.1 + random();
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, s: 2.2 + random() * 1, kind: i % 5 === 3 ? 'pine' as const : 'sakura' as const };
    });
  }, [lite]);
  return (
    <>
      {trees.map((t, i) => <Vox key={i} model={`tree:${leafy(t.kind, season)}:${season}`} parts={() => treeParts(leafy(t.kind, season), season, 'medium')} position={[t.x, 0, t.z]} scale={t.s} rotation={[0, i * 1.9, 0]} />)}
      <group position={[0, 0, -6.6]} scale={1.15}><Landmark id="great_torii" fallback={null} night={night} snowy={snowy} /></group>
    </>
  );
}

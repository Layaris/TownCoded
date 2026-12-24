import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RULES } from '@towncoded/shared';
import { onFight, seats } from './fights';
import type { Special } from './fightStyles';
import { OwnMoveFx } from './OwnMoveFx';
import { GO, HIT, moment, type Hit } from './specialTime';
import { NOISE, TAU, beam, bladeMaterial, bolt, crescent, dot, ease, flatRing, haloPaint, paint, pillarMaterial, puffPaint, rock, shard, square, stoneMaterial, useOwn, type Vec } from './fightShapes';
import { GREAT, greatDragon } from './SpiritTrailDesigns';
import { glowTexture } from './voxel';

const pose = new THREE.Object3D();
const quat = new THREE.Quaternion();
const va = new THREE.Vector3();
const vb = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const lerp = THREE.MathUtils.lerp;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
/** Stable noise: the same piece always flies the same way. */
const rnd = (i: number, k = 0) => {
  const n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

function draw(size: number, height: number, by: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = height;
  by(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const once = <T,>(make: () => T) => {
  let kept: T | undefined;
  return () => (kept ??= make());
};
/** The circle that opens under the spirit: rings, two crossed squares, eight small seals. White, tinted by the material. */
const circleTexture = once(() => draw(512, 512, (c) => {
  c.translate(256, 256);
  c.strokeStyle = c.fillStyle = '#fff';
  const ring = (r: number, w: number) => {
    c.lineWidth = w;
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.stroke();
  };
  ring(246, 7);
  ring(228, 2.5);
  ring(168, 4);
  ring(92, 5);
  ring(80, 2);
  for (const turn of [0, Math.PI / 4]) {
    c.save();
    c.rotate(turn);
    c.lineWidth = 4;
    c.strokeRect(-118, -118, 236, 236);
    c.restore();
  }
  for (let i = 0; i < 8; i++) {
    c.save();
    c.rotate((i / 8) * TAU + TAU / 16);
    c.translate(0, -198);
    ring(20, 3.5);
    c.fillRect(-10, -9, 20, 3.5);
    c.fillRect(-12, -2, 24, 3.5);
    c.fillRect(-2, -9, 4, 20);
    c.restore();
  }
  for (let i = 0; i < 72; i++) {
    c.save();
    c.rotate((i / 72) * TAU);
    c.fillRect(-1.5, -226, 3, i % 6 ? 7 : 16);
    c.restore();
  }
  for (let i = 0; i < 5; i++) {
    c.save();
    c.rotate((i / 5) * TAU);
    c.beginPath();
    c.ellipse(0, -42, 17, 30, 0, 0, TAU);
    c.fill();
    c.restore();
  }
}));
export const paperTexture = once(() => draw(96, 192, (c) => {
  c.fillStyle = '#fff6df';
  c.fillRect(0, 0, 96, 192);
  c.strokeStyle = '#c93728';
  c.lineWidth = 5;
  c.strokeRect(7, 7, 82, 178);
  c.fillStyle = '#c93728';
  c.beginPath();
  c.arc(48, 40, 17, 0, TAU);
  c.fill();
  c.fillStyle = '#2b2230';
  for (const [x, y, w, h] of [[26, 74, 44, 7], [44, 66, 8, 60], [24, 96, 48, 6], [30, 124, 36, 7], [30, 124, 7, 34], [59, 124, 7, 34], [28, 152, 40, 7]]) c.fillRect(x!, y!, w!, h!);
}));
/** Broken ground. */
export const crackTexture = once(() => draw(512, 512, (c) => {
  c.translate(256, 256);
  c.strokeStyle = '#fff';
  c.lineCap = 'round';
  for (let i = 0; i < 13; i++) {
    let a = (i / 13) * TAU + rnd(i) * 0.3, x = 0, y = 0;
    const steps = 6 + Math.floor(rnd(i, 1) * 4);
    for (let k = 0; k < steps; k++) {
      const nx = x + Math.cos(a) * 26, ny = y + Math.sin(a) * 26;
      c.lineWidth = 15 * (1 - k / steps) + 2;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(nx, ny);
      c.stroke();
      [x, y] = [nx, ny];
      a += (rnd(i * 7 + k, 2) - 0.5) * 1.1;
    }
  }
}));

const petal = once(() => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.17);
  s.bezierCurveTo(0.17, -0.06, 0.13, 0.13, 0.03, 0.17);
  s.lineTo(0, 0.12);
  s.lineTo(-0.03, 0.17);
  s.bezierCurveTo(-0.13, 0.13, -0.17, -0.06, 0, -0.17);
  return new THREE.ShapeGeometry(s, 5);
});
const flame = once(() => new THREE.LatheGeometry(new THREE.SplineCurve([[0, -0.3], [0.13, -0.2], [0.2, -0.02], [0.18, 0.16], [0.1, 0.36], [0, 0.66]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(13).map((v) => v.setX(Math.max(0, v.x))), 14));
const paper = once(() => new THREE.PlaneGeometry(0.34, 0.68));
const drop = once(() => new THREE.SphereGeometry(0.05, 8, 6));
const bead = once(() => new THREE.SphereGeometry(0.5, 14, 10));
const ball = once(() => new THREE.SphereGeometry(1, 40, 28));

/** Where a flying thing is, `k` from the caster (0) to the other (1), on its own curve. */
function flight(a: Vec, b: Vec, k: number, i: number, wide: number, out: THREE.Vector3) {
  const yaw = Math.atan2(b.x - a.x, b.z - a.z);
  const bend = Math.sin(Math.PI * k) * wide;
  const turn = rnd(i, 5) * TAU + k * 2.4;
  const side = Math.cos(turn) * bend, high = Math.abs(Math.sin(turn)) * bend;
  return out.set(lerp(a.x, b.x, k) + Math.cos(yaw) * side, lerp(a.y + 1.3, b.y + 1, k) + high, lerp(a.z, b.z, k) - Math.sin(yaw) * side);
}

/** Tongues of fire with a bright heart and coloured edges, that burn out towards the tip. */
const fireMaterial = (color: string, light: string, dark: string) =>
  new THREE.ShaderMaterial({
    uniforms: { a: { value: 1 }, t: { value: 0 }, color: { value: new THREE.Color(color) }, light: { value: new THREE.Color(light) }, dark: { value: new THREE.Color(dark) } },
    vertexShader: `uniform float t; varying vec3 n, e; varying float h; varying vec2 q;
      void main(){ h=position.y; vec3 o=position; float own=instanceMatrix[3].x*3.+instanceMatrix[3].z*5.;
        float up=max(0.,h+.12); o.xz*=1.-.25*smoothstep(-.05,.3,h); o.x+=(sin(h*8.-t*17.+own)*.30+sin(h*15.-t*26.+own*2.)*.10)*up; o.z+=cos(h*7.-t*14.+own)*up*.28; o.y*=1.+up*.75;
        q=vec2(atan(position.x,position.z), own); vec4 p=modelViewMatrix*instanceMatrix*vec4(o,1.);
        n=normalize(normalMatrix*mat3(instanceMatrix)*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }`,
    fragmentShader: `uniform float a, t; uniform vec3 color, light, dark; varying vec3 n, e; varying float h; varying vec2 q; ${NOISE}
      void main(){
        float face = abs(dot(normalize(n), normalize(e)));
        // Torn by the air from the edges and from the tip: never the outline of a drop.
        float way = clamp((h+.3)/.96, 0., 1.), lick = n2(vec2(q.x*1.9+q.y, h*7.-t*9.))*.62 + n2(vec2(q.x*4.3-q.y, h*15.-t*16.))*.38;
        float body = face*(1.05-.35*way) + (lick-.5)*(.75+.7*way) - way*way*.42;
        float k = smoothstep(.10,.24,body), heart = smoothstep(.62,1.02,body);
        vec3 c = mix(mix(dark, color, smoothstep(.08,.34,body)), light, heart); k *= mix(.72, 1., heart);
        gl_FragColor = vec4(c, a*k);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, toneMapped: false,
  });
const PINKS = ['#ff86b3', '#ffc2d9', '#ffeaf2', '#f55f98', '#ffa6c8'].map((c) => new THREE.Color(c));

const COUNT: Record<Special['kind'], number> = { ofuda: 56, petals: 150, fireflies: 90, foxfire: 72, sun: 46, thunder: 34, rift: 56, dragon: 64, will: 34, abyss: 40, ray: 40, orb: 44, wave: 26, rain: 40 };

export function SpecialFx({ born, lands, from, to, style, calm }: { born: number; /** Seconds before it lands. */ lands: number; from: string; to: string; style: Special; calm: boolean }) {
  const { kind } = style;
  const seal = useRef<THREE.Mesh>(null);
  const seal2 = useRef<THREE.Mesh>(null);
  const glow = useRef<THREE.Mesh>(null);
  const boom = useRef<THREE.Group>(null);
  const flock = useRef<THREE.InstancedMesh>(null);
  const cores = useRef<THREE.InstancedMesh>(null);
  /** Where the other one was when the blow landed. */
  const hit = useRef<Vec | null>(null);
  /** Where the other one was when it slid away: the energy goes on to there. */
  const left = useRef<Vec | null>(null);
  useEffect(() => onFight(({ who, e }) => {
    if (!('who' in e) || who[e.who]?.handle !== to) return;
    const seat = seats.get(to);
    if (!seat) return;
    if (e.k === 'move' && e.m === 'dodge' && !hit.current) left.current = { ...seat };
    else if (e.k === 'hit' && e.blow === 'special' && e.how !== 'dodge' && left.current) {
      // It slid too early: it was caught all the same.
      left.current = null;
      if (hit.current) Object.assign(hit.current, { x: seat.x, y: seat.y, z: seat.z });
    }
  }), [to]);
  const m = useOwn(() => ({
    seal: paint(style.light, 0, circleTexture()),
    under: paint(style.color, 0, circleTexture()),
    glow: haloPaint(style.color, 0),
    flash: haloPaint('#ffffff', 0),
    ring: paint(style.light, 0),
    ring2: paint(style.color, 0),
    crack: paint(kind === 'rift' ? '#ff5a2c' : style.color, 0, crackTexture()),
    flock: kind === 'ofuda' ? paint('#ffffff', 1, paperTexture()) : kind === 'fireflies' ? paint('#d9ff5e', 1, glowTexture()) : kind === 'foxfire' ? fireMaterial(style.color, style.light, style.dark) : kind === 'dragon' ? paint(style.light, 0.9) : paint(kind === 'petals' ? '#ffffff' : kind === 'will' ? '#2a0a33' : style.color),
    core: kind === 'fireflies' ? paint('#ffffff', 1, glowTexture()) : paint(style.light, 1),
  }));
  const count = calm ? Math.ceil(COUNT[kind] / 3) : COUNT[kind];
  const shape = kind === 'ofuda' ? paper() : kind === 'petals' ? petal() : kind === 'fireflies' ? square : kind === 'foxfire' ? flame() : kind === 'dragon' ? drop() : shard;

  useFrame(({ camera }) => {
    const t = moment(born, lands);
    const a = seats.get(from), live = seats.get(to);
    if (!a || !live) return;
    const goal = within(a, left.current ?? live);
    if (t >= HIT && !hit.current) hit.current = { x: goal.x, y: goal.y, z: goal.z };
    const b = hit.current ?? goal;
    const after = t - HIT;
    // The circle under the spirit, while it gathers.
    const open = ease(t / 0.3) * (1 - ease((t - 0.75) / 0.4));
    if (seal.current && seal2.current && glow.current) {
      seal.current.position.set(a.x, Math.max(0, a.y) + 0.07, a.z);
      seal2.current.position.set(a.x, Math.max(0, a.y) + 0.04, a.z);
      seal.current.rotation.z = t * 1.8;
      seal2.current.rotation.z = -t * 1.1;
      seal.current.scale.setScalar(4.3 * (0.35 + 0.65 * open));
      seal2.current.scale.setScalar(5.4 * (0.35 + 0.65 * open));
      m.seal.opacity = open;
      m.under.opacity = open * 0.85;
      glow.current.position.set(a.x, a.y + 1.4, a.z);
      glow.current.quaternion.copy(camera.quaternion);
      glow.current.scale.setScalar(3 + 3.5 * open + Math.sin(t * 50) * 0.2);
      m.glow.opacity = open * 0.75;
    }
    // The burst on the other one.
    if (boom.current) {
      boom.current.visible = after >= 0;
      boom.current.position.set(b.x, Math.max(0, b.y), b.z);
      const [r1, r2, crack, flash] = boom.current.children as THREE.Mesh[];
      r1!.scale.setScalar(0.5 + ease(after / 0.6) * 5.2);
      r2!.scale.setScalar(0.5 + ease(after / 0.8) * 3.3);
      crack!.scale.setScalar(ease(after / 0.12) * 5.6 + 0.01);
      flash!.quaternion.copy(camera.quaternion);
      flash!.scale.setScalar(5 + after * 9);
      m.ring.opacity = clamp01(1 - after / 0.55);
      m.ring2.opacity = clamp01(0.9 - after / 0.8);
      m.crack.opacity = clamp01(1.5 - after * 1.3) * (kind === 'petals' || kind === 'fireflies' || kind === 'ofuda' ? 0.45 : 0.95);
      m.flash.opacity = clamp01(1 - after / 0.24);
    }
    const f = flock.current;
    if (!f) return;
    f.visible = true;
    for (let i = 0; i < count; i++) {
      place(kind, i, count, t, after, a, b, camera);
      pose.updateMatrix();
      f.setMatrixAt(i, pose.matrix);
      if (cores.current) {
        pose.scale.multiplyScalar(0.52);
        pose.translateZ(0.02);
        pose.position.y -= 0.03;
        pose.updateMatrix();
        cores.current.setMatrixAt(i, pose.matrix);
      }
    }
    f.instanceMatrix.needsUpdate = true;
    if (cores.current) cores.current.instanceMatrix.needsUpdate = true;
    m.flock.opacity = clamp01(2.6 - after * 2);
    if (m.flock instanceof THREE.ShaderMaterial) Object.assign(m.flock.uniforms.a!, { value: m.flock.opacity }) && (m.flock.uniforms.t!.value = t);
    m.core.opacity = clamp01(2.2 - after * 2);
    if (kind === 'petals' && !f.instanceColor) for (let i = 0; i < count; i++) f.setColorAt(i, PINKS[i % PINKS.length]!);
  });

  return (
    <group name={`special:${kind}`}>
      <mesh ref={seal2} geometry={square} material={m.under} rotation={[-Math.PI / 2, 0, 0]} rotation-order="YXZ" raycast={() => null} />
      <mesh ref={seal} geometry={square} material={m.seal} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} />
      <mesh ref={glow} geometry={square} material={m.glow} raycast={() => null} />
      <group ref={boom} visible={false}>
        <mesh geometry={flatRing} material={m.ring} position-y={0.12} raycast={() => null} />
        <mesh geometry={flatRing} material={m.ring2} position-y={0.5} raycast={() => null} />
        <mesh geometry={square} material={m.crack} rotation-x={-Math.PI / 2} position-y={0.055} raycast={() => null} />
        <mesh geometry={square} material={m.flash} position-y={1} renderOrder={13} raycast={() => null} />
      </group>
      <instancedMesh ref={flock} args={[shape, m.flock, count]} frustumCulled={false} visible={false} raycast={() => null} />
      {kind === 'fireflies' && <instancedMesh ref={cores} args={[shape, m.core, count]} renderOrder={1} frustumCulled={false} raycast={() => null} />}
      {HEAVY.has(kind) && <Blast born={born} lands={lands} hit={hit} style={style} calm={calm} />}
      {kind === 'sun' && <Sun born={born} lands={lands} hit={hit} style={style} />}
      {kind === 'thunder' && <Bolts born={born} lands={lands} from={from} hit={hit} style={style} count={calm ? 1 : 4} />}
      {kind === 'rift' && <Rift born={born} lands={lands} from={from} to={to} hit={hit} style={style} />}
      {kind === 'dragon' && <Dragon born={born} lands={lands} from={from} to={to} hit={hit} style={style} />}
      {kind === 'abyss' && <Pagoda born={born} lands={lands} to={to} hit={hit} style={style} />}
      {(kind === 'ray' || kind === 'orb' || kind === 'wave' || kind === 'rain') && <OwnMoveFx born={born} lands={lands} from={from} to={to} hit={hit} style={style} calm={calm} />}
      {kind === 'will' && <Will born={born} lands={lands} from={from} hit={hit} style={style} calm={calm} />}
    </group>
  );
}

/** The ones that shake the ground. */
const HEAVY = new Set<Special['kind']>(['sun', 'thunder', 'rift', 'dragon', 'will', 'abyss', 'ray', 'orb', 'rain']);
const CLOUDS = 18, STONES = 16;
/** Where a heavy one lands: dust that runs along the ground, taking its colour, and stones thrown up. */
function Blast({ born, lands, hit, style, calm }: { born: number; lands: number; hit: Hit; style: Special; calm: boolean }) {
  const root = useRef<THREE.Group>(null);
  const m = useOwn(() => ({
    dust: puffPaint(`#${new THREE.Color('#f0e2c8').lerp(new THREE.Color(style.color), 0.22).getHexString()}`, 0),
    rock: stoneMaterial('#9a8470', style.color, 0.8),
  }));
  useFrame(() => {
    const t = moment(born, lands) - HIT, p = t / 1.1;
    if (!root.current) return;
    root.current.visible = t > 0 && p < 1 && !!hit.current;
    if (!root.current.visible) return;
    root.current.position.set(hit.current!.x, Math.max(0, hit.current!.y), hit.current!.z);
    const [dust, stones] = root.current.children as THREE.InstancedMesh[];
    m.dust.opacity = 0.75 * (1 - p) ** 1.3;
    for (let i = 0; i < CLOUDS; i++) {
      const a = (i / CLOUDS) * TAU + rnd(i, 1) * 0.3, far = 0.6 + ease(p) * (1.7 + rnd(i, 2) * 1.1);
      pose.position.set(Math.cos(a) * far, 0.15 + p * 0.6 * rnd(i, 3), Math.sin(a) * far);
      pose.rotation.set(0, a, 0);
      pose.scale.setScalar((0.5 + rnd(i, 4) * 0.55) * (0.45 + ease(p * 1.5) * 0.9));
      pose.updateMatrix();
      dust!.setMatrixAt(i, pose.matrix);
    }
    dust!.instanceMatrix.needsUpdate = true;
    for (let i = 0; stones && i < STONES; i++) {
      const a = rnd(i, 5) * TAU, far = 0.5 + t * (1.4 + rnd(i, 6) * 2.4), high = 0.1 + (3.4 + rnd(i, 7) * 3.2) * t - 8 * t * t;
      pose.position.set(Math.cos(a) * far, Math.max(0.05, high), Math.sin(a) * far);
      pose.rotation.set(t * 8 + i, i * 2, t * 6);
      pose.scale.setScalar((0.14 + rnd(i, 8) * 0.24) * (1 - p));
      pose.updateMatrix();
      stones.setMatrixAt(i, pose.matrix);
    }
    if (stones) stones.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={root} visible={false}>
      <instancedMesh args={[dot, m.dust, CLOUDS]} frustumCulled={false} raycast={() => null} />
      {!calm && <instancedMesh args={[rock, m.rock, STONES]} frustumCulled={false} raycast={() => null} />}
    </group>
  );
}

/** Puts one piece of the flock where it belongs at this moment. */
function place(kind: Special['kind'], i: number, count: number, t: number, after: number, a: Vec, b: Vec, camera: THREE.Camera) {
  const u = i / count;
  pose.quaternion.identity();
  const grow = ease(t / 0.25);
  if (kind === 'ofuda' || kind === 'petals' || kind === 'fireflies') {
    const go = GO + rnd(i, 3) * 0.2;
    const k = clamp01((t - go) / (HIT - go + 0.02));
    // First around the caster, in rising circles.
    const turn = u * TAU * (kind === 'ofuda' ? 2 : 5) + t * (kind === 'ofuda' ? 7 : 9);
    const r = kind === 'ofuda' ? 1.25 + (i % 2) * 0.45 : 0.7 + rnd(i) * 1.2;
    const orbit = va.set(a.x + Math.cos(turn) * r, a.y + 0.3 + (kind === 'ofuda' ? (i % 4) * 0.55 : rnd(i, 1) * 2.3), a.z + Math.sin(turn) * r);
    if (k <= 0) pose.position.copy(orbit);
    else if (after < 0) {
      flight(a, b, k * k, i, kind === 'ofuda' ? 0.55 : 1.3, vb);
      pose.position.lerpVectors(orbit, vb, Math.min(1, k * 1.8));
    } else if (kind === 'petals') {
      // A whirlwind around the other one.
      const w = u * TAU * 7 + after * 13;
      const h = (rnd(i, 7) + after * 0.9) % 1;
      const wide = (0.55 + h * 1.9) * (0.7 + after * 0.55);
      pose.position.set(b.x + Math.cos(w) * wide, b.y + h * 4.2, b.z + Math.sin(w) * wide);
    } else {
      const v = 2.5 + rnd(i, 8) * 4.5, dir = rnd(i, 9) * TAU, lift = rnd(i, 10) * 1.6 - 0.2;
      const far = ((1 - Math.exp(-2.4 * after)) / 2.4) * v;
      pose.position.set(b.x + Math.cos(dir) * far, Math.max(0.06, b.y + 1 + lift * far - (kind === 'ofuda' ? 1.7 : -0.2) * after * after), b.z + Math.sin(dir) * far);
    }
    if (kind === 'fireflies') pose.quaternion.copy(camera.quaternion);
    else if (kind === 'ofuda') {
      if (after < 0) {
        pose.rotation.set(0, Math.atan2(b.x - a.x, b.z - a.z) + (k > 0 ? 0 : -turn), k * 1.45);
        if (k > 0) pose.quaternion.copy(camera.quaternion).multiply(quat.setFromAxisAngle(va.set(0, 0, 1), rnd(i) * 0.7 + 1.2));
      } else pose.rotation.set(after * 6 * rnd(i), i, after * 5);
    } else pose.rotation.set(t * 5 + i, i * 1.3, t * 3 + i);
    const size = kind === 'fireflies' ? 0.2 + 0.26 * Math.sin(t * 18 + i * 2) ** 2 : kind === 'ofuda' ? 1 : 0.85 + rnd(i, 4) * 0.7;
    pose.scale.setScalar(size * grow * (after > 0 && kind !== 'petals' ? Math.max(0.05, 1 - after * 0.62) : 1));
    return;
  }
  if (kind === 'foxfire') {
    // Nine flames, each with a tail of smaller ones that follow a moment later.
    const n = i % 9, lag = Math.floor(i / 9);
    const at = t - lag * 0.028;
    const go = 0.34 + n * 0.024;
    const k = clamp01((at - go) / (HIT - go));
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const fan = ((n - 4) / 8) * Math.PI * 0.98;
    const back = va.set(a.x + Math.cos(yaw) * Math.sin(fan) * 1.75 - Math.sin(yaw) * 0.55, a.y + 0.75 + Math.cos(fan) * 1.75, a.z - Math.sin(yaw) * Math.sin(fan) * 1.75 - Math.cos(yaw) * 0.55);
    const curve = Math.sin(Math.PI * k);
    vb.set(lerp(back.x, b.x, k * k) + Math.cos(yaw) * Math.sin(fan) * curve * 1.5, lerp(back.y, b.y + 1, k * k) + Math.cos(fan) * curve * 1.1, lerp(back.z, b.z, k * k) - Math.sin(yaw) * Math.sin(fan) * curve * 1.5);
    if (after > 0) {
      const dir = rnd(i, 2) * TAU, v = 1 + rnd(i, 4) * 2.6, far = ((1 - Math.exp(-3 * after)) / 3) * v * 2;
      vb.set(b.x + Math.cos(dir) * far, b.y + 0.4 + rnd(i, 6) * 1.6 + after * (0.6 + rnd(i, 7) * 1.4), b.z + Math.sin(dir) * far);
    }
    pose.position.copy(vb);
    pose.rotation.set(0, i, Math.sin(t * 24 + i * 1.7) * 0.2);
    const tail = after > 0 ? (0.5 + rnd(i) * 0.9) * Math.max(0.02, 1 - after * 0.72) : lag ? (k > 0 && k < 1 ? 0.72 * (1 - lag / 8) : 0.001) : 1.12;
    pose.scale.setScalar(tail * grow);
    pose.scale.y *= 1.12 + Math.sin(t * 31 + i) * 0.16;
    return;
  }
  // Splinters: they rise around the caster, then burst from where the blow landed.
  if (after < 0) {
    const turn = u * TAU * 3 + t * 4;
    const rise = (t * 1.6 + rnd(i)) % 1;
    pose.position.set(a.x + Math.cos(turn) * (1.7 - rise), a.y + rise * 2.6, a.z + Math.sin(turn) * (1.7 - rise));
    pose.scale.setScalar(grow * (0.6 + rnd(i, 1)) * Math.sin(Math.PI * rise));
  } else {
    const dir = rnd(i, 2) * TAU, v = 2.6 + rnd(i, 3) * 5;
    const far = ((1 - Math.exp(-2.2 * after)) / 2.2) * v;
    const high = kind === 'will' ? 0.4 + after * (0.8 + rnd(i, 4) * 2.4) : Math.max(0.05, 0.6 + (2 + rnd(i, 4) * 6) * after - 8 * after * after);
    pose.position.set(b.x + Math.cos(dir) * far, high, b.z + Math.sin(dir) * far);
    pose.scale.setScalar((0.8 + rnd(i, 5) * (kind === 'will' ? 2.6 : 1.4)) * Math.max(0.02, 1 - after * 0.75));
  }
  pose.rotation.set(t * 5 + i, i, t * 7);
}

/** Where it can get: no further than the blow itself. */
function within(a: Vec, b: Vec): Vec {
  const far = Math.hypot(b.x - a.x, b.z - a.z), { reach } = RULES.fight.special;
  return far <= reach ? b : { x: a.x + ((b.x - a.x) / far) * reach, y: Math.max(0, a.y), z: a.z + ((b.z - a.z) / far) * reach };
}

function Sun({ born, lands, hit, style }: { born: number; lands: number; hit: Hit; style: Special }) {
  const g = useRef<THREE.Group>(null);
  const m = useOwn(() => ({ wide: pillarMaterial(style.color, '#fff3b8'), core: pillarMaterial('#ffe27a', '#ffffff'), ring: paint('#fff3c0', 0.9), disc: paint('#ffd45a', 0.9, circleTexture()) }));
  useFrame(() => {
    const t = moment(born, lands), after = t - HIT;
    if (!g.current) return;
    g.current.visible = after > -0.06 && !!hit.current;
    if (!hit.current) return;
    g.current.position.set(hit.current.x, 0, hit.current.z);
    const open = ease((after + 0.06) / 0.12) * (1 - ease((after - 0.62) / 0.5));
    const [wide, core, r1, r2, r3, disc] = g.current.children as THREE.Mesh[];
    wide!.scale.set(2.3 * open + 0.01, 26, 2.3 * open + 0.01);
    core!.scale.set(1.15 * open + 0.01, 30, 1.15 * open + 0.01);
    for (const x of [m.wide, m.core]) {
      x.uniforms.t!.value = -t;
      x.uniforms.a!.value = Math.min(1, open * 1.3);
    }
    [r1!, r2!, r3!].forEach((r, i) => {
      const k = (after * 1.5 + i / 3) % 1;
      r.position.y = 6.5 * (1 - k) + 0.2;
      r.scale.setScalar((1.2 + k * 1.9) * open + 0.01);
    });
    m.ring.opacity = 0.9 * open;
    disc!.position.y = 7.4;
    disc!.scale.setScalar(6.4 * open + 0.01);
    disc!.rotation.z = t * 1.4;
    m.disc.opacity = open;
  });
  return (
    <group ref={g} visible={false}>
      <mesh geometry={beam} material={m.wide} raycast={() => null} />
      <mesh geometry={beam} material={m.core} raycast={() => null} />
      {[0, 1, 2].map((i) => <mesh key={i} geometry={flatRing} material={m.ring} raycast={() => null} />)}
      <mesh geometry={square} material={m.disc} rotation-x={Math.PI / 2} raycast={() => null} />
    </group>
  );
}

const LINKS = 26;
/** How far a bolt has strayed at link `k`: a wide bend, crooks on it, splinters on those. From -1 to 1, the ends hold still. */
function stray(seed: number, k: number): number {
  let sum = 0;
  for (const [every, much] of [[9, 0.62], [3.5, 0.34], [1, 0.16]] as const) {
    const at = k / every, first = Math.floor(at), f = at - first;
    sum += (rnd(seed + first, every) * (1 - f) + rnd(seed + first + 1, every) * f - 0.5) * 2 * much;
  }
  return sum;
}
/** Lightning: jagged chains drawn again many times a second. `flat` ones crawl around a ball instead of falling. */
function Bolts({ born, lands, from, hit, style, count, flat = false }: { born: number; lands: number; from: string; hit: Hit; style: Special; count: number; flat?: boolean }) {
  const outer = useRef<THREE.InstancedMesh>(null);
  const inner = useRef<THREE.InstancedMesh>(null);
  const cloud = useRef<THREE.Group>(null);
  const last = useRef(-1);
  // Two around the hands, those that fall, and two branches for each of them.
  const total = (2 + count * (flat ? 1 : 3)) * LINKS;
  const m = useOwn(() => ({ outer: paint(style.color, 0.75), inner: paint('#ffffff', 1), cloud: paint(style.dark, 0.9, glowTexture()) }));
  useFrame(({ camera }) => {
    const t = moment(born, lands), after = t - HIT;
    const a = seats.get(from);
    if (!outer.current || !inner.current || !a) return;
    if (cloud.current && !flat) {
      const at = hit.current ?? a;
      cloud.current.visible = t > 0.2;
      cloud.current.position.set(at.x, 8.4, at.z);
      cloud.current.children.forEach((c, i) => {
        c.quaternion.copy(camera.quaternion);
        c.position.set(Math.cos(i * 1.6) * 1.9, Math.sin(i * 2.3) * 0.4, Math.sin(i * 1.6) * 1.5);
        c.scale.setScalar((5 + (i % 3)) * ease((t - 0.2) / 0.3));
      });
      m.cloud.opacity = 0.85 * clamp01(2.2 - after * 1.8);
    }
    const beat = Math.floor(t / 0.045);
    if (beat === last.current) return;
    last.current = beat;
    for (let i = 0; i < total; i++) {
      const n = Math.floor(i / LINKS), j = i % LINKS;
      // The first two crackle around the caster's hands, the others fall.
      const mine = n < 2, branch = !flat && n >= 2 + count, trunk = branch ? 2 + ((n - 2) % count) : n;
      const leaves = branch ? 5 + Math.floor(rnd(beat, n + 60) * 11) : 0, reach = branch ? 7 + Math.floor(rnd(beat, n + 70) * 8) : LINKS;
      const on = j < reach && (mine ? t < HIT : after >= 0 && after < 1.05 && (after < 0.16 || rnd(beat, trunk) > 0.45));
      if (!on || (!mine && !hit.current)) {
        pose.scale.setScalar(0);
        pose.updateMatrix();
        outer.current.setMatrixAt(i, pose.matrix);
        inner.current.setMatrixAt(i, pose.matrix);
        continue;
      }
      const seed = beat * 31 + trunk * 57;
      const fall = (k: number, out: THREE.Vector3) => {
        const h = 1 - k / LINKS, wide = trunk === 2 ? 0.55 : 1.5, free = 1.15 * Math.min(1, h * 4);
        return out.set(hit.current!.x + stray(seed, k) * free + Math.cos(trunk * 2.1) * wide * h * 1.6, h * 8.6, hit.current!.z + stray(seed + 400, k) * free + Math.sin(trunk * 2.1) * wide * h * 1.6);
      };
      const point = (k: number, out: THREE.Vector3) => {
        if (mine || flat) {
          const at = mine ? a : hit.current!, size = mine ? 0.8 : 2.15, own = beat * 31 + n * 57;
          const turn = rnd(beat, n + 20) * TAU + (k / LINKS) * (mine ? 3 : 2.4), tilt = rnd(beat, n + 40) * 2 - 1, far = size * (1 + stray(own, k) * 0.2);
          return out.set(at.x + Math.cos(turn) * far, at.y + (mine ? 2.1 : 1.3) + Math.sin(turn * 1.3) * size * 0.75 * tilt + stray(own + 400, k) * 0.24, at.z + Math.sin(turn) * far);
        }
        if (!branch) return fall(k, out);
        const way = rnd(beat, n + 80) * TAU, own = beat * 31 + n * 57;
        fall(leaves, out);
        out.x += Math.cos(way) * k * 0.17 + (stray(own, k) - stray(own, 0)) * 0.5;
        out.y -= k * 0.20;
        out.z += Math.sin(way) * k * 0.17 + (stray(own + 400, k) - stray(own + 400, 0)) * 0.5;
        return out;
      };
      point(j, va);
      point(j + 1, vb);
      pose.position.copy(va);
      pose.up.copy(UP);
      pose.lookAt(vb);
      const ends = mine || flat ? Math.sin(Math.PI * Math.min(1, (j + 0.6) / LINKS)) : branch ? 1 - j / reach : 1;
      const thick = (mine ? 0.042 : flat ? 0.08 : branch ? 0.075 : n === 2 ? 0.17 : 0.10) * (0.35 + 0.65 * ends) * (0.85 + rnd(beat, i) * 0.3);
      const long = va.distanceTo(vb) * 1.05;
      pose.scale.set(thick * 5.6, thick * 5.6, long);
      pose.updateMatrix();
      outer.current.setMatrixAt(i, pose.matrix);
      pose.scale.set(thick * 1.5, thick * 1.5, long);
      pose.updateMatrix();
      inner.current.setMatrixAt(i, pose.matrix);
    }
    outer.current.instanceMatrix.needsUpdate = inner.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={outer} args={[bolt, m.outer, total]} frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={inner} args={[bolt, m.inner, total]} frustumCulled={false} renderOrder={12} raycast={() => null} />
      {!flat && <group ref={cloud} visible={false}>{Array.from({ length: 7 }, (_, i) => <mesh key={i} geometry={square} material={m.cloud} raycast={() => null} />)}</group>}
    </>
  );
}

/** A tear left hanging in the air by a cut: night inside, a burning lip all around, sparks of the same colour bleeding out of it. */
const tearMaterial = (style: Special) =>
  new THREE.ShaderMaterial({
    uniforms: { p: { value: 0 }, t: { value: 0 }, color: { value: new THREE.Color(style.color) }, light: { value: new THREE.Color(style.light) }, dark: { value: new THREE.Color(style.dark) } },
    vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float p, t; uniform vec3 color, light, dark; varying vec2 v; ${NOISE}
      void main(){
        // It is drawn from one end to the other, opens, then closes on itself.
        float drawn = smoothstep(0., .16, p), shut = smoothstep(.55, 1., p);
        float along = (v.x+1.)*.5;
        if (along > drawn) discard;
        float wide = pow(max(0., 1.-v.x*v.x), .8) * mix(.16, .30, smoothstep(.1,.35,p)) * (1.-shut);
        float y = v.y + v.x*v.x*.22 - .10 + (n2(vec2(v.x*7., 3.))-.5)*.07;
        float d = abs(y) - wide*(.75+.5*n2(vec2(v.x*11.+9., sign(y)*4.)));
        float inside = smoothstep(.012, -.012, d);
        float lip = exp(-abs(d)*42.), glow = exp(-max(0.,d)*9.)*(1.-smoothstep(.55,1.,abs(v.x)))*(1.-smoothstep(.6,1.,abs(v.y)));
        float smoke = n2(vec2(v.x*5.-t*2., v.y*9.+t*3.))*.6 + n2(vec2(v.x*13.+t*3., v.y*21.))*.4;
        vec3 deep = mix(dark*.35, color, smoothstep(.55,.95,smoke)*.8);
        vec3 c = mix(color, deep, inside);
        c = mix(c, mix(light, vec3(1.), .5), clamp(lip,0.,1.));
        float a = max(inside*.96, max(lip, glow*.55)) * (1.-shut*shut) * smoothstep(1.,.93,abs(v.x));
        if (a < .01) discard;
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
/** Three great cuts through the air, one after the other, and the tears they leave in it. */
const SLANT = [0.62, -0.7, 1.5] as const;
function Rift({ born, lands, from, to, hit, style }: { born: number; lands: number; from: string; to: string; hit: Hit; style: Special }) {
  const cuts = useRef<(THREE.Group | null)[]>([]), tears = useRef<(THREE.Mesh | null)[]>([]);
  const blades = useMemo(() => [0, 1, 2].map(() => bladeMaterial(style.color, style.light)), [style]);
  const torn = useMemo(() => [0, 1, 2].map(() => tearMaterial(style)), [style]);
  useOwn(() => ({ a: blades[0]!, b: blades[1]!, c: blades[2]!, d: torn[0]!, e: torn[1]!, f: torn[2]! }));
  useFrame(({ camera }) => {
    const t = moment(born, lands);
    const a = seats.get(from), b = hit.current ?? seats.get(to);
    if (!a || !b) return;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    blades.forEach((blade, i) => {
      const g = cuts.current[i], tear = tears.current[i];
      if (!g || !tear) return;
      const at = t - 0.44 - i * 0.1;
      g.visible = at > 0;
      const k = Math.min(1.25, at / 0.27);
      g.position.set(lerp(a.x, b.x, k), lerp(a.y, b.y, Math.min(1, k)) + 1.2, lerp(a.z, b.z, k));
      g.rotation.set(0, yaw, 0);
      g.scale.setScalar(2.1 + k * 1.1);
      blade.uniforms.p!.value = clamp01(0.3 + at * 1.25);
      // The tear opens where the cut has gone through, turned to who looks.
      const open = (at - 0.2) / (0.95 - i * 0.08);
      tear.visible = open > 0 && open < 1;
      tear.position.set(b.x, b.y + 1.25, b.z);
      tear.quaternion.copy(camera.quaternion);
      tear.rotateZ(SLANT[i]!);
      tear.scale.set(5.6, 2.4, 1);
      torn[i]!.uniforms.p!.value = clamp01(open);
      torn[i]!.uniforms.t!.value = t;
    });
  });
  return (
    <>
      {[0, 1, 2].map((i) => (
        <group key={i}>
          <group ref={(g) => void (cuts.current[i] = g)} visible={false}><mesh geometry={crescent} material={blades[i]} rotation={[0, 0, [0.7, -0.75, 1.5][i]!]} raycast={() => null} /></group>
          <mesh ref={(m) => void (tears.current[i] = m)} geometry={square} material={torn[i]} visible={false} renderOrder={3} raycast={() => null} />
        </group>
      ))}
    </>
  );
}

/** Up around the caster, over, down on the other one, and away into the sky. */
function dragonPath(t: number, a: Vec, b: Vec, out: THREE.Vector3) {
  // Before the start it is still under the ground: it comes out of the circle.
  if (t < 0.4) {
    const k = t / 0.4, turn = k * TAU * 1.2;
    return out.set(a.x + Math.cos(turn) * 1.35, a.y - 0.6 + k * 3.6, a.z + Math.sin(turn) * 1.35);
  }
  const fromX = a.x + Math.cos(TAU * 1.2) * 1.35, fromZ = a.z + Math.sin(TAU * 1.2) * 1.35;
  if (t < HIT) {
    const k = (t - 0.4) / (HIT - 0.4), q = k * k * (3 - 2 * k);
    return out.set(lerp(fromX, b.x, q), lerp(a.y + 3, b.y + 0.7, k * k) + Math.sin(Math.PI * k) * 1.5, lerp(fromZ, b.z, q));
  }
  const k = t - HIT, turn = k * 7.5;
  const wide = Math.min(1, k * 5) * (1.5 + k * 0.9);
  return out.set(b.x + Math.cos(turn) * wide, b.y + 0.7 + k * k * 5.2, b.z + Math.sin(turn) * wide);
}
const BONES = 44, BIG = 4;
/** Bends what was built straight along -z on the line of `spine`, with `ups` for its back. */
const bent = (shader: { vertexShader: string; uniforms: Record<string, unknown> }, spine: Record<string, unknown>, normal: boolean) => {
  Object.assign(shader.uniforms, spine);
  shader.vertexShader = `uniform vec3 spine[${BONES}], ups[${BONES}]; uniform float thick;
    void bones(float z, out vec3 at, out mat3 way) {
      float k = clamp(-z / ${GREAT.toFixed(2)}, 0., .9999) * ${(BONES - 1).toFixed(1)}; int i = min(int(k), ${BONES - 2}); float f = k - float(i);
      vec3 a = spine[max(i - 1, 0)], b = spine[i], c = spine[i + 1], d = spine[min(i + 2, ${BONES - 1})];
      at = .5 * (2. * b + (c - a) * f + (2. * a - 5. * b + 4. * c - d) * f * f + (3. * b - a - 3. * c + d) * f * f * f);
      vec3 ahead = -normalize(.5 * ((c - a) + (2. * a - 5. * b + 4. * c - d) * 2. * f + (3. * b - a - 3. * c + d) * 3. * f * f) + vec3(1e-5));
      vec3 aside = normalize(cross(mix(ups[i], ups[i + 1], f), ahead));
      way = mat3(aside, cross(ahead, aside), ahead);
    }
    ` + shader.vertexShader.replace(normal ? '#include <beginnormal_vertex>' : '//bend', `vec3 bone; mat3 way; bones(position.z, bone, way);\n${normal ? '#include <beginnormal_vertex>\nobjectNormal = way * objectNormal;' : ''}`)
    .replace(normal ? '#include <begin_vertex>' : '//move', `${normal ? 'vec3 transformed' : 'vec3 o'} = bone + way * vec3(position.xy * thick, 0.);`);
};
/** The dragon of the abyss: it comes out of the circle, winds around who called it and dives on the other one, with water running around its scales. */
function Dragon({ born, lands, from, to, hit, style }: { born: number; lands: number; from: string; to: string; hit: Hit; style: Special }) {
  const g = useRef<THREE.Group>(null);
  const line = useMemo(() => ({
    spine: { value: Array.from({ length: BONES }, () => new THREE.Vector3()) }, ups: { value: Array.from({ length: BONES }, () => new THREE.Vector3(0, 1, 0)) }, thick: { value: 0 },
  }), []);
  const m = useOwn(() => {
    const look = { vertexColors: true, roughness: 0.34, metalness: 0.12, emissive: '#1f8fe0', emissiveIntensity: 0.30, side: THREE.DoubleSide } as const;
    const skin = new THREE.MeshStandardMaterial(look), body = new THREE.MeshStandardMaterial(look);
    body.onBeforeCompile = (shader) => {
      bent(shader, line, true);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMade;').replace('#include <project_vertex>', 'vMade = position;\n#include <project_vertex>');
      // Rows of scales, each over the next: dark where it goes under, bright on its edge.
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMade;').replace('#include <color_fragment>', `#include <color_fragment>
        {
          float blue = smoothstep(.24, .50, vColor.b - vColor.r);
          vec2 q = vec2(atan(vMade.x, vMade.y) * 3.0, vMade.z * -26.);
          float row = floor(q.y), f = fract(q.y); vec2 c = vec2(fract(q.x + .5 * mod(row, 2.)) - .5, f);
          float d = length(vec2(c.x, (c.y - .15) * .82));
          float tile = smoothstep(.62, .50, d), edge = tile * smoothstep(.34, .52, d);
          float fine = 1. - smoothstep(.25, .8, fwidth(q.y));
          diffuseColor.rgb *= mix(1., mix(.45, .80 + .45 * f, tile) + edge * .55, blue * fine);
        }`);
    };
    body.customProgramCacheKey = () => 'great-dragon';
    const water = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, a: { value: 1 }, color: { value: new THREE.Color(style.color) }, light: { value: new THREE.Color(style.light) } },
      vertexShader: `varying vec3 n, e; varying vec2 q; varying float s;
        void main(){ //bend
          //move
          s = -position.z; q = vec2(atan(position.x, position.y), s); vec4 p = modelViewMatrix * vec4(o, 1.);
          n = normalize(normalMatrix * way * vec3(normalize(position.xy), 0.)); e = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform float t, a; uniform vec3 color, light; varying vec3 n, e; varying vec2 q; varying float s; ${NOISE}
        void main(){
          float rim = pow(1. - abs(dot(normalize(n), normalize(e))), 1.6);
          // Streams that wind around the body, always from the head to the tail.
          float turn = q.x + s * 5. - t * 9.;
          float stream = n2(vec2(cos(turn) * 1.6 + 7., s * 2.2 - t * 7.)) * .6 + n2(vec2(sin(turn) * 3.1 + 3., s * 6. - t * 12.)) * .4;
          float foam = smoothstep(.56, .74, stream), veil = smoothstep(.36, .62, stream);
          float ends = smoothstep(.0, .25, s) * (1. - smoothstep(${(GREAT * 0.8).toFixed(2)}, ${GREAT.toFixed(2)}, s));
          gl_FragColor = vec4(mix(color, light, clamp(foam + rim * .5, 0., 1.)), a * ends * clamp(veil * .30 + foam * .50 + rim * .30, 0., .92));
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, toneMapped: false,
    });
    bent(water, line, false);
    return { skin, body, water };
  });
  useFrame(() => {
    const t = moment(born, lands);
    const a = seats.get(from), b = hit.current ?? seats.get(to);
    if (!g.current || !a || !b) return;
    const [head, body, water] = g.current.children as THREE.Mesh[], { spine: { value: spine }, ups: { value: ups } } = line;
    const big = BIG * ease((t + 0.02) / 0.12) * clamp01(2.6 - (t - HIT) * 2);
    // Back along the way the head has gone, a bone every so many tiles.
    const apart = (GREAT * BIG) / (BONES - 1);
    let back = t, n = 1;
    dragonPath(back, a, b, spine[0]!);
    va.copy(spine[0]!);
    for (let i = 0; i < 700 && n < BONES; i++) {
      back -= 0.0035;
      dragonPath(back, a, b, vb);
      if (vb.distanceToSquared(spine[n - 1]!) >= apart * apart || i === 699) spine[n++]!.copy(vb);
    }
    for (; n < BONES; n++) spine[n]!.copy(spine[n - 1]!).y -= apart;
    // Its back looks up, and where it climbs or falls it keeps the side it had.
    dragonPath(t + 0.01, a, b, va);
    for (let i = 0; i < BONES; i++) {
      const up = ups[i]!, along = vb.subVectors(i ? spine[i - 1]! : va, spine[i]!).normalize();
      up.copy(i ? ups[i - 1]! : UP).lerp(UP, i ? 0.10 : 0);
      up.addScaledVector(along, -up.dot(along));
      if (up.lengthSq() < 1e-4) up.set(1, 0, 0);
      up.normalize();
    }
    head!.position.copy(spine[0]!);
    head!.up.copy(ups[0]!);
    if (va.distanceToSquared(head!.position) > 1e-6) head!.lookAt(va);
    head!.scale.setScalar(Math.max(0.001, big * 1.12));
    line.thick.value = big;
    m.water.uniforms.t!.value = t;
    m.water.uniforms.a!.value = clamp01(2.2 - (t - HIT) * 2);
    body!.visible = water!.visible = big > 0.01;
  });
  const { head, body, water } = greatDragon();
  return (
    <group ref={g}>
      <mesh geometry={head} material={m.skin} raycast={() => null} dispose={null} />
      <mesh geometry={body} material={m.body} frustumCulled={false} raycast={() => null} dispose={null} />
      <mesh geometry={water} material={m.water} frustumCulled={false} renderOrder={2} raycast={() => null} dispose={null} />
    </group>
  );
}

/** Five roofs one over the other, their corners turned to the sky, that end in a point: the pagoda as it stands in the abyss. */
const pagoda = once(() => {
  const at: number[] = [], tone: number[] = [], index: number[] = [];
  /** Four sides around the axis: `rim` 1 burns, 0 is dark; `lift` raises the corners. */
  const skirt = (y0: number, r0: number, k0: number, y1: number, r1: number, k1: number, lift = 0) => {
    const first = at.length / 3, n = 6;
    for (let s = 0; s < 4; s++) for (let j = 0; j <= n; j++) {
      const u = (j / n) * 2 - 1, a = (s * Math.PI) / 2, bend = lift * Math.abs(u) ** 2.6;
      for (const [y, r, k, up] of [[y0, r0, k0, 0], [y1, r1, k1, bend]] as const) {
        const x = u * r;
        at.push(Math.cos(a) * x + Math.sin(a) * r, y + up, -Math.sin(a) * x + Math.cos(a) * r);
        tone.push(k);
      }
      if (j < n) { const q = first + (s * (n + 1) + j) * 2; index.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    }
  };
  // The point of the spire at the origin, then every storey larger than the one below.
  skirt(0, 0.01, 1, 0.55, 0.07, 0.5);
  for (const y of [0.30, 0.42, 0.54]) { skirt(y, 0.05, 1, y + 0.03, 0.13, 1); skirt(y + 0.03, 0.13, 1, y + 0.06, 0.05, 0.4); }
  let y = 0.62;
  for (let i = 0; i < 5; i++) {
    const w = 0.30 + i * 0.17, h = 0.34 + i * 0.03, r = w + 0.36 + i * 0.05;
    // Eaves that burn at their edge, the slope of the roof, the walls with the light of the windows.
    skirt(y, w * 0.55, 0.12, y + 0.16, r, 0.75, 0.22);
    skirt(y + 0.16, r, 1, y + 0.22, r, 1, 0.22);
    skirt(y + 0.22, r, 0.8, y + 0.26, w, 0.1);
    skirt(y + 0.26, w, 0.05, y + 0.26 + h * 0.5, w, 0.62);
    skirt(y + 0.26 + h * 0.5, w, 0.62, y + 0.26 + h, w, 0.05);
    y += 0.26 + h;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
});
/** A pagoda upside down falls from the night, point first, and the ground opens in a whirl that drinks it. */
function Pagoda({ born, lands, to, hit, style }: { born: number; lands: number; to: string; hit: Hit; style: Special }) {
  const tower = useRef<THREE.Mesh>(null), well = useRef<THREE.Mesh>(null), beam = useRef<THREE.Mesh>(null);
  const m = useOwn(() => {
    const colors = () => ({ t: { value: 0 }, a: { value: 1 }, y: { value: 0 }, color: { value: new THREE.Color(style.color) }, light: { value: new THREE.Color(style.light) }, dark: { value: new THREE.Color(style.dark) } });
    return {
      tower: new THREE.ShaderMaterial({
        uniforms: colors(), side: THREE.DoubleSide, transparent: true, toneMapped: false,
        vertexShader: 'attribute float tone; varying float k, h; varying vec3 n, e, o, m; void main(){ k=tone; o=position; m=normal; vec4 w=modelMatrix*vec4(position,1.); h=w.y; vec4 p=viewMatrix*w; n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
        fragmentShader: `uniform float t, a, y; uniform vec3 color, light, dark; varying float k, h; varying vec3 n, e, o, m;
          void main(){
            if (h < y) discard;
            float face = abs(dot(normalize(n), normalize(e)));
            vec3 c = mix(mix(dark*1.6, color*.55, .25+.4*face), color, smoothstep(.2,.7,k));
            // Walls: posts and lit paper windows. Roofs: rows of tiles.
            float along = abs(m.x) > abs(m.z) ? o.z : o.x, wall = 1.-smoothstep(.1,.3,abs(m.y));
            float post = smoothstep(.36,.42,abs(fract(along*3.6)-.5)), bars = smoothstep(.38,.44,abs(fract(along*14.4)-.5));
            c = mix(c, mix(light*.95, dark, max(post, bars*.6)), wall*smoothstep(.22,.42,k)*(1.-smoothstep(.66,.74,k)));
            c = mix(c, dark, (1.-wall)*smoothstep(.2,.45,abs(fract(along*11.)-.5))*.45*(1.-smoothstep(.75,.95,k)));
            c = mix(c, light, smoothstep(.78,1.,k) + pow(1.-face,3.)*.35);
            // Where it goes into the ground it burns white.
            c = mix(light*1.15, c, smoothstep(0., .45, h-y));
            gl_FragColor = vec4(c, a);
            #include <colorspace_fragment>
          }`,
      }),
      well: new THREE.ShaderMaterial({
        uniforms: colors(), transparent: true, depthWrite: false, toneMapped: false,
        vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `uniform float t, a; uniform vec3 color, light, dark; varying vec2 v;
          void main(){
            float r=length(v), q=atan(v.y,v.x);
            float arm = .5+.5*sin(q*5. + log(r+.03)*9. + t*13.);
            vec3 c = mix(dark, color, smoothstep(.45,.95,arm)*smoothstep(.06,.4,r));
            c = mix(c, light, smoothstep(.82,1.,arm)*smoothstep(.2,.6,r)*.8 + smoothstep(.10,.0,abs(r-.86)));
            gl_FragColor = vec4(c, a*smoothstep(1.,.88,r));
            #include <colorspace_fragment>
          }`,
      }),
      beam: new THREE.MeshBasicMaterial({ color: style.light, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
    };
  });
  useFrame(() => {
    const t = moment(born, lands), after = t - HIT, b = hit.current ?? seats.get(to);
    if (!tower.current || !well.current || !beam.current || !b) return;
    const ground = Math.max(0, b.y);
    const fall = clamp01((t - 0.32) / (HIT - 0.32));
    // It hangs a moment over the head, then falls faster and faster; once down it sinks.
    tower.current.visible = t > 0.18 && after < 1.05;
    tower.current.position.set(b.x, ground + (after < 0 ? lerp(7.2, 0, fall ** 2.6) : -ease(after / 0.95) * 4.9), b.z);
    tower.current.rotation.y = t * 1.4 + Math.max(0, after) * 3;
    tower.current.scale.setScalar(1.12 * ease((t - 0.18) / 0.2));
    m.tower.uniforms.y!.value = after < 0 ? -99 : ground + 0.03;
    m.tower.uniforms.a!.value = clamp01((t - 0.18) / 0.12) * clamp01((1.05 - after) / 0.2);
    // A line of light says where it is going to fall.
    beam.current.visible = after < 0 && t > 0.1;
    beam.current.position.set(b.x, ground + 5, b.z);
    beam.current.scale.set(0.05 + 0.05 * Math.sin(t * 60), 10, 0.05);
    m.beam.opacity = 0.55 * fall + 0.15;
    well.current.visible = t > 0.12;
    well.current.position.set(b.x, ground + 0.065, b.z);
    well.current.scale.setScalar(Math.max(0.01, after < 0 ? 1.5 * ease((t - 0.12) / 0.4) : (1.5 + ease(after / 0.25) * 4) * (1 - ease((after - 0.9) / 0.35))));
    m.well.uniforms.t!.value = t;
    m.well.uniforms.a!.value = after < 0 ? 0.6 : 0.95;
  });
  return (
    <>
      <mesh ref={well} geometry={square} material={m.well} rotation-x={-Math.PI / 2} visible={false} raycast={() => null} />
      <mesh ref={tower} geometry={pagoda()} material={m.tower} visible={false} frustumCulled={false} raycast={() => null} />
      <mesh ref={beam} geometry={bead()} material={m.beam} visible={false} raycast={() => null} />
    </>
  );
}

/** A ball of dark will swallows the place, crossed by lightning, then closes. */
function Will({ born, lands, from, hit, style, calm }: { born: number; lands: number; from: string; hit: Hit; style: Special; calm: boolean }) {
  const orb = useRef<THREE.Mesh>(null);
  const m = useOwn(() => ({
    orb: new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, a: { value: 1 }, color: { value: new THREE.Color(style.color) }, light: { value: new THREE.Color(style.light) }, dark: { value: new THREE.Color(style.dark) } },
      vertexShader: 'varying vec3 n, e, o; void main(){ o=position; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
      fragmentShader: `uniform float t, a; uniform vec3 color, light, dark; varying vec3 n, e, o;
        void main(){
          float edge = 1.-abs(dot(normalize(n), normalize(e)));
          float swirl = sin(atan(o.z,o.x)*3.+o.y*7.-t*11.)*sin(o.y*9.+t*8.);
          float rim = pow(edge, 2.2);
          vec3 c = mix(dark, color, clamp(rim*1.3 + smoothstep(.55,1.,swirl)*.6,0.,1.));
          c = mix(c, light, smoothstep(.72,1.,edge));
          gl_FragColor = vec4(c, a*(.86+.14*rim));
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, toneMapped: false,
    }),
  }));
  useFrame(() => {
    const t = moment(born, lands), after = t - HIT;
    const a = seats.get(from);
    if (!orb.current || !a) return;
    const at = hit.current;
    m.orb.uniforms.t!.value = t;
    // Small between the hands, then great around the other one.
    const size = at ? (after < 0.75 ? 0.4 + ease(after / 0.2) * 1.95 + Math.sin(after * 40) * 0.03 : 2.35 * (1 - ease((after - 0.75) / 0.18))) : 0.62 * ease((t - 0.1) / 0.4);
    if (at) orb.current.position.set(at.x, at.y + 1.25, at.z);
    else orb.current.position.set(a.x, a.y + 2.65, a.z);
    orb.current.scale.setScalar(Math.max(0.001, size));
    m.orb.uniforms.a!.value = 1;
  });
  return (
    <>
      <mesh ref={orb} geometry={ball()} material={m.orb} raycast={() => null} />
      <Bolts born={born} lands={lands} from={from} hit={hit} style={style} count={calm ? 1 : 5} flat />
    </>
  );
}

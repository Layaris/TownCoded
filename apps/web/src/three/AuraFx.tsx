import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HEROES, RULES, bend, type Shot } from '@towncoded/shared';
import { acts, clock, energyOf, onFight, seats, shake, steered } from './fights';
import { SPECIALS, type Special } from './fightStyles';
import { PaperSpirit } from './ClassFx';
import { inAnySmoke } from './skills';
import { change, forget } from './changed';
import { crackTexture } from './SpecialFx';
import { NOISE, TAU, beam, bolt, dot, ease, flatRing, haloPaint, paint, pillarMaterial, puffPaint, rock, shard, square, thinRing, useOwn, type Vec } from './fightShapes';
import { auraVoice, energySound, type AuraVoice } from '../auraSfx';
import { aside, hearing } from './walkers';

/** The energy of a duel: the flame of a lit aura, the ball that grows between the hands, the shots in the air. */

const pose = new THREE.Object3D();
const hide = new THREE.Matrix4().makeScale(0, 0, 0);
const none = () => null;
const lerp = THREE.MathUtils.lerp;
/** Stable noise: the same piece always moves the same way. */
const rnd = (i: number, k = 0) => {
  const n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
const loud = (handle: string) => {
  const s = seats.get(handle);
  return handle === steered() ? 1 : s ? hearing(s.x, s.z) * 0.7 : 0;
};

/** A flame drawn on a sheet that turns to the camera: sharp tongues that climb, a light rim, almost empty in the middle. */
const flameMaterial = (color: string, light: string, front: number) =>
  new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, a: { value: 0 }, power: { value: 0 }, front: { value: front }, color: { value: new THREE.Color(color) }, light: { value: new THREE.Color(light) } },
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float t, a, power, front; uniform vec3 color, light; varying vec2 v; ${NOISE}
      void main(){
        float x = (v.x-.5)*2., y = v.y;
        float side = abs(x);
        // Wide at the shoulders, closed at the feet, a point above the head.
        float body = .56*pow(clamp(y*5.5,0.,1.),.55)*pow(1.-y,.62) + .07*(1.-y);
        float tongues = n2(vec2(x*5.2 + 7.*front, y*2.3 - t*4.6))*.62 + n2(vec2(x*11. - 3.*front, y*4.4 - t*7.4))*.38;
        float d = body + (tongues-.52)*(.2+.36*y)*(.8+.4*power) - side*.86;
        float shape = smoothstep(0.,.035,d);
        float rim = shape*(1.-smoothstep(.05,.17,d));
        float inner = smoothstep(.1,.42,d);
        // Long streaks rushing up through it.
        float streak = smoothstep(.62,.9, n2(vec2(x*17., y*1.5 - t*5.2)))*shape*(1.-y);
        float k = front>.5 ? rim*.2 + streak*.42 : shape*(.82-.46*inner) + streak*.25;
        float fade = smoothstep(0.,.05,y)*(1.-smoothstep(.86,1.,y));
        vec3 c = mix(color, light, clamp(smoothstep(.06,.2,d)*(1.-inner*.45) + streak*.8, 0., 1.));
        c = mix(c, vec3(1.), .35*power*smoothstep(.1,.25,d));
        gl_FragColor = vec4(c, clamp(k,0.,1.)*fade*a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });

/** A ball of energy: white inside, coloured at the edge, with something boiling on it. */
const orbMaterial = (color: string, light: string) =>
  new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, a: { value: 1 }, color: { value: new THREE.Color(color) }, light: { value: new THREE.Color(light) } },
    vertexShader: 'varying vec3 n, e, o; void main(){ o=position; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
    fragmentShader: `uniform float t, a; uniform vec3 color, light; varying vec3 n, e, o; ${NOISE}
      void main(){
        float face = abs(dot(normalize(n), normalize(e)));
        float boil = n2(vec2(atan(o.z,o.x)*2.2 + t*3., o.y*4. - t*5.));
        float k = face + (boil-.5)*.4;
        vec3 c = mix(color, light, smoothstep(.34,.7,k));
        c = mix(c, vec3(1.), smoothstep(.68,.95,k));
        gl_FragColor = vec4(c, a*smoothstep(.02,.3,face));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, toneMapped: false,
  });
/** The tail of a shot: light that thins out behind it. */
const tailMaterial = (color: string, light: string) =>
  new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, a: { value: 1 }, color: { value: new THREE.Color(color) }, light: { value: new THREE.Color(light) } },
    vertexShader: 'varying vec2 v; varying vec3 n, e; void main(){ v=uv; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
    fragmentShader: `uniform float t, a; uniform vec3 color, light; varying vec2 v; varying vec3 n, e; ${NOISE}
      void main(){
        float face = abs(dot(normalize(n), normalize(e)));
        float s = n2(vec2(v.x*9., v.y*3. + t*9.));
        float k = pow(1.-v.y,1.3)*smoothstep(.0,.55,face)*(.45+.75*s);
        gl_FragColor = vec4(mix(color, light, face*(1.-v.y)), clamp(k*a,0.,1.));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
const ball = new THREE.SphereGeometry(1, 20, 14);
/** One tile long, from the ball (uv.y 0) backwards. */
const tail = new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => new THREE.Vector2(Math.max(0.001, 0.92 * (1 - (i / 8) ** 1.4)), i / 8)), 14).rotateX(-Math.PI / 2);

/** Small lightning: jagged lines that jump somewhere else many times a second. */
const JAGS = 11;
function lightning(mesh: THREE.InstancedMesh, arcs: number, r: number, low: number, high: number, seed: number, thick = 1) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < arcs; i++) {
    const turn = rnd(i, seed) * TAU, y = lerp(low, high, rnd(i, seed + 3)), bow = 1.1 + rnd(i, seed + 5);
    const at = (j: number, to: THREE.Vector3) => {
      // A wide bend with crooks on it: a jag at every link would be a saw.
      const k = j / 3, first = Math.floor(k), f = k - first, bend = (n: number) => lerp(rnd(i * 9 + first, seed + n), rnd(i * 9 + first + 1, seed + n), f) * 0.72 + rnd(i * 23 + j, seed + n) * 0.28;
      const w = turn + (j / JAGS - 0.5) * bow, far = r * (0.85 + bend(0) * 0.4);
      return to.set(Math.cos(w) * far, y + (bend(1) - 0.5) * r * 0.7, Math.sin(w) * far);
    };
    for (let j = 0; j < JAGS; j++) {
      at(j, a);
      at(j + 1, b);
      pose.position.copy(a);
      b.sub(a);
      const slim = thick * (0.035 + 0.075 * Math.sin((Math.PI * (j + 0.5)) / JAGS));
      pose.scale.set(slim, slim, b.length() * 1.05);
      pose.quaternion.setFromUnitVectors(up, b.normalize());
      pose.updateMatrix();
      mesh.setMatrixAt(i * JAGS + j, pose.matrix);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// The lit aura

const CLOUDS = 14, RISING = 30, STONES = 12, ARCS = 3;
const HIGH = 3.7, WIDE = 3.3;
/** One for each fighter, asleep until it lights up. */
export function Aura({ handle, style, calm }: { handle: string; style: Special; calm: boolean }) {
  const root = useRef<THREE.Group>(null);
  const back = useRef<THREE.Mesh>(null);
  const face = useRef<THREE.Mesh>(null);
  const halo = useRef<THREE.Mesh>(null);
  const ground = useRef<THREE.Group>(null);
  const bits = useRef<THREE.InstancedMesh>(null);
  const stones = useRef<THREE.InstancedMesh>(null);
  const bolts = useRef<THREE.InstancedMesh>(null);
  const orb = useRef<THREE.Group>(null);
  const cracks = useRef<THREE.Group>(null);
  const s = useRef({ k: 0, since: 0, on: false, full: false, voice: null as AuraVoice | null });
  const m = useOwn(() => ({
    back: flameMaterial(style.color, style.light, 0), face: flameMaterial(style.color, style.light, 1), halo: haloPaint(style.color, 0),
    ring: paint(style.light, 0), wide: paint(style.color, 0), bits: paint(style.light), stones: new THREE.MeshLambertMaterial({ color: '#a98f6d', flatShading: true }), bolts: paint(style.light),
    orb: orbMaterial(style.color, style.light), glow: haloPaint(style.color, 0.9), pull: paint(style.light, 0.8),
    crack: paint('#241a16', 0, crackTexture()), heat: paint(style.color, 0, crackTexture()), burst: paint(style.light, 0), rise: pillarMaterial(style.color, style.light), dust: puffPaint('#efe0c4', 0),
  }));
  useEffect(() => () => {
    s.current.voice?.stop();
    forget(handle);
  }, []);
  useFrame(({ camera }, dt) => {
    const seat = seats.get(handle), live = energyOf(handle);
    if (!root.current || !seat || !live) return;
    const act = acts.get(handle);
    const going = live.go;
    const lit = going && act?.m === 'aura';
    const me = s.current;
    const ki = live.ki;
    if (lit && !me.on) {
      Object.assign(me, { since: clock.t, full: ki >= 1 });
      me.voice = auraVoice(loud(handle), aside(seat.x, seat.z));
    } else if (!lit && me.on) {
      me.voice?.stop();
      me.voice = null;
    }
    me.on = lit;
    // Full of energy it changes: the hair (SpiritRig), and the ground that breaks where it stands.
    const { c, began } = change(handle, ki, going, style.color, clock.t, dt);
    if (cracks.current) {
      const g = cracks.current, old = clock.t - c.since;
      if (began) {
        g.position.set(seat.x, Math.max(0, seat.y) + 0.05, seat.z);
        g.rotation.y = rnd(Math.floor(clock.t * 10)) * TAU;
        if (seat.y < 0.6) energySound('burst', loud(handle), aside(seat.x, seat.z));
        if (!calm && handle === steered()) shake.power = Math.max(shake.power, 0.09);
      }
      // It stays on the ground, and closes a moment after it is over or after eight seconds.
      const open = ease(old / 0.18) * Math.max(0, 1 - Math.max(0, old - 7) / 1.4);
      g.visible = old < 8.4 && open > 0.01;
      if (g.visible) {
        const [dark, hot, ring, rise, dust] = g.children as THREE.Mesh[];
        dark!.scale.setScalar(4.2 * open);
        hot!.scale.setScalar(4.0 * open);
        ring!.scale.setScalar(0.4 + ease(old / 0.55) * 4);
        m.crack.opacity = 0.75 * open;
        m.heat.opacity = open * (c.k * (0.55 + 0.25 * Math.sin(clock.t * 9)));
        m.burst.opacity = Math.max(0, 0.95 - old / 0.55);
        // The instant of the change: a column of light goes up and dust runs away along the ground.
        const p = old / 0.9;
        rise!.visible = dust!.visible = p < 1;
        if (p < 1) {
          const wide = 1.05 * ease(old / 0.1) * (1 - ease((old - 0.22) / 0.6)) + 0.001;
          rise!.scale.set(wide, 6.5 * ease(old / 0.16) + 0.001, wide);
          m.rise.uniforms.t!.value = old;
          m.rise.uniforms.a!.value = 0.55 * (1 - ease((old - 0.2) / 0.5));
          m.dust.opacity = 0.7 * (1 - p);
          for (let i = 0; i < CLOUDS; i++) {
            const a = (i / CLOUDS) * TAU + rnd(i) * 0.4, far = 0.5 + ease(p) * (1.5 + rnd(i, 1) * 0.9);
            pose.position.set(Math.cos(a) * far, 0.12 + p * 0.35 * rnd(i, 2), Math.sin(a) * far);
            pose.rotation.set(0, a, 0);
            pose.scale.setScalar((0.35 + rnd(i, 3) * 0.4) * (0.4 + p));
            pose.updateMatrix();
            (dust as THREE.InstancedMesh).setMatrixAt(i, pose.matrix);
          }
          (dust as THREE.InstancedMesh).instanceMatrix.needsUpdate = true;
        }
      }
    }
    if (lit && ki >= 1 && !me.full) {
      me.full = true;
      me.voice?.full();
    }
    me.k += ((lit ? 1 : 0) - me.k) * Math.min(1, dt * (lit ? 13 : 8));
    const k = me.k, t = clock.t, age = t - me.since;
    root.current.position.set(seat.x, seat.y, seat.z);
    const shown = k > 0.02;
    for (const x of [back, face, halo, ground, bits, stones]) if (x.current) x.current.visible = shown;
    // The ball between the hands.
    const thrown = going && act?.m === 'blast' && t - act.at < RULES.fight.blast.windup / 1000 + 0.06 ? (t - act.at) / (RULES.fight.blast.windup / 1000) : 0;
    const held = going && act?.m === 'gather' ? t - act.at : thrown ? 9 : -1;
    if (orb.current) {
      orb.current.visible = held >= 0;
      if (held >= 0) {
        const grown = Math.min(1, held / (RULES.fight.blast.holdMs / 1000));
        const sin = Math.sin(seat.yaw), cos = Math.cos(seat.yaw);
        // From the hip to the front, with the hands.
        const go = ease(thrown * 1.2);
        const x = lerp(-0.52, 0, go), z = lerp(-0.02, 0.85, go);
        orb.current.position.set(x * cos + z * sin, lerp(0.86, 1, go), -x * sin + z * cos);
        const [core, glow, pull] = orb.current.children as THREE.Mesh[];
        const beat = 1 + Math.sin(t * 40) * 0.06 * grown;
        core!.scale.setScalar((0.06 + 0.27 * ease(grown)) * beat);
        glow!.quaternion.copy(camera.quaternion);
        glow!.scale.setScalar((0.6 + 1.7 * grown) * beat);
        m.orb.uniforms.t!.value = t;
        for (let i = 0; i < 14; i++) {
          const p = (t * 2.6 + rnd(i)) % 1, a = rnd(i, 1) * TAU, u = rnd(i, 2) * 2 - 1, r = (1 - p) * 1.25 + 0.15, w = Math.sqrt(1 - u * u);
          pose.position.set(Math.cos(a + p) * w * r, u * r, Math.sin(a + p) * w * r);
          pose.quaternion.identity();
          pose.scale.setScalar(0.75 * Math.sin(Math.PI * p));
          pose.updateMatrix();
          (pull as THREE.InstancedMesh).setMatrixAt(i, pose.matrix);
        }
        (pull as THREE.InstancedMesh).instanceMatrix.needsUpdate = true;
      }
    }
    if (bolts.current) {
      const wild = lit && !calm && ki > 0.68;
      bolts.current.visible = wild;
      if (wild) {
        lightning(bolts.current, ARCS, 0.85, 0.3, 1.8, Math.floor(t * 15), 0.55);
        m.bolts.opacity = rnd(Math.floor(t * 15), 9) > 0.35 ? 0.95 : 0.2;
      }
    }
    if (!shown) return;
    if (lit && !calm && handle === steered()) shake.power = Math.max(shake.power, 0.012 + 0.022 * ki);
    // It opens with a jump taller than itself, then breathes; a full one stands higher.
    const jump = 1 + 0.5 * Math.max(0, 1 - age / 0.32) * (lit ? 1 : 0);
    const breath = 1 + Math.sin(t * 23) * 0.025;
    const tall = HIGH * (0.86 + 0.3 * ki) * (0.45 + 0.55 * k) * jump * breath;
    const wide = WIDE * (0.86 + 0.18 * ki) * (0.6 + 0.4 * k) * (1 + (jump - 1) * 0.5);
    const yaw = Math.atan2(camera.position.x - seat.x, camera.position.z - seat.z);
    for (const [x, off, size] of [[back, -0.55, 1], [face, 0.62, 0.82]] as const) {
      if (!x.current) continue;
      x.current.position.set(Math.sin(yaw) * off, tall * size * 0.5 - 0.16, Math.cos(yaw) * off);
      x.current.rotation.y = yaw;
      x.current.scale.set(wide * size, tall * size, 1);
    }
    for (const x of [m.back, m.face]) {
      x.uniforms.t!.value = t;
      x.uniforms.a!.value = k;
      x.uniforms.power!.value = ki;
    }
    if (halo.current) {
      halo.current.quaternion.copy(camera.quaternion);
      halo.current.position.set(-Math.sin(yaw) * 0.6, 1.15, -Math.cos(yaw) * 0.6);
      halo.current.scale.setScalar((4.6 + ki * 1.6) * breath);
      m.halo.opacity = k * (0.42 + 0.25 * ki);
    }
    if (ground.current) {
      const [one, two, first] = ground.current.children as THREE.Mesh[];
      const p = (t * 1.9) % 1, q = (t * 1.9 + 0.5) % 1;
      one!.scale.setScalar(0.7 + ease(p) * 1.5);
      two!.scale.setScalar(0.7 + ease(q) * 1.5);
      first!.scale.setScalar(0.5 + ease(age / 0.5) * 3.4);
      first!.visible = age < 0.5;
      m.ring.opacity = k * 0.75 * (1 - Math.min(p, q));
      m.wide.opacity = Math.max(0, 0.9 - age / 0.5);
    }
    if (bits.current) {
      const n = calm ? 8 : RISING;
      for (let i = 0; i < RISING; i++) {
        if (i >= n) {
          bits.current.setMatrixAt(i, hide);
          continue;
        }
        const p = (t * (1.1 + rnd(i) * 1.3) + rnd(i, 1)) % 1, a = rnd(i, 2) * TAU + t * 0.6, r = 0.6 + rnd(i, 3) * 0.6 * (1 - p * 0.5);
        pose.position.set(Math.cos(a) * r, 0.05 + p * (2 + rnd(i, 4) * 1.7), Math.sin(a) * r);
        pose.rotation.set(Math.PI / 2, 0, a);
        // Long and thin while they run.
        pose.scale.set(0.5, 0.5, 1.3 + rnd(i, 5) * 2.2).multiplyScalar(k * Math.sin(Math.PI * Math.min(1, p * 1.05)) * (0.7 + ki * 0.5));
        pose.updateMatrix();
        bits.current.setMatrixAt(i, pose.matrix);
      }
      bits.current.instanceMatrix.needsUpdate = true;
    }
    if (stones.current) {
      // Pebbles leave the ground, stay in the air, and fall when it goes out.
      for (let i = 0; i < STONES; i++) {
        const a = (i / STONES) * TAU + rnd(i) * 0.4, r = 0.85 + rnd(i, 1) * 0.75;
        const lift = Math.max(0, Math.min(1, age * 1.3 - rnd(i, 2) * 0.7)) * k;
        pose.position.set(Math.cos(a) * r, 0.05 + lift * (0.35 + rnd(i, 3) * 1.1) + Math.sin(t * 5 + i) * 0.05 * lift, Math.sin(a) * r);
        pose.rotation.set(t * 2 + i, t * 1.4, i);
        pose.scale.setScalar((0.1 + rnd(i, 4) * 0.13) * Math.min(1, lift * 5));
        pose.updateMatrix();
        stones.current.setMatrixAt(i, pose.matrix);
      }
      stones.current.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <>
    <group ref={cracks} visible={false}>
      <mesh geometry={square} material={m.crack} rotation-x={-Math.PI / 2} raycast={none} />
      <mesh geometry={square} material={m.heat} rotation-x={-Math.PI / 2} position-y={0.012} raycast={none} />
      <mesh geometry={flatRing} material={m.burst} position-y={0.03} raycast={none} />
      <mesh geometry={beam} material={m.rise} raycast={none} />
      <instancedMesh args={[dot, m.dust, CLOUDS]} frustumCulled={false} raycast={none} />
    </group>
    <group ref={root}>
      <mesh ref={halo} geometry={square} material={m.halo} visible={false} renderOrder={1} raycast={none} />
      <mesh ref={back} geometry={square} material={m.back} visible={false} renderOrder={2} raycast={none} />
      <mesh ref={face} geometry={square} material={m.face} visible={false} renderOrder={9} raycast={none} />
      <group ref={ground} position-y={0.06} visible={false}>
        <mesh geometry={flatRing} material={m.ring} raycast={none} />
        <mesh geometry={flatRing} material={m.ring} raycast={none} />
        <mesh geometry={flatRing} material={m.wide} raycast={none} />
      </group>
      <instancedMesh ref={bits} args={[shard, m.bits, RISING]} frustumCulled={false} visible={false} raycast={none} />
      <instancedMesh ref={stones} args={[rock, m.stones, STONES]} frustumCulled={false} visible={false} raycast={none} />
      <instancedMesh ref={bolts} args={[bolt, m.bolts, ARCS * JAGS]} frustumCulled={false} visible={false} renderOrder={10} raycast={none} />
      <group ref={orb} visible={false}>
        <mesh geometry={ball} material={m.orb} renderOrder={11} raycast={none} />
        <mesh geometry={square} material={m.glow} renderOrder={10} raycast={none} />
        <instancedMesh args={[shard, m.pull, 14]} frustumCulled={false} raycast={none} />
      </group>
    </group>
    </>
  );
}

// ---------------------------------------------------------------------------
// Shots in the air

interface InAir {
  key: string;
  blow: Shot;
  style: Special;
  born: number;
  x: number;
  z: number;
  dx: number;
  dz: number;
  speed: number;
  /** Who it is flying at. */
  to: string | null;
  /** Who it has gone through already. */
  past?: string[];
}
/** Who is on the way of a shot: down in the pagoda there are many. */
function inLine(e: { x: number; z: number; dx: number; dz: number }, who: readonly { handle: string }[]): string | null {
  let best: string | null = null, least = 0.6;
  for (const { handle } of who) {
    const s = seats.get(handle);
    if (!s) continue;
    const off = Math.abs(Math.atan2((s.x - e.x) * e.dz - (s.z - e.z) * e.dx, (s.x - e.x) * e.dx + (s.z - e.z) * e.dz));
    if (off < least) [best, least] = [handle, off];
  }
  return best;
}
/** Every shot flying now. The page moves them with the sum of the server, towards the spirit it draws. */
export function Shots({ calm, pit = false }: { calm: boolean; pit?: boolean }) {
  const [list, setList] = useState<InAir[]>([]);
  const here = useRef(list);
  here.current = list;
  useEffect(() => onFight(({ who, duel, pit: down, e }) => {
    if (!!down !== pit) return;
    const tag = (id: number) => `${duel?.f.id ?? 0}:${id}`;
    if (e.k === 'shot') {
      const by = who[e.who];
      if (!by) return;
      const from = seats.get(by.handle);
      const back = here.current.some((s) => s.key.startsWith(tag(e.id) + ':'));
      const key = `${tag(e.id)}:${clock.t}`;
      // Drawn from where the hands are drawn: the page may see its own spirit a little ahead of the server.
      const near = !back && from && Math.hypot(from.x - e.x, from.z - e.z) < 2.5;
      const next: InAir = {
        key, blow: e.blow, style: SPECIALS[by.aura ?? ''] ?? SPECIALS.none!, born: clock.t,
        x: near ? from.x + e.dx * 0.6 : e.x, z: near ? from.z + e.dz * 0.6 : e.z, dx: e.dx, dz: e.dz, speed: e.speed, to: pit ? inLine(e, who.filter((w, i) => i < HEROES !== e.who < HEROES)) : who.find((w) => w !== by)?.handle ?? null,
      };
      if (back) energySound('back', loud(by.handle), aside(e.x, e.z));
      setList((l) => [...l.filter((s) => !s.key.startsWith(tag(e.id) + ':')), next].slice(-20));
    } else if (e.k === 'hit' && e.on) {
      // Through this one: now it looks for the next.
      const s = here.current.find((o) => o.key.startsWith(tag(e.shot!) + ':')), hit = who[e.who], at = hit && seats.get(hit.handle);
      if (!s || !at) return;
      s.past = [...(s.past ?? []), hit.handle];
      s.to = inLine({ x: at.x, z: at.z, dx: s.dx, dz: s.dz }, who.filter((w, i) => i < HEROES !== e.by < HEROES && !s.past!.includes(w.handle)));
    } else if (e.k === 'gone' || (e.k === 'hit' && e.shot && e.how !== 'parry' && e.how !== 'dodge')) {
      const id = tag(e.k === 'gone' ? e.id : e.shot!) + ':';
      setList((l) => l.filter((s) => !s.key.startsWith(id)));
    } else if (e.k === 'end') setList((l) => l.filter((s) => !s.key.startsWith(`${duel?.f.id ?? 0}:`)));
  }), []);
  // The one that nobody told the end of.
  useFrame(() => {
    const old = (s: InAir) => clock.t - s.born > (s.blow === 'paper' ? 3.4 : 2.4);
    if (here.current.some(old)) setList((l) => l.filter((s) => !old(s)));
  });
  return <>{list.map((s) => s.blow === 'paper' ? <Paper key={s.key} shot={s} /> : <Flying key={s.key} shot={s} calm={calm} />)}</>;
}

/** Moves a shot by `step` seconds. Whoever is in the smoke is not followed. */
function fly(s: { x: number; z: number; dx: number; dz: number }, shot: InAir, step: number) {
  const to = shot.to ? seats.get(shot.to) : null;
  if (to && !inAnySmoke(to)) [s.dx, s.dz] = bend(s, to, RULES.fight[shot.blow].turn * step);
  s.x += s.dx * shot.speed * step;
  s.z += s.dz * shot.speed * step;
}
function Paper({ shot }: { shot: InAir }) {
  const at = useRef({ x: shot.x, z: shot.z, dx: shot.dx, dz: shot.dz, t: 0 });
  useFrame((_, dt) => {
    fly(at.current, shot, Math.min(dt, 0.1) * clock.scale);
    at.current.t = clock.t - shot.born;
  }, -1);
  return <PaperSpirit at={() => at.current} />;
}

const SPRAY = 12;
function Flying({ shot, calm }: { shot: InAir; calm: boolean }) {
  const big = shot.blow === 'blast';
  const r = big ? 0.56 : 0.2;
  const root = useRef<THREE.Group>(null);
  const turn = useRef<THREE.Group>(null);
  const glow = useRef<THREE.Mesh>(null);
  const spray = useRef<THREE.InstancedMesh>(null);
  const bolts = useRef<THREE.InstancedMesh>(null);
  const wake = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const at = useRef({ x: shot.x, z: shot.z, dx: shot.dx, dz: shot.dz, y: big ? 0.98 : 1.02 });
  const m = useOwn(() => ({
    orb: orbMaterial(shot.style.color, shot.style.light), tail: tailMaterial(shot.style.color, shot.style.light), glow: haloPaint(shot.style.color, 0.85),
    spray: paint(shot.style.light), bolts: paint('#ffffff', 0.9), wake: paint(shot.style.light, 0.5), ring: paint(shot.style.light, 0.9),
  }));
  useFrame(({ camera }, dt) => {
    const s = at.current, t = clock.t - shot.born;
    const step = Math.min(dt, 0.1) * clock.scale;
    fly(s, shot, step);
    if (!root.current || !turn.current) return;
    root.current.position.set(s.x, s.y, s.z);
    turn.current.rotation.y = Math.atan2(s.dx, s.dz);
    const [orb, trail] = turn.current.children as THREE.Mesh[];
    const beat = 1 + Math.sin(t * 46) * 0.07;
    const grow = Math.min(1, 0.45 + t * 9);
    orb!.scale.set(r * beat * grow, r * beat * grow, r * (big ? 1.08 : 1.35) * grow);
    trail!.scale.set(r * 0.98, r * 0.98, (big ? 3.4 : 2.3) * Math.min(1, t * 6 + 0.05));
    m.orb.uniforms.t!.value = m.tail.uniforms.t!.value = clock.t;
    if (glow.current) {
      glow.current.quaternion.copy(camera.quaternion);
      glow.current.scale.setScalar(r * 5.6 * beat);
    }
    if (ring.current) {
      // The air it pushed when it left.
      const p = t / 0.32;
      ring.current.visible = p < 1;
      ring.current.position.set(shot.x - s.x, 0, shot.z - s.z);
      ring.current.rotation.y = Math.atan2(shot.dx, shot.dz);
      ring.current.scale.setScalar(r * (1 + ease(p) * (big ? 3.6 : 3)));
      m.ring.opacity = Math.max(0, 0.9 * (1 - p));
    }
    if (wake.current) {
      wake.current.scale.setScalar(0.8 + ((t * 5) % 1) * 1.1);
      m.wake.opacity = 0.55 * (1 - ((t * 5) % 1));
    }
    if (bolts.current) lightning(bolts.current, 3, r * 1.25, -r * 0.6, r * 0.6, Math.floor(clock.t * 20), 0.7);
    if (spray.current) {
      for (let i = 0; i < SPRAY; i++) {
        const p = (t * (2.2 + rnd(i)) + rnd(i, 1)) % 1, a = rnd(i, 2) * TAU, far = r * (0.7 + p * 1.3);
        const behind = p * Math.min(t * shot.speed, big ? 3.6 : 2.4);
        pose.position.set(-s.dx * behind + Math.cos(a) * far * s.dz, Math.sin(a) * far, -s.dz * behind - Math.cos(a) * far * s.dx);
        pose.rotation.set((rnd(i, 4) - 0.5) * 0.5, Math.atan2(s.dx, s.dz), 0);
        pose.scale.set(1, 1, 2.2).multiplyScalar((big ? 1.15 : 0.6) * (1 - p));
        pose.updateMatrix();
        spray.current.setMatrixAt(i, pose.matrix);
      }
      spray.current.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <group ref={root} position={[shot.x, 1, shot.z]}>
      <group ref={turn}>
        <mesh geometry={ball} material={m.orb} renderOrder={12} raycast={none} />
        <mesh geometry={tail} material={m.tail} renderOrder={11} raycast={none} />
      </group>
      <mesh ref={glow} geometry={square} material={m.glow} renderOrder={10} raycast={none} />
      <mesh ref={ring} geometry={thinRing} material={m.ring} raycast={none} />
      {big && <mesh ref={wake} geometry={flatRing} material={m.wake} position-y={-0.9} raycast={none} />}
      {big && !calm && <instancedMesh ref={bolts} args={[bolt, m.bolts, 3 * JAGS]} frustumCulled={false} renderOrder={13} raycast={none} />}
      {!calm && <instancedMesh ref={spray} args={[shard, m.spray, SPRAY]} frustumCulled={false} raycast={none} />}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Where they end

export const BOOM = 0.85;
/** The big shot bursts: a sphere of light that opens and thins, a ring on the ground, smoke. */
export function Boom({ born, at, size, style }: { born: number; at: Vec; size: number; style: Special }) {
  const g = useRef<THREE.Group>(null);
  const smoke = useRef<THREE.InstancedMesh>(null);
  const m = useOwn(() => ({ in: orbMaterial(style.color, style.light), out: orbMaterial(style.color, style.color), ring: paint(style.light, 0.9), glow: haloPaint(style.color, 0.9), smoke: puffPaint('#f6ead6', 0.8) }));
  const turns = useMemo(() => Array.from({ length: 14 }, (_, i) => [rnd(i, born) * TAU, rnd(i, born + 1)] as const), [born]);
  useFrame(({ camera }) => {
    const t = clock.t - born, p = t / BOOM;
    if (!g.current) return;
    const [a, b, ring, glow] = g.current.children as THREE.Mesh[];
    a!.scale.setScalar(size * (0.4 + ease(t / 0.16) * 0.9));
    b!.scale.setScalar(size * (0.5 + ease(t / 0.34) * 1.45));
    m.in.uniforms.a!.value = Math.max(0, 1 - t / 0.26);
    m.out.uniforms.a!.value = Math.max(0, 0.6 * (1 - t / 0.42));
    m.in.uniforms.t!.value = m.out.uniforms.t!.value = clock.t;
    ring!.scale.setScalar(size * (0.5 + ease(p * 1.3) * 3.2));
    ring!.position.y = -at.y + 0.07;
    m.ring.opacity = Math.max(0, 0.9 - p * 1.4);
    glow!.quaternion.copy(camera.quaternion);
    glow!.scale.setScalar(size * 6.5);
    m.glow.opacity = Math.max(0, 0.95 - t / 0.36);
    m.smoke.opacity = Math.max(0, 0.8 - p * 0.85);
    turns.forEach(([w, u], i) => {
      const far = size * (0.3 + ease(p) * (1 + u * 1.1));
      pose.position.set(Math.cos(w) * far, (u - 0.35) * size + p * 0.9, Math.sin(w) * far);
      pose.rotation.set(w, u * 6, 0);
      pose.scale.setScalar(size * (0.55 + u * 0.5) * (0.4 + ease(p * 2) * 0.7) * (1 - p * 0.65));
      pose.updateMatrix();
      smoke.current?.setMatrixAt(i, pose.matrix);
    });
    if (smoke.current) smoke.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group position={[at.x, at.y, at.z]}>
      <group ref={g}>
        <mesh geometry={ball} material={m.in} renderOrder={12} raycast={none} />
        <mesh geometry={ball} material={m.out} renderOrder={11} raycast={none} />
        <mesh geometry={flatRing} material={m.ring} raycast={none} />
        <mesh geometry={square} material={m.glow} renderOrder={10} raycast={none} />
      </group>
      <instancedMesh ref={smoke} args={[dot, m.smoke, 14]} frustumCulled={false} raycast={none} />
    </group>
  );
}

export const DASH = 0.3;
const LINES = 9;
/** The run-up of a quick blow: lines of speed left behind. */
export function Dash({ born, handle, style }: { born: number; handle: string; style: Special }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const m = useOwn(() => ({ line: paint(style.light, 0.85) }));
  const from = useMemo(() => ({ ...(seats.get(handle) ?? { x: 0, y: 0, z: 0, yaw: 0 }) }), [handle]);
  useFrame(() => {
    const seat = seats.get(handle);
    if (!mesh.current || !seat) return;
    const p = (clock.t - born) / DASH;
    const dx = Math.sin(from.yaw), dz = Math.cos(from.yaw);
    const ran = Math.max(0, (seat.x - from.x) * dx + (seat.z - from.z) * dz);
    m.line.opacity = Math.max(0, 0.85 * (1 - p));
    for (let i = 0; i < LINES; i++) {
      const side = (rnd(i) - 0.5) * 1.1, long = (0.5 + rnd(i, 1)) * (0.4 + ran);
      pose.position.set(from.x + dz * side + dx * ran * rnd(i, 2), seat.y + 0.25 + rnd(i, 3) * 1.4, from.z - dx * side + dz * ran * rnd(i, 2));
      pose.rotation.set(0, from.yaw, 0);
      pose.scale.set(0.25, 0.25, (long / 0.11) * (1 - p * 0.6));
      pose.updateMatrix();
      mesh.current.setMatrixAt(i, pose.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[shard, m.line, LINES]} frustumCulled={false} raycast={none} />;
}

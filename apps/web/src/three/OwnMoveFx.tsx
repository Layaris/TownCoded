import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { seats } from './fights';
import type { Special } from './fightStyles';
import { TAU, ease, flatRing, paint, square, useOwn } from './fightShapes';
import { GO, HIT, moment, type Hit } from './specialTime';
import { glowTexture } from './voxel';

/** The four shapes of the special move made by a player: ray, orb, wave and rain, in any of its colours. */

interface Props { born: number; lands: number; from: string; to: string; hit: Hit; style: Special; calm: boolean }
const none = () => null;
const { lerp } = THREE.MathUtils;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const rnd = (i: number, k = 0) => {
  const n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
const NOISE = `
  float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*45758.5453); }
  float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x), mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x), f.y); }`;
const VERTEX = 'varying vec2 v; varying vec3 n, e, o; void main(){ v=uv; o=position; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }';
const lit = (s: Special, body: string, extra: Partial<THREE.ShaderMaterialParameters> = {}) =>
  new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, a: { value: 1 }, k: { value: 0 }, color: { value: new THREE.Color(s.color) }, light: { value: new THREE.Color(s.light) }, dark: { value: new THREE.Color(s.dark) } },
    vertexShader: VERTEX,
    fragmentShader: `uniform float t, a, k; uniform vec3 color, light, dark; varying vec2 v; varying vec3 n, e, o; ${NOISE}
      void main(){ float face = abs(dot(normalize(n), normalize(e))); ${body}
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, ...extra,
  });

export function OwnMoveFx(p: Props) {
  const { kind } = p.style;
  return kind === 'ray' ? <Ray {...p} /> : kind === 'orb' ? <Orb {...p} /> : kind === 'wave' ? <Crest {...p} /> : kind === 'rain' ? <Rain {...p} /> : null;
}

/** One tile long, towards +z. */
const tube = new THREE.CylinderGeometry(1, 1, 1, 26, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
const ball = new THREE.SphereGeometry(1, 36, 24);
/** Both hands forward: a river of light with a white heart and a cord of light turning around it. */
function Ray({ born, lands, from, to, hit, style, calm }: Props) {
  const beam = useRef<THREE.Group>(null), hands = useRef<THREE.Group>(null), end = useRef<THREE.Mesh>(null);
  const m = useOwn(() => ({
    wide: lit(style, `float s = n2(vec2(v.x*14., o.z*5. - t*16.)); float r = pow(face,1.2)*(.55+.6*s);
      gl_FragColor = vec4(mix(color, light, pow(face,3.)*.6 + s*.2), a*clamp(r,0.,1.));`),
    core: lit(style, `gl_FragColor = vec4(mix(light, vec3(1.), smoothstep(.3,.8,face)), a*smoothstep(0.,.5,face));`),
    coil: lit(style, `float s = fract(v.x*2. + o.z*k*.55 - t*3.2); float line = smoothstep(.0,.06,s)*smoothstep(.26,.12,s); gl_FragColor = vec4(mix(color, light, .75), a*line);`), ball: lit(style, `float b = n2(vec2(atan(o.z,o.x)*2.4+t*4., o.y*4.-t*6.)); float q = face+(b-.5)*.4; vec3 c = mix(color, light, smoothstep(.25,.6,q)); gl_FragColor = vec4(mix(c, vec3(1.), smoothstep(.6,.85,q)), a*smoothstep(.02,.3,face));`),
    glow: paint(style.color, 0.9, glowTexture()), end: paint(style.light, 0.9, glowTexture()),
  }));
  useFrame(({ camera }) => {
    const t = moment(born, lands), after = t - HIT;
    const a = seats.get(from), b = hit.current ?? seats.get(to);
    if (!a || !b || !beam.current || !hands.current || !end.current) return;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z), far = Math.max(0.5, Math.hypot(b.x - a.x, b.z - a.z) - 0.55);
    const x = a.x + Math.sin(yaw) * 0.6, z = a.z + Math.cos(yaw) * 0.6, y = a.y + 1.38;
    const fade = 1 - ease((after - 0.42) / 0.3), beat = 1 + Math.sin(t * 70) * 0.07;
    hands.current.position.set(x, y, z);
    hands.current.visible = fade > 0.01;
    hands.current.children[0]!.scale.setScalar(Math.max(0.001, 0.52 * ease(t / 0.4) * beat * fade));
    hands.current.children[1]!.quaternion.copy(camera.quaternion);
    hands.current.children[1]!.scale.setScalar((1 + 2.4 * ease(t / 0.4)) * fade);
    const go = clamp01((t - GO) / (HIT - GO));
    beam.current.visible = go > 0 && fade > 0.01;
    beam.current.position.set(x, y, z);
    beam.current.rotation.set(Math.atan2(y - (b.y + 1), far), yaw, 0, 'YXZ');
    const long = far * go * go, w = (0.3 + 0.24 * ease(after / 0.1)) * fade * beat;
    const [wide, core, rope] = beam.current.children as THREE.Mesh[];
    wide!.scale.set(w * 1.35, w * 1.35, long);
    core!.scale.set(w * 0.62, w * 0.62, long);
    rope!.scale.set(w * 1.5, w * 1.5, long);
    m.coil.uniforms.k!.value = long;
    rope!.visible = !calm;
    end.current.visible = go > 0.2 && fade > 0.01;
    end.current.position.set(x + Math.sin(yaw) * long, lerp(y, b.y + 1, go), z + Math.cos(yaw) * long);
    end.current.quaternion.copy(camera.quaternion);
    end.current.scale.setScalar((1.6 + 2.6 * ease(after / 0.12)) * fade * beat);
    for (const q of [m.wide, m.core, m.ball, m.coil]) {
      q.uniforms.t!.value = t;
      q.uniforms.a!.value = fade;
    }
  });
  return (
    <>
      <group ref={beam} visible={false}>
        <mesh geometry={tube} material={m.wide} frustumCulled={false} renderOrder={10} raycast={none} />
        <mesh geometry={tube} material={m.core} frustumCulled={false} renderOrder={11} raycast={none} />
        <mesh geometry={tube} material={m.coil} frustumCulled={false} renderOrder={11} raycast={none} />
      </group>
      <group ref={hands}>
        <mesh geometry={ball} material={m.ball} renderOrder={12} raycast={none} />
        <mesh geometry={square} material={m.glow} renderOrder={10} raycast={none} />
      </group>
      <mesh ref={end} geometry={square} material={m.end} visible={false} renderOrder={12} raycast={none} />
    </>
  );
}

/** A small sun gathered over the head, thrown on the other one, where it opens and closes. */
function Orb({ born, lands, from, to, hit, style, calm }: Props) {
  const sun = useRef<THREE.Group>(null), pull = useRef<THREE.InstancedMesh>(null);
  const m = useOwn(() => ({
    ball: lit(style, `float q1 = atan(o.z,o.x); float b = n2(vec2(q1*2.+t*2.4, o.y*3.4-t*4.))*.6 + n2(vec2(q1*5.-t*3., o.y*8.+t*3.))*.4;
      float q = face*.9+(b-.5)*.7; vec3 c = mix(dark, color, smoothstep(.0,.3,q)); c = mix(c, light, smoothstep(.42,.72,q)); c = mix(c, vec3(1.), smoothstep(.74,.95,q));
      c = mix(c, light, pow(1.-face,4.)); gl_FragColor = vec4(c, a);`, { side: THREE.FrontSide }),
    shell: lit(style, `float s = smoothstep(.62,.9,n2(vec2(atan(o.z,o.x)*4.+t*6., o.y*5.+t*3.))); gl_FragColor = vec4(mix(color,light,s), a*(pow(1.-face,2.)*.75 + s*.6*face));`),
    glow: paint(style.color, 0.8, glowTexture()), pull: paint(style.light), ring: paint(style.light, 0.9),
  }));
  const pose = useMemo(() => new THREE.Object3D(), []);
  const count = calm ? 10 : 34;
  useFrame(({ camera }) => {
    const t = moment(born, lands), after = t - HIT;
    const a = seats.get(from), b = hit.current ?? seats.get(to);
    if (!a || !b || !sun.current) return;
    const go = clamp01((t - GO) / (HIT - GO)), k = go * go;
    sun.current.position.set(lerp(a.x, b.x, k), lerp(a.y + 3.1, b.y + 1.1, k) + Math.sin(Math.PI * go) * 0.5, lerp(a.z, b.z, k));
    const r = after < 0 ? 1.05 * ease(t / 0.42) : after < 0.55 ? 1.05 + ease(after / 0.22) * 1.35 + Math.sin(after * 44) * 0.03 : 2.4 * (1 - ease((after - 0.55) / 0.2));
    const [core, shell, glow, ring, ring2] = sun.current.children as THREE.Mesh[];
    core!.scale.setScalar(Math.max(0.001, r));
    shell!.scale.setScalar(Math.max(0.001, r * 1.13));
    shell!.rotation.set(t * 2, t * 3, 0);
    glow!.quaternion.copy(camera.quaternion);
    glow!.scale.setScalar(Math.max(0.001, r * 4.6));
    ring!.scale.setScalar(Math.max(0.001, r * 1.7));
    ring!.rotation.set(0.5, 0, t * 3);
    ring2!.scale.setScalar(Math.max(0.001, r * 1.45));
    ring2!.rotation.set(-0.7, 0, -t * 4);
    for (const q of [m.ball, m.shell]) q.uniforms.t!.value = t;
    if (!pull.current) return;
    // Threads of light from all around run into it while it grows.
    pull.current.visible = t < GO + 0.1;
    if (!pull.current.visible) return;
    for (let i = 0; i < count; i++) {
      const p = (t * 1.9 + rnd(i)) % 1, turn = rnd(i, 1) * TAU + p, up = rnd(i, 2) * 2 - 1, w = Math.sqrt(1 - up * up), d = 0.9 + (1 - p) * 2.6;
      pose.position.set(a.x + Math.cos(turn) * w * d, a.y + 3.1 + up * d, a.z + Math.sin(turn) * w * d);
      pose.lookAt(a.x, a.y + 3.1, a.z);
      pose.scale.set(0.35, 0.35, 5 * (1 - p)).multiplyScalar(Math.sin(Math.PI * p));
      pose.updateMatrix();
      pull.current.setMatrixAt(i, pose.matrix);
    }
    pull.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <group ref={sun}>
        <mesh geometry={ball} material={m.ball} renderOrder={10} raycast={none} />
        <mesh geometry={ball} material={m.shell} renderOrder={11} raycast={none} />
        <mesh geometry={square} material={m.glow} renderOrder={9} raycast={none} />
        <mesh geometry={hoop} material={m.ring} renderOrder={11} raycast={none} />
        <mesh geometry={hoop} material={m.ring} renderOrder={11} raycast={none} />
      </group>
      <instancedMesh ref={pull} args={[needle, m.pull, count]} frustumCulled={false} raycast={none} />
    </>
  );
}
const hoop = new THREE.TorusGeometry(1, 0.018, 6, 60).rotateX(Math.PI / 2);
const needle = new THREE.BoxGeometry(0.1, 0.1, 0.1);

/** The great wave: a wall bent forward, with claws of foam on its edge, as in the old prints. */
const wall = (() => {
  const wide = 34, high = 22, at: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= high; j++) for (let i = 0; i <= wide; i++) {
    const u = i / wide, w = j / high, x = (u - 0.5) * 2;
    // Up, then curling over: an arc that closes at the top. Lower at the sides, that stay behind.
    const tall = 1 - 0.55 * Math.abs(x) ** 2.2, bend = w ** 1.5 * 2.5;
    at.push(x * 2.7, Math.sin(Math.min(bend, 2.1)) * 1.28 * tall * (0.55 + 0.45 * w) + w * 0.9 * tall, (1 - Math.cos(bend)) * 0.62 * tall - x * x * 0.9 - (1 - w) * 0.5);
    uv.push(u, w);
  }
  for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) {
    const q = j * (wide + 1) + i;
    index.push(q, q + 1, q + wide + 1, q + 1, q + wide + 2, q + wide + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
})();
const drop = new THREE.IcosahedronGeometry(0.12, 1);
function Crest({ born, lands, from, to, hit, style, calm }: Props) {
  const wave = useRef<THREE.Mesh>(null), spray = useRef<THREE.InstancedMesh>(null), pool = useRef<THREE.Group>(null);
  const m = useOwn(() => ({
    wave: lit(style, `
      float line = .5+.5*sin(v.y*26. + sin(v.x*9.)*1.6 - t*9. + n2(vec2(v.x*8., v.y*3.))*4.);
      vec3 c = mix(dark, color, smoothstep(.0,.65,v.y+.25*line)); c = mix(c, light, smoothstep(.86,.97,line)*.55);
      float claw = v.y + (n2(vec2(v.x*22., t*2.))-.5)*.22 + (n2(vec2(v.x*52., t*3.))-.5)*.12;
      c = mix(c, mix(light, vec3(1.), .5), smoothstep(.76,.82,claw));
      float edge = 1.-smoothstep(.93,.99,claw);
      gl_FragColor = vec4(c, a*edge*smoothstep(0.,.08,v.y)*smoothstep(0.,.06,v.x)*smoothstep(1.,.94,v.x));`, { depthWrite: true }),
    drops: paint(style.light), ring: paint(style.color, 0.9), glow: paint(style.color, 0.6, glowTexture()),
  }));
  const pose = useMemo(() => new THREE.Object3D(), []);
  const count = calm ? 24 : 90;
  useFrame(() => {
    const t = moment(born, lands), after = t - HIT;
    const a = seats.get(from), b = hit.current ?? seats.get(to);
    if (!a || !b || !wave.current || !spray.current || !pool.current) return;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z), sin = Math.sin(yaw), cos = Math.cos(yaw), far = Math.hypot(b.x - a.x, b.z - a.z);
    const go = clamp01((t - GO) / (HIT - GO)), low = Math.max(0, Math.min(a.y, b.y));
    // It rises behind the caster, passes over and breaks a little beyond the other one.
    const d = -1.1 + (far + 1.1) * go ** 1.5 + Math.max(0, after) * 3.2, up = ease((t - 0.12) / 0.3) * (1 - ease((after - 0.22) / 0.42));
    wave.current.visible = up > 0.01;
    wave.current.position.set(a.x + sin * d, low - 0.05, a.z + cos * d);
    wave.current.rotation.y = yaw;
    wave.current.scale.set(0.8 + 0.4 * up + go * 0.2, Math.max(0.01, up * 1.55), 1.25 + go * 0.35);
    m.wave.uniforms.t!.value = t;
    m.wave.uniforms.a!.value = clamp01(up * 1.6);
    for (let i = 0; i < count; i++) {
      if (after < 0) {
        const p = (t * 2.4 + rnd(i)) % 1, x = (rnd(i, 1) - 0.5) * 4.4;
        const z = d + 0.9 + p * 0.7;
        pose.position.set(a.x + sin * z + cos * x, low + (2.7 - Math.abs(x) * 0.35 + p * 0.6 - p * p * 1.9) * up, a.z + cos * z - sin * x);
        pose.scale.setScalar(up * (0.4 + rnd(i, 2)) * Math.sin(Math.PI * p));
      } else {
        const turn = rnd(i, 3) * TAU, v = 1 + rnd(i, 4) * 4.2, r = 0.3 + v * ((1 - Math.exp(-2.4 * after)) / 2.4);
        pose.position.set(b.x + Math.cos(turn) * r, Math.max(0.05, 0.3 + (3 + rnd(i, 5) * 6) * after - 9 * after * after), b.z + Math.sin(turn) * r);
        pose.scale.setScalar((0.6 + rnd(i, 2) * 1.3) * Math.max(0.01, 1 - after));
      }
      pose.updateMatrix();
      spray.current.setMatrixAt(i, pose.matrix);
    }
    spray.current.instanceMatrix.needsUpdate = true;
    pool.current.visible = after >= 0;
    pool.current.position.set(b.x, Math.max(0, b.y) + 0.09, b.z);
    pool.current.children.forEach((r, i) => r.scale.setScalar(0.3 + ease((after - i * 0.12) / 0.8) * (3.4 + i)));
    m.ring.opacity = clamp01(1 - after / 0.9);
  });
  return (
    <>
      <mesh ref={wave} geometry={wall} material={m.wave} visible={false} frustumCulled={false} renderOrder={8} raycast={none} />
      <instancedMesh ref={spray} args={[drop, m.drops, count]} frustumCulled={false} renderOrder={9} raycast={none} />
      <group ref={pool} visible={false}>{[0, 1, 2].map((i) => <mesh key={i} geometry={flatRing} material={m.ring} raycast={none} />)}</group>
    </>
  );
}

/** A long drop of light, point down, its tail in the sky. */
const spear = new THREE.LatheGeometry([[0.001, 0], [0.09, 0.42], [0.05, 1.1], [0.001, 3.2]].map(([x, y]) => new THREE.Vector2(x, y)), 8);
/** The sky opens over the other one and lets the blades of light fall. */
function Rain({ born, lands, from, to, hit, style, calm }: Props) {
  const sky = useRef<THREE.Group>(null), blades = useRef<THREE.InstancedMesh>(null), marks = useRef<THREE.InstancedMesh>(null);
  const m = useOwn(() => ({
    sky: lit(style, `vec2 q = v*2.-1.; float r = length(q), w = atan(q.y,q.x); float arm = .5+.5*sin(w*4.+log(r+.04)*8.-t*8.); float s = n2(q*6.+t)*.5+arm*.7;
      vec3 c = mix(dark, color, smoothstep(.35,.9,s)); c = mix(c, light, smoothstep(.95,1.15,s)+smoothstep(.12,.0,abs(r-.84))*.8+smoothstep(.3,.0,r));
      gl_FragColor = vec4(c, a*smoothstep(1.,.8,r));`),
    blade: lit(style, `gl_FragColor = vec4(mix(color, mix(light, vec3(1.), .5), smoothstep(.72,1.,face)), a);`, { vertexShader: VERTEX.replace('modelViewMatrix*vec4(position,1.)', 'modelViewMatrix*instanceMatrix*vec4(position,1.)').replace('normalMatrix*normal', 'normalMatrix*mat3(instanceMatrix)*normal') }),
    mark: paint(style.light, 0.95),
  }));
  const pose = useMemo(() => new THREE.Object3D(), []);
  const count = calm ? 12 : 44, HIGH = 6.6;
  useFrame(() => {
    const t = moment(born, lands), after = t - HIT;
    const a = seats.get(from), b = hit.current ?? seats.get(to);
    if (!a || !b || !sky.current || !blades.current || !marks.current) return;
    const open = ease((t - 0.15) / 0.35) * (1 - ease((after - 0.75) / 0.35)), ground = Math.max(0, b.y);
    sky.current.position.set(b.x, ground + HIGH, b.z);
    sky.current.scale.setScalar(Math.max(0.001, open * 6.4));
    m.sky.uniforms.t!.value = t;
    m.sky.uniforms.a!.value = open;
    for (let i = 0; i < count; i++) {
      // The first ones land with the blow, the others follow for half a second, wider and wider.
      const lands = i < 5 ? 0 : (i / count) * 0.62, at = after - lands, turn = rnd(i, 1) * TAU, r = Math.sqrt(rnd(i, 2)) * (i < 5 ? 0.45 : 1.9);
      const x = b.x + Math.cos(turn) * r, z = b.z + Math.sin(turn) * r;
      const fall = clamp01((at + 0.16) / 0.16), stuck = clamp01(1 - (at - 0.12) / 0.25);
      pose.position.set(x, ground + (1 - fall) * HIGH, z);
      pose.rotation.set((rnd(i, 3) - 0.5) * 0.3, 0, (rnd(i, 4) - 0.5) * 0.3);
      pose.scale.set(1, 1, 1).multiplyScalar(at > -0.16 && stuck > 0 ? 0.75 + rnd(i, 5) * 0.6 : 0.0001);
      if (at > 0) pose.scale.y *= stuck;
      pose.updateMatrix();
      blades.current.setMatrixAt(i, pose.matrix);
      pose.position.set(x, ground + 0.1, z);
      pose.rotation.set(0, 0, 0);
      pose.scale.setScalar(at > 0 && at < 0.3 ? ease(at / 0.3) * 0.85 : 0.0001);
      pose.updateMatrix();
      marks.current.setMatrixAt(i, pose.matrix);
    }
    blades.current.instanceMatrix.needsUpdate = marks.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <group ref={sky}><mesh geometry={square} material={m.sky} rotation-x={Math.PI / 2} raycast={none} /></group>
      <instancedMesh ref={blades} args={[spear, m.blade, count]} frustumCulled={false} renderOrder={10} raycast={none} />
      <instancedMesh ref={marks} args={[flatRing, m.mark, count]} frustumCulled={false} raycast={none} />
    </>
  );
}

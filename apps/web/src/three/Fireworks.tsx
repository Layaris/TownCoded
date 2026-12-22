import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/** Pairs of colours: the shell opens in the first and dies in the second. */
const PAIRS: readonly (readonly [string, string])[] = [
  ['#ff2f5e', '#ffb84a'], ['#ffa21f', '#ff3d2e'], ['#1fdc9a', '#c8ff7a'], ['#2f8fff', '#b27bff'], ['#9a4dff', '#ff5fbf'], ['#ffd98a', '#ff4f3a'],
];
const WILLOW = ['#ffc158', '#d0601c'] as const;
const SPARKS = 110;
/** Seconds of the climb before a shell opens, and of its life after. */
const CLIMB = 0.85, LIFE = 2.7;

const vertex = /* glsl */ `
attribute vec3 heading; attribute vec4 spark;
uniform vec4 shell[SHELLS]; uniform vec4 manner[SHELLS]; uniform vec3 opens[SHELLS]; uniform vec3 dies[SHELLS];
uniform float spread;
varying vec2 vAcross; varying vec3 vTint; varying float vShine; varying float vFlash;
// Where a spark is after some seconds: thrown hard, stopped by the air, then pulled down.
vec3 flight(vec3 v, float t, float air, float fall) { return v * (1. - exp(-air * t)) / air - vec3(0., fall * t * t, 0.); }
void main() {
  int s = int(spark.x + .5);
  vec4 here = shell[s], how = manner[s];
  float age = here.w - ${CLIMB.toFixed(2)}, kind = how.x, luck = spark.y, chance = spark.z, order = spark.w;
  vec3 head, tail; float wide = .085;
  vShine = 0.; vFlash = 0.; vTint = opens[s];
  if (here.w < 0. || age > ${LIFE.toFixed(2)}) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (age < 0.) {
    // The shell climbs: a bright head with a few embers behind.
    if (order > 9.5) { gl_Position = vec4(2., 2., 2., 1.); return; }
    float up = 1. + age / ${CLIMB.toFixed(2)}, high = 1. - (1. - up) * (1. - up), late = order * .02;
    float before = max(0., up - late - .1), low = 1. - (1. - before) * (1. - before);
    vec3 sway = vec3(sin(up * 9. + luck * 6.), 0., cos(up * 8. + luck * 6.)) * .05 * order * .3;
    head = here.xyz - vec3(0., 9. * (1. - high) * spread + order * .05, 0.) + sway;
    tail = here.xyz - vec3(0., 9. * (1. - low) * spread + order * .05, 0.) + sway;
    vTint = vec3(1., .82, .5);
    wide = .05; vShine = (order < .5 ? .6 : .25) * smoothstep(0., .15, up) * (1. - smoothstep(.85, 1., up) * .8);
  } else if (order < .5) {
    head = tail = here.xyz;
    vFlash = 1.; vShine = .75 * exp(-age * 7.);
    wide = 3.4 * spread;
  } else {
    vec3 way = heading;
    float speed = 9.5, air = 2.1, fall = .5, trail = .26, end = 1.55 + .5 * luck;
    float inner = step(order, ${(SPARKS * 0.32).toFixed(1)});
    if (kind > .5 && kind < 1.5) { speed = 7.4; air = 1.25; fall = .85; trail = .6; end = 2.1 + .55 * luck; wide = .06; }          // willow
    else if (kind > 1.5 && kind < 2.5) {                                                                                              // ring with a heart
      float a = order * 2.399963, c = cos(how.y), q = sin(how.y);
      way = mix(vec3(cos(a), sin(a) * q, sin(a) * c), heading, inner);
      speed = mix(9.8, 3.4, inner); vTint = mix(opens[s], dies[s], inner);
    } else if (kind > 2.5) { speed = mix(10.4, 5.2, inner); vTint = mix(opens[s], dies[s], inner); }                                   // two spheres
    speed *= (.9 + .14 * chance) * spread;
    head = here.xyz + flight(way * speed, age, air, fall * spread);
    tail = here.xyz + flight(way * speed, max(0., age - trail - age * .06), air, fall * spread);
    float life = age / end;
    if (kind < 1.5) vTint = mix(opens[s], dies[s], smoothstep(.3, .85, life));
    vTint = mix(vec3(1., .97, .88), vTint, smoothstep(0., .12, life));
    // The last sparks crackle.
    float crackle = mix(1., .35 + 1.3 * step(.45, fract(sin(floor(age * 22.) * 12.9898 + order * 78.233) * 43758.5453)), smoothstep(.5, .8, life));
    vShine = (1. - smoothstep(.55, 1., life)) * crackle;
  }
  vec4 a = viewMatrix * vec4(head, 1.), b = viewMatrix * vec4(tail, 1.);
  vec2 along = a.xy - b.xy; float len = length(along);
  along = len > .001 ? along / len : vec2(0., 1.);
  wide = max(wide * mix(spread, 1., vFlash), -a.z * .0021);
  vAcross = vec2(position.x, position.y * 2. - 1.);
  vec4 at = mix(b, a, position.y);
  at.xy += (vec2(-along.y, along.x) * position.x + along * vAcross.y) * wide;
  gl_Position = projectionMatrix * at;
}`;
const fragment = /* glsl */ `
uniform float day;
varying vec2 vAcross; varying vec3 vTint; varying float vShine; varying float vFlash;
void main() {
  float side = 1. - vAcross.x * vAcross.x, along = vAcross.y * .5 + .5;
  float ribbon = side * side * along * along * smoothstep(1., .82, along), glow = pow(max(0., 1. - length(vAcross)), 2.2);
  float a = mix(ribbon, glow, vFlash) * vShine;
  if (a < .004) discard;
  // White-hot in the middle of the head.
  vec3 tint = mix(vTint, vec3(1.), (1. - vFlash) * (1. - day * .7) * .4 * smoothstep(.6, 1., side * along));
  gl_FragColor = vec4(tint, min(1., a * mix(1.7, 2.2, day)));
  #include <colorspace_fragment>
}`;

const fibre = new THREE.Vector3();
function sparks(shells: number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry(), many = shells * SPARKS;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const heading = new Float32Array(many * 3), spark = new Float32Array(many * 4);
  for (let s = 0, k = 0; s < shells; s++) for (let i = 0; i < SPARKS; i++, k++) {
    // Even on the sphere, a little disturbed: a shell is made by hand. The order is shuffled, or the inner ones would be a cap.
    const n = (i * 47) % SPARKS, y = 1 - (2 * (n + .5)) / SPARKS, a = n * 2.399963, r = Math.sqrt(1 - y * y);
    fibre.set(Math.cos(a) * r, y, Math.sin(a) * r).addScaledVector(new THREE.Vector3().randomDirection(), .1).normalize().toArray(heading, k * 3);
    spark.set([s, Math.random(), Math.random(), i], k * 4);
  }
  g.setAttribute('heading', new THREE.InstancedBufferAttribute(heading, 3));
  g.setAttribute('spark', new THREE.InstancedBufferAttribute(spark, 4));
  g.instanceCount = many;
  return g;
}

/**
 * A show of fireworks: shells climb, open as spheres, willows, rings or double spheres, crackle and fall. All in one draw call, moved
 * by the graphics card: here we only decide where and when a shell starts. Additive light vanishes on a bright sky, so by day the
 * sparks are painted.
 */
export function FireworkShow({ shells, place, spread = 1, night, until = Infinity }: {
  shells: number; place: (out: THREE.Vector4) => void; spread?: number; night: number; until?: number;
}) {
  const mesh = useRef<THREE.Mesh>(null), dark = night > .5;
  const geometry = useMemo(() => sparks(shells), [shells]);
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: vertex, fragmentShader: fragment, defines: { SHELLS: shells }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      shell: { value: Array.from({ length: shells }, () => new THREE.Vector4(0, 0, 0, -1)) },
      manner: { value: Array.from({ length: shells }, () => new THREE.Vector4()) },
      opens: { value: Array.from({ length: shells }, () => new THREE.Color()) },
      dies: { value: Array.from({ length: shells }, () => new THREE.Color()) },
      spread: { value: spread }, day: { value: 0 },
    },
  }), [shells, spread]);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  material.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
  material.uniforms.day!.value = dark ? 0 : 1;
  /** Seconds each shell still waits on the ground. */
  const wait = useRef<number[]>([]);
  useFrame((_, raw) => {
    const dt = Math.min(raw, .1), { shell, manner, opens, dies } = material.uniforms as Record<string, THREE.IUniform>;
    let seen = false;
    for (let s = 0; s < shells; s++) {
      const now = shell!.value[s] as THREE.Vector4;
      if (now.w >= 0) {
        now.w += dt;
        if (now.w > CLIMB + LIFE) { now.w = -1; wait.current[s] = Math.random() * .7; }
      } else if ((wait.current[s] = (wait.current[s] ?? s * .55) - dt) <= 0 && Date.now() < until) {
        place(now);
        now.w = 0;
        const kind = Math.floor(Math.random() * 4), pair = kind === 1 ? WILLOW : PAIRS[Math.floor(Math.random() * PAIRS.length)]!;
        (manner!.value[s] as THREE.Vector4).set(kind, .35 + Math.random() * 2.2, 0, 0);
        (opens!.value[s] as THREE.Color).set(pair[0]);
        (dies!.value[s] as THREE.Color).set(pair[1]);
      }
      seen ||= now.w >= 0;
    }
    if (mesh.current) mesh.current.visible = seen;
  });
  return <mesh ref={mesh} name="Fireworks" geometry={geometry} material={material} frustumCulled={false} raycast={() => {}} />;
}

/** Fireworks over a spot for a celebration, launched again until `until`. */
export function Fireworks({ at, until, night }: { at: THREE.Vector3; until: number; night: number }) {
  const place = useMemo(() => (out: THREE.Vector4) => void out.set(at.x + (Math.random() - .5) * 4, at.y + 6.5 + Math.random() * 3, at.z + (Math.random() - .5) * 4, 0), [at]);
  return <FireworkShow shells={3} place={place} spread={.62} night={night} until={until} />;
}

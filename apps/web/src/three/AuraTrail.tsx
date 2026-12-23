import { onStage } from './onStage';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { CustomBlending, DoubleSide, Object3D, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, type Group, type InstancedMesh, type Mesh } from 'three';
import { useReducedMotion } from './useReducedMotion';
import { EnergyAura, NOISE } from './EnergyAura';
import { paintMaterial } from './painted';
import { ribbonTrails, trailCounts, trailDragon, trailMotif, trailRibbon, type TrailId } from './SpiritTrailDesigns';

const goldenAngle = Math.PI * (3 - Math.sqrt(5));

function TrailMotif({ id, still, preview, walking }: {
  id: TrailId; still: boolean; preview: boolean; walking: RefObject<boolean>;
}) {
  const instances = useRef<InstancedMesh>(null);
  const pose = useMemo(() => new Object3D(), []);
  const count = trailCounts[id];
  useFrame(state => {
    const {clock}=state;
    const mesh = instances.current;
    if(mesh && !preview && !onStage(state,mesh,3.5)) return;
    if (!mesh || (!preview && !walking.current)) return;
    const time = still ? 1.4 : clock.elapsedTime;
    const leaves = id === 'trail_leaves';
    for (let i = 0; i < count; i++) {
      const age = ((i + .5) / count + time * (leaves ? .55 : .8)) % 1;
      const own = goldenAngle * i, wave = Math.sin(own + age * 2.4);
      // Leaves are lifted by the steps, turn over and come down; sparks jump and go out.
      const up = leaves ? .10 + (.22 + (i % 5) * .11) * Math.sin(Math.PI * Math.min(1, age * 1.25)) ** .8 : .16 + (i % 6) * .13 + .18 * Math.sin(age * Math.PI);
      pose.position.set(wave * (.14 + .34 * age) + (preview ? .56 + age * .25 : 0), up, -.35 - age * 1.7);
      if (leaves) pose.rotation.set(Math.sin(own * 3 + time * 1.9) * .9 + .3, own + time * .9, Math.cos(own * 2 + time * 1.5) * .7);
      else pose.rotation.set(Math.sin(own) * .3, Math.sin(own * 2 + time * 2.2) * .8, own + time * .8);
      const blink = leaves ? 1 : .55 + .45 * Math.sin(time * 7 + own * 5);
      pose.scale.setScalar((.18 + .82 * Math.sin(Math.PI * age) ** .5) * (i % 3 ? .92 : 1.3) * blink * (leaves ? .95 : 1.35));
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={instances} args={[trailMotif(id), paintMaterial(DoubleSide), count]} dispose={null} frustumCulled={false} raycast={() => null} />;
}

/** A ribbon that waves behind: a stroke of a brush on the ground, or a river of stars in the air. */
const ribbonVertex = `
  uniform float t, kind, aside; varying vec2 v; varying float lift;
  void main() {
    v = vec2(position.x, position.y);
    float s = position.y, far = -.30 - s*1.95;
    float bend = (.10+.20*s)*sin(s*5.2 - t*2.6);
    vec3 q;
    if (kind < 1.5) q = vec3(bend + position.x*(.155 + .05*sin(s*9.-t)), .042 + .004*position.x, far);
    else {
      float roll = .9*sin(s*3.4 - t*1.1) + .75;
      q = vec3(bend*1.1 + position.x*cos(roll)*.24, .42 + .30*s + .10*sin(s*6.-t*2.1) + position.x*sin(roll)*.24, far);
    }
    q.x += aside*(1.+.4*s);
    lift = q.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.);
  }`;
const ribbonFragment = `
  uniform float t, kind; varying vec2 v; varying float lift;
  ${NOISE}
  void main() {
    float x = v.x, s = v.y; vec4 c;
    float run = s*8. + t*2.2;
    if (kind < 1.5) {
      // Ink: full at the start of the stroke, then the hairs of the brush part and the paper shows; drops on the sides.
      float hair = n2(vec2(x*17., run*.35))*.65 + n2(vec2(x*41., run*.55))*.35;
      float edge = .74 + .20*(n2(vec2(run*1.1, sign(x)*3.))-.5) - .30*pow(s, 1.6);
      float body = smoothstep(edge, edge-.06, abs(x));
      float dry = smoothstep(.10+.72*s, .24+.72*s, hair + .16);
      float k = body*dry;
      vec2 g = vec2(x*2.6, run*1.0); vec2 id = floor(g); vec2 f = fract(g)-.5 - (vec2(h1(id), h1(id+7.))-.5)*.5;
      float drop = smoothstep(.17*h1(id+3.)+.02, .0, length(f)-.05)*step(.55, h1(id+11.))*smoothstep(.5, .75, abs(x));
      k = max(k, drop*(1.-s))*smoothstep(0., .05, s)*smoothstep(1., .86, s);
      float wet = smoothstep(.55, .0, s)*pow(n2(vec2(x*6., run*.8)), 3.)*.7;
      vec3 col = mix(vec3(.018,.018,.035), vec3(.05,.045,.12), s) + wet*vec3(.16,.18,.30);
      c = vec4(col, k*(.97-.15*s));
    } else {
      // A river of stars: a mist of two colours, thin threads, stars that twinkle.
      float mist = n2(vec2(x*2.2 + sin(run*.5), run*.55))*.6 + n2(vec2(x*5., run*1.2))*.4;
      float side = pow(1.-x*x, 1.5), ends = smoothstep(0., .10, s)*pow(1.-s, .8);
      vec3 col = mix(vec3(.25,.20,.95), vec3(.95,.42,.95), smoothstep(.35, .70, n2(vec2(x*1.6+4., run*.4))));
      col = mix(col, vec3(.55,.92,1.), smoothstep(.55,.8,mist)*.8);
      float k = side*ends*(.42 + .75*smoothstep(.25,.70,mist));
      float thread = smoothstep(.05, .0, abs(x - .55*sin(run*.8)))+smoothstep(.05, .0, abs(x + .5*sin(run*.7+1.)));
      k += thread*.5*ends*side; col += thread*.35;
      vec2 g = vec2(x*4.5, run*1.7); vec2 id = floor(g); vec2 f = fract(g)-.5 - (vec2(h1(id), h1(id+5.))-.5)*.5;
      vec2 a = abs(f)*2.2; float star = clamp((1. - pow(a.x, .5) - pow(a.y, .5))*4., 0., 1.) + smoothstep(.12, .0, length(f))*.9;
      star *= step(.42, h1(id+2.))*(.55+.45*sin(t*6.+h1(id)*40.))*ends;
      col = mix(col, vec3(1.,.98,.86), clamp(star, 0., 1.)); k = clamp(k + star, 0., 1.);
      c = vec4(col, k*.92);
    }
    if (c.a < .01) discard;
    gl_FragColor = c;
    #include <colorspace_fragment>
    gl_FragColor.rgb *= c.a;
  }`;
function Ribbon({ kind, still, preview, walking }: { kind: number; still: boolean; preview: boolean; walking: RefObject<boolean> }) {
  const mesh = useRef<Mesh>(null);
  const material = useMemo(() => new ShaderMaterial({
    uniforms: { t: { value: 1.4 }, kind: { value: kind }, aside: { value: preview ? 0.42 : 0 } }, vertexShader: ribbonVertex, fragmentShader: ribbonFragment,
    side: DoubleSide, transparent: true, depthWrite: false, toneMapped: false, forceSinglePass: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  }), [kind, preview]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame((state) => {
    if (!mesh.current || (!preview && (!walking.current || !onStage(state, mesh.current, 3.5)))) return;
    material.uniforms.t!.value = still ? 1.4 : state.clock.elapsedTime;
  });
  return <mesh ref={mesh} geometry={trailRibbon()} material={material} renderOrder={1} dispose={null} raycast={() => null} />;
}

const dragonVertex = `
  uniform float time, bend;
  attribute vec3 color;
  varying vec3 tint, eyeNormal;
  void main() {
    float u = -position.z;
    vec3 p = position + bend * vec3(
      .205 * (sin(time - u * 3.52) - sin(time)),
      .10 * (cos(time - u * 2.5) - cos(time)),
      0.
    );
    tint = color;
    eyeNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }
`;
const dragonFragment = `
  varying vec3 tint, eyeNormal;
  void main() {
    vec3 n = normalize(eyeNormal) * (gl_FrontFacing ? 1. : -1.);
    float light = dot(n, normalize(vec3(-.35,.72,.55))) * .35 + .85;
    float pearly = pow(1. - abs(n.z), 2.) * .18;
    gl_FragColor = vec4(tint * light + vec3(.22,.37,.4) * pearly, 1.);
    #include <colorspace_fragment>
  }
`;

export function SkyDragon({ preview, still, walking }: { preview: boolean; still: boolean; walking: RefObject<boolean> }) {
  const dragon = useRef<Group>(null);
  const head = useRef<Group>(null);
  const models = trailDragon();
  const [material, stiff] = useMemo(() => [1, 0].map((bend) => new ShaderMaterial({
    uniforms: { time: { value: 1.4 }, bend: { value: bend } },
    vertexShader: dragonVertex,
    fragmentShader: dragonFragment,
    side: DoubleSide,
    toneMapped: false,
  })) as [ShaderMaterial, ShaderMaterial], []);
  useEffect(() => () => [material, stiff].forEach((m) => m.dispose()), [material, stiff]);
  useFrame(state => {
    const {clock}=state;
    if(dragon.current && !preview && !onStage(state,dragon.current,3.5))return;
    if (!dragon.current || (!preview && !walking.current)) return;
    const time = still ? 1.4 : clock.elapsedTime * 3.1;
    material.uniforms.time!.value = time;
    dragon.current.position.set((preview ? .72 : 0) + .205 * Math.sin(time), .44 + .10 * Math.cos(time), -.66);
    dragon.current.rotation.y = preview ? .48 : 0;
    if (head.current) {
      head.current.rotation.y = -.43 * Math.cos(time);
      head.current.rotation.x = .18 * Math.sin(time);
    }
  });
  return (
    <group ref={dragon} name="sky-dragon">
      <mesh geometry={models.body} material={material} dispose={null} raycast={() => null} />
      <group ref={head}>
        <mesh geometry={models.head} material={stiff} raycast={() => null} dispose={null} />
      </group>
    </group>
  );
}

export function AuraTrail({ aura, trail, walking, preview = false, over }: {
  aura?: string | null; trail?: string | null; walking: RefObject<boolean>; preview?: boolean; over?: string | null;
}) {
  const trailGroup = useRef<Group>(null);
  const still = useReducedMotion();
  useFrame(() => {
    if (trailGroup.current) trailGroup.current.visible = preview || Boolean(walking.current);
  });
  return (
    <>
      {aura && <EnergyAura id={aura} still={still} over={over} />}
      {trail && (Object.hasOwn(trailCounts, trail) || Object.hasOwn(ribbonTrails, trail) || trail === 'trail_dragon') && (
        <group name={trail} ref={trailGroup} visible={preview}>
          {trail === 'trail_dragon'
            ? <SkyDragon still={still} preview={preview} walking={walking} />
            : trail in ribbonTrails ? <Ribbon key={trail} kind={ribbonTrails[trail as keyof typeof ribbonTrails]} still={still} preview={preview} walking={walking} />
            : <TrailMotif key={trail} id={trail as TrailId} still={still} preview={preview} walking={walking} />}
        </group>
      )}
    </>
  );
}

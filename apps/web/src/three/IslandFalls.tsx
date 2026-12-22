import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, MathUtils, Object3D,
  ShaderMaterial, type InstancedMesh, type Sprite,
} from 'three';
import { useReducedMotion } from './useReducedMotion';
import { SpiritEffectMesh } from './SpiritEffectMesh';
import { mistTexture, seeded } from './voxel';
import { boulder } from './cliffs';
import { noiseTexture } from './townLight';
import type { SkyLight } from './skyLight';

const waterVertex = `
  varying vec2 current;
  void main() {
    current = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

const sheetFragment = `
  varying vec2 current;
  uniform float tide, night; uniform sampler2D grain; uniform vec3 air, sky;
  void main() {
    float u = current.x;
    float v = current.y;
    float lane = u + .035 * sin(v * 6.8 + .9) + .013 * sin(v * 15. + tide * .73);
    float silky = .5 + .5 * sin(33. * lane + .60 * sin(v * 7. + tide));
    float fine = .5 + .5 * sin(99. * lane + v * 4.2);
    float motion = .62 + .38 * sin(v * 40. - tide * 4.9 + u * 22.);
    float threads = pow(silky, 6.) * motion + pow(fine, 8.) * .33;
    float rim = smoothstep(.04, .92, abs(2. * u - 1.));
    float head = 1. - smoothstep(.055, .2, v);
    vec3 jade = mix(vec3(.085, .39, .40), vec3(.085, .23, .34), night);
    vec3 bright = mix(vec3(.57, .88, .82), vec3(.29, .56, .70), night);
    vec3 tint = mix(jade, bright, clamp(threads * .62 + rim * .32 + head * .24, 0., 1.));
    // Foam: thick where the water breaks over the edge, then torn into threads that fall faster and faster.
    float rush = tide * .55;
    float lace = texture2D(grain, vec2(u * .9 + .03 * sin(v * 9.), v * 1.5 - rush)).g * .6 + texture2D(grain, vec2(u * 2.3, v * .8 - rush * 1.5)).g * .4;
    float lip = exp(-pow((v - .185) * 15., 2.));
    float foam = smoothstep(.64 - .22 * lip - .10 * rim - .12 * smoothstep(.4, .9, v),   .82, lace + lip * .22);
    tint = mix(tint * 1.12, sky, .14 * (1. - v) + .07 * silky);
    tint = mix(tint, vec3(.97, 1., 1.), foam * .8) * air;
    float alpha = clamp((.66 + .16 * silky - rim * .30) + foam * .35, 0., 1.) * (1. - smoothstep(.66, 1., v + (1. - lace) * .12));
    gl_FragColor = vec4(tint, alpha);
    #include <colorspace_fragment>
  }
`;

export const WaterWeather=createContext({rain:false,fireworks:false});
const poolFragment = `
  varying vec2 current;
  uniform float tide, night, shower, sparkle; uniform sampler2D grain; uniform vec3 air, sky;
  void main() {
    vec2 p = current * 2. - 1.;
    float edge = length(p);
    float rings = .5 + .5 * sin(edge * 19. - tide * 2.4 + sin(p.y * 6.) * .7);
    float ripple = pow(rings, 9.) * smoothstep(.12,.4,edge) * (1.-smoothstep(.81,1.,edge));
    vec3 deep = mix(vec3(.058,.29,.32),vec3(.043,.135,.23),night);
    vec3 shallow = mix(vec3(.28,.62,.58),vec3(.13,.34,.43),night);
    float wave = .035*sin(35.*p.y + 2.*tide) + .018*sin(56.*p.y - tide);
    float reflection = 1.-smoothstep(.015,.20,abs(p.x-.31+wave));
    vec3 glint = mix(sky * 1.15,vec3(.97,.71,.37),night);
    float life = fract(tide*1.1);
    float splash = 1.-smoothstep(.015,.052,abs(length(p-vec2(-.34,.27))-life*.49));
    vec3 sparks = mix(vec3(1.,.22,.14),vec3(.39,.16,1.),.5+.5*sin(tide*4.));
    vec3 shimmer = reflection * glint * (.19+.10*sin(57.*p.y+tide));
    shimmer += shower * splash * (1.-life)*.38;
    shimmer += sparkle * sparks * (.06+.63*reflection)*pow(.5+.5*sin(tide*6.),3.);
    vec3 water = mix(deep,shallow,smoothstep(.22,.96,edge));
    // The net of light on the bottom, the sky on top, foam where the water touches the stones.
    vec2 q = p * 3.1 + .4 * vec2(sin(p.y * 5. + tide), cos(p.x * 5. - tide * .8));
    float net = pow(1. - abs(sin(q.x + 1.3) * cos(q.y)), 7.);
    float cloudy = texture2D(grain, p * .16 + vec2(tide * .006, 0.)).r;
    water += net * vec3(.12, .22, .19) * (1. - night * .6);
    water = mix(water, sky, .20 + .26 * smoothstep(.42, .66, cloudy));
    float lace = texture2D(grain, p * .42 + vec2(tide * .012, -tide * .02)).g;
    float foam = smoothstep(.76 + .05 * sin(tide * 1.1), .97, edge + (lace - .5) * .32) * smoothstep(.34, .58, lace);
    water = mix(water * mix(vec3(1.), air, .8), vec3(.95, .99, 1.) * air, foam * .85);
    gl_FragColor = vec4(water + ripple * vec3(.10,.26,.25)+shimmer, 1.);
    #include <colorspace_fragment>
  }
`;

type Size = [number, number, number];
type Rock = { position: Size; scale: Size; yaw: number; color: string };

function waterSheet(width: number, height: number) {
  // The crest rolls across the ledge. The last rows disperse rather than ending at a straight edge.
  const profile = [
    { z: -1.54, y: .088, span: .72, offset: -.09, fade: 0 },
    { z: -.68, y: .09, span: .91, offset: -.02, fade: .035 },
    { z: .09, y: .093, span: 1, offset: 0, fade: .09 },
    { z: .59, y: .08, span: .98, offset: .013, fade: .15 },
    { z: .85, y: -.12, span: .96, offset: .029, fade: .2 },
    { z: 1.03, y: -.78, span: .91, offset: -.026, fade: .27 },
    { z: 1.12, y: -height * .36, span: .82, offset: .02, fade: .44 },
    { z: 1.39, y: -height * .68, span: .98, offset: .14, fade: .72 },
    { z: 1.91, y: -height * 1.02, span: 1.4, offset: .28, fade: 1 },
  ];
  const lanes = 14;
  const verts: number[] = [], uv: number[] = [], indices: number[] = [];
  for (const [row, p] of profile.entries()) {
    for (let i = 0; i <= lanes; i++) {
      const u = i / lanes, ribbon = Math.sin(u * Math.PI * 6.4 + row * .42);
      verts.push((u - .5) * width * p.span + p.offset, p.y, p.z + row * .008 * ribbon);
      uv.push(u, p.fade + (row === profile.length - 1 ? ribbon * .045 : 0));
      if (row && i) {
        const a = row * (lanes + 1) + i;
        indices.push(a - lanes - 2, a - lanes - 1, a, a - lanes - 2, a, a - 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(verts, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  return geometry;
}

const banks = new Map<boolean, BufferGeometry>();
/** A boulder worn round by the water: dark and wet at its foot, with moss or snow where it looks up. */
function bankStone(winter: boolean) {
  const old = banks.get(winter);
  if (old) return old;
  const stone = boulder(seeded('spring stone'), 12, 3), p = stone.getAttribute('position'), q = stone.getAttribute('normal'), color = new Float32Array(p.count * 3);
  const tint = new Color(), cover = new Color(winter ? '#f4f8fb' : '#93b56a');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), up = q.getY(i);
    tint.setScalar((.62 + .42 * MathUtils.smoothstep(y, -.42, .15)) * (.95 + .05 * Math.sin(x * 9 + z * 7)));
    const lies = winter ? MathUtils.smoothstep(up, .30, .58) : .7 * MathUtils.smoothstep(up + .18 * Math.sin(x * 11 + 1) * Math.sin(z * 9), .62, .95);
    tint.lerp(cover, lies).toArray(color, i * 3);
  }
  stone.setAttribute('color', new Float32BufferAttribute(color, 3));
  banks.set(winter, stone);
  return stone;
}

function WaterfallBank({ seed, width, winter }: { seed: string; width: number; winter: boolean }) {
  const meshRef = useRef<InstancedMesh>(null);
  const rocks = useMemo(() => {
    const r = seeded(seed + ':bank');
    const slate = winter ? ['#aeb8c0', '#c9cfd2', '#9fabb6', '#d6dbdd'] : ['#9aa39b', '#8b938d', '#aeb0a2', '#7b8886'];
    const stones: Rock[] = [];
    for (let i = 0; i < 17; i++) {
      const a = Math.PI * (.11 + i / 16 * 1.78);
      // An open rim, with the sheet leaving between the two frontmost boulders.
      const x = Math.cos(a) * (width * .68 + .13), z = -1.47 - Math.sin(a) * 1.20;
      if (z > -.42 && Math.abs(x) < width * .50) continue;
      const size = .18 + r() * .2;
      stones.push({ position: [x, .078 + r() * .08, z], scale: [size * 2.1, size * 1.4, size * 1.75],
        yaw: r() * 6, color: slate[i % slate.length]! });
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const size = .18 + r() * .19;
        stones.push({ position: [side * (width * .54 + .16 + i * .045), .09 - i * .18, .02 + i * .21],
          scale: [size * 1.8, size * 1.85, size * 2.2], yaw: r() * 6, color: slate[(2 + i) % slate.length]! });
      }
    }
    return stones;
  }, [seed, width, winter]);
  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const pose = new Object3D(), tint = new Color();
    rocks.forEach((rock, i) => {
      pose.position.fromArray(rock.position);
      pose.scale.fromArray(rock.scale);
      pose.rotation.y = rock.yaw;
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
      mesh.setColorAt(i, tint.set(rock.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [rocks]);
  return <instancedMesh ref={meshRef} name="Rocce della sorgente" args={[undefined, undefined, rocks.length]} receiveShadow raycast={() => null}>
    <primitive object={bankStone(winter)} attach="geometry" />
    <meshStandardMaterial vertexColors roughness={.82} />
  </instancedMesh>;
}

function WaterReeds({ width, seed }: { width: number; seed: string }) {
  const geometry = useMemo(() => {
    const r = seeded(seed + ':reeds');
    const green = ['#64836b', '#6f9174', '#9ba77b', '#87986a'].map(tint => new Color(tint));
    const mesh = new SpiritEffectMesh();
    for (const side of [-1, 1]) {
      for (let group = 0; group < 4; group++) {
        const x = side * (width * .70 + .12 + r() * .31);
        const z = -2.37 + group * .39 + r() * .18;
        for (let i = 0; i < 7; i++) {
          const footing: Size = [x + (r() - .5) * .22, .07, z + (r() - .5) * .18];
          const height = .14 + r() * .43;
          const wind = side * (.07 + r() * .23);
          const color = green[(group + i) % green.length]!;
          const tip: Size = [footing[0] + wind, height, footing[2] - .18 * r()];
          mesh.triangle(footing, [footing[0] + wind * .45 - .022, height * .63, footing[2] - .06], tip, color);
          mesh.triangle(footing, [footing[0] + wind * .45 + .023, height * .63, footing[2] + .01], tip, color);
        }
      }
    }
    return mesh.build();
  }, [width, seed]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} name="Canne della sorgente" raycast={() => null}>
      <meshStandardMaterial side={DoubleSide} vertexColors roughness={1} />
    </mesh>
  );
}

function Mist({ width, height, small, night, clock }: {
  width: number; height: number; small: boolean; night: number; clock: { value: number };
}) {
  const sprites = useRef<(Sprite | null)[]>([]);
  const n = small ? 3 : 5;
  useFrame(() => {
    const time = clock.value;
    for (let i = 0; i < n; i++) {
      const drop = sprites.current[i];
      if (!drop) continue;
      const life = (time * .50 + i / n) % 1;
      const spread = (i % 2 ? -1 : 1) * (.31 + life * .68);
      drop.position.set(.27 + spread * width, -height * .83 - life * .84, 1.48 + life * .72);
      drop.scale.set(width * (.55 + life * .71), .62 + life * .5, 1);
      drop.material.opacity = (1 - life) * (.62 - night * .2);
      drop.material.rotation = i * 1.3 + life * (i % 2 ? .5 : -.5);
    }
  });
  return (
    <group name="Nebbia della cascata">
      {Array.from({ length: n }, (_, i) => (
        <sprite key={i} ref={(sprite) => { sprites.current[i] = sprite; }} raycast={() => null}>
          <spriteMaterial map={mistTexture()} color={night > .6 ? '#91b7cf' : '#d0eee8'} transparent opacity={0} depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

export function IslandFalls({ angle, radius, base, seed, night, light, winter, small = false }: {
  angle: number; radius: number; base: number; seed: string; night: number; light: SkyLight; winter: boolean; small?: boolean;
}) {
  const {rain,fireworks}=useContext(WaterWeather);
  const width = small ? 1.19 : 2.26;
  const height = small ? 5.4 : 7.75;
  const still = useReducedMotion();
  const time = useMemo(() => ({ value: .27 }), []);
  const sheet = useMemo(() => waterSheet(width, height), [width, height]);
  const { waterfall, pool } = useMemo(() => {
    const dark = { value: 0 };
    const shared = { tide: time, night: dark, grain: { value: noiseTexture() }, air: { value: new Color() }, sky: { value: new Color() } };
    const waterfall = new ShaderMaterial({
      vertexShader: waterVertex, fragmentShader: sheetFragment,
      uniforms: shared,
      side: DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
    });
    const pool = new ShaderMaterial({
      vertexShader: waterVertex, fragmentShader: poolFragment,
      uniforms: { ...shared, shower:{value:0},sparkle:{value:0} },
    });
    return { waterfall, pool };
  }, [time]);
  useEffect(() => {
    waterfall.uniforms.night!.value = night;
    // Shared by the two: the light of the hour, and the sky they mirror.
    waterfall.uniforms.air!.value.copy(light.cloud).lerp(new Color('#ffffff'), .55);
    waterfall.uniforms.sky!.value.copy(light.high).lerp(light.horizon, .5);
    pool.uniforms.shower!.value=Number(rain);
    pool.uniforms.sparkle!.value=Number(fireworks);
  }, [night, light, waterfall, pool,rain,fireworks]);
  useEffect(() => () => { waterfall.dispose(); pool.dispose(); }, [waterfall, pool]);
  useEffect(() => () => sheet.dispose(), [sheet]);
  useFrame((_, delta) => {
    if (!still) time.value = (time.value + Math.min(delta, .08)) % (Math.PI * 100);
  });
  return (
    <group position={[Math.sin(angle) * radius, base, Math.cos(angle) * radius]} rotation-y={angle} name="Cascata">
      <mesh name="Sorgente" position={[0, .081, -1.424]} rotation-x={-Math.PI / 2} scale={[width * .73, 1.25, 1]}
        material={pool} raycast={() => null}>
        <circleGeometry args={[1, 34]} />
      </mesh>
      <mesh name="Velo della cascata" geometry={sheet} material={waterfall} raycast={() => null} />
      <WaterfallBank width={width} seed={seed} winter={winter} />
      {!winter && <WaterReeds width={width} seed={seed} />}
      <Mist width={width} height={height} small={small} night={night} clock={time} />
    </group>
  );
}

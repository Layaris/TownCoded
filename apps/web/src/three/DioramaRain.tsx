import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MathUtils, Object3D, type InstancedMesh, type ShaderMaterial } from 'three';
import { polar } from './layout';
import { useReducedMotion } from './useReducedMotion';
import { seeded } from './voxel';

const rainVertex = `
  attribute float profile;
  uniform float showerTime, area, fall, wind;
  varying float opacity;
  void main() {
    float streak = .38 + (position.x + .5) * .36;
    float speed = fall * (.8 + streak * .43);
    float y = mod(position.y - showerTime * speed, 28.) - 2.;
    float x = mod(position.x * area + showerTime * wind + area * .5, area) - area * .5;
    vec3 p = vec3(x - profile * streak * wind / speed, y + profile * streak, area * position.z);
    vec4 view = modelViewMatrix * vec4(p, 1.);
    opacity = smoothstep(1.5, 8., -view.z) * (1. - smoothstep(35., 80., -view.z)) *
      (1. - profile * .92) * smoothstep(-1.6,.45,y) * (1. - smoothstep(24.,26.,y));
    gl_Position = projectionMatrix * view;
  }
`;

const rainFragment = `
  uniform float strength;
  varying float opacity;
  void main() {
    gl_FragColor = vec4(.57,.74,.81,opacity * strength);
    #include <colorspace_fragment>
  }
`;

const puddleVertex = `
  varying vec2 water;
  varying float angle;
  void main() {
    water = uv * 2. - 1.;
    vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.);
    vec3 norm = normalize(mat3(modelViewMatrix * instanceMatrix) * vec3(0.,0.,1.));
    angle = 1. - abs(dot(norm,normalize(-p.xyz)));
    gl_Position = projectionMatrix * p;
  }
`;

const puddleFragment = `
  uniform float showerTime, night;
  varying vec2 water;
  varying float angle;
  float ripple(vec2 p, float seed) {
    float life = fract(showerTime * .93 + seed);
    float edge = abs(length(p) - life * .92);
    return (1. - smoothstep(.010, .047, edge)) * (1. - life);
  }
  void main() {
    float d = length(water) + .042 * sin(water.y * 17. + water.x * 8.);
    float rim = 1. - smoothstep(.74,.98,d);
    float r = ripple(water - vec2(-.25,.22), .32) + ripple(water - vec2(.46,-.27), .79);
    vec3 clay = mix(vec3(.14,.29,.28),vec3(.10,.18,.28),night);
    vec3 slate = mix(vec3(.55,.69,.69),vec3(.32,.40,.55),night);
    vec3 sheen = mix(clay, slate, angle * .49) + .28 * r;
    gl_FragColor = vec4(sheen, rim * (.34 + angle * .17 + r * .31));
    #include <colorspace_fragment>
  }
`;

/** Animate the whole downpour on the GPU so a rainy island has no per-drop CPU work. */
export function DioramaRain({ storm, windSpeed, reach, night }: {
  storm: boolean; windSpeed: number; reach: number; night: number;
}) {
  const still = useReducedMotion();
  const puddles = useRef<InstancedMesh>(null);
  const water = useRef<(ShaderMaterial | null)[]>([]);
  const time = useRef(1.9);
  const drops = useMemo(() => {
    const random = seeded(storm ? 'squall' : 'drizzle');
    const area = reach * 2 + 10;
    const count = Math.round((storm ? 950 : 620) * Math.min(1.7, area / 46));
    const positions = new Float32Array(count * 6);
    const profile = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const x = random() - .5, y = random() * 28, z = random() - .5;
      positions.set([x, y, z, x, y, z], i * 6);
      profile[i * 2 + 1] = 1;
    }
    return { positions, profile, area };
  }, [storm, reach]);
  const rainUniforms = useMemo(() => ({
    showerTime: { value: time.current }, area: { value: drops.area },
    fall: { value: storm ? 26 : 19 }, wind: { value: 2 + MathUtils.clamp(windSpeed / 5, 0, 10) + (storm ? 3 : 0) },
    strength: { value: storm ? .58 : .43 },
  }), [drops.area, storm, windSpeed]);
  const puddleUniforms = useMemo(() => ({ showerTime: { value: time.current }, night: { value: night } }), [night]);
  useLayoutEffect(() => {
    const mesh = puddles.current;
    if (!mesh) return;
    const pose = new Object3D();
    const random = seeded('puddles-plaza');
    for (let i = 0; i < 14; i++) {
      const spot = polar(i * 360 / 14 + random() * 12, 4.9 + random() * 3.3);
      pose.position.set(spot.x, .085, spot.z);
      pose.rotation.set(-Math.PI / 2, 0, spot.ry + random() * 6);
      pose.scale.set(.24 + random() * .36, .13 + random() * .25, 1);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);
  useFrame((_, delta) => {
    // With "reduce motion" the rain falls slowly: frozen drops in the air look like a fault, not like rain.
    time.current += Math.min(delta, .065) * (still ? .3 : 1);
    // The renderer copies the uniforms it is given: only the material's own ones reach the screen.
    for (const material of water.current) if (material) material.uniforms.showerTime!.value = time.current;
  });
  return (
    <>
      <lineSegments name="Pioggia nel diorama" frustumCulled={false} raycast={() => null}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[drops.positions, 3]} />
          <bufferAttribute attach="attributes-profile" args={[drops.profile, 1]} />
        </bufferGeometry>
        <shaderMaterial ref={(m) => { water.current[0] = m; }} vertexShader={rainVertex} fragmentShader={rainFragment} uniforms={rainUniforms}
          transparent depthWrite={false} />
      </lineSegments>
      <instancedMesh name="Riflessi della pioggia" ref={puddles} args={[undefined, undefined, 14]} raycast={() => null}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial ref={(m) => { water.current[1] = m; }} vertexShader={puddleVertex} fragmentShader={puddleFragment} uniforms={puddleUniforms}
          transparent depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
      </instancedMesh>
    </>
  );
}

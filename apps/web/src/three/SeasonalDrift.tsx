import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, MathUtils, PlaneGeometry, ShaderMaterial,
} from 'three';
import { seeded } from './voxel';
import { useReducedMotion } from './useReducedMotion';

export type DriftKind = 'snow' | 'petals' | 'leaves' | 'fireflies';

const styles = {
  snow: { form: 0, count: 430, height: 20, size: .20, speed: .91, opacity: .74, light: '#f3f5ef', shade: '#a6c7e1' },
  petals: { form: 1, count: 196, height: 13.5, size: .19, speed: .82, opacity: .86, light: '#ffd2d7', shade: '#c2729c' },
  leaves: { form: 2, count: 159, height: 12, size: .27, speed: .96, opacity: .96, light: '#f2a23c', shade: '#b8322a' },
  fireflies: { form: 3, count: 103, height: 4, size: .29, speed: .0, opacity: .82, light: '#ffe7a0', shade: '#8ecc73' },
} as const;

const vertexShader = `
  attribute vec3 origin;
  attribute vec3 variation;
  uniform float elapsed, altitude, speed, wind, glow, flips;
  varying vec2 disc;
  varying float tint, intensity;
  void main() {
    float clock = elapsed * variation.y;
    float turn = variation.x + clock * (0.52 + variation.z * 0.9);
    float breathing = sin(clock * 0.73 + variation.x * 2.2);
    float rise = glow > 0.5
      ? 0.34 + origin.y + 0.59 * sin(clock * 0.6 + variation.x)
      : mod(origin.y - clock * speed + 0.68, altitude) - 0.68;
    vec3 center = vec3(
      origin.x + sin(turn * 0.63) * (0.37 + wind * 0.044),
      rise,
      origin.z + cos(turn * 0.54 + variation.x) * (0.48 + wind * 0.023)
    );
    vec4 point = modelViewMatrix * vec4(center, 1.);
    // Those that pass right in front of the eyes let see through: big and close, they are only flat ovals.
    float close = smoothstep(1.1, 3.4, -point.z);
    vec2 plane = position.xy;
    // Leaves and petals turn over as they fall.
    float face = cos(turn * 1.35 + variation.x);
    plane.x *= glow > 0.5 ? 0.89 : flips > 0.5 ? sign(face) * (0.16 + 0.84 * abs(face)) : 0.67 + abs(cos(turn * 0.75)) * 0.33;
    float roll = glow > 0.5 ? 0. : sin(turn * 0.53) * 1.21;
    plane = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * plane;
    // As big as from afar they would be as wide as a hand: near ones are as small as real ones.
    if (flips > 0.5) plane *= mix(0.42, 1., smoothstep(3., 13., -point.z));
    point.xy += plane * (0.52 + variation.z * 1.03) * (glow > 0.5 ? 1. + breathing * 0.18 : 1.);
    gl_Position = projectionMatrix * point;
    disc = uv * 2. - 1.;
    tint = (flips > 0.5 ? 0.16 * face : 0.) + clamp(variation.z * 0.68 + breathing * 0.08, 0., 1.);
    intensity = smoothstep(-0.68, 0.35, rise) * (glow > 0.5 ? 0.45 + 0.55 * pow(0.5 + breathing * 0.5, 2.) : 1.) * close;
  }
`;

const fragmentShader = `
  uniform float form, opacity, night;
  uniform vec3 lightColor, shadeColor;
  varying vec2 disc;
  varying float tint, intensity;
  void main() {
    vec2 p = disc;
    float angle = atan(p.y, p.x);
    float radius = length(p);
    float alpha;
    float vein = 0.;
    if (form < 0.5) {
      float edge = 0.60 + 0.14 * cos(angle * 6.);
      alpha = 1. - smoothstep(edge - 0.20, edge + 0.10, radius);
    } else if (form < 1.5) {
      float shape = length(vec2((p.x - p.y * 0.17) * (1.28 - p.y * 0.38), p.y * 1.14));
      float cleft = 0.235 * (1. - smoothstep(0.01, 0.33, abs(p.x - 0.07))) * smoothstep(0.12, 0.81, p.y);
      alpha = 1. - smoothstep(0.76, 0.85, shape + cleft);
      vein = clamp(0.25 - abs(p.x + p.y * 0.17), 0., 0.3) * (1. - smoothstep(-0.8, 0.2, p.y));
    } else if (form < 2.5) {
      // A leaf of momiji: five pointed fingers, the middle one the longest, teeth on their edges, a thin stalk.
      vec2 q = p - vec2(0., -0.22);
      float a = atan(q.x, q.y) / 0.92, far = length(q);
      float finger = clamp(floor(a + 0.5), -2., 2.), off = abs(a - finger);
      float reach = 1.10 - 0.11 * finger * finger;
      float edge = reach * (0.40 + 0.60 * pow(max(0., 1. - off * 1.75), 1.12)) + 0.035 * sin(far * 34.) * step(0.35, far);
      alpha = 1. - smoothstep(edge - 0.03, edge + 0.04, far);
      alpha = max(alpha, (1. - smoothstep(0.022, 0.05, abs(q.x + 0.05 * sin(q.y * 4.)))) * step(-0.72, q.y) * step(q.y, 0.));
      vein = (1. - smoothstep(0.0, 0.05, off * far)) * 0.30 - 0.10 * far;
    } else {
      float halo = exp(-5.9 * radius * radius) * 0.55;
      alpha = (halo + (1. - smoothstep(0.08, 0.29, radius)) * 0.68) * (1. - smoothstep(0.65, 1., radius));
    }
    vec3 color = mix(lightColor, shadeColor, clamp(tint + vein, 0., 1.));
    color = mix(color, vec3(.36, .41, .56), night * (form > 2.5 ? 0.09 : 0.27));
    if (alpha < 0.016) discard;
    gl_FragColor = vec4(color, alpha * intensity * opacity);
    #include <colorspace_fragment>
  }
`;

export function SeasonalDrift({ kind, reach, night, wind, compact }: {
  kind: DriftKind; reach: number; night: number; wind: number; compact: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const style = styles[kind];
  const geometry = useMemo(() => {
    const scale = (kind === 'fireflies' ? .81 : 1.04) * reach;
    const density = MathUtils.clamp(reach / 19, 1, 2.05) * (compact ? .72 : 1);
    const count = Math.round(style.count * density);
    const random = seeded('season-drift:' + kind);
    const origins = new Float32Array(count * 3), variations = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = random() * Math.PI * 2;
      const r = (kind === 'fireflies' ? .18 + .82 * Math.sqrt(random()) : Math.sqrt(random())) * scale;
      origins.set([Math.cos(theta) * r, random() * style.height, Math.sin(theta) * r], i * 3);
      variations.set([random() * Math.PI * 2, .64 + random() * .85, random()], i * 3);
    }
    const plane = new PlaneGeometry(style.size, style.size);
    const result = new InstancedBufferGeometry();
    result.setIndex(plane.getIndex());
    result.setAttribute('position', plane.getAttribute('position'));
    result.setAttribute('uv', plane.getAttribute('uv'));
    result.setAttribute('origin', new InstancedBufferAttribute(origins, 3));
    result.setAttribute('variation', new InstancedBufferAttribute(variations, 3));
    result.instanceCount = count;
    return result;
  }, [kind, style, reach, compact]);
  const material = useMemo(() => new ShaderMaterial({
    uniforms: {
      elapsed: { value: 0 }, altitude: { value: style.height },
      speed: { value: style.speed }, wind: { value: 0 }, night: { value: 0 },
      opacity: { value: style.opacity }, form: { value: style.form },
      flips: { value: kind === 'petals' || kind === 'leaves' ? 1 : 0 },
      glow: { value: kind === 'fireflies' ? 1 : 0 },
      lightColor: { value: new Color(style.light) }, shadeColor: { value: new Color(style.shade) },
    },
    vertexShader, fragmentShader, transparent: true, side: DoubleSide, depthWrite: false,
    ...(kind === 'fireflies' ? { blending: AdditiveBlending } : {}),
  }), [kind, style]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame((_, delta) => {
    const uniform = material.uniforms;
    uniform.night!.value = night;
    uniform.wind!.value = MathUtils.clamp(wind, 0, 24);
    // Slower with "reduce motion", never hanging still in the air.
    uniform.elapsed!.value += Math.min(delta, .065) * (reducedMotion ? .35 : 1);
  });
  return <mesh name={`seasonal-drift:${kind}`} geometry={geometry} material={material} frustumCulled={false} raycast={() => {}} />;
}

import { onStage } from './onStage';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, DoubleSide, ShaderMaterial, type Group } from 'three';
import { spiritAura } from './SpiritAuraDesigns';

const auraVertex = `
  attribute vec3 color;
  attribute float opacityFactor;
  varying vec3 pigment, eyeNormal, eyeRay;
  varying float coverage, inFront, elevation;
  void main() {
    vec4 center = modelViewMatrix * vec4(0., 0., 0., 1.);
    vec4 p = modelViewMatrix * vec4(position, 1.);
    float scale = length(modelViewMatrix[1].xyz);
    pigment = color;
    eyeNormal = normalize(normalMatrix * normal);
    eyeRay = normalize(-p.xyz);
    coverage = opacityFactor;
    inFront = (p.z - center.z) / max(.001, scale);
    elevation = position.y;
    gl_Position = projectionMatrix * p;
  }
`;

const auraFragment = `
  uniform vec3 glint;
  uniform float veil, rhythm;
  varying vec3 pigment, eyeNormal, eyeRay;
  varying float coverage, inFront, elevation;
  void main() {
    float facing = abs(dot(normalize(eyeNormal), normalize(eyeRay)));
    float edge = pow(1. - facing, 2.1);
    float facets = .74 + .28 * abs(dot(normalize(eyeNormal), normalize(vec3(-.38, .82, .54))));
    vec3 color = mix(pigment * facets, glint, .27 * edge + .11 * rhythm);
    // Preserve the expression as the camera circles past the near side of the aura.
    float nearFace = smoothstep(.11, .80, inFront) * smoothstep(.54, .96, elevation);
    float alpha = coverage * mix(.82, 1., edge) * (1. - veil * nearFace);
    if (alpha < .016) discard;
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

function silk(color: string, veil: number) {
  return new ShaderMaterial({
    uniforms: {
      glint: { value: new Color(color) },
      veil: { value: veil },
      rhythm: { value: 0 },
    },
    vertexShader: auraVertex,
    fragmentShader: auraFragment,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    toneMapped: false,
  });
}

const groundVertex = `
  varying vec2 tile;
  void main() {
    tile = uv * 2. - 1.;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

const groundFragment = `
  uniform vec3 tint;
  uniform float rhythm;
  varying vec2 tile;
  void main() {
    float r = length(tile);
    float ring = exp(-44. * pow(r - .73, 2.));
    float amount = (.18 + rhythm * .07) * ring * (1. - smoothstep(.85, 1., r));
    if (amount < .009) discard;
    gl_FragColor = vec4(tint, amount);
    #include <colorspace_fragment>
  }
`;

type Aura = NonNullable<ReturnType<typeof spiritAura>>;

function AuraModel({ id, aura, still }: { id: string; aura: Aura; still: boolean }) {
  const current = useRef<Group>(null);
  const trinkets = useRef<Group>(null);
  const { ground, flow, charms, palette, spin, sway } = aura;
  const materials = useMemo(() => {
    const inlay = silk(palette.light, 0);
    const stream = silk(palette.light, .79);
    const jewels = silk(palette.light, .52);
    const halo = new ShaderMaterial({
      uniforms: { tint: { value: new Color(palette.silk) }, rhythm: { value: 0 } },
      vertexShader: groundVertex,
      fragmentShader: groundFragment,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    return { inlay, stream, jewels, halo };
  }, [palette]);
  useEffect(() => () => Object.values(materials).forEach((material) => material.dispose()), [materials]);
  useFrame(state => {
    if(current.current && !onStage(state,current.current,2.7))return;
    const {clock}=state;
    const t = still ? 1.5 : clock.elapsedTime;
    const breath = (1 + Math.sin(t * 1.59)) * .5;
    if (current.current) {
      current.current.rotation.y = t * spin;
      current.current.position.y = sway * (breath - .24);
      current.current.scale.set(1 + .055 * breath, 1 - .065 * breath, 1 + .055 * breath);
    }
    if (trinkets.current) {
      trinkets.current.rotation.y = -.66 * t * spin + .34;
      trinkets.current.position.y = sway * Math.sin(t * 1.88 - 1.1);
    }
    const gleam = id === 'aura_thunder' ? .35 + .64 * Math.pow(Math.max(0, Math.sin(t * 3.7)), 5) : breath;
    materials.stream.uniforms.rhythm!.value = gleam;
    materials.jewels.uniforms.rhythm!.value = breath;
    materials.halo.uniforms.rhythm!.value = gleam;
  });
  return (
    <group name={id}>
      {ground.index!.count > 0 && <>
        <mesh position-y={.029} rotation-x={-Math.PI / 2} material={materials.halo} raycast={() => null}>
          <planeGeometry args={[2.65, 2.65]} />
        </mesh>
        <mesh geometry={ground} material={materials.inlay} raycast={() => null} />
      </>}
      <group ref={current}>
        <mesh name="aura-ribbons" geometry={flow} material={materials.stream} raycast={() => null} />
      </group>
      <group ref={trinkets}>
        <mesh name="aura-charms" geometry={charms} material={materials.jewels} raycast={() => null} />
      </group>
    </group>
  );
}

export function EnergyAura({ id, still }: { id: string; still: boolean }) {
  const aura = spiritAura(id);
  return aura ? <AuraModel key={id} id={id} aura={aura} still={still} /> : null;
}

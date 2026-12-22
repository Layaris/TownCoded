import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { Color, DoubleSide, Mesh, MeshStandardMaterial, Object3D, type InstancedMesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { SeasonTheme } from '@towncoded/shared';
import { painted } from './painted';
import { enableMeshopt } from './gltf';
import { graphicAsset } from './graphics';
import { SpiritEffectMesh } from './SpiritEffectMesh';
import { useReducedMotion } from './useReducedMotion';
import { seeded } from './voxel';

/** One file for each crown: only the one of the season is downloaded. */
const crowns: Record<SeasonTheme, string> = {
  sakura: graphicAsset('ambiente/plaza_sakura')!, matsuri: graphicAsset('ambiente/plaza_leaves')!, momiji: graphicAsset('ambiente/plaza_leaves')!, yuki: graphicAsset('ambiente/plaza_winter')!,
};
const foliage: Record<'matsuri' | 'momiji', [Color, Color]> = {
  matsuri: [new Color('#2f6b4a'), new Color('#bfe07c')],
  momiji: [new Color('#b23a22'), new Color('#ffb84d')],
};

export function PlazaTree({ season, night }: { season: SeasonTheme; night: number }) {
  const { scene } = useLoader(GLTFLoader, crowns[season], enableMeshopt);
  const model = useMemo(() => {
    const root = painted(scene, { key: 'plaza', layer: ({ name }) => ['plaza-crown', 'plaza-blossom', 'plaza-frost'].includes(name) ? null : 'paint' }).clone(true);
    const tinted: MeshStandardMaterial[] = [];
    root.name = 'Sakura della piazza';
    root.traverse(part => {
      if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) return;
      const material = part.material;
      const crown = material.name === 'plaza-crown';
      part.castShadow = true;
      part.receiveShadow = true;
      if (crown && (season === 'matsuri' || season === 'momiji')) {
        const [shade, highlight] = foliage[season];
        const colored = material.clone();
        colored.onBeforeCompile = (shader) => {
          shader.uniforms.canopyShade = { value: shade };
          shader.uniforms.canopyHighlight = { value: highlight };
          shader.fragmentShader = 'uniform vec3 canopyShade, canopyHighlight;\n' + shader.fragmentShader.replace(
            '#include <color_fragment>', `#include <color_fragment>
            float lightness = smoothstep(.15,.78,dot(diffuseColor.rgb,vec3(.37,.49,.14)));
            diffuseColor.rgb = mix(canopyShade,canopyHighlight,lightness);`,
          );
        };
        part.material = colored;
        tinted.push(colored);
      }
    });
    return { root, tinted };
  }, [scene, season]);
  useEffect(() => () => model.tinted.forEach(material => material.dispose()), [model]);
  return (
    <>
      <primitive object={model.root} dispose={null} />
      {(season === 'sakura' || season === 'momiji') && <CanopyDrift key={season} auburn={season === 'momiji'} night={night} />}
    </>
  );
}

const count = 28;
function CanopyDrift({ auburn, night }: { auburn: boolean; night: number }) {
  const mesh = useRef<InstancedMesh>(null);
  const motion = useReducedMotion();
  const clock = useRef(0);
  const stillFrame = useRef(false);
  const model = useMemo(() => {
    const leaf = new SpiritEffectMesh(), pigment = new Color('white');
    // A petal with its notch, or a leaf with its point: folded along the middle, curled at the end.
    const side = auburn ? [[-.15, 0], [-.07, .055], [.03, .072], [.1, .04], [.16, 0]] : [[-.12, 0], [-.05, .055], [.04, .085], [.12, .062], [.085, 0]];
    const at = ([x, z]: number[], s: number): [number, number, number] => [x!, .35 * z! + 1.4 * x! * x!, z! * s];
    for (const s of [-1, 1]) for (let i = 1; i < side.length; i++) {
      const spine = (k: number): [number, number, number] => at([side[k]![0]!, 0], s);
      if (i > 1) leaf.triangle(spine(i - 1), at(side[i - 1]!, s), at(side[i]!, s), pigment);
      else leaf.triangle(spine(0), at(side[1]!, s), spine(1), pigment);
      if (i > 1) leaf.triangle(spine(i - 1), at(side[i]!, s), spine(i), pigment);
    }
    return leaf.build();
  }, [auburn]);
  useEffect(() => () => model.dispose(), [model]);
  const winds = useMemo(() => {
    const random = seeded('canopy-petals');
    return Array.from({ length: count }, (_, i) => ({
      azimuth: random() * Math.PI * 2, drift: .65 + random() * .4, phase: (i + random() * .82) / count,
      scale: .62 + random() * .78, center: 1.3 + random() * 2.8,
    }));
  }, []);
  const brush = useMemo(() => new Object3D(), []);
  useLayoutEffect(() => {
    const instances = mesh.current;
    if (!instances) return;
    const color = new Color();
    const blooms = auburn ? ['#b47b47', '#e9a86b', '#daa058'] : ['#e9a3b8', '#f5c3c9', '#f1d4c8'];
    for (let i = 0; i < count; i++) instances.setColorAt(i, color.set(blooms[i % blooms.length]!));
    if (instances.instanceColor) instances.instanceColor.needsUpdate = true;
  }, [auburn]);
  useFrame((_, delta) => {
    const instances = mesh.current;
    if (!instances || (motion && stillFrame.current)) return;
    stillFrame.current = motion;
    if (!motion) clock.current += Math.min(delta, .08);
    const t = clock.current;
    for (let i = 0; i < count; i++) {
      const asset = winds[i]!;
      const phase = (asset.phase + .095 * t * asset.drift) % 1;
      const bearing = asset.azimuth + .87 * phase;
      const radius = asset.center + phase * .67;
      brush.position.set(
        radius * Math.cos(bearing) + .23 * Math.sin(i + phase * 11.1),
        5.91 - phase * 5.73,
        radius * Math.sin(bearing) + .36 * Math.sin(i / 2 + phase * 9.1),
      );
      brush.rotation.set(i + 6 * phase, 13 * phase, i / 4 + Math.sin(phase * 17) * .60);
      brush.scale.setScalar(asset.scale * Math.max(.01, Math.min(1, phase * 14, (1 - phase) * 17)));
      brush.updateMatrix();
      instances.setMatrixAt(i, brush.matrix);
    }
    instances.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} name="Petali della chioma" args={[model, undefined, count]} frustumCulled={false} raycast={() => null}>
    <meshStandardMaterial side={DoubleSide} roughness={1} emissive={auburn ? '#e89a5a' : '#f6b2be'} emissiveIntensity={.08 + night * .19} />
  </instancedMesh>;
}

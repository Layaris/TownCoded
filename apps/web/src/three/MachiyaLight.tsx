import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, MathUtils, type MeshStandardMaterial, type Vector3 } from 'three';
import { glowTexture } from './voxel';

export function MachiyaWindows({ windows, night }: { windows: { material: MeshStandardMaterial; order: number }[]; night: number }) {
  useFrame((_, delta) => {
    for (const { material, order } of windows) {
      const dusk = .23 + order * .043;
      const strength = MathUtils.smoothstep(night, dusk, dusk + .16);
      material.emissiveIntensity = MathUtils.damp(material.emissiveIntensity, .09 + strength * 1.45, 10, delta);
    }
  });
  return null;
}

/** An inexpensive spill of warm light on the surface beneath a lantern. */
export function LanternPool({ at, night, width = 2.2, strength = 1 }: {
  at: [number, number, number] | Vector3; night: number; width?: number; strength?: number;
}) {
  if (night <= .23) return null;
  return (
    <mesh name="Lantern light pool" position={at} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[width, width]} />
      <meshBasicMaterial color="#ffc276" map={glowTexture()} transparent
        opacity={strength * MathUtils.smoothstep(night, .23, .82) * .28}
        depthWrite={false} blending={AdditiveBlending} toneMapped={false} polygonOffset polygonOffsetFactor={-1} />
    </mesh>
  );
}

/** Each paper panel has its own dusk threshold, even when all panes share one draw call. */
export function lightShoji(material: MeshStandardMaterial) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float shojiOrder; varying float paneThreshold;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npaneThreshold = .16 + .11 * shojiOrder;'
    );
    shader.fragmentShader = 'varying float paneThreshold;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float lamp = max(totalEmissiveRadiance.r, max(totalEmissiveRadiance.g,totalEmissiveRadiance.b));
        totalEmissiveRadiance *= mix(.12, 1.1 - .24*paneThreshold, smoothstep(.1*paneThreshold,.48*paneThreshold,lamp));`
    );
  };
}

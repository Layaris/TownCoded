import { forwardRef, useMemo, type RefObject } from 'react';
import type * as THREE from 'three';
import { FittedGraphic, GraphicAsset } from './GraphicAsset';
import { replacementFor } from './graphics';
import type { ThreeElements } from '@react-three/fiber';
import { type Part, toonMaterial, voxGeometry } from './voxel';

type MeshProps = ThreeElements['mesh'];

export interface VoxProps extends Omit<MeshProps, 'geometry' | 'material' | 'id'> {
  /** Cache key: same key, same geometry. */
  model: string;
  original?: boolean;
  night?: number;
  moving?: RefObject<boolean>;
  parts: () => readonly Part[];
}

/** A voxel model: one mesh, one cached geometry, toon shading. */
export const Vox = forwardRef<THREE.Mesh, VoxProps>(function Vox({ model, parts, original, night, moving, castShadow = true, receiveShadow = true, ...rest }, ref) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geometry = useMemo(() => voxGeometry(model, parts), [model]);
  const url = original ? undefined : replacementFor(model);
  if (url) {
    const fallback = <mesh geometry={geometry} material={toonMaterial()} castShadow={castShadow} receiveShadow={receiveShadow} />;
    return (
      <mesh ref={ref} {...rest}>
        <GraphicAsset key={url} fallback={fallback}>
          <FittedGraphic url={url} model={model} reference={geometry} night={night} moving={moving} castShadow={castShadow} receiveShadow={receiveShadow} />
        </GraphicAsset>
      </mesh>
    );
  }
  return <mesh ref={ref} geometry={geometry} material={toonMaterial()} castShadow={castShadow} receiveShadow={receiveShadow} {...rest} />;
});

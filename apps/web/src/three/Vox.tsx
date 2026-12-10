import { forwardRef, useMemo, type RefObject } from 'react';
import { BufferGeometry, MeshBasicMaterial, type Mesh } from 'three';
import { FittedGraphic, GraphicAsset } from './GraphicAsset';
import { replacementFor } from './graphics';
import type { ThreeElements } from '@react-three/fiber';
import { type Part, toonMaterial, voxGeometry } from './voxel';

type MeshProps = ThreeElements['mesh'];
const anchorGeometry = new BufferGeometry();
const anchorMaterial = new MeshBasicMaterial({ visible: false });

export interface VoxProps extends Omit<MeshProps, 'geometry' | 'material' | 'id'> {
  /** Cache key: same key, same geometry. */
  model: string;
  original?: boolean;
  night?: number;
  moving?: RefObject<boolean>;
  parts: () => readonly Part[];
}

/** A voxel model: one mesh, one cached geometry, toon shading. */
export const Vox = forwardRef<Mesh, VoxProps>(function Vox({ model, parts, original, night, moving, castShadow = true, receiveShadow = true, ...rest }, ref) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geometry = useMemo(() => voxGeometry(model, parts), [model]);
  const url = original ? undefined : replacementFor(model);
  if (url) {
    const fallback = <mesh geometry={geometry} material={toonMaterial()} castShadow={castShadow} receiveShadow={receiveShadow} />;
    return (
      // Keep the mesh ref for placement and events without creating a renderable empty mesh for each GLB.
      <mesh ref={ref} geometry={anchorGeometry} material={anchorMaterial} {...rest}>
        <GraphicAsset key={url} fallback={fallback}>
          <FittedGraphic url={url} model={model} reference={geometry} night={night} moving={moving} castShadow={castShadow} receiveShadow={receiveShadow} />
        </GraphicAsset>
      </mesh>
    );
  }
  return <mesh ref={ref} geometry={geometry} material={toonMaterial()} castShadow={castShadow} receiveShadow={receiveShadow} {...rest} />;
});

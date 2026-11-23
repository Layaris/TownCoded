import { forwardRef, useMemo } from 'react';
import type * as THREE from 'three';
import type { ThreeElements } from '@react-three/fiber';
import { type Part, toonMaterial, voxGeometry } from './voxel';

type MeshProps = ThreeElements['mesh'];

export interface VoxProps extends Omit<MeshProps, 'geometry' | 'material' | 'id'> {
  /** Cache key: same key, same geometry. */
  model: string;
  parts: () => readonly Part[];
}

/** A voxel model: one mesh, one cached geometry, toon shading. */
export const Vox = forwardRef<THREE.Mesh, VoxProps>(function Vox({ model, parts, castShadow = true, receiveShadow = true, ...rest }, ref) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geometry = useMemo(() => voxGeometry(model, parts), [model]);
  return <mesh ref={ref} geometry={geometry} material={toonMaterial()} castShadow={castShadow} receiveShadow={receiveShadow} {...rest} />;
});

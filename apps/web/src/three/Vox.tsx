import { forwardRef, useMemo, type RefObject } from 'react';
import { BufferGeometry, MeshBasicMaterial, type Mesh } from 'three';
import { FittedGraphic } from './GraphicAsset';
import { SoftGraphic } from './GraphicAppear';
import { Creature } from './Creature';
import { creatureFor } from './creature';
import { detailedGraphics, replacementFor } from './graphics';
import type { ThreeElements } from '@react-three/fiber';
import { TowerGraphic } from './Tower';
import { towerTier } from './towerPlan';
import { type Part, toonMaterial, voxGeometry } from './voxel';
import type { PetAct } from './petMotion';
import { isleMaterial, trophyModel } from './isleShapes';

type MeshProps = ThreeElements['mesh'];
const anchorGeometry = new BufferGeometry();
const anchorMaterial = new MeshBasicMaterial({ visible: false });

export interface VoxProps extends Omit<MeshProps, 'geometry' | 'material' | 'id'> {
  /** Cache key: same key, same geometry. */
  model: string;
  original?: boolean;
  night?: number;
  /** Pets and familiars: what the scene asks of them. Without it they look after themselves. */
  act?: RefObject<PetAct>;
  parts: () => readonly Part[];
}

/** A voxel model: one mesh, one cached geometry, toon shading. */
export const Vox = forwardRef<Mesh, VoxProps>(function Vox({ model, parts, original, night, act, castShadow = true, receiveShadow = true, ...rest }, ref) {
  const [geometry, material] = useMemo(() => {
    const trophy = trophyModel(model);
    return trophy ? [trophy, isleMaterial()] : [voxGeometry(model, parts), toonMaterial()];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model]);
  const sculpted = original || !detailedGraphics ? null : creatureFor(model);
  if (sculpted) {
    return (
      <mesh ref={ref} geometry={anchorGeometry} material={anchorMaterial} {...rest}>
        <SoftGraphic key={sculpted.url} fallback={<mesh geometry={geometry} material={toonMaterial()} castShadow={castShadow} receiveShadow={receiveShadow} />}>
          <Creature look={sculpted} pet={model.startsWith('pet:')} act={act} castShadow={castShadow} receiveShadow={receiveShadow} />
        </SoftGraphic>
      </mesh>
    );
  }
  const tower = original || !detailedGraphics ? 0 : towerTier(model);
  const url = original || tower ? undefined : replacementFor(model);
  if (url || tower) {
    const fallback = <mesh geometry={geometry} material={toonMaterial()} castShadow={castShadow} receiveShadow={receiveShadow} />;
    return (
      // Keep the mesh ref for placement and events without creating a renderable empty mesh for each GLB.
      <mesh ref={ref} geometry={anchorGeometry} material={anchorMaterial} {...rest}>
        <SoftGraphic key={url ?? tower} fallback={fallback}>
          {url ? <FittedGraphic url={url} model={model} reference={geometry} night={night} castShadow={castShadow} receiveShadow={receiveShadow} />
            : <TowerGraphic tier={tower} model={model} reference={geometry} night={night} castShadow={castShadow} receiveShadow={receiveShadow} />}
        </SoftGraphic>
      </mesh>
    );
  }
  return <mesh ref={ref} geometry={geometry} material={material} castShadow={castShadow} receiveShadow={receiveShadow} {...rest} />;
});

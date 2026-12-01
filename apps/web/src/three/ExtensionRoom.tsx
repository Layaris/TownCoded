import { useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Mesh } from 'three';
import { BathSteam } from './ClanCourtyardModel';
import { graphicAsset } from './graphics';

export function ExtensionRoom({ id, motion }: { id: string; motion: boolean }) {
  const { scene } = useLoader(GLTFLoader, graphicAsset(`interni/${id}`)!);
  const room = useMemo(() => {
    const model = scene.clone(true);
    model.traverse((part) => {
      if (part instanceof Mesh) {
        part.castShadow = part.material.name !== 'glass';
        part.receiveShadow = true;
      }
    });
    return model;
  }, [scene]);
  return (
    <>
      <primitive object={room} name={id} dispose={null} />
      {id === 'room_onsen' && (
        <group position={[-.21, -.23, -.87]}>
          <BathSteam motion={motion} />
        </group>
      )}
    </>
  );
}

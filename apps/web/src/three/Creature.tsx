import { useContext, useEffect, useMemo, type RefObject } from 'react';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CreatureBody, type CreatureLook } from './creature';
import { enableMeshopt } from './gltf';
import { PetCoat, YoungPet } from './PetDetails';
import { PetLife } from './PetLife';
import type { PetAct } from './petMotion';
import type { Build } from './petRig';

/** A sculpted animal, alive. */
export function Creature({ look, pet, act, castShadow, receiveShadow }: { look: CreatureLook; pet: boolean; act?: RefObject<PetAct>; castShadow: boolean; receiveShadow: boolean }) {
  const { scene, asset } = useLoader(GLTFLoader, look.url, enableMeshopt);
  const silk = useContext(PetCoat);
  const youth = useContext(YoungPet);
  const body = useMemo(
    () => new CreatureBody(scene, (asset.extras as { build: Build }).build, { tint: look.tint, finish: look.finish, silk: pet ? silk : 0, youth: pet ? youth : 0, castShadow, receiveShadow }),
    [scene, asset, look.tint, look.finish, pet, silk, youth, castShadow, receiveShadow],
  );
  useEffect(() => () => body.dispose(), [body]);
  return (
    <>
      <primitive object={body.root} dispose={null} />
      <PetLife body={body} act={act} still={look.finish === 'stone'} />
    </>
  );
}

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MathUtils, type Group } from 'three';
import { collectiveHours, dragonStage, type WorldSnapshot } from '@towncoded/shared';
import { SkyDragon } from './AuraTrail';
import { useReducedMotion } from './useReducedMotion';

export function IslandDragon({ world }: { world: WorldSnapshot }) {
  const stage = dragonStage(collectiveHours(world));
  const size = 1.15 + stage*.48;
  const root = useRef<Group>(null);
  const flying = useRef(true);
  const still = useReducedMotion();
  useFrame(({clock, camera}) => {
    const group = root.current;
    if (!group) return;
    const a = still ? 2.6 : clock.elapsedTime * .12;
    const radius = 12 + stage;
    group.position.set(Math.sin(a)*radius, 8 + stage*.6 + Math.sin(a*3)*1.1, Math.cos(a)*radius);
    group.rotation.set(0, a + Math.PI/2, Math.cos(a*3)*.16);
    // With the view close to the island the dragon passed right in front of it and covered half a phone: there it gets smaller, then gone.
    const near = MathUtils.smoothstep(camera.position.distanceTo(group.position), 10, 24);
    group.visible = near > .02;
    group.scale.setScalar(Math.max(near, .02) * size);
  });
  return <group ref={root} scale={size}>
    <SkyDragon still={still} preview={false} walking={flying}/>
  </group>;
}

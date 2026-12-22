import { BathSteam } from './ClanCourtyardModel';
import { graphicAsset } from './graphics';
import { HomeModel } from './HomeModel';

export function ExtensionRoom({ id, motion, night = false }: { id: string; motion: boolean; night?: boolean }) {
  return (
    <>
      <HomeModel url={graphicAsset(`interni/${id}`)!} name={id} night={night} />
      {id === 'room_onsen' && (
        <group position={[-.3, -.2, -.9]}>
          <BathSteam motion={motion} />
        </group>
      )}
    </>
  );
}

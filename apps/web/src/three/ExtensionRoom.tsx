import { BathSteam } from './ClanCourtyardModel';
import { graphicAsset } from './graphics';
import { HomeModel } from './HomeModel';
import { WindowLight } from './WindowLight';

export function ExtensionRoom({ id, motion, night = false }: { id: string; motion: boolean; night?: boolean }) {
  return (
    <>
      <HomeModel url={graphicAsset(`interni/${id}`)!} name={id} night={night} />
      {/* The window of `room_tea()` in scripts/homes/rooms.py. */}
      {id === 'room_tea' && <WindowLight from={.36} to={1.62} low={.72} high={1.55} floor={.066} night={night} />}
      {id === 'room_onsen' && (
        <group position={[-.3, -.2, -.9]}>
          <BathSteam motion={motion} />
        </group>
      )}
    </>
  );
}

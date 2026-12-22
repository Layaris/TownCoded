import { Creature } from './Creature';
import { creatureFor } from './creature';
import { SoftGraphic } from './GraphicAppear';

/** How long each is in the aquarium. They are sculpted one tile long (scripts/creatures/fish.py). */
const LENGTH: Record<string, number> = {
  ebi: 0.3, medaka: 0.3, sawagani: 0.27, carp: 0.42, namazu: 0.44, yamame: 0.38, koi: 0.42, kame: 0.32, dragon_koi: 0.47,
  wakasagi: 0.33, ayu: 0.35, kajika: 0.32, iwana: 0.38, amago: 0.37, sakura_masu: 0.4, hotaru_ika: 0.32,
};

/** A fish of the album, alive: it swims by itself while whoever holds it moves it. */
export function AquariumFishModel({ id }: { id: string }) {
  const look = creatureFor(`fish:${id}`) ?? creatureFor('fish:medaka')!;
  return (
    <group name={`specimen-${id}`} scale={LENGTH[id] ?? 0.35}>
      <SoftGraphic key={look.url} fallback={null}>
        <Creature look={look} pet={false} castShadow={false} receiveShadow={false} />
      </SoftGraphic>
    </group>
  );
}

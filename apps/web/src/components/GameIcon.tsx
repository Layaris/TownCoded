const names = [
  'sun', 'cloudy', 'rain', 'storm', 'fog', 'snow', 'sakura', 'momiji', 'sound', 'mute', 'oni',
  'paper-lamp', 'compass', 'diary', 'key', 'crest', 'castle', 'coins', 'firework', 'ballot',
  'boost-garden', 'boost-fish', 'boost-expedition', 'blackjack', 'limited', 'glow', 'rooms',
  'room_engawa', 'room_tea', 'room_study', 'room_aquarium', 'room_onsen', 'room_sky',
  'gift', 'chat', 'kimono', 'market', 'home', 'chart', 'forge',
  'construction', 'preview', 'shrine', 'attack', 'target', 'rules',
  'map', 'islands', 'trophy', 'rank',
  'carps', 'duel', 'fox', 'dice', 'lotto', 'crate', 'robot',
] as const;

export type GameIconName = (typeof names)[number];

export function GameIcon({ name }: { name: GameIconName }) {
  return <img className="game-icon" src={`/assets/icone-v3/${name}.svg`} alt="" width={24} height={24} />;
}

export function RoomIcon({ id, fallback }: { id: string; fallback: string }) {
  return names.some((name) => name === id) ? <GameIcon name={id as GameIconName} /> : <span aria-hidden="true">{fallback}</span>;
}

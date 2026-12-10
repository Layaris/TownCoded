import { FISH, ITEM_BY_ID, type Look } from '@towncoded/shared';
import type { AquariumFish } from '../api';
import { useLang } from '../i18n';
import './island-view.css';

/** Small flat portrait for devices that cannot show the 3D wardrobe or profile. */
export function PortraitFallback({ look, name }: { look: Look; name?: string }) {
  const long = look.hair === 'long' || look.hair === 'curly_long';
  const curls = look.hair === 'curly' || look.hair === 'curly_long';
  return (
    <div className="portrait-flat">
      <svg viewBox="0 0 96 105" aria-hidden="true">
        <circle cx="48" cy="51" r="40" fill="#e4d8bb" stroke="#ba9d75" strokeWidth="1" />
        {(long || curls) && <path d={long ? 'M25 26Q48 1 71 26L78 74Q48 88 18 74Z' : 'M21 43Q17 22 34 19 48 7 65 20 79 21 76 45Z'} fill={look.hairColor} />}
        <path d="M20 90Q21 69 48 67 76 70 77 90Q59 103 48 101 33 101 20 90Z" fill="#5f8077" />
        <path d="M32 73 47 89 65 73 59 69 48 83 38 69Z" fill="#efdfbc" />
        <ellipse cx="48" cy="43" rx="22" ry="26" fill={look.skin} />
        {look.hair !== 'bald' && <path d={long ? 'M26 43Q20 4 49 15 75 12 74 43 69 41 68 32 52 10 26 43Z'
          : 'M25 40Q22 25 29 20 44 7 66 19 75 20 72 38 65 30 61 29 46 42 42 33 36 41 25 40Z'} fill={look.hairColor} />}
        <ellipse cx="39" cy="46" rx="3.1" ry="4" fill={look.eyes} />
        <ellipse cx="57" cy="46" rx="3.1" ry="4" fill={look.eyes} />
        <circle cx="38" cy="45" r=".89" fill="#f9edd6" />
        <circle cx="56" cy="45" r=".89" fill="#f9edd6" />
        <path d="M44 58q4 4 8 0" fill="none" stroke="#836052" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
      {name && <span className="world-plan-caption">{name}</span>}
    </div>
  );
}

export function RoomFallback({ items, fish, onFish }: {
  items: { slot: number; item: string }[]; fish: AquariumFish[]; onFish?: (id: string) => void;
}) {
  const { t, lang } = useLang();
  return (
    <div className="room-flat" aria-label={t.interior.title}>
      {items.length > 0 && <ul className="room-flat-items">
        {items.map(({ slot, item }) => {
          const found = ITEM_BY_ID.get(item);
          return <li key={slot}><i style={{ background: found?.color ?? '#a29984' }} />{found?.name[lang] ?? item}</li>;
        })}
      </ul>}
      {fish.length > 0 && <div className="room-flat-fish">
        {fish.map(({ entry }) => {
          const found = FISH.find(f => f.id === entry);
          return <button className="btn small" key={entry} onClick={() => onFish?.(entry)}>
            {found?.icon && <span aria-hidden="true">{found.icon}</span>} {found?.name[lang] ?? entry}
          </button>;
        })}
      </div>}
    </div>
  );
}

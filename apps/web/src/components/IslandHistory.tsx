import { useState } from 'react';
import { WORK_BY_ID } from '@towncoded/shared';
import { useLang } from '../i18n';
import { islandReach, workPlace } from '../three/layout';
import { DistrictTerrain } from './DistrictMap';
import { GameIcon, type GameIconName } from './GameIcon';

export type HistoryData = { founded: number; works: { id: string; at: number }[] };

const icons: Record<string, GameIconName> = {
  stone_paths: 'map', paper_lanterns: 'glow', well: 'boost-garden', notice_board: 'rules',
  shrine: 'shrine', ramen_alley: 'market', onsen: 'room_onsen', arcade_hall: 'dice',
  great_torii: 'shrine', sky_pagoda: 'room_sky', sky_bridge: 'islands',
};

export default function IslandHistory({ island, history }: { island: number; history: HistoryData }) {
  const { t, lang } = useLang();
  const h = t.memorial;
  const [step, go] = useState(history.works.length);
  const works = history.works.slice(0, step);
  const selected = works[step - 1];
  const rings = works.some(w => w.id === 'island_ring_3') ? 2 : works.some(w => w.id === 'island_ring_2') ? 1 : 0;
  const radius = islandReach(rings) + 6;
  // Map symbols have a minimum touch area. Nudge colliding labels without moving game coordinates.
  const pins: { x: number; y: number }[] = [];
  const places = works.map(({ id }) => {
    if (!icons[id]) return null;
    const spot = workPlace(id, rings);
    const x = 50 + spot.x * 50 / radius;
    const y = 50 + spot.z * 50 / radius;
    for (let d = 0; d <= 48; d += 3) {
      for (let i = 0; i < 12; i++) {
        const a = Math.PI * i / 6;
        const point = { x: x + d * Math.cos(a), y: y + d * Math.sin(a) };
        if (Math.max(Math.abs(point.x - 50), Math.abs(point.y - 50)) > 44) continue;
        if (pins.some(p => Math.hypot(p.x - point.x, p.y - point.y) < 11.5)) continue;
        pins.push(point);
        return point;
      }
    }
    return { x, y };
  });
  const date = (at: number) => new Date(at).toLocaleDateString(lang, { dateStyle: 'medium' });
  const title = (id: string) => WORK_BY_ID.get(id)?.name[lang] ?? id;
  return <div className="island-history">
    <div className="district-map">
      <DistrictTerrain id={island} radius={radius} rings={rings} season="sakura" homes={[]} />
      {works.map(({ id, at }, index) => {
        const pin = places[index];
        if (!icons[id] || !pin) return null;
        const label = title(id) + ' · ' + date(at);
        return <button key={id} className="district-pin" aria-label={label} title={label} aria-pressed={index === step-1}
          onClick={() => go(index + 1)} style={{ left: pin.x + '%', top: pin.y + '%' }}>
          <GameIcon name={icons[id]!} />
        </button>;
      })}
    </div>
    <div>
      <div aria-live="polite">
        <small>{date(selected?.at ?? history.founded)} · {step}/{history.works.length}</small>
        <h2>{selected ? title(selected.id) : h.founded}</h2>
      </div>
      {history.works.length > 0 && <>
        <input type="range" min={0} max={history.works.length} value={step} aria-label={h.title}
          aria-valuetext={selected ? title(selected.id) : h.founded} onChange={e => go(Number(e.target.value))}/>
        <div className="row">
          <button className="btn small" disabled={!step} onClick={() => go(step - 1)}>← {h.previous}</button>
          <button className="btn small" disabled={step === history.works.length} onClick={() => go(step + 1)}>{h.next} →</button>
        </div>
      </>}
      <p>{h.note}</p>
    </div>
  </div>;
}

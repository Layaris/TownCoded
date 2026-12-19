import { useState } from 'react';
import { WORK_BY_ID } from '@towncoded/shared';
import { useLang } from '../i18n';
import { islandReach, plotPlacement, workPlace } from '../three/layout';
import { DistrictTerrain } from './DistrictMap';
import { GameIcon, type GameIconName } from './GameIcon';

export type HistoryData = { founded: number; homes?: {slot:number; tier:number; at:number}[]; works: { id: string; at: number }[] };

const icons: Record<string, GameIconName> = {
  stone_paths: 'map', paper_lanterns: 'glow', well: 'boost-garden', notice_board: 'rules',
  shrine: 'shrine', ramen_alley: 'market', onsen: 'room_onsen', arcade_hall: 'dice',
  great_torii: 'shrine', sky_pagoda: 'room_sky', sky_bridge: 'islands',
};

export default function IslandHistory({ island, history }: { island: number; history: HistoryData }) {
  const { t, lang } = useLang();
  const h = t.memorial;
  const records = history.homes ?? [];
  const dates = [...new Set([...history.works, ...records].map(row => row.at))].sort((a,b) => a-b);
  const [cursor, go] = useState<number | null>(null);
  const step = Math.min(cursor ?? dates.length,dates.length);
  const atDate = dates[step-1] ?? -Infinity;
  const works = history.works.filter(row => row.at <= atDate);
  const homes = [...new Map(records.filter(row => row.at <= atDate).map(row => [row.slot,row])).values()];
  const rings = works.some(w => w.id === 'island_ring_3') ? 2 : works.some(w => w.id === 'island_ring_2') ? 1 : 0;
  const radius = islandReach(rings) + 6;
  // Map symbols have a minimum touch area. Nudge colliding labels without moving game coordinates.
  const pins = homes.map(({slot}) => {
    const p = plotPlacement(slot);
    return {x: 50+p.x*50/radius, y: 50+p.z*50/radius};
  });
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
  const caption = step === 0 ? h.founded : [
    ...works.filter(row => row.at === atDate).map(row => title(row.id)),
    ...homes.filter(row => row.at === atDate).map(row => `#${row.slot + 1} · ${t.recordHomes.level} ${row.tier}`),
  ].join(' · ');
  return <div className="island-history">
    <div className="district-map">
      <DistrictTerrain id={island} radius={radius} rings={rings} season="sakura" homes={homes.map(row => plotPlacement(row.slot))} />
      {homes.map(({slot,tier,at},i) => <svg key={slot} viewBox="0 0 20 20" aria-label={`#${slot+1} · ${t.recordHomes.level} ${tier}`}
        style={{position:'absolute',left:pins[i]!.x+'%',top:pins[i]!.y+'%',width:'5%',transform:'translate(-50%,-50%)'}}>
        <title>{`#${slot+1} · ${t.recordHomes.level} ${tier} · ${date(at)}`}</title>
        {tier===0 ? <path d="M1 18L10 3L19 18H1ZM8 18L10 12L12 18" fill={at===atDate?'#ff9158':'#ffe2a5'} stroke="#49354a"/> : <>
        <path d="M3 9h14v9H3z" fill="#fff4cd" stroke="#49354a"/>
        <path d="M1 10L10 2l9 8z" fill={at===atDate?'#ff9158':tier>1?'#9a494b':'#436480'} stroke="#443943"/>
        <path d="M8 18v-6h4v6" fill="#744634"/>
        {tier>=3 && <path d="M3 6L10 0L17 6Z" fill="#edb95f" stroke="#443943"/>}
        </>}
      </svg>)}
      {works.map(({ id, at }, index) => {
        const pin = places[index];
        if (!icons[id] || !pin) return null;
        const label = title(id) + ' · ' + date(at);
        return <button key={id} className="district-pin" aria-label={label} title={label} aria-pressed={at === atDate}
          onClick={() => go(dates.indexOf(at) + 1)} style={{ left: pin.x + '%', top: pin.y + '%' }}>
          <GameIcon name={icons[id]!} />
        </button>;
      })}
    </div>
    <div>
      <div aria-live="polite">
        <small>{date(step ? atDate : history.founded)} · {step}/{dates.length}</small>
        <h2>{caption}</h2>
      </div>
      {dates.length > 0 && <>
        <input type="range" min={0} max={dates.length} value={step} aria-label={h.title}
          aria-valuetext={caption} onChange={e => go(Number(e.target.value))}/>
        <div className="row">
          <button className="btn small" disabled={!step} onClick={() => go(step - 1)}>← {h.previous}</button>
          <button className="btn small" disabled={step === dates.length} onClick={() => go(step + 1)}>{h.next} →</button>
        </div>
      </>}
      <p>{records.length ? t.recordHomes.lots + " · " + homes.length + " — " + t.archiveHomes : h.note}</p>
    </div>
  </div>;
}

import { AtlasGames, useHunt } from './AtlasGames';
import { ferryRoute } from '../three/ferry';
import { useEffect, useId, useMemo, useState } from 'react';
import type { SeasonTheme, WorldSnapshot } from '@towncoded/shared';
import { useLang } from '../i18n';
import { MEMORY_STONE, FAIR_Z, ISLAND_R, islandReach, plotPlacement, RINGS, ringSpot, shoreline, WORK_PLACES } from '../three/layout';
import { seeded } from '../three/voxel';
import { GameIcon } from './GameIcon';
import { Modal } from './Modal';
import './district-map.css';

function Departures({world}:{world:WorldSnapshot}) {
  const {t}=useLang();
  const [now,set]=useState(Date.now);
  useEffect(()=>{
    const id=setInterval(()=>set(Date.now()),1000);
    return ()=>clearInterval(id);
  },[]);
  const ferry=ferryRoute(world.islands,world.island.id,now);
  if (!ferry) return null;
  return <div className="atlas-note row" style={{flexWrap:'wrap'}}>
    <GameIcon name="islands"/>
    <b>{t.crossing.title} · {ferry.destination.name}</b>
    <span>{ferry.docked?t.crossing.leaves:t.crossing.arrives} {ferry.seconds} s</span>
    {ferry.docked && <a className="btn small primary" href={`/world/${ferry.destination.id}`}>{t.crossing.visit}</a>}
  </div>;
}

export type MapTarget = { x: number; z: number };

const terrain: Record<SeasonTheme, [string, string, string]> = {
  sakura: ['#acbc9d', '#8caa8e', '#e7aab5'],
  matsuri: ['#a1bd96', '#7da18a', '#648c72'],
  momiji: ['#d9c185', '#a99768', '#ce946c'],
  yuki: ['#e1ebe5', '#baccc4', '#c8dbd3'],
};
const siteIcons = ['market', 'rules', 'shrine'] as const;

export function DistrictTerrain({ id, radius, rings, season, homes }: {
  id: number; radius: number; rings: number; season: SeasonTheme; homes: MapTarget[];
}) {
  const idSeed = useId();
  const [high, low, crown] = terrain[season];
  const coast = useMemo(() => shoreline(ISLAND_R, seeded('isle-' + id)), [id]);
  const lands = RINGS.slice(0, rings);
  const contour = (scale: number) => coast.map(p => `${Math.cos(p.a) * p.d * scale},${Math.sin(p.a) * p.d * scale}`).join(' ');
  return (
    <svg className="district-terrain" viewBox={`-${radius} -${radius} ${radius * 2} ${radius * 2}`} aria-hidden="true">
      <defs>
        <linearGradient id={idSeed} x1="8%" y1="0%" x2="80%" y2="100%">
          <stop stopColor={high} />
          <stop stopColor={low} offset="1" />
        </linearGradient>
        <pattern id={idSeed + '-water'} patternUnits="userSpaceOnUse" width="4" height="4">
          <path d="M.3 2.8c.6-.34 1.15-.34 1.75 0s1.22.34 1.65 0" fill="none" stroke="#a7c9c4" strokeWidth=".08" opacity=".66" />
        </pattern>
      </defs>
      <rect x={-radius} y={-radius} width={radius * 2} height={radius * 2} fill={`url(#${idSeed}-water)`} />
      {[...lands].reverse().map((ring) => (
        <g key={ring.radius}>
          <circle r={ring.outer + .35} cy=".51" fill="#466c6a" opacity=".72" />
          <circle r={ring.outer} fill={`url(#${idSeed})`} stroke="#739588" strokeWidth=".3" />
          <circle r={ring.outer - .69} fill="none" stroke="#ebdec1" strokeWidth=".24" opacity=".78" />
          <circle r={ring.inner + (ring.radius - ring.inner) * .4} fill="none" stroke="#f4e5c4" strokeWidth=".33" strokeDasharray=".15 .43" />
        </g>
      ))}
      <polygon points={contour(1.01)} transform="translate(0 .62)" fill="#3c6669" opacity=".83" />
      <polygon points={contour(1)} fill={`url(#${idSeed})`} stroke="#789788" strokeWidth=".25" />
      <polygon points={contour(.934)} fill="none" stroke="#edf0cb" strokeWidth=".28" opacity=".52" />
      <polygon points={contour(.872)} fill="none" stroke="#e9ebc7" strokeWidth=".19" opacity=".39" />
      {homes.map((h) => (
        <path key={`${h.x},${h.z}`} d={`M${h.x * .36} ${h.z * .36} Q${h.x * .71 - h.z * .025} ${h.z * .71 + h.x * .025} ${h.x} ${h.z}`}
          fill="none" stroke="#f7e9c8" strokeWidth=".31" strokeDasharray=".64 .22" opacity=".81" />
      ))}
      <circle r="4.06" fill="#f1e3be" stroke="#819b83" strokeWidth=".16" />
      <circle r="3.35" fill={high} />
      <path d="M.05 1.8c.35-.39.34-.91.13-1.48L1-.6-.11-.73-.68.03l.72 1.75z" fill="#856652" />
      <path d="M-2.12-.08c-.24-.94.35-1.67 1.24-1.69 .30-.75 1.65-.98 2.11-.13 .95-.12 1.76.37 1.72 1.33l-.42.92-1.38.21-.53.42-.95-.34-1.12.32z"
        fill={crown} stroke="#e8d2bc" strokeWidth=".2" />
      <path d="M-1.72-.2q.72-.63 1.72-.35 .67-.74 1.9-.35" fill="none" stroke="#fff1dd" strokeWidth=".13" opacity=".69" />
    </svg>
  );
}

export function DistrictMap({ world, mine, followed, onGo, onClose }: {
  world: WorldSnapshot; mine: string | null; followed: string[];
  onGo: (at: MapTarget) => void; onClose: () => void;
}) {
  const { t } = useLang();
  const hunt = useHunt();
  const guide = t.memorial;
  const [step, setStep] = useState<number | null>(null);
  const [miss, setMiss] = useState(false);
  const [query, setQuery] = useState('');
  const rings = world.island.rings ?? 0;
  const radius = islandReach(rings) + 2;
  const homes = world.plots.map((plot) => {
    const residents = world.agents.filter((a) => a.ownerTag === plot.ownerTag);
    const resident = residents.find((a) => a.handle === mine) ?? residents[0];
    return {
      name: resident?.name ?? String(plot.slot + 1),
      handle: resident?.handle,
      at: plotPlacement(plot.slot),
      number: plot.slot + 1,
      own: Boolean(mine && resident?.handle === mine),
      followed: Boolean(resident && followed.includes(resident.handle)),
    };
  });
  const sites = rings > 0
    ? RINGS[0].buildings.map((spot, i) => ({ name: t.life.sites[i]!, icon: siteIcons[i]!, at: ringSpot(0, spot) }))
    : world.island.completed.includes('notice_board')
      ? [{ name: t.life.sites[1]!, icon: siteIcons[1], at: WORK_PLACES.notice_board! }]
      : [];
  const own = homes.find(h => h.own);
  const sample = own ?? homes[0];
  const lessons = [
    { id: 'tree', name: guide.plaza, tip: guide.tree, at: { x: 0, z: 0 } },
    ...(sample ? [{ id: String(sample.number), name: sample.number + ' · ' + sample.name, tip: guide.lot, at: sample.at }] : []),
    ...(sites[0] ? [{ id: sites[0].name, name: sites[0].name, tip: guide.site, at: sites[0].at }] : []),
  ];
  const target = step == null ? undefined : lessons[step];
  function visit(id: string, at: MapTarget) {
    if (step === null) return onGo(at);
    if (!target) return;
    setMiss(id !== target.id);
    if (id === target.id) setStep(step + 1);
  }
  const find = query.trim().toLocaleLowerCase();
  const visible = homes.filter(h => `${h.number} ${h.name} ${h.handle ?? ''}`.toLocaleLowerCase().includes(find));
  const shown = new Set(visible.map(h => h.number));
  const coordinates = ({ x, z }: MapTarget) => ({ left: `${50 + x / radius * 50}%`, top: `${50 + z / radius * 50}%` });
  return (
    <Modal title={t.life.map} onClose={onClose}>
      <div className="district-atlas">
        {step == null ? <>
          {!hunt.match && <Departures world={world}/>}
          <AtlasGames world={world} homes={homes} hunt={hunt}/>
          {!hunt.match && <div className="row" style={{ flexWrap: 'wrap' }}>
            <button className="btn small" onClick={() => { setStep(0); setMiss(false); setQuery(''); }}>{guide.tour}</button>
            {world.island.fair && <button className="btn small" onClick={()=>onGo({x:0,z:FAIR_Z})}>{t.fair.tab} · {t.fair[world.island.fair.host]}</button>}
            {world.island.fair && world.island.completed.length>0 && <button className="btn small"
              onClick={()=>onGo({x:MEMORY_STONE.x,z:MEMORY_STONE.z})}>{t.memoryStone} · {world.island.completed.length}</button>}
            <a className="btn small" href={`/diary/${world.island.id}`}>{guide.history}</a>
          </div>}
        </> : <section className="atlas-note district-lesson" aria-live="polite">
          {target ? <>
            <b>{step + 1}/{lessons.length} · {target.name}</b>
            <p>{target.tip}</p>
            <strong>{miss ? guide.again : guide.find}</strong>
          </> : <>
            <b>{guide.finish}</b>
            <button className="btn small primary" onClick={() => onGo(lessons[lessons.length - 1]!.at)}>{guide.visit}</button>
          </>}
          <button className="btn small" onClick={() => setStep(null)}>{guide.exit}</button>
        </section>}
        <div className="district-map" data-rings={rings}>
          <DistrictTerrain id={world.island.id} radius={radius} rings={rings} season={world.season.theme} homes={homes.map(h => h.at)} />
          {step !== null && <button className="district-pin district-tree" title={guide.plaza} aria-label={guide.plaza}
            style={coordinates(lessons[0]!.at)} data-guide={target?.id === 'tree'} onClick={() => visit('tree', lessons[0]!.at)} />}
          {(hunt.match?.homes ?? homes).map(h => (
            <button type="button" key={h.number} title={h.name} aria-label={h.name} style={coordinates(h.at)}
              className="district-pin" data-guide={target?.id === String(h.number)} data-own={h.own} data-followed={h.followed} hidden={!hunt.match && !shown.has(h.number)} onClick={() => hunt.match ? hunt.guess(h.number) : visit(String(h.number), h.at)}>
              {h.number}
            </button>
          ))}
          {!hunt.match && sites.map(site => (
            <button type="button" key={site.name} title={site.name} aria-label={site.name} style={coordinates(site.at)}
              className="district-pin district-landmark" data-guide={target?.id === site.name} onClick={() => visit(site.name, site.at)}><GameIcon name={site.icon} /></button>
          ))}
        </div>
        {!hunt.match && step === null && <>
        <div className="district-search">
          <input className="input" type="search" value={query} onChange={e => setQuery(e.target.value)}
            aria-label={t.life.find} placeholder={t.life.find} />
          {own && <button type="button" className="btn primary" onClick={() => onGo(own.at)}>
            <GameIcon name="home" /> {t.life.home}
          </button>}
        </div>
        {visible.length === 0 && find && <p className="dim district-empty" role="status">{t.life.mapNoResults}</p>}
        <div className="district-directory">
          {visible.map(h => (
            <button type="button" className="btn district-resident" key={h.number} onClick={() => onGo(h.at)}>
              <span className="district-number" data-own={h.own} aria-hidden="true">{h.number}</span>
              <span>{h.name}</span>
              {h.followed && <GameIcon name="rank" />}
            </button>
          ))}
          {sites.map(site => (
            <button type="button" className="btn district-resident" key={site.name} onClick={() => onGo(site.at)}>
              <GameIcon name={site.icon} /> {site.name}
            </button>
          ))}
        </div>
        </>}
      </div>
    </Modal>
  );
}

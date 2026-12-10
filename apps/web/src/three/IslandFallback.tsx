import { useId, useMemo, type KeyboardEvent, type ReactNode } from 'react';
import { WORK_BY_ID, type SeasonTheme, type WorldSnapshot } from '@towncoded/shared';
import { strings } from '../i18n';
import { ISLAND_R, RINGS, WORK_PLACES, islandReach, plotPlacement, ringSpot, shoreline, workPlace } from './layout';
import { seeded } from './voxel';
import type { IslandView } from './WorldScene';
import './island-view.css';

type Point = { x: number; z: number };
type OwnerAction = (ownerTag: string) => void;

const colors: Record<SeasonTheme, [string, string]> = {
  sakura: ['#a8b99b', '#de9eaf'],
  matsuri: ['#a7bb95', '#678f75'],
  momiji: ['#bdb18a', '#bc7a5c'],
  yuki: ['#d7e5e6', '#9daaad'],
};

function Target({ label, activate, children }: { label: string; activate?: () => void; children: ReactNode }) {
  const press = (event: KeyboardEvent<SVGGElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    activate?.();
  };
  return activate ? (
    <g className="island-plan-target" role="button" aria-label={label} tabIndex={0} onKeyDown={press} onClick={activate}>
      <title>{label}</title>
      {children}
    </g>
  ) : <g>{children}</g>;
}

function House({ tier, accent }: { tier: number; accent: string }) {
  return tier === 0 ? (
    <path d="M-1.45 1 0-1.32 1.45 1Z M-.38.97 0 .27.38.97" fill={accent} stroke="#576c66" strokeWidth=".16" />
  ) : <>
    <path d="M-1.16-.61h2.32v1.59h-2.32z" fill="#dfbd96" stroke="#63796d" strokeWidth=".16" />
    <path d="M-1.45-.61 0-1.46 1.45-.61 1.22-.32h-2.44Z" fill={accent} stroke="#526e68" strokeWidth=".18" />
    {tier >= 3 && <path d="M-.96-.97-.10-1.72h.2l.86.75-.17.16H-.79z" fill="#677c7b" />}
    <path d="M-.27.98V.10h.54v.88M-.87.14h.32v.34h-.32M.55.14h.32v.34H.55" fill="#826c62" />
  </>;
}

/** A playable view of the current island when its device cannot create a WebGL context. */
export function IslandFallback({ world, lang, selected, landmark, view, onSelect, onHome }: {
  world: WorldSnapshot; lang: 'en' | 'it'; selected?: string | null; landmark?: Point | null;
  view?: IslandView;
  onSelect?: (handle: string | null) => void; onHome?: OwnerAction;
}) {
  const t = strings(lang);
  const [land, crown] = colors[world.season.theme];
  const rings = world.island.rings ?? 0;
  const reach = islandReach(rings);
  const span = reach + 5.55;
  const owner = world.agents.find(agent => agent.handle === selected)?.ownerTag;
  const house = view === 'houses' ? world.plots.find(plot => plot.ownerTag === owner) ?? world.plots[0] : undefined;
  const focus = landmark ?? (house ? plotPlacement(house.slot) : null);
  const zoom = focus ? 8.5 : span;
  const shift = (value: number) => Math.min(span - zoom, Math.max(zoom - span, value));
  const left = shift(focus?.x ?? 0) - zoom;
  const top = shift(focus?.z ?? 0) - zoom;
  const id = useId();
  const edge = useMemo(() => shoreline(ISLAND_R, seeded('isle-' + world.island.id))
    .map(p => `${Math.cos(p.a) * p.d},${Math.sin(p.a) * p.d}`).join(' '), [world.island.id]);
  const works = world.island.completed.filter(work => WORK_BY_ID.has(work) && WORK_PLACES[work]);
  return (
    <div className="world-plan-fallback" data-close-up={focus ? '' : undefined}>
      <svg className="world-plan-svg" viewBox={`${left} ${top} ${zoom * 2} ${zoom * 2}`}
        role="group" aria-label={t.world.illustratedIsland}>
        <defs>
          <pattern id={id} patternUnits="userSpaceOnUse" width="6" height="5">
            <path d="M.35 2.7q.72-.48 1.44 0t1.44 0m.55 1.55q.62-.43 1.24 0t1.23 0"
              fill="none" stroke="#deefed" opacity=".36" strokeWidth=".1" />
          </pattern>
          <pattern id={id + '-grass'} patternUnits="userSpaceOnUse" width="3.4" height="4.1">
            <path d="M.39 1.3q.20-.44.39 0m.09-.14q.24-.38.44 0m.86 2.19q.22-.45.46.01"
              fill="none" stroke="#607f6e" strokeWidth=".096" opacity=".29" />
          </pattern>
          <radialGradient id={id + '-land'} cx="36%" cy="18%" r="84%">
            <stop stopColor={land} />
            <stop offset="1" stopColor={land} stopOpacity=".78" />
          </radialGradient>
        </defs>
        <rect x={-span} y={-span} width={2 * span} height={2 * span} fill={`url(#${id})`} />
        {RINGS.slice(0, rings).reverse().map(ring => (
          <g key={ring.radius}>
            <circle r={ring.outer + .17} cy=".51" fill="#4c7177" opacity=".68" />
            <circle r={ring.outer} fill={`url(#${id}-land)`} stroke="#708c7e" strokeWidth=".26" />
            <circle r={ring.outer - .84} fill={`url(#${id}-grass)`} />
            <circle r={ring.outer - .67} fill="none" stroke="#e8dfc5" strokeWidth=".19" />
            <circle r={ring.lane} fill="none" stroke="#e6d3ac" strokeWidth=".9" strokeDasharray=".39 .13" />
          </g>
        ))}
        <polygon points={edge} transform="translate(.16 .51)" fill="#52777c" opacity=".82" />
        <polygon points={edge} fill={land} stroke="#758c7e" strokeWidth=".25" />
        <polygon points={edge} fill={`url(#${id}-grass)`} />
        <polygon points={edge} transform="scale(.93)" fill="none" stroke="#e8e6c4" opacity=".62" strokeWidth=".16" />
        {[.57, 3.98].map((angle, i) => {
          const azimuth = Math.PI / 2 - angle;
          return (
            <g key={angle} transform={`rotate(${azimuth * 180 / Math.PI - 90})`}>
              <path d={`M-.69 ${reach - 2.7}q-.98 1.52.35 2.73t.35 2.1q1.53-.26 1.14-2.10-.26-1.52-.48-2.74Z`}
                fill={i === 0 ? '#679a9e' : '#78a8a9'} stroke="#a2cbca" strokeWidth=".17" />
              <path d={`M-.21 ${reach - 2.28}q-.47 1.58.49 2.35t.41 1.49`} fill="none"
                stroke="#cae7df" strokeWidth=".11" opacity=".68" />
            </g>
          );
        })}
        <circle r="5.10" fill="#c9c7a0" />
        <circle r="4.5" fill={land} stroke="#e5d0aa" strokeWidth=".51" strokeDasharray=".59 .14" />
        {world.plots.map(plot => {
          const place = plotPlacement(plot.slot), distance = Math.hypot(place.x, place.z);
          const inFrame = place.x >= left && place.x <= left + 2 * zoom && place.z >= top && place.z <= top + 2 * zoom;
          const pathStart = distance > 30 ? RINGS[1].lane : distance > 20 ? RINGS[0].lane : 4.78;
          const people = world.agents.filter(agent => agent.ownerTag === plot.ownerTag && agent.status !== 'visitor');
          const who = people.find(agent => agent.handle === selected) ?? people[0];
          return (
            <g key={plot.slot}>
              <path d={`M${place.x / distance * pathStart} ${place.z / distance * pathStart}L${place.x} ${place.z}`}
                fill="none" stroke="#e6d1ac" strokeWidth=".54" strokeDasharray=".43 .13" />
              <g transform={`translate(${place.x} ${place.z})`}>
                <rect x="-2.11" y="-1.91" width="4.22" height="3.92" rx=".67" fill="#e5dfbb" opacity=".74" />
                <Target label={t.world.openIslandHouse(who?.name ?? String(plot.slot + 1))}
                  activate={inFrame && onHome && who ? () => onHome(plot.ownerTag) : undefined}>
                  <rect className="island-plan-focus" x="-1.63" y="-1.79" width="3.26" height="2.97" rx=".36" />
                  <House tier={plot.home} accent={plot.color} />
                </Target>
                {who && <Target label={who.name} activate={inFrame && onSelect ? () => onSelect(who.handle) : undefined}>
                  <circle className="island-plan-focus" r=".80" cy="1.44" />
                  <circle cy="1.44" r={who.handle === selected ? .65 : .47} fill={who.handle === selected ? '#a65e67' : '#568070'}
                    stroke="#faf0da" strokeWidth=".15" />
                </Target>}
              </g>
            </g>
          );
        })}
        {works.map(work => {
          const { x, z } = workPlace(work, rings);
          return <g key={work} transform={`translate(${x} ${z})`}>
            <title>{WORK_BY_ID.get(work)?.name[lang]}</title>
            <circle r="1.5" fill="#f3e4bc" stroke="#7f8e76" strokeWidth=".15" />
            {work === 'well' || work === 'onsen' ? (
              <path d="M-.87.34q.33-.3.75 0t.8 0M-.87.75q.33-.3.75 0t.8 0M-.54-.06v-.58m.49.53v-.83m.48.74v-.59"
                fill="none" stroke="#55868c" strokeWidth=".2" strokeLinecap="round" />
            ) : work === 'sky_bridge' ? (
              <path d="M-1-.35h2m-2 .7h2m-1.5-.7v.7m.5-.7v.7m.5-.7v.7"
                fill="none" stroke="#8c694e" strokeWidth=".24" strokeLinecap="round" />
            ) : work === 'notice_board' || work === 'great_torii' ? (
              <path d="M-.98-.55H.98M-.68-.53v1.32M.68-.53v1.32M-.87-.07H.87"
                fill="none" stroke="#995b4c" strokeWidth=".24" strokeLinecap="round" />
            ) : <g transform="scale(.68)"><House tier={work === 'sky_pagoda' ? 3 : 2} accent="#5f867a" /></g>}
          </g>;
        })}
        {rings > 0 && RINGS[0].buildings.map((spot, i) => {
          const p = ringSpot(0, spot);
          return <g key={spot} transform={`translate(${p.x} ${p.z})`}>
            <title>{t.life.sites[i]}</title>
            <rect x="-1.51" y="-1.19" width="3.02" height="2.38" rx=".42" fill="#e5d2a3" />
            <g transform="scale(.81)"><House tier={2} accent={['#ae695b', '#9a8054', '#557e72'][i]!} /></g>
          </g>;
        })}
        <path d="M-.80 1.69-.32-.95.31-.95.58 1.69z" fill="#897062" />
        {[-1.01, 0, 1.04].map((x, i) => (
          <ellipse key={x} cx={x} cy={-.31 - (i % 2) * .72} rx="1.52" ry=".94" fill={crown} stroke="#b09696" strokeWidth=".19" />
        ))}
        {landmark && (
          <g data-destination="" aria-hidden="true" pointerEvents="none" transform={`translate(${landmark.x} ${landmark.z})`}>
            <circle r="2.2" fill="none" stroke="#fae8be" strokeWidth=".51" />
            <circle r="2.2" fill="none" stroke="#794a53" strokeWidth=".22" />
            <path d="M0-2.16C-.25-2.65-1.05-3.18-1.05-3.84a1.05 1.05 0 1 1 2.1 0C1.05-3.18.25-2.65 0-2.16Z"
              fill="#794a53" stroke="#fae8be" strokeWidth=".16" />
            <circle cy="-3.86" r=".33" fill="#fae8be" />
          </g>
        )}
      </svg>
      <span className="world-plan-caption">{t.world.illustratedIsland}</span>
    </div>
  );
}

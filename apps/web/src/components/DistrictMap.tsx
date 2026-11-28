import { useState } from 'react';
import type { WorldSnapshot } from '@towncoded/shared';
import { useLang } from '../i18n';
import { islandReach, plotPlacement, RINGS, ringSpot, WORK_PLACES } from '../three/layout';
import { Modal } from './Modal';

export type MapTarget = { x: number; z: number };
export function DistrictMap({
  world,
  mine,
  followed,
  onGo,
  onClose,
}: {
  world: WorldSnapshot;
  mine: string | null;
  followed: string[];
  onGo: (at: MapTarget) => void;
  onClose: () => void;
}) {
  const { t } = useLang();
  const [query, setQuery] = useState('');
  const radius = islandReach(world.island.rings ?? 0) + 2;
  const homes = world.plots.map((plot) => {
    const resident =
      world.agents.find((a) => a.ownerTag === plot.ownerTag && a.handle === mine) ??
      world.agents.find((a) => a.ownerTag === plot.ownerTag);
    return {
      name: resident?.name ?? String(plot.slot + 1),
      handle: resident?.handle,
      at: plotPlacement(plot.slot),
      number: plot.slot + 1,
    };
  });
  const own = homes.find((h) => h.handle === mine);
  const sites =
    (world.island.rings ?? 0) > 0
      ? RINGS[0].buildings.map((spot, i) => ({ name: t.life.sites[i]!, at: ringSpot(0, spot) }))
      : world.island.completed.includes('notice_board')
        ? [{ name: t.life.sites[1]!, at: WORK_PLACES.notice_board! }]
        : [];
  return (
    <Modal title={t.life.map} onClose={onClose}>
      <div className="stack">
        <div
          className="district-map"
          style={{
            position: 'relative',
            width: 'min(64vw, 32vh)',
            aspectRatio: '1',
            margin: '0 auto',
            borderRadius: '50%',
            background: 'radial-gradient(ellipse at 42% 32%,#91b47f 0%,#638c77 65%,#436b62 100%)',
          }}
        >
          <svg viewBox={`-${radius} -${radius} ${radius * 2} ${radius * 2}`} width="100%" height="100%" aria-hidden="true">
            {[11, ...RINGS.slice(0, world.island.rings ?? 0).map((r) => r.radius)].map((r) => (
              <circle key={r} r={r * 0.96} fill="none" stroke="#eddfb4" strokeWidth=".55" strokeDasharray=".65 .4" />
            ))}
            {homes.map((h) => (
              <line key={h.number} x1="0" y1="0" x2={h.at.x * 0.96} y2={h.at.z * 0.96} stroke="#e2d4a4" strokeWidth=".44" />
            ))}
            <circle r="3.7" fill="#3b7260" />
            <circle r="2.4" cx="-.55" cy="-.4" fill="#eeb9bf" />
            <circle r="1.7" cx="1" cy=".5" fill="#df9eaa" />
          </svg>
          {homes.map((h) => (
            <button
              key={h.number}
              title={h.name}
              aria-label={h.name}
              onClick={() => onGo(h.at)}
              style={{
                position: 'absolute',
                left: 50 + (h.at.x / radius) * 48 + '%',
                top: 50 + (h.at.z / radius) * 48 + '%',
                transform: 'translate(-50%,-50%)',
                borderRadius: 12,
                padding: '2px 5px',
                minWidth: 19,
                fontWeight: 700,
                color: '#213f3e',
                background: h.handle === mine ? '#ffcf85' : '#fff1d9',
                border: '1px solid #577b67',
                cursor: 'pointer',
              }}
            >
              {h.number}
            </button>
          ))}
          {sites.map((s, i) => (
            <button
              key={s.name}
              aria-label={s.name}
              onClick={() => onGo(s.at)}
              style={{
                position: 'absolute',
                left: 50 + (s.at.x / radius) * 48 + '%',
                top: 50 + (s.at.z / radius) * 48 + '%',
                transform: 'translate(-50%,-50%)',
                borderRadius: 8,
              }}
            >
              {['🏮', '📜', '⛩️'][sites.length === 1 ? 1 : i]}
            </button>
          ))}
        </div>
        {own && (
          <button className="btn primary" onClick={() => onGo(own.at)}>
            {t.life.home}
          </button>
        )}
        <input
          className="input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t.life.find}
          placeholder={t.life.find}
        />
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {homes
            .filter((h) => (h.name + ' ' + h.handle).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
            .map((h) => (
              <button className="btn small" key={h.number} onClick={() => onGo(h.at)}>
                {h.handle && followed.includes(h.handle) ? '★ ' : ''}
                {h.number} · {h.name}
              </button>
            ))}
          {sites.map((site) => (
            <button className="btn small" key={site.name} onClick={() => onGo(site.at)}>
              {site.name}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}

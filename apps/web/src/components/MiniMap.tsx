import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { RING_TINT, type WorldSnapshot } from '@towncoded/shared';
import { useLang } from '../i18n';
import { islandReach, plotToWorld } from '../three/layout';
import { mapMarks } from '../three/mapMarks';
import { ghost, myGame } from '../three/playground';
import { doorsOf, landUnder, type Steering } from '../three/walkGround';
import { walkers } from '../three/walkers';

type Size = 'small' | 'big' | 'off';
const KEY = 'tc_map';
const saved = (): Size => {
  try {
    return localStorage.getItem(KEY) === 'off' ? 'off' : 'small';
  } catch {
    return 'small';
  }
};
/** Tiles from the spirit to the rim of the small map. */
const NEAR = 13;
const ICON = { fish: '🎣', cast: '🌊', omikuji: '⛩️', games: '🎲' } as const;

/** Homes, friends, who is walking and the lanterns of the run, in a corner of the walk. Up is where the view looks. */
export function MiniMap({ handle, world, steering, friends }: { handle: string; world: WorldSnapshot; steering: MutableRefObject<Steering>; friends: string[] }) {
  const { t } = useLang();
  const w = t.walk.map;
  const [size, setSize] = useState<Size>(saved);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ground = useMemo(() => paintGround(world), [world.island.id, world.island.rings]);
  const places = useMemo(() => {
    const me = world.agents.find((a) => a.handle === handle);
    return {
      homes: world.plots.map((p) => {
        const at = plotToWorld(p.slot, 0, -1.1);
        const who = world.agents.find((a) => a.ownerTag === p.ownerTag && a.status !== 'visitor');
        return { x: at.x, z: at.z, mine: !!me && p.ownerTag === me.ownerTag, friend: !!who && friends.includes(who.handle) };
      }),
      doors: doorsOf(world, handle).flatMap((d) => (d.kind in ICON ? [{ x: d.x, z: d.z, icon: ICON[d.kind as keyof typeof ICON] }] : [])),
    };
  }, [world, handle, friends]);

  const choose = (next: Size) => {
    setSize(next);
    try {
      localStorage.setItem(KEY, next === 'off' ? 'off' : 'small');
    } catch {
      // private window
    }
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.('input,select,textarea,[aria-modal=true]')) return;
      setSize((s) => (s === 'small' ? 'big' : 'small'));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  useEffect(() => {
    const el = canvas.current;
    const c = el?.getContext('2d');
    if (!el || !c || size === 'off') return;
    const big = size === 'big';
    const draw = () => {
      const px = el.clientWidth;
      if (!px || document.hidden) return;
      const dpr = Math.min(2, devicePixelRatio || 1);
      if (el.width !== px * dpr) el.width = el.height = px * dpr;
      const me = walkers.get(handle);
      const half = px / 2;
      const reach = big ? ground.reach : NEAR;
      const k = half / reach;
      const [cx, cz] = big || !me ? [0, 0] : [me.x, me.z];
      const yaw = steering.current.yaw;
      const cos = Math.cos(yaw), sin = Math.sin(yaw);
      const put = (x: number, z: number): [number, number] => {
        const dx = x - cx, dz = z - cz;
        return [half + (dx * cos - dz * sin) * k, half + (dx * sin + dz * cos) * k];
      };
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, px, px);
      c.save();
      c.beginPath();
      c.arc(half, half, half, 0, 7);
      c.clip();
      c.fillStyle = '#173f52';
      c.fillRect(0, 0, px, px);
      // The island is painted once; here it is only turned and moved.
      const [ox, oy] = put(0, 0);
      c.save();
      c.translate(ox, oy);
      c.rotate(yaw);
      const wide = ground.reach * 2 * k;
      c.drawImage(ground.image, -wide / 2, -wide / 2, wide, wide);
      c.restore();
      const unit = big ? 1.25 : 1;
      const icon = (text: string, x: number, y: number, s: number) => {
        c.font = `${s * unit}px 'TownCoded Symbols', serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = '#fff';
        c.fillText(text, x, y);
      };
      const dot = (x: number, y: number, r: number, color: string, line = '#173541') => {
        c.beginPath();
        c.arc(x, y, r * unit, 0, 7);
        c.fillStyle = color;
        c.fill();
        c.lineWidth = 1.5;
        c.strokeStyle = line;
        c.stroke();
      };
      /** Out of the picture: on the rim, in its direction. */
      const rim = ([x, y]: [number, number], edge = 9): [number, number] => {
        const far = Math.hypot(x - half, y - half), most = half - edge;
        return far <= most ? [x, y] : [half + ((x - half) / far) * most, half + ((y - half) / far) * most];
      };
      for (const d of places.doors) icon(d.icon, ...put(d.x, d.z), 13);
      for (const h of places.homes) {
        const [x, y] = h.mine ? rim(put(h.x, h.z)) : put(h.x, h.z);
        house(c, x, y, (h.mine ? 7 : 5) * unit, h.mine ? '#ffcf5a' : h.friend ? '#ff8fae' : '#f3e6cf');
      }
      const game = myGame();
      const run = steering.current.run;
      if (run) {
        const next = run.gates[run.next + 1];
        const now = run.gates[run.next];
        if (next) dot(...put(next.x, next.z), 4, '#ffe8bd88');
        if (now) dot(...rim(put(now.x, now.z)), 6, now.high ? '#ff7fa8' : '#ffc65c', '#fff');
      }
      if (game?.g.kind === 'hill' && game.g.hill) icon('👑', ...rim(put(game.g.hill.x, game.g.hill.z)), 15);
      if (game?.g.kind === 'ghost') icon('👻', ...rim(put(ghost.x, ghost.z)), 15);
      if (!run && !game) for (const m of mapMarks.values()) icon(m.icon, ...(m.far ? rim(put(m.x, m.z)) : put(m.x, m.z)), 15);
      // Hide and seek: the map tells nothing.
      if (game?.g.kind !== 'hide')
        for (const [who, at] of walkers) {
          if (who === handle || at.y < -2) continue;
          const friend = friends.includes(who);
          dot(...(friend ? rim(put(at.x, at.z)) : put(at.x, at.z)), 4.5, friend ? '#ff6f9c' : '#8fe3ff', '#fff');
        }
      if (me) {
        const [x, y] = put(me.x, me.z);
        c.save();
        c.translate(x, y);
        c.rotate(yaw - me.yaw + Math.PI);
        c.beginPath();
        c.moveTo(0, -8 * unit);
        c.lineTo(5.6 * unit, 6 * unit);
        c.lineTo(0, 3 * unit);
        c.lineTo(-5.6 * unit, 6 * unit);
        c.closePath();
        c.fillStyle = '#fff';
        c.fill();
        c.lineWidth = 1.8;
        c.strokeStyle = '#c2352b';
        c.stroke();
        c.restore();
      }
      c.restore();
    };
    draw();
    const id = setInterval(draw, 66);
    return () => clearInterval(id);
  }, [size, ground, places, friends, handle, steering]);

  if (size === 'off') return <button className="walk-map-open" aria-label={w.open} title={`${w.open} (M)`} onClick={() => choose('small')}>🗺️</button>;
  return (
    <div className="walk-map" data-size={size}>
      <button aria-label={size === 'big' ? w.small : w.big} title={`${size === 'big' ? w.small : w.big} (M)`} aria-expanded={size === 'big'} onClick={(e) => {
        choose(size === 'big' ? 'small' : 'big');
        e.currentTarget.blur();
      }}><canvas ref={canvas} /></button>
      {size === 'big' && (
        <>
          <ul>
            {([['#ffcf5a', w.mine], ['#ff8fae', w.friends], ['#8fe3ff', w.others]] as const).map(([color, text]) => <li key={text}><i style={{ background: color }} />{text}</li>)}
          </ul>
          <button className="walk-map-hide" onClick={() => choose('off')}>{w.hide}</button>
        </>
      )}
    </div>
  );
}

function house(c: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  c.beginPath();
  c.moveTo(x - s * 1.15, y - s * 0.1);
  c.lineTo(x, y - s * 1.1);
  c.lineTo(x + s * 1.15, y - s * 0.1);
  c.lineTo(x + s * 0.8, y - s * 0.1);
  c.lineTo(x + s * 0.8, y + s * 0.85);
  c.lineTo(x - s * 0.8, y + s * 0.85);
  c.lineTo(x - s * 0.8, y - s * 0.1);
  c.closePath();
  c.lineJoin = 'round';
  c.fillStyle = color;
  c.lineWidth = 1.6;
  c.strokeStyle = '#173541';
  c.stroke();
  c.fill();
}

/** The land seen from above, with the same shore the spirit can fall from. */
function paintGround(world: WorldSnapshot): { image: HTMLCanvasElement; reach: number } {
  const land = landUnder(world);
  const reach = islandReach(world.island.rings ?? 0) + 1.5;
  const image = document.createElement('canvas');
  const n = (image.width = image.height = 440);
  const c = image.getContext('2d');
  if (!c) return { image, reach };
  const shape = (cut: number) => {
    c.beginPath();
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      let d = reach;
      while (d > 1 && !land(Math.cos(a) * d, Math.sin(a) * d)) d -= 0.15;
      d = ((d - cut) / reach) * (n / 2);
      c.lineTo(n / 2 + Math.cos(a) * d, n / 2 + Math.sin(a) * d);
    }
    c.closePath();
    c.fill();
  };
  c.fillStyle = '#e9d6a4';
  shape(0);
  const at = (v: number) => n / 2 + (v / reach) * (n / 2);
  const tiles = (v: number) => (v / reach) * (n / 2);
  // Each ring of land in the colour of its theme, from the shore inwards.
  const grass = '#76ae66', tint = (ring: number) => {
    const theme = world.island.ringThemes?.[ring];
    return theme ? RING_TINT[theme] : grass;
  };
  const rings = world.island.rings ?? 0;
  c.fillStyle = rings ? tint(rings - 1) : grass;
  shape(0.7);
  for (let ring = rings - 2; ring >= -1; ring--) {
    c.fillStyle = ring < 0 ? grass : tint(ring);
    c.beginPath();
    c.arc(n / 2, n / 2, tiles(islandReach(ring + 1) - 0.7), 0, 7);
    c.fill();
  }
  c.strokeStyle = '#dcc794';
  c.lineWidth = tiles(0.9);
  for (const p of world.plots) {
    const to = plotToWorld(p.slot, 0, 2);
    c.beginPath();
    c.moveTo(n / 2, n / 2);
    c.lineTo(at(to.x), at(to.z));
    c.stroke();
  }
  c.fillStyle = '#dcc794';
  c.beginPath();
  c.arc(n / 2, n / 2, tiles(4.6), 0, 7);
  c.fill();
  // The great tree.
  c.fillStyle = '#f2a7bd';
  c.strokeStyle = '#c97891';
  c.lineWidth = 3;
  c.beginPath();
  c.arc(n / 2, n / 2, tiles(1.7), 0, 7);
  c.fill();
  c.stroke();
  return { image, reach };
}

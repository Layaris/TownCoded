import { WalkSign } from './WalkSign';
import { useEffect, useRef, useState } from 'react';
import { RULES, type ArcadeView } from '@towncoded/shared';
import { useLang } from '../i18n';
import { togetherSound } from '../sfx';
import { isleAct } from './IsleCall';

/** The little screen, in its own pixels. */
const W = 96, H = 120;
interface Drop { x: number; y: number; v: number; kind: 'lamp' | 'gold' | 'oni'; sway: number }

const FONT_LAMP = ['..kk..', '.rrrr.', 'rryyrr', 'rryyrr', '.rrrr.', '..kk..'];
const FONT_ONI = ['o....o', 'oppppo', 'pwppwp', 'pkppkp', 'pwwwwp', '.pppp.'];
const INK: Record<string, string> = { k: '#2a1830', r: '#ff5a4d', y: '#ffe08a', o: '#ffd166', p: '#7c4dff', w: '#ffffff', g: '#ffcf3f', l: '#fff6c8' };
const stamp = (g: CanvasRenderingContext2D, art: string[], x: number, y: number, swap?: Record<string, string>) =>
  art.forEach((row, j) => [...row].forEach((c, i) => {
    if (c === '.') return;
    g.fillStyle = INK[swap?.[c] ?? c]!;
    g.fillRect(Math.round(x) + i, Math.round(y) + j, 1, 1);
  }));

/** The game inside the arcade cabinet of a garden: thirty seconds to catch the lanterns that fall. The best of the day stays on the screen. */
export function ArcadeGame({ handle, slot, spot, onClose }: { handle: string; slot: number; spot: number; onClose: () => void }) {
  const { t } = useLang();
  const w = t.company.arcade;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'ready' | 'go' | 'over'>('ready');
  const [score, setScore] = useState(0);
  const [view, setView] = useState<ArcadeView | null>(null);
  const push = useRef(0);
  const finger = useRef<number | null>(null);
  const live = useRef(true);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    live.current = true;
    void isleAct<ArcadeView>(handle, { step: 'arcade', slot, spot }).then((v) => live.current && setView(v)).catch(() => undefined);
    return () => {
      live.current = false;
    };
  }, [handle, slot, spot]);
  const start = () => {
    setScore(0);
    setView((v) => v && { ...v, record: false });
    setPhase('go');
  };
  const state = useRef({ phase, start });
  state.current = { phase, start };
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const side = e.code === 'ArrowLeft' || e.code === 'KeyA' ? -1 : e.code === 'ArrowRight' || e.code === 'KeyD' ? 1 : 0;
      if (side) push.current = side;
      else if (e.code === 'Escape') close.current();
      else if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') && !e.repeat && state.current.phase !== 'go') state.current.start();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    const up = (e: KeyboardEvent) => {
      if ((push.current < 0 && /^(ArrowLeft|KeyA)$/.test(e.code)) || (push.current > 0 && /^(ArrowRight|KeyD)$/.test(e.code))) push.current = 0;
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
    };
  }, []);
  useEffect(() => {
    const g = canvas.current?.getContext('2d');
    if (!g) return;
    let raf = 0, last = performance.now(), points = 0, chain = 0, stun = 0, spawn = 0.3, x = W / 2;
    const began = last;
    const drops: Drop[] = [];
    const pops: { x: number; y: number; at: number; text: string }[] = [];
    const stars = Array.from({ length: 26 }, (_, i) => [(i * 37) % W, (i * 53) % 84, i % 3]);
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const gone = now - began;
      const left = RULES.together.arcadeMs - gone;
      const go = phase === 'go' && left > 0;
      if (go) {
        stun = Math.max(0, stun - dt);
        if (finger.current != null) x += Math.max(-150 * dt, Math.min(150 * dt, finger.current - x));
        else if (!stun) x += push.current * 92 * dt;
        x = Math.max(9, Math.min(W - 9, x));
        spawn -= dt;
        if (spawn <= 0) {
          const hard = gone / RULES.together.arcadeMs;
          spawn = 0.62 - hard * 0.32;
          const roll = Math.random();
          drops.push({ x: 8 + Math.random() * (W - 16), y: -8, v: 34 + hard * 40 + Math.random() * 14, kind: roll < 0.12 ? 'gold' : roll < 0.12 + 0.14 + hard * 0.14 ? 'oni' : 'lamp', sway: Math.random() * 6 });
        }
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i]!;
          d.y += d.v * dt;
          const caught = d.y > 96 && d.y < 108 && Math.abs(d.x - x) < 11;
          if (!caught && d.y < H) continue;
          drops.splice(i, 1);
          if (!caught) {
            if (d.kind !== 'oni') chain = 0;
            continue;
          }
          if (d.kind === 'oni') {
            chain = 0;
            stun = 0.7;
            points = Math.max(0, points - 3);
            pops.push({ x: d.x, y: 92, at: now, text: '-3' });
            togetherSound('miss');
          } else {
            const n = (d.kind === 'gold' ? 5 : 1) + (++chain % 10 === 0 ? 3 : 0);
            points += n;
            pops.push({ x: d.x, y: 92, at: now, text: `+${n}` });
            togetherSound('coin', 0.8, chain);
          }
          setScore(points);
        }
      }
      g.fillStyle = '#17123a';
      g.fillRect(0, 0, W, H);
      for (const [sx, sy, k] of stars) {
        g.fillStyle = Math.sin(now / 400 + sx!) > 0.2 ? '#6d63b8' : '#463d86';
        g.fillRect(sx!, sy!, k ? 1 : 2, 1);
      }
      g.fillStyle = '#241c55';
      for (let i = 0; i < 5; i++) {
        g.fillRect(i * 22 - 4, 98 - (i % 2) * 6, 18, 14 + (i % 2) * 6);
        g.fillRect(i * 22 - 7, 97 - (i % 2) * 6, 24, 2);
      }
      g.fillStyle = '#3a2b6e';
      g.fillRect(0, 110, W, 10);
      for (const d of drops) {
        const at = d.x - 3 + Math.sin(now / 260 + d.sway) * 1.6;
        if (d.kind === 'oni') stamp(g, FONT_ONI, at, d.y);
        else stamp(g, FONT_LAMP, at, d.y, d.kind === 'gold' ? { r: 'g', y: 'l' } : undefined);
      }
      // The little spirit with its basket.
      const px = Math.round(x) + (stun ? Math.round(Math.sin(now / 25)) : 0);
      g.fillStyle = '#8a5a34';
      g.fillRect(px - 9, 103, 18, 2);
      g.fillStyle = '#c98d4f';
      g.fillRect(px - 8, 105, 16, 4);
      g.fillStyle = '#a8713c';
      for (let i = -7; i < 8; i += 3) g.fillRect(px + i, 105, 1, 4);
      g.fillStyle = '#ffe9d2';
      g.fillRect(px - 3, 109, 6, 4);
      g.fillStyle = stun ? '#ff5a4d' : '#2a1830';
      g.fillRect(px - 2, 110, 1, 2);
      g.fillRect(px + 1, 110, 1, 2);
      g.fillStyle = '#e4506b';
      g.fillRect(px - 4, 113, 8, 5);
      g.font = '700 9px ui-monospace,monospace';
      g.textAlign = 'center';
      for (const p of pops) if (now - p.at < 600) {
        g.fillStyle = p.text.startsWith('-') ? '#ff8f85' : '#ffe9a3';
        g.fillText(p.text, p.x, p.y - (now - p.at) / 45);
      }
      if (phase === 'go') {
        g.fillStyle = '#0b0820';
        g.fillRect(4, 4, W - 8, 4);
        g.fillStyle = left < 6000 ? '#ff5a4d' : '#7ee0ff';
        g.fillRect(4, 4, Math.max(0, (W - 8) * (left / RULES.together.arcadeMs)), 4);
        if (left <= 0) {
          setPhase('over');
          void isleAct<ArcadeView>(handle, { step: 'arcade', slot, spot, score: Math.min(points, RULES.together.arcadeMax) }).then((v) => {
            if (!live.current) return;
            setView(v);
            if (v.record) togetherSound('friend');
          }).catch(() => undefined);
          return;
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [phase, handle, slot, spot]);
  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    finger.current = ((e.clientX - box.left) / box.width) * W;
  };
  return (
    <div className="arcade" role="dialog" aria-label={w.title}>
      <section>
        <header><b>{w.title}</b><button aria-label={t.fight.close} onClick={onClose}><WalkSign of="close" /></button></header>
        <div className="arcade-screen">
          <canvas ref={canvas} width={W} height={H} onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            point(e);
          }} onPointerMove={(e) => finger.current != null && point(e)} onLostPointerCapture={() => void (finger.current = null)} />
          {phase === 'go' ? <output>{score}</output> : (
            <div className="arcade-over">
              {phase === 'over' && <strong>{score}</strong>}
              <p>{phase === 'over' ? (view?.record ? w.record : view?.top ? w.beat(view.top.name, view.top.score) : '') : w.how}</p>
              {phase === 'ready' && view?.top && <p>{w.today(view.top.name, view.top.score)}</p>}
              <button className="walk-gold" onClick={start}>{phase === 'over' ? w.again : w.start}</button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

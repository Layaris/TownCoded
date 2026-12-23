// Development-only page (not part of the production build): a floor of the Upside-down Pagoda as if a server had opened it.
//   /pit-play.html?floor=1..6&week=2851   window.ready is true when it can be photographed
import { useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { RULES, abyssFloor, type FoeKind, type HeroView } from '@towncoded/shared';
import { LangProvider } from '../i18n';
import AbyssStage from '../components/AbyssStage';
import { trialWorld, ME } from '../pages/trialWorld';
import { newSteering } from '../three/walkGround';
import { hearAbyss } from '../three/abyss';

const query = new URLSearchParams(location.search);
const floor = Number(query.get('floor') ?? 1), week = Number(query.get('week') ?? 2851);
const { plan, boss } = abyssFloor(week, floor - 1);
const KINDS: Record<string, FoeKind[]> = { lanterns: ['lantern', 'umbrella', 'wisp', 'lantern'], bridges: ['crow', 'crow', 'lantern'], twins: ['red', 'blue'], dark: ['wisp', 'armour', 'wisp'], parade: ['umbrella', 'armour', 'lantern', 'crow', 'wisp'], boss: [boss] };
const hero = (handle: string, name: string, aura: string | null): HeroView => ({ handle, name, aura, style: 'fists', hp: 80, max: 100, ki: 40, state: 'up', lifts: 1, charm: true, ofuda: [], picked: false });
const who = [hero(ME, 'Tu', null), hero('trial-Hoshi', 'Hoshi', 'aura_golden')];
const { start } = plan, kinds = KINDS[plan.kind]!;
// In front of who comes in, on boards that exist.
const ahead = (far: number, side: number) => ({ x: start.x + Math.sin(start.yaw) * far + Math.cos(start.yaw) * side, z: start.z + Math.cos(start.yaw) * far - Math.sin(start.yaw) * side });
const foes = kinds.map((kind, i) => ({ k: 'foe' as const, slot: RULES.abyss.party + i, kind, ...ahead(plan.kind === 'boss' ? 8 : 5 + (i % 2) * 2, plan.kind === 'boss' ? 0 : (i - (kinds.length - 1) / 2) * (plan.kind === 'twins' ? 4 : 1.9)), hp: 80, max: 100 }));
hearAbyss({ type: 'abyss', me: 0, v: { id: 1, week, hard: false, phase: 'play', left: 600_000, floor, who, foes: foes.length, gone: [], fires: [], lamp: null, ms: 0 }, foes });
setInterval(() => {
  const by = ahead(1.2, 1.6);
  hearAbyss({ type: 'abyss_at', f: foes.map((f, i) => [f.slot, f.x * 100, f.z * 100, 0, (start.yaw + Math.PI) * 100, i % 2 ? 2 : 0]), p: [[1, by.x * 100, by.z * 100, 0, start.yaw * 100]] });
}, 400);
const zone = () => {
  const at = ahead(3.2, -0.4);
  hearAbyss({ type: 'abyss_fx', e: [{ k: 'danger', id: 1, by: foes[0]!.slot, shape: { s: 'disc', ...at, r: 1.7 }, look: 'fire', ms: 60_000, stay: 1000 }] });
};
function Page() {
  const steering = useRef(newSteering()), world = useMemo(() => trialWorld(0, 'Tu', 'spring' as never), []);
  return <AbyssStage me={ME} world={world} steering={steering} covered={false} />;
}
(window as { zone?: () => void }).zone = zone;
createRoot(document.getElementById('root')!).render(<LangProvider><Page /></LangProvider>);

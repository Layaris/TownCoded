// Development-only page (not part of the production build): the stages that need an account, without a server.
//   /rooms.html?show=home&floor=0..2&x=1   &show=taiko&week=1 (weeks from now: song, season, hour)   &show=bow   &show=court   &show=graves&n=9   (&dark=1 for the night, &lite=1, &season=yuki)
import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HOME_ROOMS, townWeek } from '@towncoded/shared';
import type { Interior } from '../api';
import { ME, trialWorld } from '../pages/trialWorld';
import { HomeWalk, OPENING, preload, reachOf } from '../three/HomeWalk';
import { homePlan } from '../three/homePlan';
import { enterHome } from '../three/indoors';
import { ClanCourtyard } from '../three/ClanCourtyard';
import { GraveyardStage } from '../three/GraveyardStage';
import { TaikoScene } from '../three/TaikoScene';
import { YabusameScene } from '../three/YabusameScene';
import { newDrumming } from '../three/taiko';
import { newGallop } from '../three/yabusame';
import { newSteering, type Body } from '../three/walkGround';
import { LangProvider, initialLang, loadWords } from '../i18n';
import { ThemeProvider } from '../theme';

const query = new URLSearchParams(location.search), show = query.get('show') ?? 'home', lite = query.has('lite');
if (query.has('dark')) localStorage.setItem('tc_theme', 'dark'); // before the theme is read
const world = trialWorld(0, 'Prova', (query.get('season') ?? 'sakura') as never), me = world.agents[0]!;
const goods = ['bonsai', 'stone_lantern', 'arcade_cabinet', 'golden_lantern', 'paired_lantern', 'sakura_tree', 'koi_pond', 'kitsune', 'bamboo'];
const data: Interior = {
  handle: ME, name: 'Prova', home: 4, slots: 8, floors: [1, 2], rooms: HOME_ROOMS.map(({ id, floor, firstSlot, slots }) => ({ id, floor, firstSlot, slots })),
  items: [...Array.from({ length: 7 }, (_, i) => i), 100, 101, 110, 112, 120, 121, 130, 140, 141, 150, 152].map((slot, i) => ({ slot, item: goods[i % goods.length]!, serial: null, inventoryId: i })),
} as Interior;

function Home() {
  const [plan] = useState(() => { preload(data); return homePlan(data, reachOf); });
  const steering = useRef(newSteering());
  const floor = Number(query.get('floor') ?? 0);
  const [body] = useState(() => {
    Object.assign(steering.current, OPENING, { looked: Infinity, distance: Number(query.get('near') ?? OPENING.distance), yaw: Number(query.get('yaw') ?? 0), pitch: Number(query.get('pitch') ?? OPENING.pitch) });
    const f = plan.floors[floor]!, x = query.has('x') ? f.x0 + Number(query.get('x')) * (f.x1 - f.x0) : plan.start.x;
    const b = { ...plan.start, x, z: floor || query.has('x') ? f.z + Number(query.get('z') ?? 1) : plan.start.z, y: 0, speed: 0, vx: 0, vy: 0, vz: 0, grounded: true, local: true, seen: 0, slow: 0.86 } as Body;
    enterHome(ME, ME, b);
    return b;
  });
  return <HomeWalk data={data} plan={plan} world={world} handle={ME} body={body} steering={steering} floor={floor} still={false} paused={false} lite={lite} onReady={() => {}} onOut={() => {}} onNear={() => {}} onStairs={() => {}} />;
}
function Stage() {
  const week = townWeek(Date.now()) + Number(query.get('week') ?? 0);
  const [d] = useState(() => newDrumming(week)), [g] = useState(() => newGallop(week));
  if (show === 'taiko') return <TaikoScene d={d} world={world} agent={me} lite={lite} onReady={() => {}} />;
  if (show === 'bow') return <YabusameScene g={g} world={world} agent={me} lent lite={lite} onReady={() => {}} />;
  if (show === 'graves') {
    const ais = ['claude', 'chatgpt', 'gemini', 'copilot', 'cursor', 'grok', 'mistral', 'other'], n = Number(query.get('n') ?? 9);
    const tombs = Array.from({ length: n }, (_, i) => ({ id: i, label: null, model: ais[i % ais.length]!, minutes: [50, 900, 9000, 90000][i % 4]!, bornAt: 0, diedAt: 1, spirit: { handle: ME, name: 'Prova' } }));
    return <GraveyardStage tombs={tombs} selected={1} onSelect={() => {}} labels={(t) => t.model} cols={Number(query.get('cols') ?? 6)} />;
  }
  return <ClanCourtyard visible clan={{ tag: 'PRV', color: '#3e63dd', emblem: 'crane', buildings: ['dojo', 'onsen', 'pond'], ribbons: { cup: 1 } } as never} />;
}
await loadWords(initialLang());
createRoot(document.getElementById('root')!).render(<ThemeProvider><LangProvider>{show === 'home' ? <Home /> : <Stage />}</LangProvider></ThemeProvider>);

// What scenes.mjs photographs: each function runs inside the page.

/** Two spirits face each other: ours (seen from behind) and a neighbour. */
async function duel({ aura = null, aura2 = null, style = 'fists', style2 = 'fists', far = 4.4, move, ki = 40, spot = [0, 9.2], other = 'trial-Hoshi' }) {
  const [F, W] = await Promise.all([import('/src/three/fights.ts'), import('/src/three/walkers.ts')]);
  const me = 'trial-you', [x, z] = spot;
  F.steerFighter(me, () => {});
  const f = {
    id: 7, who: [{ handle: me, name: '', aura, style, move }, { handle: other, name: '', aura: aura2, style: style2 }], phase: 'ready', round: 1, left: 9e6,
    hp: [100, 100], ki: [ki, 40], wins: [0, 0], picked: [true, true], spots: [[x - far / 2, z], [x + far / 2, z]], end: null,
  };
  const stand = () => W.hearWalker(other, [(x + far / 2) * 100, z * 100, 0, -157]);
  stand();
  setInterval(stand, 1500);
  F.hearFight({ type: 'fight', f });
  await new Promise((r) => setTimeout(r, 2500));
  F.hearFight({ type: 'fight', f: { ...f, phase: 'go' } });
  await new Promise((r) => setTimeout(r, 2500));
  window.duel = { F, f, say: (e) => F.tell({ who: f.who, ki: f.ki, me: 0, go: true, duel: F.liveFights()[0] }, e) };
}
/** Says what happens, then stops the clock of the duel `after` seconds later. */
async function moment({ say = [], after, ki }) {
  const { F, f } = window.duel;
  const { saySlam } = await import('/src/three/duelMotion.ts');
  const tell = (e) => (e.k === 'slam' ? saySlam(e.handle, e.at, e.hard) : window.duel.say(e));
  if (ki !== undefined) f.ki[0] = ki;
  F.clock.stopUntil = 0;
  const from = F.clock.t;
  let next = 0;
  await new Promise((done) => {
    const tick = () => {
      const t = F.clock.t - from;
      while (next < say.length && t >= say[next][0]) tell(say[next++][1]);
      F.clock.stopUntil = 0;
      if (t >= after) {
        F.clock.stopUntil = Infinity;
        F.shake.power = 0;
        return done();
      }
      requestAnimationFrame(tick);
    };
    tick();
  });
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}
const SPECIAL = [['1-senza-aura-tempesta-sigilli', null], ['2-petali-vortice', 'aura_petals'], ['3-lucciole-sciame-stelle', 'aura_fireflies'], ['4-volpe-nove-fuochi', 'aura_kitsunebi'], ['5-dorata-colonna-sole', 'aura_golden'], ['6-tuono-giudizio-raijin', 'aura_thunder'], ['7-cremisi-squarcio', 'aura_crimson'], ['8-azzurra-drago-abissi', 'aura_azure'], ['9-sovrana-volonta', 'aura_sovereign'], ['10-abissi-pagoda-che-cade', 'aura_abyss']];
const special = { k: 'move', who: 0, m: 'special', n: 0.7 };
const hit = (blow, push, damage = 20, stun = 500) => ({ k: 'hit', who: 1, by: 0, blow, how: 'hit', damage, push, stun });

const move = (m, n, more = {}) => ({ k: 'move', who: 0, m, ...(n === undefined ? {} : { n }), ...more });
const one = (id, set, say, after, file = id) => [id, { run: [duel, set], shots: [[file, [moment, { say, after }]]] }];
const cls = (id, first, second, far = 4) => [`classi-${id}`, { run: [duel, { far, style: { samurai: 'bokken', miko: 'beads', onmyoji: 'fan', oni: 'spear' }[id] ?? 'fists' }], shots: [[`classi-${id}-1`, [moment, first]], [`classi-${id}-2`, [moment, second]]] }];
const skill = (s) => ({ k: 'skill', who: 0, s });
const zone = (id, what, x, z = 9.2) => ({ k: 'zone', id, who: 0, what, x, z, ms: 60_000 });

/**
 * What lasts an instant: once `window.hold()` has stopped the clock of the page, lets `ms` go by in a few long steps. The
 * first drawing of an effect can take seconds without a graphics card.
 */
async function still(ms) {
  if (!window.held) window.hold();
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => requestAnimationFrame(r));
    window.held.gone += ms / 12;
  }
  await new Promise((r) => setTimeout(r, 1500));
}

/** Something of the games, once: `what` is a name of `GAMES`. */
async function play({ what, spot }) {
  const at = (path) => import(`/src/three/${path}.ts`);
  const [F, W, G, T, S, C] = await Promise.all(['fights', 'walkers', 'playground', 'together', 'shore', 'sky'].map(at));
  const me = 'trial-you', pal = 'trial-Hoshi', wait = (ms) => new Promise((r) => setTimeout(r, ms));
  F.steerFighter(me, () => {});
  const b = W.walkers.get(me);
  if (spot) Object.assign(b, { x: spot[0], z: spot[1], y: spot[3] ?? 0, yaw: spot[2] ?? b.yaw, vy: 0 });
  window.hold = () => {
    const from = performance.now(), held = (window.held = { gone: 0 }), later = window.setTimeout;
    performance.now = () => from + held.gone;
    // Things also go away by a timer.
    window.setTimeout = (f, ms, ...all) => (ms > 3000 ? 0 : later(f, ms, ...all));
  };
  const near = (dx, dz, yaw) => {
    const say = () => W.hearWalker(pal, [(b.x + dx) * 100, (b.z + dz) * 100, 0, yaw * 100]);
    say();
    setInterval(say, 1500);
  };
  if (what === 'toss') {
    near(1.45, 2.85, -2.67);
    await wait(2500);
    G.hearToss({ type: 'toss', id: 1, from: me, at: [b.x, 1.1, b.z], to: [b.x + 1.45, 1.1, b.z + 2.85], ms: 6000 });
    G.hearToss({ type: 'toss', id: 2, from: pal, at: [b.x + 1.45, 1.1, b.z + 2.85], to: [b.x, 1.1, b.z], ms: 9000 });
  } else if (what === 'bomb') {
    near(1.8, -2, 0.4);
    const g = { id: 3, kind: 'bomb', island: 1, night: false, phase: 'go', left: 60_000, who: [{ handle: me, name: 'Tu', points: 0 }, { handle: pal, name: 'Hoshi', points: 0 }], it: 1, hill: null, ki: [], props: [], ghost: null, veils: 0 };
    G.hearGame({ type: 'game', g });
    await wait(3000);
  } else if (what === 'boom') {
    near(7, -3.6, 0.4);
    await wait(2500);
    const g = { id: 3, kind: 'bomb', island: 1, night: false, phase: 'go', left: 60_000, who: [{ handle: me, name: 'Tu', points: 0 }, { handle: pal, name: 'Hoshi', points: 0 }], it: 1, hill: null, ki: [], props: [], ghost: null, veils: 0 };
    G.hearGame({ type: 'game', g });
    await wait(1500);
    window.hold();
    G.hearGame({ type: 'game', g, e: { k: 'boom', who: 1, x: b.x + 7, z: b.z - 3.6, out: true, push: [] } });
  } else if (what === 'fish') {
    // The neighbour first: the model of the fish is still on the way.
    near(9, 9, 0);
    await wait(1500);
    for (const [who, pause] of [[pal, 5000], [me, 0]]) {
      S.hearLine({ type: 'line', handle: who, how: 'cast', bait: 'rice', at: [b.x - 2.6, b.z + 1.3] });
      await wait(2500);
      if (who === me) window.hold();
      S.hearLine({ type: 'line', handle: who, how: 'catch', fish: 'ryugu', size: 60 });
      await wait(pause);
    }
    T.setPose(me, 'show');
  } else if (what === 'carry') {
    near(0, 0, 0);
    T.hearTogether({ type: 'carry', how: 'up', who: pal, by: me });
  } else if (what === 'dance') {
    near(0.6, 1.15, b.yaw);
    T.setPose(me, 'dance');
    T.setPose(pal, 'dance');
  } else if (what === 'sit') {
    near(0.6, 1.15, b.yaw);
    T.setPose(me, 'ground');
    T.setPose(pal, 'ground');
  } else if (what === 'soak' || what === 'bench') {
    const { restDoors } = await at('places'), { trialWorld } = await import('/src/pages/trialWorld.ts');
    const door = restDoors(trialWorld(0, '', 'sakura')).find((d) => (what === 'soak' ? d.id === 'onsen' : d.id.startsWith('bench')));
    const [one, two] = door.seats;
    // As the button does: only who sits goes through what is solid there.
    window.steers.forEach((s) => (s.sit = one));
    Object.assign(b, { x: one.x, z: one.z, yaw: one.yaw });
    window.steers.forEach((s) => Object.assign(s, { yaw: one.yaw + 0.35, pitch: what === 'bench' ? s.pitch : 0.42, distance: 5.5, looked: Infinity }));
    near(two.x - one.x, two.z - one.z, two.yaw);
    T.setPose(me, one.pose);
    T.setPose(pal, two.pose);
  } else if (what === 'course' || what === 'build') {
    const R = await at('courses');
    const pieces = [{ kind: 'start', x: 0, y: 0, z: 10 }, { kind: 'stone', x: 2, y: 0.8, z: 12 }, { kind: 'ring', x: 3.6, y: 1.8, z: 13.4 }, { kind: 'spring', x: 5, y: 1, z: 14 }, { kind: 'swing', x: 6.6, y: 2.4, z: 12.6 }, { kind: 'ring', x: 8, y: 3.4, z: 11 }, { kind: 'crumble', x: 8.6, y: 2.4, z: 9.4 }];
    R[what === 'build' ? 'build' : 'tryDraft'](pieces);
    Object.assign(b, { x: 0, z: 9.2, yaw: 0.7 });
  } else if (what === 'prints') {
    // A few real steps: prints are left by whoever walks.
    window.steers.forEach((s) => (s.y = 1));
    await wait(1500);
    window.steers.forEach((s) => (s.y = 0));
  } else if (what === 'sky') {
    const step = C.live.sky.course[Math.floor(C.live.sky.course.length * 0.35)];
    Object.assign(b, { x: step.x, z: step.z, y: step.y + 0.3, vy: 0 });
  }
}
/** Beside the statue, seen from the front. */
const STAND = [1.9, 4.6, 0.5], LOOK = { yaw: 0.8, pitch: 0.03, distance: 5.4 };
const SNOW = '/prova?weather=snow&season=yuki&hour=12';
/** One danger on the floor of the pagoda. */
const danger = async () => {
  window.zone();
  await new Promise((r) => setTimeout(r, 1500));
};
/** Where the camera looks from: `yaw` is the side it stands on. */
const CAM = { yaw: -1.1, pitch: 0.2, distance: 6.5 };
const game = (id, what, spot, { after, ...more } = {}) => [id, { cam: CAM, run: [play, { what, spot }], shots: [[id, ...(after === undefined ? [] : [[still, after]])]], ...more }];

export const SCENES = Object.fromEntries([
  ...SPECIAL.map(([name, aura]) => [`speciale-${name}`, {
    run: [duel, { aura }],
    shots: [[`pvp-speciale-${name}-lancio`, [moment, { say: [[0, special]], after: 0.45 }]], [`pvp-speciale-${name}-colpo`, [moment, { say: [[0.25, hit('special', [0, 0, 0], 27, 700)]], after: 0.5 }]]],
  }]),
  one('pvp-mossa-colpo-rapido', { far: 2.2 }, [[0, move('fast', 0)], [0.1, hit('fast', [0, 0, 0], 6, 260)]], 0.17),
  one('pvp-mossa-terzo-colpo', { far: 2.3 }, [[0, move('fast', 2)], [0.13, hit('third', [0, 0, 0], 11, 420)]], 0.2),
  one('pvp-mossa-colpo-caricato', { far: 2.8, style: 'bokken' }, [[0, move('charge')], [0.5, move('strike', 1)], [0.62, hit('strike', [0, 0, 0], 25, 560)]], 0.72),
  one('pvp-mossa-parata', { far: 2.2 }, [[0, move('guard')], [0.3, { k: 'move', who: 1, m: 'strike', n: 1 }], [0.42, { k: 'hit', who: 0, by: 1, blow: 'fast', how: 'parry', damage: 0, push: [0, 0, 0], stun: 600 }]], 0.55),
  one('pvp-mossa-schivata', { far: 2.6, style2: 'bokken' }, [[0, { k: 'move', who: 1, m: 'strike', n: 1 }], [0.08, move('dodge')]], 0.24),
  one('pvp-mossa-supermossa-da-lontano', { far: 7.5, aura: 'aura_azure' }, [[0, { ...special, n: 0.95 }], [0.45, hit('special', [0, 0, 0], 27, 700)]], 0.62),
  one('pvp-ko', { far: 2.4 }, [[0, move('strike', 1)], [0.13, hit('strike', [0, 0, 0], 25, 560)], [0.16, { k: 'end', winner: 0, how: 'hp', x: 1, z: 9.2 }]], 0.42),
  ...[['dorata', 'aura_golden'], ['fox', 'aura_kitsunebi'], ['crimson', 'aura_crimson']].map(([n, aura]) => one(`pvp-aura-carica-${n}`, { aura, ki: 70 }, [[0, move('aura')]], 0.9)),
  one('pvp-aura-energia-piena', { aura: 'aura_golden', aura2: 'aura_azure', ki: 100 }, [[0, move('aura')]], 0.9),
  one('pvp-aura-sfera-grande', { aura: 'aura_azure', far: 6 }, [[0, move('gather')], [0.6, move('blast')], [0.8, { k: 'shot', id: 1, who: 0, blow: 'blast', x: -2.4, z: 9.2, dx: 1, dz: 0, speed: 11.5 }]], 1),
  one('pvp-aura-sfera-respinta', { aura2: 'aura_golden', far: 4 }, [[0, move('guard')], [0.2, { k: 'shot', id: 1, who: 1, blow: 'blast', x: 1, z: 9.2, dx: -1, dz: 0, speed: 11.5 }], [0.42, { k: 'hit', who: 0, by: 1, blow: 'blast', how: 'parry', damage: 0, push: [0, 0, 0], stun: 0, shot: 1 }], [0.42, { k: 'shot', id: 1, who: 0, blow: 'blast', x: -1.4, z: 9.2, dx: 1, dz: 0, speed: 14 }]], 0.52),
  cls('ninja', { say: [[0, skill('shadow')], [0.2, { k: 'leap', who: 0, s: 'shadow', x: 3.3, z: 9.2, ms: 0 }]], after: 0.42 }, { say: [[0, skill('smoke')], [0.12, zone(1, 'smoke', 2, 9.2)]], after: 1.2 }),
  cls('samurai', { say: [[0, skill('slash')], [0.19, { k: 'leap', who: 0, s: 'slash', x: 3.4, z: 9.2, ms: 120 }], [0.25, hit('slash', [0, 0, 0], 10, 420)]], after: 0.36 }, { say: [[0.4, skill('mirror')]], after: 0.8 }),
  cls('onmyoji', { say: [[0, skill('seal')], [0.16, zone(1, 'seal', 0.6)], [0.17, zone(2, 'seal', -0.8, 10.8)]], after: 0.9 }, { say: [[0, skill('paper')], ...[-0.5, 0, 0.5].map((a, i) => [0.22, { k: 'shot', id: 10 + i, who: 0, blow: 'paper', x: -1.6, z: 9.2 + a * 0.6, dx: Math.cos(a), dz: Math.sin(a), speed: 6.5 }])], after: 0.5 }),
  cls('oni', { say: [[0, skill('quake')], [0.43, hit('quake', [0, 0, 0], 8, 500)]], after: 0.62 }, { say: [[0, skill('stone')]], after: 0.5 }, 3),
  cls('miko', { say: [[0, skill('bell')], [0.17, hit('bell', [0, 0, 0], 4, 320)]], after: 0.4 }, { say: [[0, skill('circle')], [0.16, zone(1, 'circle', -1.8)], [0.6, { k: 'mend', who: 0, n: 1 }]], after: 1 }, 3.4),
  ['maestro', { master: true, run: [duel, { other: '~tengu', spot: [0, -7.6], far: 3.6, aura2: 'aura_crimson' }], shots: [['pvp-maestro-di-fronte', [moment, { after: 0.4 }]], ['pvp-maestro-mossa-speciale', [moment, { say: [[0, { ...special, who: 1 }]], after: 0.6 }]]] }],
  one('pvp-mossa-urto-albero', { far: 2.4, spot: [-3, 0.7] }, [[0, move('strike', 1)], [0.13, hit('strike', [0, 0, 0], 25, 560)], [0.2, { k: 'slam', handle: 'trial-Hoshi', at: { x: -1.5, y: 1, z: 0.6 }, hard: 12 }]], 0.4),
  game('giochi-petali', 'toss', [-0.7, 8.4, 0.47]), game('giochi-bomba-in-mano', 'bomb', [0, 9.2]), game('bomba-esplosione', 'boom', [0, 9.2, 1.9], { after: 1250, cam: { ...CAM, pitch: 0.1, distance: 20 } }), game('pesca-drago', 'fish', [0, 9.2, -0.9], { after: 1500, cam: { ...CAM, distance: 5, pitch: 0.12 } }),
  game('compagnia-in-spalla', 'carry', [0, 9.2, -1.1]), game('compagnia-balla', 'dance', [0, 9.2, -1.1]), game('compagnia-seduti', 'sit', [0, 9.2, -1.1]), game('cielo-percorso-giorno', 'sky', undefined, { cam: { yaw: 0.6, pitch: 0.35, distance: 15 } }),
  game('compagnia-onsen', 'soak', undefined, { cam: undefined, wait: 22 }), game('compagnia-panchina', 'bench', undefined, { wait: 22, patch: "(w) => { w.island.fair = { island: 1, host: 'suzu', day: '2026-12-23', season: 1, theme: w.season.theme, endsAt: 0, nextHost: 0, nextVote: 0, votes: { peach: 1, lagoon: 0, iris: 0 }, palette: 'peach', points: 12 }; }" }), game('percorsi-partenza', 'course'), game('percorsi-costruire', 'build'),
  game('giochi-palle-di-neve', 'toss', [-0.7, 8.4, 0.47], { at: SNOW }), game('cielo-neve-impronte', 'prints', [2.4, 11.4], { at: SNOW, after: 50, cam: { yaw: 1.7, pitch: 0.55, distance: 7 } }),
  game('statua-campione', 'none', STAND, { cam: LOOK, patch: "(w) => { const a = w.agents[1]; w.island.statue = { month: '2026-12', lead: null, champion: { month: '2026-11', handle: a.handle, name: 'Hoshi', points: 90, look: a.look, outfit: a.outfit, head: a.head } }; }" }),
  game('statua-in-attesa', 'none', STAND, { cam: LOOK, patch: "(w) => { w.island.statue = { month: '2026-12', lead: null, champion: null }; }" }),
  ...[['bambu', 'bamboo'], ['neve', 'snow'], ['vulcano', 'volcano'], ['mare', 'sea']].map(([it, theme]) => game(`anello-${it}-notte-a-piedi`, 'none', [0, 27, 0.4], { at: '/prova?hour=22', cam: undefined, patch: `(w) => { w.island.rings = 1; w.island.ringThemes = ['${theme}']; }` })),
  ...[1, 2, 3, 4, 5].map((floor) => [`pagoda-piano-${floor}`, { at: `/pit-play.html?floor=${floor}`, wait: 14, shots: [[`pagoda-piano-${floor}`, [danger]]] }]),
  // The room of each lord: a week each.
  ...['kappa', 'tengu', 'nurikabe', 'jorogumo', 'umibozu', 'bakeneko'].map((lord, i) => [`pagoda-signore-${lord}`, { at: `/pit-play.html?floor=6&week=${2851 + i}`, wait: 14, shots: [[`pagoda-signore-${lord}`, [danger]]] }]),
]);

// The numbered list of everything drawn or heard in TownCoded: one entry, one number, one card of the PDF.
// What comes from the catalog (items, homes, pets, familiars...) is read from the game, so new things appear by themselves.
// `left` tells which GLB files in use nobody listed: add them here.
//
// An entry: { it: name, note, pics: [...], file }. A picture is
//   'item:kimono' or any `?item=` of thumbs.html   photographed by shoot.mjs
//   'page:isola-notte'                             photographed by pages.mjs in the running game
//   'asset:carte/0.svg'                            a drawing of the game, as it is
//   'scene:pvp-ko.jpg'                             a photo already taken by whoever built that part
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SHELF = 'towncoded-3d-v1';
const TREES = { pine: 'Pino', round: 'Albero tondo', sakura: 'Ciliegio' };
const HAIR = { spiky: 'a punte', bob: 'caschetto', long: 'lunghi', twintails: 'codini', bun: 'chignon', messy: 'spettinati', curly: 'ricci', curly_long: 'ricci lunghi', bald: 'rasato' };
const BEARD = { mustache: 'Baffi', goatee: 'Pizzetto', short: 'Barba corta', full: 'Barba piena' };
const RING = {
  bamboo: ['Anello di bambù', { grove: 'Boschetto di bambù', basin: 'Vasca con canna che batte', stoneLamp: 'Lanterna di pietra con muschio' }],
  snow: ['Anello di neve', { firs: 'Abeti innevati', crystals: 'Cristalli di ghiaccio', igloo: 'Igloo', snowman: 'Pupazzo di neve', snowLamp: 'Lanterna di neve' }],
  volcano: ['Anello del vulcano', { cone: 'Piccolo vulcano', columns: 'Colonne di basalto', maple: 'Acero rosso', hotSpring: 'Sorgente calda', brazier: 'Braciere' }],
  sea: ['Anello del mare', { palms: 'Palme', lagoon: 'Laguna con torii', boat: 'Barca tirata a riva', tidePool: 'Pozza con coralli', seaPine: 'Pino piegato dal vento', seaRocks: 'Scogli sposati', floatLamp: 'Lampada con galleggiante' }],
};
const HIDE = { lantern: 'lanterna', bush: 'cespuglio', barrel: 'barile', crate: 'cassa', rock: 'roccia', bonsai: 'bonsai' };
const ROOM = { bookshelf: 'Libreria', floor_lamp: 'Lampada da terra', futon: 'Futon', ikebana: 'Ikebana', kamidana: 'Altarino kamidana', low_table: 'Tavolino basso', shoji_screen: 'Paravento shoji', tansu: 'Cassettiera tansu', tea_set: 'Servizio da tè', tokonoma: 'Nicchia tokonoma', zabuton: 'Cuscino zabuton', aquarium: 'Acquario di casa' };
const PLACES = {
  'luoghi/well-v5': 'Pozzo del villaggio', 'luoghi/notice-board-v6': 'Bacheca delle missioni', 'luoghi/island-shrine-v7': 'Santuario dell’isola', 'luoghi/ramen-alley-v5': 'Vicolo del ramen', 'luoghi/onsen-v5': 'Onsen',
  'luoghi/arcade-v6': 'Sala giochi', 'luoghi/greater-torii-v6': 'Grande torii', 'luoghi/sky-pagoda-v5': 'Pagoda del cielo', 'luoghi/sky-bridge-v4': 'Ponte celeste', 'luoghi/lantern-post-v5': 'Lampione di carta',
  'luoghi/covered-market-v5': 'Mercato coperto', 'luoghi/orders-v6': 'Bacheca degli ordini', 'luoghi/wayside-shrine-v6': 'Santuario dell’anello', 'luoghi/market-courtyard-v6': 'Cortile del mercato',
  'luoghi/resting-courtyard-v5': 'Cortile per riposare', 'luoghi/shrine-courtyard-v6': 'Cortile del santuario', 'luoghi/scaffold-v4': 'Cantiere pubblico', 'luoghi/home-scaffold-v4': 'Cantiere di una casa',
  'luoghi/sky-ferry-v5': 'Traghetto del cielo', 'luoghi/ferry-pier-v5': 'Molo del traghetto', 'luoghi/night-market-v4': 'Bancarella notturna', 'luoghi/traveler-v5': 'Mercante viandante', 'luoghi/wish-lantern-v4': 'Lanterna dei desideri',
};
/** Pieces of the land and small things around, each with the file it comes from. */
const LAND = {
  'piazza/stall-v2': 'Bancarella della fiera', 'piazza/pole-0': 'Palo dei festoni', 'piazza/garland': 'Festone di bandierine', 'piazza/hanging-0': 'Lanterna del ciliegio', 'piazza/mast': 'Palo delle feste', 'piazza/festoon': 'Corda di lanterne delle feste', 'piazza/bench': 'Panchina della piazza', 'piazza/lamp-v2': 'Lampada di pietra della piazza', 'piazza/stele': 'Stele delle opere', 'piazza/standard': 'Stendardo della stele', 'piazza/wish-v4': 'Cristallo dello spirito dell’albero',
  'ambiente/plaza_sakura-v6': 'Grande ciliegio della piazza', 'ambiente/plaza_leaves-v4': 'Grande ciliegio, estate e autunno', 'ambiente/plaza_winter-v5': 'Grande ciliegio d’inverno', 'ambiente/snow_pine-v4': 'Pino innevato', 'ambiente/snow_rowan-v4': 'Albero tondo d’inverno', 'ambiente/maple_autumn-v4': 'Acero d’autunno', 'ambiente/home_islet-v5': 'Isolotto volante della casa',
  'ambiente/home_islet_stone-v5': 'Pietra sospesa dell’isolotto', 'ambiente/sky_islet-v4': 'Isola lontana nel cielo', 'ambiente/island_ring_2-v5': 'Secondo anello di terra', 'ambiente/island_ring_3-v5': 'Terzo anello di terra', 'ambiente/ascension_crystal-v3': 'Cristallo dell’ascensione',
  'ambiente/plot_fence-v2': 'Recinto del terreno', 'ambiente/plot_sign-v2': 'Cartello con il nome', 'ambiente/clan_banner-v2': 'Stendardo del clan', 'ambiente/delivery_parcel-v2': 'Pacco da consegnare', 'ambiente/work_terminal-v2': 'Terminale dello spirito al lavoro',
  'ambiente/stone_stairs-v2': 'Scale di pietra', 'ambiente/wood_bench-v2': 'Panchina', 'extra/ofuda': 'Spirito di carta, primo grado',
};
const GEAR = { 'fishing_rod-v2': 'Canna da pesca', 'tackle_box-v2': 'Cassetta da pesca', 'fishing_bucket-v2': 'Secchio dei pesci' };
/** Same model under two names, or replaced and kept only for old pages. */
const DOUBLES = /^(catalogo\/(well|notice_board|shrine|ramen_alley|onsen|arcade_hall|great_torii|sky_pagoda|sky_bridge|paper_lanterns|shikigami)|ambiente\/(covered_market|order_board|shrine|construction_scaffold)|eventi\/(sky_ferry|wish_lantern|night_market_awning|traveler)|interni\/(tatami|washitsu-.*))(-|$)/;

/** Id, what it is, where it is heard. The file is in `apps/web/src/`. */
const SOUNDS = [
  ['Musica', 'sound.ts', 'Musica dell’isola', 'koto, vetro, flauto, archi e tamburi registrati; le note le scrive score.ts e seguono stagione, ora e passo'],
  ['Musica', 'three/taiko.ts', 'Canzone della settimana al taiko', 'sedici battute degli stessi strumenti, cambiano stagione e ora'],
  ['Passi e movimento', 'sfx.ts · footfall', 'Passi su erba e su pietra', 'step'], ['Passi e movimento', 'sfx.ts · footfall', 'Salto e atterraggio', 'jump, land'], ['Passi e movimento', 'sfx.ts · footfall', 'Scivolata', 'slide'], ['Passi e movimento', 'sfx.ts · footfall', 'Colpo d’ala e planata', 'flap'],
  ['Attività', 'sfx.ts · play', 'Pesca classica', 'cast, bite, catch, rare, escape'], ['Attività', 'sfx.ts · play', 'Orto: semina e raccolto', 'plant, harvest'], ['Attività', 'sfx.ts · play', 'Passaggio di livello', 'levelup'], ['Attività', 'sfx.ts · play', 'Missione completata', 'mission'], ['Attività', 'sfx.ts · play', 'Fuochi d’artificio', 'firework'], ['Attività', 'sfx.ts · play', 'Lanterna dei desideri', 'lantern'],
  ['Duelli', 'sfx.ts · fightSound', 'Colpi a mani nude', 'swing, kick, hit, smash'], ['Duelli', 'sfx.ts · fightSound', 'Parata, parata perfetta, guardia rotta', 'block, parry, break'], ['Duelli', 'sfx.ts · fightSound', 'Carica e colpo caricato', 'charge, strike'], ['Duelli', 'sfx.ts · fightSound', 'Caduta, KO e gong', 'fall, ko, gong'],
  ['Duelli', 'sfx.ts · weaponSound', 'Spada di bambù', 'bokken'], ['Duelli', 'sfx.ts · weaponSound', 'Ventagli', 'fan'], ['Duelli', 'sfx.ts · weaponSound', 'Lancia', 'spear'], ['Duelli', 'sfx.ts · weaponSound', 'Rosario', 'beads'],
];
const MORE_SOUNDS = [
  ['Natura', 'nature.ts', 'Uccelli di giorno', 'song, call'], ['Natura', 'nature.ts', 'Grilli di notte', 'cricket, bell'], ['Natura', 'sfx.ts · footfall', 'Passi sulla neve', 'step.snow'],
  ['Pagoda Capovolta', 'pitSfx.ts · abyssSound', 'Voci dei sei yokai e degli Oni', 'kappa, nurikabe, bakeneko, jorogumo, tengu, umibozu, oni'], ['Pagoda Capovolta', 'pitSfx.ts · abyssSound', 'Mostri che arrivano, scoppiano, svaniscono', 'foe, burst, gone'],
  ['Pagoda Capovolta', 'pitSfx.ts · abyssSound', 'Avviso e colpi sul pavimento', 'warn, slam, water, thunder, beam'], ['Pagoda Capovolta', 'pitSfx.ts · abyssSound', 'Assi che cedono e cadono', 'crack, fall'],
  ['Pagoda Capovolta', 'pitSfx.ts · abyssSound', 'Piano, talismano, colpo all’unisono', 'open, floor, clear, pick, unison, exposed'], ['Pagoda Capovolta', 'pitSfx.ts · abyssSound', 'A terra, rialzarsi, vittoria e sconfitta', 'down, lift, won, lost'], ['Pagoda Capovolta', 'pitSfx.ts · useBreath', 'Respiro della pagoda', 'bed.loop'],
  ['Prossimi dungeon', 'pitSfx.ts · abyssSound', 'Voci dei ventuno mostri nuovi', 'dread: due per mostro, voce e ultimo respiro per i tre signori'],
  ['Duelli', 'classSfx.ts · classSound', 'Abilità delle classi', 'le dieci abilità, la scelta e la scoperta della classe'],
  ['Duelli', 'auraSfx.ts · auraVoice', 'Aura che si carica', 'ruggito che sale finché resta accesa, accordo a energia piena'], ['Duelli', 'auraSfx.ts · energySound', 'Sfere: lancio, carica, sfera grande', 'bolt, gather, blast'],
  ['Duelli', 'auraSfx.ts · energySound', 'Sfere: scoppio, scontro, respinta', 'burst, boom, clash, back'], ['Duelli', 'auraSfx.ts · energySound', 'Scatto verso l’avversario', 'rush'],
  ['Giochi sull’isola', 'sfx.ts · isleSound', 'Lancio e impatto di neve e petali', 'toss, splat'], ['Giochi sull’isola', 'sfx.ts · isleSound', 'Preso, trovato, sbagliato', 'tag, found, wrong'], ['Giochi sull’isola', 'sfx.ts · isleSound', 'Fantasma: spavento e velo perso', 'spook, veil'], ['Giochi sull’isola', 'sfx.ts · isleSound', 'Nascondino: indizio e collina che si sposta', 'hint, move'], ['Giochi sull’isola', 'sfx.ts · isleSound', 'Bomba di fuochi: accesa, miccia, scoppio', 'lit, fuse, boom'],
  ['Cielo e percorsi', 'sfx.ts · skySound', 'Fungo che rimbalza', 'boing'], ['Cielo e percorsi', 'sfx.ts · skySound', 'Corrente d’aria', 'wind'], ['Cielo e percorsi', 'sfx.ts · skySound', 'Asse che cede', 'crack'], ['Cielo e percorsi', 'sfx.ts · skySound', 'Lanterna, caduta, tetto', 'lantern, fall, roof'], ['Cielo e percorsi', 'sfx.ts · skySound', 'Partenza e campana in cima', 'start, bell'], ['Cielo e percorsi', 'sfx.ts · skySound', 'Percorsi dei giocatori: anello, arrivo, posa e togli', 'ring, goal, put, take'],
  ['Compagnia', 'sfx.ts · togetherSound', 'Tamburo taiko', 'taiko'], ['Compagnia', 'sfx.ts · togetherSound', 'Campanella al vento', 'chime'], ['Compagnia', 'sfx.ts · togetherSound', 'Koi: cibo e spruzzi', 'feed, splash'], ['Compagnia', 'sfx.ts · togetherSound', 'Cabinato arcade', 'coin, miss'], ['Compagnia', 'sfx.ts · togetherSound', 'Batti cinque, in spalla, seduti', 'clap, throw, sit'], ['Compagnia', 'sfx.ts · togetherSound', 'Un amico è qui', 'friend'],
  ['Pesca a piedi e tesoro', 'sfx.ts · shoreSound', 'Lancio, galleggiante, morso', 'cast, plop, bite'], ['Pesca a piedi e tesoro', 'sfx.ts · shoreSound', 'Tira e molla con il pesce', 'tug, ok, slip'], ['Pesca a piedi e tesoro', 'sfx.ts · shoreSound', 'Pesce preso o perso', 'catch, lost'], ['Pesca a piedi e tesoro', 'sfx.ts · shoreSound', 'Scavo e forziere', 'dig, chest'],
];

export function buildList(game, root) {
  const { ITEMS, HOME_FLOORS, HOME_ROOMS, FAMILIARS, MOUNT_KINDS, ITEM_BY_ID, TACK, TRADES, WORKSHOP_NAMES, FISH, CROPS, SKY_FISH, YOKAI, SHAPES, HAIR_STYLES, BEARDS, SPECIALS, HOME_NAMES } = game;
  const sections = [];
  const section = (title, about, entries) => sections.push({ title, about, entries: entries.filter(Boolean) });
  const glb = (map, folder = '') => Object.entries(map).map(([file, it]) => ({ it, pics: [`glb:${folder}${file}`], file: `${folder}${file}.glb` }));
  const kinds = (i) => i.tokens ? 'gettoni' : i.path ? 'percorso stagione' : i.seals ? 'sigilli della pagoda' : i.mask ? 'premio della pagoda' : i.drop ? 'limitata' : i.capsule ? 'capsula' : i.album ? 'album' : i.found ? 'si trova' : i.supply ? 'limitata' : i.deed ? 'impresa' : i.commission ? 'due botteghe' : i.festival ? 'festa' : '';
  const plain = (name) => name.replace(/ \((limitat[aoie])\)$/, '');
  const item = (i) => ({ it: plain(i.name.it), id: i.id, note: kinds(i), pics: [`item:${i.id}`] });
  const slot = (...names) => ITEMS.filter((i) => names.includes(i.slot) && !i.forgedFrom);
  const shape = (it, what, note) => ({ it, note, pics: [].concat(what).map((w) => `shape:${w}`) });
  const scenes = (it, note, ...files) => ({ it, note, pics: files.map((f) => `scene:${f}.jpg`) });
  const page = (it, id, note) => ({ it, note, wide: !id.includes('telefono'), pics: [`page:${id}`] });

  section('Spiriti', 'Il personaggio, i capelli e le barbe. Corpo, viso e movimenti sono gli stessi per tutti.', [
    ...HAIR_STYLES.map((h) => ({ it: `Spirito, capelli ${HAIR[h] ?? h}`, pics: [`hair:${h}`] })),
    ...BEARDS.filter((b) => b !== 'none').map((b) => ({ it: BEARD[b] ?? b, pics: [`beard:${b}`] })),
  ]);
  section('Vestiti, cappelli e oggetti in mano', '', slot('outfit', 'head', 'accessory').map(item));
  section('Scarpe, piume, ventaglio, ombrello e nuvola', 'Servono per camminare, saltare e volare sull’isola.', [...slot('shoes', 'charm', 'gadget'), ITEM_BY_ID.get('cloud_nimbus')].map(item));
  section('Aure e scie', 'Effetti che girano intorno allo spirito o lo seguono.', slot('aura', 'trail').map(item));
  section('Cavalcature', 'Per ognuna: adulta, cucciolo e ultimo aspetto. ChatGPT le cambia solo dopo il tuo sì, davanti al prima e al dopo.', [
    ...MOUNT_KINDS.map((k) => ({ it: ITEM_BY_ID.get(k).name.it, id: k, wide: true, pics: [`item:${k}`, `item:${k}-cub`, `item:${k}-elder`] })),
    ...MOUNT_KINDS.map((k) => ({ it: `Uovo: ${ITEM_BY_ID.get(k).name.it.toLowerCase()}`, pics: [`item:egg_${k}`] })),
    ...TACK.map((t) => ({ it: t.name.it, id: t.id, pics: [`tack:${t.id}`] })),
    { it: 'Stalla', pics: ['glb:cavalcature/stable'] },
  ]);
  section('Animali da compagnia', '', slot('pet').map(item));
  section('Volpe Kon', 'La guida dell’isola: accompagna i nuovi nel giro.', [{ it: 'Volpe Kon', pics: ['glb:catalogo/kon_guide'], file: 'catalogo/kon_guide.glb' }]);
  section('Famigli delle AI', 'Uno per ogni AI collegata. A sinistra il famiglio, a destra la forma leggendaria.', Object.entries(FAMILIARS).map(([ai, f]) => ({ it: `${f.name.it} · ${f.legend.it}`, note: ai === 'other' ? 'altre AI' : ai, pics: [`familiar:${ai}`, `legend:${ai}`] })));
  section('Case, piani e stanze', '', [
    { it: HOME_NAMES[0].it, pics: ['glb:catalogo/home_0'] }, ...slot('home').map(item),
    ...[...HOME_FLOORS, ...HOME_ROOMS].map((p) => ({ it: p.name.it, id: p.id, pics: [`item:${p.id}`] })),
    { it: 'Stanza di casa vuota', note: 'pareti, tatami, porte', pics: ['washitsu'] },
  ]);
  section('Arredi della casa', '', glb(ROOM, 'interni/'));
  const decor = slot('decor');
  section('Decorazioni del terreno', '', decor.map(item));
  const forged = (prefix, it) => ({ it, note: 'variante forgiata: vale per tutte le capsule', pics: ITEMS.filter((i) => i.id.startsWith(prefix)).slice(0, 3).map((i) => `item:${i.id}`) });
  section('Varianti forgiate', 'Lo stesso oggetto delle capsule in versione più preziosa.', [forged('shiny_', 'Versione brillante'), forged('mythic_', 'Versione mitica')]);
  section('Natura e terra dell’isola', '', [
    ...Object.entries(TREES).map(([k, it]) => ({ it, pics: [`vox:tree:${k}:sakura`] })), ...glb(LAND),
    { it: 'Orto, da piantare', pics: ['glb:decorazioni/garden_stage_0'] },
    ...[1, 2, 3].map((n) => ({ it: `Orto, crescita ${n}`, pics: [`glb:decorazioni/garden_stage_${n}-v2`] })),
  ]);
  section('Luoghi ed edifici dell’isola', '', glb(PLACES));
  section('Botteghe dei mestieri', '', Object.keys(TRADES).map((t) => ({ it: WORKSHOP_NAMES[t].it, pics: [`glb:botteghe/${t}-v5`] })));
  section('Edifici del clan', '', Object.entries({ hall: 'Sala del clan', dojo: 'Dojo', onsen: 'Onsen del clan', pond: 'Stagno', koi: 'Koi dello stagno', court: 'Cortile', bell: 'Campana del clan', trophy: 'Trofeo del torneo' }).map(([p, it]) => ({ it, pics: [`clan:${p}`] })));
  section('Cimitero', '', [{ it: 'Lapide del cimitero', pics: ['vox:tomb:#9fb4c7'] }, { it: 'Recinto dei famigli', pics: ['vox:familiar-pen'] }]);
  for (const [theme, [title, pieces]] of Object.entries(RING)) {
    const file = { bamboo: 'bambu', snow: 'neve', volcano: 'vulcano', sea: 'mare' }[theme];
    section(title, 'Terra nuova con il tema votato dai residenti.', [
      { it: `${title} intero`, note: 'giorno e notte', pics: [`page:anello-${file}`, `scene:anello-${file}-notte-a-piedi.jpg`], wide: true, from: ['scripts/places/rings.mjs', 'apps/web/src/three/ringShapes.ts', 'apps/web/src/three/RingThemes.tsx'] },
      ...Object.entries(pieces).map(([k, it]) => ({ it, pics: [`ring:${k}`], from: ['scripts/places/rings.mjs'] })),
    ]);
  }
  section('Percorso nel cielo e percorsi dei giocatori', '', [
    shape('Gradino di pietra', 'sky:stoneStep:["grass"]'), shape('Gradino lanterna', 'sky:lanternStep:["grass"]'), shape('Gradino nuvola', 'sky:cloudStep'), shape('Asse che cede', 'sky:plankStep'), shape('Fungo che rimbalza', 'sky:mushroom:["grass"]'),
    shape('Roccia di partenza', 'sky:startRock:["grass"]'), shape('Cima del percorso', 'sky:summit:["grass"]'), shape('Campana della cima', 'sky:summitBell'), shape('Partenza di un percorso', 'sky:flagModel'),
    { ...scenes('Percorso nel cielo', '', 'cielo-percorso-giorno'), wide: true, from: ['apps/web/src/three/SkyCourse.tsx', 'apps/web/src/three/skyShapes.ts'] },
    { ...scenes('Percorso costruito da un giocatore', 'anelli e partenza', 'percorsi-partenza', 'percorsi-costruire'), wide: true, from: ['apps/web/src/three/CourseFx.tsx'] },
  ]);
  section('Giochi sull’isola', '', [
    shape('Fantasma dell’isola', 'isle:ghostModel'), shape('Collina del re', 'isle:hillMesh:[false]'), shape('Collina del re con la neve', 'isle:hillMesh:[true]'), shape('Bomba di fuochi', 'isle:bombModel'), shape('Maschera di chi ce l’ha', 'isle:oniModel'), shape('Corona del campione', 'isle:crownModel'), { ...scenes('Statua del campione del mese', 'con il campione e in attesa', 'statua-campione', 'statua-in-attesa'), wide: true, from: ['apps/web/src/three/Statue.tsx', 'apps/web/src/three/statueShapes.ts'] }, shape('Piedistallo del campione del mese', 'statue:plinthModel'), shape('Cuscino della corona', 'statue:cushionModel'),
    ...SHAPES.map((s) => shape(`Travestimento: ${HIDE[s] ?? s}`, `isle:shapeModel:["${s}"]`)),
  ]);
  const web = (...files) => files.map((f) => `apps/web/src/${f}`);
  section('Le dieci idee', 'Maestri, mosse e trasformazione dei duelli, aiuti dei famigli, giochi da soli, pacchi, gattino e tintoria.', [
    { ...scenes('I cinque maestri delle classi', 'allenamento dei duelli', 'idee-maestri-cinque'), wide: true, from: web('three/masterShapes.ts', 'three/Master.tsx') },
    ...['sfera', 'pioggia', 'raggio', 'onda'].map((it) => ({ ...scenes(`Supermossa del giocatore: ${it}`, 'colore e suono li sceglie chi la crea', `idee-supermossa-${it}`), from: web('three/OwnMoveFx.tsx') })),
    { ...scenes('Trasformazione a energia piena', 'duelli', 'idee-trasformazione-1', 'idee-trasformazione-2'), wide: true, from: web('three/changed.ts') },
    { ...scenes('Aiuto di un famiglio nella pagoda', 'nove aiuti, uno per ogni famiglio; nella foto la volpe', 'idee-famiglio-aiuto-volpe'), wide: true, from: ['packages/shared/src/abyssPals.ts'] },
    { ...scenes('Tiro con l’arco in sella', 'percorso, bersagli, arco e frecce', 'idee-arco-galoppo', 'idee-arco-tiro'), wide: true, from: web('three/YabusameScene.tsx') },
    { ...scenes('A ritmo di taiko', 'palco, tamburo, bacchette, lanterne e corsia dei colpi', 'idee-taiko-canzone', 'idee-taiko-telefono'), wide: true, from: web('three/TaikoScene.tsx', 'components/Taiko.tsx') },
    { ...scenes('Gru di carta e il suo pacco', 'in volo e aperto', 'idee-gru-in-volo', 'idee-gru-pacco'), wide: true, from: web('three/CraneFx.tsx') }, shape('Pacco della gru', 'crane:parcelModel'),
    { ...scenes('Gattino nascosto in casa', '', 'idee-gattino-trovato'), wide: true, from: web('three/KittenFx.tsx') },
    { ...scenes('Tintoria', 'undici colori per vestiti e selle', 'idee-tintoria-vestito', 'idee-tintoria-sella'), wide: true, from: web('components/DyeWorks.tsx') },
  ]);
  section('Pesca', 'Sopra i pesci della pesca classica, sotto i dieci pesci fantastici della cascata.', [
    ...glb(GEAR, 'attivita/'),
    ...FISH.map((f) => ({ it: f.name.it, id: f.id, note: 'disegno e modello', pics: [`asset:${SHELF}/immagini-album/${f.id}-v2.webp`, `tank:${f.id}`] })),
    ...SKY_FISH.map((f) => ({ it: f.name.it, note: 'pesca a piedi', pics: [`life:fish:${f.id}`] })),
    ...glb({ 'bait_stall-v3': 'Banco delle esche', fishing_float: 'Galleggiante' }, 'attivita/'),
  ]);
  section('Ortaggi', 'Disegni usati nell’orto e nell’album.', CROPS.map((c) => ({ it: c.name.it, id: c.id, pics: [`asset:${SHELF}/immagini-album/${c.id}-v2.webp`] })));
  section('Tesoro del giorno', '', [{ it: 'Forziere', pics: ['treasure:open'] }, ...glb({ hole: 'Buca scavata', spade: 'Vanga' }, 'tesoro/')]);
  section('Mercanti della fiera', 'Chi tiene la bancarella della grande piazza: uno ogni festa.', Object.entries({ suzu: 'Suzu, la coniglietta', ren: 'Ren, la volpe', nami: 'Nami, il gatto', kumo: 'Kumo, l’orso' }).map(([k, it]) => ({ it, pics: [`life:host:${k}:#57c7b1|stand|1`] })));
  section('Yokai della settimana', 'I mostri che tutta l’isola combatte insieme.', YOKAI.map((y) => ({ it: y.name.it, pics: [`vox:yokai:${y.id}`] })));
  section('Pagoda Capovolta', 'Il dungeon sotto l’isola: portale, sei piani, mostri e yokai.', [
    ...Object.entries({ lantern: 'Lanterna affamata', umbrella: 'Ombrello saltatore', wisp: 'Fuoco fatuo', armour: 'Armatura vuota', crow: 'Corvo di tempesta', spider: 'Ragnetto della Jorogumo', oni_red: 'Oni rosso', oni_blue: 'Oni blu' }).map(([k, it]) => ({ it, note: 'mostro della pagoda', pics: [`life:foe:${k}`] })),
    ...glb({ 'gate-v2': 'Portale della pagoda', arch: 'Arco della parata', 'brazier-v2': 'Braciere', lantern: 'Lanterna appesa', pillar: 'Colonna', tier: 'Tetto capovolto', 'lamp-v2': 'Lampada del buio' }, 'abissi/'),
    ...[['Piano 1, la sala delle lanterne', 1], ['Piano 2, i ponti nel vuoto', 2], ['Piano 3, gli Oni gemelli', 3], ['Piano 4, il buio', 4], ['Piano 5, la parata notturna', 5]].map(([it, n]) => ({ ...scenes(it, '', `pagoda-piano-${n}`), wide: true, from: ['apps/web/src/three/AbyssScene.tsx', 'apps/web/src/three/pitLook.ts'] })),
    ...YOKAI.map((y) => ({ ...scenes(`Piano 6, la sala di ${y.name.it}`, 'una settimana ciascuno', `pagoda-signore-${y.id}`), wide: true, from: ['apps/web/src/three/pitAir.ts', 'apps/web/src/three/AbyssScene.tsx'] })),
  ]);
  section('Mostri dei prossimi dungeon', 'Pronti ma non ancora in nessun dungeon: cinque mostri, un campione e un signore per ognuno dei tre luoghi.', Object.entries({
    jelly: ['Medusa campana', 'porta sommersa'], drowned: ['Marinaio annegato', 'porta sommersa'], shark: ['Squalo dell’ancora', 'porta sommersa'], shell: ['Orco conchiglia', 'porta sommersa'], fugu: ['Pesce palla', 'porta sommersa'], octopus: ['Akkorokamui, il polpo del torii', 'campione della porta sommersa'], heike: ['Heike, il granchio samurai', 'signore della porta sommersa'],
    bones: ['Guerriero d’ossa', 'campo delle ossa'], weasel: ['Donnola falce', 'campo delle ossa'], cloth: ['Stoffa stregata', 'campo delle ossa'], tree: ['Albero delle teste', 'campo delle ossa'], well: ['Okiku, la fanciulla del pozzo', 'campo delle ossa'], rider: ['Il cavaliere senza testa', 'campione del campo delle ossa'], gasha: ['Gashadokuro, lo scheletro gigante', 'signore del campo delle ossa'],
    wheel: ['Ruota di fuoco', 'picco del tuono'], statue: ['Lanterna di pietra che cammina', 'picco del tuono'], thunder: ['Bestia del tuono', 'picco del tuono'], rat: ['Topo di ferro', 'picco del tuono'], drum: ['Tamburo stregato', 'picco del tuono'], fujin: ['Fujin, il dio del vento', 'campione del picco del tuono'], orochi: ['Orochi, il serpente', 'signore del picco del tuono'],
  }).map(([k, [it, note]]) => ({ it, note, pics: [`life:foe:${k}`] })));
  section('Armi dei duelli e Maestro', '', [
    ...Object.entries({ bokken: 'Spada di bambù', fan: 'Ventaglio da guerra', spear: 'Lancia', beads: 'Rosario' }).map(([w, it]) => ({ it, pics: [`weapon:${w}`] })),
    shape('Maestro Tengu, il viso', 'master:tenguModel'), shape('Tappeto del Maestro', 'master:dojoModel'),
    { ...scenes('Maestro Tengu', 'in piedi e in lotta', 'pvp-maestro-di-fronte', 'pvp-maestro-mossa-speciale'), wide: true, from: ['apps/web/src/three/masterShapes.ts', 'apps/web/src/three/Master.tsx'] },
  ]);
  const special = (n, aura, tail) => ({ ...scenes(SPECIALS[aura].name.it, aura === 'none' ? 'senza aura' : plain(ITEM_BY_ID.get(aura).name.it), `pvp-speciale-${n}-${tail}-lancio`, `pvp-speciale-${n}-${tail}-colpo`), wide: true, from: ['apps/web/src/three/SpecialFx.tsx', 'apps/web/src/three/fightStyles.ts'] });
  const fightFx = ['apps/web/src/three/FightFx.tsx', 'apps/web/src/three/fightShapes.ts'];
  section('Effetti: mosse speciali dei duelli', 'Una per ogni aura: a sinistra il lancio, a destra il colpo.', [
    special(1, 'none', 'senza-aura-tempesta-sigilli'), special(2, 'aura_petals', 'petali-vortice'), special(3, 'aura_fireflies', 'lucciole-sciame-stelle'), special(4, 'aura_kitsunebi', 'volpe-nove-fuochi'), special(5, 'aura_golden', 'dorata-colonna-sole'),
    special(6, 'aura_thunder', 'tuono-giudizio-raijin'), special(7, 'aura_crimson', 'cremisi-squarcio'), special(8, 'aura_azure', 'azzurra-drago-abissi'), special(9, 'aura_sovereign', 'sovrana-volonta'), special(10, 'aura_abyss', 'abissi-pagoda-che-cade'),
  ]);
  section('Classi segrete dei duelli', 'La scelta prima del duello e le abilità di ogni classe.', [
    { ...scenes('Scelta della classe', 'duelli', 'classi-scelta'), wide: true, from: ['apps/web/src/components/ClassPick.tsx'] },
    ...[['Ninja', 'ninja'], ['Samurai', 'samurai'], ['Onmyoji', 'onmyoji'], ['Oni', 'oni'], ['Miko', 'miko']].map(([it, c]) => ({ ...scenes(it, 'le due abilità', `classi-${c}-1`, `classi-${c}-2`), wide: true, from: ['apps/web/src/three/ClassFx.tsx'] })),
  ]);
  section('Effetti: colpi e movimento', '', [
    ...[['Colpo rapido', 'pvp-mossa-colpo-rapido'], ['Terzo colpo', 'pvp-mossa-terzo-colpo'], ['Colpo caricato', 'pvp-mossa-colpo-caricato'], ['Parata', 'pvp-mossa-parata'], ['Schivata', 'pvp-mossa-schivata'], ['Supermossa da lontano', 'pvp-mossa-supermossa-da-lontano'], ['Urto contro un albero', 'pvp-mossa-urto-albero'], ['KO', 'pvp-ko']].map(([it, f]) => ({ ...scenes(it, 'duelli', f), from: fightFx })),
    { ...scenes('Aura che si carica', 'duelli, una fiamma del colore di ogni aura', 'pvp-aura-carica-dorata', 'pvp-aura-carica-fox', 'pvp-aura-carica-crimson'), wide: true, from: ['apps/web/src/three/AuraFx.tsx'] },
    { ...scenes('Energia piena', 'duelli: il cambio d’aspetto', 'pvp-aura-energia-piena'), from: ['apps/web/src/three/changed.ts', 'apps/web/src/three/AuraFx.tsx'] },
    { ...scenes('Sfere di energia', 'duelli: lancio e sfera respinta', 'pvp-aura-sfera-grande', 'pvp-aura-sfera-respinta'), wide: true, from: ['apps/web/src/three/AuraFx.tsx'] },
    { ...scenes('Palla di neve e petali lanciati', 'giochi', 'giochi-palle-di-neve', 'giochi-petali'), wide: true, from: ['apps/web/src/three/PlaygroundFx.tsx'] },
    { ...scenes('Scoppio della bomba di fuochi', 'giochi', 'bomba-esplosione'), from: ['apps/web/src/three/PlaygroundFx.tsx'] },
    { ...scenes('Impronte nella neve', 'camminata', 'cielo-neve-impronte'), from: ['apps/web/src/three/Prints.tsx'] },
    { ...scenes('Gesti e compagnia', 'panchina, in spalla, onsen', 'compagnia-panchina', 'compagnia-in-spalla', 'compagnia-onsen'), wide: true, from: ['apps/web/src/three/togetherPose.ts', 'apps/web/src/three/TogetherFx.tsx'] },
    { ...scenes('Pesce tenuto in alto', 'pesca a piedi', 'pesca-drago'), from: ['apps/web/src/three/ShoreFx.tsx'] },
  ]);
  section('Luce, cielo e tempo', 'L’isola intera a ore e stagioni diverse.', [
    page('Isola, mezzogiorno di primavera', 'isola-giorno'), page('Isola al tramonto', 'isola-tramonto'), page('Isola di notte', 'isola-notte'), page('Isola con la pioggia', 'isola-pioggia'), page('Isola d’inverno con la neve', 'isola-neve'), page('Isola d’autunno', 'isola-autunno'), page('Isola d’estate', 'isola-estate'),
    page('Isola nel temporale', 'isola-temporale'), page('Notte d’inverno con l’aurora', 'isola-aurora'), page('Camminata', 'cammina', 'isola di prova'),
  ]);
  section('Pagine e pulsanti', 'Come si presenta il sito, al computer e al telefono.', [
    page('Pagina iniziale', 'home'), page('Duello senza iscriversi', 'duello-ospiti'), page('Profilo di uno spirito', 'profilo'), page('Mercato', 'mercato'), page('Clan', 'clan'), page('Giochi del santuario', 'giochi'), page('Cimitero', 'cimitero'), page('Tutorial', 'tutorial'), page('I miei spiriti', 'miei-spiriti'), page('Negozio', 'negozio'), page('Pagina iniziale, tema scuro', 'home-scuro'),
    page('Pagina iniziale, telefono', 'telefono-home'), page('Duello senza iscriversi, telefono', 'telefono-duello-ospiti'), page('Isola, telefono', 'telefono-isola'), page('I miei spiriti, telefono', 'telefono-miei-spiriti'), page('Negozio, telefono', 'telefono-negozio'),
  ]);
  const asset = (...files) => files.map((f) => `asset:${f}`);
  section('Disegni, icone e carte', '', [
    { it: 'Logo e marchio', pics: asset(`${SHELF}/brand/towncoded-logo.png`, `${SHELF}/brand/towncoded-marchio.png`) }, { it: 'Icona dell’app', pics: ['asset:../icon-512.png'] }, { it: 'Paesaggio della pagina iniziale', wide: true, pics: asset(`${SHELF}/brand/isola-paesaggio-v4.webp`) },
    { it: 'Riva della pesca', note: 'giorno e notte', wide: true, pics: asset(`${SHELF}/attivita/riva-giorno-v2.webp`, `${SHELF}/attivita/riva-notte-v2.webp`) }, { it: 'Orto dipinto', note: 'tre fasi', wide: true, pics: asset(...[1, 2, 3].map((n) => `${SHELF}/attivita/orto-${n}-v2.webp`)) }, { it: 'Quadro di oggi', note: 'uno per stagione', pics: asset(...['sakura', 'matsuri', 'momiji', 'yuki'].map((s) => `${SHELF}/brand/oggi-${s}-v3.webp`)) },
    { it: 'Carte da gioco', note: '52 carte e il dorso', wide: true, pics: asset('carte/0.svg', 'carte/12.svg', 'carte/25.svg', 'carte/38.svg', 'carte/dorso.svg') },
    { it: 'Icone del gioco', note: `${readdirSync(join(root, 'icone-v3')).filter((f) => f.endsWith('.svg')).length} in tutto`, wide: true, pics: asset(...['attack', 'castle', 'chat', 'forge', 'fox', 'gift', 'market', 'shrine', 'trophy', 'firework'].map((n) => `icone-v3/${n}.svg`)) },
  ]);

  const sound = ([group, file, it, note]) => ({ group, it, note, file });
  sections.push({
    title: 'Suoni e musica', sound: true, about: 'Registrazioni libere e strumenti costruiti da noi (scripts/sounds), in gruppi scaricati solo quando servono.', entries: [
      ...SOUNDS.map(sound),
      ...Object.values(SPECIALS).map((s) => sound(['Mosse speciali', 'sfx.ts · specialSound', s.name.it, s.kind])),
      ...MORE_SOUNDS.map(sound),
      ...MOUNT_KINDS.map((k) => sound(['Cavalcature', 'mountSfx.ts', ITEM_BY_ID.get(k).name.it, 'verso, abilità e volo; più acuto da cucciolo'])),
      ...slot('pet').map((p) => sound(['Animali', 'petVoice.ts', plain(p.name.it), 'verso'])),
    ],
  });

  let n = 0;
  for (const s of sections) for (const e of s.entries) e.n = ++n;
  return sections;
}

/** GLB files the game asks for that no entry shows. */
export function leftOut(sections, root, graphicAsset) {
  const shown = new Set();
  for (const s of sections) for (const e of s.entries) for (const p of e.pics ?? []) if (p.startsWith('glb:')) shown.add(p.slice(4));
  const covered = /^(spiriti|abiti|accessori|barbe|capelli|copricapi|famigli|cavalcature|album|tesoro)\//;
  const folder = join(root, SHELF);
  return readdirSync(folder, { recursive: true }).map(String).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4).replaceAll('\\', '/')).filter((f) => {
    if (shown.has(f) || covered.test(f) || DOUBLES.test(f)) return false;
    if (/^ambiente\/clan_|decorazioni\/clan_/.test(f)) return false;
    // An older version, left online for pages opened before.
    const plain = f.replace(/-(v\d+|animated|ears-v2)$/, '');
    const now = graphicAsset(plain);
    if (now && !now.endsWith(`/${f}.glb`)) return false;
    if (/^(catalogo\/home_[1-4]|ambiente\/(pine|round_tree))$/.test(plain) || plain === 'attivita/sky_turtle') return false; // shown by name: the homes, the trees, the fish `kame`
    if (!now && /-v\d+$/.test(f)) return !shown.has(f);
    const id = plain.split('/').pop();
    return !sections.some((s) => s.entries.some((e) => (e.pics ?? []).some((p) => p === `item:${id}` || p === `tank:${id}` || p.endsWith(`:${id}`) || p.includes(`/${id}.`)) || e.id === id || e.id === `home_${id}`));
  });
}

export const dateOf = (file) => statSync(file).mtimeMs;
export const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

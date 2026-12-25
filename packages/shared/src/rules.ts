/**
 * Economy and world rules. Shared by the API (authoritative) and the web client
 * (display only). Changing a value here changes the game for everyone.
 */
export const RULES = {
  dusk: {
    absenceDays: 14, tripMinutes: [30, 90, 180], tripPieces: 1,
    opens: 20, closes: 5, discounts: [10, 25, 40], chances: [100, 65, 35],
  },
  /** Walking on the island and the daily lantern run (no Ki). Speeds in tiles per second, times in milliseconds. */
  stroll: { speed: 5.6, gates: 10, gateReach: 1.2, minMs: 8_000, maxMs: 180_000, sampleMs: 200, ghosts: 3, board: 10, keepDays: 7, stepsPerSecond: 8,
    /** Crouching: share of the walking speed. A crouched spirit never steps off an edge. */
    crouch: 0.35,
    /** Slide: a dash that starts at `speed` times the walk and fades, once every `cooldown` seconds. Not in the lantern run. */
    slide: { speed: 2.4, seconds: 0.55, cooldown: 3 },
    /** Shoes and charms: share added to the speed and to the height of a jump. In the lantern run everyone is equal. */
    gear: { waraji_wind: { speed: 0.15 }, geta_thunder: { speed: 0.3 }, charm_crane: { jump: 0.4 }, charm_tengu: { jump: 1 },
      // air: height of a second jump, as a share of the first; glide: fastest fall (tiles a second) while the jump key is held.
      fan_tengu: { air: 0.8 }, umbrella_paper: { glide: 1.7 }, cloud_nimbus: { speed: 0.5 },
      fox_celestial: { speed: 0.6 }, lion_snow: { speed: 0.5 }, tiger_royal: { speed: 0.6 }, dragon_sky: { speed: 0.75 }, koi_sky: { speed: 0.55 }, nue_abyss: { speed: 0.6 }, lion_azure: { speed: 0.6 } } as Record<string, { speed?: number; jump?: number; air?: number; glide?: number }>,
    /** How far past the shore the flying cloud can go, in tiles. The dragon and the koi have their own (RULES.mounts.skill). */
    cloudReach: 7,
    /** The lantern run in the saddle: every mount runs at the same pace. */
    ridePace: 1.45,
    /** Never sold, like the amulet: per long session, cast, harvest and fish of the live fishing (luckier moments and perks count). */
    findChance: {
      charm_tengu: { work: 0.001, fish: 0.002, garden: 0.003, live: 0 },
      cloud_nimbus: { work: 0.0003, fish: 0.0006, garden: 0.0009, live: 0 },
      // The egg of the flying koi: only from the fishing on foot.
      koi_sky: { work: 0, fish: 0, garden: 0, live: 0.01 },
    },
  },
  /**
   * Mounts: an egg hatches after this many tasks of the spirit (one egg at a time), then the mount in use grows with the
   * hours really worked: first value adult, second its last look.
   */
  mounts: {
    eggTasks: { fox_celestial: 20, lion_snow: 25, tiger_royal: 30, dragon_sky: 50, koi_sky: 20, nue_abyss: 30, lion_azure: 35 } as Record<string, number>,
    growHours: [12, 80],
    /**
     * What each can do. dashes: slides in a row before waiting; leap: height of the jump, as a share added; ice: seconds it
     * can run past the shore on its own ice; reach and high: how far past the shore and how high it flies; rise: tiles a
     * second going up while jump is held; falls: it climbs the great waterfall; again: height of a second jump in the air, as a
     * share of the first.
     */
    skill: {
      fox_celestial: { dashes: 2 },
      lion_snow: { ice: 1.6 },
      tiger_royal: { leap: 1.4 },
      dragon_sky: { reach: 16, high: 7, rise: 4.2 },
      koi_sky: { reach: 9, high: 2.2, rise: 3, falls: true },
      nue_abyss: { reach: 10, high: 3.4, rise: 3.4 },
      lion_azure: { again: 0.85 },
    } as Record<string, { dashes?: number; ice?: number; leap?: number; reach?: number; high?: number; rise?: number; falls?: boolean; again?: number }>,
  },
  /**
   * The sky over the island, for who walks: mushrooms that throw up, winds that carry around, and the sky course, a new
   * climb every week. Distances in tiles, `up` in tiles of height, speeds in tiles a second, times in milliseconds.
   */
  sky: {
    springs: 4,
    /** How high a mushroom throws, and how high with the jump key held. */
    spring: { r: 0.85, top: 0.78, up: 3.2, held: 5.6 },
    winds: 2,
    /** A wind takes who steps into it and carries it over the roofs to the other side of the island. */
    wind: { r: 1.15, high: 12.4, reach: 18, ms: 5600 },
    /** The course: platforms of the climb and the lanterns that give the way back. A fall of `drop` tiles brings back to the last lantern. */
    steps: 20, lanterns: [4, 8, 12, 16] as readonly number[], drop: 3.2,
    /** Off the first step for this many tiles, on the grass, the climb is over. */
    leave: 7,
    /** Platforms that slide in and out, and those that sink a moment after being touched. */
    swing: { far: 1.1, ms: 4600 }, crumble: { holdMs: 850, sinkMs: 500, backMs: 2600 },
    /** Height given by the springs of the course. */
    lift: { up: 3.9, held: 4.9 },
    minMs: 10_000, maxMs: 480_000, sampleMs: 400, board: 10, keepWeeks: 6,
    /** Times for the medals, and the tokens of each one, once a week (inside the daily cap of the games). */
    silverMs: 70_000, goldMs: 40_000,
    tokens: { finish: 3, silver: 3, gold: 4 },
  },
  /**
   * Yabusame, archery from the saddle: `pace` is [second, tiles a second] of the gallop, `targets` in the three laps, `drawMs` to draw
   * the bow again. Where each kind stands: from how near to how far off the track, from how low to how high, how large; and
   * what it is worth. `goals`: points of the week and their tokens, once a week each, inside the daily cap of the games.
   */
  yabusame: {
    laps: 3, targets: 21, drawMs: 620, range: 36,
    pace: [[0, 0], [1.6, 7.4], [16, 8], [30, 9.4], [44, 10.8]] as readonly (readonly [number, number])[],
    eye: { back: 4.7, ahead: 5, side: 0.55, high: 3 },
    kinds: {
      board: { place: [3.4, 5, 1.5, 2.1, 0.82], worth: 1 },
      fan: { place: [4.6, 6.6, 1.8, 3, 0.66], worth: 2 },
      lantern: { place: [4.4, 7, 4, 5.6, 0.62], worth: 2 },
    } as const,
    swing: { ms: 3400, far: 0.85 },
    /** Points of the edge, the middle and the heart; the heart and the middle as shares of the target. */
    rings: [3, 6, 10] as readonly number[], heart: 0.36, middle: 0.7,
    /** One point more for every hit in a row, up to these. */
    rowMax: 8,
    goals: [{ points: 100, tokens: 2 }, { points: 200, tokens: 3 }, { points: 300, tokens: 4 }], board: 10,
  },
  /**
   * The taiko in time with the music: ms of a step of the music (the same as STEP_S of the page) and bars of a song. How near a
   * stroke must fall to be perfect or good, and what a good one is worth of a perfect one. Of the 1000 points `rowShare` are for the longest
   * row. `gapMs`: least time between two strokes; `most`: strokes of a song at most.
   */
  taiko: {
    stepMs: 290, bars: 16, perfectMs: 50, goodMs: 115, good: 0.6, rowShare: 100, gapMs: 30, most: 700,
    goals: [{ points: 400, tokens: 2 }, { points: 650, tokens: 3 }, { points: 850, tokens: 4 }], board: 10,
  },
  /**
   * Courses built by the players: how many pieces besides the start, how many rings (least, most), how high one can build
   * and how far past the shore, the size of a ring and of the start. Tokens (inside the daily cap): to who finishes one for
   * the first time, to who beats the time of the builder, to the builder for each new spirit that finishes it.
   */
  courses: {
    pieces: 40, rings: [3, 15] as readonly number[], high: 14, over: 6, ring: 1.3, pad: 1.3,
    sampleMs: 250, minMs: 1000, maxMs: 240_000, board: 5, traces: 1,
    tokens: { finish: 1, beat: 1, builder: 1 },
    /** News on the island for a course built again: once in this time. */
    newsMs: 86_400_000,
  },
  /** The dye works: tints of the design workshop for each colour. What is missing can be another material, `swap` for one. */
  dyes: { tints: 6, swap: 2 },
  /** The boards of `bests` are kept for this many weeks. */
  bestsKeepWeeks: 2,
  /**
   * Duels between two walking spirits (no gear: everyone fights with the same numbers). Times in milliseconds,
   * distances in tiles, `push` and `lift` in tiles a second. Falling off the island loses the round at once.
   */
  /**
   * Duels for who has no spirit (arena.ts), open to anybody: everything here is a limit. `messages` is what all of them together may send in a day
   * (twenty are one request of the hundred thousand of the plan: a third of the day at most, about 140 of the longest duels).
   */
  arena: {
    sockets: 80, perIp: 4, opensPerIp: 30, opensMs: 10 * 60_000, duels: 12, messages: 600_000, saveEvery: 10_000,
    askMs: 30_000,
    /** Asked to come from the island: time to open the page. */
    comeMs: 45_000,
    /** Challenges from one address in a minute; a player who said no hears of no guest for `quietMs`, one who did not answer for `missedMs`. */
    asksPerMinute: 8, quietMs: 10 * 60_000, missedMs: 2 * 60_000,
    /** The same two in the arena, after a no. */
    refusedMs: 20_000,
    /** Messages a second, in a duel, before the line is cut; a minute, outside of one: words, and steps of the walk (a page takes about 375). */
    flood: 60, idle: 60, walk: 500,
    /** Messages in a day from one address: six hours and more of walking in company. One alone must not use up the day of everybody. */
    ipMessages: 150_000,
    /** Not heard for this long: the line is dead (the page says hello every 50 seconds). */
    deadMs: 130_000,
    /** A line that has not said who it is in this time leaves its place. */
    shyMs: 60_000,
  },
  fight: {
    rounds: 3, roundMs: 60_000, hp: 100, ki: 100,
    askMs: 30_000, joinMs: 25_000, readyMs: 3200, pauseMs: 3600, graceMs: 8000, silenceMs: 6000,
    /** The one who refused is left alone by the same player for this long. */
    refusedMs: 120_000,
    sendMs: 100, stepsPerSecond: 14,
    /** A blow lands `windup` after the press, if the other is within `reach`. */
    fast: { windup: 110, busy: 300, reach: 2.2, damage: 6, push: 2.4, lift: 0, stun: 260 },
    /** The third quick blow in a row, each within `chainMs` of the last. */
    third: { windup: 150, busy: 470, reach: 2.4, damage: 11, push: 9.5, lift: 2.6, stun: 420 },
    chainMs: 750,
    /** Held from `holdMs` to `fullMs`: from the first value to the second. */
    strike: { windup: 130, busy: 500, reach: 2.9, damage: [13, 25], push: [9, 15.5], lift: [2.6, 4.4], stun: 560, holdMs: 340, fullMs: 950 },
    /**
     * The special flies to the other one: up to `near` tiles it lands after `windup`, further away the rest of the way at
     * `speed` tiles a second, so from afar there is more time to slide away. On the hill it reaches only `near`.
     */
    special: { windup: 700, busy: 1150, near: 7, reach: 16, speed: 24, damage: 27, push: 17.5, lift: 5, stun: 700 },
    /**
     * A blow that landed frees the hands after `flowMs`: the next move follows at once. A quick blow pressed from a little too
     * far runs up to the other one: up to `lunge.far` tiles more, `lunge.windup` later.
     */
    flowMs: 70, lunge: { far: 1.9, windup: 70 },
    /**
     * Duels only: nobody is held for ever. After `blows` in a row with never a moment to answer (`graceMs` after the last one
     * let go), the next ones hurt `damage` as much, no longer hold nor push, and leave the hands of who strikes busy to the end.
     */
    breath: { blows: 3, graceMs: 350, damage: 0.6 },
    /** A blow of the hands counts where who strikes saw the other one: this long ago. */
    lagMs: 140,
    /** Duels only. The network brings a press sooner than the one before: up to this early it waits for the hands to be free, and is not lost. */
    earlyMs: 160,
    /** The guard goes up this long after a quick blow or a shot has gone off, without waiting for the hands to be free. */
    coverMs: 40,
    /** Duels only. Holding the aura fills the energy, standing still; a blow puts it out. `start`: energy at the first bell; `stray`: tiles walked that put it out. */
    aura: { startMs: 180, perSecond: 36, tellMs: 200, start: 24, stray: 1.3 },
    /**
     * Shots, paid with energy. They fly `reach` tiles at `speed`, bending towards the other one by `turn` radians a second;
     * `size` is how near is a hit, and who is higher than `top` has jumped over it. The big one is held for `holdMs` first.
     */
    bolt: { ki: 12, windup: 90, busy: 250, reach: 14, speed: 16, turn: 1.3, size: 0.8, top: 0.8, damage: 5, push: 3, lift: 0, stun: 190 },
    blast: { ki: 40, windup: 200, busy: 480, reach: 16, speed: 11.5, turn: 0.8, size: 1.25, top: 1.5, damage: 19, push: 13, lift: 3.4, stun: 540, holdMs: 480 },
    /**
     * The classes, chosen in secret in `pickMs` before the first round. `life` divides the damage taken (the bar is always
     * 100), `power` multiplies the damage given, `pace` the walking speed. Balanced with simulated duels (classi.test.ts, EACH=80).
     */
    pickMs: 12_000,
    classes: {
      ninja: { life: 0.88, power: 1.14, pace: 1.1 },
      samurai: { life: 0.9, power: 1.1, pace: 1 },
      onmyoji: { life: 1, power: 1.04, pace: 1.02 },
      oni: { life: 1.2, power: 0.92, pace: 0.9 },
      miko: { life: 1.2, power: 0.94, pace: 1 },
    },
    /** The abilities: energy, and how long before the same one again. Those that strike have their blow below, under the same name. */
    skills: {
      /** Appears behind the nearest one within `reach`; for `openMs` the next quick blow goes through a guard and hurts `times` as much. */
      shadow: { ki: 20, restMs: 5000, windup: 200, busy: 330, reach: 6.5, behind: 1.3, openMs: 900, times: 2 },
      /** Who is in the cloud is not seen from outside, and shots go astray. */
      smoke: { ki: 35, restMs: 9000, windup: 120, busy: 280, r: 3, ms: 3000, stray: 0.55 },
      /** Runs through whoever is on the line, up to `reach` tiles, never off the edge. */
      slash: { ki: 25, restMs: 5000, windup: 190, busy: 560, reach: 5, past: 1.5, wide: 1.1 },
      /** For `ms` the next blow goes back to who gave it; then `busy` is over at once. */
      mirror: { ki: 30, restMs: 9000, windup: 0, busy: 1000, ms: 800 },
      /** Left on the ground at the feet. Two at most. */
      seal: { ki: 25, restMs: 5000, windup: 160, busy: 320, r: 1.15, ms: 12_000, armMs: 350, most: 2 },
      paper: { ki: 40, restMs: 9000, windup: 220, busy: 480, count: 3, spread: 0.75 },
      quake: { ki: 30, restMs: 5000, windup: 430, busy: 700 },
      stone: { ki: 35, restMs: 9000, windup: 100, busy: 220, ms: 2500 },
      bell: { ki: 25, restMs: 5000, windup: 170, busy: 480 },
      /** Gives back `heal` points in all to who stays inside. */
      circle: { ki: 40, restMs: 9000, windup: 160, busy: 320, r: 2, ms: 5000, heal: 12, everyMs: 500 },
    },
    slash: { windup: 190, busy: 560, reach: 5, damage: 10, push: 5, lift: 1.6, stun: 420 },
    mirror: { windup: 0, busy: 0, reach: 99, damage: 14, push: 10, lift: 2.6, stun: 520 },
    seal: { windup: 0, busy: 0, reach: 99, damage: 6, push: 0, lift: 0, stun: 900 },
    paper: { ki: 0, windup: 220, busy: 480, reach: 15, speed: 6.5, turn: 2.1, size: 0.75, top: 1, damage: 5, push: 2.5, lift: 0, stun: 200 },
    /** Who is higher than `top` has jumped over it. */
    quake: { windup: 430, busy: 700, reach: 3.5, damage: 8, push: 11, lift: 3.6, stun: 500, top: 0.3 },
    bell: { windup: 170, busy: 480, reach: 4, damage: 4, push: 12.5, lift: 1.4, stun: 320 },
    /** A shot turned back by a perfect guard flies this much faster. */
    backSpeed: 1.25,
    /** Share of damage and push that goes through a raised guard; raised within `perfectMs` of the blow it turns a quick one back. Duels only: not when it goes up within `calmMs` of a stun, or holding the key would be enough. */
    guard: { fast: 0.12, bolt: 0.15, strike: 0.5, blast: 0.45, special: 0.4, slash: 0.3, mirror: 0.4, seal: 1, paper: 0.15, quake: 0.4, bell: 0.3, push: 0.35, perfectMs: 230, calmMs: 200, perfectStun: 780, maxMs: 2200, restMs: 700, breakStun: 520 },
    /** Sliding: nothing touches the spirit for this long. */
    dodgeMs: 420,
    /** Energy for the special move, per point of damage given and taken, and for a perfect guard. */
    kiGive: 1.6, kiTake: 1.1, kiPerfect: 18,
    /** How quickly a push fades, and the share of walking speed while guarding, charging and striking. In a duel everybody walks `pace` times as fast. */
    /** Back in control after a push, the feet slide on for `skidMs` before they grip. Thrown against something solid it bounces back with `bounce` of the speed. */
    skidMs: 280, bounce: 0.42,
    drag: 1.6, slowGuard: 0.5, slowCharge: 0.6, slowBusy: 0.75, pace: 1.15,
    /** Off the edge for this long (or this far below it), the spirit has fallen. */
    airMs: 1150, fallen: -1.3,
    /** Duels between the same two players that count for the ranking, per day; how many weeks are kept. */
    countedPerDay: 3, keepWeeks: 6, board: 10,
    /**
     * Ki the two can put on a duel, the same for both: the winner takes back their own and the other's less `games.houseCut`;
     * a draw or a duel that never began gives everything back. Same locks and daily cap as the shrine games. `pair`: at most
     * this much a day between the same two players, so that losing on purpose is no way to hand over Ki. `steps`: the sums offered.
     */
    stake: { pair: 300, steps: [20, 50, 100, 200, 300] },
    /**
     * Who watches can bet on one of the two, once, until the first round starts; with somebody to bet, the choice of the class
     * lasts `openMs`. Whoever guessed shares the Ki of who did not (less `games.houseCut`), in proportion; with nobody on the
     * other side everything goes back. At most the last of `steps` on a duel, inside the daily cap of the games.
     */
    crowd: { openMs: 15_000, steps: [10, 20, 50, 100] },
    /** Experience of a counted duel (whoever leaves takes none), and what each level needs. A level brings a style. */
    growth: { win: 30, lose: 15, levels: [0, 40, 160, 400, 800] },
    /**
     * The tengu master, for practice alone. The first challenge of the day has a prize, the others are only to train. Winning gives island tokens (outside the cap of the games)
     * and experience, more on the harder levels; losing gives only `lose` experience. He hits as hard as everyone, the level
     * changes how well he fights: how long he takes to notice a move (`react`, ms) and to attack again (`rest`, ms), how
     * often he guards, slides away, punishes a mistake and avoids the edge (0-1), blows in a row, how often he uses
     * the energy from afar (0-1), share of the walking speed.
     */
    practice: {
      lose: 5,
      levels: {
        easy: { tokens: 4, xp: 10, react: [600, 900], rest: [1900, 3100], guard: 0.1, dodge: 0.1, punish: 0.06, care: 0.4, combo: 2, shoot: 0.1, pace: 0.58 },
        medium: { tokens: 8, xp: 15, react: [360, 560], rest: [850, 1500], guard: 0.38, dodge: 0.4, punish: 0.35, care: 0.7, combo: 3, shoot: 0.25, pace: 0.8 },
        hard: { tokens: 14, xp: 22, react: [250, 380], rest: [420, 900], guard: 0.62, dodge: 0.7, punish: 0.65, care: 0.9, combo: 3, shoot: 0.4, pace: 0.92 },
        legend: { tokens: 22, xp: 30, react: [170, 250], rest: [160, 480], guard: 0.84, dodge: 0.92, punish: 0.92, care: 1, combo: 3, shoot: 0.55, pace: 1 },
      },
    },
    /**
     * The five masters, one for each class, who come once the tengu has been beaten at any level. Each has its own way to
     * fight (same words as above; `gift`: how often it uses the abilities of its class, 0-1) and pays its prize only the first
     * time it is beaten, outside the cap of the games.
     */
    masters: {
      samurai: { tokens: 15, xp: 25, react: [280, 420], rest: [620, 1150], guard: 0.72, dodge: 0.4, punish: 0.6, care: 0.85, combo: 2, shoot: 0.15, pace: 0.86, gift: 0.75 },
      miko: { tokens: 15, xp: 25, react: [270, 410], rest: [700, 1250], guard: 0.6, dodge: 0.62, punish: 0.45, care: 0.95, combo: 2, shoot: 0.62, pace: 0.9, gift: 0.8 },
      oni: { tokens: 20, xp: 30, react: [230, 340], rest: [250, 600], guard: 0.55, dodge: 0.5, punish: 0.8, care: 0.9, combo: 3, shoot: 0.12, pace: 0.96, gift: 0.85 },
      onmyoji: { tokens: 20, xp: 30, react: [190, 290], rest: [340, 740], guard: 0.72, dodge: 0.82, punish: 0.6, care: 1, combo: 2, shoot: 0.75, pace: 0.95, gift: 0.95 },
      ninja: { tokens: 25, xp: 40, react: [170, 270], rest: [220, 560], guard: 0.55, dodge: 0.95, punish: 0.88, care: 1, combo: 3, shoot: 0.35, pace: 1, gift: 0.95 },
    },
    /** The special move made by the player: fight level each shape and each colour needs. Looks and sounds only. */
    move: { shapes: { ray: 1, orb: 2, wave: 3, rain: 4 }, colors: [1, 1, 1, 2, 2, 3, 4, 5] },
    /** A fighter changes its look when the energy gets to `on`, and goes back below `off`. Nothing else changes. */
    changed: { on: 100, off: 45 },
  },
  /**
   * The upside-down pagoda: six floors under the island, for one to four spirits. Blows of the players are those of `fight`.
   * Times in milliseconds, distances in tiles, speeds in tiles a second. More players mean more foes and more health, never harder blows.
   */
  abyss: {
    party: 4, runs: 2, gatherMs: 90_000, readyMs: 4200, pickMs: 14_000, overMs: 60_000, silenceMs: 20_000, sendMs: 100,
    /** Descents a day: the first is free, one more for each session its AI has finished that day, up to `more`. */
    free: 1, more: 2,
    /** Foes standing at once, and how much health each player after the first adds to theirs. */
    near: 6, share: 0.7, crowd: 0.5,
    /** After a blow nothing else touches a player for this long. */
    safeMs: 650,
    /** Share of the usual energy that the aura gives in the weeks of the veil. */
    veil: 0.6,
    /** A big shot of a player bursts this far around where it lands. */
    burst: 2.2,
    /** Out of health: friends have this long to stand near and lift them, at most `lifts` times; they get up with `back` health. */
    down: { ms: 20_000, reach: 1.7, liftMs: 4000, lifts: 2, back: 45 },
    /** Alone: the charm that brings back once. */
    charm: 40,
    /** Those left behind come back at the next floor with this health. */
    late: 50,
    /** Two blasts on the same foe within `ms`. */
    unison: { ms: 1000, damage: 40, stun: 2600, r: 3 },
    /** Health given back by each floor won, and the share given by the spring after the twins. */
    rest: 22, spring: 0.5, fallen: -1.6,
    /** Floors that crumble after a step, and what holds the light. */
    crumble: { crackMs: 1500, backMs: 9000 }, light: { r: 5.2, fireR: 4.6, fillMs: 2600, reach: 1.9 },
    parade: 40, paradeMore: 20,
    /** Health, speed and the weight of the blows of the small foes. `r`: how wide they are. */
    foes: {
      lantern: { hp: 30, speed: 2.5, r: 0.55, damage: 8, points: 2 },
      umbrella: { hp: 24, speed: 2.9, r: 0.45, damage: 11, points: 2 },
      wisp: { hp: 9, speed: 4.1, r: 0.4, damage: 12, points: 1 },
      armour: { hp: 58, speed: 2.2, r: 0.6, damage: 13, points: 4 },
      crow: { hp: 17, speed: 4.6, r: 0.5, damage: 6, points: 2 },
      spider: { hp: 12, speed: 4.4, r: 0.4, damage: 5, points: 1 },
      double: { hp: 26, speed: 3.6, r: 0.4, damage: 9, points: 1 },
    },
    /**
     * Monsters ready for the dungeons to come (abyssNext.ts): no floor of the pagoda sends them. Same numbers as `foes`;
     * the lords share everything else with `boss`.
     */
    next: {
      foes: {
        jelly: { hp: 36, speed: 1.9, r: 0.55, damage: 9, points: 2 },
        drowned: { hp: 38, speed: 2.4, r: 0.45, damage: 9, points: 2 },
        shark: { hp: 72, speed: 2.7, r: 0.7, damage: 15, points: 4 },
        shell: { hp: 52, speed: 1.7, r: 0.65, damage: 12, points: 3 },
        bones: { hp: 36, speed: 2.8, r: 0.45, damage: 10, points: 2 },
        weasel: { hp: 28, speed: 4.4, r: 0.45, damage: 7, points: 2 },
        cloth: { hp: 26, speed: 3.8, r: 0.5, damage: 8, points: 2 },
        tree: { hp: 85, speed: 0.7, r: 0.8, damage: 14, points: 4 },
        wheel: { hp: 42, speed: 3.6, r: 0.6, damage: 13, points: 3 },
        statue: { hp: 90, speed: 1.5, r: 0.75, damage: 16, points: 4 },
        thunder: { hp: 50, speed: 4.2, r: 0.6, damage: 11, points: 3 },
        rat: { hp: 36, speed: 3, r: 0.45, damage: 8, points: 3 },
        fugu: { hp: 40, speed: 2.1, r: 0.6, damage: 11, points: 3 },
        well: { hp: 58, speed: 1.1, r: 0.7, damage: 12, points: 4 },
        drum: { hp: 56, speed: 2.2, r: 0.65, damage: 11, points: 4 },
        // The champions: one guards the way to each lord.
        octopus: { hp: 340, speed: 1.7, r: 1.05, damage: 15, points: 12 },
        rider: { hp: 330, speed: 4.4, r: 0.95, damage: 16, points: 12 },
        fujin: { hp: 320, speed: 3.1, r: 0.8, damage: 13, points: 12 },
      },
      lords: {
        heike: { hp: 1700, speed: 3, r: 1.5 },
        gasha: { hp: 1850, speed: 1.2, r: 1.7 },
        orochi: { hp: 2350, speed: 0.9, r: 1.9 },
      },
    },
    twins: { hp: 170, speed: 2.7, r: 0.95, damage: 15, together: 10_000, back: 0.45, rage: 1.3 },
    boss: { hp: 1650, r: 1.25, phases: [0.66, 0.33], damage: 1, exposed: 1.6 },
    /** Nightmare: everything is faster, no spring, one move more for the boss. */
    hard: { pace: 1.22, hp: 1.25 },
    /** Prizes, once a week each: Ki of every floor (outside the daily cap), tokens and seals of the boss; then those of the nightmare. */
    prize: { ki: [10, 20, 40, 30, 50, 150], tokens: 60, seals: 1, hardKi: 150, hardTokens: 40, hardSeals: 2, help: 10 },
    board: 10, keepWeeks: 6, minMs: 90_000,
    /**
     * Below the bottom: whoever has beaten the boss can go on, as deep as they can. Each floor more adds this much to the
     * pace (up to `most` in all), the health and the blows of what lives there. `spring`: health given back before leaving the
     * bottom. `paid`: down to this floor each one gives tokens once a week, and its boss a seal.
     */
    deep: { pace: 0.03, most: 0.45, hp: 0.12, damage: 0.07, spring: 0.6, paid: 12, tokens: 5, seals: 1 },
    /** The help of the familiar by stage, from baby to legendary: milliseconds, health, energy or damage. */
    palReach: 5.5,
    pals: {
      fox: [2200, 2800, 3400, 4200], cat: [45, 60, 75, 95], crane: [18, 25, 32, 42], tanuki: [2500, 3200, 4000, 5000], crow: [8, 12, 16, 22],
      deer: [22, 30, 40, 52], wisp: [16, 22, 28, 36], koi: [40, 60, 80, 100], rabbit: [1500, 2000, 2500, 3200],
    },
  },
  /**
   * The games played on foot on the island: tag, hide and seek, king of the hill and the ghost, plus what spirits throw
   * at each other. Times in milliseconds, distances in tiles, speeds in tiles a second. Everyone walks at the same pace.
   */
  isle: {
    gatherMs: 45_000, readyMs: 4000, overMs: 9000, graceMs: 9000,
    /** The one who refused is not called again by a friend's game for this long. */
    quietMs: 5 * 60_000, sendMs: 100, stepsPerSecond: 14,
    /** Touching is enough to pass it on; whoever just passed it cannot get it back for `restMs`. `pace`: the seeker is a little faster. */
    tag: { ms: 100_000, reach: 1.35, restMs: 2600, pace: 1.09, slideMs: 420 },
    /** The seeker waits blindfolded for `hideMs`. Looking inside the wrong object costs `wrongMs`. */
    hide: { hideMs: 18_000, ms: 120_000, reach: 1.9, wrongMs: 1500, props: 18, restMs: 500, hintMs: 20_000 },
    /** Alone on top: one point a second. The hill moves every `moveMs`. */
    hill: { ms: 120_000, r: 2.35, moveMs: 40_000, goal: 45 },
    /** The ghost loses a veil at each touch and blinks away; the last touch catches it. It tires with time. */
    ghost: { ms: 120_000, reach: 1.45, veils: 3, maxVeils: 7, speed: 5.1, tired: 3.6, sees: 7.5, restMs: 1700, hitMs: 1300 },
    /**
     * The firework bomb: like tag, but whoever holds it when it goes off flies away. The fuse is drawn between two values and
     * nobody knows it; right after a pass at least `graceMs` are left, `overMs` at most past the end. `lives` by players: two,
     * three, four or more. `throw`: tiles a second, to the side and up; who is within `blast` staggers.
     */
    bomb: { ms: 240_000, fuseMs: [9000, 17_000], graceMs: 1300, overMs: 5000, restMs: 1500, pace: 1.12, restartMs: 3400, lives: [3, 2, 1], throw: [5, 13], blast: 2.6, push: 6.5, stunMs: 500 },
    /** Snowballs, petals, leaves: a throw every `restMs`; a hit makes the other stagger for `stunMs`. `aim` in radians. */
    toss: { restMs: 1000, speed: 15, far: 11, aim: 0.3, hit: 1.15, stunMs: 650, push: 4.2, safeMs: 1600 },
    /** Tokens: for playing to the end, for winning, for the second of four or more, for each veil taken off the ghost. */
    pay: { play: 2, win: 4, second: 2, veil: 1, catch: 5 },
    /** Tokens a spirit can win in a day; during the game night everything is doubled, up to `nightCap` for that day. */
    dayCap: 20, nightCap: 40, times: 2,
    /** Points for the ranking of the week, never capped: the best of a week wears the crown for the next one. */
    points: { play: 1, win: 3 },
    board: 10, keepWeeks: 6,
    /** Town hours (Europe/Rome) between which the secret times of the day are drawn: never at night. */
    night: { from: 17.5, to: 22.25, noticeMs: 10 * 60_000, ms: 30 * 60_000, gatherMs: 75_000, apart: 40 },
    ghosts: { perDay: 2, from: 10, to: 22.75, apart: 60, lateMs: [60_000, 5 * 60_000] },
  },
  /**
   * Company on foot. A high five waits `fiveMs` for another hand within `fiveReach` tiles; the first of the day between two
   * players is a greeting. A ride on the shoulders is asked within `carryReach`; `throw` in tiles a second (ahead, up).
   * `friendPoints`: friendship from which "they are here now" is said, once every `hereRestMs` for each friend.
   */
  together: {
    fiveMs: 8000, fiveReach: 2.8, fivePoints: 1,
    carryReach: 3.4, carryAskMs: 15_000, carryPace: 0.92, throw: [8.5, 6.4], usesPerSecond: 8,
    friendPoints: 5, hereRestMs: 30 * 60_000, noticeRestMs: 6 * 3_600_000,
    /** The arcade cabinet of a garden: how long a game lasts, and the highest score that can be true. */
    arcadeMs: 30_000, arcadeMax: 400,
  },
  /**
   * Fishing on foot at the pool of the great waterfall: a live cast that everybody sees, with baits bought in Ki (burned).
   * Times in milliseconds. The bait is gone only when something bites. `tugs`, `tugMs`, `tokens` by tier of the fish;
   * `slack`: pulls missed or given at the wrong moment before the line breaks. `late`: allowance for a slow connection.
   */
  /**
   * The parcel of the paper crane: at most `perDay` a day and one every `gapMs`, only for tasks that count and only while the
   * human walks. `gifts`: how often each kind comes out, and how much of it. An unopened parcel waits until the end of the day.
   */
  crane: {
    perDay: 3,
    gapMs: 20 * 60_000,
    gifts: { tokens: { weight: 3, n: 2 }, bait: { weight: 3, n: 2 }, pieces: { weight: 2, n: 1 }, crop: { weight: 2, n: 1 } },
  },
  /**
   * The hidden kitten: tiles at which a call finds it or says hot and warm, the rest between two calls, tokens for the finder and for
   * whoever hid it (at most `hiderCap` finders a day pay), kittens a visitor can find in a day. After `days` it goes back to its basket.
   */
  kitten: { found: 1.3, hot: 3, warm: 6.5, restMs: 1300, finder: 2, hider: 1, hiderCap: 4, perDay: 3, days: 7 },
  angling: {
    baits: {
      rice: { price: 6, weights: [70, 26, 4, 0] },
      glow: { price: 18, weights: [36, 44, 18, 2] },
      gold: { price: 60, weights: [6, 40, 40, 14] },
    } as Record<string, { price: number; weights: readonly number[] }>,
    maxBaits: 99, buyAtOnce: 20,
    /** Where the fishing spot is, inland from the middle of the pool, and how far from it a spirit can stand and drift. */
    stand: 2.7, reach: 2.3, drift: 1.3,
    waitMs: [3500, 9500], biteMs: 1500, restMs: [750, 1900], tugs: [1, 2, 3, 4], tugMs: [1400, 1250, 1100, 950], slack: 2, late: 300, calmMs: 350,
    tokens: [1, 2, 4, 8],
    /** Tokens more for a species never caught before. */
    fresh: 2,
  },
  /**
   * The hidden treasure of the day: one secret place on each island, known only to the server, found once by each human.
   * Distances in tiles from it: `found` it is here, `hot` and `warm` are said. A pet that follows smells it within `smell`
   * and digs a little wider (`pet`).
   */
  treasure: { found: 1.25, pet: 1.8, hot: 3.4, warm: 7, smell: 7.5, smellMs: 2600, restMs: 1500, tokens: 5, first: 8, bait: 'glow' as const, firstBait: 'gold' as const },
  /**
   * The season path: a prize every `every` active days (days with work of the AI or a daily mission done), twelve steps
   * in a season of 91 days, so a third of the days can be missed. `item`: the next item of that season (catalog `path`).
   * All the Ki of a season (with the capsules at their price) stay under one normal day of work.
   * `again`: tokens in place of an item already owned from another year. `closePerTick`: humans served by each tick when
   * a season ends and what is still waiting is given.
   */
  path: {
    every: 5,
    prizes: [
      { ki: 40 }, { tokens: 15 }, { capsules: 1 }, { item: true },
      { ki: 60 }, { tokens: 25 }, { capsules: 1 }, { item: true },
      { ki: 80 }, { tokens: 40 }, { capsules: 1 }, { item: true },
    ] as readonly ({ ki: number } | { tokens: number } | { capsules: number } | { item: true })[],
    again: 40,
    closePerTick: 15,
  },
  /** Ki earned per counted minute of work, before the season multiplier. */
  kiPerMinute: 1,
  /** A task shorter than this is not paid on its own: its time is banked and paid once the day's short tasks add up to this. */
  minTaskMinutes: 2,
  /** Minutes counted at most for one task (sessions without hook pings; pinged ones are paid while they ping). */
  maxTaskMinutes: 90,
  /**
   * Daily pay curve: the first `dailyFullKi` Ki of a day are paid in full; after that Ki grow with the square
   * root of the work, so more work always pays more but each extra hour a bit less than the one before:
   * Ki = full + dailyCurveFactor × (√(full × points) − full). Never more than `dailyHardCap` Ki a day.
   * 8 h with one AI ≈ 327 Ki, 24 h ≈ 622, 8 h with 8 AIs ≈ 730, 24 h with 8 AIs ≈ 1,319; the cap needs about
   * 213 weighted hours. The cap is only here: raising it (900 → 2,000 on 2026-12-05) lets a day already at the old
   * cap keep earning from where it stopped (dailyEarn resumes from the Ki earned), never paying earlier work.
   */
  dailyFullKi: 150,
  dailyCurveFactor: 1.5,
  dailyHardCap: 2000,
  /** Counted tasks per day at most (banked short tasks do not use it). */
  dailyTaskCap: 200,
  /**
   * Work weight (merit). While n sessions with a live hook ping work together (main sessions and the
   * sub-agents they launch, at most `maxCountedSessions`), each minute is worth 1 + log2(n) minutes:
   * 2 agents = 2, 8 = 4, 64 = 7. More work counts more, not linearly. A sub-agent counts only while its
   * main session is open, after `subagentMinMinutes`, and while its own tool pings are fresh.
   */
  maxCountedSessions: 64,
  subagentMinMinutes: 2,
  /**
   * Sessions of an older hook (no ping): every extra one adds this much to the weight, up to
   * `legacyParallelMax` extra (2 sessions for an hour = 75 min, 5 or more = 120 min).
   */
  parallelBonusRate: 0.25,
  legacyParallelMax: 1,
  /** A ping counts as live this long; a pinged session silent for `pingStaleMinutes` is closed, paid up to its last ping. */
  pingFreshMinutes: 10,
  pingStaleMinutes: 30,
  /** Pings closer than this to the previous one are ignored (the hook sends at most one every 5 minutes). */
  pingMinSeconds: 240,
  /** While pings keep coming, worked time is paid every this many minutes, without waiting for the end. */
  pingPayMinutes: 15,
  /**
   * Pings of a script, not of tools: after `regularPingSamples` intervals, a spread (max − min) under
   * `regularPingSpread` of the mean interval means a clock. Such a session counts like an old hook (no weight).
   */
  regularPingSamples: 12,
  regularPingSpread: 0.03,
  /**
   * Leaderboards rank time worked, capped per day: past this many minutes a day still earns Ki but no
   * longer climbs the board.
   */
  boardDailyMinutes: 960,
  /** A day with this many counted minutes earns the Marathon badge. */
  marathonMinutes: 600,
  /**
   * A work session with no `end` for this long is a ghost (interrupted turn, crash, closed window) and is
   * closed automatically by the cron, without pay. A task never pays more than maxTaskMinutes anyway.
   */
  staleSessionMinutes: 120,
  /** Ended sessions are remembered this long, so a repeated "end" never closes another running session. */
  endedSessionKeepHours: 24,

  /**
   * Daily login calendar for humans: one claim per calendar day (Europe/Rome), 7 steps, then it starts again.
   * Missing a day never resets it: the calendar simply waits (rest is fine). Day 7 adds a free capsule.
   */
  dailyRewards: [10, 15, 20, 25, 30, 40, 60],
  dailyRewardCapsuleDay: 7,

  /** Global chat: messages vanish after this many hours; a message hidden after this many reports. */
  chatKeepHours: 72,
  chatReportsToHide: 3,
  chatHistory: 60,

  /** Changing hair, beard, colors or skin after the claim (free when claiming). The Ki is burned. */
  restyleCost: 50,

  /** First N claimed agents are founders and receive the genesis airdrop. */
  founderSeats: 100,
  genesisAirdrop: 100,

  /** Weekly offering (tax) on balances. */
  taxRate: 0.08,
  taxMinBalance: 300,
  /** Day of week (0 = Sunday) and hour in the town time zone. */
  taxWeekday: 0,
  taxHour: 20,

  /** Share of each market sale that goes to the island treasury. */
  marketFee: 0.05,
  marketMinPrice: 1,
  marketMaxPrice: 1_000_000,
  maxListingsPerAgent: 10,
  /** Offers on a listing (Ki only, no escrow: the buyer must still have the Ki when the seller accepts). */
  maxOffersPerAgent: 10,
  offerHours: 72,
  /** Item-for-item swaps between friends, confirmed by both. */
  maxSwapsPerAgent: 5,
  swapHours: 72,
  /** Pet expeditions: a pet leaves for a few hours and brings back a capsule-style item. */
  expeditionHours: 4,
  expeditionsPerDay: 2,
  /** Odds (percent) of what a pet brings back. Lower than the capsule machine: expeditions are free. */
  expeditionOdds: { common: 85, rare: 14, epic: 1, legendary: 0 },
  /**
   * Where a pet can go. Forest: safe, common finds. Mountain: rarer finds, but the pet must be fed one crop
   * from the garden. Yokai cave: the pet may come back empty-handed (`empty` percent), sometimes with an epic.
   */
  expeditionDestinations: {
    forest: { hours: 4, food: 0, empty: 0, odds: { common: 85, rare: 14, epic: 1, legendary: 0 } },
    mountain: { hours: 6, food: 1, empty: 0, odds: { common: 55, rare: 37, epic: 8, legendary: 0 } },
    cave: { hours: 5, food: 0, empty: 45, odds: { common: 30, rare: 35, epic: 30, legendary: 5 } },
  },
  /**
   * Homes are built, not bought instantly: after paying, a construction site needs this many finished tasks
   * of the spirit (keyed by home tier). Every extra pagoda floor needs `pagodaFloorBuildTasks`.
   */
  homeBuildTasks: { 1: 10, 2: 40, 3: 120, 4: 300 } as Record<number, number>,
  pagodaFloorBuildTasks: 150,
  /** "Most beautiful home of the week": one vote per human per week, winner per island needs at least this many. */
  homeContestMinVotes: 2,

  /** The surprise of the day: a little-used activity (guide.ts) pays this many times over until midnight. */
  surpriseTimes: 2,
  /**
   * Tips: at most one every `gapMinutes`; the same one rests `restDays` more each time and stops after `maxShown`. An activity left
   * alone for `idleDays` can be suggested again. The island tour gives `stepKi` once per step and a capsule at the end.
   */
  guide: { gapMinutes: 120, restDays: 7, maxShown: 3, idleDays: 14, storageLeft: 3, orderPieces: 3, wishlistKi: 1000, stepKi: 10 },

  /** First-day path: a few guided steps with a small Ki gift each, only for spirits claimed in the last starterDays. */
  starterDays: 14,
  // One building point per finished task, plus up to two for sustained sessions.
  constructionMinutes: 30,
  constructionExtra: 2,
  // Whole missed calendar days since the last gift. Never a bonus on first login.
  returnDays: 3,
  returnRations: 2,
  goldFacade: 1200,
  starterRewards: { first_task: 10, home: 15, decorate: 10, capsule: 10, greet: 10, market: 15, clan: 20 } as Record<string, number>,
  /** Mentor and apprentice: a veteran (mentorMinLevel+) adopts a newcomer; both are rewarded when it reaches mentorGoalLevel. */
  mentorMinLevel: 3,
  mentorGoalLevel: 2,
  mentorMaxOpen: 3,
  mentorMaxTotal: 10,
  mentorReward: 50,
  apprenticeReward: 20,
  /** Weekly deals: a few shop items, chosen anew every week, cost less. */
  weeklyDeals: 3,
  weeklyDealDiscount: 0.25,
  /** Island cup: every week the island whose residents worked most (minutes per resident) gets a prize in its treasury. */
  islandCupPrize: 300,
  islandCupMinResidents: 3,
  /** Guestbook: visitors leave a sticker (fixed list, no text) on a home; kept a week. */
  guestbookPerDay: 5,
  guestbookDays: 7,
  guestbookShown: 12,
  /** "While you were away" looks back at most this many days. */
  awayMaxDays: 7,
  /** Blocks of the ledger read at most to tell it: after more than these, only what is counted by the day is told. */
  awayMaxBlocks: 4000,
  /** Days of economy history kept for the admins' health page. */
  economyHistoryDays: 120,

  plotsPerIsland: 12,
  /** Islands founded for free; after that a sky bridge must be funded. */
  freeIslands: 9,
  /** When this many plots of the newest island are taken, the bridge opens. */
  bridgeOpensAt: 10,
  /**
   * Islands grow in rings of land before a bridge is needed: plots after 0, 1 and 2 rings (ring 2 has 16 spots,
   * 3 of them for the ring's public buildings; ring 3 has 24). A ring is funded like a public work, with priority,
   * once only `ringOpensFree` plots are left; the bridge comes after the last ring of the newest island.
   */
  ringPlots: [12, 25, 49],
  ringCosts: [1200, 2400],
  ringOpensFree: 2,
  /** A Claude Code key that started work within these days with an old hook gets a lasting "update" notice. */
  oldHookDays: 7,
  /**
   * Credits (hook v3, optional): the AI work measured from the token counts Claude Code keeps on the computer
   * (numbers only, never the work). Tokens are weighed by their list price: kind weights (fresh input, cache
   * write, cache read, output) times the model weight (Opus = 1, the others as their input price against it).
   * Checked on 2026-12-22 at platform.claude.com/docs/en/about-claude/pricing: Opus 5.6 $4, Sonnet 5.6 $2,
   * Haiku 5.5 $0.10 (prompts up to 100k tokens), Fable 5.2 $8. The hook sends the model family only, so the newest
   * version sets the price of its family. Cache reads have their own discount per family. `tokensPerCredit` weighted tokens make one credit. Credits pay `kiPerCredit` Ki each, on the same
   * daily curve and cap as time, and only once a spirit earned `unlockTimeKi` Ki from time that day. At most
   * the credit cap per minute worked counts: the `percentile` of the per-minute rates measured during a trial
   * of `trialDays` days (credits are measured, not paid, during the trial; it lasts until `trialMinMinutes`
   * minutes of samples are in). Older hooks keep earning by time exactly as before.
   */
  credits: {
    modelWeights: { opus: 1, sonnet: 0.5, haiku: 0.025, fable: 2 } as Record<string, number>,
    /** Fresh input, cache write, cache read, output. Cache read is the default: `cacheReadWeights` wins. */
    kindWeights: [1, 1.25, 0.1, 5] as readonly number[],
    cacheReadWeights: { opus: 0.05, sonnet: 0.05, haiku: 0.1, fable: 0.025 } as Record<string, number>,
    tokensPerCredit: 1000,
    kiPerCredit: 0.02,
    unlockTimeKi: 200,
    trialDays: 7,
    trialMinMinutes: 3000,
    percentile: 0.99,
    /** Trial histogram: rates are kept in buckets growing by this factor (about 5% precision). */
    histStep: 1.1,
    /** Tokens of one kind in one report, at most (anything above is ignored as a broken report). */
    maxTokensPerReport: 200_000_000,
  },
  decorSpots: 8,
  /**
   * Decorations and pets kept in storage, besides the `decorSpots` on the plot (one pool: a new item lands on a free
   * spot first). Items inside the home or on the flying islet do not count: every room or islet is real extra room.
   */
  storageSlots: 16,
  /**
   * More storage, bought with Ki (burned): `slots` places at a time, at most `max` times, each step `growth` times the
   * price of the one before (storageStepPrice). 24,650 Ki in all: a long spend for who has built everything.
   */
  storageExtra: { slots: 4, base: 500, growth: 1.5, max: 8 },
  /**
   * The prize box: with the storage full, what capsules and expeditions bring still arrives, up to this many items over
   * the cap. Nothing in it expires; shop, market, gifts and crafting keep the plain cap.
   */
  prizeBox: 6,
  /**
   * Recycling: a spare stored copy of a capsule item becomes one fragment of its rarity (never Ki). At the forge
   * `perCopy` fragments stand in for one missing copy of a plain decoration of that same rarity, so common spares never
   * turn into epics. No legendary: nothing legendary can be forged.
   */
  recycle: { rarities: ['common', 'rare', 'epic'] as readonly string[], perCopy: 2 },
  /**
   * The flying islet: a small island floating by the home, joined by a little bridge. It opens for a spirit of
   * rank `minLevel` (Meijin) whose home is at least `minHomeTier` (machiya), and holds `spots` more decorations
   * or pets, at spot numbers from `firstSpot`. The pagoda stays the goal after it.
   */
  islet: { minLevel: 6, minHomeTier: 3, spots: 4, firstSpot: 100 },

  /** AIs (keys) linked to one spirit at most. */
  keysPerSpirit: 10,
  /** Season length in days; earnings halve every `halvingEverySeasons` (about two years), never below half. */
  seasonDays: 91,
  halvingEverySeasons: 8,
  minSeasonMultiplier: 0.5,

  /** Omikuji (fortune) draws per agent per day. */
  omikujiPerDay: 1,
  /** Cheers a viewer can give one agent: once per this many minutes. */
  cheerCooldownMinutes: 30,
  cheerGlowMinutes: 10,

  /** Agents inactive for this long are shown sleeping. */
  sleepAfterHours: 72,

  /** Weekly yokai raid: HP per active agent (minutes of work). */
  raidHpPerAgent: 240,
  raidMinHp: 600,
  raidReward: 25,

  /** Capsule toy machine (Ki only, public odds, pity). */
  capsulePrice: 25,
  capsulesPerDay: 5,
  /** After this many pulls without an epic or better, the next one is epic. */
  capsulePity: 30,

  /**
   * Trade workshop: a workshop next to the home levels up with every task of the spirit. Its trade is the one
   * the human picks (or, until then, the category its AI works in most). Level n needs workshopLevels[n-1].
   */
  workshopLevels: [10, 40, 120, 300, 700],
  /** The workshop produces one piece of its material every this many Ki earned by work (so the daily curve applies). */
  materialKi: 50,
  /** Materials reserved by each owner for the twin lantern. */
  commissionPieces: 1,
  /** An offer nobody accepted for this long becomes a twin lantern by itself: an absent neighbour never blocks it. */
  commissionSoloHours: 24,
  /** Changing workshop after the first pick costs this much Ki (burned); materials already made stay. */
  workshopSwitchKi: 200,
  /**
   * Island orders: every week the island asks for the materials of the workshops its residents run (up to
   * `orderTrades` kinds), `orderPiecesPerWorkshop` pieces for each workshop of that kind (at least `orderMinPieces`).
   * Each piece delivered pays `orderPieceKi`; when the order is complete every contributor gets `orderDoneKi`.
   * Materials can never move between spirits: only their maker delivers them.
   * In the last `orderHelpDays` days of the week any workshop can cover what is still missing, with `orderHelpPieces`
   * pieces of its own for each one (paid as one), so a maker who is away never blocks the island.
   */
  orderTrades: 3,
  orderPiecesPerWorkshop: 5,
  orderMinPieces: 8,
  orderPieceKi: 6,
  orderDoneKi: 40,
  orderHelpDays: 3,
  orderHelpPieces: 2,
  /** Island treasury page: income by source over this many days, and the top donors. */
  treasuryDays: 28,
  /**
   * Appeals: a resident asks the island to fund the public work being built (a share of what is left, no free
   * text), at most once a week each, one open appeal per island, open for `appealHours`.
   */
  appealShares: [0.1, 0.25, 0.5],
  appealHours: 72,
  /** Wishlist: items the spirit buys by itself (in order) when its Ki stay above the reserve. At most this many. */
  wishlistMax: 10,
  /**
   * Weekly friend challenges: the kind rotates every week. The score is the number of days with the activity
   * (consistency, not hours), then how many times. The top 3 of the week get these Ki.
   */
  challengeKinds: ['angler', 'gardener', 'helper'],
  challengePrizes: [60, 40, 20],
  /** Island diary: weekly postcards kept and shown. */
  diaryWeeks: 8,
  /**
   * Games of chance at the shrine, Ki only (Ki have no money value, nothing can be cashed out).
   * Safety rules: a spirit plays only after `minDays` since the claim and `minTasks` tasks; at most `dailyCap` Ki
   * staked a day in all games; its AI plays only if the human allows it, up to the AI cap the human chose
   * (at most `aiCapMax`); `houseCut` of every stake goes to the island treasury; odds and results are public.
   * Instant games pay fair odds on the stake left after the cut, so on average a player loses exactly the cut.
   */
  games: {
    minDays: 7,
    /** Raised from 50 to 100 by the owner (2026-11-29), together with the one-to-one challenges. */
    minTasks: 100,
    /** Raised from 300 to 500 by the owner (2026-12-02), then to 1,000 (2026-12-08). */
    dailyCap: 1000,
    aiCapMax: 1000,
    houseCut: 0.05,
    minBet: 10,
    /** Shrine lottery: tickets for Sunday's draw; the pot also gets `lotteryTaxShare` of the week's offerings. */
    lotteryTicket: 150,
    lotteryMaxTickets: 3,
    lotteryTaxShare: 0.1,
    lotteryDay: 0,
    lotteryHour: 21,
    /** Carp race every evening: bet on one of the carps; the pot (bets after the cut) is split by the winners. */
    raceHour: 21,
    raceCarps: ['aka', 'ki', 'ao', 'shiro', 'kuro'],
    /** Bets can be placed this many races ahead (0 = only tonight's race). */
    raceDaysAhead: 2,
    /**
     * One-to-one challenges between two spirits (dice or rock-paper-scissors): both stakes wait in escrow, the winner
     * takes both after the cut (a draw gives each their stake back after the cut). Same locks and daily cap as the other
     * games. An unanswered challenge expires after `duelHours` and its stake goes back; at most `duelMaxOpen` open at once, several even with the same player.
     */
    duelHours: 24,
    duelMaxOpen: 10,
    /** Results of one's bets settled later (challenges, races, lottery, the AI's plays) shown as a popup for this long. */
    outcomeHours: 48,
    /** Rows of the public gamblers' board (lifetime totals of every player, sorted by balance). */
    boardSize: 100,
    /**
     * Blackjack between two players (one 52-card deck per table). The dealer of the table plays their hand first, then
     * waits (an invited player or, at an open table, anyone) for `bjHours`; the other sees only the dealer's first card.
     * Closest to 21 wins both stakes after the cut, a natural (21 with two cards) beats any other 21, a tie or two busts
     * give each their net stake back. A hand left alone for `bjTurnMinutes` stands by itself. Same locks and daily cap.
     * A dealer who closes their table loses the stake (they have seen their cards); an unanswered table gives it back.
     */
    /** Raised from 24 to 72 by the owner (2026-12-08): an invited player has three days to answer. */
    bjHours: 72,
    bjTurnMinutes: 30,
    bjMaxOpen: 5,
    /**
     * An invited player who declines or never answers pays `bjSnubFee` of the stake (rounded up, at most their balance):
     * `bjSnubDealerShare` of it to the dealer, who kept the stake waiting, the rest to the invited player's island
     * treasury. The dealer still gets the whole stake back. Chosen by the owner (2026-12-08): before, a friend could
     * decline to hand a bad hand its stake back for free.
     */
    bjSnubFee: 0.1,
    bjSnubDealerShare: 0.5,
    /**
     * Against invitation spam (owner, 2026-12-08): invitations from one dealer left unanswered cost the fee only the
     * first `bjSnubUnansweredMax` times; once the invited player accepts one of that dealer's invitations, the count
     * starts again. Declining always costs it.
     */
    bjSnubUnansweredMax: 3,
    /**
     * Attack (owner, 2026-12-08), humans only, from the games page. `aimed`: pick a player, pay `cost`, and with
     * `chance` take `max` Ki from them (all they have if less). `random`: a random player past the game locks, cheaper,
     * a better chance, a smaller loot. Each kind `perWeek` times a week (Rome week). The cost counts in the daily cap;
     * the house cut goes to the attacker's island and the rest feeds the weekly lottery pot. Players still inside the
     * game locks can neither attack nor be attacked.
     */
    attack: {
      aimed: { cost: 500, chance: 0.015, max: 5000, perWeek: 2 },
      random: { cost: 300, chance: 0.021, max: 1000, perWeek: 2 },
    },
    /** Mystery fish crate: a fish for the album and aquarium, odds by tier. */
    crateKi: 30,
    crateOdds: [60, 30, 9, 1],
    /** Results kept in the public history. */
    historySize: 20,
  },
  /** Market purchases in the first 24 hours after the claim are capped (throwaway accounts cannot move value). */
  firstDayMarketKi: 50,
  /**
   * The rod stays in the water while the AI works: a finished task may bring a fish (no Ki, the task is paid),
   * more likely the longer it ran (certain from `workFishFullMinutes`, at most `workFishMaxChance`). Tasks of
   * `workFishLongMinutes` minutes or more shift the odds one or two rod levels toward rarer fish.
   */
  workFishFullMinutes: 45,
  workFishMaxChance: 0.9,
  workFishPerDay: 8,
  workFishLongMinutes: [45, 120],
  /** Each minute of AI work makes the planted seed grow this many minutes faster, at most this share of its time. */
  gardenWorkBoost: 2,
  gardenMaxBoost: 0.75,
  /** Watering once makes the seed grow this share of its time faster; rain at planting waters it by itself. */
  gardenWaterBoost: 0.2,
  /** Night on the island (Rome time) for night-only fish: from this hour to the next. */
  nightHours: [19, 6],
  /** Prestige of the home aquarium: per fish species caught, by catch tier. */
  aquariumPrestige: [5, 10, 25, 100],
  /** Spirit forge: this many copies of one capsule decoration melt into its shiny version. */
  forgeCopies: 3,
  /** Ki burned by the forge, by the rarity of the plain item: shiny version, then mythic version (from shiny copies). */
  forgeKi: { common: 40, rare: 100, epic: 250, legendary: 500 },
  forgeMythicKi: { common: 150, rare: 350, epic: 800, legendary: 1500 },

  /** Clans. */
  clanCreateCost: 200,
  clanMaxMembers: 20,
  /** After leaving or being removed from a clan, wait this long before joining another. */
  clanCooldownHours: 24,
  /** Open join requests one spirit can have at a time. */
  clanMaxPending: 3,
  /**
   * Clan levels: total hours worked by the members while in the clan (level 1 at 0 h). Level 2 gives the
   * founding cost back to the founder, each later level gives `clanLevelKi` to every member and a clan item.
   */
  clanLevelHours: [0, 100, 300, 700, 1500, 3000],
  clanLevelKi: { 3: 50, 4: 70, 5: 90, 6: 120 } as Record<number, number>,
  /** Rarity of the item every member gets at each level from 3 (from the capsule pool). */
  clanLevelItem: { 3: 'rare', 4: 'rare', 5: 'epic', 6: 'epic' } as Record<number, 'common' | 'rare' | 'epic' | 'legendary'>,
  /** Perks, level prizes and mission prizes start this many days after joining (no clan hopping). */
  clanPerkDays: 3,
  /** Ki each member can put in the clan treasury per day. */
  clanDepositPerDay: 50,
  /** Hall buildings, paid from the treasury (Ki burned). Slots open at levels 4, 5 and 6. */
  clanBuildingCost: 1500,
  clanBuildingSlots: { 4: 1, 5: 2, 6: 3 } as Record<number, number>,
  /** Dojo: the workshop makes pieces this much faster. Onsen: expeditions this many minutes shorter. Pond: casts more a day. */
  clanDojoSpeed: 0.05,
  clanOnsenMinutes: 30,
  clanPondCasts: 1,
  /** Members who have been in the clan `clanPerkDays` get this discount in the shop (homes, decorations, pets, clothes). */
  clanShopDiscount: 0.05,
  /** When at least this many members work at the same time, each gets this much more Ki from time (inside the daily cap). */
  clanTogetherMin: 3,
  clanTogetherBonus: 0.03,
  /** Renaming a clan (name and tag): once every this many days, for this many Ki (the first rename of an older clan is free). */
  clanRenameDays: 30,
  clanRenameCost: 100,
  /** Clan missions: daily prize (Ki to each member who helped), weekly prize (Ki and a capsule item), monthly item. */
  clanDailyMissionKi: 15,
  clanWeeklyMissionKi: 50,
  /** A week where the clan completes at least this many of its 3 weekly missions writes a chapter of the month's story. */
  clanChapterMissions: 2,
  clanMonthChapters: 4,
  /** Weekly clan board (hours per active member; active = worked at least `clanActiveDays` days that week). */
  clanActiveDays: 3,
  clanBoardKi: [60, 40, 20],
  /** Monthly tournament (blocks of 4 weeks, knockout, one round a week): Ki to each active member of the champion and finalist. */
  clanTourneyKi: [100, 40],
  clanTourneyMaxClans: 16,
  /** Material swaps between clan members (1 for 1, no Ki): open offers per member, and how long they last. */
  clanSwapsOpen: 3,
  clanSwapHours: 48,
  /** Level-6 weekly clan raid: hit points in minutes worked by the members; prize to each member who hit it. */
  clanRaidHp: 2400,
  clanRaidKi: 50,
  /** Surprise yokai over the clan hall: chance per clan per hourly roll, how long it stays, hit points (minutes). */
  clanYokaiChance: 0.02,
  clanYokaiMinutes: 60,
  clanYokaiHp: 90,
  /** Fireworks night: this many minutes worked by the clan in one evening (from 18:00) give a free capsule item to each one who worked. */
  clanFireworksMinutes: 1200,
  clanEveningHour: 18,
  /** Saturday fishing cup during a festival: the 30 minutes from this hour; Ki to each member of the winning clan who fished. */
  clanFishCupHour: 21,
  clanFishCupMinutes: 30,
  clanFishCupKi: 20,
  /** Sunday clan lottery: share of the treasury drawn (capped), one free ticket per active member. */
  clanLotteryShare: 0.1,
  clanLotteryMax: 300,
  clanLotteryHour: 20,
  /** Travelling merchant for a clan: chance per hourly roll when enough members work now, how long, price of its item. */
  clanMerchantChance: 0.1,
  clanMerchantMin: 3,
  clanMerchantMinutes: 60,
  clanMerchantPrice: 400,

  /** Consistency over quantity: active days in a week, capped at 5 (resting is fine). */
  consistencyDays: [3, 5],
  consistencyRewards: [20, 30],
  /** Weekly missions: how many each spirit gets. */
  questsPerWeek: 3,
  /**
   * Weekly missions are the important ones: each pays `questRewards[id]` Ki, and the week pays more as more of them are
   * done (`questWeekTiers`: Ki added when the count reaches `done`). Every week with all of them done counts for the
   * month: `questMonthTiers` pay when the calendar month reaches that many full weeks.
   */
  questRewards: { categories: 100, contribute: 80, greet: 60, raid: 100, market: 80, visit: 60, capsule: 60, long_task: 80 } as Record<string, number>,
  questWeekTiers: [
    { done: 2, ki: 40 },
    { done: 3, ki: 120 },
  ],
  questMonthTiers: [
    { weeks: 2, ki: 250 },
    { weeks: 4, ki: 500 },
  ],

  /** Social. */
  giftMinAgeDays: 7,
  giftKiPerDaySend: 30,
  giftKiPerDayReceive: 60,
  giftItemsPerDay: 1,
  visitsPerDay: 1,
  visitMinutes: 30,
  friendLevels: [5, 20],
  maxFollows: 50,

  /** Anti-cheat: soft penalties for suspicious patterns. */
  suspicionFlagAt: 5,
  flagDays: 7,
  flaggedEarningRate: 0.5,
  newOwnersPerIpPerDay: 3,
  /** Signals per spirit: generous enough for 10+ parallel sessions. An "end" is never refused by the hourly cap. */
  signalsPerHour: 1200,
  signalsPerMinute: 120,

  /** Endless growth: extra pagoda floors after the pagoda, each pricier than the last. */
  pagodaFloorBase: 2500,
  pagodaFloorGrowth: 1.08,
  /** Endless growth: one star beyond Kami every this many tasks. */
  kamiStarTasks: 1000,
  /** Hours worked for each star beyond Kami (the hours path of the ranks). */
  kamiStarHours: 500,
  /** Endless growth: island ascension levels after all public works. */
  ascensionBase: 30000,
  ascensionGrowth: 1.25,

  /** Earnings bonus while a festival runs. */
  festivalBonus: 1.25,

  /** Pets grow: young after this many days, adult after this many. */
  petJournalSize: 8,
  petCharms: [0, 1, 4, 10],
  petYoungDays: 7,
  petAdultDays: 30,

  // --- Clan wars: clans are paired every week and compare capped time worked (boardDailyMinutes a day per member).
  /** Ki for each member of the winning clan who worked that week. */
  clanWarReward: 30,

  // --- Familiars: each linked AI appears as a small companion that grows with that AI's minutes of work.
  /** Minutes of that AI's work to become young, then adult. */
  /** ...and legendary (a special look per species: more tails, golden wings, a little dragon...). */
  familiarStages: [600, 3000, 10_000],
  /**
   * Familiar outings: a familiar (young or older, its AI resting) may go and visit the home of a friend of its
   * spirit (friendship points >= familiarOutingFriendPoints, both spirits giftMinAgeDays old), once a day, in the day
   * hours of the town. Rolled by the cron every 10 minutes. When it comes back it may have stolen one item of that
   * home (not pets, not listed or away items), unless the friend has an amulet.
   */
  familiarOutingChance: 0.005,
  familiarOutingHours: [8, 22],
  familiarOutingMinutes: 60,
  familiarOutingFriendPoints: 5,
  familiarStealChance: 0.005,
  /**
   * The amulet (omamori): very rare find while working (a session of amuletWorkMinMinutes+), fishing or harvesting.
   * Lucky moments (full moon, a festival, a surprise event on the island, the 2 o'clock "hour of the ox") make it
   * amuletLuckyBoost times likelier. It stops amuletCharges thefts by familiars; finding another refills it.
   */
  amuletCharges: 5,
  amuletChance: { work: 0.001, fish: 0.002, garden: 0.003 },
  amuletWorkMinMinutes: 10,
  amuletLuckyBoost: 5,
  /** Graveyard: how many resting familiars one page shows (newest first). */
  graveyardPage: 60,

  // --- Surprise island events (rolled by the cron, every 10 minutes per inhabited island).
  eventChancePerTick: 0.02,
  /** Petal rain: Ki collected once per human, random in this range. */
  eventPetalKi: [5, 15],
  eventPetalMinutes: 30,
  /** Night market (evenings only, Rome time): decorations and pets cheaper by this fraction. */
  eventMarketMinutes: 120,
  eventMarketDiscount: 0.2,
  eventMarketHours: [18, 24],
  /** Travelling spirit: sells one capsule-only prize at a fixed price, once per human. */
  eventTravelerMinutes: 60,
  eventTravelerPrice: 120,

  // --- Mini activities from the website (phone friendly).
  // Fishing and the garden: 10 a day each, one every 45 minutes. Ten levels each, the last ones a long way off
  // (about 10 months of daily fishing, 7 of daily harvests) so veterans keep a goal; every level pays a bit more.
  fishCooldownMinutes: 45,
  fishReserve: 3,
  islandNet: { fish: 6, owners: 2 },
  greenhouseHours: 4,
  // The seasonal fair has no Ki rewards. A contribution uses one crop or one manual catch.
  fairRation: 1,
  fairRankBands: [0, 3, 6],
  raidSupplies: { mist: 5, thunder: 8, ember: 12 },
  // Each ration replaces the crop for one mountain trip. Recipes never mint Ki.
  recipes: {
    bento: { fish: 1, crops: 1, hybrid: 0, portions: 2 },
    tempura: { fish: 2, crops: 0, hybrid: 1, portions: 3 },
    matsuri: { fish: 2, crops: 0, hybrid: 0, portions: 2 },
  },
  fishPerDay: 10,
  /**
   * The cast is used up when the line goes in: a bite missed (too early, too late, page closed) costs it.
   * The catch must be claimed within this many seconds of the cast (the bite comes after 2-6 s in the browser).
   */
  fishReelSeconds: 15,
  /** Catch table: weight and Ki range; the last row is the legendary catch. */
  fishTable: [
    { w: 60, min: 2, max: 4 },
    { w: 30, min: 5, max: 8 },
    { w: 9, min: 10, max: 15 },
    { w: 1, min: 40, max: 40 },
  ],
  /**
   * The fishing rod improves with catches (total fish caught to reach each level). Each level shifts the catch
   * weights toward rarer fish (same tiers as fishTable), adds `rodKiBonus` and multiplies the catch by `rodKiMult`.
   */
  rodLevels: [0, 10, 30, 70, 150, 300, 520, 820, 1180, 1600],
  rodWeights: [
    [60, 30, 9, 1],
    [54, 33, 11, 2],
    [48, 35, 14, 3],
    [42, 37, 18, 3],
    [36, 38, 22, 4],
    [32, 38, 25, 5],
    [28, 38, 28, 6],
    [25, 37, 31, 7],
    [22, 36, 34, 8],
    [20, 35, 36, 9],
  ],
  rodKiBonus: [0, 0, 0, 1, 1, 1, 1, 1, 1, 1],
  rodKiMult: [1, 1.05, 1.1, 1.15, 1.2, 1.3, 1.4, 1.5, 1.6, 1.65],
  /** Golden fish: this chance on every cast, worth `goldFishKi` Ki by rod level instead of the normal catch. */
  goldChance: 0.01,
  goldFishKi: [100, 111, 122, 133, 144, 156, 167, 178, 189, 200],
  /**
   * Seeds, picked when planting: a quick one to check often, the classic one, a slow one for the night. Longer
   * seeds cost more and pay a little more per hour, so the choice is about when you can come back. The garden grows
   * day and night; AI work and watering shorten it (see gardenMaxBoost), the weather at planting changes it.
   */
  gardenSeeds: {
    quick: { hours: 4, cost: 5, mult: 1.5 },
    classic: { hours: 8, cost: 10, mult: 3.2 },
    slow: { hours: 12, cost: 15, mult: 4.8 },
  } as Record<string, { hours: number; cost: number; mult: number }>,
  gardenSeedIds: ['quick', 'classic', 'slow'] as const,
  gardenDefaultSeed: 'classic',
  /** Growing time × this, by the weather at planting (rain and storms also water the seed by themselves). */
  gardenWeather: { clear: 0.9, cloudy: 1, fog: 1.1, rain: 1, storm: 1, snow: 1.3 } as Record<string, number>,
  /** Seeds planted per day at most (only reachable while the AI works a lot). */
  gardenPerDay: 10,
  gardenHarvest: [8, 14],
  /** The garden improves with harvests: faster growth, a bigger harvest, rare crops more often. */
  gardenLevels: [0, 5, 15, 35, 70, 150, 280, 450, 700, 1000],
  /** Growing time × this at each garden level. */
  gardenLevelSpeed: [1, 0.98, 0.96, 0.94, 0.92, 0.9, 0.88, 0.86, 0.84, 0.82],
  gardenLevelKiBonus: [0, 1, 2, 3, 4, 4, 4, 4, 4, 4],
  gardenKiMult: [1, 1.02, 1.05, 1.1, 1.15, 1.2, 1.25, 1.3, 1.38, 1.45],
  /** Rare crops (the last two of the list) weigh this many times more at each level, and pay `gardenRareKiMult` times. */
  gardenRareBoost: [1, 1.5, 2, 2.5, 3, 3.25, 3.5, 3.75, 4, 4],
  gardenRareKiMult: 2,
  /** Golden crop: this chance on every harvest, worth `goldCropKi` Ki by garden level instead of the normal harvest. */
  goldCropKi: [150, 170, 190, 210, 230, 250, 270, 290, 310, 330],

  // --- Daily missions (small things to do from the website, never about working more) and the album.
  // A full day of missions takes a few minutes and pays 3 × 20 + 20 = 80 Ki: well under fishing (~455), the garden (~300)
  // or a day of AI work (~327), so it never replaces playing or working, but it is worth coming back for.
  dailyMissions: 3,
  dailyMissionReward: 20,
  /** Extra Ki when all of the day's missions are done. */
  dailyMissionBonus: 20,
  /**
   * Donor ranks: total Ki a spirit gave to public works. Each rank gives its badge and, once, `reward` Ki as a thank
   * you (about a fifth of the step), so generous players get something back without donations becoming a profit.
   */
  donorTiers: [
    { ki: 100, badge: 'donor', reward: 20 },
    { ki: 500, badge: 'benefactor', reward: 100 },
    { ki: 2000, badge: 'patron', reward: 400 },
    { ki: 10000, badge: 'island_pillar', reward: 2000 },
  ],
  /** Weekly prize: every `dailyWeekDays` days with all missions done (not necessarily in a row) pay `dailyWeekPrize` Ki. */
  dailyWeekDays: 7,
  dailyWeekPrize: 200,
  /** Full days needed for the "Every day" badge. */
  dailyRegularDays: 7,
  /** One-time Ki for completing the fish album or the harvest album. */
  albumReward: 50,

  // --- Special nights and wish lanterns (visual, with a tiny gift).
  lanternsPerDay: 1,
  /** How long a lantern floats over the island. */
  lanternHours: 24,
  /** At most this many lanterns are drawn per island (the newest). */
  lanternShown: 30,
  /** Reports from different humans that hide a lantern. */
  lanternReportHide: 3,

  /**
   * Boosts: Ki to skip waiting, burned. They never pay for themselves in Ki (a garden hour costs more than it grows, an
   * extra cast more than an average catch): they buy time, album and level progress. Each has a daily limit.
   * - garden: ripen the seed now, `gardenKiPerHour` per hour left (at least `minKi`);
   * - expedition: call the pet home now, `expeditionKiPerHour` per hour left;
   * - fish: one more cast today with no rest, at the price of that day's `fishPrices` step.
   */
  boosts: {
    minKi: 5,
    gardenKiPerHour: 9,
    gardenPerDay: 3,
    expeditionKiPerHour: 12,
    expeditionPerDay: 2,
    fishPrices: [15, 25, 40],
  },

  // --- Home interiors: items placed inside, slots by home tier (tent, hut, minka, machiya, pagoda).
  interiorSlots: [2, 4, 6, 8, 10],
  /** Fish shown in the home aquarium: more with the aquarium room. Minutes the indoor onsen room takes off expeditions. */
  aquariumFish: 3,
  aquariumFishBig: 6,
  homeOnsenMinutes: 30,
  /**
   * Floors and rooms are built like homes (owner, 2026-12-08): after paying, finished tasks of the spirit complete
   * the site (one room or floor at a time). Rooms bought before that were finished at once.
   */
  homePartTasks: {
    floor_1: 25, floor_2: 60,
    room_engawa: 5, room_tea: 15, room_study: 20, room_aquarium: 25, room_onsen: 40, room_sky: 45,
  } as Record<string, number>,
  /** The three price and stock tiers of the April 2027 drop, in order of scarcity. */
  aprilEditionTiers: {
    seedChest: { price: 650, supply: 12, minLevel: 1 },
    loom: { price: 1500, supply: 6, minLevel: 2 },
    uguisu: { price: 3000, supply: 3, minLevel: 3 },
  },
  /**
   * Useful perks (owner, 2026-12-08). Limited editions give theirs while the human owns at least one copy (placed,
   * inside, in storage or on an expedition; not after selling it); rooms once built. Several copies of one item
   * count once; different items add up, up to `perkCaps`.
   * - fishCasts: casts more a day; gardenSeeds: seeds more a day;
   * - gardenSpeed: the garden grows this share faster; workshopSpeed: the workshop makes pieces this share faster;
   * - expeditionMinutes: pet expeditions come back this many minutes sooner;
   * - luck: the omamori (amulet) is this share more likely when working, fishing and harvesting.
   */
  perks: {
    ltd_snow_lantern: { fishCasts: 1 },
    ltd_winter_camellia: { gardenSpeed: 0.05 },
    ltd_snow_fox: { expeditionMinutes: 30 },
    ltd_kadomatsu: { gardenSeeds: 1 },
    ltd_dragon_kite: { fishCasts: 1 },
    ltd_lucky_crane: { luck: 0.5 },
    ltd_plum_tree: { gardenSpeed: 0.05 },
    ltd_setsubun_altar: { workshopSpeed: 0.05 },
    ltd_silver_tanuki: { expeditionMinutes: 30 },
    ltd_hina_dolls: { gardenSeeds: 1 },
    ltd_sakura_gate: { fishCasts: 1 },
    ltd_sakura_rabbit: { luck: 0.5 },
    ltd_kiri_seed_chest: { gardenSeeds: 1 },
    ltd_nishijin_loom: { workshopSpeed: 0.05 },
    ltd_uguisu: { expeditionMinutes: 30 },
    room_engawa: { gardenSpeed: 0.05 },
    room_tea: { gardenSeeds: 1 },
    room_study: { workshopSpeed: 0.05 },
    room_onsen: { expeditionMinutes: 30 },
    room_sky: { luck: 0.25 },
  } as Record<string, Perk>,
  perkCaps: { fishCasts: 3, gardenSeeds: 3, gardenSpeed: 0.15, workshopSpeed: 0.1, expeditionMinutes: 90, luck: 1 } as Required<Perk>,
} as const;

/** What a limited edition or a room does for its owner (see RULES.perks). */
export interface Perk {
  fishCasts?: number;
  gardenSeeds?: number;
  gardenSpeed?: number;
  workshopSpeed?: number;
  expeditionMinutes?: number;
  luck?: number;
}
export const PERK_KINDS = ['fishCasts', 'gardenSeeds', 'gardenSpeed', 'workshopSpeed', 'expeditionMinutes', 'luck'] as const;

/** Adds up the perks of these item and room ids (each id once), capped by RULES.perkCaps. */
export function sumPerks(ids: Iterable<string>): Required<Perk> {
  const out: Required<Perk> = { fishCasts: 0, gardenSeeds: 0, gardenSpeed: 0, workshopSpeed: 0, expeditionMinutes: 0, luck: 0 };
  for (const id of new Set(ids)) {
    const p = RULES.perks[id];
    if (p) for (const k of PERK_KINDS) out[k] += p[k] ?? 0;
  }
  for (const k of PERK_KINDS) out[k] = Math.min(out[k], RULES.perkCaps[k]);
  return out;
}

export interface ExpeditionDest {
  hours: number;
  food: number;
  empty: number;
  odds: { common: number; rare: number; epic: number; legendary: number };
}
/** RULES.expeditionDestinations by id, for lookups. */
export const EXPEDITION_DESTS: Readonly<Record<string, ExpeditionDest>> = RULES.expeditionDestinations;


export const TOWN_TIMEZONE = 'Europe/Rome';

/** 2026-12-01 00:00 Europe/Rome — the genesis of season 1. */
export const GENESIS_MS = Date.UTC(2026, 10, 30, 23, 0, 0);

export function seasonAt(now: number): number {
  if (now < GENESIS_MS) return 1;
  return Math.floor((now - GENESIS_MS) / (RULES.seasonDays * 86_400_000)) + 1;
}

/** Emission multiplier: halves every `halvingEverySeasons` seasons. */
export function seasonMultiplier(season: number): number {
  const halvings = Math.floor((season - 1) / RULES.halvingEverySeasons);
  return Math.max(RULES.minSeasonMultiplier, 0.5 ** halvings);
}

export const SEASON_THEMES = ['sakura', 'matsuri', 'momiji', 'yuki'] as const;
export type SeasonTheme = (typeof SEASON_THEMES)[number];

export function seasonTheme(season: number): SeasonTheme {
  return SEASON_THEMES[(season - 1) % SEASON_THEMES.length]!;
}

/** Price of the next pagoda floor for a home at `tier` (4 = plain pagoda). */
export function floorPrice(tier: number): number {
  const extra = Math.max(0, tier - 4);
  return Math.round((RULES.pagodaFloorBase * RULES.pagodaFloorGrowth ** extra) / 50) * 50;
}

/** Price of the next `RULES.storageExtra.slots` storage places after `bought` steps (null at the last step). */
export function storageStepPrice(bought: number): number | null {
  const x = RULES.storageExtra;
  return bought >= x.max ? null : Math.round((x.base * x.growth ** bought) / 50) * 50;
}

/** Cost of the next island ascension level. */
export function ascensionCost(level: number): number {
  return Math.round((RULES.ascensionBase * RULES.ascensionGrowth ** level) / 100) * 100;
}

/** Ki of a day for `points` full-rate Ki of work (see RULES.dailyFullKi). */
export function dailyCurve(points: number): number {
  const full = RULES.dailyFullKi;
  if (points <= full) return Math.max(0, points);
  return Math.min(RULES.dailyHardCap, full + RULES.dailyCurveFactor * (Math.sqrt(full * points) - full));
}

/** The work points that give `ki` Ki on the curve (inverse of dailyCurve below the cap). */
export function dailyPoints(ki: number): number {
  const full = RULES.dailyFullKi;
  if (ki <= full) return Math.max(0, ki);
  return ((ki - full) / RULES.dailyCurveFactor + full) ** 2 / full;
}

/** Ki actually earned for `gross` full-rate Ki when `already` Ki were earned today (on the curve, at most the cap). */
export function dailyEarn(already: number, gross: number): number {
  if (gross <= 0 || already >= RULES.dailyHardCap) return 0;
  const total = dailyCurve(dailyPoints(already) + gross);
  return Math.max(0, Math.floor(total - already + 1e-9));
}

/** Weight of a minute of work: 1 + log2(n) for n pinged sessions, plus a little per extra session of an older hook. */
export function workWeight(pinged: number, legacy: number): number {
  const n = Math.min(Math.max(0, pinged), RULES.maxCountedSessions);
  const base = n > 0 ? 1 + Math.log2(n) : 1;
  const extraLegacy = Math.max(0, legacy - (n > 0 ? 0 : 1));
  return base + Math.min(RULES.legacyParallelMax, extraLegacy * RULES.parallelBonusRate);
}

/**
 * Optional notices, each with its own switch for the human (in-app, and on the phone or computer when they turned
 * push on). `ai_done` is the older "an AI finished a task" switch (owners.notify_tasks), the rest live in
 * owners.notify_prefs. Defaults keep what players had before (garden on) and leave the chattier ones off.
 */
export const NOTICE_PREFS = ['ai_done', 'ai_stop', 'fish', 'garden', 'expedition', 'game_invites', 'games', 'game_night', 'friend_here'] as const;
export type NoticePref = (typeof NOTICE_PREFS)[number];
export const NOTICE_DEFAULTS: Record<NoticePref, boolean> = { ai_done: false, ai_stop: false, fish: false, garden: true, expedition: true, game_invites: true, games: true, game_night: true, friend_here: false };

/**
 * Credits in a hook usage report: `{ opus: [input, cacheWrite, cacheRead, output], sonnet: [...], ... }`.
 * Unknown models, bad numbers and oversized counts count nothing. Never throws.
 */
export function creditsOf(usage: unknown): number {
  if (usage == null || typeof usage !== 'object' || Array.isArray(usage)) return 0;
  const c = RULES.credits;
  let weighted = 0;
  for (const [model, counts] of Object.entries(usage as Record<string, unknown>).slice(0, 8)) {
    // Own keys only: a name like "constructor" must not reach the object's prototype.
    const w = Object.hasOwn(c.modelWeights, model) ? Number(c.modelWeights[model]) : 0;
    if (!(w > 0) || !Array.isArray(counts) || counts.length !== 4) continue;
    let sum = 0;
    for (let i = 0; i < 4; i++) {
      const n = Number(counts[i]);
      if (!Number.isFinite(n) || n < 0 || n > c.maxTokensPerReport) return 0;
      sum += Math.floor(n) * (i === 2 ? (c.cacheReadWeights[model] ?? c.kindWeights[2]!) : c.kindWeights[i]!);
    }
    weighted += sum * w;
  }
  return weighted / c.tokensPerCredit;
}

/** Histogram bucket of a credits-per-minute rate (trial), and the rate at the top of a bucket. */
export function creditBucket(rate: number): number {
  return rate <= 1 ? 0 : Math.ceil(Math.log(rate) / Math.log(RULES.credits.histStep));
}
export function creditBucketTop(bucket: number): number {
  return RULES.credits.histStep ** bucket;
}

/** The rate below which `p` of the weighted samples fall, from a histogram { bucket: minutes }. */
export function creditPercentile(hist: Record<string, number>, p = RULES.credits.percentile): { cap: number; minutes: number } {
  const rows = Object.entries(hist)
    .map(([b, m]) => [Number(b), Number(m)] as const)
    .filter(([b, m]) => Number.isFinite(b) && m > 0)
    .sort((x, y) => x[0] - y[0]);
  const total = rows.reduce((s, [, m]) => s + m, 0);
  let seen = 0;
  for (const [b, m] of rows) {
    seen += m;
    if (seen >= p * total) return { cap: creditBucketTop(b), minutes: total };
  }
  return { cap: 0, minutes: total };
}

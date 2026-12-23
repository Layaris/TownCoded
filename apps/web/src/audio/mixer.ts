import { PACKS, type Clip, type PackName } from './packs';

/**
 * The desk every effect goes through. The recordings come in packs, one file each, downloaded the first time something
 * of theirs is needed; here they are decoded, placed (loudness, side, distance, echo of the valley) and kept from
 * covering each other: a limiter at the end, and never more than so many at once.
 */
const KEY = 'tc_sfx';
export function sfxOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}
export function setSfx(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* not remembered */
  }
  // What is still ringing goes quiet with the switch, not when it is over.
  if (ctx) deskOf(ctx).effects.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, on ? 0.01 : 0.05);
  window.dispatchEvent(new Event('tc:sfx'));
}

let ctx: AudioContext | null = null;
/** The one context of the page: phones allow few, and wake them only on a gesture. */
export function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext({ latencyHint: 'interactive' });
    // 'interrupted' is what an iPhone says after a call.
    if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

export interface Desk {
  /** Straight to the speakers. */
  dry: AudioNode;
  /** To the echo of the valley. */
  wet: AudioNode;
  /** The music: under the same roof as the effects, and it steps back for the great ones. */
  music: GainNode;
  /** All the effects together: closed when they are turned off. */
  effects: GainNode;
}
/** Impulse of an open valley with trees and houses: a few early answers, then a tail that darkens. */
export function valley(a: BaseAudioContext, seconds = 1.7): AudioBuffer {
  const n = Math.floor(a.sampleRate * seconds), out = a.createBuffer(2, n, a.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = out.getChannelData(c);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / a.sampleRate;
      const soft = Math.min(0.9, 0.35 + t * 0.45);
      low = low * soft + (Math.random() * 2 - 1) * (1 - soft);
      d[i] = low * Math.exp(-t * 4.1) * Math.min(1, t / 0.018) * 0.55;
    }
    for (const [ms, g] of [[19, 0.32], [31, -0.24], [47, 0.2], [71, -0.15], [103, 0.1]] as const) {
      const at = Math.floor(((ms * (c ? 1.13 : 1)) / 1000) * a.sampleRate);
      d[at] = d[at]! + g;
    }
  }
  return out;
}
const desks = new WeakMap<BaseAudioContext, Desk>();
export function deskOf(a: BaseAudioContext): Desk {
  const known = desks.get(a);
  if (known) return known;
  const glue = a.createDynamicsCompressor(), roof = a.createDynamicsCompressor(), dry = a.createGain(), wet = a.createGain(), room = a.createConvolver(), cut = a.createBiquadFilter(), music = a.createGain(), effects = a.createGain();
  // Leans on the loud moments of a duel, and lets the small sounds through as they are.
  glue.threshold.value = -16;
  glue.ratio.value = 2.6;
  glue.knee.value = 14;
  glue.attack.value = 0.012;
  glue.release.value = 0.18;
  // Nothing goes over this.
  roof.threshold.value = -3;
  roof.ratio.value = 20;
  roof.knee.value = 0;
  roof.attack.value = 0.001;
  roof.release.value = 0.09;
  room.buffer = valley(a);
  // The low notes stay out of the echo, or it turns to mud.
  cut.type = 'highpass';
  cut.frequency.value = 190;
  wet.connect(cut).connect(room).connect(glue);
  dry.connect(glue);
  glue.connect(effects).connect(roof).connect(a.destination);
  music.connect(roof);
  const desk = { dry, wet, music, effects };
  desks.set(a, desk);
  return desk;
}

const NAMES = new Map<string, PackName>();
for (const pack of Object.keys(PACKS) as PackName[]) for (const clip of Object.keys(PACKS[pack].clips)) NAMES.set(clip, pack);
const takes = new Map<string, AudioBuffer[]>();
const coming = new Map<PackName, Promise<void>>();

/** Every pack as bytes, cut into its recordings. */
export async function decodePack(a: BaseAudioContext, pack: PackName, bytes: ArrayBuffer): Promise<void> {
  for (const [name, cuts] of Object.entries(PACKS[pack].clips as Record<string, readonly (readonly [number, number])[]>)) {
    const got = await Promise.all(cuts.map(([at, size]) => a.decodeAudioData(bytes.slice(at, at + size)).catch(() => null)));
    const good = got.filter((b) => b != null);
    if (good.length) takes.set(name, good);
  }
}
export const takesOf = (name: Clip): readonly AudioBuffer[] => takes.get(name) ?? [];
/** Brings a pack home before it is needed. If the network fails, the next call tries again. `anyway`: the music does not ask the effects. */
export function warm(pack: PackName, anyway = false): Promise<void> {
  const known = coming.get(pack);
  if (known) return known;
  const a = anyway || sfxOn() ? audio() : null;
  if (!a) return Promise.resolve();
  const job = fetch(PACKS[pack].file)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((bytes) => decodePack(a, pack, bytes))
    .catch(() => void coming.delete(pack));
  coming.set(pack, job);
  return job;
}

/** Packs one after the other, the most needed first: called when a walk, a duel or a game begins. */
export async function ready(...packs: PackName[]): Promise<void> {
  for (const p of packs) await warm(p);
}

export interface How {
  gain?: number;
  /** Speed of the tape: 2 is an octave up. */
  rate?: number;
  /** How much each time differs from the last, in share of the pitch. */
  vary?: number;
  /** Seconds from now. */
  after?: number;
  /** From -1, left, to 1, right. */
  pan?: number;
  /** Share sent to the echo. Far things echo more by themselves. */
  echo?: number;
  /** Which take, instead of a new one each time. */
  take?: number;
  /** Goes on until stopped, between these seconds of the recording. */
  loop?: readonly [number, number];
  /** Lets go of the sound after this many seconds. */
  dur?: number;
}
export interface Playing {
  src: AudioBufferSourceNode;
  level: GainNode;
  stop(fade?: number): void;
}

const last = new Map<string, number>();
/** A take that is not the one just heard. */
export function pick(name: string, count: number): number {
  if (count < 2) return 0;
  const before = last.get(name) ?? -1;
  let n = Math.floor(Math.random() * (before < 0 ? count : count - 1));
  if (before >= 0 && n >= before) n++;
  last.set(name, n);
  return n;
}

/** How much of the music is left under each of these, and for how many seconds. */
const OVER: readonly (readonly [RegExp, number, number])[] = [
  [/^(special\/.*\.land|aura\/(boom|blast)|isle\/boom|abyss\/(slam|thunder|won|lost|unison))$/, 0.45, 1.1],
  [/^(fight\/(ko|gong|parry|break|(.*\.)?smash)|core\/(rare|levelup)|shore\/(catch\.[23]|chest)|sky\/(bell|goal)|abyss\/(clear|kappa|nurikabe|bakeneko|jorogumo|tengu|umibozu))$/, 0.6, 0.9],
];
/** The music steps back for a great sound close by, then comes back slowly: both are heard, neither has to shout. */
export function makeRoom(a: BaseAudioContext, name: string, near: number, at: number): void {
  if (near < 0.35) return;
  const great = OVER.find(([which]) => which.test(name));
  if (!great) return;
  const { gain } = deskOf(a).music;
  // The last one decides when the music comes back.
  gain.cancelScheduledValues(at);
  gain.setTargetAtTime(1 - (1 - great[1]) * near, at, 0.03);
  gain.setTargetAtTime(1, at + great[2], 0.45);
}

/** Two copies of a sound in the same instant are not two sounds: only a louder, hollow one. */
const SAME_S = 0.022;
type Heard = Map<string, { at: number; near: number }>;
const heardOn = new WeakMap<BaseAudioContext, Heard>();
export function twin(heard: Heard, name: string, at: number, near: number): boolean {
  const before = heard.get(name);
  if (before && Math.abs(at - before.at) < SAME_S && near <= before.near * 1.3) return true;
  heard.set(name, { at, near });
  return false;
}

/** Touches of volume found by measuring every recording next to its neighbours: here, so that no pack has to be downloaded again. */
const TRIM: Partial<Record<Clip, number>> = {
  'together/clap': 0.6, 'together/feed': 1.35, 'shore/tug': 0.78, 'shore/dig': 0.85, 'isle/hint': 1.9, 'isle/boom': 0.9,
  // Every special move is worth the same: none is a whisper, none covers the others.
  'special/will.land': 0.8, 'special/thunder.land': 0.82, 'special/dragon.land': 0.88, 'special/abyss.land': 0.9, 'special/rift.land': 0.95, 'special/petals.land': 1.2, 'special/fireflies.land': 1.24,
};

/** Most sounds together; past this the new one is dropped, unless it is close. */
const CROWD = 36;
let sounding = 0;

/** Puts one recording on the desk of `a`. */
export function strikeOn(a: BaseAudioContext, name: Clip, near = 1, how: How = {}): Playing | null {
  const set = takes.get(name);
  if (!set?.length || near < 0.04 || (sounding >= CROWD && near < 0.7)) return null;
  const { gain = 1, rate = 1, vary = 0.04, after = 0, pan = 0, echo = 0.1, loop, dur } = how;
  const desk = deskOf(a), at = a.currentTime + 0.004 + after;
  let heard = heardOn.get(a);
  if (!heard) heardOn.set(a, (heard = new Map()));
  if (twin(heard, name, at, near)) return null;
  makeRoom(a, name, near, at);
  const src = a.createBufferSource(), level = a.createGain(), far = a.createBiquadFilter(), side = a.createStereoPanner(), send = a.createGain();
  src.buffer = set[how.take == null ? pick(name, set.length) : how.take % set.length]!;
  src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);
  level.gain.value = gain * near * (TRIM[name] ?? 1);
  // The air takes the high notes away first.
  far.type = 'lowpass';
  far.frequency.value = Math.min(20000, 1400 + 18600 * near ** 1.5);
  far.Q.value = 0.3;
  side.pan.value = Math.max(-0.85, Math.min(0.85, pan));
  send.gain.value = echo + (1 - near) * 0.35;
  src.connect(far).connect(level).connect(side);
  side.connect(desk.dry);
  side.connect(send).connect(desk.wet);
  if (loop) {
    src.loop = true;
    [src.loopStart, src.loopEnd] = loop;
  }
  src.start(at);
  sounding++;
  src.onended = () => {
    sounding--;
    side.disconnect();
    send.disconnect();
  };
  let over = false;
  const stop = (fade = 0.12) => {
    if (over) return;
    over = true;
    const now = Math.max(a.currentTime, at);
    level.gain.cancelScheduledValues(now);
    level.gain.setTargetAtTime(0, now, fade / 3);
    src.stop(now + fade * 1.7);
  };
  if (dur) {
    level.gain.setTargetAtTime(0, at + dur * 0.7, dur * 0.12);
    src.stop(at + dur * 1.3);
  }
  return { src, level, stop };
}

/** How long a sound still makes sense after its moment, while its pack arrives. */
const LATE_MS = 350;
/** A prize has no moment to keep: better a little late than silent. */
const PRIZE_MS = 1500;
const PRIZE = /^core\/(mission|levelup|rare|lantern|harvest)$/;
/** Plays a recording now. Nothing when effects are off or it is too far to be heard. */
export function strike(name: Clip, near = 1, how?: How): Playing | null {
  if (near < 0.04 || !sfxOn()) return null;
  const a = audio();
  if (!a) return null;
  if (takes.has(name)) return strikeOn(a, name, near, how);
  const pack = NAMES.get(name);
  if (!pack) return null;
  const asked = performance.now();
  void warm(pack).then(() => {
    if (performance.now() - asked < (PRIZE.test(name) ? PRIZE_MS : LATE_MS) + (how?.after ?? 0) * 1000) strikeOn(a, name, near, how);
  });
  return null;
}

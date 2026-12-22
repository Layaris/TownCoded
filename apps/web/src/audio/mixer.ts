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
  const glue = a.createDynamicsCompressor(), roof = a.createDynamicsCompressor(), dry = a.createGain(), wet = a.createGain(), room = a.createConvolver(), cut = a.createBiquadFilter();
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
  glue.connect(roof).connect(a.destination);
  const desk = { dry, wet };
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

/** Most sounds together; past this the new one is dropped, unless it is close. */
const CROWD = 36;
let sounding = 0;

/** Puts one recording on the desk of `a`. */
export function strikeOn(a: BaseAudioContext, name: Clip, near = 1, how: How = {}): Playing | null {
  const set = takes.get(name);
  if (!set?.length || near < 0.04 || (sounding >= CROWD && near < 0.7)) return null;
  const { gain = 1, rate = 1, vary = 0.04, after = 0, pan = 0, echo = 0.1, loop, dur } = how;
  const desk = deskOf(a), at = a.currentTime + 0.004 + after;
  const src = a.createBufferSource(), level = a.createGain(), far = a.createBiquadFilter(), side = a.createStereoPanner(), send = a.createGain();
  src.buffer = set[how.take == null ? pick(name, set.length) : how.take % set.length]!;
  src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);
  level.gain.value = gain * near;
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
  const stop = (fade = 0.12) => {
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
    if (performance.now() - asked < LATE_MS + (how?.after ?? 0) * 1000) strikeOn(a, name, near, how);
  });
  return null;
}

import { seeded } from './voxel';

type V3 = readonly [number, number, number];
type Tint = readonly [number, number, number];
const rgb = (hex: string): Tint => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  return [c(n >> 16), c((n >> 8) & 255), c(n & 255)];
};
const mix = (a: Tint, b: Tint, t: number): Tint => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** How wide the rock is at each depth, both as shares of the whole. */
const PROFILE = [[0, 1], [.06, .985], [.13, .972], [.21, .955], [.30, .935], [.40, .885], [.50, .80], [.60, .70], [.70, .575], [.80, .43], [.90, .26], [1, .10]] as const;
const EARTH = ['#a07a55', '#8d6848', '#b38a60'].map(rgb), ROCK = ['#8c8f98', '#7b8494', '#9a958f', '#6f7b90'].map(rgb), DEEP = rgb('#46557a'), MOSS = rgb('#7f9e58');

/**
 * The rock under a piece of land: blocks of stone in layers, a fringe of grass that hangs from the edge, and spikes below.
 * `coast`: the edge of the lawn, one point each `a` radians. `fine`: how many blocks between two points of the coast.
 */
export function cliffs(coast: readonly { a: number; d: number }[], depth: number, seed: string, grass: string, fine: number, vertices: number[], colors: number[]) {
  const r = seeded(seed);
  const n = coast.length * fine;
  const edge = Array.from({ length: n }, (_, i) => {
    const k = Math.floor(i / fine), t = (i % fine) / fine;
    // The same straight sides as the lawn.
    const p = coast[k]!, q = coast[(k + 1) % coast.length]!;
    const x = Math.cos(p.a) * p.d * (1 - t) + Math.cos(q.a) * q.d * t, z = Math.sin(p.a) * p.d * (1 - t) + Math.sin(q.a) * q.d * t;
    return { x, z, d: Math.hypot(x, z) };
  });
  const wide = Math.max(...coast.map((c) => c.d));
  const step = (Math.PI * 2 * wide) / n;
  const tri = (a: V3, b: V3, c: V3, ca: Tint, cb: Tint, cc: Tint) => {
    vertices.push(...a, ...b, ...c);
    colors.push(...ca, ...cb, ...cc);
  };
  /** A band between two rows, seen from outside. */
  const band = (up: V3[], low: V3[], cu: Tint[], cl: Tint[]) => {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tri(up[i]!, up[j]!, low[j]!, cu[i]!, cu[j]!, cl[j]!);
      tri(up[i]!, low[j]!, low[i]!, cu[i]!, cl[j]!, cl[i]!);
    }
  };
  const at = (i: number, out: number, y: number, lean = 0): V3 => {
    const e = edge[i]!, k = out / e.d;
    return [e.x * k + lean, y, e.z * k + lean * .12];
  };

  // The fringe of grass: over the edge, then down in drops of different lengths.
  const green = rgb(grass), dark = mix(mix(green, rgb('#3f7040'), .55), [0, 0, 0], .18);
  const lip = Math.min(.16, depth * .03);
  const drops: number[] = [];
  for (let i = 0; i < n; i++) drops.push(lip * (1.2 + 3.6 * r() ** 2 + (i % 2 ? 1.1 : 0)));
  const rim = edge.map((_, i) => at(i, edge[i]!.d, 0)), bend = edge.map((_, i) => at(i, edge[i]!.d + lip * .7, -lip * .7)), hem = edge.map((_, i) => at(i, edge[i]!.d + lip * .45, -lip * .7 - drops[i]!));
  const all = (c: Tint) => edge.map(() => c);
  band(rim, bend, all(green), all(mix(green, dark, .25)));
  band(bend, hem, all(mix(green, dark, .25)), all(dark));

  // Layers of blocks: each layer is cut in its own places, some blocks stand out and some fall back.
  const layers = PROFILE.length - 1;
  let above = edge.map((_, i) => at(i, edge[i]!.d - lip * .6, -lip * .5)), aboveTint = all(mix(EARTH[1]!, [0, 0, 0], .45));
  for (let k = 0; k < layers; k++) {
    const [t0, f0] = PROFILE[k]!, [t1, f1] = PROFILE[k + 1]!;
    const lean0 = depth * .17 * t0 * t0, lean1 = depth * .17 * t1 * t1;
    const relief = Math.min(step * .55, depth * .06) * (k < 2 ? .45 : 1) * (.55 + .45 * f1);
    const top: V3[] = [], low: V3[] = [], ct: Tint[] = [], cl: Tint[] = [];
    let left = 0, out = 0, slope = 0, drop = 0, tint: Tint = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      if (left-- <= 0) {
        left = Math.floor(r() * 3) + (fine > 2 ? 2 : 0);
        out = (r() - .42) * relief * 2;
        slope = (r() - .5) * relief * .5;
        drop = (r() - .5) * depth * .035;
        const base = k < 2 ? EARTH[Math.floor(r() * EARTH.length)]! : ROCK[Math.floor(r() * ROCK.length)]!;
        tint = mix(base, DEEP, Math.max(0, t0 - .12) * .85);
        const light = .86 + r() * .26;
        tint = [tint[0] * light, tint[1] * light, tint[2] * light];
      }
      const e = edge[i]!, small = (r() - .5) * relief * .3;
      top.push(at(i, e.d * f0 * .995 + out + slope + small, -depth * t0 + drop - lip * .5, lean0));
      low.push(at(i, e.d * f1 * 1.012 + out * .9 + small, -depth * t1 + drop + depth * .012, lean1));
      const moss = k > 0 && k < 5 && r() < .22 ? .55 : 0;
      ct.push(mix([Math.min(1, tint[0] * 1.24), Math.min(1, tint[1] * 1.22), Math.min(1, tint[2] * 1.18)], MOSS, moss));
      cl.push([tint[0] * .50, tint[1] * .52, tint[2] * .60]);
    }
    band(above, top, aboveTint, ct);
    band(top, low, ct, cl);
    above = low;
    aboveTint = cl.map((c) => [c[0] * .8, c[1] * .8, c[2] * .85]);
  }
  const foot: V3 = [depth * .19, -depth * 1.04, depth * .02], last = mix(DEEP, [0, 0, 0], .5);
  for (let i = 0; i < n; i++) tri(above[i]!, above[(i + 1) % n]!, foot, aboveTint[i]!, aboveTint[(i + 1) % n]!, last);

  // Spikes of stone that hang under it.
  for (let s = 0; s < (fine > 2 ? 26 : 7); s++) {
    const t = .5 + r() * .42, a = r() * Math.PI * 2, k = PROFILE.findIndex(([x]) => x > t), f = PROFILE[k]![1] * (.62 + r() * .34);
    const d = wide * f, x = Math.cos(a) * d + depth * .17 * t * t, z = Math.sin(a) * d, y = -depth * t + depth * .04, long = depth * (.10 + r() * .17), thick = long * (.24 + r() * .12);
    const tone = mix(ROCK[Math.floor(r() * ROCK.length)]!, DEEP, .45), tip: V3 = [x + (r() - .5) * thick, y - long, z + (r() - .5) * thick], sides = 6;
    for (let i = 0; i < sides; i++) {
      const p = (j: number): V3 => [x + Math.cos((j / sides) * Math.PI * 2 + s) * thick, y + (j % 2) * thick * .3, z + Math.sin((j / sides) * Math.PI * 2 + s) * thick];
      const lit = .62 + .3 * ((i * 7) % 3) / 2;
      const c: Tint = [tone[0] * lit, tone[1] * lit, tone[2] * lit];
      tri(p(i), p((i + 1) % sides), tip, c, c, [c[0] * .6, c[1] * .6, c[2] * .7]);
    }
  }
}

import { Color, Vector3, type BufferGeometry } from 'three';
import { radial, SpiritEffectMesh } from './SpiritEffectMesh';

type AuraId = 'aura_golden' | 'aura_crimson' | 'aura_azure' | 'aura_thunder' | 'aura_sovereign'
  | 'aura_petals' | 'aura_fireflies' | 'aura_kitsunebi';

type Palette = { shadow: string; silk: string; light: string; metal: string };
type Design = {
  palette: Palette;
  assemble: (ground: SpiritEffectMesh, flow: SpiritEffectMesh, charms: SpiritEffectMesh, colors: Colors) => void;
  spin: number;
  sway: number;
};
type Colors = { [K in keyof Palette]: Color };

const tau = Math.PI * 2;
const yAxis = new Vector3(0, 1, 0);

function gleam(colors: Colors, t: number) {
  return colors.shadow.clone().lerp(colors.silk, Math.sin(Math.PI * (.12 + .83 * t)))
    .lerp(colors.light, Math.sin(Math.PI * t) ** 5 * .38);
}

function ring(ground: SpiritEffectMesh, colors: Colors, radius: number, marks: number, solid = false) {
  const step = tau / marks;
  for (let i = 0; i < marks; i++) {
    const angle = i * step;
    ground.arc(radius, .055, angle + .09, step - .18, .017, colors.metal, .92);
    if (solid) ground.arc(radius - .073, .049, angle + .04, step - .08, .009, colors.silk, .78);
    const [x, y, z] = radial(angle, radius - .027, .055);
    ground.jewel([x, y, z], [.025, .014, .025], colors.light, angle, .94);
  }
}

function golden(ground: SpiritEffectMesh, flow: SpiritEffectMesh, charms: SpiritEffectMesh, c: Colors) {
  ring(ground, c, .93, 12, true);
  ground.arc(.72, .046, 0, tau, .012, c.shadow, .83);
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6;
    // Two fine ends meet in the center like petals of a gilt lotus.
    for (const side of [-1, 1]) ground.sample(13, (t) => ({
      at: radial(a + side * Math.sin(t * Math.PI) * .17, .65 + t * .20, .052),
      size: [.013, .008], color: side > 0 ? c.metal : c.silk, alpha: .91,
    }), 4);
    flow.sample(20, (t) => {
      const swell = Math.sin(Math.PI * t);
      return {
        at: radial(a + (t - .38) * .54, .70 + .22 * swell - t * .12, .12 + (i % 2 ? 1.48 : 1.13) * t),
        size: [.013 + .068 * swell ** 1.4, .016 + .011 * swell], color: gleam(c, t), alpha: .85 * swell ** .31,
      };
    });
    charms.jewel(radial(a + .20, .84, .49 + (i % 3) * .34), [.053, .128, .043], i % 2 ? c.light : c.metal, a);
    charms.jewel(radial(a + .40, .73, 1.64 - (i % 3) * .20), [.027, .053, .028], c.light, a);
  }
}

function crimson(ground: SpiritEffectMesh, flow: SpiritEffectMesh, charms: SpiritEffectMesh, c: Colors) {
  ring(ground, c, .97, 7);
  for (let i = 0; i < 7; i++) {
    const a = i * tau / 7;
    for (let j = 0; j < 2; j++) flow.sample(23, (t) => {
      const wav = Math.sin(t * 3.7 + .2), taper = Math.sin(t * Math.PI) ** .58;
      return {
        at: radial(a + t * (1.22 - .51 * j) + .18 * Math.sin(t * 7 + i), .58 + .29 * wav + .09 * j, .06 + t * (1.72 - .48 * j + (i % 3) * .15)),
        size: [.005 + taper * (j ? .045 : .146), .014 + .037 * taper],
        color: j ? c.light.clone().lerp(c.silk, t) : gleam(c, t),
        alpha: taper * (j ? .81 : .92),
      };
    }, 7, new Vector3(.12, .38, .91));
    charms.jewel(radial(a + .56, .86, .64 + (i % 4) * .32), [.031, .058, .028], i % 2 ? c.silk : c.light, a);
  }
}

function azure(ground: SpiritEffectMesh, flow: SpiritEffectMesh, charms: SpiritEffectMesh, c: Colors) {
  ring(ground, c, 1.04, 9);
  for (let i = 0; i < 3; i++) {
    const phase = i * tau / 3;
    // A broad water ribbon and its separate bright crest wrap all the way around.
    for (let j = 0; j < 2; j++) flow.sample(42, (t) => {
      const fade = Math.sin(Math.PI * t) ** .62, bend = Math.sin(Math.PI * t * 1.14);
      return {
        at: radial(phase + 2.33 * t + .09 * j, .75 + .24 * bend + .032 * j, .22 + (i * .25 + .94) * t + .115 * j),
        size: j ? [.020 * fade + .004, .015] : [.021 + .167 * fade, .038 * fade + .009],
        color: j ? c.light : gleam(c, t), alpha: fade * (j ? .89 : .74),
      };
    }, 7, new Vector3(.17, .33, .93));
    for (let j = 0; j < 4; j++) {
      const a = phase + .38 + j * .42;
      charms.jewel(radial(a, .91 + (j % 2) * .13, .50 + j * .265), [.027 + .006 * j, .071, .031], c.light, a);
    }
  }
}

function lightning(flow: SpiritEffectMesh, c: Colors, angle: number, low: number, strength: number) {
  const path = [
    radial(angle - .10, .87, low),
    radial(angle + .10, 1.01, low + .25 * strength),
    radial(angle - .20, .86, low + .51 * strength),
    radial(angle + .14, .97, low + .67 * strength),
    radial(angle + .06, .82, low + 1.02 * strength),
  ];
  flow.sweep(path.map((at, i) => ({
    at, size: [i % 2 ? .036 : .014, .015], alpha: i === 0 || i === 4 ? .49 : .95,
    color: i % 2 ? c.light : c.silk,
  })), 5, new Vector3(0, 0, 1));
  flow.sweep([path[2]!, radial(angle - .42, 1.08, low + .70 * strength), radial(angle - .47, 1.04, low + .79 * strength)]
    .map((at, i) => ({ at, size: [.020 - .006 * i, .009], color: c.silk, alpha: .77 - .16 * i })), 4, new Vector3(0, 0, 1));
}

function thunder(ground: SpiritEffectMesh, flow: SpiritEffectMesh, charms: SpiritEffectMesh, c: Colors) {
  ring(ground, c, .94, 8, true);
  for (let i = 0; i < 5; i++) {
    const a = i * tau / 5;
    lightning(flow, c, a, .26 + (i % 2) * .22, 1.43 - (i % 3) * .13);
    flow.sample(15, (t) => ({
      at: radial(a + .98 * t, .64 + .29 * t, .10 + .20 * Math.sin(t * Math.PI)),
      size: [.035 * Math.sin(t * Math.PI) + .002, .020],
      color: gleam(c, t), alpha: Math.sin(t * Math.PI) * .87,
    }));
    charms.jewel(radial(a, .94, .67 + (i % 3) * .25), [.062, .086, .052], c.silk, a);
  }
}

function sovereign(ground: SpiritEffectMesh, flow: SpiritEffectMesh, charms: SpiritEffectMesh, c: Colors) {
  ring(ground, c, 1.04, 9, true);
  for (let i = 0; i < 7; i++) {
    const a = i * tau / 7;
    const high = i % 2;
    flow.sample(21, (t) => {
      const taper = Math.sin(t * Math.PI) ** .72;
      return {
        at: radial(a - .64 * t + Math.sin(t * 5.4) * .17, .76 + .22 * Math.sin(t * 3.3), .14 + (1.49 + high * .38) * t),
        size: [.008 + .1 * taper, .020 + .032 * taper],
        color: c.shadow.clone().lerp(c.silk, taper * .26), alpha: .91 * taper,
      };
    }, 6, new Vector3(.15, .40, .90));
    flow.sample(17, (t) => ({
      at: radial(a - .63 * t + Math.sin(t * 5.6) * .17, .87 + .24 * Math.sin(t * 3.3), .19 + (1.62 + high * .41) * t),
      size: [.01 + Math.sin(t * Math.PI) * .027, .015], color: gleam(c, t), alpha: Math.sin(t * Math.PI) * .91,
    }));
    if (i % 2 === 0) lightning(flow, c, a + .21, .66, .77);
    const height = .58 + (i % 4) * .38;
    charms.jewel(radial(a + .38, .98, height), [.060, .163, .047], c.shadow.clone().lerp(c.silk, .36), a);
    charms.jewel(radial(a + .42, 1.028, height + .032), [.023, .10, .026], c.silk, a);
  }
}

function petal(mesh: SpiritEffectMesh, a: number, r: number, y: number, w: number, color: Color) {
  const center = radial(a, r, y);
  const [x, cy, z] = center;
  const lean = Math.sin(a + .37) * .7;
  const point = (u: number, v: number, lift: number): [number, number, number] => [
    x + (u * Math.cos(a) - v * Math.sin(a)) * w,
    cy + (v * .68 + u * lean + lift) * w,
    z + (u * Math.sin(a) + v * Math.cos(a)) * w,
  ];
  const edge = [point(-1, 0, 0), point(-.45, -.63, .12), point(.57, -.48, .33),
    point(.36, 0, .14), point(.69, .46, .38), point(-.33, .65, .22)];
  const mid = point(-.18, 0, -.16);
  for (let i = 0; i < edge.length; i++) {
    mesh.triangle(mid, edge[i]!, edge[(i + 1) % edge.length]!, color.clone().multiplyScalar(i % 3 === 0 ? 1.17 : .88), .94);
  }
}

function petals(ground: SpiritEffectMesh, flow: SpiritEffectMesh, charms: SpiritEffectMesh, c: Colors) {
  for (let i = 0; i < 15; i++) {
    const a = i * 2.399;
    const h = .24 + (i * 13 % 17) / 17 * 1.58;
    petal(i < 4 ? ground : i % 2 ? flow : charms, a, .74 + (i % 4) * .082, i < 4 ? .081 : h,
      .072 + (i % 3) * .022, i % 2 ? c.silk : c.light);
  }
}

function fireflies(_ground: SpiritEffectMesh, flow: SpiritEffectMesh, charms: SpiritEffectMesh, c: Colors) {
  for (let i = 0; i < 12; i++) {
    const a = i * 2.399;
    const r = .69 + (i % 5) * .055;
    const y = .15 + (i * 7 % 13) / 13 * 1.57;
    charms.jewel(radial(a, r, y), [.030, .045, .028], i % 3 === 0 ? c.silk : c.light, a);
    flow.jewel(radial(a, r, y), [.052, .063, .050], c.silk, a, .27);
    if (i % 3 === 0) flow.sample(9, (t) => ({
      at: radial(a - .39 * t, r + .018 * Math.sin(t * Math.PI), y - t * .13),
      size: [.013 * (1 - t) + .002, .007], color: c.silk, alpha: .61 * (1 - t),
    }), 4);
  }
}

function foxfire(ground: SpiritEffectMesh, flow: SpiritEffectMesh, charms: SpiritEffectMesh, c: Colors) {
  for (let i = 0; i < 5; i++) {
    const a = i * tau / 5;
    const r = .77 + (i % 2) * .11;
    const height = .36 + (i * 7 % 9) * .1;
    for (let j = 0; j < 2; j++) flow.sample(18, (t) => {
      const swell = Math.sin(Math.PI * (.07 + .93 * t)) ** .8;
      return {
        at: radial(a + Math.sin(t * 4.5) * .27 + t * .17, r + .06 * Math.sin(t * Math.PI), height + t * (.53 - .11 * j)),
        size: [swell * (.126 - .054 * j) + .002, swell * (.081 - .043 * j) + .002],
        color: j ? c.light : gleam(c, t), alpha: (.73 + .12 * j) * (1 - t ** 1.5),
      };
    }, 8, yAxis);
    charms.jewel(radial(a + .33, r + .04, height + .45), [.027, .056, .026], c.light, a);
    ground.arc(.54 + (i % 2) * .11, .045, a, .59, .012, c.silk, .58);
  }
}

const designs: Record<AuraId, Design> = {
  aura_golden: { palette: { shadow: '#976136', silk: '#ffbc53', light: '#fff0b2', metal: '#d9984e' }, assemble: golden, spin: .34, sway: .036 },
  aura_crimson: { palette: { shadow: '#761d36', silk: '#e64342', light: '#ffd4a5', metal: '#c96853' }, assemble: crimson, spin: .53, sway: .11 },
  aura_azure: { palette: { shadow: '#21537a', silk: '#29a5cb', light: '#c4f4f7', metal: '#6abccc' }, assemble: azure, spin: -.52, sway: .063 },
  aura_thunder: { palette: { shadow: '#54408a', silk: '#9d88fa', light: '#f5dcff', metal: '#a283d9' }, assemble: thunder, spin: -.28, sway: .048 },
  aura_sovereign: { palette: { shadow: '#301b48', silk: '#ce4aaf', light: '#ffb4da', metal: '#aa5f9b' }, assemble: sovereign, spin: .31, sway: .072 },
  aura_petals: { palette: { shadow: '#a64d65', silk: '#ef889d', light: '#ffe2dd', metal: '#e8a3a5' }, assemble: petals, spin: -.46, sway: .085 },
  aura_fireflies: { palette: { shadow: '#476446', silk: '#a9cf46', light: '#f5f4a1', metal: '#7fa75b' }, assemble: fireflies, spin: .28, sway: .10 },
  aura_kitsunebi: { palette: { shadow: '#327a8f', silk: '#76dcef', light: '#dbfbf3', metal: '#75d6df' }, assemble: foxfire, spin: .44, sway: .093 },
};

type AuraMesh = Omit<Design, 'assemble'> & {
  ground: BufferGeometry; flow: BufferGeometry; charms: BufferGeometry;
};
const meshes = new Map<string, AuraMesh>();

export function spiritAura(id: string): AuraMesh | undefined {
  const cached = meshes.get(id);
  if (cached) return cached;
  if (!Object.hasOwn(designs, id)) return;
  const { palette, assemble, spin, sway } = designs[id as AuraId];
  const colors = {
    shadow: new Color(palette.shadow), silk: new Color(palette.silk),
    light: new Color(palette.light), metal: new Color(palette.metal),
  };
  const ground = new SpiritEffectMesh(), flow = new SpiritEffectMesh(), charms = new SpiritEffectMesh();
  assemble(ground, flow, charms, colors);
  const asset = { ground: ground.build(), flow: flow.build(), charms: charms.build(), palette, spin, sway };
  meshes.set(id, asset);
  return asset;
}

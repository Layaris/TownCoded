import { Color, MathUtils, Vector3 } from 'three';
import type { Weather } from '@towncoded/shared';

/**
 * The light of the island hour by hour: warm sun, cool see-through shadows, and a sky that goes with them.
 * Everything that has to agree with the hour (lights, sky, clouds, fog, water) reads it from here.
 */
export interface SkyLight {
  /** Sun or moon: the only light that casts shadows. */
  key: Color; keyPower: number; keyAt: Vector3;
  /** Light from the sky above and from the ground below: the colour of the shadows. */
  above: Color; below: Color; ambient: number;
  /** A soft light from the other side, so nobody ends up black against the light. */
  fill: Color; fillPower: number;
  zenith: Color; high: Color; horizon: Color; low: Color;
  cloud: Color; cloudShade: Color;
  /** How much the sky is covered, 0 to 1. */
  cover: number;
}

type Stop = [hour: number, key: string, keyPower: number, above: string, below: string, ambient: number, fill: string, fillPower: number,
  zenith: string, high: string, horizon: string, low: string, cloud: string, cloudShade: string];

const NIGHT = ['#b4c8ff', 1.7, '#8794e2', '#4a5584', 1.75, '#8f9ce8', 0.5, '#070d28', '#142250', '#33427a', '#4d5688', '#8f9fd6', '#3a4680'] as const;
const STOPS: Stop[] = [
  [0, ...NIGHT],
  [4.8, ...NIGHT],
  // The moon hands over to the sun while both are faint: the direction changes here.
  [5.6, '#ffb09a', 0.12, '#8f8fdc', '#5d5580', 2, '#e0a0b8', 0.8, '#1c2a5e', '#565c9c', '#d58fa6', '#8f7fb0', '#eba6b4', '#6b659f'],
  [6.6, '#ffb884', 4.2, '#c6c2f0', '#ab959a', 2.1, '#a6b2f0', 0.95, '#3f62ac', '#8fa0d6', '#ffc3a4', '#d8a9bd', '#ffd9c2', '#a08fbe'],
  [8.4, '#ffe3b8', 3.0, '#c3dcff', '#9aa184', 1.45, '#a6c4ff', 0.45, '#2f79d0', '#7db9f0', '#e3f1f8', '#b4d3ea', '#ffffff', '#a9c1e2'],
  [12, '#fff1d2', 3.3, '#c8e2ff', '#a3b086', 1.5, '#a8caff', 0.45, '#1e6ed0', '#5caef2', '#d6effb', '#a4cdec', '#ffffff', '#a3c1e6'],
  [16, '#ffe2ac', 3.1, '#c6dbff', '#a8a37e', 1.45, '#a6c0ff', 0.45, '#2a6fca', '#74b2ec', '#f3ead6', '#bccfe4', '#fffaf0', '#adbbdd'],
  [18, '#ffbd74', 4.2, '#c6c0f2', '#b8988a', 1.95, '#a9aff2', 0.9, '#3b5cab', '#a39fcf', '#ffc991', '#dfab9f', '#ffe0b8', '#a993bd'],
  [19, '#ff9a5c', 4.4, '#c0aeea', '#a8838e', 2.2, '#aea4ee', 1.1, '#2c3c86', '#8c6fb0', '#ff9f77', '#b77a9c', '#ffb694', '#7f69a6'],
  [19.8, '#ff8f8a', 0.12, '#8488da', '#524a7c', 2, '#9f8fe0', 0.8, '#141f52', '#48458c', '#b56a94', '#6f5c94', '#c58ab0', '#514b8a'],
  [20.8, ...NIGHT],
  [24, ...NIGHT],
];

const mix = (a: string, b: string, t: number) => new Color(a).lerp(new Color(b), t);

/** Where the light comes from. Low sun stands behind the island as it is first seen, so evenings are against the light. */
export function keyDirection(hour: number, at = new Vector3()): Vector3 {
  if (hour < 5.6 || hour > 19.8) return at.set(-26, 34, -14);
  const turn = ((hour - 6) / 12) * Math.PI;
  const up = Math.max(0, Math.sin(turn));
  return at.set(Math.cos(turn) * 36 - 9 * up, 13 + up * 25, MathUtils.lerp(-15, 23, MathUtils.smoothstep(up, 0.05, 0.75)));
}

/** How dark the clouds are, beyond hiding the sun. */
const GLOOM: Partial<Record<Weather['kind'], number>> = { rain: 0.24, storm: 0.62 };
const COVER: Partial<Record<Weather['kind'], number>> = { cloudy: 0.45, fog: 0.8, snow: 0.55, rain: 0.85, storm: 1 };

export function skyLight(hour: number, weather?: Pick<Weather, 'kind'> | null): SkyLight {
  let i = 0;
  while (i < STOPS.length - 2 && STOPS[i + 1]![0] <= hour) i++;
  const a = STOPS[i]!, b = STOPS[i + 1]!;
  const t = MathUtils.clamp((hour - a[0]) / (b[0] - a[0]), 0, 1);
  const cover = (weather && COVER[weather.kind]) ?? 0;
  const light: SkyLight = {
    key: mix(a[1], b[1], t), keyPower: MathUtils.lerp(a[2], b[2], t), keyAt: keyDirection(hour),
    above: mix(a[3], b[3], t), below: mix(a[4], b[4], t), ambient: MathUtils.lerp(a[5], b[5], t),
    fill: mix(a[6], b[6], t), fillPower: MathUtils.lerp(a[7], b[7], t),
    zenith: mix(a[8], b[8], t), high: mix(a[9], b[9], t), horizon: mix(a[10], b[10], t), low: mix(a[11], b[11], t),
    cloud: mix(a[12], b[12], t), cloudShade: mix(a[13], b[13], t), cover,
  };
  if (cover) {
    // A covered sky: the sun gets through softly, and everything leans to the grey of the clouds.
    const grey = light.high.clone().lerp(light.horizon, 0.4);
    const level = grey.r * 0.3 + grey.g * 0.55 + grey.b * 0.15;
    grey.setRGB(level * 0.72, level * 0.8, level * 0.95);
    light.zenith.lerp(grey, cover * 0.8).multiplyScalar(1 - cover * 0.15);
    for (const color of [light.high, light.horizon, light.low]) color.lerp(grey, cover * 0.72);
    light.cloud.lerp(grey, cover * 0.45);
    light.cloudShade.lerp(grey, cover * 0.6);
    light.key.lerp(new Color('#dfe8f5'), cover * 0.6);
    light.keyPower *= 1 - cover * 0.62;
    light.ambient *= 1 + cover * 0.12;
    // Rain clouds are heavy: darker above, a pale strip left at the edge of the sky.
    const gloom = GLOOM[weather!.kind] ?? 0;
    light.zenith.multiplyScalar(1 - gloom);
    light.high.multiplyScalar(1 - gloom * 0.85);
    light.horizon.multiplyScalar(1 - gloom * 0.45);
    light.low.multiplyScalar(1 - gloom * 0.6);
    light.cloud.multiplyScalar(1 - gloom * 0.7);
    light.cloudShade.multiplyScalar(1 - gloom * 0.7);
    light.keyPower *= 1 - gloom * 0.45;
    light.ambient *= 1 - gloom * 0.32;
  }
  return light;
}

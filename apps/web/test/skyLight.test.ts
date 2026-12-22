import { describe, expect, it } from 'vitest';
import { keyDirection, skyLight } from '../src/three/skyLight';

const MINUTE = 1 / 60;
const brightness = (c: { r: number; g: number; b: number }) => c.r * .3 + c.g * .59 + c.b * .11;

describe('the light of the island', () => {
  it('never jumps from one minute to the next, midnight included', () => {
    for (let hour = 0; hour < 24; hour += MINUTE) {
      const a = skyLight(hour), b = skyLight((hour + MINUTE) % 24);
      for (const part of ['key', 'above', 'below', 'fill', 'zenith', 'high', 'horizon', 'low', 'cloud', 'cloudShade'] as const) {
        expect(Math.abs(a[part].r - b[part].r) + Math.abs(a[part].g - b[part].g) + Math.abs(a[part].b - b[part].b), `${part} at ${hour}`).toBeLessThan(.06);
      }
      for (const part of ['keyPower', 'ambient', 'fillPower'] as const) expect(Math.abs(a[part] - b[part]), `${part} at ${hour}`).toBeLessThan(.12);
    }
  });

  it('changes from sun to moon only while the light is faint', () => {
    for (let hour = 0; hour < 24; hour += MINUTE) {
      const turned = keyDirection(hour).normalize().angleTo(keyDirection((hour + MINUTE) % 24).normalize());
      if (turned > .05) expect(Math.max(skyLight(hour).keyPower, skyLight(hour + MINUTE).keyPower), `at ${hour}`).toBeLessThan(.25);
    }
  });

  it('keeps shadows readable at every hour, and always lights from above', () => {
    for (let hour = 0; hour < 24; hour += .25) {
      const light = skyLight(hour);
      expect(light.keyAt.y).toBeGreaterThan(8);
      expect(brightness(light.above) * light.ambient, `at ${hour}`).toBeGreaterThan(.35);
    }
  });

  it('turns grey and soft under rain', () => {
    const clear = skyLight(13), rain = skyLight(13, { kind: 'rain' });
    expect(rain.keyPower).toBeLessThan(clear.keyPower * .6);
    expect(rain.high.b - rain.high.r).toBeLessThan(clear.high.b - clear.high.r);
  });
});

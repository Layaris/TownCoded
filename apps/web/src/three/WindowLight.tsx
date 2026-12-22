import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useReducedMotion } from './useReducedMotion';

/** The wall with the window, and how the light falls for every step into the room. */
const WALL = -1.44, DROP = 0.78, DRIFT = 0.24, SHEETS = 6, MOTES = 46;

const vertex = `
  attribute vec3 beam;
  uniform float time, pixels;
  varying vec3 vBeam;
  varying float vTwinkle;
  void main() {
    vBeam = beam;
    vec3 p = position;
    vTwinkle = 0.;
    if (beam.z > 1.5) {
      float s = beam.x * 6.283;
      p += vec3(sin(time * .21 + s) * .07, sin(time * .17 + s * 3.) * .06, cos(time * .19 + s * 2.) * .07);
      vTwinkle = .45 + .55 * sin(time * .7 + s * 5.);
    }
    vec4 seen = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * seen;
    gl_PointSize = pixels * .02 * (.6 + .8 * fract(beam.x * 7.3)) * projectionMatrix[1][1] / max(.1, -seen.z);
  }`;
const fragment = `
  uniform vec3 color;
  uniform float power, dots;
  varying vec3 vBeam;
  varying float vTwinkle;
  /* The window as a stencil: two leaves of paper at the sides, the open middle. */
  float panes(vec2 at, float soft) {
    float in1 = smoothstep(0., soft, at.x) * smoothstep(1., 1. - soft, at.x) * smoothstep(0., soft, at.y) * smoothstep(1., 1. - soft, at.y);
    float side = min(at.x, 1. - at.x);
    float leaf = 1. - smoothstep(.25 - soft * .4, .25 + soft * .4, side);
    float bars = smoothstep(.0, .012 + soft * .12, abs(side - .125) - .004) * smoothstep(0., .03 + soft * .2, abs(fract(at.y * 4. + .5) - .5) - .012);
    float frame = smoothstep(0., .012 + soft * .1, abs(side - .25) - .008);
    return in1 * frame * mix(1., .42 * bars, leaf);
  }
  void main() {
    float light;
    if (dots > .5) {
      vec2 p = gl_PointCoord - .5;
      light = smoothstep(.5, .05, length(p)) * vTwinkle * .8;
    } else if (vBeam.z < .5) light = panes(vBeam.xy, .05 + .09 * vBeam.y) * .30;
    else {
      float along = vBeam.y, edge = smoothstep(0., .2, vBeam.x) * smoothstep(1., .8, vBeam.x);
      float side = min(vBeam.x, 1. - vBeam.x);
      light = edge * mix(.5, 1., smoothstep(.2, .3, side)) * smoothstep(0., .3, along) * pow(1. - along, 1.2) * .085;
    }
    // Added as it is seen: no change of colour space.
    gl_FragColor = vec4(color * light * power, 0.);
  }`;

/** Light that comes in from a window of a room: its shape on the floor, the air it crosses, the dust that floats in it. */
export function WindowLight({ from, to, low, high, floor = 0.03, night }: { from: number; to: number; low: number; high: number; floor?: number; night: boolean }) {
  const calm = useReducedMotion();
  const made = useMemo(() => {
    const at: number[] = [], beam: number[] = [], index: number[] = [];
    const quad = (points: [number, number, number][], b: [number, number, number][]) => {
      const k = at.length / 3;
      points.forEach((p) => at.push(...p));
      b.forEach((p) => beam.push(...p));
      index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    // Where the light that crosses the window at `y` gets to the floor.
    const reach = (y: number) => (y - floor) / DROP;
    const land = (x: number, y: number): [number, number, number] => [x + reach(y) * DRIFT, floor, WALL + reach(y)];
    quad([land(from, low), land(to, low), land(to, high), land(from, high)], [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]]);
    for (let i = 0; i < SHEETS; i++) {
      const y = low + (high - low) * ((i + 0.5) / SHEETS);
      quad([[from, y, WALL], [to, y, WALL], land(to, y), land(from, y)], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]);
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    shape.setAttribute('beam', new THREE.Float32BufferAttribute(beam, 3));
    shape.setIndex(index);
    const dust = new THREE.BufferGeometry(), spots: number[] = [], marks: number[] = [];
    for (let i = 0; i < MOTES; i++) {
      const [a, b, c] = [0.5, 0.7548, 0.5698].map((k) => (k * (i + 1) * 1.618) % 1) as [number, number, number];
      const y = low + (high - low) * b, t = reach(y) * (0.12 + 0.8 * c);
      spots.push(from + (to - from) * (0.12 + 0.76 * a) + t * DRIFT, y - t * DROP, WALL + t);
      marks.push(a, 0, 2);
    }
    dust.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
    dust.setAttribute('beam', new THREE.Float32BufferAttribute(marks, 3));
    const uniforms = { time: { value: 0 }, pixels: { value: 720 }, color: { value: new THREE.Color() }, power: { value: 1 } };
    const paint = (dots: number) => new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, uniforms: { ...uniforms, dots: { value: dots } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    return { shape, dust, uniforms, light: paint(0), motes: paint(1) };
  }, [from, to, low, high, floor]);
  useEffect(() => () => [made.shape, made.dust, made.light, made.motes].forEach((it) => it.dispose()), [made]);
  made.uniforms.color.value.setStyle(night ? '#a3bfff' : '#ffeccb', THREE.LinearSRGBColorSpace);
  made.uniforms.power.value = night ? 0.6 : 1;
  useFrame(({ gl }, delta) => {
    made.uniforms.pixels.value = gl.domElement.height;
    if (!calm) made.uniforms.time.value += Math.min(delta, 0.1);
  });
  return (
    <>
      <mesh name="window-light" geometry={made.shape} material={made.light} renderOrder={3} raycast={() => {}} />
      <points name="window-dust" geometry={made.dust} material={made.motes} renderOrder={4} raycast={() => {}} />
    </>
  );
}

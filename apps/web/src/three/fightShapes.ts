import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { glowTexture } from './voxel';

/** Shapes and paints shared by the effects of a duel. */

export type Vec = { x: number; y: number; z: number };
export const TAU = Math.PI * 2;
/** Smooth noise, for the shaders of the effects. */
export const NOISE = `
  float hs(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*45758.5453); }
  float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x), mix(hs(i+vec2(0.,1.)),hs(i+vec2(1.,1.)),f.x), f.y); }`;
/**
 * The plain paint reads `soft` from the shape: x how much it vanishes there, y how white-hot it is. A shape without it is solid.
 * `puff` is a ball of dust: lit from above, torn and melting at its edge. `halo` is a glow that faces the eye and thins out near the
 * ground, where otherwise the lawn would cut it with a straight line. `air` is the plain paint that thins out there too, for rays and
 * waves that face the eye. `ember` is a ball of light: white in the middle, nothing at the edge.
 */
type Flavour = 'soft' | 'puff' | 'halo' | 'air' | 'ember';
const VARY: Record<Flavour, string> = { soft: 'varying vec2 vSoft;', puff: 'varying vec3 vN, vE, vW;', halo: 'varying float vHigh;', air: 'varying vec2 vSoft; varying float vHigh;', ember: 'varying vec3 vN, vE;' };
const VERTEX: Record<Flavour, string> = {
  soft: 'vSoft = soft;',
  puff: `vec3 pn = normal; vec4 pw = vec4(transformed, 1.);
    #ifdef USE_INSTANCING
      pn = mat3(instanceMatrix)*pn; pw = instanceMatrix*pw;
    #endif
    vN = normalize(normalMatrix*pn); vE = normalize(-mvPosition.xyz); vW = (modelMatrix*pw).xyz;`,
  halo: 'vHigh = (modelMatrix*vec4(transformed, 1.)).y;',
  air: 'vSoft = soft; vHigh = (modelMatrix*vec4(transformed, 1.)).y;',
  ember: `vec3 pn = normal;
    #ifdef USE_INSTANCING
      pn = mat3(instanceMatrix)*pn;
    #endif
    vN = normalize(normalMatrix*pn); vE = normalize(-mvPosition.xyz);`,
};
const FRAGMENT: Record<Flavour, string> = {
  soft: 'diffuseColor.a *= 1.-vSoft.x; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), vSoft.y*vSoft.y);',
  puff: `float pf = abs(dot(normalize(vN), normalize(vE)));
    float roll = n2(vW.xz*5.+vW.y*3.)*.6 + n2(vW.xy*11.-vW.z*7.)*.4;
    float day = clamp(.5+.5*(vec4(normalize(vN)*(gl_FrontFacing ? 1. : -1.),0.)*viewMatrix).y + (roll-.5)*.7, 0., 1.);
    diffuseColor.rgb *= mix(.52, 1.12, day);
    diffuseColor.a *= smoothstep(.14, .95, pf+(roll-.5)*.8);`,
  halo: 'diffuseColor.a *= smoothstep(-.05, 1.05, vHigh);',
  air: 'diffuseColor.a *= (1.-vSoft.x)*smoothstep(0., .5, vHigh); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), vSoft.y*vSoft.y);',
  ember: 'float pf = abs(dot(normalize(vN), normalize(vE))); diffuseColor.a *= smoothstep(0., .85, pf); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), pow(pf, 7.)*.7);',
};
// `forceSinglePass`: without it three draws both faces one after the other and looks for the program twice, for every shape in every frame.
const flavoured = (kind: Flavour, color: string, opacity: number, map: THREE.Texture | null) => {
  const m = new THREE.MeshBasicMaterial({ color, opacity, map, transparent: true, depthWrite: false, toneMapped: false, forceSinglePass: true, side: kind === 'puff' || kind === 'ember' ? THREE.FrontSide : THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = `${kind === 'soft' || kind === 'air' ? 'attribute vec2 soft; ' : ''}${VARY[kind]}\n${shader.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX[kind]}`);
    shader.fragmentShader = `${VARY[kind]}\n${kind === 'puff' ? NOISE : ''}\n${shader.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>\n${FRAGMENT[kind]}`);
  };
  m.customProgramCacheKey = () => `fight:${kind}`;
  // What a shape without `soft` gives: without this it could be the leftover of another material.
  if (kind === 'soft' || kind === 'air') Object.assign(m, { defaultAttributeValues: { soft: [0, 0] } });
  return m;
};
export const paint = (color: string, opacity = 1, map: THREE.Texture | null = null) => flavoured('soft', color, opacity, map);
export const airPaint = (color: string, opacity = 1) => flavoured('air', color, opacity, null);
export const emberPaint = (color: string, opacity = 1) => flavoured('ember', color, opacity, null);
export const puffPaint = (color: string, opacity = 1) => flavoured('puff', color, opacity, null);
export const haloPaint = (color: string, opacity = 1) => flavoured('halo', color, opacity, glowTexture());
/** A material of one's own, freed with the effect. */
export function useOwn<T extends Record<string, THREE.Material>>(make: () => T): T {
  const [m] = useState(make);
  useEffect(() => () => Object.values(m).forEach((x) => x.dispose()), [m]);
  return m;
}
/** A crescent lying flat, wide in the middle and thin at the ends; uv.x runs along it. */
export const crescent = arc(2.7, 0.42);
/** The same, thinner and almost all the way around: the trail of a full turn. */
export const sweep = arc(5, 0.24);
function arc(span: number, wide: number) {
  const n = Math.round(span * 15);
  const at: number[] = [], uv: number[] = [], index: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const a = (u - 0.5) * span;
    const thick = wide * Math.sin(Math.PI * Math.min(1, u * 1.04)) ** 1.3;
    for (const r of [1.02, 1.02 - thick]) at.push(Math.sin(a) * r, 0, Math.cos(a) * r);
    uv.push(u, 0, u, 1);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}
/** Light that runs along the crescent and dies behind itself. */
export const bladeMaterial = (color: string, light: string) =>
  new THREE.ShaderMaterial({
    uniforms: { p: { value: 0 }, color: { value: new THREE.Color(color) }, light: { value: new THREE.Color(light) } },
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float p; uniform vec3 color, light; varying vec2 v; ${NOISE}
      void main(){
        float head = p*1.9;
        float tail = smoothstep(head-1.2, head-.05, v.x) * (1.-smoothstep(head, head+.06, v.x));
        float edge = 1.-v.y;
        // Threads of air drawn out along the cut, and a line of white where it is sharpest.
        float air = n2(vec2(v.x*4.-p*5., v.y*13.))*.65 + n2(vec2(v.x*9.-p*9., v.y*31.))*.35;
        float hot = smoothstep(.8,.95,edge)*(1.-smoothstep(.975,1.,edge));
        float body = smoothstep(.02,.5,edge)*smoothstep(1.,.96,edge)*(.5+.9*smoothstep(.3,.75,air));
        float a = tail*(1.-smoothstep(.72,1.,p))*clamp(body*(.5+.5*edge)+hot,0.,1.);
        if(a<.01) discard;
        vec3 c = mix(color, light, clamp(smoothstep(.62,1.,edge)*.75+air*.12,0.,1.));
        gl_FragColor = vec4(mix(c, vec3(1.), hot*tail*.75), a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
/** A flat shape made of rings around the middle: how far, how transparent, how white. */
function rings(steps: readonly (readonly [number, number, number])[], n = 64) {
  const at: number[] = [], soft: number[] = [], uv: number[] = [], index: number[] = [], w = steps.length;
  for (let i = 0; i <= n; i++) steps.forEach(([r, clear, hot], j) => {
    const a = (i / n) * TAU, x = Math.cos(a) * r, y = Math.sin(a) * r;
    at.push(x, y, 0);
    uv.push(x / 2 + 0.5, y / 2 + 0.5);
    soft.push(clear, hot);
    if (i && j) index.push((i - 1) * w + j - 1, (i - 1) * w + j, i * w + j, (i - 1) * w + j - 1, i * w + j, i * w + j - 1);
  });
  return softShape(at, soft, index, uv);
}
function softShape(at: number[], soft: number[], index?: number[], uv?: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('soft', new THREE.Float32BufferAttribute(soft, 2));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (index) g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
/** A wave running outwards: a bright crest, and behind it a wake that thins out. */
export const flatRing = rings([[0.56, 1, 0], [0.78, 0.72, 0], [0.9, 0.25, 0.1], [0.965, 0, 0.65], [1.015, 1, 0.3]]).rotateX(-Math.PI / 2);
export const thinRing = rings([[0.84, 1, 0], [0.93, 0.55, 0], [0.975, 0, 0.6], [1.02, 1, 0.2]]);
export const square = new THREE.PlaneGeometry(1, 1);
/** A splinter of light lying along z: white in the middle, gone at the two points. */
export const shard = (() => {
  const at: number[] = [], soft: number[] = [], r = 0.06, long = 0.13;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU, b = ((i + 1) / 4) * TAU;
    for (const z of [long, -long]) {
      at.push(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(b) * r, Math.sin(b) * r, 0, 0, 0, z);
      soft.push(0, 0.45, 0, 0.45, 0.85, 0);
    }
  }
  return softShape(at, soft);
})();
export const dot = new THREE.IcosahedronGeometry(0.5, 2);
/** A stone torn from the ground: a lump cut by a dozen flat breaks, the edges between them worn. */
export const rock = (() => {
  const whole = new THREE.IcosahedronGeometry(1, 3), p = whole.getAttribute('position'), v = new THREE.Vector3();
  const wild = (i: number) => { const n = Math.sin(i * 127.1 + 4.7) * 43758.5453; return n - Math.floor(n); };
  const breaks = Array.from({ length: 13 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 13, a = i * 2.4 + wild(i) * 0.7, r = Math.sqrt(1 - y * y);
    return [new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), 0.33 + wild(i + 40) * 0.17] as const;
  });
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let far = 9, next = 9;
    for (const [n, d] of breaks) {
      const lean = v.dot(n);
      if (lean < 0.05) continue;
      const at = d / lean;
      if (at < far) { next = far; far = at; } else if (at < next) next = at;
    }
    // Close to an edge the two faces melt a little into each other.
    far -= Math.max(0, 0.05 - (next - far)) * 0.35;
    v.multiplyScalar(Math.min(0.62, far));
    p.setXYZ(i, v.x * 1.12, v.y * 0.86, v.z);
  }
  whole.computeVertexNormals();
  return whole;
})();
/** Stone of the effects: grain and chips made on the spot, and fire in its cracks as much as `heat` says. */
export function stoneMaterial(color: string, fire = '#ff7a2e', heat = 0) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.92, flatShading: true });
  const uniforms = { heat: { value: heat }, fire: { value: new THREE.Color(fire) } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStone;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vStone = position * 3.;
      #ifdef USE_INSTANCING
        vStone += vec3(float(gl_InstanceID) * 7.3);
      #endif`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vStone; uniform float heat; uniform vec3 fire;
      float hs3(vec3 p){ return fract(sin(dot(p, vec3(41.3,289.1,97.7)))*4375.85); }
      float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(hs3(i),hs3(i+vec3(1,0,0)),f.x),mix(hs3(i+vec3(0,1,0)),hs3(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(hs3(i+vec3(0,0,1)),hs3(i+vec3(1,0,1)),f.x),mix(hs3(i+vec3(0,1,1)),hs3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float big = n3(vStone*1.7), mid = n3(vStone*5.3), fine = n3(vStone*17.);
        diffuseColor.rgb *= .56 + big*.42 + (mid-.5)*.42 + (fine-.5)*.34;
        // Where two noises meet runs a crack.
        float crack = (1. - smoothstep(.0, .06, abs(n3(vStone*1.15 + mid*.22) - .5))) * smoothstep(.34, .60, n3(vStone*.8 + 9.));
        diffuseColor.rgb *= 1. - crack*.62;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += (fire*2.4*crack + vec3(1.,.8,.45)*pow(crack, 6.)*1.6 + fire*.22*big) * heat;`);
  };
  m.customProgramCacheKey = () => 'effect-stone';
  return Object.assign(m, { heat: uniforms.heat });
}
/** A link of lightning along z, one long: two crossed ribbons, soft at the sides. */
export const bolt = (() => {
  const at: number[] = [], soft: number[] = [], index: number[] = [];
  for (const [x, y] of [[1, 0], [0, 1]] as const) {
    const first = at.length / 3;
    for (const z of [0, 1]) for (const [side, clear, hot] of [[-0.5, 1, 0], [-0.17, 0.12, 0.2], [0.17, 0.12, 0.2], [0.5, 1, 0]] as const) {
      at.push(x * side, y * side, z);
      soft.push(clear, hot);
    }
    for (let i = 0; i < 3; i++) index.push(first + i, first + i + 1, first + i + 4, first + i + 1, first + i + 5, first + i + 4);
  }
  return softShape(at, soft, index);
})();
/** The flash of a blow: long thin rays, none like the other, white where they are born. */
export const star = (() => {
  const at: number[] = [], soft: number[] = [], n = 15;
  const r = (i: number) => (n * 7.13 + i * 0.618) % 1;
  for (let i = 0; i < n; i++) {
    const a = ((i + r(i) * 0.7) / n) * TAU, long = i % 3 ? 0.5 + r(i * 3) * 0.35 : 0.95 + r(i) * 0.3, w = 0.17 + r(i * 5) * 0.1;
    at.push(0, 0, 0, Math.cos(a - w) * 0.26, Math.sin(a - w) * 0.26, 0, Math.cos(a) * long, Math.sin(a) * long, 0);
    at.push(0, 0, 0, Math.cos(a) * long, Math.sin(a) * long, 0, Math.cos(a + w) * 0.26, Math.sin(a + w) * 0.26, 0);
    soft.push(0, 1, 0.12, 0.62, 1, 0, 0, 1, 1, 0, 0.12, 0.62);
  }
  // A round heart that hides where the rays meet.
  for (let i = 0; i < 20; i++) {
    const [ax, ay, bx, by] = [Math.cos((i / 20) * TAU), Math.sin((i / 20) * TAU), Math.cos(((i + 1) / 20) * TAU), Math.sin(((i + 1) / 20) * TAU)];
    const put = (x: number, y: number, r: number, clear: number, hot: number) => (at.push(x * r, y * r, 0.002), soft.push(clear, hot));
    put(0, 0, 0, 0, 1), put(ax, ay, 0.16, 0, 0.95), put(bx, by, 0.16, 0, 0.95);
    put(ax, ay, 0.16, 0, 0.95), put(ax, ay, 0.42, 1, 0.5), put(bx, by, 0.42, 1, 0.5);
    put(ax, ay, 0.16, 0, 0.95), put(bx, by, 0.42, 1, 0.5), put(bx, by, 0.16, 0, 0.95);
  }
  return softShape(at, soft);
})();
export const ease = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;

/** A hollow column standing on the ground, lit from inside. */
export const beam = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0);
export const pillarMaterial = (color: string, light: string) =>
  new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, a: { value: 1 }, color: { value: new THREE.Color(color) }, light: { value: new THREE.Color(light) } },
    vertexShader: 'varying vec2 v; varying vec3 n, e; void main(){ v=uv; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
    fragmentShader: `uniform float t, a; uniform vec3 color, light; varying vec2 v; varying vec3 n, e; ${NOISE}
      void main(){
        float face = abs(dot(normalize(n), normalize(e)));
        // Folded in two, so that the sides meet without a seam.
        float x = abs(v.x*2.-1.);
        float veil = n2(vec2(x*9., v.y*4.-t*5.))*.6 + n2(vec2(x*23., v.y*9.-t*9.))*.4;
        float line = smoothstep(.6,.86, n2(vec2(x*46., v.y*2.5-t*7.)));
        float k = pow(face,1.3)*(.3+.85*veil) + line*face*.5;
        float fade = smoothstep(0.,.03,v.y) * (1.-smoothstep(.4,1.,v.y+(veil-.5)*.3));
        vec3 c = mix(color, light, clamp(pow(face,3.)*.75+line*.6,0.,1.));
        gl_FragColor = vec4(mix(c, vec3(1.), line*face*.45), clamp(a*k*fade,0.,1.));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });

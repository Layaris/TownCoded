import { useEffect, useState } from 'react';
import * as THREE from 'three';

/** Shapes and paints shared by the effects of a duel. */

export type Vec = { x: number; y: number; z: number };
export const TAU = Math.PI * 2;
export const paint = (color: string, opacity = 1, map: THREE.Texture | null = null) =>
  new THREE.MeshBasicMaterial({ color, opacity, map, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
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
    fragmentShader: `uniform float p; uniform vec3 color, light; varying vec2 v;
      void main(){
        float head = p*1.9;
        float tail = smoothstep(head-1.1, head-.05, v.x) * (1.-smoothstep(head, head+.06, v.x));
        float edge = 1.-v.y;
        float a = tail * smoothstep(0.,.25,edge+.12) * (1.-smoothstep(.72,1.,p));
        if(a<.01) discard;
        gl_FragColor = vec4(mix(color, light, smoothstep(.45,1.,edge)), a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
export const flatRing = new THREE.RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2);
export const thinRing = new THREE.RingGeometry(0.93, 1, 48);
export const square = new THREE.PlaneGeometry(1, 1);
export const shard = new THREE.BoxGeometry(0.11, 0.11, 0.11);
export const dot = new THREE.IcosahedronGeometry(0.5, 1);
/** A flat star with long thin points. */
export const star = (() => {
  const s = new THREE.Shape();
  const points = 9;
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * TAU;
    const r = i % 2 ? 0.2 : i % 4 ? 0.62 : 1;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.moveTo(r, 0);
  }
  return new THREE.ShapeGeometry(s);
})();
export const ease = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;

/** A hollow column standing on the ground, lit from inside. */
export const beam = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0);
export const pillarMaterial = (color: string, light: string) =>
  new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, a: { value: 1 }, color: { value: new THREE.Color(color) }, light: { value: new THREE.Color(light) } },
    vertexShader: 'varying vec2 v; varying vec3 n, e; void main(){ v=uv; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
    fragmentShader: `uniform float t, a; uniform vec3 color, light; varying vec2 v; varying vec3 n, e;
      void main(){
        float face = abs(dot(normalize(n), normalize(e)));
        float streak = .55 + .45*sin(v.x*75.4 + sin(v.y*7.-t*9.)*2.2) ;
        float rise = .5 + .5*sin(v.y*26. - t*24.);
        float k = pow(face, 1.4) * (.5 + .5*streak*rise);
        float fade = smoothstep(0.,.04,v.y) * (1.-smoothstep(.45,1.,v.y));
        gl_FragColor = vec4(mix(color, light, pow(face,3.)*.9), a*k*fade);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });

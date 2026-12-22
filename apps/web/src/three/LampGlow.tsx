import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { town } from './townLight';

/**
 * A soft glow around what shines at night, only in high quality. The island is drawn as always, then its picture is copied, reduced to its
 * brightest points, blurred twice and laid on top: nothing is drawn a second time and the edges stay clean. By day it does nothing.
 */
const vertexShader = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });

/** Lays the glow on the picture just drawn. Photos ask for it too. */
export const glow: { paint: ((gl: THREE.WebGLRenderer) => void) | null } = { paint: null };

function makeGlow() {
  const target = () => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const [near, nearSide, wide, wideSide] = [target(), target(), target(), target()];
  const size = new THREE.Vector2(), corner = new THREE.Vector2();
  let picture: THREE.FramebufferTexture | null = null;
  const pick = pass(`
    varying vec2 at; uniform sampler2D from; uniform vec2 texel;
    void main() {
      vec3 sum = vec3(0.);
      for (int x = -1; x <= 1; x += 2) for (int y = -1; y <= 1; y += 2) {
        vec3 c = texture2D(from, at + vec2(float(x), float(y)) * texel).rgb;
        // Only what is lit from inside: very bright, and warm or coloured rather than the white of moon and clouds.
        float top = max(c.r, max(c.g, c.b)), low = min(c.r, min(c.g, c.b));
        sum += c * smoothstep(.84, 1., top) * mix(.25, 1., smoothstep(.06, .3, top - low));
      }
      gl_FragColor = vec4(sum * .25, 1.);
    }`, { from: { value: null }, texel: { value: new THREE.Vector2() } });
  const blur = pass(`
    varying vec2 at; uniform sampler2D from; uniform vec2 along;
    void main() {
      vec3 sum = texture2D(from, at).rgb * .227;
      sum += (texture2D(from, at + along * 1.385).rgb + texture2D(from, at - along * 1.385).rgb) * .316;
      sum += (texture2D(from, at + along * 3.231).rgb + texture2D(from, at - along * 3.231).rgb) * .0703;
      gl_FragColor = vec4(sum, 1.);
    }`, { from: { value: null }, along: { value: new THREE.Vector2() } });
  const lay = pass(`
    varying vec2 at; uniform sampler2D near, wide; uniform float power;
    void main() { gl_FragColor = vec4((texture2D(near, at).rgb * .4 + texture2D(wide, at).rgb * .8) * power, 0.); }
  `, { near: { value: near.texture }, wide: { value: wide.texture }, power: { value: 0 } });
  // Like light on film: it brightens the dark and never burns what is already bright.
  Object.assign(lay, {
    transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const quad = new FullScreenQuad();
  const draw = (gl: THREE.WebGLRenderer, material: THREE.Material, to: THREE.WebGLRenderTarget | null) => {
    quad.material = material;
    gl.setRenderTarget(to);
    quad.render(gl);
  };
  const soften = (gl: THREE.WebGLRenderer, from: THREE.Texture, side: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget) => {
    blur.uniforms.from!.value = from;
    blur.uniforms.along!.value.set(1 / to.width, 0);
    draw(gl, blur, side);
    blur.uniforms.from!.value = side.texture;
    blur.uniforms.along!.value.set(0, 1 / to.height);
    draw(gl, blur, to);
  };
  return {
    paint(gl: THREE.WebGLRenderer) {
      const power = town.townDusk.value;
      if (power < .02) return;
      gl.getDrawingBufferSize(size);
      if (!picture || picture.image.width !== size.x || picture.image.height !== size.y) {
        picture?.dispose();
        picture = new THREE.FramebufferTexture(size.x, size.y);
        picture.minFilter = picture.magFilter = THREE.LinearFilter;
        for (const [target, part] of [[near, 4], [nearSide, 4], [wide, 12], [wideSide, 12]] as const) {
          target.setSize(Math.max(1, Math.round(size.x / part)), Math.max(1, Math.round(size.y / part)));
        }
      }
      const { autoClear } = gl;
      gl.autoClear = false;
      gl.copyFramebufferToTexture(picture, corner);
      pick.uniforms.from!.value = picture;
      pick.uniforms.texel!.value.set(1 / size.x, 1 / size.y);
      draw(gl, pick, near);
      soften(gl, near.texture, nearSide, near);
      soften(gl, near.texture, wideSide, wide);
      lay.uniforms.power!.value = power;
      draw(gl, lay, null);
      gl.autoClear = autoClear;
    },
    dispose() {
      picture?.dispose();
      for (const thing of [near, nearSide, wide, wideSide, pick, blur, lay, quad]) thing.dispose();
    },
  };
}

export function LampGlow() {
  const gl = useThree((s) => s.gl);
  const own = useMemo(makeGlow, []);
  useEffect(() => {
    glow.paint = own.paint;
    // The count of a frame is the sum of all its passes.
    gl.info.autoReset = false;
    return () => { glow.paint = null; gl.info.autoReset = true; own.dispose(); };
  }, [gl, own]);
  // A positive order means that this draws the frame, in place of the Canvas.
  useFrame(({ scene, camera }) => {
    gl.info.reset();
    gl.render(scene, camera);
    own.paint(gl);
  }, 1);
  return null;
}

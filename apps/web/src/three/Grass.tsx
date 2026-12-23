import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PlotView, RingTheme, SeasonTheme } from '@towncoded/shared';
import { LAWN_SPAN } from './FieldPaint';
import { grassMask } from './grassMask';
import { ISLAND_R } from './layout';
import { LAWN_TINT } from './lawn';
import { noiseTexture, townLight } from './townLight';
import { seeded } from './voxel';
import { walkers } from './walkers';

/**
 * Grass that moves in the wind: one instanced mesh, one draw call. The tufts are a square carpet that goes along with
 * the camera; each one jumps from one side to the other when it is left behind, so there is always grass where one looks.
 * From far away the same tufts spread over the whole island, wider and taller.
 */
const BLADES = 6;
/** How many of them have a joint. */
const BENT = 3;
const NEAR_CELL = .2;
const PUSHERS = 4;

const COLORS: Record<SeasonTheme, { root: string; tip: string; dry: string }> = {
  sakura: { root: '#7fae63', tip: '#b9dd7e', dry: '#d9e39a' },
  matsuri: { root: '#6ba552', tip: '#a3d768', dry: '#cfe07c' },
  momiji: { root: '#b0a35c', tip: '#e0c878', dry: '#e2a05e' },
  yuki: { root: '#b9c9cc', tip: '#eef4f4', dry: '#c9bf9d' },
};

function tuft(): THREE.BufferGeometry {
  const random = seeded('tuft');
  const position: number[] = [], bend: number[] = [], index: number[] = [], far: number[] = [];
  for (let i = 0; i < BLADES; i++) {
    const turn = (i / BLADES) * Math.PI * 2 + random();
    const x = Math.cos(turn) * .05 * (.4 + random() * 1.5), z = Math.sin(turn) * .05 * (.4 + random() * 1.5);
    const face = turn + Math.PI / 2 + (random() - .5), wide = .0095 + random() * .006, tall = .55 + random() * .45;
    const out = .12 + random() * .22;
    const cx = Math.cos(face) * wide, cz = Math.sin(face) * wide;
    const k = position.length / 3;
    const at = (h: number, lean: number, w: number) => {
      position.push(x + Math.cos(turn) * lean + cx * w, h * tall, z + Math.sin(turn) * lean + cz * w);
      bend.push(h);
    };
    at(0, 0, 1); at(0, 0, -1); at(.55, out * .32, .78); at(.55, out * .32, -.78); at(1, out, 0);
    // Some of the blades bend, the others are one triangle; from far away three triangles are a tuft.
    if (i >= BENT) index.push(k, k + 1, k + 4); else index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3, k + 2, k + 3, k + 4);
    if (i < 3) far.push(k, k + 1, k + 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(position.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  geometry.setAttribute('bend', new THREE.Float32BufferAttribute(bend, 1));
  geometry.setIndex([...index, ...far]);
  return geometry;
}

/** Corners of the full tuft; the ones for the distance come after. */
const FULL = BENT * 9 + (BLADES - BENT) * 3;
const looking = new THREE.Vector3();

export function Grass({ seed, season, plots, works, rings, themes, paint, lite, still }: {
  seed: string; season: SeasonTheme; plots: PlotView[]; works: readonly string[]; rings: number; themes?: (RingTheme | null)[];
  /** The washes of colour of the lawn (FieldPaint.ts): the roots take them, so the grass grows out of the ground it stands on. */
  paint: THREE.Texture; lite: boolean; still: boolean;
}) {
  const themeKey = themes?.join(), workKey = works.join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const field = useMemo(() => grassMask(seed, plots, works, rings, themes), [seed, plots, workKey, rings, themeKey]);
  useEffect(() => () => field.mask.dispose(), [field]);
  return <Blades field={field} season={season} paint={paint} lite={lite} still={still} />;
}

/** Where grass grows on a stage of its own (taiko, archery): lawn as far as `reach`, then `cut` rubs out what has to stay bare. */
export function stageMask(reach: number, cut: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas'), size = canvas.width = canvas.height = 512, ctx = canvas.getContext('2d')!;
  ctx.fillRect(0, 0, size, size);
  ctx.scale(size / (2 * reach), size / (2 * reach));
  ctx.translate(reach, reach);
  ctx.fillStyle = '#ffff00';
  ctx.beginPath();
  ctx.arc(0, 0, reach - .2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ctx.strokeStyle = '#000';
  cut(ctx);
  return { mask: new THREE.CanvasTexture(canvas), reach };
}
let white: THREE.DataTexture | undefined;

/** The blades alone. A stage gives its own `field` and the green of its lawn; without `paint` the lawn has no washes. */
export function Blades({ field, season, paint, lite, still, green }: {
  field: { mask: THREE.Texture; reach: number }; season: SeasonTheme; paint?: THREE.Texture; lite: boolean; still: boolean; green?: string;
}) {
  const side = lite ? 54 : 94;
  const model = useMemo(() => {
    const random = seeded('grass');
    const blade = tuft();
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex(blade.index);
    for (const [name, attribute] of Object.entries(blade.attributes)) geometry.setAttribute(name, attribute);
    const spots = new Float32Array(side * side * 4);
    for (let i = 0; i < side * side; i++) spots.set([i % side + random(), Math.floor(i / side) + random(), random(), random()], i * 4);
    geometry.setAttribute('spot', new THREE.InstancedBufferAttribute(spots, 4));
    geometry.instanceCount = side * side;
    const uniforms = {
      grassMask: { value: null as THREE.Texture | null }, grassReach: { value: 20 }, grassPaint: { value: null as THREE.Texture | null },
      grassCell: { value: NEAR_CELL }, grassFocus: { value: new THREE.Vector2() }, grassClock: { value: 0 }, grassGrown: { value: 0 },
      grassSize: { value: new THREE.Vector2(1, 1) }, grassShore: { value: 0 }, grassThick: { value: 1 }, townNoise: { value: noiseTexture() },
      grassRoot: { value: new THREE.Color() }, grassTip: { value: new THREE.Color() }, grassDry: { value: new THREE.Color() },
      grassPush: { value: Array.from({ length: PUSHERS }, () => new THREE.Vector3(0, 0, 0)) },
    };
    const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = `
        attribute float bend; attribute vec4 spot; varying vec3 vGrass;
        uniform sampler2D grassMask, grassPaint, townNoise; uniform float grassReach, grassCell, grassClock, grassGrown, grassThick, grassShore;
        uniform vec2 grassFocus, grassSize; uniform vec3 grassRoot, grassTip, grassDry; uniform vec3 grassPush[${PUSHERS}];
        ${LAWN_TINT}
      ` + shader.vertexShader.replace('#include <begin_vertex>', `
        float wide = grassCell * ${side.toFixed(1)};
        vec2 at = spot.xy * grassCell;
        at += wide * floor((grassFocus - at) / wide + .5);
        vec4 ground = texture2D(grassMask, vec2(.5 + at.x / (2. * grassReach), .5 - at.y / (2. * grassReach)));
        vec2 away = abs(at - grassFocus) / wide;
        float rim = 1. - smoothstep(.36, .5, max(away.x, away.y));
        vec3 patches = texture2D(townNoise, at * .11).rgb;
        float grows = step(spot.z, ground.r * grassThick * (.45 + 1.1 * patches.g)) * step(.12, ground.r) * rim * grassGrown;
        float tall = grassSize.y * (.10 + .15 * spot.w + .13 * smoothstep(.45, .75, patches.r)) * mix(.42, 1., ground.g) * grows;
        float turn = spot.w * 6.283;
        vec3 blade = position;
        blade.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * blade.xz * grassSize.x * grows * (.8 + .5 * spot.z);
        blade.y *= tall;
        // Gusts cross the island; every tuft also trembles on its own.
        float gust = sin(grassClock * 1.1 - at.x * .33 - at.y * .21) * .5 + .5;
        float sway = bend * bend * tall * (.16 + .5 * gust * gust + .12 * sin(grassClock * 3.7 + turn * 3.));
        blade.xz += vec2(.86, .5) * sway;
        for (int i = 0; i < ${PUSHERS}; i++) {
          vec2 off = at - grassPush[i].xy;
          float near = grassPush[i].z * (1. - smoothstep(.12, .62, length(off)));
          blade.xz += normalize(off + .001) * near * bend * .2;
          blade.y *= 1. - near * .55 * bend;
        }
        float shoal = length(at) > grassShore ? -.06 : 0.;
        vec3 transformed = vec3(at.x, shoal, at.y) + blade;
        vec3 soil = grassRoot * texture2D(grassPaint, vec2(.5 + at.x / ${LAWN_SPAN.toFixed(1)}, .5 - at.y / ${LAWN_SPAN.toFixed(1)})).rgb * lawnTint(at);
        vec3 top = mix(grassTip, grassDry, smoothstep(.78, 1., spot.w) * .6) * mix(vec3(1.), soil / max(grassRoot, vec3(.05)), .5);
        vGrass = mix(soil * .62, top, smoothstep(.0, 1., bend) * .80);
      `);
      shader.fragmentShader = 'varying vec3 vGrass;\n' + shader.fragmentShader
        .replace('#include <color_fragment>', 'diffuseColor.rgb = vGrass;')
        // Lit like the ground, or half of the blades would be dark.
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);');
      townLight(shader, true);
    };
    material.customProgramCacheKey = () => `grass-${side}`;
    return { geometry, material, uniforms, near: null as boolean | null };
  }, [side]);
  useEffect(() => () => { model.geometry.dispose(); model.material.dispose(); }, [model]);
  useEffect(() => {
    const u = model.uniforms, look = COLORS[season];
    u.grassMask.value = field.mask;
    u.grassReach.value = field.reach;
    if (!paint && !white) {
      white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
      white.needsUpdate = true;
    }
    u.grassPaint.value = paint ?? white!;
    // Outside the coast of the island the rings lie a little lower; a stage is flat.
    u.grassShore.value = green ? 1e4 : ISLAND_R + .8;
    u.grassRoot.value.set(green ?? look.root);
    u.grassTip.value.set(look.tip);
    u.grassDry.value.set(look.dry);
    u.grassThick.value = season === 'yuki' ? .2 : 1;
  }, [model, field, paint, season, green]);
  useFrame(({ camera }, dt) => {
    const u = model.uniforms;
    if (!still) u.grassClock.value = (u.grassClock.value + Math.min(dt, .1)) % 628.3;
    camera.getWorldDirection(looking);
    const away = looking.y < -.05 ? camera.position.y / -looking.y : 60;
    const near = camera.position.y < 14 && camera.position.length() < (model.near ? 34 : 31) + field.reach - ISLAND_R;
    if (near !== model.near) {
      // Sinks, changes place, grows again.
      u.grassGrown.value = still || model.near === null ? 0 : Math.max(0, u.grassGrown.value - dt * 5);
      if (u.grassGrown.value === 0) {
        model.near = near;
        u.grassCell.value = near ? (lite ? NEAR_CELL * 1.45 : NEAR_CELL) : (field.reach * 2 + 2) / side / .74;
        model.geometry.setDrawRange(near ? 0 : FULL, near ? FULL : 9);
        if (near) u.grassSize.value.set(1, 1); else u.grassSize.value.set(lite ? 3.4 : 2.7, lite ? 1.9 : 1.6);
      }
    } else u.grassGrown.value = still ? 1 : Math.min(1, u.grassGrown.value + dt * 3);
    if (model.near) {
      const flat = Math.hypot(looking.x, looking.z) || 1;
      const ahead = Math.min(away * flat, u.grassCell.value * side * .36);
      u.grassFocus.value.set(camera.position.x + looking.x / flat * ahead, camera.position.z + looking.z / flat * ahead);
    } else u.grassFocus.value.set(0, 0);
    let i = 0;
    for (const w of walkers.values()) {
      if (i === PUSHERS) break;
      u.grassPush.value[i++]!.set(w.x, w.z, w.cloud ? 0 : THREE.MathUtils.clamp(1 - w.y * 2, 0, 1));
    }
    for (; i < PUSHERS; i++) u.grassPush.value[i]!.z = 0;
  });
  return <mesh name="Erba" geometry={model.geometry} material={model.material} frustumCulled={false} receiveShadow raycast={() => {}} dispose={null} />;
}

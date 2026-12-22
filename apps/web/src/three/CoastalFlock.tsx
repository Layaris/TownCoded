import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Color, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, LatheGeometry, MeshStandardMaterial, Object3D, SphereGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useReducedMotion } from './useReducedMotion';

const BIRDS = 5;
const WHITE = new Color('#fffaf0'), GREY = new Color('#9fb0c2'), INK = new Color('#39414f'), BEAK = new Color('#f2a035');

/** Colours each point by where it is; `span` says how far along the wing it is, for the beat. */
function dye(geometry: BufferGeometry, tone: (x: number, y: number, z: number) => Color, wing = false) {
  const at = geometry.getAttribute('position'), color: number[] = [], span: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    color.push(...tone(x, y, z).toArray());
    span.push(wing ? Math.max(0, Math.abs(x) - .06) : 0);
  }
  geometry.deleteAttribute('uv');
  geometry.setAttribute('color', new Float32BufferAttribute(color, 3));
  geometry.setAttribute('span', new Float32BufferAttribute(span, 1));
  return geometry.index ? geometry.toNonIndexed() : geometry;
}

/** One wing: a long blade that sweeps back to a point, thick in front and thin behind, black at the tip. */
function wing(side: number) {
  // Along the wing: how far out, leading edge, trailing edge.
  const ribs = [[0, .13, -.11], [.14, .15, -.1], [.3, .165, -.07], [.44, .13, -.055], [.58, .06, -.06], [.7, -.03, -.085], [.79, -.125, -.135]] as const;
  const at: number[] = [], index: number[] = [];
  ribs.forEach(([out, front, back], n) => {
    const thick = .022 * (1 - n / 7), x = side * (.03 + out), mid = front * .6 + back * .4;
    at.push(x, 0, front, x, thick, mid, x, 0, back, x, -thick * .5, mid);
    if (!n) return;
    for (let k = 0; k < 4; k++) {
      const a = (n - 1) * 4 + k, b = (n - 1) * 4 + (k + 1) % 4;
      index.push(...(side > 0 ? [a, b, a + 4, b, b + 4, a + 4] : [a, a + 4, b, b, a + 4, b + 4]));
    }
  });
  const blade = new BufferGeometry();
  blade.setAttribute('position', new Float32BufferAttribute(at, 3));
  blade.setIndex(index); blade.computeVertexNormals();
  return dye(blade, (x, y) => (Math.abs(x) > .62 ? INK : y < -.001 ? WHITE : GREY), true);
}

function gull() {
  // The body from the tail to the forehead, turned round and laid down along z.
  const body = new LatheGeometry([[.004, -.3], [.03, -.24], [.062, -.12], [.078, 0], [.07, .1], [.05, .17], [.052, .2], [.055, .235], [.04, .275], [.012, .297], [0, .3]].map(([r, h]) => new Vector2(r, h)), 10).rotateX(Math.PI / 2);
  const beak = new LatheGeometry([[.017, 0], [.012, .04], [0, .075]].map(([r, h]) => new Vector2(r, h)), 6).rotateX(Math.PI / 2).translate(0, -.006, .285);
  const eyes = [-1, 1].map((side) => new SphereGeometry(.011, 5, 4).translate(side * .043, .017, .247));
  const tail = new BufferGeometry();
  tail.setAttribute('position', new Float32BufferAttribute([0, .02, -.2, -.085, .004, -.4, 0, .008, -.43, 0, .02, -.2, 0, .008, -.43, .085, .004, -.4, 0, .012, -.2, 0, 0, -.43, -.085, -.004, -.4, 0, .012, -.2, .085, -.004, -.4, 0, 0, -.43], 3));
  tail.computeVertexNormals();
  return mergeGeometries([dye(body, (x, y, z) => (y > .03 && z < .12 ? GREY : WHITE)), dye(beak, () => BEAK), ...eyes.map((eye) => dye(eye, () => INK)), dye(tail, () => WHITE), wing(-1), wing(1)])!;
}

/** Feathers whose wings beat from the shoulder, the hand of the wing a little later than the arm. */
function feathers() {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: .8 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float span; attribute vec2 beat;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float arm = min(span, .34), hand = span - arm;
        transformed.y += sin(beat.x) * arm + sin(beat.x + beat.y) * hand;
        transformed.x -= sign(position.x) * ((1. - cos(beat.x)) * arm + (1. - cos(beat.x + beat.y)) * hand);`);
  };
  return material;
}

// Five gulls that glide and beat their wings now and then: one draw call.
export function CoastalFlock({ reach }: { reach: number }) {
  const flock = useRef<InstancedMesh>(null);
  const reduced = useReducedMotion();
  const { part, shape, matter, beat } = useMemo(() => {
    const shape = gull(), beat = new InstancedBufferAttribute(new Float32Array(BIRDS * 2), 2);
    shape.setAttribute('beat', beat);
    return { part: new Object3D(), shape, matter: feathers(), beat };
  }, []);
  useFrame(({ clock }) => {
    if (!flock.current) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < BIRDS; i++) {
      const angle = t * .117 + i * .125 + (i % 2) * .05;
      const swing = i * 4 + t * .24, radius = reach + 1 + 2 * Math.sin(swing);
      const rise = t * .82 + i, y = 4.5 + i * .45 + .7 * Math.sin(rise);
      part.position.set(radius * Math.cos(angle), y, radius * Math.sin(angle));
      // It flies along the circle: nose where it goes, wing down towards the inside of the turn.
      part.rotation.set(-.12 * Math.cos(rise), -angle - .12 * Math.cos(swing), .28 + .16 * Math.cos(swing), 'YXZ');
      part.scale.setScalar(.92 + (i % 3) * .08);
      part.updateMatrix();
      flock.current.setMatrixAt(i, part.matrix);
      const effort = Math.max(0, Math.sin(t * 1.2 + i));
      const phase = t * 7 + i;
      beat.setXY(i, .2 + Math.sin(phase) * effort * .65, -.24 + Math.sin(phase - 1.1) * effort * .5);
    }
    flock.current.instanceMatrix.needsUpdate = true;
    beat.needsUpdate = true;
  });
  return reduced ? null : <instancedMesh ref={flock} args={[shape, matter, BIRDS]} frustumCulled={false} raycast={() => {}} />;
}

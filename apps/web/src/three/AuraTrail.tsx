import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Color, Float32BufferAttribute, ShaderMaterial, Vector3, type Group } from 'three';
import { ITEM_BY_ID } from '@towncoded/shared';

const effects: Record<string, { kind: number; count: number; size: number }> = {
  aura_petals: { kind: 0, count: 10, size: .15 },
  aura_fireflies: { kind: 1, count: 13, size: .13 },
  aura_kitsunebi: { kind: 2, count: 5, size: .29 },
  aura_golden: { kind: 3, count: 14, size: .15 },
  aura_thunder: { kind: 4, count: 7, size: .26 },
  trail_leaves: { kind: 5, count: 9, size: .17 },
  trail_sparkles: { kind: 6, count: 14, size: .13 },
  trail_ink: { kind: 7, count: 8, size: .28 },
  trail_stardust: { kind: 8, count: 17, size: .14 },
};
const vertexShader = `
  uniform float time, kind, size, viewport, preview;
  varying float seed, strength;
  void main() {
    seed = position.x;
    float pace = kind == 4. ? 1.3 : (kind == 2. ? .62 : .38);
    float a = position.x * 39.3 + time * pace;
    vec3 p;
    if (kind < 5.) {
      float r = .64 + position.y * .27 + sin(a + position.y * 7.) * .08;
      p = vec3(cos(a) * r, .22 + position.y * 1.37 + sin(a * 1.6) * .18, sin(a) * r);
      if (kind == 3.) p.y = .17 + position.y * .40 + max(0., sin(a)) * .16;
      strength = .59 + .41 * sin(a * 3. + position.z * 42.);
      p.x *= 1. + preview * .37;
    } else {
      float t = fract(position.y + time * .75);
      p = vec3(sin(a) * (.20 + t * .30), .08 + position.z * .36 * (1. - t * .46), -.31 - 1.49 * t);
      strength = (1. - t) * (.80 + .20 * sin(a * 3.));
      p += preview * vec3(.63 + t * .24, .08, .19);
    }
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(size * (1. + .44 * preview) * viewport / max(1., -mv.z * 1.75), 2., 52.);
  }
`;
const fragmentShader = `
  uniform float time, kind;
  uniform vec3 tint;
  varying float seed, strength;
  float soft(float v, float width) { return 1. - smoothstep(width, width + .09, v); }
  float segment(vec2 p, vec2 a, vec2 b) {
    vec2 v = b-a; return length(p - (a+v*clamp(dot(p-a,v)/dot(v,v),0.,1.)));
  }
  void main() {
    vec2 p = (gl_PointCoord - .5) * 2.;
    float angle = (seed-.5)*3.45 + sin(time*.5 + seed*21.)*.45;
    vec2 q = mat2(cos(angle), -sin(angle), sin(angle), cos(angle))*p;
    float r = length(p), mask = 0., light = .36;
    if (kind == 0.) {
      mask = soft(length(vec2(q.x*1.68, q.y*1.12)), .76) *
        smoothstep(.075,.17,length(q-vec2(.01,-.62)));
      light = .18 + .62*soft(abs(q.x + q.y*.12), .065);
    } else if (kind == 1.) {
      mask = max(.45*soft(r,.62),soft(r,.27));light = soft(r,.27);
    } else if (kind == 2.) {
      float bend = q.x + sin(q.y*3. + time*2.)*.19;
      mask = soft(length(vec2(bend*1.58,q.y*1.05))+.35*max(-q.y,0.), .73);
      light = soft(length(vec2(bend*2.1,(q.y-.18)*2.25)),.69);
    } else if (kind == 3. || kind == 6. || kind == 8.) {
      float stretch = kind == 3. ? .76 : 1.;
      vec2 s = abs(vec2(q.x, q.y*stretch));
      float star = soft(min(s.x*.72+s.y*4.,s.x*4.+s.y*.72), .56);
      mask = max(star,.28*soft(r,.55));light = .58+.42*soft(r,.22);
    } else if (kind == 4.) {
      float d = min(segment(q,vec2(.36,-.81),vec2(-.16,-.08)),
        min(segment(q,vec2(-.16,-.08),vec2(.28,-.17)),segment(q,vec2(.28,-.17),vec2(-.37,.81))));
      mask = max(.36*soft(d,.18),soft(d,.075));
      light = soft(d,.065);
    } else if (kind == 5.) {
      vec2 l = abs(q);
      mask = soft(l.y*1.19+l.x*(1.38+.38*sin(q.y*15.)),.86);
      light = .24 + .30*soft(l.x,.085);
    } else {
      float fibres = sin(q.x*38.+q.y*8.+seed*33.)*.09;
      mask = soft(length(vec2((q.x-q.y*.3)*1.56,q.y*.94))+fibres,.66);
      light = .13;
    }
    float alpha = mask * (.35 + .65 * strength);
    if (alpha < .025) discard;
    gl_FragColor = vec4(mix(tint,vec3(1.,.93,.79),light*.63),alpha);
    #include <colorspace_fragment>
  }
`;

function Motif({ id, still, preview }: { id: string; still: boolean; preview: boolean }) {
  const { geometry, material } = useMemo(() => {
    const effect = effects[id]!;
    const geometry = new BufferGeometry();
    const vertices = Array.from({ length: effect.count }, (_, i) => [
      (i + .5) / effect.count, ((i * 71 + 13) % 113) / 113, ((i * 43 + 31) % 107) / 107,
    ]).flat();
    geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
    const material = new ShaderMaterial({
      uniforms: {
        time: { value: 1.16 }, viewport: { value: 500 }, kind: { value: effect.kind },
        size: { value: effect.size }, preview: { value: preview ? 1 : 0 }, tint: { value: new Color(ITEM_BY_ID.get(id)?.color ?? '#ffffff') },
      },
      vertexShader, fragmentShader, transparent: true, depthWrite: false,
    });
    return { geometry, material };
  }, [id, preview]);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useFrame(({ clock, size, gl }) => {
    if (!still) material.uniforms.time!.value = clock.elapsedTime;
    material.uniforms.viewport!.value = size.height * gl.getPixelRatio();
  });
  return <points name={id} geometry={geometry} material={material} frustumCulled={false} />;
}

function SkyDragon({ still, preview }: { still: boolean; preview: boolean }) {
  const body = useRef<Group>(null);
  const targets = useMemo(() => Array.from({ length: 9 }, () => new Vector3()), []);
  useFrame(({ clock }) => {
    const t = still ? .9 : clock.elapsedTime * 3.0;
    body.current?.children.forEach((part, i) => {
      const behind = .45 + i * .128;
      part.position.copy(targets[i]!.set(
        Math.sin(t - i * .48) * .21 + (preview ? .69 + i * .028 : 0),
        .35 + Math.cos(t - i * .57) * .11 + (preview ? .12 : 0),
        -behind,
      ));
      part.rotation.y = Math.cos(t - i * .48) * .45;
    });
  });
  return (
    <group ref={body}>
      <group>
        <mesh scale={[.15, .12, .17]}>
          <sphereGeometry args={[1, 9, 6]} />
          <meshBasicMaterial color="#7ad5ea" />
        </mesh>
        <mesh position={[0, -.025, .116]} scale={[.113, .062, .084]}>
          <sphereGeometry args={[1, 8, 5]} />
          <meshBasicMaterial color="#a9e5e6" />
        </mesh>
        {[-1, 1].map((side) => (
          <group key={side} position={[side * .105, .045, .044]}>
            <mesh position={[0, .09, -.08]} rotation-z={side * -.24}>
              <coneGeometry args={[.043, .19, 5]} />
              <meshBasicMaterial color="#f0d490" />
            </mesh>
            <mesh position={[side * .012, 0, .066]}>
              <sphereGeometry args={[.023, 7, 5]} />
              <meshBasicMaterial color="#243c60" />
            </mesh>
          </group>
        ))}
      </group>
      {Array.from({ length: 8 }, (_, i) => {
        const r = .102 - i * .008;
        return (
          <mesh key={i} scale={[r, r * .75, .12 - i * .0035]}>
            <sphereGeometry args={[1, 7, 5]} />
            <meshBasicMaterial color={i % 2 ? '#5daacd' : '#82c9e4'} />
          </mesh>
        );
      })}
    </group>
  );
}

export function AuraTrail({ aura, trail, walking, preview = false }: {
  aura?: string | null; trail?: string | null; walking: RefObject<boolean>; preview?: boolean;
}) {
  const trailGroup = useRef<Group>(null);
  const still = preview || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  useFrame(() => {
    if (trailGroup.current) trailGroup.current.visible = preview || Boolean(walking.current);
  });
  return (
    <>
      {aura && effects[aura] && <Motif id={aura} still={still} preview={preview} />}
      {aura === 'aura_golden' && (
        <mesh position={[0, .045, 0]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[.61, .635, 44]} />
          <meshBasicMaterial color="#edc574" transparent opacity={.69} depthWrite={false} />
        </mesh>
      )}
      {trail && (effects[trail] || trail === 'trail_dragon') && (
        <group name={trail} ref={trailGroup} visible={preview}>
          {trail === 'trail_dragon' ? <SkyDragon still={still} preview={preview} /> : <Motif id={trail} still={still} preview={preview} />}
        </group>
      )}
    </>
  );
}

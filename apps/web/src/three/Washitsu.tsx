import { useMemo } from 'react';
import { graphicAsset } from './graphics';
import { HomeModel } from './HomeModel';
import { WindowLight } from './WindowLight';

const shadowVertex = `
  varying vec2 local;
  void main() {
    local = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const shadowFragment = `
  uniform float halfWidth;
  varying vec2 local;
  void main() {
    vec2 outside = max(abs(local) - vec2(halfWidth, 1.78), 0.);
    float edge = length(outside);
    float alpha = .22 * exp(-edge * edge * 11.) + .12 * exp(-edge * edge * 170.);
    gl_FragColor = vec4(.11,.11,.095,alpha);
    #include <colorspace_fragment>
  }`;

/** One model for each width (2-5 columns of furniture), and for each one with the shelf of the fish tank (`scripts/homes/rooms.py`). */
export const washitsuUrl = (cols: number, hasFish: boolean) => graphicAsset(`interni/washitsu-${Math.min(5, Math.max(2, cols))}${hasFish ? 'f' : ''}`)!;

/** The main room of a home. The floor is y=0; walls, alcove and entrance are solid where `homePlan.ts` says. */
export function Washitsu({ cols, color, hasFish, night }: { cols: number; color: string; hasFish: boolean; night: boolean }) {
  const width = cols * 1.4 + 1;
  const shadowUniforms = useMemo(() => ({ halfWidth: { value: width / 2 } }), [width]);
  // The window of `washitsu()` in scripts/homes/rooms.py.
  const span = Math.min(hasFish ? width - 1.96 : width * .6, 3), middle = hasFish ? width / 2 + .02 - span / 2 - .22 : width * .1;
  return (
    <group name="Washitsu">
      <mesh position={[-0.072, -0.183, 0.134]} rotation-x={-Math.PI / 2} raycast={() => {}}>
        <planeGeometry args={[width + 1.8, 5.4]} />
        <shaderMaterial
          vertexShader={shadowVertex}
          fragmentShader={shadowFragment}
          uniforms={shadowUniforms}
          transparent
          depthWrite={false}
        />
      </mesh>
      {night && <pointLight position={[-width / 2 + 0.62, 0.64, 1.58]} color="#ffbf76" intensity={3.3} distance={3} decay={2} />}
      <HomeModel url={washitsuUrl(cols, hasFish)} color={color} night={night} />
      <WindowLight from={middle - span / 2} to={middle + span / 2} low={.78} high={1.62} night={night} />
    </group>
  );
}

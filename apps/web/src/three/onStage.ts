import { Frustum, Matrix4, Sphere, type Object3D } from 'three';
import type { RootState } from '@react-three/fiber';

const bounds = new Sphere();
const projection = new Matrix4();
const views = new WeakMap<RootState['camera'], { frame: number; frustum: Frustum }>();

/** Test a generous world-space sphere against the previous rendered frame.
 * Only use this for cosmetics. Movement targets, messages and timers must always advance. */
export function onStage({ gl, camera }: RootState, object: Object3D, radius: number): boolean {
  let view = views.get(camera);
  if (!view) {
    view = { frame: -1, frustum: new Frustum() };
    views.set(camera, view);
  }
  const frame = gl.info.render.frame;
  if (frame === 0) return true;
  if (view.frame !== frame) {
    view.frame = frame;
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    view.frustum.setFromProjectionMatrix(projection);
  }
  bounds.center.setFromMatrixPosition(object.matrixWorld);
  bounds.radius = radius;
  return view.frustum.intersectsSphere(bounds);
}

import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export class Craft {
  parts: T.BufferGeometry[] = [];
  add(g: T.BufferGeometry, color: string, x: number, y: number, z: number, angle = 0, tilt = 0) {
    const c = new T.Color(color);
    const n = g.getAttribute('position').count;
    const rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
    g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    this.parts.push(g.rotateZ(tilt).rotateY(angle).translate(x, y, z));
  }
  beam(c: string, x: number, y: number, z: number, w: number, h: number, d: number, angle = 0, tilt = 0) {
    this.add(new T.BoxGeometry(w, h, d), c, x, y, z, angle, tilt);
  }
  bead(c: string, x: number, y: number, z: number, w: number, h = w, d = w, tilt = 0) {
    this.add(new T.SphereGeometry(1, 9, 6).scale(w, h, d), c, x, y, z, 0, tilt);
  }
  post(c: string, x: number, y: number, z: number, r: number, h: number, base = r) {
    this.add(new T.CylinderGeometry(r, base, h, 10), c, x, y, z);
  }
  finish() {
    const result = mergeGeometries(this.parts);
    this.parts.forEach((p) => p.dispose());
    return result;
  }
}

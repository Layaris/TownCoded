import { BufferGeometry, Color, Float32BufferAttribute, Vector3, type Vector3Tuple } from 'three';

const axis = new Vector3(0, 1, 0);
const sideAxis = new Vector3(1, 0, 0);
const alternateAxis = new Vector3(0, 0, 1);
const turn = Math.PI * 2;

type Point = Vector3Tuple;
type Size = [width: number, thickness: number];
type SweepPoint = { at: Point; size: Size; color: Color; alpha: number };

/** A small indexed mesh builder for swept ribbons, solid ornaments and inlaid rings. */
export class SpiritEffectMesh {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly alpha: number[] = [];
  private readonly indices: number[] = [];

  private vertex(p: Point, color: Color, alpha: number) {
    const i = this.positions.length / 3;
    this.positions.push(...p);
    this.colors.push(color.r, color.g, color.b);
    this.alpha.push(alpha);
    return i;
  }

  triangle(a: Point, b: Point, c: Point, color: Color, alpha = 1) {
    this.indices.push(this.vertex(a, color, alpha), this.vertex(b, color, alpha), this.vertex(c, color, alpha));
  }

  sweep(samples: SweepPoint[], sides = 6, planeNormal = axis) {
    const centers = samples.map(({ at }) => new Vector3(...at));
    const start = this.positions.length / 3;
    for (let i = 0; i < samples.length; i++) {
      const center = centers[i]!;
      const sample = samples[i]!;
      const tangent = centers[Math.min(i + 1, samples.length - 1)]!.clone()
        .sub(centers[Math.max(0, i - 1)]!).normalize();
      const normal = Math.abs(tangent.dot(planeNormal)) > .97 ? (Math.abs(tangent.z) > .9 ? sideAxis : alternateAxis) : planeNormal;
      const side = new Vector3().crossVectors(tangent, normal).normalize();
      const depth = new Vector3().crossVectors(tangent, side).normalize();
      for (let j = 0; j < sides; j++) {
        const angle = turn * j / sides;
        const p = center.clone().addScaledVector(side, Math.cos(angle) * sample.size[0])
          .addScaledVector(depth, Math.sin(angle) * sample.size[1]);
        this.vertex(p.toArray(), sample.color, sample.alpha);
        if (i > 0) {
          const a = start + (i - 1) * sides + j;
          const b = start + (i - 1) * sides + (j + 1) % sides;
          this.indices.push(a, b, a + sides, b, b + sides, a + sides);
        }
      }
    }
  }

  sample(steps: number, curve: (t: number) => SweepPoint, sides = 6, normal = axis) {
    this.sweep(Array.from({ length: steps + 1 }, (_, i) => curve(i / steps)), sides, normal);
  }

  arc(radius: number, y: number, start: number, span: number, width: number, color: Color, alpha = 1) {
    this.sample(Math.max(5, Math.ceil(span * 10)), (t) => ({
      at: radial(start + t * span, radius, y),
      size: [width, Math.min(.012, width * .66)], color, alpha,
    }), 4);
  }

  jewel(center: Point, size: Point, color: Color, angle = 0, alpha = 1) {
    const [x, y, z] = center;
    const [w, h, d] = size;
    const top: Point = [x, y + h, z];
    const down: Point = [x, y - h * .77, z];
    const rim = Array.from({ length: 4 }, (_, i): Point => [
      x + Math.cos(angle + i * turn / 4) * w, y + h * .11, z + Math.sin(angle + i * turn / 4) * d,
    ]);
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i]!;
      const b = rim[(i + 1) % 4]!;
      this.triangle(top, b, a, color.clone().multiplyScalar(i % 3 === 0 ? .67 : 1.18), alpha);
      this.triangle(down, a, b, color.clone().multiplyScalar(i % 2 ? .6 : .88), alpha);
    }
  }

  build() {
    const mesh = new BufferGeometry();
    mesh.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    mesh.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    mesh.setAttribute('opacityFactor', new Float32BufferAttribute(this.alpha, 1));
    mesh.setIndex(this.indices);
    mesh.computeVertexNormals();
    mesh.computeBoundingSphere();
    return mesh;
  }
}

export function radial(angle: number, radius: number, y: number): Point {
  return [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
}

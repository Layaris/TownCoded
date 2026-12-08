import { Color, DoubleSide, MeshStandardMaterial, Vector3 } from 'three';
import { SpiritEffectMesh } from './SpiritEffectMesh';

type FishColors = [back: string, belly: string, fin: string, markings: string];
type Breed = { colors: FishColors; size: [number, number, number]; marks?: 'spots' | 'patches' | 'bar'; whiskers?: boolean; longFin?: boolean };
type Point = [number, number, number];
const breeds: Record<string, Breed> = {
  medaka: { colors: ['#9f8558', '#fbdeb0', '#eec78d', '#c9985d'], size: [.050, .047, .225] },
  carp: { colors: ['#6a7561', '#d0ad75', '#b37755', '#d7bf86'], size: [.074, .075, .315], marks: 'spots' },
  namazu: { colors: ['#4d6379', '#b9c4b0', '#808297', '#9ab6bd'], size: [.085, .048, .315], whiskers: true },
  yamame: { colors: ['#526d74', '#ced0ac', '#7e9795', '#3a6072'], size: [.055, .057, .290], marks: 'spots' },
  koi: { colors: ['#ffecc9', '#fff8db', '#eb955d', '#db554c'], size: [.072, .064, .305], marks: 'patches', whiskers: true },
  dragon_koi: { colors: ['#c9865b', '#f4d3a0', '#c39d68', '#f4df8a'], size: [.077, .064, .335], marks: 'patches', whiskers: true, longFin: true },
  wakasagi: { colors: ['#7893a6', '#dee2d9', '#beccd4', '#b8cbd5'], size: [.039, .038, .257] },
  ayu: { colors: ['#758157', '#bfc59c', '#a3a57a', '#ecae62'], size: [.047, .048, .263], marks: 'bar' },
  kajika: { colors: ['#716a59', '#b6a287', '#bfac7e', '#766c65'], size: [.078, .052, .245], marks: 'spots' },
  iwana: { colors: ['#406671', '#b8c6a5', '#849991', '#eedba4'], size: [.051, .055, .275], marks: 'spots' },
  amago: { colors: ['#466f80', '#c4c8af', '#82989f', '#d7746a'], size: [.053, .055, .275], marks: 'spots' },
  sakura_masu: { colors: ['#88677e', '#ebbfbc', '#c07f89', '#ef949d'], size: [.062, .055, .278], marks: 'bar' },
};

const ink = new Color('#263540'), warmWhite = new Color('#fff2d1');
const zAxis = new Vector3(0, 0, 1);
const shapes = new Map<string, ReturnType<SpiritEffectMesh['build']>>();
const scales = new MeshStandardMaterial({
  vertexColors: true, roughness: .59, metalness: .04, side: DoubleSide, emissive: '#eeffff', emissiveIntensity: .08,
});

function ellipsoid(mesh: SpiritEffectMesh, [x, y, z]: Point, [w, h, l]: Point, top: Color, bottom: Color, sides = 10) {
  // One color band per ring creates the lighter underside without a texture.
  const centers: Point[] = Array.from({ length: 9 }, (_, i) => [x, y, z + l * (i / 8 - .5)]);
  const taper = Array.from({ length: 9 }, (_, i) => Math.max(.02, Math.sin(Math.PI * i / 8) ** .68));
  for (let band = 0; band < 8; band++) {
    for (let side = 0; side < sides; side++) {
      const point = (row: number, ring: number): Point => {
        const angle = ring * Math.PI * 2 / sides, c = centers[row]!;
        return [c[0] + Math.cos(angle) * w * taper[row]!, c[1] + Math.sin(angle) * h * taper[row]!, c[2]];
      };
      const color = bottom.clone().lerp(top, .5 + .5 * Math.sin((side + .5) * Math.PI * 2 / sides));
      const a = point(band, side), b = point(band, side + 1), c = point(band + 1, side), d = point(band + 1, side + 1);
      mesh.triangle(a, c, b, color);
      mesh.triangle(b, c, d, color);
    }
  }
}

function barb(mesh: SpiritEffectMesh, from: Point, to: Point, color: Color, size = .007) {
  const at: Point = [(from[0] + to[0]) * .5, (from[1] + to[1]) * .5 + .009, (from[2] + to[2]) * .5];
  mesh.sweep([
    { at: from, size: [size, size], color, alpha: 1 },
    { at, size: [size * .7, size * .7], color, alpha: 1 },
    { at: to, size: [.001, .001], color, alpha: 1 },
  ], 5, zAxis);
}

function eyes(mesh: SpiritEffectMesh, x: number, y: number, z: number, r = .01) {
  for (const side of [-1, 1]) {
    mesh.jewel([side * x, y, z], [r, r, r], ink);
    mesh.jewel([side * (x + r * .5), y + r * .33, z + r * .34], [r * .34, r * .34, r * .34], warmWhite);
  }
}

function fish(mesh: SpiritEffectMesh, { colors, size, marks, whiskers, longFin }: Breed) {
  const [b, u, f, m] = colors.map((c) => new Color(c)) as [Color, Color, Color, Color];
  const [w, h, l] = size;
  ellipsoid(mesh, [0, 0, .024], [w, h, l], b, u, 11);
  ellipsoid(mesh, [0, 0, -l * .43], [w * .23, h * .35, l * .23], b, u, 7);
  const stem: Point = [0, .0, -l * .48], spread = h * (longFin ? 1.9 : 1.3);
  const end = -l * (longFin ? .94 : .775);
  mesh.triangle(stem, [.005, spread, end], [0, .005, end + l * .13], f);
  mesh.triangle(stem, [0, .005, end + l * .13], [-.005, -spread * .73, end], f.clone().lerp(u, .23));
  mesh.triangle([0, h * .67, l * .12], [0, h * 1.47, -l * .10], [0, h * .45, -l * .26], f);
  for (const side of [-1, 1]) {
    mesh.triangle([side * w * .53, -h * .16, l * .21], [side * w * (longFin ? 2.2 : 1.58), -h * .68, -l * .12],
      [side * w * .74, -h * .36, -l * .20], f.clone().lerp(u, .25));
    if (whiskers) barb(mesh, [side * w * .41, -.015, l * .53], [side * w * .96, -.035, l * .69], m, .006);
    if (marks === 'patches' || marks === 'spots') {
      for (let i = 0; i < (marks === 'patches' ? 3 : 6); i++) {
        const z = .046 + (.25 - i * (marks === 'patches' ? .252 : .11)) * l;
        const y = h * (.36 + (i % 2 - .25) * .27);
        const x = side * w * Math.sqrt(Math.max(0, 1 - (y / h) ** 2)) * Math.cos((z - .024) / l);
        const dot = marks === 'patches' ? .023 + .004 * (i % 2) : .009;
        mesh.jewel([x, y, z], [.005, dot * .79, dot], m, i * .93);
      }
    } else if (marks === 'bar') {
      barb(mesh, [side * w * .91, .006, l * .29], [side * w * .94, .005, -l * .26], m, .009);
    }
  }
  eyes(mesh, w * .74, h * .27, l * .39, w * .174);
}

function crab(mesh: SpiritEffectMesh) {
  const shell = new Color('#b45b4e'), trim = new Color('#e69b78');
  ellipsoid(mesh, [0, 0, -.006], [.089, .041, .13], shell, trim);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      barb(mesh, [side * .066, -.015, .04 - i * .029], [side * (.12 - i * .008), -.043, .036 - i * .037], shell, .009);
    }
    barb(mesh, [side * .056, -.013, .043], [side * .103, .007, .09], shell, .018);
    ellipsoid(mesh, [side * .108, .013, .101], [.025, .020, .066], shell, trim, 8);
    mesh.triangle([side * .09, .019, .116], [side * .10, .026, .15], [side * .127, .017, .124], trim);
  }
  eyes(mesh, .044, .027, .049);
}

function turtle(mesh: SpiritEffectMesh) {
  const shell = new Color('#71917c'), belly = new Color('#dec397'), jade = new Color('#537d72');
  ellipsoid(mesh, [0, .003, -.018], [.085, .043, .167], shell, belly, 10);
  ellipsoid(mesh, [0, .011, .094], [.029, .029, .084], jade, shell, 9);
  for (const side of [-1, 1]) {
    mesh.triangle([side * .058, -.009, .04], [side * .124, -.029, .018], [side * .083, -.019, -.017], jade);
    mesh.triangle([side * .055, -.009, -.046], [side * .116, -.017, -.086], [side * .047, -.024, -.082], jade);
    for (let i = 0; i < 3; i++) mesh.jewel([side * .039, .037, -.072 + i * .052], [.029, .010, .025], i % 2 ? belly : jade);
  }
  eyes(mesh, .024, .020, .118, .0075);
}

function shrimp(mesh: SpiritEffectMesh) {
  const shell = new Color('#d57d67'), trim = new Color('#edc093');
  mesh.sample(14, (t) => ({
    at: [0, -.035 * Math.sin(t * 2.2), .084 - t * .215],
    size: [.017 + (1 - t) * .031, .011 + (1 - t) * .030],
    color: shell.clone().lerp(trim, .32 + .25 * Math.cos(t * 42)), alpha: 1,
  }), 9);
  for (const side of [-1, 1]) {
    barb(mesh, [side * .026, .016, .082], [side * .082, .034, .174], trim, .006);
    for (let i = 0; i < 4; i++) barb(mesh, [side * .036, -.018, .066 - i * .034],
      [side * .060, -.047, .047 - i * .038], shell, .005);
    mesh.triangle([0, -.018, -.116], [side * .054, -.027, -.165], [side * .011, -.047, -.148], trim);
  }
  eyes(mesh, .036, .013, .078);
}

function squid(mesh: SpiritEffectMesh) {
  const mantle = new Color('#775f9d'), glow = new Color('#b5d8e9');
  ellipsoid(mesh, [0, .009, -.032], [.047, .049, .209], mantle, glow, 10);
  for (const side of [-1, 1]) {
    mesh.triangle([side * .029, .010, -.075], [side * .075, .024, -.108], [side * .035, .004, -.153], mantle);
    for (let i = 0; i < 4; i++) {
      barb(mesh, [side * (.011 + .007 * i), -.002, .053], [side * (.02 + .014 * i), -.025, .132 - i * .006], mantle, .006);
      mesh.jewel([side * .043, .010 - i * .009, .021 - i * .016], [.009, .009, .011], glow);
    }
  }
  eyes(mesh, .036, .020, .045, .0115);
}

const creatures: Record<string, (mesh: SpiritEffectMesh) => void> = { sawagani: crab, kame: turtle, ebi: shrimp, hotaru_ika: squid };
function specimen(id: string) {
  let shape = shapes.get(id);
  if (!shape) {
    const mesh = new SpiritEffectMesh();
    const creature = creatures[id];
    if (creature) creature(mesh);
    else fish(mesh, breeds[id] ?? breeds.medaka!);
    shape = mesh.build();
    shapes.set(id, shape);
  }
  return shape;
}

export function AquariumFishModel({ id }: { id: string }) {
  return <mesh name={`specimen-${id}`} geometry={specimen(id)} material={scales} />;
}

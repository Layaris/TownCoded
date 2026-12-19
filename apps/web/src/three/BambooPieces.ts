import * as T from 'three';
import { FAN, LAMP, traceSpark, type Track, type Bends } from '@towncoded/shared';
import { Craft } from './Craft';

const gold = '#febf55',
  ink = '#301f27',
  pine = '#0e5245',
  vermilion = '#bc2c18',
  paper = '#fff3d6';

// Keep the board parallel to the HTML grid. Tilt each miniature towards the viewer
// locally so its profile is still legible even on a small, nearly top-down table.
function mount(board: Craft, piece: Craft, x: number, z: number, tilt: number, y: number, turn = 0, scale = 1) {
  for (const g of piece.parts) board.parts.push(g.scale(scale, scale, scale).rotateY(turn).rotateX(-tilt).translate(x, y, z));
}

function tile(c: Craft, x: number, z: number, grove: boolean, odd: boolean) {
  const wood = grove ? '#193f3a' : '#5e2931';
  c.beam(wood, x, -0.085, z, 1, 0.15, 1);
  c.beam('#a16c3b', x, -0.018, z, 0.953, 0.073, 0.953);
  c.beam(odd ? '#edc689' : '#f6d9a3', x, 0.016, z, 0.913, 0.066, 0.913);
  for (const s of [-1, 1]) {
    // Stepped gilt corners and the narrow burnished lip of the wood.
    c.beam('#ffe38a', x, 0.018, z - s * 0.468, 0.89, 0.009, 0.012);
    for (const b of [-1, 1]) {
      c.beam('#ba7b42', x + s * 0.351, 0.051, z + b * 0.389, 0.098, 0.004, 0.018);
      c.beam('#ba7b42', x + s * 0.389, 0.051, z + b * 0.351, 0.018, 0.004, 0.098);
    }
  }
}
function shadow(c: Craft, x: number, z: number, r: number, d: number) {
  // Two flat contact tones instead of a shadow-map pass whenever a bend changes.
  c.add(new T.CircleGeometry(1, 18).scale(r, d, 1).rotateX(-Math.PI / 2), '#c08c56', x + 0.036, 0.052, z + 0.015);
  c.add(new T.CircleGeometry(1, 18).scale(0.87 * r, 0.87 * d, 1).rotateX(-Math.PI / 2), '#815037', x + 0.017, 0.054, z);
}
function fan(c: Craft, x: number, z: number) {
  const wing = new Craft();
  const arc = (inner: number, outer: number, start: number, length: number, color: string, y: number) => {
    wing.add(new T.RingGeometry(inner, outer, 5, 1, start, length).rotateX(-Math.PI / 2), color, 0, y, 0);
  };
  shadow(c, x + 0.045, z - 0.044, 0.238, 0.298);
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.231;
    arc(0.19, 0.515, a - 0.118, 0.236, i % 2 ? '#d93f24' : '#a7241a', 0.108);
    arc(0.37, 0.477, a - 0.118, 0.236, i % 2 ? paper : '#f5ce91', 0.113);
    arc(0.504, 0.535, a - 0.118, 0.236, gold, 0.119);
    wing.beam(ink, Math.cos(a) * 0.174, 0.125, -Math.sin(a) * 0.174, 0.348, 0.025, 0.018, a);
    if (i % 2 === 0) wing.bead(vermilion, Math.cos(a) * 0.424, 0.12, -Math.sin(a) * 0.424, 0.026, 0.01, 0.026);
  }
  wing.post(ink, 0, 0.125, 0, 0.079, 0.05);
  wing.post(gold, 0, 0.157, 0, 0.051, 0.026);
  mount(c, wing, x - 0.245, z + 0.067, 0, 0, 0, 0.91);
}
function chime(c: Craft, x: number, z: number) {
  const bell = new Craft();
  shadow(c, x, z + 0.132, 0.272, 0.125);
  const outline = [
    [0.001, 0.5],
    [0.11, 0.48],
    [0.167, 0.432],
    [0.186, 0.335],
    [0.192, 0.227],
    [0.251, 0.164],
    [0.258, 0.115],
    [0.212, 0.115],
    [0.17, 0.23],
  ];
  const shell = new T.LatheGeometry(
    outline.map(([r, h]) => new T.Vector2(r, h)),
    20,
  );
  bell.add(shell, '#ee9b23', 0, 0, 0);
  bell.post('#9a501f', 0, 0.174, 0, 0.232, 0.028, 0.244);
  bell.post(gold, 0, 0.132, 0, 0.257, 0.035);
  bell.post('#734020', 0, 0.11, 0, 0.222, 0.015);
  bell.bead(vermilion, 0, 0.064, 0.052, 0.075, 0.077, 0.076);
  bell.post('#87301b', 0, 0.454, 0, 0.153, 0.039, 0.16);
  bell.add(new T.TorusGeometry(0.077, 0.026, 5, 12), vermilion, 0, 0.533, 0);
  bell.beam('#fff2a6', 0, 0.307, 0.194, 0.096, 0.096, 0.021, 0, Math.PI / 4);
  for (const s of [-1, 1]) bell.bead('#a44313', s * 0.116, 0.311, 0.155, 0.022);
  mount(c, bell, x, z + 0.262, 0.89, 0.172, -0.14, 0.89);
}
function lantern(c: Craft, x: number, z: number, lit: boolean) {
  const lamp = new Craft();
  shadow(c, x, z + 0.13, 0.28, 0.142);
  lamp.post(ink, 0, 0.056, 0, 0.228, 0.092, 0.257);
  lamp.post('#d38735', 0, 0.116, 0, 0.216, 0.042);
  lamp.beam(lit ? '#ffbf26' : '#ec4d25', 0, 0.3, 0, 0.37, 0.353, 0.35);
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) lamp.beam(ink, s * 0.169, 0.293, k * 0.174, 0.041, 0.387, 0.042);
    lamp.beam('#9c3418', 0, 0.3 + s * 0.117, 0.181, 0.336, 0.021, 0.018);
  }
  lamp.beam(lit ? '#fff6b2' : '#ffd282', 0, 0.299, 0.184, 0.127, 0.127, 0.019, 0, Math.PI / 4);
  lamp.beam(ink, 0, 0.48, 0, 0.543, 0.052, 0.48);
  lamp.beam(gold, 0, 0.518, 0, 0.559, 0.028, 0.501);
  lamp.add(new T.CylinderGeometry(0.112, 0.409, 0.127, 4).rotateY(Math.PI / 4), pine, 0, 0.59, 0);
  lamp.bead(gold, 0, 0.692, 0, 0.06, 0.073, 0.06);
  mount(c, lamp, x, z + 0.313, 0.87, 0.207, -0.25, 0.805);
}
function rock(c: Craft, x: number, z: number) {
  shadow(c, x, z + 0.074, 0.35, 0.26);
  c.add(new T.DodecahedronGeometry(0.295).scale(0.93, 0.92, 1.05).rotateY(0.53), '#434961', x + 0.051, 0.192, z);
  c.add(new T.DodecahedronGeometry(0.192).scale(1, 0.63, 0.86), '#778499', x - 0.178, 0.116, z + 0.08);
  c.bead('#779347', x - 0.014, 0.418, z - 0.023, 0.178, 0.048, 0.14);
  c.bead('#a0b75c', x + 0.115, 0.398, z + 0.033, 0.092, 0.032, 0.099);
}
export function table(track: Track, lit: boolean, grove: boolean) {
  const c = new Craft();
  for (let i = 0; i < 16; i++) {
    const x = (i % 4) - 1.5,
      z = Math.floor(i / 4) - 1.5;
    tile(c, x, z, grove, (i + Math.floor(i / 4)) % 2 === 1);
    if (i === FAN) fan(c, x, z);
    else if (i === LAMP) lantern(c, x, z, lit);
    else if (track.bells.includes(i)) chime(c, x, z);
    else if (track.rocks.includes(i)) rock(c, x, z);
  }
  for (const g of c.parts) if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i));
  return c.finish();
}
export function inlay(bends: Bends, track: Track) {
  const { path } = traceSpark(track, bends);
  const c = new Craft();
  for (const [key, turn] of Object.entries(bends)) {
    const i = Number(key),
      x = (i % 4) - 1.5,
      z = Math.floor(i / 4) - 1.5;
    const previous = path[path.indexOf(i) - 1];
    const bearing = previous == null ? 0 : Math.atan2(Math.floor(i / 4) - Math.floor(previous / 4), (i % 4) - (previous % 4));
    // Continuous curved culm. Its ends follow the incoming and outgoing cell edges.
    const point = (a: number) => {
      const u = 0.401 * (Math.sin(a) - 1),
        v = turn * 0.401 * (1 - Math.cos(a));
      return new T.Vector3(
        x + u * Math.cos(bearing) - v * Math.sin(bearing),
        0.144,
        z + u * Math.sin(bearing) + v * Math.cos(bearing) + 0.065,
      );
    };
    const spine = new T.CatmullRomCurve3(Array.from({ length: 9 }, (_, j) => point((j * Math.PI) / 16)));
    c.add(new T.TubeGeometry(spine, 10, 0.128, 10), '#197548', 0, 0, 0);
    c.add(new T.TubeGeometry(spine, 10, 0.027, 5), '#98c752', -0.042, 0.114, 0);
    c.add(new T.TubeGeometry(spine, 10, 0.139, 6).scale(1, 0.012, 1), '#9e693b', 0.016, 0.055, 0.018);
    for (const t of [0.08, 0.22, 0.78, 0.92]) {
      const p = point((t * Math.PI) / 2);
      const collar = new T.CylinderGeometry(0.139, 0.139, 0.035, 10, 1, true).rotateZ(-Math.PI / 2);
      c.add(collar, t < 0.1 || t > 0.9 ? gold : pine, p.x, p.y, p.z, -bearing - (turn * t * Math.PI) / 2);
    }
  }
  return c.parts.length ? c.finish() : null;
}

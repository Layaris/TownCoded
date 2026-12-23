"""The spirits, sculpted in code: head, hands and feet, hair, beards and clothes, each in its own file.

    python scripts/spirits/spirit.py out/ [base hair-bob outfit-kimono ...]     then     node scripts/spirits/pack.mjs out/*.glb

Measures are those of the detailed spirit (OfudaRig.tsx): feet at y 0, hips .77, shoulders 1.17, top of the skull about 2.25, facing +z.
Nothing has pictures: colour and shade live in the vertices, eyes and mouth are drawn by the game (spiritPaint.ts).
"""
import os
import sys

import numpy as np
from numba import njit, prange

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mounts'))
from sculpt import Creature, Glb, _linear, _vertex_normals, curve, field, mix, rgb, right_way, smooth, unit  # noqa: E402

from head import CENTER, Head  # noqa: E402

# --- bones ------------------------------------------------------------------------------------------------------------
BONES = {
    'hips': (0, .80, 0), 'chest': (0, .93, 0), 'head': (0, 1.37, -.02),
    'armL': (-.29, 1.185, -.01), 'foreL': (-.445, .87, .005), 'cuffL': (-.51, .74, 0),
    'armR': (.29, 1.185, -.01), 'foreR': (.445, .87, .005), 'cuffR': (.51, .74, 0),
    'legL': (-.15, .774, 0), 'shinL': (-.155, .42, .01), 'legR': (.15, .774, 0), 'shinR': (.155, .42, .01),
    'tailL': (-.415, 2.0, -.12), 'tailR': (.415, 2.0, -.12), 'back1': (0, 1.62, -.44), 'back2': (0, 1.18, -.47),
    'sideL': (-.40, 1.62, .08), 'sideR': (.40, 1.62, .08),
}
NAMES = list(BONES)
PALM = np.array([.59, .57, .04])


class Part:
    """Meshes of one file. Each keeps its kind: how the game paints it."""

    def __init__(self, name):
        self.name, self.bits = name, []

    def add(self, kind, V, T, color, skin, N=None, flow=None, ao=True):
        V, T = np.asarray(V, float), right_way(V, T)
        n = len(V)
        color = np.broadcast_to(np.asarray(color, float), (n, 3)).copy()
        N = _vertex_normals(V, T) if N is None else N
        flow = np.zeros((n, 4)) if flow is None else np.broadcast_to(np.asarray(flow, float), (n, 4)).copy()
        w = np.zeros((n, len(NAMES)))
        for b, x in (skin(V) if callable(skin) else {skin: 1}).items():
            w[:, NAMES.index(b)] += x
        w /= np.maximum(w.sum(1, keepdims=True), 1e-6)
        self.bits.append(dict(kind=kind, V=V, T=T, N=N, color=color, skin=w, flow=flow, ao=ao, shade=np.ones(n)))

    def both(self, kind, V, T, color, skin, N=None, flow=None, ao=True):
        """And its twin on the other side. `skin` speaks of the right one."""
        self.add(kind, V, T, color, skin, N, flow, ao)
        m = np.array([-1, 1, 1])
        twin = lambda P: {b[:-1] + 'L' if b[-1] == 'R' else b: x for b, x in (skin(P * m) if callable(skin) else {skin: 1}).items()}
        f = None if flow is None else np.asarray(flow, float) * ([-1, 1, 1, 1] if kind == 'hair' else 1)
        self.add(kind, np.asarray(V) * m, np.asarray(T)[:, ::-1], color, twin, None if N is None else N * m, f, ao)

    def save(self, out, others=()):
        solid = [*self.bits, *(b for o in others for b in o.bits)]
        occlude(self.bits, solid)
        g = Glb()
        kinds = {}
        for b in self.bits:
            kinds.setdefault(b['kind'], []).append(b)
        for kind, bs in kinds.items():
            g.json['materials'].append(dict(name=kind))
            at, T = 0, []
            for b in bs:
                T.append(b['T'] + at)
                at += len(b['V'])
            j = {k: np.concatenate([b[k] for b in bs]) for k in ('V', 'N', 'color', 'skin', 'flow', 'shade')}
            top = np.argsort(-j['skin'], 1)[:, :4]
            w = np.take_along_axis(j['skin'], top, 1)
            w = np.round(w / w.sum(1, keepdims=True) * 255).astype(int)
            w[:, 0] += 255 - w.sum(1)
            top[w == 0] = 0
            c = np.clip(j['color'], 0, 4)
            c = c if kind in ('hair', 'skin', 'face') else np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
            a = dict(POSITION=g.data(j['V'].astype(np.float32), 'VEC3', 34962), NORMAL=g.data(j['N'].astype(np.float32), 'VEC3', 34962),
                     JOINTS_0=g.data(top.astype(np.uint8), 'VEC4', 34962), WEIGHTS_0=g.data(w.astype(np.uint8), 'VEC4', 34962, True),
                     COLOR_0=g.data((np.clip(np.concatenate([c / (2 if kind in ('hair', 'skin', 'face') else 1), j['shade'][:, None]], 1), 0, 1) * 65535).astype(np.uint16), 'VEC4', 34962, True),
                     _FLOW=g.data(j['flow'].astype(np.float32), 'VEC4', 34962))
            i = g.data(np.concatenate(T).astype(np.uint16).ravel(), 'SCALAR', 34963)
            m = dict(name=kind, primitives=[dict(attributes=a, indices=i, material=len(g.json['materials']) - 1)])
            if len(bs) == 1 and 'far' in bs[0]:
                m['extras'] = dict(far=[g.data(f.astype(np.uint16).ravel(), 'SCALAR', 34963) for f in bs[0]['far']])
            g.json['meshes'].append(m)
            g.json['scenes'][0]['nodes'].append(g.node(name=kind, mesh=len(g.json['meshes']) - 1))
        g.json['asset']['generator'] = 'TownCoded scripts/spirits'
        n = g.write(os.path.join(out, self.name + '.glb'))
        print(f"{self.name}: {sum(len(b['T']) for b in self.bits)} triangles, {n // 1024} KB")


# --- shade in the folds -----------------------------------------------------------------------------------------------
VOX = .014


@njit(parallel=True, fastmath=True)
def _march(P, N, grid, lo, dirs, reach):
    out = np.ones(len(P))
    nx, ny, nz = grid.shape
    for i in prange(len(P)):
        hit = 0.0; all_ = 0.0
        for j in range(len(dirs)):
            d = dirs[j]
            c = d[0] * N[i, 0] + d[1] * N[i, 1] + d[2] * N[i, 2]
            if c < .12:
                continue
            all_ += c
            t = 2.1 * VOX
            while t < reach:
                a = int((P[i, 0] + N[i, 0] * VOX * 1.3 + d[0] * t - lo[0]) / VOX)
                b = int((P[i, 1] + N[i, 1] * VOX * 1.3 + d[1] * t - lo[1]) / VOX)
                e = int((P[i, 2] + N[i, 2] * VOX * 1.3 + d[2] * t - lo[2]) / VOX)
                if a < 0 or b < 0 or e < 0 or a >= nx or b >= ny or e >= nz:
                    break
                if grid[a, b, e]:
                    hit += c * (1 - t / reach) ** .7
                    break
                t += VOX * .8
        out[i] = 1 - hit / max(all_, 1e-6)
    return out


@njit
def _fill(grid, lo, V, T):
    for t in range(len(T)):
        a, b, c = V[T[t, 0]], V[T[t, 1]], V[T[t, 2]]
        e = max(np.abs(b - a).max(), np.abs(c - a).max(), np.abs(c - b).max())
        n = max(1, int(np.ceil(e / (VOX * .7))))
        for i in range(n + 1):
            for j in range(n + 1 - i):
                p = a + (b - a) * (i / n) + (c - a) * (j / n)
                k = ((p - lo) / VOX).astype(np.int64)
                grid[k[0], k[1], k[2]] = 1


def occlude(bits, solid, reach=.30):
    lo = np.min([b['V'].min(0) for b in solid], 0) - .06
    hi = np.max([b['V'].max(0) for b in solid], 0) + .06
    grid = np.zeros(np.ceil((hi - lo) / VOX).astype(int) + 1, np.uint8)
    for b in solid:
        _fill(grid, lo, b['V'], b['T'])
    k = np.arange(96) + .5
    phi, th = np.arccos(1 - 2 * k / 96), np.pi * (1 + 5 ** .5) * k
    dirs = np.stack([np.cos(th) * np.sin(phi), np.cos(phi), np.sin(th) * np.sin(phi)], 1)
    for b in bits:
        if b['ao']:
            b['shade'] = b['shade'] * np.clip(_march(b['V'], b['N'], grid, lo, dirs, reach), 0, 1) ** .9


# --- shapes -----------------------------------------------------------------------------------------------------------
def sheet(P, closed=True):
    """Triangles of a (rows, columns, 3) surface; closed = the last column meets the first."""
    r, c = P.shape[:2]
    i = np.arange(r * c).reshape(r, c)
    if closed:
        i = np.concatenate([i, i[:, :1]], 1)
    a, b, d, e = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel()
    return np.concatenate([np.stack([a, b, d], 1), np.stack([b, e, d], 1)])


def spin(a, b, t):
    return a + (b - a) * t


def lerp_table(table, y):
    """Rows (y, values...) in order, smooth in between."""
    t = np.asarray(table, float)
    if t[0, 0] > t[-1, 0]:
        t = t[::-1]
    y = np.clip(y, t[0, 0], t[-1, 0])
    out = []
    from scipy.interpolate import PchipInterpolator
    for k in range(1, t.shape[1]):
        out.append(PchipInterpolator(t[:, 0], t[:, k])(y))
    return out


def pipe(points, radii, sides=10, flat=1.0, up=(0, 0, 1), cap=True):
    """A cord along points; `flat` squeezes it along its own up."""
    p = np.asarray(points, float)
    r = np.broadcast_to(np.asarray(radii, float), len(p))
    d = unit(np.gradient(p, axis=0))
    u = np.asarray(up, float)
    rows = []
    for i in range(len(p)):
        q = np.asarray(up[i], float) if np.ndim(up) == 2 else u
        q = unit(q - d[i] * (q @ d[i]))
        s = np.cross(d[i], q)
        a = np.linspace(0, 2 * np.pi, sides, endpoint=False)[:, None]
        rows.append(p[i] + (np.cos(a) * s + np.sin(a) * q * flat) * r[i])
        if np.ndim(up) == 1:
            u = q
    if cap:
        rows = [np.repeat(p[:1], sides, 0), *rows, np.repeat(p[-1:], sides, 0)]
    G = np.array(rows)
    return G.reshape(-1, 3), sheet(G)[:, ::-1]


def blob(c, r, rows=8, cols=12, turn=None):
    a = np.linspace(0, np.pi, rows)[:, None]
    b = np.linspace(0, 2 * np.pi, cols, endpoint=False)[None]
    p = np.stack([np.sin(a) * np.cos(b), np.cos(a) * np.ones_like(b), np.sin(a) * np.sin(b)], -1) * np.broadcast_to(r, 3)
    if turn is not None:
        p = p @ np.asarray(turn).T
    return (p + np.asarray(c, float)).reshape(-1, 3), sheet(p)[:, ::-1]


def rot(x=0, y=0, z=0):
    x, y, z = np.radians((x, y, z))
    X = np.array([[1, 0, 0], [0, np.cos(x), -np.sin(x)], [0, np.sin(x), np.cos(x)]])
    Y = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
    Z = np.array([[np.cos(z), -np.sin(z), 0], [np.sin(z), np.cos(z), 0], [0, 0, 1]])
    return Z @ Y @ X


# --- head, hands, feet ------------------------------------------------------------------------------------------------
def surface(c, voxel, triangles, clip=None):
    c.mesh(voxel=voxel, triangles=triangles, smooth_weights=0, clump=None)
    V, T = c.V, c.T
    if clip is not None:
        T = T[clip(V)[T].all(1)]
        used, T = np.unique(T, return_inverse=True)
        V, T = V[used], T.reshape(-1, 3)
    for _ in range(2):
        N = c.normals(V, .003)
        V = V - N * np.clip(field(V, c.Q), -.01, .01)[:, None]
    return V, T, c.normals(V, .005)


SKULL, STRONG = Head(0), Head(1)


def on_skull(d, lift=0.0, head=SKULL):
    d = np.atleast_2d(np.asarray(d, float))
    return head.on_body(d) + unit(d) * np.reshape(lift, (-1, 1))


def base(strong=0):
    p = Part('base-strong-5' if strong else 'base-5')
    head = STRONG if strong else SKULL
    V, T, N = head.mesh(.0105, 10000)
    near_ear = smooth(.012, -.004, field(V, head.ear))
    tone = np.ones((len(V), 3))
    tone *= mix(np.ones(3), np.array([1.05, .86, .82]), near_ear)
    p.add('face', V, T, tone, 'head', N)
    c = Creature('neck')
    c.bone('root', None, (0, 0, 0))
    c.cone((0, 1.10, -.045), (0, 1.46, -.085), .114, .108, 'root', .05)
    c.ball((0, 1.10, -.02), (.25, .085, .135), 'root', .11)
    V, T, N = surface(c, .014, 700)
    p.add('skin', V, T, (1, .97, .96), lambda P: {'head': smooth(1.24, 1.40, P[:, 1]), 'chest': 1 - smooth(1.24, 1.40, P[:, 1])}, N)
    # The right hand, relaxed: four fingers curled a little and the thumb in front.
    c = Creature('hand')
    c.bone('root', None, (0, 0, 0))
    d = unit(PALM - np.array(BONES['foreR']))
    f = np.array([0, 0, 1.0])
    s = unit(np.cross(d, f))
    f = np.cross(s, d)
    at = lambda along, front, out: PALM + d * along + f * front - s * out
    c.cone(at(-.27, 0, 0), at(-.06, 0, 0), .068, .054, 'root', .03)
    # A small hand with real fingers: a palm with the ball of the thumb, knuckles, and four fingers that taper and curl one after the other.
    c.ball(at(.004, -.004, .002), (.046, .066, .074), 'root', .040, turn=(0, 0, 20))
    c.ball(at(-.008, .042, -.016), (.034, .046, .036), 'root', .026, turn=(0, 0, 20))
    for i in range(4):
        z = .064 - i * .0425
        l = (.93, 1.04, .98, .80)[i]
        lean = (z - .0) * .10
        k = [at(.030, z * .94, .006), at(.034 + .048 * l, z + lean, .002), at(.034 + .086 * l, z + lean * 1.4, -.016), at(.034 + .108 * l, z + lean * 1.5, -.040)]
        c.chain(k, (.0265, .0245, .0225, .0185), ('root',), .010)
        c.ball(k[0], (.026, .023, .025), 'root', .012)
    c.chain([at(-.018, .052, -.012), at(.024, .096, -.026), at(.060, .112, -.036), at(.078, .114, -.042)], (.031, .0275, .0235, .0195), ('root',), .016)
    V, T, N = surface(c, .0062, 3000)
    tips = smooth(.09, .15, (V - PALM) @ d)
    p.both('skin', V, T, mix(np.ones(3), np.array([1.05, .88, .85]), tips), hand_skin, N)
    foot(p)
    return p


def hand_skin(P):
    return {'foreR': np.ones(len(P))}


def foot(p):
    """Tabi with the big toe on its own, on a straw zori with a cord."""
    x = .155
    c = Creature('tabi')
    c.bone('root', None, (0, 0, 0))
    c.cone((x, .36, -.012), (x, .17, -.022), .078, .076, 'root', .04)
    c.ball((x, .115, -.035), (.078, .068, .092), 'root', .05)
    c.cone((x, .12, .0), (x + .008, .095, .13), .072, .062, 'root', .05, squash=((0, 1, 0), 1.18))
    c.ball((x + .028, .088, .172), (.062, .044, .064), 'root', .02)
    c.ball((x - .046, .090, .178), (.032, .043, .062), 'root', .012)
    V, T, N = surface(c, .011, 1500)
    p.both('cloth', V, T, rgb('#f3ece0'), 'shinR', N)
    # The sole: a slab with round corners, a little larger than the foot, darker below.
    a = np.linspace(0, 2 * np.pi, 34, endpoint=False)
    out = np.stack([np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .75 * (.098 + .010 * np.sin(a)), np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .82 * .182 + .055], 1)
    rows = [(0, .0), (.93, .0), (1, .010), (1, .030), (.985, .042), (.93, .050), (.80, .0505), (0, .0505)]
    P = np.array([np.stack([x + out[:, 0] * k, np.full(len(a), y), .055 + (out[:, 1] - .055) * k], 1) for k, y in rows])
    T = sheet(P)
    P = P.reshape(-1, 3)
    col = np.where(P[:, 1:2] < .031, rgb('#5d3f30'), rgb('#d9b97f'))
    p.both('cloth', P, T, col, 'shinR')
    for side in (-1, 1):
        k = curve([(x - .010, .060, .205), (x + side * .020 - .008, .128, .160), (x + side * .070, .125, .085), (x + side * .088, .055, .010)], 12)
        V, T = pipe(k, .0145, 8, .7, up=(0, 1, 0))
        p.both('cloth', V, T, rgb('#b8433c'), 'shinR')


# --- hair -------------------------------------------------------------------------------------------------------------
HEAD = lambda P: {'head': np.ones(len(P))}


def back_skin(P):
    """Long hair: the more it falls, the more it follows its own bones."""
    y, z = P[:, 1], P[:, 2]
    behind = smooth(.02, -.16, z)
    a, b = smooth(1.62, 1.36, y), smooth(1.24, .98, y)
    side = (1 - behind) * smooth(1.60, 1.35, y) * smooth(.24, .34, np.abs(P[:, 0]))
    one = behind * a
    return {'head': 1 - one - side, 'back1': one * (1 - b), 'back2': one * b, 'sideL': side * (P[:, 0] < 0), 'sideR': side * (P[:, 0] > 0)}


def ribbon(p, c, s):
    """A cord around the tail and a bow behind it."""
    red, deep = rgb('#d8433f'), rgb('#a52a30')
    a = np.linspace(0, 2 * np.pi, 19)
    ring = np.stack([np.zeros(19), np.cos(a) * .078, np.sin(a) * .078], 1) @ rot(0, 0, 0).T + c
    V, T = pipe(ring, .024, 8, cap=False, up=(1, 0, 0))
    p.add('cloth', V, T, red, 'head')
    for up in (-1, 1):
        k = curve([c + [s * .01, .07, 0], c + [s * .03, .16, up * .10], c + [s * .035, .13, up * .185], c + [s * .03, .07, up * .15], c + [s * .01, .072, up * .02]], 16)
        V, T = pipe(k, .038 + .012 * np.sin(np.linspace(0, np.pi, 16)), 8, .28, up=(0, .35, 1.0 * up))
        p.add('cloth', V, T, red, 'head')
        k = curve([c + [s * .01, .07, up * .01], c + [s * .05, .03, up * .07], c + [s * .06, -.07, up * .095]], 9)
        V, T = pipe(k, .026, 8, .25, up=(s, 0, 0))
        p.add('cloth', V, T, deep, 'head')
    V, T = blob(c + [s * .012, .080, 0], (.032, .030, .034))
    p.add('cloth', V, T, red, 'head')


def flower(p, c, r, color, heart, turn, bone, kind='cloth'):
    """Five petals and a heart."""
    for i in range(5):
        a = i / 5 * 2 * np.pi
        R = turn @ rot(0, 0, np.degrees(a))
        V, T = blob(np.asarray(c) + R @ np.array([0, r * .60, 0]), (r * .40, r * .46, r * .17), 6, 10, R)
        p.add(kind, V, T, color, bone)
    V, T = blob(np.asarray(c) + turn @ np.array([0, 0, r * .12]), (r * .25, r * .25, r * .17), 6, 9, turn)
    p.add(kind, V, T, heart, bone)


# --- clothes ----------------------------------------------------------------------------------------------------------
# Patterns drawn by the game over the cloth: see PATTERNS in spiritPaint.ts.
PLAIN, SAKURA, STARS, YUKATA, WAVES, HEMP, FLAMES, STRIPES = range(8)
BODY = [(1.335, .108, .112, -.052), (1.30, .130, .124, -.052), (1.265, .186, .136, -.042), (1.225, .240, .150, -.026), (1.17, .276, .166, -.012), (1.08, .280, .194, .0),
        (.98, .258, .196, .002), (.90, .250, .194, .002), (.80, .264, .204, .0)]
AXIS = unit(PALM - np.array(BONES['armR']))
ARM = np.linalg.norm(PALM - np.array(BONES['armR']))
OUT = unit(np.array([-AXIS[1], AXIS[0], 0]))
FRONT = np.cross(AXIS, OUT) * -1 if np.cross(AXIS, OUT)[2] < 0 else np.cross(AXIS, OUT)


def body_at(y, a, lift=0.0, table=BODY):
    """A point of the trunk: a = 0 in front, going to +x."""
    y, a, lift = np.broadcast_arrays(np.asarray(y, float), np.asarray(a, float), np.asarray(lift, float))
    rx, rz, cz = lerp_table(table, y.ravel())
    rx, rz, cz = (k.reshape(y.shape) for k in (rx, rz, cz))
    s, c = np.sin(a), np.cos(a)
    # A little squarer than an ellipse: a chest, not a tube.
    n = 2.35
    k = (np.abs(s) ** n + np.abs(c) ** n) ** (-1 / n)
    return np.stack([s * k * (rx + lift), y, c * k * (rz + lift) + cz], -1)


def front(x, y, lift=0.0, table=BODY):
    """The front of the trunk at (x, y)."""
    rx, rz, cz = (float(k[0]) for k in lerp_table(table, np.array([y])))
    n = 2.35
    return np.array([x, y, (rz + lift) * max(1 - (abs(x) / (rx + lift)) ** n, 0) ** (1 / n) + cz])


def trunk_skin(P):
    x, y = np.abs(P[:, 0]), P[:, 1]
    up = smooth(.80, .95, y)
    arm = smooth(.215, .33, x) * smooth(1.00, 1.12, y) * .62
    return {'hips': (1 - up), 'chest': up * (1 - arm), 'armR': up * arm * (P[:, 0] > 0), 'armL': up * arm * (P[:, 0] < 0)}


def sleeve_skin(bag=0.0):
    def f(P):
        t = (P - np.array(BONES['armR'])) @ AXIS / ARM
        shoulder = 1 - smooth(-.06, .20, t)
        low = smooth(.38, .60, t)
        z = (P - np.array(BONES['armR']) - np.outer(t * ARM, AXIS)) @ FRONT
        hang = bag * smooth(.45, .85, t) * smooth(.02, -.14, z)
        return {'chest': shoulder * .6, 'armR': (1 - shoulder * .6) * (1 - low), 'foreR': low * (1 - hang), 'cuffR': low * hang}
    return f


def skirt_skin(y0=.80, y1=.40, amount=.9):
    def f(P):
        x, y, z = P.T
        k = smooth(y0, y1, y) * amount
        side = smooth(-.23, .23, x)  # wide: a narrow border would pull the whole step out of one flower of the pattern
        # Between the knees the cloth is stretched: it belongs a little to both.
        low = smooth(.52, .22, y) * .5
        return {'hips': 1 - k, 'legR': k * side * (1 - low), 'legL': k * (1 - side) * (1 - low), 'shinR': k * side * low, 'shinL': k * (1 - side) * low}
    return f


def cloth(p, G, color, skin, pattern=PLAIN, uv=None, closed=True, both=False, axis=None, kind='cloth', scale=1.0, mark=None):
    """A sheet of cloth. uv in tiles, for the pattern."""
    r, c = G.shape[:2]
    V, T = G.reshape(-1, 3), sheet(G, closed)
    N = _vertex_normals(V, T)
    mid = V - (np.array([0, 0, 0]) if axis is None else axis(V))
    out = mid if axis is not None else V * [1, 0, 1]
    if (N * out).sum() < 0:
        T = T[:, ::-1]
        N = -N
    if uv is None:
        du = np.linalg.norm(np.diff(G, axis=1, append=G[:, :1]), axis=2)
        dv = np.linalg.norm(np.diff(G, axis=0, prepend=G[:1]), axis=2)
        u = np.cumsum(du, 1) - du
        u = np.tile(u.mean(0), (r, 1))
        uv = np.stack([u, np.tile(np.cumsum(dv.mean(1))[:, None], (1, c))], -1)
    flow = np.concatenate([uv.reshape(-1, 2), np.full((len(V), 1), float(pattern)), np.full((len(V), 1), scale)], 1)
    col = color.reshape(-1, 3) if np.ndim(color) == 3 else color
    (p.both if both else p.add)(kind, V, T, col, skin, N, flow)
    return V


def folds(x, sharp=.55):
    """Folds of real cloth: wide round backs and a thin line where two of them meet. From -1 (the line) to about .35. Slanting ones want a wider line, or the grid shows."""
    return np.abs(np.sin(np.asarray(x) / 2)) ** sharp * 1.35 - 1


def lines(f, amount=.20):
    """How dark the cloth is at the bottom of its folds."""
    return 1 - amount * smooth(-.15, -.95, f)[..., None]


def creases(u, a, seed=0.0, amount=.006):
    """Soft diagonal folds: never the same twice."""
    return amount * (np.sin(3 * a + 9 * u + seed) * .6 + np.sin(5 * a - 13 * u + 2.1 * seed) * .35 + np.sin(2 * a + 21 * u + seed * 3) * .4)


def trunk(p, color, lift=.012, low=.80, v=(1.02, .115), pattern=PLAIN, open_=True, lining=None, seed=0.0, scale=1.0, cols=96):
    """The robe from the neck to the waist, cut open in a V where the collar goes. v: lowest point, half width at the neck."""
    ys = np.concatenate([np.linspace(1.318, 1.17, 9), np.linspace(1.15, low, 17)])
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    Y, A = np.meshgrid(ys, a, indexing='ij')
    # Two families of folds: from the shoulders down to the belt, slanting inwards, and the small ones the belt gathers.
    x_ = np.abs(np.sin(A)) * .27
    long_ = folds(x_ * 46 - (1.22 - Y) * 20 * np.sign(np.cos(A)) + .8 * np.sin(Y * 21 + seed) + seed, 1.2)
    short = folds(A * 13 + 1.3 * np.sin(A * 3 + seed) + 3 * (Y - 1))
    reach_, near_ = smooth(1.26, 1.12, Y) * smooth(.30, .75, np.abs(np.cos(A))), smooth(1.11, 1.01, Y)
    L = lift + creases(Y * 1.2, A, seed, .0035) * smooth(1.28, 1.15, Y) + .0095 * long_ * reach_ + .0100 * short * near_
    if cols < 90:
        # Under a coat only the front is seen, and nothing may come out through it.
        L = np.where(np.cos(A) < .35, lift - .006, np.minimum(L, lift + .004))
    # Cloth gathers above the belt and falls over it a little.
    L = L + (.020 if cols > 90 else 0) * np.exp(-((Y - 1.018) / .038) ** 2) * (1 + .25 * np.sin(A * 5 + seed))
    # Around the neck it goes in under the collar, and never comes out through it.
    L = L - .032 * smooth(1.250, 1.295, Y)
    dark = lines(long_ * reach_, .26) * lines(short * near_, .30)
    G = body_at(Y, A, L)
    if open_:
        # The front edge follows the V: the points inside it slide out to its border.
        bottom, wide = v
        x = np.clip((Y - bottom) / (1.318 - bottom), 0, 1) ** .85 * wide
        near = (G[..., 2] > 0) & (np.abs(G[..., 0]) < x) & (Y > bottom)
        G[..., 0] = np.where(near, np.sign(G[..., 0] + 1e-9) * x, G[..., 0])
        for i, j in zip(*np.nonzero(near)):
            G[i, j] = front(G[i, j, 0], Y[i, j], lift) if abs(G[i, j, 0]) > 0 else G[i, j]
    V, T = G.reshape(-1, 3), sheet(G)
    if open_:
        n = near.reshape(-1)
        s = np.sign(V[:, 0] + 1e-9)
        gone = n[T].all(1) | ((n[T].sum(1) >= 2) & (np.abs(s[T].sum(1)) < 3))
        T = T[~gone]
    N = _vertex_normals(V, T)
    if (N * (V * [1, 0, 1])).sum() < 0:
        T, N = T[:, ::-1], -N
    flow = np.stack([(A * .25).ravel(), -Y.ravel(), np.full(len(V), float(pattern)), np.full(len(V), scale)], 1)
    p.add('cloth', V, T, (np.asarray(color) * dark).reshape(-1, 3), trunk_skin, N, flow)
    # Inside, seen between the neck and the collar.
    I = body_at(Y[:9], A[:9], lift - .012 - .032 * smooth(1.250, 1.295, Y[:9]))
    V, T = I.reshape(-1, 3), sheet(I)
    N = _vertex_normals(V, T)
    if (N * (V * [1, 0, 1])).sum() > 0:
        T, N = T[:, ::-1], -N
    behind = V[:, 2] < .02
    p.add('cloth', V, T[behind[T].all(1)], np.asarray(color) * .35 + rgb('#f3e6d2') * .85, trunk_skin, N)


def collar(p, color, lift, width, v=1.02, wide=.115, edge=None, cross=.055, end=.955, flat=.30, order=1, stop=None):
    """The two bands around the neck. The left one lies over the right one, as the living wear it."""
    for s, over in ((-1, 0), (1, 1)):
        up = lift + over * .012 * order
        # A wider band lies outside the narrow one all around the neck: they never cut each other.
        far = max(0, wide - .102)
        k = [np.array([-s * .035, 1.327 - far * .95, -.176 - up - far * .9]), np.array([s * (.082 + far * .9), 1.334 - far * .95, -.140 - up - far * .8]), np.array([s * (wide + .012 + far * .3), 1.324 - far * .95, -.045]), front(s * wide * .97, 1.255, up + .008), front(s * wide * .66, 1.155, up + .002),
             front(s * .010, v + .015, up)]
        if stop is None:
            k += [front(-s * cross, end, up)]
        P = curve(k, 40)
        d = unit(np.gradient(P, axis=0))
        o = P * [1, 0, 1] + [0, 0, .03]
        o[:, 1] = .45 * smooth(1.18, 1.32, P[:, 1])
        V, T = pipe(P, width, 12, flat, up=unit(o))
        u = np.repeat(np.linspace(0, 1, 42), 12)
        p.add('cloth', V, T, color, trunk_skin, flow=np.stack([u, u, np.zeros(len(u)), np.ones(len(u))], 1))
        if edge is not None:
            side = np.cross(d, unit(o)) * (1 if s > 0 else 1)
            V, T = pipe(P + side * width * .92 * s * np.sign(side[8, 0] * s + 1e-9)[None] + unit(o) * width * flat * .35, width * .17, 6, up=unit(o))
            p.add('cloth', V, T, edge, trunk_skin)


def sleeve(p, color, length=.80, r=(.128, .112, .125, .150), back=.05, trim=None, pattern=PLAIN, lining='#efe3d0', bag=.55, seed=1.0, scale=1.0, inner=None):
    """From the shoulder to the wrist; wider and longer behind, where it hangs."""
    n, m = 34, 44
    t = np.concatenate([[-.150, -.146, -.134, -.112, -.080, -.040], np.linspace(.01, length, n - 6)])
    a = np.linspace(0, 2 * np.pi, m, endpoint=False)
    S, A = np.meshgrid(t, a, indexing='ij')
    ro, rf = lerp_table([(-.150, .004, .004), (-.146, .030, .032), (-.134, .055, .060), (-.112, .074, .082), (-.080, .090, .102), (-.04, .102, .116), (.12, r[0] * .96, r[0] * 1.04), (.45, r[1] * 1.14, r[1] * 1.20), (.70, r[2] * 1.02, r[2] * 1.22), (1.0, r[3] * .92, r[3] * 1.35)], S.ravel())
    ro, rf = ro.reshape(S.shape), rf.reshape(S.shape)
    k = smooth(.25, length, S)
    c, s = np.cos(A), np.sin(A)
    fold = creases(S * 1.1, A, seed, .0075) * smooth(.05, .35, S)
    # At the elbow the cloth breaks into rings on the inside.
    fold += .0075 * np.sin(S * 62 + 1.5 * c) * np.exp(-((S - .50) / .12) ** 2) * (.6 - .4 * c)
    # Rings where the arm bends, long folds where the sleeve hangs behind.
    ring = folds(S * 34 + 1.9 * s + .9 * np.sin(A * 2 + seed)) * np.exp(-((S - .46) / .17) ** 2) * (.62 - .38 * c)
    fall = folds(A * 7 + 5 * S + seed + .7 * np.sin(S * 9)) * smooth(.40, length, S) * smooth(.5, -.4, s)
    top = folds(A * 5 + 7 * S + seed * 2) * smooth(-.05, .10, S) * smooth(.42, .22, S)
    fold += .019 * ring + .020 * fall + .010 * top
    x = (ro + fold) * c - .012 * smooth(0, .3, S) - .035 * smooth(.02, -.14, S)
    z = (rf + fold) * s
    z = np.where(z < 0, z * (1 + back * 7 * k), z)
    # The end is cut on a slant: longer behind.
    L = S * ARM + np.where(s < 0, -s, 0) * back * 1.5 * k ** 2
    G = np.array(BONES['armR']) + L[..., None] * AXIS + x[..., None] * OUT + z[..., None] * FRONT
    rows = [G]
    col = np.broadcast_to(rgb(color) if isinstance(color, str) else color, (n, m, 3)) * lines(ring, .34) * lines(fall, .32) * lines(top, .20)
    axis = lambda V: np.array(BONES['armR']) + np.outer((V - np.array(BONES['armR'])) @ AXIS, AXIS)
    uv = np.stack([A * .13, S * ARM], -1)
    cloth(p, G, col, sleeve_skin(bag), pattern, uv, both=True, axis=axis, scale=scale)
    # Inside: a lining that goes back up into the dark.
    end = G[-1]
    mid = end.mean(0)
    I = np.array([end, mid + (end - mid) * .93 - AXIS * .004, mid + (end - mid) * .86 - AXIS * .07, mid + (end - mid) * .55 - AXIS * .16])
    V, T = I.reshape(-1, 3), sheet(I)
    N = _vertex_normals(V, T)
    if (N[m:2 * m] * (V[m:2 * m] - mid)).sum() > 0:
        T, N = T[:, ::-1], -N
    lc = rgb(lining) * np.repeat([1, 1, .75, .4], m)[:, None]
    p.both('cloth', V, T, lc, sleeve_skin(bag), N)
    if trim:
        for q, w in ((-1, .016),):
            P = np.concatenate([end, end[:2]])
            V, T = pipe(P, w, 8, .8, up=unit(P - mid), cap=False)
            p.both('cloth', V, T, rgb(trim), sleeve_skin(bag))
    if inner:
        # The sleeve of the robe below peeks out.
        q = np.array([mid + (end - mid) * f + AXIS * d for f, d in ((.80, -.05), (.82, .018), (.78, .022), (.70, -.05))])
        cloth(p, q, rgb(inner), sleeve_skin(bag), both=True, axis=axis)
    # What is seen of the arm between sleeve and hand.
    P = np.array([np.array(BONES['foreR']) + (PALM - np.array(BONES['foreR'])) * f for f in (.0, .35, .7, .95)])
    V, T = pipe(P, [.074, .073, .068, .062], 12)
    p.both('skin', V, T, (1, 1, 1), 'foreR')


def obi(p, color, cord=None, y=(.845, .995), lift=.028, knot='#f0cf8a', bow=None, pattern=PLAIN, trim=None):
    lo, hi = y
    ys = np.linspace(hi, lo, 9)
    a = np.linspace(0, 2 * np.pi, 52, endpoint=False)
    Y, A = np.meshgrid(ys, a, indexing='ij')
    k = (Y - lo) / (hi - lo)
    L = lift + .010 * np.sin(np.pi * k) + .003 * np.sin(k * 15 + A * 2)
    G = body_at(Y, A, L)
    G = np.concatenate([body_at(np.full(52, hi + .002), a, lift - .022)[None], G, body_at(np.full(52, lo - .002), a, lift - .022)[None]])
    cloth(p, G, rgb(color), trunk_skin, pattern, np.stack([np.tile(a * .24, (11, 1)), np.tile(G[:, :1, 1], (1, 52))], -1))
    if trim:
        for yy in (hi - .012, lo + .012):
            P = body_at(np.full(53, yy), np.linspace(0, 2 * np.pi, 53), lift + .006)
            V, T = pipe(P, .0085, 6, up=(0, 1, 0), cap=False)
            p.add('cloth', V, T, rgb(trim), trunk_skin)
    if cord:
        yy = (lo + hi) / 2
        for d in (-.0075, .0075):
            P = body_at(np.full(53, yy + d), np.linspace(0, 2 * np.pi, 53), lift + .017)
            V, T = pipe(P, .0100, 7, up=(0, 1, 0), cap=False)
            p.add('cloth', V, T, rgb(cord), trunk_skin)
        c = front(0, yy, lift + .030)
        for s in (-1, 1):
            # A flat knot with two short ends.
            V, T = pipe(curve([c + [0, 0, .002], c + [s * .030, .020, .006], c + [s * .046, 0, .003], c + [s * .028, -.016, .006], c + [0, 0, .004]], 14), .0105, 7)
            p.add('cloth', V, T, rgb(cord), 'hips')
            e = c + [s * .020, -.012, .004]
            V, T = pipe(curve([e, e + [s * .016, -.045, .006], e + [s * .020, -.095, .004]], 8), [.009] * 6 + [.014, .012], 7)
            p.add('cloth', V, T, rgb(cord), 'hips')
        V, T = blob(c + [0, 0, .008], (.019, .019, .014))
        p.add('cloth', V, T, rgb(knot), 'hips')
    if bow:
        back_bow(p, bow, (lo + hi) / 2, lift)


def back_bow(p, color, y, lift):
    """Tied behind: two full loops, a knot and two ends."""
    c = body_at(y, np.pi, lift + .035)
    base_, dark = rgb(color), rgb(color) * .86
    for s in (-1, 1):
        t = np.linspace(0, 1, 15)
        k = curve([c + [s * .012, .0, 0], c + [s * .09, .075, -.045], c + [s * .185, .055, -.05], c + [s * .175, -.035, -.045], c + [s * .08, -.03, -.03], c + [s * .012, -.005, -.01]], 15)
        w = .034 + .030 * np.sin(np.pi * t)
        rows = []
        for i in range(15):
            row = []
            for j in np.linspace(-1, 1, 7):
                row.append(k[i] + np.array([0, .25 * j * w[i], -1.0 * j * w[i] * .9 + .004 * np.sin(j * 9)]))
            rows.append(row)
        G = np.array(rows)
        two_sided(p, G, base_, 'hips', .010)
        e = curve([c + [s * .010, -.01, -.02], c + [s * .055, -.10, -.045], c + [s * .080, -.22, -.040]], 8)
        G = np.array([[e[i] + np.array([j * (.022 + .022 * i / 7), 0, -.006 * np.cos(j * 4)]) for j in np.linspace(-1, 1, 6)] for i in range(8)])
        two_sided(p, G, dark, 'hips', .010)
    V, T = blob(c + [0, 0, -.030], (.034, .042, .030), 8, 12)
    p.add('cloth', V, T, base_, 'hips')


def two_sided(p, G, color, skin, thick):
    """A sheet with a thickness, for what is seen from both sides."""
    V, T = G.reshape(-1, 3), sheet(G, False)
    N = _vertex_normals(V, T)
    A, B = V + N * thick / 2, V - N * thick / 2
    p.add('cloth', A, T, color, skin, N)
    p.add('cloth', B, T[:, ::-1], np.asarray(color) * .82, skin, -N)
    r, c = G.shape[:2]
    i = np.arange(r * c).reshape(r, c)
    rim = np.concatenate([i[0], i[1:, -1], i[-1, -2::-1], i[-2:0:-1, 0]])
    R = np.stack([A[rim], B[rim]])
    TT = sheet(R)
    M = _vertex_normals(R.reshape(-1, 3), TT)
    if (M * (R.reshape(-1, 3) - V.mean(0))).sum() < 0:
        TT = TT[:, ::-1]
    p.add('cloth', R.reshape(-1, 3), TT, np.asarray(color) * .92, skin)


def skirt(p, color, trim=None, low=.115, top=.87, flare=(.300, .235), pattern=PLAIN, lining='#efe3d0', edge=.42, seed=0.0, scale=1.0, slim=1.0):
    """A robe wrapped around the legs, one side over the other."""
    n = 24
    ys = np.linspace(top, low, n)
    a = np.linspace(edge, edge + 2 * np.pi, 104)
    Y, A = np.meshgrid(ys, a, indexing='ij')
    k = (top - Y) / (top - low)
    rx, rz = lerp_table([(0, .262, .206), (.18, .290, .230), (.5, .306 * slim, .240), (1, flare[0] + .018, flare[1] + .014)], k.ravel())
    rx, rz = rx.reshape(k.shape), rz.reshape(k.shape)
    # Folds are born at the belt and open towards the hem.
    turn = (A - edge) / (2 * np.pi)
    big_ = folds(A * 9 + 1.1 * np.sin(A * 2 + seed) + k * 1.4 + seed) * smooth(.04, .75, k)
    # The cloth pulled across the front, towards the side where it is tied.
    pull = folds((A - edge) * 9 - k * 13 + seed, 1.2) * smooth(.62, .80, turn) * smooth(.99, .93, turn) * smooth(.75, .30, k) * smooth(.0, .10, k)
    small = folds(A * 19 + seed) * np.exp(-(k / .13) ** 2)
    fold = .031 * big_ + .014 * pull + .009 * small + .006 * k * np.sin(A * 4 - k * 2 + seed * 2)
    # It starts below and ends above, one layer further out.
    wrap = .017 * smooth(.0, 1.0, turn) + .006 * smooth(.985, 1.0, turn)
    n_ = 2.2
    s, c = np.sin(A - k * .06), np.cos(A - k * .06)
    q = (np.abs(s) ** n_ + np.abs(c) ** n_) ** (-1 / n_)
    G = np.stack([s * q * (rx + fold + wrap), Y + .012 * k * np.sin(A * 7 + seed), c * q * (rz + fold + wrap)], -1)
    # The corner in front lifts a little.
    G[..., 1] += .045 * k ** 3 * smooth(.88, 1.0, turn)
    uv = np.stack([turn * 1.7, -Y], -1)
    cloth(p, G, rgb(color) * lines(big_, .34) * lines(pull, .26) * lines(small, .28), skirt_skin(), pattern, uv, closed=False, scale=scale)
    end = G[-1]
    mid = np.array([0, low, 0])
    I = np.array([end, mid + (end - mid) * [.965, 1, .965] + [0, .004, 0], mid + (end - mid) * [.93, 1, .93] + [0, .09, 0], mid + (end - mid) * [.80, 1, .80] + [0, .28, 0]])
    V, T = I.reshape(-1, 3), sheet(I, False)
    N = _vertex_normals(V, T)
    if (N * (V * [1, 0, 1])).sum() > 0:
        T, N = T[:, ::-1], -N
    p.add('cloth', V, T, rgb(lining) * np.repeat([1, .95, .7, .35], 104)[:, None], skirt_skin(), N)
    if trim:
        o = unit(end * [1, 0, 1])
        V, T = pipe(end + [0, .010, 0] - o * .002, .0165, 8, .75, up=o)
        p.add('cloth', V, T, rgb(trim), skirt_skin())
        P = G[:, -1]
        V, T = pipe(P + [0, 0, .001], .0165, 8, .55, up=(0, 0, 1))
        p.add('cloth', V, T, rgb(trim), skirt_skin())


def trousers(p, color, low=.20, r=(.128, .112, .088), pattern=PLAIN, cuff=None, seed=2.0):
    """Close ones, gathered at the shin."""
    n, m = 34, 34
    ys = np.linspace(.86, low, n)
    a = np.linspace(0, 2 * np.pi, m, endpoint=False)
    Y, A = np.meshgrid(ys, a, indexing='ij')
    k = (.86 - Y) / (.86 - low)
    R, x0 = lerp_table([(0, .142, .110), (.2, r[0] * 1.04, .138), (.6, r[1] * 1.10, .153), (.93, r[2] * 1.16, .155), (1, r[2] * 1.10, .155)], k.ravel())
    R, x0 = R.reshape(k.shape), x0.reshape(k.shape)
    f = creases(k * .9, A, seed, .006) + .008 * np.sin(k * 60 + A) * smooth(.72, .95, k) + .006 * np.sin(k * 44 + 1.3 * np.cos(A)) * np.exp(-((k - .55) / .12) ** 2)
    knee = folds(k * 62 + 1.5 * np.cos(A) + .8 * np.sin(A * 2)) * np.exp(-((k - .56) / .15) ** 2) * (.55 - .3 * np.cos(A))
    low_ = folds(k * 88 + np.sin(A * 2 + seed)) * smooth(.74, .95, k)
    f = f + .0095 * knee + .0085 * low_
    G = np.stack([x0 + np.sin(A) * (R + f), Y, np.cos(A) * (R * 1.12 + f) - .012 * k], -1)
    skin = lambda P: {'hips': 1 - smooth(.86, .70, P[:, 1]), 'legR': smooth(.86, .70, P[:, 1]) * smooth(.34, .50, P[:, 1]), 'shinR': 1 - smooth(.34, .50, P[:, 1])}
    cloth(p, G, rgb(color) * lines(knee, .25) * lines(low_, .25), skin, pattern, np.stack([A * .11, -Y], -1), both=True, axis=lambda V: np.stack([np.full(len(V), .15), V[:, 1], np.zeros(len(V))], 1))
    V, T = blob((0, .80, 0), (.19, .115, .165), 8, 16)
    p.add('cloth', V, T, rgb(color) * .9, 'hips')
    if cuff:
        P = np.stack([.155 + np.sin(np.linspace(0, 2 * np.pi, 27)) * (r[2] * 1.16 + .002), np.full(27, low + .012), np.cos(np.linspace(0, 2 * np.pi, 27)) * (r[2] * 1.28 + .002) - .012], 1)
        V, T = pipe(P, .016, 7, cap=False, up=(0, 1, 0))
        p.both('cloth', V, T, rgb(cuff), 'shinR')


def hakama(p, color, low=.115, seed=0.0):
    """Wide pleated trousers: five deep pleats in front, sharp as if pressed."""
    n, m = 22, 74
    ys = np.linspace(.90, low, n)
    a = np.linspace(0, 2 * np.pi, m, endpoint=False)
    Y, A = np.meshgrid(ys, a, indexing='ij')
    k = (.90 - Y) / (.90 - low)
    rx, rz, x0 = lerp_table([(0, .150, .205, .122), (.25, .168, .218, .138), (.6, .180, .222, .165), (1, .196, .238, .184)], k.ravel())
    rx, rz, x0 = (q.reshape(k.shape) for q in (rx, rz, x0))
    saw = ((A * 9 / (2 * np.pi)) % 1.0)
    pleat = np.where(saw < .80, saw / .80, (1 - saw) / .20) - .5
    f = pleat * (.013 + .026 * k)
    x = np.sin(A) * (rx + f)
    # The two legs touch without entering each other.
    G = np.stack([np.maximum(x0 + x, .006 + .010 * k), Y + .006 * k * np.sin(A * 9), np.cos(A) * (rz + f)], -1)
    skin = lambda P: {'hips': 1 - smooth(.86, .62, P[:, 1]) * .92, 'legR': smooth(.86, .62, P[:, 1]) * .92 * smooth(.22, .52, P[:, 1]), 'shinR': .92 * (1 - smooth(.22, .52, P[:, 1]))}
    shade = rgb(color)[None, None] * (1 + .30 * pleat[..., None])
    axis = lambda V: np.stack([np.full(len(V), .16), V[:, 1], np.zeros(len(V))], 1)
    cloth(p, G, np.clip(shade, 0, 1), skin, STRIPES, np.stack([A * .2, -Y], -1), both=True, axis=axis)
    end = G[-1]
    mid = np.array([.18, low, 0])
    I = np.array([end, mid + (end - mid) * .96 + [0, .004, 0], mid + (end - mid) * .88 + [0, .10, 0], mid + (end - mid) * .55 + [0, .25, 0]])
    V, T = I.reshape(-1, 3), sheet(I)
    N = _vertex_normals(V, T)
    if (N * (V - axis(V))).sum() > 0:
        T, N = T[:, ::-1], -N
    p.both('cloth', V, T, rgb(color) * np.repeat([.8, .7, .5, .3], m)[:, None], skin, N)
    # The front board with its two ties.
    for s in (-1, 1):
        P = curve([front(s * .235, .905, .035), front(s * .12, .885, .045), front(s * .012, .870, .050)], 9)
        V, T = pipe(P, .017, 8, .45, up=(0, 0, 1))
        p.add('cloth', V, T, rgb(color) * 1.18, 'hips')
    c = front(0, .872, .058)
    for s in (-1, 1):
        V, T = pipe(curve([c, c + [s * .034, .024, .010], c + [s * .062, .004, .006], c + [s * .036, -.012, .008], c], 13), .013, 7, .7)
        p.add('cloth', V, T, rgb(color) * 1.22, 'hips')
        V, T = pipe(curve([c, c + [s * .022, -.06, .010], c + [s * .030, -.15, .012]], 8), .0135, 7, .5)
        p.add('cloth', V, T, rgb(color) * 1.12, 'hips')
    V, T = blob(c + [0, 0, .008], (.020, .019, .014))
    p.add('cloth', V, T, rgb(color) * 1.25, 'hips')


def coat(p, color, low=.47, gap=.34, trim=None, band='#e9dcc0', pattern=PLAIN, lift=.040, flare=.055, lining='#efe3d0', width=.032, seed=0.4, edge=None, closed_at=None, hem=None, scale=1.0):
    """A jacket open in front, its collar running down both edges."""
    n, m = 38, 100
    ys = np.concatenate([np.linspace(1.320, 1.16, 9), np.linspace(1.13, low, n - 9)])
    u = np.linspace(0, 1, m)
    table = [*BODY[:-1], (.80, .276, .216, 0), (.60, .300, .236, 0), (low - .01, .300 + flare, .236 + flare, 0)]
    # How far the edges stand from the middle: closed at the neck's V, open below.
    half = np.interp(ys, [low, .80, .95, 1.06, 1.20, 1.32], [gap * 1.10, gap, gap * .92, gap * .95, gap * 1.45, 1.35])
    if closed_at:
        half = np.interp(ys, [low, .80, closed_at, 1.06, 1.20, 1.32], [.10, .03, -.02, .22, .62, 1.35])
    rows, dark = [], []
    for y, g in zip(ys, half):
        a = g + (2 * np.pi - 2 * g) * u
        k = smooth(.95, low, y)
        L = lift + creases(np.full(m, y * 1.1), a, seed, .005) * smooth(1.27, 1.1, y) + .004 * k * np.sin(a * 6 + seed)
        fall = folds(a * 9 + 1.2 * np.sin(a * 2 + seed) + (1 - y) * 2.2) * smooth(1.0, low, y)
        slant = folds(np.abs(np.sin(a)) * 13 - (1.22 - y) * 17 * np.sign(np.cos(a)) + seed + .8 * np.sin(y * 19), 1.2) * smooth(1.26, 1.10, y) * smooth(.62, .92, y) * smooth(.25, .7, np.abs(np.cos(a)))
        L = L + .030 * fall + .0120 * slant
        dark.append(lines(fall, .34) * lines(slant, .13))
        rows.append(body_at(np.full(m, y), a, L, table))
    G = np.array(rows)
    A = np.array([g + (2 * np.pi - 2 * g) * u for g in half])

    def skin(P):
        w = trunk_skin(P)
        k = smooth(.84, .54, P[:, 1]) * .82
        side = smooth(-.13, .13, P[:, 0])
        return {**{b: x * (1 - k) for b, x in w.items()}, 'legR': k * side, 'legL': k * (1 - side)}
    uv = np.stack([A * .27, -np.tile(ys[:, None], (1, m))], -1)
    cloth(p, G, rgb(color) * np.array(dark), skin, pattern, uv, closed=False, scale=scale)
    # Inside, seen where it opens and below the hem.
    few = [*range(8, n - 1, 2), n - 1]
    I = np.array([body_at(np.full(m, ys[i]), A[i], lift - .016, table) for i in few])
    V, T = I.reshape(-1, 3), sheet(I, False)
    N = _vertex_normals(V, T)
    if (N * (V * [1, 0, 1])).sum() > 0:
        T, N = T[:, ::-1], -N
    p.add('cloth', V, T, rgb(lining), skin, N)
    end = G[-1]
    R = np.stack([end, I[-1]])
    V, T = R.reshape(-1, 3), sheet(R, False)
    p.add('cloth', V, T if _vertex_normals(V, T)[:, 1].mean() < 0 else T[:, ::-1], rgb(color) * .8, skin)
    if trim:
        V, T = pipe(end + [0, .012, 0], .015, 8, .7, up=unit(end * [1, 0, 1]))
        p.add('cloth', V, T, rgb(trim), skin)
    # One band goes all around the neck and down both edges.
    left, right = G[::-1, -1], G[:, 0]
    neck = curve([left[-1], [-.088, 1.342, -.135 - lift * .6], [0, 1.338, -.182 - lift * .6], [.088, 1.342, -.135 - lift * .6], right[0]], 11)[1:-1]
    P = np.concatenate([left[::1], neck, right])
    # Points at an even pace, then rounded: the cloth has no corners where it climbs on the shoulder.
    way = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    P = np.stack([np.interp(np.linspace(0, way[-1], 96), way, P[:, i]) for i in range(3)], 1)
    for _ in range(14):
        P[1:-1] = P[1:-1] * .5 + (P[:-2] + P[2:]) * .25
    o = unit(np.stack([P[:, 0] * .8, .55 * smooth(1.16, 1.33, P[:, 1]), P[:, 2] + .04], 1))
    V, T = pipe(P + o * .012, width, 10, .30, up=o)
    p.add('cloth', V, T, rgb(band), skin)
    if edge:
        d = unit(np.gradient(P, axis=0))
        side = np.cross(d, o)
        for q in (-1, 1):
            V, T = pipe(P + o * .019 + side * width * .86 * q, .0055, 6, up=o)
            p.add('cloth', V, T, rgb(edge), skin)
    return G


def crest(p, c, r, color, turn, bone):
    """A small family crest embroidered on the cloth."""
    flower(p, c, r, rgb(color), rgb(color) * .8, turn, bone)


def outfit_haori():
    p = Part('outfit-haori-5')
    trunk(p, rgb('#efe2c8'), .012, cols=60)
    collar(p, rgb('#fbf5e8'), .010, .026, wide=.098, v=1.06, stop=1)
    collar(p, rgb('#d9c49c'), .020, .031, wide=.112)
    obi(p, '#a65f3e', '#f0c878', trim='#e3b878', lift=.012)
    trousers(p, '#4a5160', cuff='#383e4c')
    coat(p, '#2f6f62', low=.46, lift=.050, trim='#6fae9c', band='#24574e', edge='#8fc4ae', lining='#d8b27a', pattern=HEMP)
    sleeve(p, '#2f6f62', trim='#6fae9c', lining='#d8b27a', pattern=HEMP, inner='#efe2c8')
    # The cord that holds the jacket, with its tassel.
    a, b = front(-.092, 1.055, .062), front(.092, 1.055, .062)
    for s, e in ((-1, a), (1, b)):
        V, T = pipe(curve([e, [s * .05, 1.035, e[2] + .022], [0, 1.030, e[2] + .030]], 9), .0085, 7)
        p.add('cloth', V, T, rgb('#f4ead2'), 'chest')
        V, T = pipe(curve([[0, 1.030, a[2] + .030], [s * .014, .99, a[2] + .034], [s * .018, .945, a[2] + .034]], 7), [.007, .007, .007, .008, .013, .014, .010], 8)
        p.add('cloth', V, T, rgb('#f4ead2'), 'chest')
    V, T = blob([0, 1.030, a[2] + .033], (.017, .017, .014))
    p.add('cloth', V, T, rgb('#e9b949'), 'chest')
    return p


def outfit_happi():
    p = Part('outfit-happi-5')
    trunk(p, rgb('#f6efe2'), .010, v=(1.04, .11), cols=60)
    collar(p, rgb('#fbf5e8'), .012, .026, wide=.105)
    trousers(p, '#3b3440', cuff='#2b2630')
    coat(p, '#cf4a34', low=.50, closed_at=.92, trim='#fbeed6', band='#2c2733', edge='#fbeed6', lining='#8f2f28', pattern=WAVES, lift=.030, flare=.045, width=.036)
    obi(p, '#e2ab4a', None, y=(.865, .945), lift=.056, pattern=PLAIN)
    c = front(0, .905, .075)
    for s in (-1, 1):
        V, T = pipe(curve([c, c + [s * .040, .034, .012], c + [s * .078, .010, .006], c + [s * .044, -.012, .010], c], 13), .017, 8, .75)
        p.add('cloth', V, T, rgb('#efbd5e'), 'hips')
        V, T = pipe(curve([c, c + [s * .028, -.07, .012], c + [s * .040, -.155, .010]], 9), [.014] * 6 + [.017, .020, .018], 8, .6)
        p.add('cloth', V, T, rgb('#dba33f'), 'hips')
    V, T = blob(c + [0, 0, .010], (.025, .024, .018))
    p.add('cloth', V, T, rgb('#f6cc72'), 'hips')
    sleeve(p, '#cf4a34', length=.62, r=(.13, .125, .15, .165), back=.03, trim='#fbeed6', lining='#8f2f28', pattern=PLAIN, bag=.3)
    return p


def outfit_hakama():
    p = Part('outfit-hakama-5')
    trunk(p, rgb('#f0e6d2'), .014, low=.895)
    collar(p, rgb('#ffffff'), .010, .026, wide=.098, v=1.06, stop=1)
    collar(p, rgb('#e6d6b8'), .020, .032, edge=rgb('#b0825c'))
    obi(p, '#6b4a45', None, y=(.90, .985), lift=.026)
    hakama(p, '#3a5280')
    sleeve(p, '#f0e6d2', trim='#b98a62', lining='#cdbb97', pattern=PLAIN, r=(.128, .118, .14, .165), back=.065)
    return p


def robe(name, color, trim, inner, belt, cord, pattern, bow, lining, seed=0.0, scale=1.0, beltpattern=HEMP, big=1.0):
    p = Part('outfit-' + name + '-5')
    trunk(p, rgb(color), .014, pattern=pattern, seed=seed, scale=scale)
    collar(p, rgb('#fffaf0'), .008, .026, wide=.094, v=1.07, stop=1)
    collar(p, rgb(inner), .029, .032, wide=.102)
    collar(p, rgb(trim), .014, .037, wide=.136, v=.995, cross=.075)
    obi(p, belt, cord, y=(.825, 1.0), bow=bow, pattern=beltpattern, trim=None)
    skirt(p, color, trim, pattern=pattern, lining=lining, seed=seed, scale=scale)
    sleeve(p, color, trim=trim, lining=lining, pattern=pattern, r=(.128, .116, .14, .170), back=.085 * big, bag=.8, seed=1 + seed, scale=scale, inner='#fffaf0')
    return p


def outfit_kimono():
    return robe('kimono', '#d9798c', '#8e3f5c', '#f9e3c8', '#5f8f82', '#f2cf7c', SAKURA, '#6c9c8e', '#fbe6e0')


def outfit_yukata():
    return robe('yukata', '#3f6fa3', '#dfe9f2', '#dfe9f2', '#e8a93f', '#fff3d6', YUKATA, '#eeb552', '#e6eef5', 1.3, beltpattern=PLAIN)


def outfit_kitsune_robe():
    p = robe('kitsune_robe', '#f7eedd', '#c83a34', '#c83a34', '#c83a34', '#f2c65a', FLAMES, '#d4463c', '#e8b9a0', 2.2)
    # A gold bell on the belt.
    c = front(.135, .80, .075)
    V, T = blob(c, (.034, .034, .034), 9, 14)
    p.add('gold', V, T, rgb('#f2bf4a'), 'hips')
    V, T = pipe(curve([c + [-.035, .075, -.012], c + [-.012, .05, .002], c + [0, .03, 0]], 6), .008, 6)
    p.add('cloth', V, T, rgb('#f2c65a'), 'hips')
    V, T = pipe(np.stack([c[0] + np.cos(np.linspace(0, 2 * np.pi, 15)) * .0345, np.full(15, c[1] - .004), c[2] + np.sin(np.linspace(0, 2 * np.pi, 15)) * .0345], 1), .0045, 5, cap=False, up=(0, 1, 0))
    p.add('gold', V, T, rgb('#d99a2e'), 'hips')
    return p


def outfit_starlight_robe():
    return robe('starlight_robe', '#43356f', '#b79be0', '#d9c8f2', '#e2b44e', '#fff1c4', STARS, '#ecc566', '#8f7cc4', 3.1, beltpattern=PLAIN)


PARTS = {'base': base, 'base-strong': lambda: base(1), **{k.replace('outfit_', 'outfit-', 1): f for k, f in list(globals().items()) if k.startswith('outfit_')}}

if __name__ == '__main__':
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    wanted = sys.argv[2:] or list(PARTS)
    ground = base()
    for w in wanted:
        part = PARTS[w]() if not w.startswith('base') else base(w == 'base-strong')
        # Hair darkens hair and head darkens hair; clothes are shaded by the head above them. The base is seen with everything.
        part.save(out, [] if w.startswith('base') else [ground])

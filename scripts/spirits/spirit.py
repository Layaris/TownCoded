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
from sculpt import Creature, CUT as CARVE, Glb, _linear, _vertex_normals, curve, field, mix, rgb, smooth, unit  # noqa: E402

# --- bones ------------------------------------------------------------------------------------------------------------
BONES = {
    'hips': (0, .80, 0), 'chest': (0, .93, 0), 'head': (0, 1.37, -.02),
    'armL': (-.29, 1.185, -.01), 'foreL': (-.445, .87, .005), 'cuffL': (-.51, .74, 0),
    'armR': (.29, 1.185, -.01), 'foreR': (.445, .87, .005), 'cuffR': (.51, .74, 0),
    'legL': (-.15, .774, 0), 'shinL': (-.155, .42, .01), 'legR': (.15, .774, 0), 'shinR': (.155, .42, .01),
    'tailL': (-.50, 2.0, -.12), 'tailR': (.50, 2.0, -.12), 'back1': (0, 1.62, -.44), 'back2': (0, 1.18, -.47),
    'sideL': (-.50, 1.62, .08), 'sideR': (.50, 1.62, .08),
}
NAMES = list(BONES)
PALM = np.array([.59, .57, .04])


class Part:
    """Meshes of one file. Each keeps its kind: how the game paints it."""

    def __init__(self, name):
        self.name, self.bits = name, []

    def add(self, kind, V, T, color, skin, N=None, flow=None, ao=True):
        V, T = np.asarray(V, float), np.asarray(T, int)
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
            g.json['meshes'].append(dict(name=kind, primitives=[dict(attributes=a, indices=i, material=len(g.json['materials']) - 1)]))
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
CENTER = np.array([0, 1.80, -.02])


def skull():
    c = Creature('head')
    c.bone('root', None, (0, 0, 0))
    B = 'root'
    c.ball((0, 1.83, -.03), (.535, .445, .485), B, .10)
    # Temples to cheeks to a small chin: a heart seen from the front, soft from the side.
    c.ball((.175, 1.63, .10), (.285, .215, .305), B, .13, mirror=True)
    c.ball((0, 1.49, .185), (.200, .130, .190), B, .13)
    c.ball((0, 1.412, .245), (.085, .055, .085), B, .10)
    # The front of the face is a gentle plate, so the eyes sit on it and not on a ball.
    c.ball((0, 1.70, .155), (.40, .26, .315), B, .14)
    c.ball((0, 1.592, .462), (.020, .018, .030), B, .055, tag='nose')
    return c


def ears(c):
    c.ball((.525, 1.645, -.03), (.045, .105, .075), 'root', .045, tag='ear', turn=(0, 22, -10), mirror=True)
    c.ball((.572, 1.655, .004), (.030, .066, .043), 'root', .025, tag='shell', op=CARVE, turn=(0, 22, -10), mirror=True)
    c.ball((.545, 1.635, -.005), (.014, .03, .018), 'root', .02, tag='ear', mirror=True)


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


SKULL = skull()


def on_skull(d, lift=0.0):
    d = np.atleast_2d(np.asarray(d, float))
    return SKULL.on_body(np.tile(CENTER, (len(d), 1)), d, 0) + unit(d) * np.reshape(lift, (-1, 1))


def base():
    p = Part('base')
    c = skull()
    ears(c)
    V, T, N = surface(c, .016, 5600)
    near_ear = smooth(.02, -.004, c.near(V, 'ear'))
    tone = np.ones((len(V), 3))
    tone *= mix(np.ones(3), np.array([1.05, .86, .82]), near_ear)
    # Warmth where the skin is thin: tip of the nose and chin.
    tone *= mix(np.ones(3), np.array([1.05, .90, .87]), .55 * np.exp(-((V[:, 0] / .05) ** 2 + ((V[:, 1] - 1.592) / .035) ** 2)) * (N[:, 2] > 0))
    p.add('face', V, T, tone, 'head', N)
    c = Creature('neck')
    c.bone('root', None, (0, 0, 0))
    c.cone((0, 1.10, -.035), (0, 1.40, -.03), .112, .098, 'root', .05)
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
    c.cone(at(-.27, 0, 0), at(-.05, 0, 0), .060, .052, 'root', .03)
    c.ball(at(.015, .0, 0), (.052, .070, .074), 'root', .045, turn=(0, 0, 20))
    for i in range(4):
        z = .058 - i * .039
        l = (.95, 1.08, 1.02, .82)[i]
        k = [at(.045, z, .004), at(.045 + .055 * l, z * 1.04, -.004), at(.045 + .093 * l, z * 1.0, -.028), at(.045 + .108 * l, z * .96, -.055)]
        c.chain(k, (.026, .0245, .0225, .0195), ('root',), .012)
    c.chain([at(-.015, .055, -.012), at(.030, .098, -.028), at(.075, .108, -.042)], (.030, .026, .020), ('root',), .02)
    V, T, N = surface(c, .0085, 1500)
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
def on_hair(d, lift=0.0):
    """Hair has a volume of its own: the crown is rounder than the skull below it."""
    d = np.atleast_2d(np.asarray(d, float))
    up = unit(d)[:, 1:2]
    return on_skull(d, np.reshape(lift, (-1, 1)) + .085 * np.clip(up, 0, 1) ** 2.2)


class Hair:
    def __init__(self, name, seed=3):
        self.part = Part('hair-' + name)
        self.r = np.random.default_rng(seed)
        self.V, self.T, self.C, self.F, self.n = [], [], [], [], 0

    @staticmethod
    def dir(phi, th):
        """phi: 0 forward, 90 to the right of the picture (+x), 180 behind; th: 90 straight up."""
        phi, th = np.radians(phi), np.radians(th)
        return np.stack(np.broadcast_arrays(np.sin(phi) * np.cos(th), np.sin(th), np.cos(phi) * np.cos(th)), -1)

    def on(self, phi, th, lift=.03):
        return on_hair(self.dir(phi, th), lift)[0]

    def cap(self, line, lift=.030, tone=.62, flow=None):
        """The hair right on the skull: under the locks nobody sees skin. `line(phi)` is the lowest elevation it reaches."""
        n = 56
        phi = np.linspace(0, 360, n, endpoint=False)
        rows = []
        lo = np.array([line(x if x <= 180 else 360 - x) for x in phi])
        for k in np.linspace(0, 1, 15):
            th = 90 + (lo - 90) * k
            rows.append(on_hair(self.dir(phi, th), lift * min(1, (1.02 - k) * 7)))
        G = np.array(rows)
        d = np.gradient(G, axis=0)
        V, T = G.reshape(-1, 3), sheet(G)
        self._add(V, T, np.full(len(V), tone), unit(d).reshape(-1, 3), np.tile(np.linspace(0, 9, n), 15))

    def _add(self, V, T, tone, flow, across):
        self.V.append(V); self.T.append(np.asarray(T)[:, ::-1] + self.n); self.C.append(tone); self.F.append(np.concatenate([flow, np.reshape(across, (-1, 1))], 1))
        self.n += len(V)

    def lock(self, pts, w, h=None, n=13, tip=1.0, root=.55, sides=8, tone=1.0, twist=0, out=None, fat=.42, sharp=1.35, waves=None):
        """One lock: thick in the middle, a point at the end. Flat below, a soft ridge above."""
        h = w * .42 if h is None else h
        p = curve(pts, n)
        if not waves and out is None:
            fine = curve(pts, 80)
            p = fine[np.round((1 - (1 - np.linspace(0, 1, n)) ** 1.45) * 79).astype(int)]
        if waves:
            size, turns, start = waves
            t = np.linspace(0, 1, n)
            d = unit(np.gradient(p, axis=0))
            o = unit(p - CENTER * [1, 0, 1] - [0, 1.7, 0])
            s = unit(np.cross(d, o))
            o = np.cross(s, d)
            k = (size * smooth(0, .22, t) * (1 - .25 * t))[:, None]
            a = (turns * 2 * np.pi * t + start)[:, None]
            p = p + (np.cos(a) * s + np.sin(a) * o * .8) * k
        d = unit(np.gradient(p, axis=0))
        t = np.linspace(0, 1, n) if waves or out is not None else 1 - (1 - np.linspace(0, 1, n)) ** 1.45
        prof = (root + (1 - root) * smooth(0, .38, t)) * np.maximum(1 - np.maximum((t - fat) / (1 - fat), 0) ** sharp, 0) ** (1.0 * tip)
        prof = np.maximum(prof, .015)
        rows, flows, tones, acr = [], [], [], []
        shift = self.r.uniform(0, 40)
        lum = tone * self.r.uniform(.94, 1.06)
        ref = None
        for i in range(n):
            o = p[i] - CENTER if out is None else np.asarray(out, float) if np.ndim(out) == 1 else out[i]
            o = unit(o - d[i] * (o @ d[i]))
            if ref is not None:
                o = unit(o * .55 + unit(ref - d[i] * (ref @ d[i])) * .45)
            ref = o
            if twist:
                a = np.radians(twist) * t[i]
                o = o * np.cos(a) + np.cross(d[i], o) * np.sin(a)
            s = np.cross(d[i], o)
            a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
            x, y = np.cos(a), np.sin(a)
            y = np.where(y > 0, np.abs(y) ** .8, -.42 * np.abs(y))
            rows.append(p[i] + (x[:, None] * s * w + y[:, None] * o * h) * prof[i])
            flows.append(np.repeat(d[i:i + 1], sides, 0))
            tones.append(lum * (spin(.80, 1.10, t[i])) * (1 - .30 * (y < -.05)) * (1 - .12 * np.abs(x) ** 3))
            acr.append(shift + x * prof[i] * w * 60)
        rows = [np.repeat(p[:1], sides, 0), *rows]
        flows, tones, acr = [flows[0], *flows], [tones[0], *tones], [acr[0], *acr]
        G = np.array(rows)
        self._add(G.reshape(-1, 3), sheet(G), np.concatenate(tones), np.concatenate(flows), np.concatenate(acr))

    def tuft(self, pts, w, kids=2, spread=.5, **k):
        """A lock with smaller ones leaving its sides, so the end is ragged like real hair."""
        self.lock(pts, w, **k)
        pts = np.asarray(pts, float)
        for i in range(kids):
            side = -1 if i % 2 else 1
            q = pts.copy()
            d = unit(pts[-1] - pts[-2])
            o = unit(pts[-1] - CENTER)
            s = unit(np.cross(d, o))
            r = self.r.uniform(.75, 1.15)
            f = np.linspace(0, 1, len(q))[:, None] ** 1.3
            q = q + s * side * w * (.42 + spread * f) * r - (pts[-1] - pts[-2]) * f * self.r.uniform(.12, .42) + o * f * w * self.r.uniform(-.1, .22)
            self.lock(q, w * self.r.uniform(.42, .6), **{**k, 'h': k.get('h') and k['h'] * .8})

    def finish(self, skin):
        V, T = np.concatenate(self.V), np.concatenate(self.T)
        N = _vertex_normals(V, T)
        tone = np.concatenate(self.C)
        self.part.add('hair', V, T, np.repeat(tone[:, None], 3, 1), skin, N, np.concatenate(self.F))
        return self.part


HEAD = lambda P: {'head': np.ones(len(P))}


def crown(h, phi, th0, spread=16):
    """Where a lock that ends towards phi leaves the whorl."""
    c = unit(h.dir(180, 70) + h.dir(phi, 40) * np.sin(np.radians(spread)))
    return c


def comb(h, phi, end, lift=(.028, .05, .055), tail=None, mid=.5, start=None):
    """Points of a lock combed from the crown to the elevation `end` at phi, then free along `tail`."""
    a = crown(h, phi, 0) if start is None else unit(np.asarray(start, float))
    b = h.dir(phi, end)
    m = unit(a * (1 - mid) + b * mid + np.array([0, .10, 0]))
    q = unit(a * .22 + b * .78)
    pts = [on_hair(a, lift[0])[0], on_hair(m, lift[1])[0], on_hair(q, lift[2])[0], on_hair(b, lift[2])[0]]
    if tail is not None:
        for t in np.atleast_2d(tail):
            pts.append(pts[-1] + t)
    return pts


def around(phi, out, down, side=0.0):
    """A step for the free end of a lock: away from the head, down, sideways."""
    a = np.radians(phi)
    return np.array([np.sin(a) * out + np.cos(a) * side, -down, np.cos(a) * out - np.sin(a) * side])


def fringe(h, ends, part=-14, top=58, w=.085, lift=.065, tone=1.0, kids=1, h_=.034, swoop=0.0):
    """Locks over the forehead from a parting. ends: (phi, elevation where the tip is)."""
    for phi, end in ends:
        s = h.dir(part + (phi - part) * .30, top + 8)
        a, b = s, h.dir(phi + swoop, end)
        m = unit(a * .55 + b * .45)
        q = unit(a * .2 + b * .8)
        pts = [on_hair(a, .035)[0], on_hair(m, lift + .02)[0], on_hair(q, lift + .012)[0], on_hair(b, lift * .72)[0]]
        h.tuft(pts, w * h.r.uniform(.9, 1.1), kids=kids, h=h_, tone=tone, spread=.35, root=.5, fat=.45)


def line_short(phi):
    return np.interp(phi, [0, 35, 58, 74, 92, 118, 150, 180], [34, 31, 20, -4, 6, -26, -36, -38])


def hair_spiky():
    h = Hair('spiky', 5)
    h.cap(line_short)
    # Low back and sides, short and close.
    for row, (end, w) in enumerate(((-30, .085), (-14, .095), (4, .10))):
        for phi in np.arange(100 + row * 7, 262 - row * 5, 20):
            low = end + (12 if abs(phi - 180) > 62 else 0)
            h.tuft(comb(h, phi, low, (.03, .045, .045 + row * .014), around(phi, .05 + .03 * row, .055)), w, kids=1, h=.034, tone=.90 + row * .04)
    for s in (-1, 1):
        for phi, end, out, w in ((74, -6, .012, .055), (84, 6, .035, .07), (96, 4, .05, .075)):
            h.tuft(comb(h, s * phi, end, (.03, .05, .045), around(s * phi, out, .07)), w, kids=1, h=.028)
    # The spikes: back ones first, each row steeper and shorter towards the forehead.
    rows = [((128, 180, 232), 24, .30, .16), ((100, 152, 208, 260), 42, .36, .175), ((64, 122, 180, 238, 296), 57, .36, .17), ((30, 90, 180, 270, 330), 73, .34, .155)]
    for phis, th, long, w in rows:
        for phi in phis:
            phi = phi + h.r.uniform(-5, 5)
            d = h.dir(phi, th)
            a = on_hair(unit(d + h.dir(0, 60) * .25), .01)[0]
            b = on_hair(d, .07)[0]
            L = long * h.r.uniform(.86, 1.14)
            go = unit(d * .75 + np.array([0, .42, -.10]))
            h.tuft([a, b, b + go * L * .55 + d * .03, b + go * L + np.array([0, .03, -.04])], w, kids=1, h=w * .52, spread=.6, root=.8, fat=.22, sharp=1.15)
    # The fringe: big points over the forehead, one falls between the eyes.
    fringe(h, [(-60, 6), (-43, 9), (-26, 8), (-6, 3), (14, 10), (32, 7), (50, 9), (64, 3)], part=10, w=.096, kids=2, lift=.080, h_=.050)
    for phi, th, x in ((-20, 60, -.05), (18, 62, .05), (0, 66, 0)):
        b = h.on(phi, th, .05)
        h.tuft([h.on(phi, 78, .0), b, b + [x, .13, .07], b + [x * 2.2, .25, .10]], .085, kids=2, h=.045, fat=.25, root=.8)
    return h.finish(HEAD)


def hair_messy():
    h = Hair('messy', 11)
    h.cap(line_short)
    r = h.r
    for row, (end, w, out) in enumerate(((-37, .09, .05), (-22, .10, .075), (-4, .105, .09), (16, .105, .09))):
        for phi in np.arange(88 + row * 8, 276 - row * 8, 21):
            phi = phi + r.uniform(-5, 5)
            low = end + (16 if abs(phi - 180) > 64 else 0)
            sw = r.uniform(-.05, .05)
            h.tuft(comb(h, phi, low, (.03, .06, .055 + row * .016), [around(phi, out * .5, .045, sw), around(phi, out, .02 - .01 * row, sw * 1.5)]), w, kids=2, h=.04, tone=.88 + row * .05)
    for s in (-1, 1):
        for phi, end, out, w in ((71, -12, .01, .05), (80, 0, .045, .068), (93, -2, .07, .07)):
            h.tuft(comb(h, s * phi, end, (.03, .055, .05), [around(s * phi, out, .06), around(s * phi, out, .015)]), w, kids=1, h=.03)
    for phi in np.arange(0, 360, 36):
        phi += r.uniform(-9, 9)
        a = h.dir(phi + 40, 80)
        p = [on_hair(a, .03)[0], on_hair(h.dir(phi + 12, 62), .085)[0], on_hair(h.dir(phi, 46), .10)[0]]
        p.append(p[-1] + around(phi, .07, .0, r.uniform(-.06, .06)))
        h.tuft(p, .10, kids=2, h=.045, tone=1.02)
    fringe(h, [(-62, 2), (-46, 5), (-30, 4), (-13, 0), (4, 7), (22, 3), (40, 5), (58, 1)], part=22, w=.094, kids=2, lift=.076, h_=.048, swoop=-3)
    # Two that never stay down.
    for phi, x, z in ((150, .05, -.05), (205, -.06, -.02)):
        b = h.on(phi, 80, .04)
        h.lock([b + [0, -.05, 0], b + [x * .3, .05, 0], b + [x, .12, z * .6], b + [x * 2.3, .13, z * 1.4]], .036, h=.02, fat=.3)
    return h.finish(HEAD)


def hair_bob():
    h = Hair('bob', 2)
    line = lambda phi: np.interp(phi, [0, 35, 56, 72, 90, 120, 180], [33, 30, 16, -20, -34, -40, -42])
    h.cap(line)
    # Smooth curtains that turn in below the jaw; the inner row fills, the outer one shines.
    for row, (n, w, lift, drop) in enumerate(((13, .125, .045, .15), (12, .13, .085, .125))):
        for phi in np.linspace(70 + row * 6, 290 - row * 6, n):
            k = np.sin(np.radians(phi / 2)) ** 2
            end = 0 - 6 * k
            t = [around(phi, .006, drop * 1.0), around(phi, -.010, drop * .95), around(phi, -.045, drop * .55), around(phi, -.05, .02)]
            h.tuft(comb(h, phi, end, (.03, .07 + row * .02, lift + .03), t), w, kids=1, h=.036, tone=.84 + row * .16, spread=.12, fat=.72, sharp=2.2, n=18)
    for s in (-1, 1):
        # Beside the face, a little longer.
        h.tuft(comb(h, s * 60, 6, (.03, .075, .06), [around(s * 66, .02, .13), around(s * 62, -.02, .12), around(s * 52, -.03, .05)], start=h.dir(s * 40, 72)), .070, kids=1, h=.034, fat=.62, n=14)
    fringe(h, [(-60, 1), (-44, 6), (-28, 9), (-12, 7), (4, 10), (20, 7.5), (36, 8), (50, 4), (62, 0)], part=0, top=64, w=.088, kids=1, lift=.066, h_=.040)
    return h.finish(HEAD)


def back_skin(P):
    """Long hair: the more it falls, the more it follows its own bones."""
    y, z = P[:, 1], P[:, 2]
    behind = smooth(.02, -.16, z)
    a, b = smooth(1.62, 1.36, y), smooth(1.24, .98, y)
    side = (1 - behind) * smooth(1.60, 1.35, y) * smooth(.30, .42, np.abs(P[:, 0]))
    one = behind * a
    return {'head': 1 - one - side, 'back1': one * (1 - b), 'back2': one * b, 'sideL': side * (P[:, 0] < 0), 'sideR': side * (P[:, 0] > 0)}


def parted(h, w=.080, first=8):
    """A parting in the middle: curtains on both sides of the forehead."""
    for s in (-1, 1):
        for i, (phi, end) in enumerate(((22, 20), (36, 13), (50, 5), (62, -3))):
            a = h.dir(s * 5, 70 - i * 2)
            m = h.dir(s * (phi * .62), 52)
            q = h.dir(s * (phi * .95), end + 14)
            pts = [on_hair(a, .04)[0], on_hair(m, .080)[0], on_hair(q, .075)[0], on_hair(h.dir(s * (phi + 5), end), .055)[0]]
            h.tuft(pts, w, kids=1, h=.038, spread=.25, fat=.55)


def hair_long():
    h = Hair('long', 8)
    h.cap(lambda phi: np.interp(phi, [0, 14, 35, 56, 72, 90, 120, 180], [52, 42, 28, 12, -22, -34, -40, -42]))
    for row, (n, w, lift, tip, tone) in enumerate(((11, .135, .05, .98, .80), (10, .135, .085, .92, .95), (9, .12, .115, 1.02, 1.04))):
        for i, phi in enumerate(np.linspace(92 + row * 8, 268 - row * 8, n)):
            y = tip + h.r.uniform(-.05, .06) + .10 * np.abs(np.cos(np.radians(phi)) + 1)
            p = comb(h, phi, 4, (.03, .06 + row * .015, lift))
            e = p[-1]
            flare = np.array([np.sin(np.radians(phi)), 0, np.cos(np.radians(phi))])
            for t in (.3, .62, 1.0):
                q = e - flare * (.10 * t - .035 * np.sin(t * 3.0))
                q[1] = e[1] + (y - e[1]) * t
                # Down the back it comes together.
                q[0] *= 1 - .08 * t
                p.append(q)
            h.tuft(p, w, kids=2, h=.042, tone=tone, spread=.18, fat=.62, sharp=1.6, n=18)
    for s in (-1, 1):
        for phi, y, w, z in ((66, 1.10, .072, .02), (80, .98, .088, -.02)):
            p = comb(h, s * phi, 0, (.035, .08, .07), start=h.dir(s * 20, 74))
            e = p[-1]
            for t in (.35, .7, 1.0):
                p.append([e[0] * (1 + .03 * np.sin(t * 3)) + s * .012 * t, e[1] + (y - e[1]) * t, e[2] + z * t + .02 * np.sin(t * 3)])
            h.tuft(p, w, kids=1, h=.040, spread=.2, fat=.6, n=17)
    parted(h)
    return h.finish(back_skin)


def hair_twintails():
    h = Hair('twintails', 21)
    h.cap(lambda phi: np.interp(phi, [0, 35, 56, 72, 90, 120, 180], [33, 30, 16, -8, 2, -30, -40]), tone=.80)
    ties = {s: np.array([s * .535, 2.02, -.11]) for s in (-1, 1)}
    # Everything behind is drawn up to the two ties, from a parting down the middle.
    for s in (-1, 1):
        t = ties[s]
        for phi, th in ((172, -36), (176, -14), (178, 8), (179, 30), (180, 52), (178, 72), (150, -36), (126, -30), (104, -14), (60, 66), (30, 72), (74, 40), (150, 20), (150, 56), (120, 72), (165, 85)):
            d = h.dir(s * phi, th)
            to = unit(t - CENTER)
            m = unit(d * .5 + to * .5)
            q = unit(d * .2 + to * .8)
            h.lock([on_hair(d, .024)[0], on_hair(m, .060)[0], on_hair(q, .066)[0], t * .985], .105, h=.040, tip=.35, root=.12, fat=.8, tone=.95)
        # The tails.
        out = np.array([s, 0, 0.0])
        for ring, (n, w, rad, low) in enumerate(((7, .085, .055, 1.03), (7, .10, .10, 1.12), (4, .06, .13, 1.18))):
            for i in range(n):
                a = i / n * 2 * np.pi + ring * .5
                o = np.array([np.cos(a) * .8, 0, np.sin(a)])
                y = low + h.r.uniform(-.08, .16)
                b = t + out * .03
                p = [b, b + out * .09 + o * rad * .7 + [0, .035, 0], b + out * .145 + o * rad * 1.25 + [0, -.16, 0], b + out * .16 + o * rad * 1.2 + [0, -.46, -.01]]
                p.append([b[0] + s * .130 + o[0] * rad * .75, y + .14, b[2] + o[2] * rad * .75 - .01])
                p.append([b[0] + s * .125 + o[0] * rad * .40, y - .04, b[2] + o[2] * rad * .45 + .02])
                h.lock(p, w, h=.045, n=16, fat=.55, sharp=1.8, tone=.84 + .10 * ring, out=o + out * .4)
        # In front of the ears.
        for phi, y in ((70, 1.36), (80, 1.45)):
            p = comb(h, s * phi, 4, (.03, .06, .05), start=h.dir(s * 50, 66))
            e = p[-1]
            p += [e + [s * .012, -.12, .01], [e[0] - s * .006, y, e[2] + .015]]
            h.lock(p, .046, h=.024, n=13, fat=.55)
    fringe(h, [(-60, 2), (-46, 7), (-31, 8), (-16, 6), (-3, 3), (11, 7), (26, 8), (42, 7), (58, 2)], part=-6, top=66, w=.088, kids=1, lift=.070, h_=.042)

    def skin(P):
        far = smooth(.56, .64, np.abs(P[:, 0])) * smooth(1.05, 1.5, np.abs(P[:, 0]) + (P[:, 1] < 2.2) * 1.0)
        return {'head': 1 - far, 'tailL': far * (P[:, 0] < 0), 'tailR': far * (P[:, 0] > 0)}
    p = h.finish(skin)
    for s in (-1, 1):
        ribbon(p, ties[s] + [s * .035, 0, 0], s)
    return p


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


def hair_bun():
    h = Hair('bun', 31)
    h.cap(lambda phi: np.interp(phi, [0, 35, 56, 72, 90, 120, 180], [33, 30, 18, -4, 4, -30, -38]), tone=.82)
    k = np.array([0, 2.33, -.16])
    to = unit(k - CENTER)
    for phi in np.arange(0, 360, 15):
        f = phi if phi <= 180 else 360 - phi
        th = np.interp(f, [0, 45, 62, 80, 100, 130, 180], [40, 34, 22, 6, 4, -28, -37])
        d = h.dir(phi, th)
        m, q = unit(d * .55 + to * .45), unit(d * .22 + to * .78)
        h.lock([on_hair(d, .012)[0], on_hair(m, .055)[0], on_hair(q, .062)[0], on_hair(to, .05)[0]], .080, h=.030, tip=.3, root=.7, fat=.85, tone=.95 if phi % 30 else 1.03)
    # The knot: locks wound around it, a loose end on top.
    for i, (tilt, r0, y, w) in enumerate(((8, .150, -.075, .072), (-14, .168, -.02, .078), (18, .160, .04, .074), (-8, .118, .095, .066), (12, .060, .125, .060))):
        a = np.linspace(0, 2 * np.pi * 1.06, 22) + i * 2.1
        ring = np.stack([np.cos(a) * r0, np.full(22, 0.0), np.sin(a) * r0], 1) @ rot(tilt, 0, tilt * .7).T + k + [0, y, 0]
        h.lock(ring, w, h=.052, n=22, root=.6, fat=.78, tone=.95 + .03 * i, out=ring - (k + [0, y * .3, 0]))
    V, T = blob(k, (.155, .14, .155), 9, 14)
    h._add(V, T[:, ::-1], np.full(len(V), .6), np.tile([1, 0, 0], (len(V), 1)), V[:, 0] * 40)
    b = k + [.05, .14, -.02]
    h.lock([b, b + [.04, .05, .0], b + [.10, .06, .0], b + [.15, .02, .01]], .030, h=.018, fat=.3)
    for s in (-1, 1):
        for phi, y, w in ((66, 1.33, .046), (76, 1.44, .042)):
            p = comb(h, s * phi, 4, (.03, .06, .052), start=h.dir(s * 46, 64))
            e = p[-1]
            p += [e + [s * .022, -.12, .012], [e[0] - s * .010, y, e[2] + .02]]
            h.lock(p, w, h=.024, n=13, fat=.5)
    for phi, y in ((168, 1.30), (192, 1.33), (180, 1.27)):
        p = [h.on(phi, -30, .02), h.on(phi, -40, .03)]
        p += [p[-1] + [0, -.05, -.02], np.array([p[-1][0] * 1.2, y, p[-1][2] - .01])]
        h.lock(p, .035, h=.02, fat=.4)
    fringe(h, [(-57, 2), (-42, 8), (-27, 10), (-12, 9), (3, 5), (18, 9), (34, 9), (50, 4)], part=30, top=60, w=.090, kids=1, lift=.068, h_=.042, swoop=-4)
    p = h.finish(HEAD)
    # A lacquered pin with a gold flower and a little chain of petals.
    a, b = k + [-.27, .06, .05], k + [.27, -.04, .09]
    V, T = pipe([a, spin(a, b, .5), b], (.013, .012, .009), 8)
    p.add('cloth', V, T, rgb('#8e2a2e'), 'head')
    flower(p, b + [.01, 0, .01], .060, rgb('#ffd977'), rgb('#e8574f'), rot(0, 55, 0), 'head')
    return p


def flower(p, c, r, color, heart, turn, bone, kind='cloth'):
    """Five petals and a heart."""
    for i in range(5):
        a = i / 5 * 2 * np.pi
        R = turn @ rot(0, 0, np.degrees(a))
        V, T = blob(np.asarray(c) + R @ np.array([0, r * .60, 0]), (r * .40, r * .46, r * .17), 6, 10, R)
        p.add(kind, V, T, color, bone)
    V, T = blob(np.asarray(c) + turn @ np.array([0, 0, r * .12]), (r * .25, r * .25, r * .17), 6, 9, turn)
    p.add(kind, V, T, heart, bone)


def hair_curly():
    h = Hair('curly', 44)
    h.cap(lambda phi: np.interp(phi, [0, 35, 58, 74, 92, 118, 180], [30, 27, 14, -8, 2, -30, -38]), lift=.05, tone=.55)
    # Fat ringlets all over, laid along a spiral so they never line up.
    n = 118
    for i in range(n):
        y = 1 - 1.62 * (i + .5) / n
        a = i * 137.508
        th = np.degrees(np.arcsin(y))
        phi = (a % 360)
        f = phi if phi <= 180 else 360 - phi
        if th < np.interp(f, [0, 40, 60, 75, 95, 120, 180], [17, 14, 4, -14, -6, -30, -40]):
            continue
        d = h.dir(phi, th)
        o = on_hair(d, .055 + .035 * smooth(-20, 60, th))[0]
        s = unit(np.cross(d, [0, 1, .2]))
        u = np.cross(s, d)
        turn = h.r.uniform(0, 2 * np.pi)
        R = h.r.uniform(.050, .066)
        w = h.r.uniform(.028, .035)
        sgn = 1 if h.r.random() > .5 else -1
        t = np.linspace(0, 1, 15)
        k = turn + sgn * t * 2 * np.pi * 1.45
        rad = R * (1 - .42 * t)
        p = o + (np.cos(k) * rad)[:, None] * s + (np.sin(k) * rad)[:, None] * u + d * (-.035 + .085 * t)[:, None]
        h.lock(p, w, h=w * .95, n=15, sides=6, root=.7, fat=.72, tone=h.r.uniform(.88, 1.08), out=np.tile(d, (15, 1)) * .6 + unit(p - o) * .8)
    return h.finish(HEAD)


def hair_curly_long():
    h = Hair('curly_long', 52)
    h.cap(lambda phi: np.interp(phi, [0, 14, 35, 56, 72, 90, 120, 180], [50, 40, 27, 10, -22, -34, -40, -42]), lift=.04, tone=.6)
    for row, (n, w, lift, tip, tone) in enumerate(((13, .062, .06, 1.02, .78), (13, .064, .12, .98, .92), (11, .060, .17, 1.10, 1.03))):
        for phi in np.linspace(80 + row * 4, 280 - row * 4, n):
            phi += h.r.uniform(-3, 3)
            y = tip + h.r.uniform(-.06, .08) + .06 * abs(np.cos(np.radians(phi)) + 1)
            p = comb(h, phi, 2, (.035, .08 + row * .02, lift))
            e = p[-1]
            f = np.array([np.sin(np.radians(phi)), 0, np.cos(np.radians(phi))])
            for t in (.33, .66, 1.0):
                q = e + f * (.05 * np.sin(t * 2.6) + .02 * row)
                q[1] = e[1] + (y - e[1]) * t
                p.append(q)
            h.lock(p, w, h=.046, n=30, sides=6, fat=.7, tone=tone, root=.7, waves=(.034 + .006 * row, 3.4 + h.r.uniform(-.4, .4), h.r.uniform(0, 6)))
    for s in (-1, 1):
        for i, (phi, end, y) in enumerate(((20, 24, None), (36, 14, None), (52, 6, 1.36), (64, 2, 1.18), (76, 0, 1.06), (86, -2, 1.02))):
            a = h.dir(s * 6, 70 - i)
            m, q = h.dir(s * phi * .62, 52), h.dir(s * phi * .94, end + 14)
            p = [on_hair(a, .045)[0], on_hair(m, .09)[0], on_hair(q, .088)[0], on_hair(h.dir(s * (phi + 5), end), .075)[0]]
            if y:
                e = p[-1]
                p += [[e[0] + s * .03, spin(e[1], y, .5), e[2] + .01], [e[0] + s * .02, y, e[2] + .01]]
            h.lock(p, .054, h=.042, n=26, sides=6, root=.7, fat=.66, waves=(.022 if not y else .030, 2.2 if not y else 3.2, i * 1.7))
    return h.finish(back_skin)


# --- beards -----------------------------------------------------------------------------------------------------------
def beard_part(name, seed):
    h = Hair(name, seed)
    h.part = Part('beard-' + name)
    return h


def face_point(x, y, lift=.0):
    """The skin of the face straight behind (x, y)."""
    z = np.linspace(.62, .0, 200)
    P = np.stack([np.full(200, x), np.full(200, y), z], 1)
    return np.array([x, y, z[np.argmax(field(P, SKULL.Q) < 0)] + lift])


def moustache(h, w=.030, reach=.135, curl=.035):
    for s in (-1, 1):
        for i, (dy, k) in enumerate(((0, 1.0), (.012, .8), (-.012, .72))):
            p = [face_point(s * .004, 1.540 + dy * .4, .006), face_point(s * .050, 1.535 + dy, .022), face_point(s * reach * .72 * k, 1.517 + dy, .020), face_point(s * reach * k, 1.525 + dy + curl * k, .018)]
            h.lock(p, w * k, h=.018, n=11, fat=.35, out=(0, .1, 1))


def beard_mustache():
    h = beard_part('mustache', 1)
    moustache(h)
    return h.finish(HEAD)


def chin_locks(h, xs, top, long, w, lift=.018):
    for i, x in enumerate(xs):
        a = face_point(x, top(x), lift * .4)
        b = face_point(x * .96, top(x) - .035, lift)
        L = long(x)
        h.lock([a, b, b + [-x * .12, -L * .55, .012], b + [-x * .35, -L, .0]], w, h=.022, n=9, fat=.35, out=(x * 1.5, 0, 1), tone=h.r.uniform(.9, 1.08))


def beard_goatee():
    h = beard_part('goatee', 2)
    chin_locks(h, np.linspace(-.06, .06, 6), lambda x: 1.468 + abs(x) * .2, lambda x: .115 - abs(x) * .5, .026)
    chin_locks(h, np.linspace(-.035, .035, 4), lambda x: 1.450, lambda x: .150 - abs(x), .028, .03)
    return h.finish(HEAD)


def jaw(h, rows, long, w, lift):
    """A close layer of hair from ear to ear, and rows of short ragged locks over it."""
    top = lambda phi: np.interp(abs(phi), [0, 10, 22, 40, 60, 84], [-45.5, -44, -41, -33, -23, -6])
    phis = np.linspace(-84, 84, 41)
    G = np.array([on_skull(h.dir(phis, top(phis) - 2 - k * np.interp(np.abs(phis), [0, 50, 84], [34, 24, 12])), lift * f) for k, f in ((0, .02), (.12, .45), (.4, .8), (.7, .8), (1, .1))])
    h._add(G.reshape(-1, 3), sheet(G, False)[:, ::-1], np.full(G.shape[0] * 41, .80), np.tile([0, -1, 0], (G.shape[0] * 41, 1)), np.tile(np.linspace(0, 60, 41), G.shape[0]))
    for r in range(rows):
        n = 37 - r * 3
        for a in np.linspace(-1, 1, n):
            phi = a * 82 + h.r.uniform(-1.6, 1.6)
            th = top(phi) - 1 - r * np.interp(abs(phi), [0, 50, 84], [8, 7, 4]) + h.r.uniform(-1.5, 1.5)
            d, e = h.dir(phi, th + 1), h.dir(phi + h.r.uniform(-3, 3), th - 9)
            p = [on_skull(d, lift * .15)[0], on_skull(unit(d + e), lift * .95)[0], on_skull(e, lift * 1.15)[0]]
            p.append(p[-1] + around(phi, .004, long * h.r.uniform(.7, 1.25) * (1.15 - .4 * abs(a)), h.r.uniform(-.012, .012)))
            h.lock(p, w * h.r.uniform(.85, 1.15), h=w * .5, n=9, sides=6, fat=.2, sharp=1.1, root=.35, tone=h.r.uniform(.88, 1.10))


def beard_short():
    h = beard_part('short', 3)
    jaw(h, 3, .022, .024, .016)
    moustache(h, .022, .10, .0)
    return h.finish(HEAD)


def beard_full():
    h = beard_part('full', 4)
    jaw(h, 4, .085, .036, .032)
    chin_locks(h, np.linspace(-.13, .13, 9), lambda x: 1.462 + abs(x) * .28, lambda x: .19 - abs(x) * .55, .036, .035)
    moustache(h, .030, .135, .012)
    return h.finish(HEAD)


# --- clothes ----------------------------------------------------------------------------------------------------------
# Patterns drawn by the game over the cloth: see PATTERNS in spiritPaint.ts.
PLAIN, SAKURA, STARS, YUKATA, WAVES, HEMP, FLAMES, STRIPES = range(8)
BODY = [(1.335, .098, .092, -.030), (1.30, .118, .108, -.030), (1.265, .172, .126, -.026), (1.225, .240, .146, -.020), (1.17, .283, .166, -.012), (1.08, .286, .186, .0),
        (.98, .262, .190, .004), (.90, .250, .188, .004), (.80, .262, .196, .0)]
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
        side = smooth(-.13, .13, x)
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


def creases(u, a, seed=0.0, amount=.006):
    """Soft diagonal folds: never the same twice."""
    return amount * (np.sin(3 * a + 9 * u + seed) * .6 + np.sin(5 * a - 13 * u + 2.1 * seed) * .35 + np.sin(2 * a + 21 * u + seed * 3) * .4)


def trunk(p, color, lift=.012, low=.80, v=(1.02, .115), pattern=PLAIN, open_=True, lining=None, seed=0.0, scale=1.0):
    """The robe from the neck to the waist, cut open in a V where the collar goes. v: lowest point, half width at the neck."""
    ys = np.concatenate([np.linspace(1.318, 1.17, 9), np.linspace(1.14, low, 11)])
    a = np.linspace(0, 2 * np.pi, 60, endpoint=False)
    Y, A = np.meshgrid(ys, a, indexing='ij')
    L = lift + creases(Y * 1.2, A, seed, .0035) * smooth(1.28, 1.15, Y)
    # Cloth gathers above the belt.
    L = L + .012 * np.exp(-((Y - 1.005) / .035) ** 2) * (1 + .5 * np.sin(A * 9 + seed))
    G = body_at(Y, A, L)
    if open_:
        # The front edge follows the V: the points inside it slide out to its border.
        bottom, wide = v
        x = np.clip((Y - bottom) / (1.318 - bottom), 0, 1) ** .85 * wide
        near = (G[..., 2] > 0) & (np.abs(G[..., 0]) < x) & (Y > bottom)
        G[..., 0] = np.where(near, np.sign(G[..., 0] + 1e-9) * x, G[..., 0])
        for i, j in zip(*np.nonzero(near)):
            G[i, j] = front(G[i, j, 0], Y[i, j], lift) if abs(G[i, j, 0]) > 0 else G[i, j]
        keep = np.ones(G.shape[:2], bool)
    V, T = G.reshape(-1, 3), sheet(G)
    if open_:
        n = near.reshape(-1)
        s = np.sign(V[:, 0] + 1e-9)
        gone = n[T].all(1) | ((n[T].sum(1) >= 2) & (np.abs(s[T].sum(1)) < 3))
        T = T[~gone]
        del keep
    N = _vertex_normals(V, T)
    if (N * (V * [1, 0, 1])).sum() < 0:
        T, N = T[:, ::-1], -N
    flow = np.stack([(A * .25).ravel(), -Y.ravel(), np.full(len(V), float(pattern)), np.full(len(V), scale)], 1)
    p.add('cloth', V, T, color, trunk_skin, N, flow)
    # Inside, seen between the neck and the collar.
    I = body_at(Y[:9], A[:9], lift - .012)
    V, T = I.reshape(-1, 3), sheet(I)
    N = _vertex_normals(V, T)
    if (N * (V * [1, 0, 1])).sum() > 0:
        T, N = T[:, ::-1], -N
    behind = V[:, 2] < .02
    p.add('cloth', V, T[behind[T].all(1)], np.asarray(color) * .62, trunk_skin, N)


def collar(p, color, lift, width, v=1.02, wide=.115, edge=None, cross=.055, end=.955, flat=.30, order=1, stop=None):
    """The two bands around the neck. The left one lies over the right one, as the living wear it."""
    for s, over in ((-1, 0), (1, 1)):
        up = lift + over * .012 * order
        k = [np.array([0, 1.322, -.128 - up]), np.array([s * .075, 1.330, -.098 - up]), np.array([s * (wide + .008), 1.322, -.028]), front(s * wide * .97, 1.255, up + .008), front(s * wide * .66, 1.155, up + .002),
             front(s * .010, v + .015, up)]
        if stop is None:
            k += [front(-s * cross, end, up)]
        P = curve(k, 26)
        d = unit(np.gradient(P, axis=0))
        o = P * [1, 0, 1] + [0, 0, .03]
        o[:, 1] = .45 * smooth(1.18, 1.32, P[:, 1])
        V, T = pipe(P, width, 10, flat, up=unit(o))
        u = np.repeat(np.linspace(0, 1, 28), 10)
        p.add('cloth', V, T, color, trunk_skin, flow=np.stack([u, u, np.zeros(len(u)), np.ones(len(u))], 1))
        if edge is not None:
            side = np.cross(d, unit(o)) * (1 if s > 0 else 1)
            V, T = pipe(P + side * width * .92 * s * np.sign(side[8, 0] * s + 1e-9)[None] + unit(o) * width * flat * .35, width * .17, 6, up=unit(o))
            p.add('cloth', V, T, edge, trunk_skin)


def sleeve(p, color, length=.80, r=(.128, .112, .125, .150), back=.05, trim=None, pattern=PLAIN, lining='#efe3d0', bag=.55, seed=1.0, scale=1.0, inner=None):
    """From the shoulder to the wrist; wider and longer behind, where it hangs."""
    n, m = 22, 30
    t = np.concatenate([[-.150, -.146, -.134, -.112, -.080, -.040], np.linspace(.01, length, n - 6)])
    a = np.linspace(0, 2 * np.pi, m, endpoint=False)
    S, A = np.meshgrid(t, a, indexing='ij')
    ro, rf = lerp_table([(-.150, .004, .004), (-.146, .030, .032), (-.134, .055, .060), (-.112, .080, .086), (-.080, .100, .106), (-.04, .115, .118), (.12, r[0], r[0] * .98), (.45, r[1], r[1] * 1.06), (.70, r[2] * .92, r[2] * 1.15), (1.0, r[3] * .85, r[3] * 1.35)], S.ravel())
    ro, rf = ro.reshape(S.shape), rf.reshape(S.shape)
    k = smooth(.25, length, S)
    c, s = np.cos(A), np.sin(A)
    fold = creases(S * 1.1, A, seed, .0075) * smooth(.05, .35, S)
    # At the elbow the cloth breaks into rings on the inside.
    fold += .0075 * np.sin(S * 62 + 1.5 * c) * np.exp(-((S - .50) / .12) ** 2) * (.6 - .4 * c)
    x = (ro + fold) * c - .012 * smooth(0, .3, S) - .035 * smooth(.02, -.14, S)
    z = (rf + fold) * s
    z = np.where(z < 0, z * (1 + back * 7 * k), z)
    # The end is cut on a slant: longer behind.
    L = S * ARM + np.where(s < 0, -s, 0) * back * 1.5 * k ** 2
    G = np.array(BONES['armR']) + L[..., None] * AXIS + x[..., None] * OUT + z[..., None] * FRONT
    rows = [G]
    col = np.broadcast_to(rgb(color) if isinstance(color, str) else color, (n, m, 3)).copy()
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
    V, T = pipe(P, [.066, .064, .058, .053], 12)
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
    a = np.sort(np.concatenate([np.linspace(edge, edge + 2 * np.pi, 66), [edge + .001]])) if False else np.linspace(edge, edge + 2 * np.pi, 66)
    Y, A = np.meshgrid(ys, a, indexing='ij')
    k = (top - Y) / (top - low)
    rx, rz = lerp_table([(0, .262, .200), (.18, .285, .222), (.5, .292 * slim, .226), (1, flare[0], flare[1])], k.ravel())
    rx, rz = rx.reshape(k.shape), rz.reshape(k.shape)
    # Folds are born at the belt and open towards the hem.
    deep = .017 * k ** 1.2
    fold = deep * (np.sin(A * 7 + seed + k * 1.2) * .7 + np.sin(A * 11 - k * 2.0 + seed * 2) * .4) + .005 * np.exp(-(k / .10) ** 2) * np.sin(A * 17 + seed)
    turn = (A - edge) / (2 * np.pi)
    # It starts below and ends above, one layer further out.
    wrap = .017 * smooth(.0, 1.0, turn) + .006 * smooth(.985, 1.0, turn)
    n_ = 2.2
    s, c = np.sin(A - k * .06), np.cos(A - k * .06)
    q = (np.abs(s) ** n_ + np.abs(c) ** n_) ** (-1 / n_)
    G = np.stack([s * q * (rx + fold + wrap), Y + .012 * k * np.sin(A * 7 + seed), c * q * (rz + fold + wrap)], -1)
    # The corner in front lifts a little.
    G[..., 1] += .045 * k ** 3 * smooth(.88, 1.0, turn)
    uv = np.stack([turn * 1.7, -Y], -1)
    cloth(p, G, rgb(color), skirt_skin(), pattern, uv, closed=False, scale=scale)
    end = G[-1]
    mid = np.array([0, low, 0])
    I = np.array([end, mid + (end - mid) * [.965, 1, .965] + [0, .004, 0], mid + (end - mid) * [.93, 1, .93] + [0, .09, 0], mid + (end - mid) * [.80, 1, .80] + [0, .28, 0]])
    V, T = I.reshape(-1, 3), sheet(I, False)
    N = _vertex_normals(V, T)
    if (N * (V * [1, 0, 1])).sum() > 0:
        T, N = T[:, ::-1], -N
    p.add('cloth', V, T, rgb(lining) * np.repeat([1, .95, .7, .35], 66)[:, None], skirt_skin(), N)
    if trim:
        o = unit(end * [1, 0, 1])
        V, T = pipe(end + [0, .010, 0] - o * .002, .0165, 8, .75, up=o)
        p.add('cloth', V, T, rgb(trim), skirt_skin())
        P = G[:, -1]
        V, T = pipe(P + [0, 0, .001], .0165, 8, .55, up=(0, 0, 1))
        p.add('cloth', V, T, rgb(trim), skirt_skin())


def trousers(p, color, low=.20, r=(.128, .112, .088), pattern=PLAIN, cuff=None, seed=2.0):
    """Close ones, gathered at the shin."""
    n, m = 22, 26
    ys = np.linspace(.86, low, n)
    a = np.linspace(0, 2 * np.pi, m, endpoint=False)
    Y, A = np.meshgrid(ys, a, indexing='ij')
    k = (.86 - Y) / (.86 - low)
    R, x0 = lerp_table([(0, .135, .110), (.2, r[0], .135), (.6, r[1], .152), (.93, r[2], .155), (1, r[2] - .012, .155)], k.ravel())
    R, x0 = R.reshape(k.shape), x0.reshape(k.shape)
    f = creases(k * .9, A, seed, .006) + .008 * np.sin(k * 60 + A) * smooth(.72, .95, k) + .006 * np.sin(k * 44 + 1.3 * np.cos(A)) * np.exp(-((k - .55) / .12) ** 2)
    G = np.stack([x0 + np.sin(A) * (R + f), Y, np.cos(A) * (R * 1.12 + f) - .012 * k], -1)
    skin = lambda P: {'hips': 1 - smooth(.86, .70, P[:, 1]), 'legR': smooth(.86, .70, P[:, 1]) * smooth(.34, .50, P[:, 1]), 'shinR': 1 - smooth(.34, .50, P[:, 1])}
    cloth(p, G, rgb(color), skin, pattern, np.stack([A * .11, -Y], -1), both=True, axis=lambda V: np.stack([np.full(len(V), .15), V[:, 1], np.zeros(len(V))], 1))
    V, T = blob((0, .80, 0), (.19, .115, .165), 8, 16)
    p.add('cloth', V, T, rgb(color) * .9, 'hips')
    if cuff:
        P = np.stack([.155 + np.sin(np.linspace(0, 2 * np.pi, 27)) * (r[2] + .002), np.full(27, low + .012), np.cos(np.linspace(0, 2 * np.pi, 27)) * (r[2] * 1.12 + .002) - .012], 1)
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
    n, m = 30, 66
    ys = np.concatenate([np.linspace(1.320, 1.16, 9), np.linspace(1.13, low, n - 9)])
    u = np.linspace(0, 1, m)
    table = [*BODY[:-1], (.80, .268, .204, 0), (.60, .285, .222, 0), (low - .01, .285 + flare, .222 + flare, 0)]
    # How far the edges stand from the middle: closed at the neck's V, open below.
    half = np.interp(ys, [low, .80, .95, 1.06, 1.20, 1.32], [gap * 1.10, gap, gap * .92, gap * .95, gap * 1.45, 1.35])
    if closed_at:
        half = np.interp(ys, [low, .80, closed_at, 1.06, 1.20, 1.32], [.10, .03, -.02, .22, .62, 1.35])
    rows = []
    for y, g in zip(ys, half):
        a = g + (2 * np.pi - 2 * g) * u
        k = smooth(.95, low, y)
        L = lift + creases(np.full(m, y * 1.1), a, seed, .005) * smooth(1.27, 1.1, y) + .015 * k * np.sin(a * 6 + seed) + .006 * k * np.sin(a * 11)
        rows.append(body_at(np.full(m, y), a, L, table))
    G = np.array(rows)
    A = np.array([g + (2 * np.pi - 2 * g) * u for g in half])

    def skin(P):
        w = trunk_skin(P)
        k = smooth(.84, .54, P[:, 1]) * .82
        side = smooth(-.13, .13, P[:, 0])
        return {**{b: x * (1 - k) for b, x in w.items()}, 'legR': k * side, 'legL': k * (1 - side)}
    uv = np.stack([A * .27, -np.tile(ys[:, None], (1, m))], -1)
    col = np.broadcast_to(rgb(color), (n, m, 3)).copy()
    cloth(p, G, col, skin, pattern, uv, closed=False, scale=scale)
    # Inside, seen where it opens and below the hem.
    I = np.array([body_at(np.full(m, y), a, lift - .016, table) for y, a in zip(ys[8:], A[8:])])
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
    neck = curve([left[-1], [-.080, 1.338, -.095 - lift * .6], [0, 1.332, -.135 - lift * .6], [.080, 1.338, -.095 - lift * .6], right[0]], 11)[1:-1]
    P = np.concatenate([left[::1], neck, right])
    P = curve(P[::2] if len(P) % 2 else np.concatenate([P[:-1:2], P[-1:]]), 62)
    o = unit(np.stack([P[:, 0] * .8, .55 * smooth(1.16, 1.33, P[:, 1]), P[:, 2] + .04], 1))
    V, T = pipe(P + o * .006, width, 10, .30, up=o)
    p.add('cloth', V, T, rgb(band), skin)
    if edge:
        d = unit(np.gradient(P, axis=0))
        side = np.cross(d, o)
        for q in (-1, 1):
            V, T = pipe(P + o * .011 + side * width * .86 * q, .0055, 6, up=o)
            p.add('cloth', V, T, rgb(edge), skin)
    return G


def crest(p, c, r, color, turn, bone):
    """A small family crest embroidered on the cloth."""
    flower(p, c, r, rgb(color), rgb(color) * .8, turn, bone)


def outfit_haori():
    p = Part('outfit-haori')
    trunk(p, rgb('#efe2c8'), .012)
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
    crest(p, body_at(1.15, np.pi, .064), .048, '#f4e6c2', rot(6, 180, 0), 'chest')
    return p


def outfit_happi():
    p = Part('outfit-happi')
    trunk(p, rgb('#f6efe2'), .010, v=(1.04, .11))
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
    crest(p, body_at(1.12, np.pi, .038), .062, '#fbeed6', rot(4, 180, 0), 'chest')
    return p


def outfit_hakama():
    p = Part('outfit-hakama')
    trunk(p, rgb('#f0e6d2'), .014)
    collar(p, rgb('#ffffff'), .010, .026, wide=.098, v=1.06, stop=1)
    collar(p, rgb('#e6d6b8'), .020, .032, edge=rgb('#b0825c'))
    obi(p, '#6b4a45', None, y=(.90, .985), lift=.026)
    hakama(p, '#3a5280')
    sleeve(p, '#f0e6d2', trim='#b98a62', lining='#cdbb97', pattern=PLAIN, r=(.128, .118, .14, .165), back=.065)
    return p


def robe(name, color, trim, inner, belt, cord, pattern, bow, lining, seed=0.0, scale=1.0, beltpattern=HEMP, big=1.0):
    p = Part('outfit-' + name)
    trunk(p, rgb(color), .014, pattern=pattern, seed=seed, scale=scale)
    collar(p, rgb('#fffaf0'), .008, .026, wide=.094, v=1.07, stop=1)
    collar(p, rgb(inner), .019, .034)
    collar(p, rgb(trim), .017, .037, wide=.124, v=1.005, cross=.07)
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


PARTS = {'base': base, **{k.replace('hair_', 'hair-', 1): f for k, f in list(globals().items()) if k.startswith('hair_')},
         **{k.replace('beard_', 'beard-', 1): f for k, f in list(globals().items()) if k.startswith('beard_') and k != 'beard_part'},
         **{k.replace('outfit_', 'outfit-', 1): f for k, f in list(globals().items()) if k.startswith('outfit_')}}

if __name__ == '__main__':
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    wanted = sys.argv[2:] or list(PARTS)
    ground = base()
    for w in wanted:
        part = PARTS[w]() if w != 'base' else ground
        # Hair darkens hair and head darkens hair; clothes are shaded by the head above them. The base is seen with everything.
        part.save(out, [] if w == 'base' else [ground])

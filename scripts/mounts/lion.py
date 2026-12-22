"""
The snow lion: a real, heavy male lion, silver as ice. A mane of hundreds of pointed locks over a sculpted mass, long fangs,
a mask of black and gold, turquoise signs, and a harness of black plates with branches of gold.
"""
import sys
import numpy as np
from numba import njit, prange
import fast_simplification, xatlas
import sculpt
from sculpt import *
from sculpt import _one, _smin, _spread, _raster
import tack
from tack import paint as slot

# The head is drawn around its own middle, then placed and sized.
HEAD, SIZE = np.array([0, 1.80, .96]), 1.36
# How far back the hind part stands: a long strong back behind the mane.
REAR = .43
HAIR = ('mass', 'ruff', 'withers')
FACE = ('head', 'muzzle', 'nose', 'jaw', 'brow')


# --- the toolkit, quicker ---------------------------------------------------------------------------------------------

@njit(fastmath=True)
def _bounds(Q):
    B = np.empty((len(Q), 5))
    for j in range(len(Q)):
        q = Q[j]
        if q[0] == CONE:
            B[j, :3] = (q[1:4] + q[4:7]) / 2
            B[j, 3] = np.sqrt(((q[4:7] - q[1:4]) ** 2).sum()) / 2 + max(q[7], q[8])
            B[j, 4] = min(1.0, q[14])
        else:
            B[j, :3] = q[1:4]
            B[j, 3] = max(q[4], q[5], q[6])
            B[j, 4] = .7
    return B


@njit(parallel=True, fastmath=True)
def _field(P, Q, B):
    out = np.empty(len(P))
    for i in prange(len(P)):
        x, y, z = P[i]
        d = 1e3
        for j in range(len(Q)):
            q = Q[j]
            far = (np.sqrt((x - B[j, 0]) ** 2 + (y - B[j, 1]) ** 2 + (z - B[j, 2]) ** 2) - B[j, 3]) * B[j, 4]
            if q[10] == JOIN:
                if far > d + q[9]:
                    continue
                d = _smin(d, _one(q, x, y, z)[0], q[9])
            else:
                if far > -d + q[9]:
                    continue
                d = -_smin(-d, _one(q, x, y, z)[0], q[9])
        out[i] = d
    return out


def field(P, Q):
    """The same distance as the toolkit's, but shapes too far to matter are skipped."""
    return _field(np.asarray(P, float), Q, _bounds(Q))


sculpt.field = field


def h(*p):
    return HEAD + np.array(p, float) * SIZE


def local(P):
    return (P - HEAD) / SIZE


def loupe(P, by, back=False, R=.38):
    """Space swollen around the face: what is done there (triangles, texels) comes out finer."""
    at = h(0, 0, .30)
    far = np.linspace(0, 6, 4000)
    big = far * (1 + (by - 1) * np.exp(-(far / R) ** 2 * .5)) + (by - 1) * R * .55 * smooth(0, R * 1.6, far)
    big = np.maximum.accumulate(big) + far * 1e-6
    d = np.asarray(P, float) - at
    l = np.linalg.norm(d, axis=1)
    return at + d * (np.interp(l, *((big, far) if back else (far, big))) / np.maximum(l, 1e-9))[:, None]


class Simplify:
    @staticmethod
    def simplify(V, T, **o):
        V, T = fast_simplification.simplify(loupe(V, 2.4).astype(np.float32), T, **o)
        return loupe(V, 2.4, True), T


sculpt.fast_simplification = Simplify


def noise1(a, b, c):
    return noise(np.stack([np.asarray(a, float), np.broadcast_to(b, np.shape(a)), np.broadcast_to(c, np.shape(a))], 1), 1.0)


# --- locks of hair ----------------------------------------------------------------------------------------------------

ROWS = 5


class Lion(Creature):
    """The skin of the toolkit, plus pointed locks: each is a thin blade with its own strip of the picture."""

    def __init__(self, name):
        super().__init__(name)
        self.blades = []
        self.beds = {}
        self.rng = np.random.default_rng(7)

    def blade(self, path, across, width, kind='mane', ridge=.22, root=.40, full=.36):
        """path: ROWS points from the root to the tip; across: the directions of its width."""
        self.blades.append(dict(path=np.asarray(path, float), across=np.asarray(across, float), width=width, kind=kind, ridge=ridge, root=root, full=full))

    def comb(self, start, way, length, width, lift, on, kind='mane', sway=.0, twist=0., sink=.035, **o):
        """
        A lock that leaves `start` and lies on the shapes `on`, following way(P), and comes away from them towards its tip
        by `lift` (in parts of its length).
        """
        Q = self.under(on)
        def normal(p):
            e = np.eye(3) * .01
            return unit(field(p + e, Q) - field(p - e, Q))
        steps = 12
        p = np.asarray(start, float)
        p = p - normal(p) * (field(p[None], Q)[0] + sink)
        pts, acr = [], []
        bend = self.rng.normal(0, 1) * sway
        for i in range(steps + 1):
            s = i / steps
            n = normal(p)
            d = way(p)
            d = unit(d - n * (d @ n) * (1 - .35 * s))
            a = unit(np.cross(n, d))
            d = unit(d + a * bend * (s - .25))
            if i % (steps // (ROWS - 1)) == 0:
                pts.append(p.copy())
                t = twist * (.3 + s)
                acr.append(a * np.cos(t) + n * np.sin(t))
            p = p + d * length / steps
            goal = -sink * (1 - s) ** 9 + .014 * smooth(0, .3, s) + lift * length * s ** 1.7
            f = field(p[None], Q)[0]
            p = p + normal(p) * (goal - f) * .8
        self.blade(pts, acr, width, kind, **o)

    def under(self, on):
        """What a lock lies on: the whole animal without the ears, or only some shapes."""
        if on not in self.beds:
            self.beds[on] = np.array([r for r, t in zip(self.rows, self.tags) if r[10] == JOIN and (t != 'ear' if on == HAIR else t in on)])
        return self.beds[on]

    def build_blades(self):
        """
        The mesh of all the locks. Each is a card of fur: four points a row down to two thirds, then three spikes of different
        length, so the outline of the mane is ragged as fur is. They are lit as the mass they lie on: one soft volume.
        """
        V, T, N, S, D = [], [], [], [], []
        n = 0
        Q = self.under(HAIR)
        side = np.array([-1, -.36, .36, 1.])
        rows = np.array([0, .36, .68])
        up_faces = []
        for i in range(2):
            for j in range(3):
                a = 4 * i + j
                up_faces += [(a, a + 4, a + 1), (a + 1, a + 4, a + 5)]
        tips = [(8 + j, 12 + j, 9 + j) for j in range(3)]
        faces = np.array(up_faces + tips + [f[::-1] for f in up_faces[6:]] + [f[::-1] for f in tips])
        per = [1] * 15 + [0] * 9
        for k, b in enumerate(self.blades):
            line = curve(b['path'], 41)
            acr = unit(np.stack([np.interp(np.linspace(0, 1, 41), np.linspace(0, 1, ROWS), b['across'][:, i]) for i in range(3)], 1))
            d_ = unit(np.gradient(line, axis=0))
            up_ = unit(np.cross(d_, acr))
            at = lambda s: np.clip(np.round(np.asarray(s) * 40), 0, 40).astype(int)
            w = b['width'] / 2 * np.interp(rows, [0, b['full'], .72, 1], [b['root'], 1, .86, .6])
            st = np.concatenate([np.stack([np.repeat(rows, 4), np.tile(side, 3)], 1), self.spikes(b)])
            wide = np.concatenate([np.repeat(w, 4), np.full(3, w[-1])])
            i = at(st[:, 0])
            arch = (1 - st[:, 1] ** 2) * wide * b['ridge']
            v = line[i] + acr[i] * (st[:, 1] * wide)[:, None] + up_[i] * arch[:, None]
            if b['kind'] in ('mane', 'fringe'):
                e = np.eye(3) * .02
                around = unit(np.stack([field(v + q, Q) - field(v - q, Q) for q in e], 1))
                nn = unit(around * .8 + up_[i] * .25 + acr[i] * (st[:, 1] * .12)[:, None] + np.array([0, .55, 0]) * smooth(2.0, 1.4, v[:, 1])[:, None])
            else:
                nn = unit(up_[i] + acr[i] * (st[:, 1] * .7)[:, None])
            t = faces.copy()
            f = np.cross(v[t[0, 1]] - v[t[0, 0]], v[t[0, 2]] - v[t[0, 0]])
            if f @ up_[0] < 0:
                t = t[:, ::-1]
            V.append(v); N.append(nn); T.append(t + n); D.append(d_[i])
            S.append(np.concatenate([st, np.full((15, 1), k)], 1))
            n += 15
        self.bV, self.bN, self.bT, self.bS, self.bD = np.concatenate(V), unit(np.concatenate(N)), np.concatenate(T), np.concatenate(S), np.concatenate(D)
        # The upper faces only: the lower ones wear the same strip.
        self.bUp = np.tile(np.array(per, bool), len(self.blades))
        print(f'{len(self.blades)} locks, {len(self.bT)} triangles')

    def spikes(self, b):
        """Where the three tips end: along the lock and across it."""
        r = self.rng
        long = np.array([r.uniform(.78, .92), 1.0, r.uniform(.80, .95)])
        if b['kind'] in ('mane', 'fringe') and r.random() < .5:
            long = long[[1, 0, 2]] if r.random() < .5 else long[[0, 2, 1]]
        return np.stack([long, np.array([-.80, 0, .80]) * r.uniform(.6, 1.05) + r.normal(0, .08, 3)], 1)

    def pack(self, size, share):
        """Strips side by side in the right column of the picture; `share` is how wide it is."""
        w = np.array([b['width'] for b in self.blades])
        l = np.array([np.linalg.norm(np.diff(b['path'], axis=0), axis=1).sum() for b in self.blades])
        order = np.argsort(-l)
        x0, wide = int(size * (1 - share)) + 1, int(size * share) - 2
        def lay(D):
            at = np.zeros((len(w), 4))
            x, y, high = 0, 1, 0
            for i in order:
                a, b = max(5, w[i] * D), max(8, l[i] * D)
                if x + a + 3 > wide:
                    x, y, high = 0, y + high + 3, 0
                at[i] = x0 + x + 1, y + 1, a, b
                x += a + 3
                high = max(high, b)
            return at, y + high + 2
        lo, hi = 20., 900.
        for _ in range(30):
            D = (lo + hi) / 2
            lo, hi = (D, hi) if lay(D)[1] < size else (lo, D)
        at = lay(lo)[0]
        k = self.bS[:, 2].astype(int)
        u = at[k, 0] + (self.bS[:, 1] * .5 + .5) * at[k, 2]
        v = at[k, 1] + self.bS[:, 0] * at[k, 3]
        print(f'locks painted at {lo:.0f} texels a tile')
        self.bUV, self.bWide, self.bLong = np.stack([u, v], 1) / size, w, l

    def flow(self, P, N, sigma=.05):
        """The fur of the mass goes where its locks go."""
        f = super().flow(P, N, sigma)
        m = smooth(-.02, .03, self.near(P, 'body', 'leg', *FACE) - self.near(P, *HAIR))[:, None]
        w = ways(P)
        w = w - N * (w * N).sum(1, keepdims=True)
        return unit(f * (1 - m) + unit(w) * m)

    def bake(self, paint, relief, glow, size, share=.40, glow_size=512, looks=None):
        """As the toolkit's, with the strips of the locks next to the skin."""
        at = xatlas.Atlas()
        at.add_mesh(loupe(self.V, 1.75).astype(np.float32), self.T.astype(np.uint32), self.N.astype(np.float32))
        co, po = xatlas.ChartOptions(), xatlas.PackOptions()
        co.max_iterations, co.normal_seam_weight, co.max_cost = 2, .5, 4.0
        room = int(size * (1 - share))
        # A tall column: two square pages, one over the other, would waste less, but one that fits is simpler.
        po.padding, po.bruteForce, po.resolution = 3, False, room
        at.generate(co, po)
        remap, tris, uv = at[0]
        self.V, self.N, self.skin, self.T = self.V[remap], self.N[remap], self.skin[remap], tris.astype(np.int64)
        uv = uv.astype(float) * [at.width, at.height]
        uv *= min(room / at.width, size / at.height) if at.height * room / at.width <= size else size / at.height
        self.uv = uv / size
        self.pack(size, share)
        pos, nor, tan, bit, mask = _raster(self.V, self.N, self.uv, self.T, size)
        i0 = np.flatnonzero(mask)
        P, N0, T0, B0 = pos.reshape(-1, 3)[i0], unit(nor.reshape(-1, 3)[i0]), tan.reshape(-1, 3)[i0], bit.reshape(-1, 3)[i0]
        for _ in range(2):
            P = P - N0 * np.clip(field(P, self.Q), -.03, .03)[:, None]
        N = self.normals(P)
        N = unit(np.where((N * N0).sum(1, keepdims=True) < .2, N0, N))
        F = self.flow(P, N)
        ao = self.shade(P, N)
        # The locks: where each texel is, and where on its lock.
        up = self.bT[self.bUp]
        pos, nor, _, _, mask = _raster(self.bV, self.bN, self.bUV, up, size)
        i1 = np.flatnonzero(mask)
        st = _raster(self.bS, self.bN, self.bUV, up, size)[0].reshape(-1, 3)[i1]
        bP, bN = pos.reshape(-1, 3)[i1], unit(nor.reshape(-1, 3)[i1])
        self.along = unit(_raster(self.bD, self.bN, self.bUV, up, size)[0].reshape(-1, 3)[i1])
        idx = np.concatenate([i0, i1])
        self.images = {}
        for key, fn in {'': paint, **(looks or {})}.items():
            skin = np.clip(fn(self, P, N, F), 0, 1) * (1 - (1 - ao)[:, None] * np.array(self.fold))
            hair = np.clip(fn(self, bP, bN, self.along, st), 0, 1)
            self.images['color' + ('-' + key if key else '')] = _spread(np.concatenate([skin, hair]), idx, size, fill=(.55, .57, .65))
        B = unit(np.cross(N, F))
        e = .0035
        hh = relief(self, P, N, F)
        dF = (relief(self, P + F * e, N, F) - hh) / e
        dB = (relief(self, P + B * e, N, F) - hh) / e
        fine = unit(N - F * dF[:, None] - B * dB[:, None])
        T0 = unit(T0 - N0 * (T0 * N0).sum(1, keepdims=True))
        B0 = unit(B0 - N0 * (B0 * N0).sum(1, keepdims=True))
        t = np.stack([(fine * T0).sum(1), -(fine * B0).sum(1), np.maximum((fine * N0).sum(1), .05)], 1)
        e, a = .003, unit(np.cross(bN, self.along))
        slope = (strands(bP + a * e, self.along, .020, .22) - strands(bP - a * e, self.along, .020, .22)) / (2 * e) * .0035
        tb = np.stack([-slope, slope * 0, np.ones(len(bP))], 1)
        self.images['normal'] = _spread(np.concatenate([unit(t), unit(tb)]) * .5 + .5, idx, size, fill=(.5, .5, 1))
        g = np.concatenate([np.clip(glow(self, P, N, F), 0, 1), np.clip(glow(self, bP, bN, self.along, st), 0, 1)])
        im = Image.fromarray((_spread(g, idx, size, fill=(0, 0, 0)) * 255).astype(np.uint8)).resize((glow_size,) * 2, Image.LANCZOS)
        self.images['glow'] = np.asarray(im) / 255
        # One skin from here on.
        n = len(self.V)
        self.V, self.N, self.uv = np.concatenate([self.V, self.bV]), np.concatenate([self.N, self.bN]), np.concatenate([self.uv, self.bUV])
        self.T = np.concatenate([self.T, self.bT + n])
        self.skin = np.concatenate([self.skin, hair_weights(self, self.bV, self.bS)])
        # The fur along the blanket is a mesh of its own: a cub wears no blanket, and it would stay there for no reason.
        loose = np.concatenate([np.zeros(n, bool), np.array([b['kind'] == 'fringe' for b in self.blades])[self.bS[:, 2].astype(int)]])
        mine = loose[self.T[:, 0]]
        at = np.cumsum(loose) - 1
        self.add('fringe', self.V[loose], at[self.T[mine]], 'body', skin=self.skin[loose], uv=self.uv[loose], N=self.N[loose])
        to = np.cumsum(~loose) - 1
        self.T = to[self.T[~mine]]
        self.V, self.N, self.uv, self.skin = self.V[~loose], self.N[~loose], self.uv[~loose], self.skin[~loose]
        print(f'whole skin: {len(self.V)} vertices, {len(self.T)} triangles, box {np.round(self.V.min(0), 2)} {np.round(self.V.max(0), 2)}')


# --- the lion ---------------------------------------------------------------------------------------------------------

# The line between the lips, from the middle to the corner, in the head's own measures.
LIPS = np.array([(0, -.112), (.026, -.136), (.053, -.152), (.082, -.161), (.110, -.165), (.130, -.168)])
FANG = np.array([(.098, -.120, .370), (.104, -.180, .392), (.106, -.245, .390), (.102, -.315, .372)])


def build():
    c = Lion('lion_snow')
    c.fold = (.52, .48, .38)
    c.bone('root', None, (0, 0, 0))
    c.bone('hips', 'root', (0, 1.10, -.62 - REAR))
    c.bone('spine', 'hips', (0, 1.12, -.24 - REAR * .4))
    c.bone('chest', 'spine', (0, 1.10, .16))
    c.bone('neck1', 'chest', (0, 1.28, .44))
    c.bone('neck2', 'neck1', (0, 1.50, .64))
    c.bone('head', 'neck2', (0, 1.70, .82))
    c.bone('jaw', 'head', h(0, -.09, .08))
    for s, k in ((1, 'L'), (-1, 'R')):
        c.bone('ear' + k, 'head', h(s * .205, .115, -.06))
        c.bone('ear_tip' + k, 'ear' + k, h(s * .270, .205, -.03))
        c.bone('mane' + k + '0', 'head', (s * .30, 1.72, .84))
        c.bone('mane' + k + '1', 'mane' + k + '0', (s * .40, 1.52, .72))
        c.bone('mane' + k + '2', 'mane' + k + '1', (s * .44, 1.28, .60))
        c.bone('fa' + k, 'chest', (s * .25, 1.04, .34))
        c.bone('fb' + k, 'fa' + k, (s * .28, .66, .25))
        c.bone('fc' + k, 'fb' + k, (s * .285, .30, .34))
        c.bone('fd' + k, 'fc' + k, (s * .29, .13, .38))
        c.bone('ha' + k, 'hips', (s * .21, 1.00, -.60 - REAR))
        c.bone('hb' + k, 'ha' + k, (s * .29, .64, -.40 - REAR))
        c.bone('hc' + k, 'hb' + k, (s * .285, .37, -.77 - REAR))
        c.bone('hd' + k, 'hc' + k, (s * .29, .13, -.68 - REAR))
    c.bone('maneM0', 'head', (0, 2.02, .78))
    c.bone('maneM1', 'maneM0', (0, 1.96, .58))
    c.bone('maneM2', 'maneM1', (0, 1.78, .42))
    T = np.array([(0, 1.24, -.90), (0, 1.12, -1.10), (0, .95, -1.26), (0, .79, -1.42), (0, .69, -1.61), (0, .68, -1.84)]) + [0, .03, -REAR - .03]
    for i in range(5):
        c.bone(f'tailM{i}', 'hips' if i == 0 else f'tailM{i - 1}', T[i])
    c.tail = T

    # Body: a deep chest, a belly that rises towards the hips.
    c.chain([(0, 1.13, -.66 - REAR), (0, 1.11, -.36 - REAR * .5), (0, 1.07, .06), (0, 1.10, .36)], [.365, .346, .366, .37], ['hips', 'spine', 'chest', 'chest'], .18, 'body')
    c.ball((0, .98, .34), (.32, .34, .32), 'chest', .16, 'body', turn=(-14, 0, 0))
    c.chain([(0, 1.24, .42), (0, 1.48, .62), (0, 1.70, .82)], [.33, .28, .22], ['neck1', 'neck2', 'head'], .14, 'body')
    # Spine and shoulder blades under the skin.
    c.cone((.12, 1.36, .20), (.24, 1.08, .36), .10, .15, 'chest', .10, 'body', mirror=True)

    # Front legs: columns, with the muscle of the arm and a strong wrist.
    c.chain([(.235, 1.04, .33), (.285, .68, .245), (.285, .33, .325), (.29, .15, .36)], [.222, .172, .142, .146], ['faL', 'fbL', 'fcL', 'fdL'], .10, 'leg', mirror=True)
    c.ball((.30, .58, .30), (.128, .21, .140), 'fbL', .08, 'leg', mirror=True, flow=(0, -1, 0))
    c.cone((.285, .70, .17), (.285, .62, .12), .085, .05, 'fbL', .08, 'leg', mirror=True)
    c.ball((.285, .32, .345), (.132, .11, .130), 'fcL', .07, 'leg', mirror=True, flow=(0, -1, 0))
    # Hind legs: round thigh, knee, hock.
    c.ball((.230, .99, -.58 - REAR), (.230, .365, .355), 'haL', .12, 'leg', turn=(-12, 0, 0), mirror=True, flow=(0, -1, -.2))
    c.chain([(.245, .88, -.52 - REAR), (.30, .62, -.42 - REAR)], [.262, .198], ['haL', 'hbL'], .10, 'leg', mirror=True)
    c.chain([(.30, .62, -.42 - REAR), (.295, .37, -.735 - REAR), (.295, .15, -.68 - REAR)], [.198, .138, .146], ['hbL', 'hcL', 'hdL'], .06, 'leg', mirror=True)
    c.cone((.295, .56, -.62 - REAR), (.295, .40, -.80 - REAR), .072, .062, ('hbL', 'hcL'), .06, 'leg', mirror=True)
    for z, b in ((.40, 'fdL'), (-.64 - REAR, 'hdL')):
        c.ball((.295, .105, z - .01), (.172, .118, .180), b, .05, 'paw', mirror=True, flow=(0, -.2, 1), hair=.4)
        for dx, dz, r in TOES:
            c.cone((.295 + dx * .75, .105, z + dz - .10), (.295 + dx, r + .010, z + dz), r * .8, r, b, .016, 'paw', mirror=True, flow=(0, -.2, 1), hair=.4)

    # Tail: a rope that comes down and rises again, with a tuft.
    q = curve(T, 14)
    fat = np.interp(np.linspace(0, 1, 14), [0, .15, .8, 1], [.080, .050, .036, .03])
    for i in range(13):
        c.cone(q[i], q[i + 1], fat[i], fat[i + 1], (f'tailM{min(4, int(i / 13 * 5))}', f'tailM{min(4, int((i + 1) / 13 * 5))}'), .006, 'tail')

    face(c)
    # The mass of the mane: a hood around the head, the neck, the shoulders, and a long bib.
    c.ball((0, 1.93, .74), (.405, .43, .32), 'head', .10, 'mass', turn=(-22, 0, 0))
    c.ball((0, 2.13, .90), (.225, .175, .20), 'head', .12, 'mass', turn=(40, 0, 0))
    c.cone((.255, 1.92, .90), (.290, 1.46, .96), .135, .21, ('head', 'neck2'), .10, 'ruff', mirror=True)
    c.ball((0, 1.60, .62), (.47, .46, .38), 'neck2', .14, 'mass')
    c.ball((.20, 1.28, .52), (.300, .36, .30), 'neck1', .14, 'mass', mirror=True)
    c.ball((0, 1.52, .36), (.27, .19, .20), 'neck1', .12, 'withers')
    c.cone((0, 1.44, .94), (0, .94, .80), .38, .20, ('neck2', 'chest'), .14, 'ruff', squash=((0, 0, 1), .85))
    locks(c)
    return c


EAR = h(.248, .165, -.030)
TOES = ((-.122, .100, .064), (-.043, .165, .070), (.043, .165, .070), (.122, .100, .064))


def face(c):
    S = SIZE
    def ball(p, r, b='head', k=.07, tag='head', **o):
        c.ball(h(*p), np.array(r) * S, b, k * S, tag, **o)
    def cone(a, b, r1, r2, bone='head', k=.05, tag='head', **o):
        c.cone(h(*a), h(*b), r1 * S, r2 * S, bone, k * S, tag, **o)
    ball((0, .075, .0), (.205, .180, .23))
    ball((0, .118, .130), (.152, .088, .11), k=.07)
    ball((.112, -.025, .140), (.078, .100, .130), k=.07, mirror=True)
    # A wedge: from the crest to the nose one straight slope, the bridge wide and flat between the eyes.
    cone((0, .128, .165), (0, -.012, .432), .070, .050, tag='muzzle', k=.05, squash=((0, 1, 0), .80))
    cone((.020, .060, .27), (.026, -.016, .41), .042, .036, tag='muzzle', k=.04, mirror=True)
    # Two great square lips that hang over the chin.
    ball((.062, -.080, .398), (.090, .086, .104), k=.026, tag='muzzle', mirror=True, flow=(1, -.35, -.7), hair=.5)
    ball((.072, -.086, .295), (.082, .080, .130), k=.05, tag='muzzle', mirror=True, flow=(1, -.35, -.7), hair=.5)
    ball((0, -.070, .400), (.05, .056, .085), k=.03, tag='muzzle', flow=(0, -1, 0), hair=.5)
    cone((.066, -.150, .10), (.046, -.182, .335), .088, .070, 'jaw', .05, 'jaw', flow=(0, -1, -.4), hair=.5, mirror=True)
    ball((0, -.196, .385), (.086, .064, .078), 'jaw', .04, 'jaw', flow=(0, -1, -.4), hair=.5)
    # Nose: a wide grey wedge with nostrils, and the furrow under it.
    ball((0, -.018, .478), (.050, .021, .026), k=.014, tag='nose', hair=0)
    ball((.028, -.032, .480), (.027, .022, .026), k=.010, tag='nose', hair=0, mirror=True)
    cone((0, -.042, .490), (0, -.074, .488), .021, .010, k=.013, tag='nose', hair=0)
    ball((.029, -.035, .507), (.011, .007, .014), k=.007, op=CUT, turn=(0, 20, 24), mirror=True)
    cone((0, -.066, .512), (0, -.120, .500), .0050, .0060, k=.013, op=CUT)
    # Eyes that look straight ahead from under calm brows.
    ball((.099, .086, .272), (.046, .025, .055), k=.018, op=CUT, turn=(0, 20, 4), mirror=True)
    cone((.036, .134, .252), (.150, .140, .180), .030, .024, k=.03, tag='brow', mirror=True)
    cone((.066, .034, .272), (.150, .044, .208), .022, .026, k=.03, tag='brow', mirror=True)
    # The mouth is a real opening, so the jaw can drop.
    n = 25
    lips = curve(np.c_[LIPS, LIPS[:, 0] * 0], n)
    z = (c.on_body(h(0, 0, 0) + lips * S + [0, 0, .20], np.tile([0, 0, 1.], (n, 1)))[:, 2] - HEAD[2]) / S
    for i, (x, y, _) in enumerate(lips):
        c.cone(h(x * 1.04, y, z[i] + .022), h(x * .8, y, z[i] - .15 * (1 - .5 * (i / (n - 1)) ** 3)), .0042 * S, .0042 * S, 'head', .012, 'slit', op=CUT, mirror=i > 0)
    # Ears: large and round, low on the sides, half sunk in the mane.
    ball((.248, .165, -.030), (.086, .096, .040), ('earL', 'ear_tipL'), k=.03, tag='ear', turn=(-14, 42, -46), mirror=True, flow=(.6, 1, 0))
    ball((.263, .165, .014), (.058, .068, .030), 'earL', k=.014, tag='inner', op=CUT, turn=(-14, 42, -46), mirror=True)


def ways(P):
    """Where the hair of the mane goes: back over the crown, back and down at the sides, down on the chest; in waves."""
    P = np.asarray(P, float)
    x, y, z = P.T
    o = x * 0
    top = np.stack([x * 1.0, o + .16, o - 1.0], 1)
    side = np.stack([.18 * np.sign(x) * np.minimum(1, abs(x) / .15), o - .62 - .30 * smooth(1.9, 1.4, y), o - .72], 1)
    low = np.stack([x * .35, o - 1.0, .10 - .55 * smooth(.85, .40, z)], 1)
    a = smooth(1.92, 2.12, y)[:, None]
    b = (smooth(1.66, 1.24, y) * smooth(.36, .85, z))[:, None]
    d = side * (1 - a) + top * a
    # Around the face it opens like a crown: outwards and back.
    rim = np.stack([x, y - 1.86, o], 1)
    rim = rim / np.maximum(.05, np.linalg.norm(rim, axis=1))[:, None] * .62
    rim = rim + np.stack([o, -.08 - .80 * np.minimum(1, abs(x) / .30) * smooth(2.10, 1.92, y), o - .72], 1)
    f = smooth(.94, 1.10, z)[:, None]
    d = d * (1 - f) + rim * f
    d = unit(d * (1 - b) + low * b)
    wave = np.stack([noise(P + k, 2.6) - .5 for k in (0, 11.3, 23.1)], 1)
    return unit(d + wave * 1.25)


def way(p):
    return ways(np.asarray(p, float)[None])[0]


def locks(c):
    """The mane, lock by lock: roots spread evenly on the mass, the back ones first, longer where a lion has them longer."""
    rng = c.rng
    Q = c.under(HAIR)
    lo, hi = np.array([-.85, .6, .0]), np.array([.85, 2.55, 1.40])
    v = .03
    ax = [np.arange(lo[i], hi[i], v) for i in range(3)]
    F = field(np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3), Q).reshape([len(a) for a in ax])
    V = measure.marching_cubes(F, 0, spacing=(v,) * 3)[0] + lo
    V = V[V[:, 0] >= -.005]
    # Where the mane is the outer skin, and not in front of the ears.
    V = V[(c.near(V, *HAIR) < .09) & (c.near(V, *HAIR) < c.near(V, 'body') + .02) & (c.near(V, 'leg') > -.01) & (c.near(V, *FACE) > .012) & (np.linalg.norm(V - EAR - [0, -.01, .04], axis=1) > .115)]
    V = V[rng.permutation(len(V))]
    taken = []
    for p in V:
        x, y, z = p
        if z < .25 or (z < .36 and y > 1.62):
            continue
        if y > 1.95 and abs(x) < .20 and z > 1.09:
            continue
        front = max(smooth(1.0, 1.12, z) * smooth(1.45, 1.7, y), smooth(1.00, 1.08, z) * smooth(1.95, 2.05, y))
        gap = .100 - .010 * front
        if all(np.linalg.norm(p - q) > gap for q, _ in taken):
            taken.append((p, front))
    for p, front in taken:
        x, y, z = p
        top, low = smooth(1.92, 2.14, y), smooth(1.35, 1.0, y)
        length = (.40 - .06 * top + .06 * low - .12 * front) * rng.uniform(.8, 1.2)
        width = (.150 - .040 * front) * rng.uniform(.8, 1.2)
        lift = rng.uniform(.02, .10) + (.10 if rng.random() < .16 else 0) + .05 * top
        for s in ((1, -1) if x > .02 else (1,)):
            if s < 0:  # not a mirror: the same place, another lock
                length, width, lift = length * rng.uniform(.88, 1.12), width * rng.uniform(.9, 1.1), lift * rng.uniform(.8, 1.2)
            q = p * [s, 1, 1] + rng.normal(0, .010, 3)
            c.comb(q, way, length, width, lift, HAIR, sway=.30, twist=rng.normal(0, .12), ridge=.10, full=.3, root=.7)
    # Rows set by hand around the face, where every lock is seen: the hood never shows.
    for y, z, a0, a1, l in ((1.84, 1.150, 44, 126, .24), (1.84, 1.095, 12, 126, .28), (1.82, 1.035, 6, 126, .32), (1.80, .975, 0, 126, .34),
                            (1.52, 1.13, 62, 118, .34), (1.50, 1.06, 56, 118, .38)):
        side = np.arange(a0, a1, 12.5)
        for a in np.concatenate([side, -side[side > 0]]):
            t = np.radians(a + rng.normal(0, 2.5))
            o = np.array([0, y, z])
            p = c.on_body(o[None], np.array([[np.sin(t), np.cos(t), .10]]), outside=('ear',))[0]
            if (p[1] < 2.02 + .5 * max(0, abs(p[0]) - .05) and c.near(p[None], *FACE)[0] < .008) or np.linalg.norm(p * np.sign([p[0], 1, 1]) - EAR - [0, 0, .05]) < .085:
                continue
            c.comb(p, way, l * rng.uniform(.85, 1.2), rng.uniform(.085, .120), rng.uniform(.04, .16), HAIR, sway=.15, twist=rng.normal(0, .12), ridge=.12, full=.3, root=.6)
    # The end of the bib, to the knees.
    for i in range(28):
        a = (i + .5) / 28 * 2 - 1
        p = np.array([a * .23 + rng.normal(0, .015), .94 - .10 * (1 - a * a) + rng.uniform(-.05, .10), .92 - .22 * a * a])
        c.comb(p, lambda q: np.array([q[0] * .1, -1, -.05]), rng.uniform(.24, .36), rng.uniform(.10, .15), .05, HAIR, sway=.15, twist=rng.normal(0, .2), ridge=.12, root=.7)
    # The pale tuft of the chin.
    for i in range(15):
        a = i / 14 * 2 - 1
        p = h(a * .070, -.205, .455 - .05 * abs(a) - (i % 3) * .035)
        d = unit([a * .10, -1, -.06 + .1 * (i % 2)])
        l = (.17 - .05 * abs(a)) * rng.uniform(.85, 1.15)
        s = np.linspace(0, 1, ROWS)[:, None]
        c.blade(p + d * l * s + np.array([0, 0, -.05]) * s ** 2, np.tile(unit([1, 0, rng.normal(0, .3)]), (ROWS, 1)), .072, 'chin', ridge=.2, root=.9)
    # The tuft of the tail.
    d0 = unit(c.tail[-1] - c.tail[-2])
    for i in range(26):
        a = i * 2.4
        at = c.tail[-1] - d0 * (.20 - .012 * i)
        out = unit(np.cross(d0, [1, 0, 0])) * np.cos(a) + np.array([1, 0, 0]) * np.sin(a)
        l = rng.uniform(.26, .40)
        s = np.linspace(0, 1, ROWS)[:, None]
        path = at + out * .022 + d0 * l * s + out * (.060 * np.sin(s * 2.6) * (1 - .35 * i / 26))
        c.blade(path, np.tile(np.cross(d0, out), (ROWS, 1)), rng.uniform(.06, .085), 'tail', ridge=.3)
    # Feathers behind the elbows.
    for s in (1, -1):
        for i in range(5):
            p = np.array([s * (.30 + .025 * (i % 2)), .72 - i * .045, .115 + .01 * i])
            c.comb(p, lambda q: np.array([s * .12, -.75, -.7]), .15, .055, .22, ('leg',), 'elbow', sway=.2)


# --- bones and weights ------------------------------------------------------------------------------------------------

def mane_weights(c, P, s=0.0):
    """Head, neck and chest share the mane by nearness; the ends of the locks hang on the bones that swing."""
    w = np.zeros((len(P), len(c.bones)))
    b = c.bones.index
    far = lambda p, k=(1, 1, 1): np.linalg.norm((P - p) * k, axis=1)
    hd = smooth(.60, .30, far([0, 1.84, .92]))
    n2 = smooth(.64, .30, far([0, 1.56, .72]))
    n1 = smooth(.72, .36, far([0, 1.28, .62]))
    w[:, b('head')] = hd
    w[:, b('neck2')] = (1 - hd) * n2
    w[:, b('neck1')] = (1 - hd) * (1 - n2) * n1
    w[:, b('chest')] = (1 - hd) * (1 - n2) * (1 - n1)
    # The swing: none at the face and the saddle, more towards the tip.
    s = np.broadcast_to(s, len(P))
    m = (.16 + .62 * s) * (hd + (1 - hd) * (.75 * n2 + (1 - n2) * .30 * n1)) * smooth(1.16, .96, P[:, 2]) * smooth(.8, 1.05, P[:, 1])
    out = w * (1 - m)[:, None]
    x = P[:, 0]
    up = smooth(1.70, 1.98, P[:, 1]) * smooth(.40, .22, np.abs(x))
    for names, part in ((('maneM0', 'maneM1', 'maneM2'), up), (('maneL0', 'maneL1', 'maneL2'), (1 - up) * smooth(-.10, .10, x)), (('maneR0', 'maneR1', 'maneR2'), (1 - up) * smooth(.10, -.10, x))):
        near = np.stack([np.exp(-np.linalg.norm(P - c.at(n), axis=1) / .10) for n in names], 1)
        near /= near.sum(1, keepdims=True)
        for i, n in enumerate(names):
            out[:, b(n)] += m * part * near[:, i]
    return out


def hair_weights(c, V, S):
    out = np.zeros((len(V), len(c.bones)))
    kinds = np.array([b['kind'] for b in c.blades])[S[:, 2].astype(int)]
    m = kinds == 'mane'
    out[m] = mane_weights(c, V[m], S[m, 0])
    out[kinds == 'chin', c.bones.index('jaw')] = 1
    m = kinds == 'tail'
    out[m, c.bones.index('tailM4')] = 1
    m = (kinds == 'elbow') | (kinds == 'fringe')
    out[m] = c.weights_at(V[m])
    return out


def keep(c):
    def fn(V, skin):
        b = c.bones.index
        plain = c.near(V, 'body', 'leg', *FACE, 'ear')
        m = smooth(-.02, .05, plain - c.near(V, *HAIR))[:, None]
        # The neck under the mane goes with it, or the two would part.
        m = np.maximum(m, (smooth(1.18, 1.34, V[:, 1]) * smooth(.22, .40, V[:, 2]))[:, None])
        s = skin * (1 - m) + mane_weights(c, V) * m
        X = local(V)
        x, y, z = np.abs(X[:, 0]), X[:, 1], X[:, 2]
        # The face is one with the head; the jaw carries exactly what is under the lips.
        f = (smooth(.05, .0, c.near(V, *FACE)) * smooth(-.06, .06, z))[:, None]
        f = np.maximum(f, smooth(.02, .10, z)[:, None] * (V[:, 1] > 1.45)[:, None] * smooth(.05, .0, c.near(V, *FACE))[:, None])
        only = np.zeros(len(c.bones)); only[b('head')] = 1
        s = s * (1 - f) + only * f
        ear = smooth(.02, .0, c.near(V, 'ear')) * smooth(.06, .12, y)
        for k, sign in (('L', 1), ('R', -1)):
            e = (ear * (X[:, 0] * sign > .1))[:, None]
            only = np.zeros(len(c.bones)); only[b('ear' + k)] = .6; only[b('ear_tip' + k)] = .4
            s = s * (1 - e) + only * e
        line = np.interp(x, LIPS[:, 0], LIPS[:, 1])
        soft = np.interp(x, [.09, .15], [.003, .05])
        w = smooth(soft, -soft, y - line) * smooth(.06, .18, z) * smooth(.21, .13, x) * (y > -.32) * smooth(.06, .02, c.near(V, 'jaw', 'muzzle'))
        only = np.zeros(len(c.bones)); only[b('jaw')] = 1
        return s * (1 - w[:, None]) + only * w[:, None]
    return fn


def clump(c, V, N):
    F = c.flow(V, N)
    bare = smooth(.03, .10, c.near(V, *FACE, 'paw', 'ear', 'tail'))
    return (strands(V, F, .07, .34) - .5) * .010 * bare


# --- paint ------------------------------------------------------------------------------------------------------------

def stroke(q, pts, r, ends=.7, soft=.006):
    """A brush stroke on a plane: thick in the middle, thin at the ends."""
    line = curve(np.c_[np.asarray(pts, float), np.zeros(len(pts))], 22)[:, :2]
    best = np.full(len(q), 9.0)
    for i in range(len(line) - 1):
        a, b = line[i], line[i + 1]
        t = np.clip(((q - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
        w = r * np.sin(np.pi * np.clip((i + t + .2) / (len(line) - .6), 0, 1)) ** ends
        best = np.minimum(best, np.linalg.norm(q - a - t[:, None] * (b - a), axis=1) - w)
    return smooth(soft, -soft, best)


def shard(q, points):
    """Distance to a polygon with sharp corners (negative inside)."""
    p = np.asarray(points, float)
    d = np.full(len(q), 9.0)
    inside = np.zeros(len(q), bool)
    for a, b in zip(p, np.roll(p, -1, 0)):
        t = np.clip(((q - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
        d = np.minimum(d, np.linalg.norm(q - a - t[:, None] * (b - a), axis=1))
        cross = (a[1] > q[:, 1]) != (b[1] > q[:, 1])
        with np.errstate(divide='ignore', invalid='ignore'):
            inside ^= cross & (q[:, 0] < (b[0] - a[0]) * (q[:, 1] - a[1]) / (b[1] - a[1]) + a[0])
    return np.where(inside, -d, d)


def signs(c, P):
    """
    The turquoise paint, seen from the side (z, y): from the temple back over the mane like a forked blade, a fin at the corner
    of the mouth, dashes down the beard, and a hook with a stem on the chest. Around the eye it is drawn on the face.
    """
    x = np.abs(P[:, 0])
    # On the chest the drawing turns around it, or it would smear where the fur looks ahead.
    turn = np.arctan2(x, P[:, 2] - .48)
    z = P[:, 2] + (.48 + .52 * (np.pi / 2 - turn) - P[:, 2]) * smooth(1.56, 1.46, P[:, 1])
    q = np.stack([z, P[:, 1]], 1)
    side = smooth(.13, .20, x)
    B = lambda *p, r, e=.7: stroke(q, p, r, e)
    out = side * np.max([
        B((1.24, 2.09), (1.15, 2.08), (1.10, 2.04), (1.12, 1.96), (1.07, 1.90), r=.013),
        B((1.13, 1.97), (1.05, 1.88), (.92, 1.81), (.74, 1.73), (.58, 1.64), (.44, 1.54), r=.036, e=.9),
        B((1.09, 1.83), (.98, 1.77), (.84, 1.71), (.66, 1.66), r=.015),
        smooth(.006, -.006, shard(q, [(1.42, 1.735), (1.45, 1.64), (1.50, 1.600), (1.40, 1.585), (1.31, 1.535), (1.37, 1.64)])),
        B((1.33, 1.61), (1.27, 1.57), (1.20, 1.52), r=.016, e=.5),
        B((1.10, 1.50), (1.05, 1.40), (1.00, 1.30), (.98, 1.18), r=.022),
        B((1.03, 1.47), (.97, 1.38), (.93, 1.28), r=.012),
        B((1.12, 1.36), (1.07, 1.26), (1.06, 1.12), r=.012),
    ], 0)
    hook = smooth(.10, .18, x)
    return np.maximum(out, hook * np.max([
        B((.52, 1.26), (.60, 1.18), (.70, 1.13), (.81, 1.16), (.92, 1.27), r=.026, e=.8),
        B((.69, 1.16), (.71, 1.07), (.68, .93), r=.020, e=.6)], 0))


def shadow(X):
    """The paint around the eye, on the face: over the lid, down along the bridge, and it ends on the lip."""
    f = np.stack([np.abs(X[:, 0]), X[:, 1]], 1)
    over = stroke(f, [(.150, .092), (.128, .120), (.095, .128), (.062, .112), (.046, .076), (.054, .034), (.080, .004)], .0125, .5, .003)
    return over * (X[:, 2] > .10)


SHARDS = (
    [(.10, .72), (.175, .660), (.235, .610), (.395, .580), (.315, .530), (.290, .555), (.235, .565), (.150, .640)],
    [(.10, .635), (.205, .560), (.270, .520), (.222, .512), (.300, .440), (.340, .335), (.255, .415), (.190, .455), (.140, .490), (.200, .520), (.120, .585)],
)


def tribal(P, ragged):
    """Black barbs on the front legs, from behind the shoulder to the shin."""
    q = (P[:, [2, 1]] + [-.05, .11]) + (ragged - .5)[:, None] * .004
    return smooth(.004, -.003, np.min([shard(q, b) for b in SHARDS], 0)) * smooth(.24, .30, np.abs(P[:, 0]))


# The mask, drawn on the face in its own measures (x, y, z), left side; the points fall on the skin.
WIRES = (
    # The bridge: two borders and the bars between them.
    ([(.028, .012, .43), (.036, .058, .35), (.034, .100, .28)], .0060, 1),
    ([(0, .022, .43), (.016, .016, .43), (.028, .012, .43)], .0046, 0),
    ([(0, .070, .34), (.020, .056, .35), (.036, .058, .35)], .0046, 0),
    ([(0, .112, .27), (.020, .096, .28), (.034, .100, .28)], .0046, 0),
    # Around the eye.
    ([(.034, .100, .28), (.056, .138, .26), (.098, .150, .235), (.140, .134, .20), (.164, .096, .19)], .0078, 1),
    ([(.164, .096, .19), (.146, .066, .21), (.118, .052, .26), (.084, .050, .29), (.054, .054, .32), (.036, .058, .35)], .0062, 1),
    # The horns on the brow; the fur of the forehead comes down between them.
    ([(0, .136, .24), (.024, .150, .225), (.048, .186, .19), (.070, .222, .15), (.094, .262, .11)], .0066, 1),
    ([(.034, .100, .28), (.044, .142, .25), (.074, .184, .20), (.094, .262, .11)], .0066, 1),
    ([(.098, .150, .235), (.092, .166, .22), (.118, .188, .19), (.152, .206, .15), (.190, .232, .09)], .0060, 1),
    ([(.140, .134, .20), (.160, .152, .17), (.186, .180, .13), (.190, .232, .09)], .0060, 1),
    ([(.164, .096, .19), (.186, .118, .14), (.186, .180, .13)], .0052, 0),
    # The claws on the cheek, down and back.
    ([(.164, .096, .19), (.180, .060, .17), (.192, .030, .14), (.206, .004, .09)], .0088, 2),
    ([(.134, .058, .235), (.146, .024, .23), (.164, -.008, .20), (.184, -.034, .16)], .0088, 2),
    ([(.092, .050, .285), (.106, .018, .27), (.124, -.014, .25), (.146, -.042, .22)], .0078, 2),
)
PLATE = ((0, .010), (.028, .008), (.038, .060), (.060, .076), (.100, .084), (.140, .092), (.160, .092), (.184, .056), (.202, .026), (.194, .080),
         (.194, .180), (.194, .238), (.150, .212), (.118, .208), (.102, .222), (.097, .270), (.066, .228), (.044, .194), (.020, .160), (0, .142))


def mask(c, P):
    """The dark plates of the mask on the skin, and the gold painted under the wires, for when they are too far to be drawn."""
    X = local(P)
    q = np.stack([np.abs(X[:, 0]), X[:, 1]], 1)
    here = (X[:, 2] > .03) * smooth(.03, .015, c.near(P, *FACE, *HAIR))
    plate = smooth(.004, -.003, shard(q, PLATE)) * here
    gold = np.zeros(len(P))
    near = here > 0
    for pts, r, _ in WIRES:
        p = wire(c, pts)
        g = np.full(near.sum(), 9.0)
        a_ = np.stack([np.abs(P[near, 0]), P[near, 1], P[near, 2]], 1)
        for a, b in zip(p[:-1], p[1:]):
            t = np.clip(((a_ - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
            g = np.minimum(g, np.linalg.norm(a_ - a - t[:, None] * (b - a), axis=1))
        gold[near] = np.maximum(gold[near], smooth(r * SIZE * 1.25, r * SIZE * .8, g))
    return plate * (1 - shadow(X)), gold * here


def wire(c, pts, lift=.0):
    """A line of the mask, laid on the skin."""
    key = (tuple(map(tuple, pts)), lift)
    if key not in c.wires:
        n = max(4, 1 + 3 * (len(pts) - 1))
        p = curve(np.array([h(*q) for q in pts]), n)
        Q = np.array([r for r, t in zip(c.rows, c.tags) if t in (*FACE, *HAIR) and r[10] == JOIN])
        for _ in range(5):
            e = np.eye(3) * .004
            N = unit(np.stack([field(p + d, Q) - field(p - d, Q) for d in e], 1))
            p = p - N * (field(p, Q) - lift)[:, None]
        if pts[0][0] == 0: p[0, 0] = 0
        if pts[-1][0] == 0: p[-1, 0] = 0
        c.wires[key] = p
    return c.wires[key]


def tones(c, P, N, F, st, k):
    teal = signs(c, P)
    if st is not None:
        return hair_tones(c, P, F, st, k, teal)
    X = local(P)
    x, y, z = np.abs(X[:, 0]), X[:, 1], X[:, 2]
    lock, hair = strands(P, F, .05, .45), strands(P, F, .009, .20)
    short = strands(P, F, .017, .26)
    fur = 1 - .15 * smooth(.04, .01, c.near(P, *FACE))
    # Light from above, painted in: pale on the back and the front of the legs, blue-grey below and behind.
    col = np.tile(k['coat'], (len(P), 1))
    col = mix(col, k['shade'], smooth(.35, -.75, N[:, 1] + (lock - .5) * .4) * .62)
    col = mix(col, k['pale'], smooth(.2, .9, N[:, 1] * .7 + N[:, 2] * .55 + (lock - .5) * .3) * .55)
    leg = smooth(.05, .02, c.near(P, 'leg', 'paw'))
    col = mix(col, k['pale'], leg * smooth(.55, .15, P[:, 1] + (lock - .5) * .2) * .35)
    # Short brush strokes of fur, quiet.
    col = mix(col, k['shade'], smooth(.46, .20, short) * .34 * fur)
    col = mix(col, k['shade'] * .92, smooth(.38, .14, hair) * .26 * fur)
    col = mix(col, k['pale'], smooth(.60, .84, short * .5 + hair * .5) * .42 * fur)
    fold = smooth(.92, .45, c.crease(P))
    under = smooth(.10, .0, np.abs(P[:, 1] - .72) - .12) * smooth(.27, .12, np.abs(P[:, 0]))
    rear = smooth(.07, .0, np.abs(P[:, 2] - np.where(P[:, 2] > -.1, .235, -.80 - REAR))) * smooth(.95, .75, P[:, 1]) * smooth(.12, .25, P[:, 1])
    col = mix(col, k['shade'] * (.66 + .34 * short)[:, None], np.clip(fold * .6 + under * .55 + rear * .40, 0, .8) * fur)
    # Between the toes.
    col = mix(col, k['shade'] * .7, smooth(.03, .0, c.near(P, 'paw')) * smooth(.62, .25, c.crease(P)) * .8)
    face = smooth(.04, .01, c.near(P, *FACE)) * smooth(-.02, .10, z)
    # The forehead is fur of the mane that comes down between the horns of the mask.
    col = mix(col, fur_of_mane(c, P, F, k), face * smooth(.11, .16, y))
    col = mix(col, k['pale'], face * smooth(-.02, -.08, y + (lock - .5) * .05) * smooth(.22, .30, z) * .50)
    col = mix(col, k['shade'], face * smooth(.10, .16, x) * smooth(.28, .16, z) * .5)
    col = mix(col, k['pale'], face * smooth(-.165, -.185, y) * .8)
    col = mix(col, fur_of_mane(c, P, F, k), smooth(.02, .004, c.near(P, 'ear')) * smooth(.06, .10, y) * .8)
    ear = smooth(.02, .004, c.near(P, 'ear')) * smooth(.06, .10, y)
    col = mix(col, k['shade'] * .62, ear * smooth(.0, .02, c.near(P, 'ear') + .028) * smooth(.15, .6, N[:, 2]) * .55)
    mass = smooth(-.005, .02, c.near(P, 'body', 'leg', *FACE) - c.near(P, *HAIR))
    col = mix(col, fur_of_mane(c, P, F, k), mass)
    col = mix(col, k['ink'], tribal(P, short) * (1 - mass))
    col = mix(col, k['sign'] * (.78 + .34 * short)[:, None], teal * np.maximum(mass, face) * smooth(.05, .35, hair + .2) * .95)
    col = mix(col, k['sign'], smooth(.02, .0, c.near(P, 'tail')) * smooth(-1.59 - REAR, -1.73 - REAR, P[:, 2]))
    # Whiskers' roots.
    for wx, wy, wz in ((.060, -.062, 0), (.092, -.076, 0), (.074, -.096, 0), (.112, -.058, 0), (.122, -.090, 0)):
        col = mix(col, k['root'] * .9, smooth(.0042, .0015, np.hypot((x - wx) * .7, y - wy)) * (z > .32) * .6)
    nose = smooth(.007, .001, c.near(P, 'nose')) * (z > .43)
    col = mix(col, k['nose'] * (1 - .35 * smooth(-.025, -.055, y))[:, None], nose)
    slit = field(P, np.array([r * np.where(np.arange(W) == 10, 0, 1) for r, g in zip(c.rows, c.tags) if g == 'slit']))
    col = mix(col, rgb('#463d4c'), smooth(.0060, .0012, slit))
    plate, gold = mask(c, P)
    plate = plate * (1 - nose)
    worn = noise(P, 46.0)
    col = mix(col, k['plate'] * (.7 + .8 * worn)[:, None], plate)
    col = mix(col, k['sign'] * (.80 + .3 * short)[:, None], shadow(X) * smooth(.04, .01, c.near(P, *FACE)))
    col = mix(col, k['gold'] * (.72 + .3 * smooth(-.2, .8, N[:, 1]))[:, None], gold)
    # Around the eyes the mask is open: bare skin, and a line of kohl along the lids.
    eye = np.hypot((x - .099) / .044, (y - .084 - .10 * (x - .099)) / .030) + 9 * (z < .1)
    col = mix(col, k['ink'], smooth(.84, .72, eye) * .85 * (1 - gold))
    return col * (.95 + .08 * hair + .04 * (lock - .5))[:, None]


def fur_of_mane(c, P, F, k):
    """Long hair, painted by where it is and where it goes: the locks and the mass under them wear the same strokes, so they read as one."""
    big, mid, fine = strands(P, F, .048, .55), strands(P, F, .019, .42), strands(P, F, .0085, .26)
    return mane_colour(k, P, .5 + (big - .5) * .30 + (mid - .5) * .60 + (fine - .5) * .55)


def mane_colour(k, P, v):
    # Wide, slow patches of light and shade, as in long hair that falls in waves.
    v = v + (noise(P, 5.0) - .5) * .30
    return np.stack([np.interp(v, [.02, .28, .52, .76, 1.0], np.array([k['deep'], k['root'], k['mane'], k['tip'], k['pale']])[:, j]) for j in range(3)], 1)


def hairs(c, s, t, i, thick, long):
    """Hairs one by one, from the root to the tip of their lock: they never break and never cross it."""
    w, l = c.bWide[i], c.bLong[i]
    # They fan out from the root and close at the tip, with a slow bend.
    o = c.rng_tone[i] * 6.3
    bend = (.34 * np.sin(s * 5.2 + o) + .12 * np.sin(s * 11 + o * 3 + t * 1.5)) * smooth(1, .6, s) + t * .25 * (1 - s)
    return np.clip((noise(np.stack([(t + bend) * w / 2 / thick, s * l / long + i * 3.7, i * 7.31], 1), 1.0) - .5) * 1.35 + .5, 0, 1)


def hair_tones(c, P, F, st, k, teal):
    s, t, i = st.T
    i = np.clip(np.round(i), 0, len(c.blades) - 1).astype(int)
    kinds = np.array([b['kind'] for b in c.blades])[i]
    own = c.rng_tone[i]
    f = hairs(c, s, t, i, .0062, .26)
    v = (hairs(c, s, t, i, .019, .45) - .5) * .46 + (f - .5) * .66 + (own - .5) * .14
    # Each lock is round: dark where it dips under its neighbours, light along its back and at its tip.
    v = v + .16 * (1 - t * t) - .13 + .20 * (smooth(.2, .9, s) - .6)
    # The root wears the strokes of the place it grows from, so no lock begins with a cut.
    col = mix(fur_of_mane(c, P, F, k), mane_colour(k, P, .5 + v), smooth(.08, .5, s))
    # The roots lie under other locks; the tips catch the light.
    col = col * (.88 + .12 * smooth(0, .4, s))[:, None]
    chin = (kinds == 'chin')[:, None]
    col = np.where(chin, k['pale'] * (.80 + .22 * f)[:, None] * (.90 + .10 * s)[:, None], col)
    soft = ((kinds == 'elbow') | (kinds == 'fringe'))[:, None]
    col = np.where(soft, mix(np.tile(k['coat'], (len(P), 1)), k['pale'], s) * (.76 + .34 * f)[:, None], col)
    white = np.array([b.get('white', False) for b in c.blades])[i][:, None]
    col = np.where(white, k['pale'] * (.82 + .22 * f)[:, None], col)
    # The paint catches on the hairs: ragged at its borders.
    paint = teal * smooth(.06, .34, f + teal * .5) * (kinds == 'mane')
    paint = np.maximum(paint, (kinds == 'tail') * smooth(.02, .30, s + (f - .5) * .3))
    return mix(col, k['sign'] * (.72 + .46 * f)[:, None], paint * .96)


COMMON = dict(coat=rgb('#acacbd'), pale=rgb('#dcdbe4'), shade=rgb('#848498'), deep=rgb('#4d4b60'), root=rgb('#757288'), mane=rgb('#9f9cb0'), tip=rgb('#cbc8d4'), nose=rgb('#9897a5'),
              ink=rgb('#24252e'), sign=rgb('#21a493'), plate=rgb('#2a2322'), gold=rgb('#d2a653'))
REGAL = dict(coat=rgb('#e6edf9'), pale=rgb('#ffffff'), shade=rgb('#a3b7de'), deep=rgb('#7089bf'), root=rgb('#93a9d6'), mane=rgb('#cfdcf4'), tip=rgb('#ffffff'), nose=rgb('#50587a'),
             ink=rgb('#101a35'), sign=rgb('#12d6d2'), plate=rgb('#0e1730'), gold=rgb('#ffcf52'))


def paint(c, P, N, F, st=None):
    return tones(c, P, N, F, st, COMMON)


def paint_last(c, P, N, F, st=None):
    """The last stage: white as new snow, the signs alight."""
    return tones(c, P, N, F, st, REGAL)


def relief(c, P, N, F):
    bare = smooth(.0, .03, c.near(P, 'nose')) * (.35 + .65 * smooth(.02, .12, c.near(P, 'muzzle', 'jaw', 'paw')))
    return (strands(P, F, .014, .16) - .5) * .0055 * bare + (strands(P, F, .05, .36) - .5) * .012 * bare


def glow(c, P, N, F, st=None):
    teal = signs(c, P)
    if st is not None:
        kinds = np.array([b['kind'] for b in c.blades])[np.clip(np.round(st[:, 2]), 0, len(c.blades) - 1).astype(int)]
        f = strands(P, F, .010, .14)
        teal = np.where(kinds == 'tail', smooth(.1, .5, st[:, 0]) * .8, teal * (kinds == 'mane') * smooth(.2, .6, f + teal * .3))
    else:
        teal = np.maximum(teal * smooth(-.02, .03, c.near(P, 'body', 'leg') - c.near(P, *HAIR)), shadow(local(P)) * smooth(.04, .01, c.near(P, *FACE)))
    return teal[:, None] * rgb('#0fb8b0') * .30


# --- what is fixed on him ---------------------------------------------------------------------------------------------

def solid(c, k=COMMON):
    """Claws, sabre fangs, the gold of the mask, the beads: always there, in one mesh."""
    V, T, C, W_ = [], [], [], []
    def put(vt, color, weights):
        v, t = vt
        T.append(np.asarray(t) + sum(map(len, V))); V.append(v)
        C.append(color if np.ndim(color) == 2 else np.tile(color, (len(v), 1)))
        W_.append(np.broadcast_to(weights, (len(v), len(c.bones))))
    def only(b):
        w = np.zeros(len(c.bones)); w[c.bones.index(b)] = 1
        return w
    for s, side in ((1, 'L'), (-1, 'R')):
        m = np.array([s, 1, 1])
        for z, b in ((.40, 'fd'), (-.64 - REAR, 'hd')):
            for dx, dz, r in TOES:
                p = np.array([.295 + dx, r + .012, z + dz + r * .80])
                q = np.array([p + [0, .006, -.012], p + [dx * .06, .004, .034], p + [dx * .12, -.030, .064], p + [dx * .12, -.072, .072]]) * m
                v, t = tube(q, [.026, .025, .017, .002], 6)
                a = np.clip(np.linalg.norm(v - q[0], axis=1) / .11, 0, 1)
                put((v, t), mix(np.tile(rgb('#3a3b48'), (len(v), 1)), rgb('#0e0e14'), smooth(0, .5, a)), only(b + side))
        # Fangs, old ivory that turns to gold.
        q = curve(np.array([h(*p) for p in FANG]), 8) * m
        v, t = tube(q, np.interp(np.linspace(0, 1, 8), [0, .2, .7, 1], [.016, .0175, .0120, .0015]) * SIZE, 9)
        a = np.clip((q[0, 1] - v[:, 1]) / (q[0, 1] - q[-1, 1]), 0, 1)
        put((v, t), np.stack([np.interp(a, [0, .18, .6, 1], [x, y, z, w]) for x, y, z, w in zip(rgb('#a9732a'), rgb('#dcae5a'), rgb('#f2dca6'), rgb('#fff6dc'))], 1), only('head'))
        for pts, r, kind in WIRES:
            if s < 0 and all(p[0] == 0 for p in pts):
                continue
            p = wire(c, pts, .005) * m
            n = len(p)
            u = np.linspace(0, 1, n)
            fat = r * SIZE * (np.interp(u, [0, .1, .6, 1], [.8, 1.25, 1.0, .10]) if kind == 2 else 1 + .15 * np.sin(u * np.pi))
            v, t = tube(p, fat, 5)
            light = .80 + .26 * smooth(-.004, .008, v[:, 1] - np.repeat(np.r_[p[:1], p, p[-1:]][:, 1], 5))
            put((v, t), np.clip(k['gold'] * light[:, None], 0, 1), only('head'))
        # A cylinder of gold and red beads around one lock.
        at, d = c.bead * m, unit(np.array(BEAD) * m)
        w = mane_weights(c, at[None], .75)[0]
        parts = [(-.082, .034, 'r'), (-.074, .046, 'r'), (-.052, .046, 'r'), (-.046, .040, 'g'), (-.024, .046, 'g'), (-.004, .038, 'g'), (.018, .046, 'g'), (.044, .040, 'g'), (.050, .046, 'r'), (.072, .046, 'r'), (.082, .034, 'r')]
        v, t = tube(np.array([at + d * a * .92 for a, _, _ in parts]), [r * .54 for _, r, _ in parts], 9)
        col = [rgb('#7a2f25') if p[2] == 'r' else k['gold'] * (.72 if p[1] < .045 else .92) for p in (parts[0], *parts, parts[-1])]
        put((v, t), np.repeat(np.array(col), 9, 0), w)
    # In the mouth, seen only when it opens: a tongue, and two short fangs below.
    v, t = tube(curve(np.array([h(0, -.158, .20), h(0, -.148, .28), h(0, -.152, .34), h(0, -.160, .375)]), 7), np.array([.034, .040, .043, .042, .038, .028, .008]) * SIZE, 8)
    v[:, 1] = h(0, -.152, 0)[1] + (v[:, 1] - h(0, -.152, 0)[1]) * .45 - .010 * np.exp(-(v[:, 0] / .012) ** 2)
    put((v, t), rgb('#a8505e'), only('jaw'))
    for s in (1, -1):
        v, t = tube(np.array([h(s * .046, -.190, .400), h(s * .049, -.158, .410), h(s * .050, -.134, .404)]), np.array([.014, .011, .0015]) * SIZE, 6)
        put((v, t), rgb('#ecd9a8'), only('jaw'))
    V, T, C, W_ = map(np.concatenate, (V, T, C, W_))
    c.add('claws', V, T, 'claw', skin=W_, color=C)


# The lock with the beads falls slanting forward.
BEAD = (.15, -1, -.22)


def bead_lock(c):
    """The pale lock that passes through the beads, on the outside of the mane."""
    d = unit(BEAD)
    skin = lambda y, z, lift: c.on_body([[0, y, z]], [[1, 0, 0]], lift, outside=('ear',))[0]
    c.bead = skin(1.66, .98, .058)
    a = skin(1.84, 1.02, .01)
    for s in (1, -1):
        m = np.array([s, 1, 1])
        end = skin(1.36, .93, .035)
        for path, wide, root in ((np.array([c.bead + d * .070, c.bead * .5 + end * .5 + [.010, 0, 0], end]), .080, .36), (np.array([c.bead - d * .05, c.bead * .5 + a * .5, a]), .060, .6)):
            c.blade(curve(path, ROWS) * m, np.tile([.1 * s, .15, 1.], (ROWS, 1)), wide, 'mane', ridge=.2, root=root, full=.5)
            c.blades[-1]['white'] = True


def iris(n):
    """A cold pale eye with a small round pupil."""
    m = n * 3
    y, x = np.mgrid[0:m, 0:m]
    x, y = (x + .5) / m * 2 - 1, 1 - (y + .5) / m * 2
    d, a = np.hypot(x, y), np.arctan2(y, x)
    soft = lambda e, w=.02: smooth(w, -w, e)
    im = np.tile(rgb('#8c93a4'), (m, m, 1))
    rays = .5 + .5 * np.sin(a * 27 + 2 * np.sin(a * 6))
    col = mix(np.tile(rgb('#b9d3e4'), (m, m, 1)), rgb('#6c93b4'), smooth(.25, .66, d) * (.65 + .35 * rays))
    col = mix(col, rgb('#f2fbff'), smooth(-.05, -.5, y) * .5)
    im = mix(im, col, soft(d - .70))
    im = mix(im, rgb('#101a2c'), soft(np.abs(d - .69) - .075))
    im = mix(im, rgb('#0a0e18'), soft(d - .185))
    im = im * (.86 - .46 * smooth(-.1, .4, y))[..., None]
    im = mix(im, np.ones(3), soft(np.hypot(x - .20, y - .10) - .085) * .95)
    return im.reshape(n, 3, n, 3, 3).mean((1, 3))


def lids(c, side, center, radius, look, color, lash, rest=22, roll=0, white=True):
    """Upper lids that reach far behind the brow, so nothing opens above the eye when they come down."""
    n = unit(look)
    r = unit(np.cross([0, 1, 0], n))
    u = np.cross(n, r)
    t = np.radians(roll) * (1 if look[0] > 0 else -1)
    M = np.stack([r * np.cos(t) + u * np.sin(t), u * np.cos(t) - r * np.sin(t), n], 1)
    s = np.linspace(-1, 1, 15)
    rows = []
    for e, k in ((205, 1.10), (165, 1.10), (130, 1.10), (98, 1.10), (68, 1.10), (rest + 16, 1.10), (rest, 1.15), (rest, 1.0)):
        e = np.radians(e)
        rows.append(np.stack([np.sin(s * np.pi / 2), np.cos(s * np.pi / 2) * np.sin(e), np.cos(s * np.pi / 2) * np.cos(e)], -1) * k)
    V, T = grid(np.array(rows))
    N = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (V[T].mean(1) * N).sum() < 0:
        T = T[:, ::-1]
    C = mix(np.tile(rgb(color), (len(V), 1)), rgb(lash), np.repeat([0, 0, 0, 0, 0, .35, 1., 1.], len(s)))
    c.extra = [e for e in c.extra if e['name'] != f'lid_{side}']
    c.add(f'lid_{side}', V @ M.T * radius + center, T, 'lid', bones='lid' + side, color=C)


# The blanket: from where to where along the back, how far down (degrees), and its border (along 0..1, down 0..1).
BACK_, FRONT_, DROP = -.76, .24, 116
BLANKET = [(0, .44), (.035, .56), (.09, .67), (.22, .82), (.385, .98), (.47, .84), (.50, .97), (.63, 1.0), (.655, .70), (.80, .60), (1, .42)]


def fringe(c):
    """Pale fur that comes out from under the blanket, all along its border."""
    e = np.array(BLANKET[:7])
    u = np.linspace(0, .50, 21)
    for s in (1, -1):
        for a, b in zip(u, np.interp(u, e[:, 0], e[:, 1])):
            t = np.radians(b * DROP + c.rng.normal(0, 2) - 4)
            p = c.on_body([[0, 1.08, BACK_ + (FRONT_ - BACK_) * a + .02]], [[s * np.sin(t), np.cos(t), 0]], outside=HAIR)[0]
            c.comb(p, lambda q: np.array([s * .05, -.75, -.55]), c.rng.uniform(.12, .17), .075, .10, ('body', 'leg'), 'fringe', sway=.2, ridge=.12, root=.9)
    for i, z in enumerate(np.linspace(BACK_ + .04, BACK_, 9)):
        t = np.radians(-44 + 11 * i)
        p = c.on_body([[0, 1.08, z]], [[np.sin(t), np.cos(t), 0]], outside=HAIR)[0]
        c.comb(p, lambda q: np.array([0, .1, -1.]), c.rng.uniform(.11, .15), .080, .16, ('body', 'leg'), 'fringe', sway=.2, ridge=.12, root=.9)


# --- the harness ------------------------------------------------------------------------------------------------------

def harness_picture(n=256):
    """The wear on what he carries, in greys: the game chooses the colours. Upper half: lacquered plates. Lower half: beaten metal and leather."""
    y, x = np.mgrid[0:n, 0:n] / n
    p = np.stack([x.ravel(), y.ravel(), np.zeros(n * n)], 1)
    a, b = noise(p * [14, 30, 0], 1.0).reshape(n, n), noise(p * [70, 80, 0], 1.0).reshape(n, n)
    plates = .86 + .14 * (a - .5) + .14 * (b - .5) + .10 * smooth(.80, .95, a)
    metal = .84 + .20 * (b - .5) + .12 * (a - .5)
    im = np.where(y < .5, plates, metal)
    return np.repeat(np.clip(im, 0, 1)[..., None], 3, 2) * [1, 1, 1]


def harness(c):
    V, T, C, U, W_ = [], [], [], [], []
    body = [t for t in set(c.tags) if t in ('body', 'leg')]
    out = tuple(set(c.tags) - set(body))
    count = 0
    # The thighs too: the plates give way when he gathers his legs, or the flanks would come through.
    BACK = ('hips', 'spine', 'chest', 'haL', 'haR')

    def put(vt, color, uv=None, bones=BACK):
        nonlocal count
        v, t = vt
        v = np.asarray(v, float)
        if uv is None:
            uv = np.stack([np.abs(v[:, 2] * 1.7 % 1), .56 + .4 * np.abs((v[:, 1] * 1.3 + v[:, 0]) % 1)], 1)
        V.append(v); T.append(np.asarray(t) + count); C.append(slot(len(v), color)); U.append(uv)
        W_.append(tack._only(c, v, bones))
        count += len(v)

    AXIS = 1.08
    def lay(z, deg, lift):
        z, a = np.broadcast_arrays(np.asarray(z, float), np.radians(deg))
        O = np.stack([z * 0, z * 0 + AXIS, z], -1).reshape(-1, 3)
        D = np.stack([np.sin(a), np.cos(a), a * 0], -1).reshape(-1, 3)
        return c.on_body(O, D, lift, outside=out).reshape(*z.shape, 3)

    flesh = np.array([r for r, t in zip(c.rows, c.tags) if t in body and r[10] == JOIN])

    def band(P, w, color, bones=BACK, high=.016):
        """A flat branch of beaten gold with sloping sides, w wide, that lies on a plate."""
        e = np.eye(3) * .008
        N = unit(np.stack([field(P + d, flesh) - field(P - d, flesh) for d in e], 1))
        A = unit(np.cross(unit(np.gradient(P, axis=0)), N))
        w = np.broadcast_to(w, len(P))[:, None]
        G = np.stack([P + A * w * a + N * high * b for a, b in ((-.5, -.9), (-.36, .8), (0, 1.15), (.36, .8), (.5, -.9))])
        V_, T_ = grid(G)
        f = np.cross(V_[T_[:, 1]] - V_[T_[:, 0]], V_[T_[:, 2]] - V_[T_[:, 0]])
        put((V_, T_ if (f * np.tile(N, (5, 1))[T_[:, 0]]).sum() > 0 else T_[:, ::-1]), color, None, bones)

    def dense(points, step=.10):
        p = np.asarray(points, float)
        q = [p[i] + (p[i + 1] - p[i]) * np.linspace(0, 1, max(1, int(np.ceil(np.linalg.norm(p[i + 1] - p[i]) / step))) + 1)[:-1, None] for i in range(len(p) - 1)]
        return np.concatenate(q + [p[-1:]])

    def bar(points, z0, z1, deg, s, w, color=1):
        """A branch of gold between places on a plate (along 0..1, down 0..1)."""
        q = dense(points)
        if w < .03:  # the small ones end in a point
            w = w * (.35 + .85 * np.sin(np.linspace(.35, 2.9, len(q))))
        band(lay(z0 + (z1 - z0) * q[:, 0], s * q[:, 1] * deg, .024), w, color)

    def plate(z0, z1, deg, edge, branches, border, bones, rows=13, cols=15, start=0.0, thin=()):
        u = np.linspace(0, 1, rows)
        down = np.interp(u, *zip(*edge))
        for s in (1, -1):
            v = np.linspace(start, 1, cols)
            z = np.repeat((z0 + (z1 - z0) * u)[:, None], cols, 1)
            a = s * v[None] * down[:, None] * deg
            top, low = lay(z, a, .022), lay(z, a, -.02)
            uv = np.stack([np.repeat(u[:, None], cols, 1) * .96 + .02, np.repeat(v[None], rows, 0) * .42 + .03], -1).reshape(-1, 2)
            put(tack._out(grid(top), AXIS), 0, uv, bones)
            rim = lambda P: np.concatenate([P[0], P[1:, -1], P[-1, ::-1][1:]])
            e = grid(np.array([rim(top), rim(low)]))
            put(e, 5, None, bones); put((e[0], e[1][:, ::-1]), 5, None, bones)
            for b in branches:
                bar(b, z0, z1, deg, s, .046, 1)
            for b in thin:
                bar(b, z0, z1, deg, s, .024, 1)
            for b in border:
                bar(b, z0, z1, deg, s, .040, 1)

    # The blanket: one point down behind the shoulder, a second on the ribs, and over it a great branching of gold.
    e = BLANKET
    plate(BACK_, FRONT_, DROP, e, bones=BACK, rows=21, branches=[
        [(.86, .04), (.70, .20), (.54, .36), (.52, .46), (.47, .74), (.385, .97)], [(.52, .45), (.29, .53), (.09, .67)],
        [(.09, .66), (.13, .40), (.25, .21), (.42, .06)], [(.54, .36), (.80, .16), (.90, .30), (.80, .53), (.64, .68), (.63, .99)]],
        thin=[[(.52, .44), (.33, .43), (.20, .29)], [(.03, .33), (.15, .35)], [(.07, .22), (.20, .25)], [(.13, .12), (.27, .18)], [(.02, .47), (.12, .48)],
              [(.43, .53), (.37, .66), (.34, .80)], [(.33, .56), (.28, .66), (.265, .74)], [(.23, .33), (.21, .52)], [(.80, .17), (.97, .12)], [(.90, .31), (.99, .40)]],
        border=[[(0, .10), *e, (1, .10)]])

    # On the back of each thigh, a second plate from the rump to the knee, and the strap that holds it.
    def thigh(s, y, deg, lift):
        y, a = np.broadcast_arrays(np.asarray(y, float), np.radians(deg))
        z = np.interp(y, [.60, .75, 1.0, 1.3], [-.46, -.50, -.60, -.66]) - REAR
        O = np.stack([s * np.interp(y, [.6, .9, 1.3], [.28, .23, .07]), y, z], -1).reshape(-1, 3)
        D = np.stack([s * np.cos(a), a * 0, -np.sin(a)], -1).reshape(-1, 3)
        return c.on_body(O, D, lift, outside=out).reshape(*y.shape, 3)
    ys = np.linspace(1.24, .715, 11)
    front = np.interp(ys, [.715, .77, .84, .95, 1.10, 1.24], [-24, -14, 14, 22, 16, -6])
    LEG = lambda s: ('hips', 'ha' + 'LR'[s < 0], 'hb' + 'LR'[s < 0])
    for s in (1, -1):
        v = np.linspace(0, 1, 9)
        a = front[:, None] + (102 - front[:, None]) * v[None]
        top, low = thigh(s, ys[:, None] * np.ones((1, 9)), a, .024), thigh(s, ys[:, None] * np.ones((1, 9)), a, -.02)
        uv = np.stack([np.repeat(v[None], 11, 0) * .9 + .05, np.repeat(np.linspace(.03, .45, 11)[:, None], 9, 1)], -1).reshape(-1, 2)
        def outwards(vt):
            V_, T_ = vt
            N_ = np.cross(V_[T_[:, 1]] - V_[T_[:, 0]], V_[T_[:, 2]] - V_[T_[:, 0]])
            return (V_, T_[:, ::-1]) if ((V_[T_].mean(1) - [s * .2, 0, -.55 - REAR]) * N_ * [1, 0, 1]).sum() < 0 else (V_, T_)
        put(outwards(grid(top)), 0, uv, LEG(s))
        rim = lambda P: np.concatenate([P[0], P[1:, -1], P[-1, ::-1][1:], P[::-1, 0][1:]])
        g = grid(np.array([rim(top), rim(low)]))
        put(g, 5, None, LEG(s)); put((g[0], g[1][:, ::-1]), 5, None, LEG(s))
        at = lambda y, u: thigh(s, np.asarray(y, float), np.interp(y, ys[::-1], front[::-1]) + (102 - np.interp(y, ys[::-1], front[::-1])) * np.asarray(u, float), .026)
        def line(pts, w):
            q = dense(pts, .13)
            band(at(q[:, 0], q[:, 1]), w, 1, LEG(s))
        line([(y, .03) for y in ys] + [(.725, .5), (.725, .98)], .038)
        line([(1.23, .02), (1.23, .98)], .030)
        line([(1.16, .03), (1.05, .34), (.96, .30), (.84, .45), (.735, .30)], .032)
        line([(1.05, .34), (1.12, .70), (1.06, .98)], .026)
        line([(.84, .45), (.90, .75), (.86, .98)], .026)
        line([(.84, .45), (.735, .72)], .026)
        # The strap above the knee.
        t = np.linspace(0, 2 * np.pi, 19)
        ring = [c.on_body(np.stack([t * 0 + s * .272, t * 0 + y, t * 0 - .47 - REAR], 1), np.stack([np.cos(t), t * 0 - .12, np.sin(t)], 1), l, outside=out) for y, l in ((.735, .006), (.73, .024), (.655, .024), (.65, .006))]
        put(outwards(grid(np.array(ring))), 5, None, LEG(s))

    # The seat: bronze, low in the middle, high at both ends.
    sz, long = -.12, .27
    u = np.linspace(-1, 1, 15)
    top = lay(sz + u * long, np.zeros(15), 0)
    a = np.linspace(0, 2 * np.pi, 17)[:-1]
    rings = []
    for i, s in enumerate(u):
        k = np.sqrt(max(0, 1 - s ** 4))
        rise = .05 + .13 * abs(s) ** 2.4 * (1.1 if s < 0 else .95)
        x = np.cos(a) * .215 * k
        rings.append(np.stack([x, top[i, 1] + rise + np.sin(a) * (.055 * k + .004) - .42 * np.abs(x) ** 1.7, np.full_like(x, top[i, 2])], -1))
    put(tack._out(grid(np.array(rings), True), None), 2)
    for i in (1, 13):
        arc = (rings[i] * [1.06, 1, 1])[:9]
        put(tube(curve(arc + [0, .012, 0], 14), .022, 6), 3)
    for s in (1, -1):  # plates of bronze under the seat
        P = lay(np.linspace(-.34, .10, 7)[:, None] * np.ones((1, 4)), s * np.linspace(9, 34, 4)[None] * np.ones((7, 1)), .045)
        put(tack._out(grid(P), AXIS), 3)
    # In front of it a block of bronze with a tall hook and its ring; behind, a horn that points back and up.
    f = top[-1]
    put(tube([f + [0, -.02, -.05], f + [0, .07, -.03], f + [0, .13, -.01], f + [0, .16, .0]], [.115, .100, .070, .035], 8), 3)
    for s in (1, -1):
        put(sphere(f + [s * .085, .055, -.03], .048, 7, 9), 2)
        put(tube(curve([f + [s * .10, .03, .0], f + [s * .16, .06, .0], f + [s * .20, .13, -.01]], 6), [.036, .034, .028, .020, .011, .002], 6), 3)
    hook = curve([f + [0, .13, .0], f + [0, .20, .02], f + [0, .265, .0], f + [0, .275, -.055], f + [0, .235, -.075]], 10)
    put(tube(hook, [.030, .028, .026, .026, .025, .024, .022, .019, .015, .009], 7), 3)
    ring = np.linspace(0, 2 * np.pi, 13)
    put(tube(np.stack([ring * 0 + f[0] + np.sin(ring) * .012, f[1] + .215 + np.cos(ring) * .055, f[2] + .055 + np.sin(ring) * .040], 1), .0120, 6, cap=False), 2)
    b = top[0]
    q = curve([b + [0, .02, .06], b + [0, .035, -.03], b + [0, .06, -.11], b + [0, .115, -.175], b + [0, .195, -.215]], 9)
    put(tube(q, [.090, .088, .080, .070, .060, .048, .034, .018, .002], 8), 3)
    # A cord of dark links down the spine to the plates of the thighs.
    zs = np.linspace(BACK_ - .02, -.86 - REAR, 11)
    q = lay(zs, zs * 0, .012)
    for i, p_ in enumerate(q):
        put(sphere(p_, .026 if i % 2 else .020, 5, 7), 0 if i % 2 else 3)
    # Girths.
    for z in (.02, -.56):
        v, t = tack.strap(c, (0, AXIS, z), (0, -1, 0), (1, 0, 0), -94, 94, .055, 20, .014, outside=(*out, 'leg'))
        put((v, t), 2)
    # A twisted rope of gold across the shoulders and the chest.
    way_ = np.array([(.36, 1.12, .19), (.42, 1.00, .22), (.43, .90, .30), (.38, .82, .42), (.24, .80, .50)])
    for s in (1, -1):
        q = curve(way_ * [s, 1, 1], 26)
        Q = np.array([r for r, t in zip(c.rows, c.tags) if t in body])
        for _ in range(4):
            N = unit(np.stack([field(q + d, Q) - field(q - d, Q) for d in np.eye(3) * .006], 1))
            q = q - N * (field(q, Q) - .044)[:, None]
        D = unit(np.gradient(q, axis=0))
        A = np.cross(D, N)
        turn = np.linspace(0, 2 * np.pi * 6, len(q))[:, None]
        for k in (0, np.pi):
            put(tube(q + (N * np.cos(turn + k) + A * np.sin(turn + k)) * .018, .0250, 6), 3 if k == 0 else 1, None, ('chest', 'spine', 'faL', 'faR'))
    c.images['harness'] = harness_picture()
    c.add('saddle', np.concatenate(V), np.concatenate(T), 'harness', skin=np.concatenate(W_), color=np.concatenate(C), uv=np.concatenate(U))
    c.seat = [0, float(top[7, 1] + .07), sz]


def crease(self, P):
    """1 on open skin, towards 0 in the folds."""
    return 1 - np.clip((.025 - field(P + self.normals(P) * .025, self.Q)) / .025 * 2.2, 0, 1)


Lion.crease = crease


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'out'
    fast = 'fast' in sys.argv
    c = build()
    bead_lock(c)
    fringe(c)
    c.wires = {}
    c.rng_tone = c.rng.random(len(c.blades))
    c.build_blades()
    c.mesh(.017 if fast else .0115, 8600, clump, keep=keep(c), sigma=.045, smooth_weights=10)
    c.bake(paint, relief, glow, 768 if fast else 1280, looks=None if fast else {'last': paint_last})
    for s, k in ((1, 'L'), (-1, 'R')):
        eye = (h(s * .099, .085, .226), .0345 * SIZE, (s * .20, -.03, .97))
        tack.eye(c, k, *eye, 'eye' + k, 'lid' + k, slit=False, iris='#86b6d8', low='#d6eefb', lid='#8b8c9e', lash='#0b0c12', white='#d4dbe6', roll=16, droop=50, under=54)
        lids(c, k, *eye, '#1a6a64', '#0b0c12', rest=13, roll=20)
    c.images['eye'] = iris(c.images['eye'].shape[0])
    for e in c.extra:
        if e['name'].startswith('eye_'):  # half the points are plenty at this size
            i = np.arange(26 * 32).reshape(26, 32)[::2, ::2]
            e['V'], e['N'], e['skin'], e['uv'] = (e[a][i.ravel()] for a in ('V', 'N', 'skin', 'uv'))
            e['T'] = grid(np.zeros((*i.shape, 3)), True)[1]
            v = e['V'][e['T']]
            if (np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]) * e['N'][e['T'][:, 0]]).sum() < 0:
                e['T'] = e['T'][:, ::-1]
    n = len(c.bones)
    c.skin = np.pad(c.skin, ((0, 0), (0, n - c.skin.shape[1])))
    solid(c)
    harness(c)
    lean = c.rows
    c.rows = [q.copy() for q in lean]
    for q, t in zip(c.rows, c.tags):  # over the hair, not in it
        if t in HAIR:
            q[4:7] += .055 if q[0] == BALL else 0
            q[7:9] += .055 if q[0] == CONE else 0
    tack.bells(c, (0, 1.36, .60), (0, .80, .60), ('neck1', 'neck2', 'chest'), radius=.062, width=.07, outside=())
    c.rows = lean
    tack.banner(c, (0, 1.42, -.82), 'hips')
    print('seat', c.seat)
    c.save(f'{out}/lion_snow.glb', {
        'body': dict(roughness=.86), 'eye': dict(roughness=.12), 'lid': dict(roughness=.8), 'claw': dict(roughness=.34), 'tack': dict(roughness=.55),
        'harness': dict(roughness=.42), 'flag': dict(roughness=.8, double=True)}, quality=80)

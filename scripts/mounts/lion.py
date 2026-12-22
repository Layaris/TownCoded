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
HEAD, SIZE = np.array([0, 1.79, 1.00]), 1.12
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


def loupe(P, by, back=False, R=.32):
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
        """The mesh of all the locks: three points a row (edge, ridge, edge) and one at the tip."""
        V, T, N, S = [], [], [], []
        n = 0
        s = np.linspace(0, 1, ROWS)
        for k, b in enumerate(self.blades):
            p, a = b['path'], unit(b['across'])
            d = unit(np.gradient(p, axis=0))
            up = unit(np.cross(d, a))
            w = b['width'] / 2 * np.interp(s, [0, b['full'], .72, 1], [b['root'], 1, .56, 0])
            rows = np.stack([p - a * w[:, None], p + up * (w * 2 * b['ridge'])[:, None], p + a * w[:, None]], 1)
            v = np.concatenate([rows[:-1].reshape(-1, 3), p[-1:]])
            lean = np.stack([up * .8 - a * .6, up, up * .8 + a * .6], 1)
            nn = np.concatenate([lean[:-1].reshape(-1, 3), up[-1:] * .5 + d[-1:] * .5])
            t = []
            for i in range(ROWS - 2):
                q = 3 * i
                for x, y in ((0, 1), (1, 2), (2, 0)):
                    t += [(q + x, q + 3 + x, q + y), (q + y, q + 3 + x, q + 3 + y)]
            q = 3 * (ROWS - 2)
            t += [(q, q + 3, q + 1), (q + 1, q + 3, q + 2), (q + 2, q + 3, q)]
            t = np.array(t)
            # Seen from outside the upper faces must face out.
            f = np.cross(v[t[0, 1]] - v[t[0, 0]], v[t[0, 2]] - v[t[0, 0]])
            if f @ up[0] < 0:
                t = t[:, ::-1]
            V.append(v); N.append(nn); T.append(t + n)
            S.append(np.concatenate([np.stack([np.repeat(s[:-1], 3), np.tile([-1, 0, 1.], ROWS - 1), np.full(3 * (ROWS - 1), k)], 1), [[1, 0, k]]]))
            n += len(v)
        self.bV, self.bN, self.bT, self.bS = np.concatenate(V), unit(np.concatenate(N)), np.concatenate(T), np.concatenate(S)
        # The upper faces only: the lower ones wear the same strip.
        per = np.array([[1] * 4 + [0] * 2] * (ROWS - 2)).ravel().tolist() + [1, 1, 0]
        self.bUp = np.tile(np.array(per, bool), len(self.blades))
        print(f'{len(self.blades)} locks, {len(self.bT)} triangles')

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
        idx = np.concatenate([i0, i1])
        self.images = {}
        for key, fn in {'': paint, **(looks or {})}.items():
            skin = np.clip(fn(self, P, N, F), 0, 1) * (1 - (1 - ao)[:, None] * np.array(self.fold))
            hair = np.clip(fn(self, bP, bN, None, st), 0, 1)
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
        k = np.clip(np.round(st[:, 2]), 0, len(self.blades) - 1).astype(int)
        e = .05
        slope = (self.hairs(st + [0, e, 0]) - self.hairs(st - [0, e, 0])) / (2 * e) / (self.bWide[k] / 2) * .0040
        tb = np.stack([-slope, slope * 0, np.ones(len(k))], 1)
        self.images['normal'] = _spread(np.concatenate([unit(t), unit(tb)]) * .5 + .5, idx, size, fill=(.5, .5, 1))
        g = np.concatenate([np.clip(glow(self, P, N, F), 0, 1), np.clip(glow(self, bP, bN, None, st), 0, 1)])
        im = Image.fromarray((_spread(g, idx, size, fill=(0, 0, 0)) * 255).astype(np.uint8)).resize((glow_size,) * 2, Image.LANCZOS)
        self.images['glow'] = np.asarray(im) / 255
        # One skin from here on.
        n = len(self.V)
        self.V, self.N, self.uv = np.concatenate([self.V, self.bV]), np.concatenate([self.N, self.bN]), np.concatenate([self.uv, self.bUV])
        self.T = np.concatenate([self.T, self.bT + n])
        self.skin = np.concatenate([self.skin, hair_weights(self, self.bV, self.bS)])
        print(f'whole skin: {len(self.V)} vertices, {len(self.T)} triangles, box {np.round(self.V.min(0), 2)} {np.round(self.V.max(0), 2)}')

    def hairs(self, st):
        """Single hairs that run along the lock and close in at the tip: 0 between them, 1 on them."""
        s, t, k = st.T
        k = np.round(k)
        w = self.bWide[np.clip(k, 0, len(self.blades) - 1).astype(int)]
        a = noise1(t * w / .022 + k * 13.7, s * 2.2, k * 3.1)
        b = noise1(t * w / .009 + k * 7.3, s * 3.6 + 9, k * 5.7)
        return np.clip((.6 * a + .4 * b - .5) * 1.7 + .5, 0, 1)


# --- the lion ---------------------------------------------------------------------------------------------------------

# The line between the lips, from the middle to the corner, in the head's own measures.
LIPS = np.array([(0, -.102), (.026, -.120), (.053, -.133), (.082, -.142), (.106, -.150), (.124, -.160)])
FANG = np.array([(.066, -.098, .390), (.073, -.178, .418), (.075, -.268, .412), (.071, -.352, .376)])


def build():
    c = Lion('lion_snow')
    c.fold = (.52, .48, .38)
    c.bone('root', None, (0, 0, 0))
    c.bone('hips', 'root', (0, 1.08, -.62))
    c.bone('spine', 'hips', (0, 1.10, -.24))
    c.bone('chest', 'spine', (0, 1.10, .16))
    c.bone('neck1', 'chest', (0, 1.28, .44))
    c.bone('neck2', 'neck1', (0, 1.50, .64))
    c.bone('head', 'neck2', (0, 1.70, .82))
    c.bone('jaw', 'head', h(0, -.09, .08))
    for s, k in ((1, 'L'), (-1, 'R')):
        c.bone('ear' + k, 'head', h(s * .245, .225, -.03))
        c.bone('ear_tip' + k, 'ear' + k, h(s * .295, .300, -.03))
        c.bone('mane' + k + '0', 'head', (s * .30, 1.72, .84))
        c.bone('mane' + k + '1', 'mane' + k + '0', (s * .40, 1.52, .72))
        c.bone('mane' + k + '2', 'mane' + k + '1', (s * .44, 1.28, .60))
        c.bone('fa' + k, 'chest', (s * .25, 1.04, .34))
        c.bone('fb' + k, 'fa' + k, (s * .28, .66, .25))
        c.bone('fc' + k, 'fb' + k, (s * .285, .30, .34))
        c.bone('fd' + k, 'fc' + k, (s * .29, .13, .38))
        c.bone('ha' + k, 'hips', (s * .21, 1.00, -.60))
        c.bone('hb' + k, 'ha' + k, (s * .29, .64, -.40))
        c.bone('hc' + k, 'hb' + k, (s * .285, .37, -.77))
        c.bone('hd' + k, 'hc' + k, (s * .29, .13, -.68))
    c.bone('maneM0', 'head', (0, 2.02, .78))
    c.bone('maneM1', 'maneM0', (0, 1.96, .58))
    c.bone('maneM2', 'maneM1', (0, 1.78, .42))
    T = np.array([(0, 1.25, -.90), (0, 1.13, -1.12), (0, 1.06, -1.36), (0, 1.14, -1.60), (0, 1.36, -1.74), (0, 1.60, -1.74)])
    for i in range(5):
        c.bone(f'tailM{i}', 'hips' if i == 0 else f'tailM{i - 1}', T[i])
    c.tail = T

    # Body: a deep chest, a belly that rises towards the hips.
    c.chain([(0, 1.09, -.66), (0, 1.09, -.24), (0, 1.06, .12), (0, 1.10, .36)], [.315, .318, .362, .37], ['hips', 'spine', 'chest', 'chest'], .18, 'body')
    c.ball((0, .98, .34), (.32, .34, .32), 'chest', .16, 'body', turn=(-14, 0, 0))
    c.chain([(0, 1.24, .42), (0, 1.48, .62), (0, 1.70, .82)], [.33, .28, .22], ['neck1', 'neck2', 'head'], .14, 'body')
    # Spine and shoulder blades under the skin.
    c.cone((.12, 1.36, .20), (.24, 1.08, .36), .10, .15, 'chest', .10, 'body', mirror=True)

    # Front legs: columns, with the muscle of the arm and a strong wrist.
    c.chain([(.235, 1.04, .33), (.285, .68, .245), (.285, .33, .325), (.29, .15, .36)], [.215, .152, .118, .126], ['faL', 'fbL', 'fcL', 'fdL'], .10, 'leg', mirror=True)
    c.ball((.30, .58, .30), (.112, .19, .125), 'fbL', .08, 'leg', mirror=True, flow=(0, -1, 0))
    c.cone((.285, .70, .17), (.285, .62, .12), .085, .05, 'fbL', .08, 'leg', mirror=True)
    c.ball((.285, .32, .345), (.112, .10, .112), 'fcL', .07, 'leg', mirror=True, flow=(0, -1, 0))
    # Hind legs: round thigh, knee, hock.
    c.ball((.205, .97, -.58), (.205, .31, .30), 'haL', .12, 'leg', turn=(-12, 0, 0), mirror=True, flow=(0, -1, -.2))
    c.chain([(.23, .88, -.52), (.29, .62, -.42)], [.225, .158], ['haL', 'hbL'], .10, 'leg', mirror=True)
    c.chain([(.29, .62, -.42), (.285, .37, -.735), (.29, .15, -.68)], [.158, .100, .118], ['hbL', 'hcL', 'hdL'], .06, 'leg', mirror=True)
    c.cone((.285, .56, -.62), (.285, .40, -.80), .055, .05, ('hbL', 'hcL'), .06, 'leg', mirror=True)
    for z, b in ((.40, 'fdL'), (-.64, 'hdL')):
        c.ball((.295, .105, z - .01), (.150, .108, .165), b, .05, 'paw', mirror=True, flow=(0, -.2, 1), hair=.4)
        for dx, dz, r in TOES:
            c.cone((.295 + dx * .75, .105, z + dz - .10), (.295 + dx, r + .010, z + dz), r * .8, r, b, .016, 'paw', mirror=True, flow=(0, -.2, 1), hair=.4)

    # Tail: a rope that comes down and rises again, with a tuft.
    q = curve(T, 14)
    fat = np.interp(np.linspace(0, 1, 14), [0, .15, .8, 1], [.080, .050, .036, .03])
    for i in range(13):
        c.cone(q[i], q[i + 1], fat[i], fat[i + 1], (f'tailM{min(4, int(i / 13 * 5))}', f'tailM{min(4, int((i + 1) / 13 * 5))}'), .006, 'tail')

    face(c)
    # The mass of the mane: a hood around the head, the neck, the shoulders, and a long bib.
    c.ball((0, 1.90, .78), (.415, .43, .27), 'head', .10, 'mass', turn=(-14, 0, 0))
    c.ball((0, 2.05, .95), (.25, .165, .20), 'head', .08, 'mass')
    c.cone((.285, 1.90, .95), (.27, 1.48, .92), .15, .19, ('head', 'neck2'), .10, 'ruff', mirror=True)
    c.ball((0, 1.60, .62), (.45, .46, .35), 'neck2', .14, 'mass')
    c.ball((.20, 1.30, .50), (.285, .35, .27), 'neck1', .14, 'mass', mirror=True)
    c.ball((0, 1.52, .36), (.27, .19, .20), 'neck1', .12, 'withers')
    c.cone((0, 1.44, .86), (0, .92, .76), .36, .19, ('neck2', 'chest'), .14, 'ruff', squash=((0, 0, 1), .85))
    locks(c)
    return c


EAR = h(.292, .290, -.025)
TOES = ((-.108, .095, .056), (-.038, .150, .060), (.038, .150, .060), (.108, .095, .056))


def face(c):
    S = SIZE
    def ball(p, r, b='head', k=.07, tag='head', **o):
        c.ball(h(*p), np.array(r) * S, b, k * S, tag, **o)
    def cone(a, b, r1, r2, bone='head', k=.05, tag='head', **o):
        c.cone(h(*a), h(*b), r1 * S, r2 * S, bone, k * S, tag, **o)
    ball((0, .075, .0), (.205, .180, .23))
    ball((0, .118, .130), (.152, .088, .11), k=.07)
    ball((.128, -.035, .145), (.092, .112, .140), k=.07, mirror=True)
    # The flat bridge of a lion: it starts between the eyes, no wider than the space they leave, and goes down to the nose.
    cone((0, .078, .17), (0, -.018, .437), .070, .057, tag='muzzle', k=.05, squash=((0, 1, 0), .74))
    cone((.022, .030, .27), (.028, -.024, .42), .040, .040, tag='muzzle', k=.04, mirror=True)
    # Square muzzle: two heavy lips that hang over the chin.
    ball((.055, -.082, .388), (.083, .076, .108), k=.045, tag='muzzle', mirror=True, flow=(1, -.35, -.7), hair=.5)
    ball((.074, -.090, .295), (.084, .074, .12), k=.05, tag='muzzle', mirror=True, flow=(1, -.35, -.7), hair=.5)
    ball((0, -.070, .396), (.05, .056, .085), k=.03, tag='muzzle', flow=(0, -1, 0), hair=.5)
    cone((.062, -.138, .10), (.042, -.167, .325), .082, .064, 'jaw', .05, 'jaw', flow=(0, -1, -.4), hair=.5, mirror=True)
    ball((0, -.178, .370), (.074, .060, .072), 'jaw', .04, 'jaw', flow=(0, -1, -.4), hair=.5)
    # Nose: a grey wedge with nostrils.
    ball((0, -.019, .488), (.049, .022, .028), k=.016, tag='nose', hair=0)
    ball((.027, -.034, .486), (.029, .024, .028), k=.012, tag='nose', hair=0, mirror=True)
    cone((0, -.043, .498), (0, -.068, .488), .020, .011, k=.013, tag='nose', hair=0)
    ball((.028, -.037, .515), (.011, .008, .015), k=.007, op=CUT, turn=(0, 20, 24), mirror=True)
    cone((0, -.068, .514), (0, -.100, .494), .0045, .0055, k=.013, op=CUT)
    # Heavy brows over eyes that look straight ahead, higher than the bridge.
    ball((.099, .086, .268), (.056, .040, .055), k=.026, op=CUT, turn=(0, 20, 6), mirror=True)
    cone((.034, .128, .258), (.150, .143, .180), .034, .025, k=.03, tag='brow', mirror=True)
    cone((.066, .032, .268), (.146, .046, .208), .021, .024, k=.03, tag='brow', mirror=True)
    # The mouth is a real opening, so the jaw can drop.
    n = 25
    lips = curve(np.c_[LIPS, LIPS[:, 0] * 0], n)
    z = (c.on_body(h(0, 0, 0) + lips * S + [0, 0, .20], np.tile([0, 0, 1.], (n, 1)))[:, 2] - HEAD[2]) / S
    for i, (x, y, _) in enumerate(lips):
        c.cone(h(x * 1.04, y, z[i] + .022), h(x * .8, y, z[i] - .15 * (1 - .5 * (i / (n - 1)) ** 3)), .0066 * S, .0064 * S, 'head', .014, 'slit', op=CUT, mirror=i > 0)
    # Ears: round, half sunk in the mane.
    ball((.292, .290, -.025), (.082, .090, .036), ('earL', 'ear_tipL'), k=.03, tag='ear', turn=(-10, 34, -34), mirror=True, flow=(.6, 1, 0))
    ball((.298, .293, .018), (.056, .066, .030), 'earL', k=.014, tag='inner', op=CUT, turn=(-10, 34, -34), mirror=True)


def way(p):
    """Where the hair of the mane goes: back over the crown, back and down at the sides, down on the chest."""
    x, y, z = p
    top = np.array([x * 1.0, .30, -1.0])
    side = np.array([.30 * np.sign(x) * min(1, abs(x) / .15), -.72, -.72])
    low = np.array([x * .35, -1.0, .10 - .35 * smooth(.75, .45, z)])
    a = smooth(1.92, 2.16, y)
    b = smooth(1.62, 1.28, y) * smooth(.40, .75, z)
    d = side * (1 - a) + top * a
    # Around the face it opens like a crown: outwards and back.
    rim = np.array([x, y - 1.84, 0])
    rim = rim / max(.05, np.linalg.norm(rim)) * .70 + np.array([0, -.08 - .80 * min(1, abs(x) / .30) * smooth(2.10, 1.90, y), -.62])
    f = smooth(.90, 1.04, z)
    d = d * (1 - f) + rim * f
    return unit(d * (1 - b) + low * b)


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
    V = V[(c.near(V, *HAIR) < .09) & (c.near(V, *HAIR) < c.near(V, 'body') + .02) & (c.near(V, 'leg') > -.01) & (c.near(V, *FACE) > .012) & (np.linalg.norm(V - EAR - [0, -.01, .03], axis=1) > .085)]
    V = V[rng.permutation(len(V))]
    taken = []
    for p in V:
        x, y, z = p
        if z < .25 or (z < .36 and y > 1.62):
            continue
        front = max(smooth(1.0, 1.12, z) * smooth(1.45, 1.7, y), smooth(1.00, 1.08, z) * smooth(1.95, 2.05, y))
        gap = .094 - .008 * front
        if all(np.linalg.norm(p - q) > gap for q, _ in taken):
            taken.append((p, front))
    for p, front in taken:
        x, y, z = p
        top, low = smooth(1.92, 2.14, y), smooth(1.35, 1.0, y)
        length = (.44 - .10 * top + .06 * low - .13 * front) * rng.uniform(.8, 1.22)
        width = (.108 - .030 * front) * rng.uniform(.8, 1.2)
        wild = rng.random() < .28
        lift = rng.uniform(.10, .24) + (.16 if wild else 0) - .06 * front - .07 * top
        for s in ((1, -1) if x > .02 else (1,)):
            if s < 0:  # not a mirror: the same place, another lock
                length, width, lift = length * rng.uniform(.88, 1.12), width * rng.uniform(.9, 1.1), lift * rng.uniform(.8, 1.2)
            q = p * [s, 1, 1] + rng.normal(0, .010, 3)
            c.comb(q, way, length, width, lift, HAIR, sway=.32, twist=rng.normal(0, .28))
            if rng.random() < .55:  # a thinner lock by its side
                c.comb(q + rng.normal(0, .035, 3), way, length * rng.uniform(.7, 1.08), width * .55, lift * 1.35, HAIR, sway=.6, twist=rng.normal(0, .4))
    # Rows set by hand around the face, where every lock is seen: the hood never shows.
    for y, z, a0, a1, l in ((1.80, 1.195, 0, 50, .27), (1.80, 1.150, 6, 126, .30), (1.80, 1.095, 0, 126, .34), (1.80, 1.035, 6, 126, .38), (1.80, .975, 0, 126, .40),
                            (1.52, 1.07, 62, 118, .40), (1.50, 1.00, 56, 118, .42)):
        side = np.arange(a0, a1, 12.5)
        for a in np.concatenate([side, -side[side > 0]]):
            t = np.radians(a + rng.normal(0, 2.5))
            o = np.array([0, y, z])
            p = c.on_body(o[None], np.array([[np.sin(t), np.cos(t), .10]]), outside=('ear',))[0]
            if (p[1] < 1.96 and c.near(p[None], *FACE)[0] < .008) or np.linalg.norm(p * np.sign([p[0], 1, 1]) - EAR - [0, 0, .03]) < .062:
                continue
            c.comb(p, way, l * rng.uniform(.85, 1.2), rng.uniform(.070, .095), rng.uniform(.10, .26), HAIR, sway=.35, twist=rng.normal(0, .25))
    # The end of the bib, to the knees.
    for i in range(28):
        a = (i + .5) / 28 * 2 - 1
        p = np.array([a * .23 + rng.normal(0, .015), .92 - .10 * (1 - a * a) + rng.uniform(-.05, .10), .86 - .20 * a * a])
        c.comb(p, lambda q: np.array([q[0] * .1, -1, -.05]), rng.uniform(.26, .42), rng.uniform(.075, .115), .06, HAIR, sway=.3, twist=rng.normal(0, .3))
    # The pale tuft of the chin.
    for i in range(13):
        a = i / 12 * 2 - 1
        p = h(a * .055, -.185, .43 - .06 * abs(a) - (i % 3) * .025)
        d = unit([a * .22, -1, -.12 + .1 * (i % 2)])
        l = (.17 - .05 * abs(a)) * rng.uniform(.85, 1.15)
        s = np.linspace(0, 1, ROWS)[:, None]
        c.blade(p + d * l * s + np.array([0, 0, -.05]) * s ** 2, np.tile(unit([1, 0, rng.normal(0, .5)]), (ROWS, 1)), .048, 'chin', ridge=.35)
    # The tuft of the tail.
    d0 = unit(c.tail[-1] - c.tail[-2])
    for i in range(26):
        a = i * 2.4
        at = c.tail[-1] - d0 * (.20 - .012 * i)
        out = unit(np.cross(d0, [1, 0, 0])) * np.cos(a) + np.array([1, 0, 0]) * np.sin(a)
        l = rng.uniform(.20, .32)
        s = np.linspace(0, 1, ROWS)[:, None]
        path = at + out * .022 + d0 * l * s + out * (.085 * np.sin(s * 2.2) * (1 - .35 * i / 26))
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
    m = kinds == 'elbow'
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
        ear = smooth(.02, .0, c.near(V, 'ear')) * smooth(.17, .22, y)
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
    """The turquoise paint: seen from the side (z, y), it goes from the eye over the mane, down the cheek, and hooks on the chest."""
    q = P[:, [2, 1]]
    x = np.abs(P[:, 0])
    out = np.zeros(len(P))
    side = smooth(.12, .19, x)
    # From the brow, around the ear, and back along the neck like a scythe.
    out = np.maximum(out, side * stroke(q, [(1.22, 1.90), (1.15, 1.97), (1.07, 1.99), (.98, 1.94)], .017))
    out = np.maximum(out, side * stroke(q, [(1.07, 2.00), (.99, 1.94), (.91, 1.83), (.78, 1.74), (.60, 1.68), (.38, 1.67)], .040))
    out = np.maximum(out, side * stroke(q, [(.97, 1.93), (.90, 1.96), (.82, 1.94), (.74, 1.89)], .016))
    # Seen from the front: from under the eye down the cheek and the beard, to a hook on the chest.
    f = P[:, [0, 1]] * [1, 1]
    f[:, 0] = x
    fore = smooth(.84, .93, P[:, 2])
    out = np.maximum(out, fore * stroke(f, [(.150, 1.80), (.205, 1.74), (.225, 1.66), (.250, 1.54), (.285, 1.42), (.270, 1.30)], .020))
    out = np.maximum(out, fore * stroke(f, [(.225, 1.62), (.190, 1.52), (.205, 1.42), (.190, 1.32)], .014))
    # The hook, as a hawk's beak, on both sides of the bib.
    hook = smooth(.10, .17, x)
    out = np.maximum(out, hook * stroke(q, [(.64, 1.30), (.74, 1.21), (.86, 1.20), (.96, 1.28), (1.02, 1.40)], .036))
    out = np.maximum(out, hook * stroke(q, [(.86, 1.21), (.88, 1.12), (.85, 1.03)], .024))
    return out


def tribal(P, ragged):
    """Black marks like claw strokes on shoulders, arms, flanks and thighs: thin, curved, with barbs."""
    q = P[:, [2, 1]] + (ragged - .5)[:, None] * .010
    x = np.abs(P[:, 0])
    strokes = (
        ([(.02, 1.04), (.14, .96), (.23, .84), (.30, .68), (.40, .52)], .022), ([(.06, .84), (.18, .83), (.32, .86), (.46, .98)], .017),
        ([(.24, .82), (.19, .72), (.22, .60), (.31, .47)], .015), ([(.30, .70), (.38, .72), (.47, .80)], .012), ([(.13, .97), (.10, .88), (.12, .76)], .011),
        ([(-.44, .92), (-.50, .80), (-.60, .70), (-.62, .56)], .019), ([(-.36, .70), (-.50, .74), (-.66, .84), (-.76, .82)], .015),
        ([(-.52, .77), (-.44, .66), (-.46, .54)], .012), ([(-.62, .70), (-.72, .68), (-.80, .60)], .011),
        ([(.02, .90), (-.10, .84), (-.22, .84), (-.32, .90)], .014), ([(-.08, .85), (-.13, .77), (-.10, .70)], .010),
    )
    barbs = ([(.17, .93), (.29, .92), (.21, .86)], [(.27, .76), (.36, .67), (.30, .68)], [(.21, .66), (.13, .62), (.22, .61)], [(-.55, .75), (-.66, .77), (-.60, .70)], [(-.16, .84), (-.20, .77), (-.22, .85)])
    d = np.max([stroke(q, p, r * 1.4, 1.0, .004) for p, r in strokes], 0)
    return np.maximum(d, smooth(.004, -.004, np.min([shard(q, b) for b in barbs], 0))) * smooth(.16, .22, x)


# The mask, drawn on the face in its own measures (x, y, z), left side; the points fall on the skin.
WIRES = (
    ([(0, .240, .08), (0, .202, .17), (0, .160, .235), (0, .108, .29), (0, .060, .36), (0, .026, .425)], .0090, 1),
    ([(0, .202, .17), (.045, .186, .21), (.095, .182, .20), (.150, .189, .15), (.190, .216, .08), (.215, .266, .04)], .0100, 1),
    ([(.016, .108, .29), (.050, .134, .265), (.100, .141, .24), (.148, .128, .20), (.188, .140, .14), (.222, .180, .07)], .0090, 1),
    ([(.040, .056, .32), (.070, .037, .29), (.108, .032, .26), (.152, .050, .21), (.190, .086, .15), (.225, .127, .08)], .0090, 1),
    ([(.040, .056, .32), (.043, .092, .29), (.050, .134, .265)], .0080, 1),
    ([(.016, .108, .29), (.034, .080, .31), (.040, .056, .32), (.036, .026, .37), (.024, .014, .42), (0, .018, .43)], .0075, 1),
    ([(0, .160, .235), (.016, .108, .29)], .0065, 0),
    ([(.045, .186, .21), (.046, .160, .245), (.050, .134, .265)], .0065, 0),
    ([(.095, .182, .20), (.080, .161, .23), (.100, .141, .24)], .0065, 0),
    ([(.150, .189, .15), (.135, .158, .20), (.148, .128, .20)], .0065, 0),
    ([(.190, .216, .08), (.180, .178, .12), (.188, .140, .14)], .0065, 0),
    ([(.190, .086, .15), (.205, .118, .12), (.188, .140, .14)], .0060, 0),
    ([(0, .240, .08), (.030, .222, .14), (.045, .186, .21)], .0065, 0),
    ([(0, .060, .36), (.022, .062, .345), (.040, .056, .32)], .0060, 0),
    # The claws on the cheek.
    ([(.110, .032, .26), (.127, -.008, .26), (.125, -.060, .265)], .0085, 2),
    ([(.152, .050, .21), (.170, .000, .20), (.168, -.082, .20)], .0095, 2),
    ([(.190, .086, .15), (.207, .015, .14), (.200, -.095, .135)], .0095, 2),
)
PLATE = ((0, .253), (.022, .230), (.050, .190), (.095, .186), (.150, .193), (.188, .223), (.215, .268), (.228, .182), (.228, .127), (.192, .082),
         (.152, .047), (.110, .030), (.070, .034), (.044, .048), (.040, .026), (.026, .010), (0, .014))


def mask(c, P):
    """The dark plates of the mask on the skin, and the gold painted under the wires, for when they are too far to be drawn."""
    X = local(P)
    q = np.stack([np.abs(X[:, 0]), X[:, 1]], 1)
    here = (X[:, 2] > .03) * smooth(.03, .015, c.near(P, *FACE))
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
    return plate, gold * here


def wire(c, pts, lift=.0):
    """A line of the mask, laid on the skin."""
    key = (tuple(map(tuple, pts)), lift)
    if key not in c.wires:
        n = max(4, 1 + 3 * (len(pts) - 1))
        p = curve(np.array([h(*q) for q in pts]), n)
        Q = np.array([r for r, t in zip(c.rows, c.tags) if t in FACE and r[10] == JOIN])
        for _ in range(4):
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
        return hair_tones(c, P, N, st, k, teal)
    X = local(P)
    x, y, z = np.abs(X[:, 0]), X[:, 1], X[:, 2]
    lock, hair = strands(P, F, .05, .4), strands(P, F, .012, .15)
    col = np.tile(k['coat'], (len(P), 1))
    col = mix(col, k['pale'], smooth(.62, .85, lock) * .35)
    col = mix(col, k['shade'], smooth(.25, -.75, N[:, 1] + (lock - .5) * .5) * .60)
    col = mix(col, k['shade'], smooth(.45, .15, lock) * .35)
    leg = smooth(.05, .02, c.near(P, 'leg', 'paw'))
    col = mix(col, k['pale'], leg * smooth(.62, .15, P[:, 1] + (lock - .5) * .2) * .55)
    # Short brush strokes of fur: blue-grey in the hollows between the hairs, almost white on them; the hollows of the body in shade.
    short = strands(P, F, .021, .11)
    fur = 1 - .55 * smooth(.04, .01, c.near(P, *FACE))
    col = mix(col, k['shade'], smooth(.55, .25, short) * .75 * fur)
    col = mix(col, k['shade'] * .86, smooth(.42, .16, hair) * .55 * fur)
    col = mix(col, k['pale'], smooth(.62, .84, short * .6 + hair * .4) * .75 * fur)
    fold = smooth(.92, .45, c.crease(P))
    under = smooth(.10, .0, np.abs(P[:, 1] - .72) - .12) * smooth(.27, .12, np.abs(P[:, 0]))
    rear = smooth(.07, .0, np.abs(P[:, 2] - np.where(P[:, 2] > -.1, .235, -.80))) * smooth(.95, .75, P[:, 1]) * smooth(.12, .25, P[:, 1])
    col = mix(col, k['shade'] * (.62 + .45 * short)[:, None], np.clip(fold * .55 + under * .5 + rear * .38, 0, .8) * fur)
    # Between the toes.
    col = mix(col, k['shade'] * .7, smooth(.03, .0, c.near(P, 'paw')) * smooth(.62, .25, c.crease(P)) * .8)
    face = smooth(.04, .01, c.near(P, *FACE)) * smooth(-.02, .10, z)
    col = mix(col, k['pale'], face * smooth(-.02, -.08, y + (lock - .5) * .05) * smooth(.22, .30, z) * .85)
    col = mix(col, k['shade'], face * smooth(.10, .16, x) * smooth(.28, .16, z) * .35)
    ear = smooth(.02, .004, c.near(P, 'ear')) * smooth(.19, .23, y)
    col = mix(col, k['shade'] * .62, ear * smooth(.25, .7, N[:, 2]) * .85)
    mass = smooth(-.005, .02, c.near(P, 'body', 'leg', *FACE) - c.near(P, *HAIR))
    col = mix(col, k['root'] * (.72 + .55 * hair)[:, None], mass)
    col = mix(col, k['ink'], tribal(P, short) * (1 - mass))
    col = mix(col, k['sign'], teal * np.maximum(mass, face) * smooth(.05, .35, hair + .2) * .95)
    col = mix(col, k['sign'], smooth(.02, .0, c.near(P, 'tail')) * smooth(1.30, 1.42, P[:, 1]) * (P[:, 2] < -1.5))
    # Whiskers' roots.
    for wx, wy, wz in ((.064, -.068, 0), (.090, -.084, 0), (.074, -.100, 0), (.104, -.064, 0)):
        col = mix(col, k['root'] * .7, smooth(.0045, .002, np.hypot(x - wx, y - wy)) * (z > .32) * .6)
    nose = smooth(.007, .001, c.near(P, 'nose')) * (z > .43)
    col = mix(col, k['nose'] * (1 - .35 * smooth(-.025, -.055, y))[:, None], nose)
    slit = field(P, np.array([r * np.where(np.arange(W) == 10, 0, 1) for r, g in zip(c.rows, c.tags) if g == 'slit']))
    col = mix(col, rgb('#3a1a26'), smooth(.0060, .0012, slit))
    plate, gold = mask(c, P)
    plate = plate * (1 - nose)
    worn = noise(P, 46.0)
    col = mix(col, k['plate'] * (.7 + .8 * worn)[:, None], plate)
    col = mix(col, k['gold'] * (.72 + .3 * smooth(-.2, .8, N[:, 1]))[:, None], gold)
    # Around the eyes the mask is open: bare skin, and a line of kohl along the lids.
    eye = np.hypot((x - .099) / .046, (y - .086 - .12 * (x - .099)) / .035) + 9 * (z < .1)
    col = mix(col, k['shade'] * (.72 + .3 * hair)[:, None], smooth(1.12, .98, eye) * (1 - gold))
    col = mix(col, k['ink'], smooth(.98, .86, eye) * .95 * (1 - gold))
    return col * (.95 + .08 * hair + .04 * (lock - .5))[:, None]


def hair_tones(c, P, N, st, k, teal):
    s, t, i = st.T
    i = np.clip(np.round(i), 0, len(c.blades) - 1).astype(int)
    kinds = np.array([b['kind'] for b in c.blades])[i]
    own = c.rng_tone[i]
    f = c.hairs(st)
    a = np.clip(s + (f - .5) * .34, 0, 1)
    col = np.stack([np.interp(a, [0, .22, .55, .85, 1], np.array([k['root'] * .8, k['root'], k['mane'], k['mane'] * .45 + k['tip'] * .55, k['tip']])[:, j]) for j in range(3)], 1)
    # Dark between the hairs, light on them; each lock a little different from the next.
    col = col * (.66 + .52 * f)[:, None] * (.80 + .34 * own)[:, None]
    col = col * (1 - .30 * smooth(.62, 1.0, np.abs(t)) * smooth(1.0, .5, s))[:, None]
    # In the low and inner parts less light arrives.
    col = col * (.80 + .20 * smooth(.9, 1.7, P[:, 1]))[:, None]
    chin = (kinds == 'chin')[:, None]
    col = np.where(chin, k['pale'] * (.78 + .26 * f)[:, None] * (.86 + .14 * a)[:, None], col)
    elbow = (kinds == 'elbow')[:, None]
    col = np.where(elbow, mix(np.tile(k['coat'], (len(P), 1)), k['pale'], a) * (.8 + .3 * f)[:, None], col)
    # The paint catches on the hairs: ragged at its borders.
    paint = teal * smooth(.10, .42, f + teal * .45) * (kinds == 'mane')
    paint = np.maximum(paint, (kinds == 'tail') * smooth(.02, .30, s + (f - .5) * .3))
    return mix(col, k['sign'] * (.70 + .50 * f)[:, None], paint * .96)


COMMON = dict(coat=rgb('#b4b8ca'), pale=rgb('#e2e4ee'), shade=rgb('#81869f'), root=rgb('#777c98'), mane=rgb('#a9aec5'), tip=rgb('#d6dbea'), nose=rgb('#83869a'),
              ink=rgb('#16161d'), sign=rgb('#12a99c'), plate=rgb('#17181f'), gold=rgb('#d9a441'))
REGAL = dict(coat=rgb('#e6edf9'), pale=rgb('#ffffff'), shade=rgb('#a3b7de'), root=rgb('#7f97c9'), mane=rgb('#cfdcf4'), tip=rgb('#ffffff'), nose=rgb('#50587a'),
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
        f = c.hairs(st)
        teal = np.where(kinds == 'tail', smooth(.1, .5, st[:, 0]) * .8, teal * (kinds == 'mane') * smooth(.2, .6, f + teal * .3))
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
        for z, b in ((.40, 'fd'), (-.64, 'hd')):
            for dx, dz, r in TOES:
                p = np.array([.295 + dx, r + .012, z + dz + r * .80])
                q = np.array([p + [0, .006, -.012], p + [dx * .06, .004, .040], p + [dx * .12, -.026, .078], p + [dx * .12, -.062, .092]]) * m
                v, t = tube(q, [.021, .021, .014, .002], 6)
                a = np.clip(np.linalg.norm(v - q[0], axis=1) / .11, 0, 1)
                put((v, t), mix(np.tile(rgb('#3a3b48'), (len(v), 1)), rgb('#0e0e14'), smooth(0, .5, a)), only(b + side))
        # Fangs, old ivory that turns to gold.
        q = curve(np.array([h(*p) for p in FANG]), 8) * m
        v, t = tube(q, np.interp(np.linspace(0, 1, 8), [0, .2, .7, 1], [.027, .029, .018, .002]) * SIZE, 9)
        a = np.clip((q[0, 1] - v[:, 1]) / (q[0, 1] - q[-1, 1]), 0, 1)
        put((v, t), np.stack([np.interp(a, [0, .18, .6, 1], [x, y, z, w]) for x, y, z, w in zip(rgb('#a9732a'), rgb('#dcae5a'), rgb('#f2dca6'), rgb('#fff6dc'))], 1), only('head'))
        for pts, r, kind in WIRES:
            if s < 0 and all(p[0] == 0 for p in pts):
                continue
            p = wire(c, pts, .003) * m
            n = len(p)
            u = np.linspace(0, 1, n)
            fat = r * SIZE * (np.interp(u, [0, .1, .6, 1], [.8, 1.25, 1.0, .10]) if kind == 2 else 1 + .15 * np.sin(u * np.pi))
            v, t = tube(p, fat, 5)
            light = .80 + .26 * smooth(-.004, .008, v[:, 1] - np.repeat(np.r_[p[:1], p, p[-1:]][:, 1], 5))
            put((v, t), np.clip(k['gold'] * light[:, None], 0, 1), only('head'))
        # A cylinder of gold and red beads around one lock.
        at, d = c.bead * m, unit(np.array([.06, -1, -.10]) * m)
        w = mane_weights(c, at[None], .75)[0]
        parts = [(-.074, .040, 'g'), (-.060, .046, 'g'), (-.054, .039, 'r'), (-.021, .039, 'r'), (-.016, .045, 'g'), (.016, .045, 'g'), (.021, .039, 'r'), (.054, .039, 'r'), (.060, .046, 'g'), (.074, .040, 'g')]
        v, t = tube(np.array([at + d * a for a, _, _ in parts]), [r for _, r, _ in parts], 9)
        col = [rgb('#b3202a') if p[2] == 'r' else k['gold'] for p in (parts[0], *parts, parts[-1])]
        put((v, t), np.repeat(np.array(col), 9, 0), w)
    # In the mouth, seen only when it opens: a tongue, and two short fangs below.
    v, t = tube(curve(np.array([h(0, -.118, .22), h(0, -.108, .30), h(0, -.112, .37), h(0, -.122, .405)]), 7), np.array([.034, .040, .043, .042, .038, .028, .008]) * SIZE, 8)
    v[:, 1] = h(0, -.112, 0)[1] + (v[:, 1] - h(0, -.112, 0)[1]) * .45 - .010 * np.exp(-(v[:, 0] / .012) ** 2)
    put((v, t), rgb('#a8505e'), only('jaw'))
    for s in (1, -1):
        v, t = tube(np.array([h(s * .046, -.130, .418), h(s * .049, -.092, .430), h(s * .050, -.062, .424)]), np.array([.014, .011, .0015]) * SIZE, 6)
        put((v, t), rgb('#ecd9a8'), only('jaw'))
    V, T, C, W_ = map(np.concatenate, (V, T, C, W_))
    c.add('claws', V, T, 'claw', skin=W_, color=C)


def bead_lock(c):
    """The lock that passes through the beads, on the outside of the mane."""
    d = unit([.06, -1, -.10])
    skin = lambda y, z, lift: c.on_body([[0, y, z]], [[1, 0, 0]], lift, outside=('ear',))[0]
    c.bead = skin(1.50, 1.06, .074)
    a = skin(1.74, 1.07, -.01)
    for s in (1, -1):
        m = np.array([s, 1, 1])
        t = np.linspace(0, 1, ROWS)[:, None]
        path = curve(np.array([a, c.bead - d * .09, c.bead + d * .07, c.bead + d * .34]), ROWS) * m
        c.blade(path, np.tile([.3, 0, -1. * s], (ROWS, 1)), .052, 'mane', ridge=.6, root=.9, full=.5)


def iris(n):
    """A cold pale eye with a small round pupil."""
    m = n * 3
    y, x = np.mgrid[0:m, 0:m]
    x, y = (x + .5) / m * 2 - 1, 1 - (y + .5) / m * 2
    d, a = np.hypot(x, y), np.arctan2(y, x)
    soft = lambda e, w=.02: smooth(w, -w, e)
    im = np.tile(rgb('#aeb6c4'), (m, m, 1))
    rays = .5 + .5 * np.sin(a * 27 + 2 * np.sin(a * 6))
    col = mix(np.tile(rgb('#cfeaf8'), (m, m, 1)), rgb('#6fa6cf'), smooth(.25, .66, d) * (.65 + .35 * rays))
    col = mix(col, rgb('#f2fbff'), smooth(-.05, -.5, y) * .5)
    im = mix(im, col, soft(d - .70))
    im = mix(im, rgb('#101a2c'), soft(np.abs(d - .69) - .075))
    im = mix(im, rgb('#0a0e18'), soft(d - .185))
    im = im * (1 - .5 * smooth(.0, .45, y))[..., None]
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

    def bar(points, z0, z1, deg, s, r, color=1, lift=.032, sides=4):
        """A branch of gold between places on a plate (along 0..1, down 0..1)."""
        p = np.asarray(points, float)
        n = 3
        q = np.concatenate([p[i] + (p[i + 1] - p[i]) * np.linspace(0, 1, n + 1)[:-1, None] for i in range(len(p) - 1)] + [p[-1:]])
        P = lay(z0 + (z1 - z0) * q[:, 0], s * q[:, 1] * deg, lift)
        put(tube(P, r, sides), color)

    def plate(z0, z1, deg, edge, branches, border, bones, rows=13, cols=15, start=0.0):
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
                bar(b, z0, z1, deg, s, .0115)
            for b in border:
                bar(b, z0, z1, deg, s, .0160, 3, .030, 5)

    # The blanket. Its lower border has points, its gold branches at sharp angles.
    edge = [(0, .80), (.22, .98), (.40, .86), (.60, 1.0), (.80, .90), (1, .74)]
    e = [tuple(p) for p in edge]
    plate(-.52, .20, 100, edge, bones=BACK, branches=[
        [(0, .40), (.22, .50), (.46, .38), (.70, .52), (1, .42)], [(.22, .50), (.30, .72), (.22, .98)], [(.30, .72), (.52, .66), (.60, 1.0)],
        [(.46, .38), (.52, .66)], [(.70, .52), (.76, .74), (.60, 1.0)]],
        border=[[(0, .24), *e, (1, .24)]])
    # The second, on the hindquarters.
    edge = [(0, .60), (.30, .82), (.55, .72), (.80, .92), (1, .80)]
    e = [tuple(p) for p in edge]
    plate(-.90, -.58, 104, edge, bones=BACK, rows=9, cols=13, branches=[
        [(0, .34), (.34, .46), (.66, .34), (1, .44)], [(.34, .46), (.44, .64), (.30, .82)], [(.44, .64), (.80, .60), (.80, .92)]],
        border=[[(0, .10), *e, (1, .10)]])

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
    # In front, two horns and between them a small guardian with a ring; on the rump, a horn that curls up: far enough back for a second rider to sit in between.
    f = top[-1]
    put(tube([f + [0, .02, -.03], f + [0, .12, -.005], f + [0, .20, .0]], [.060, .042, .026], 8), 3)
    put(sphere(f + [0, .225, .0], .036, 7, 9), 3)
    ring = np.linspace(0, 2 * np.pi, 11)
    put(tube(np.stack([ring * 0 + f[0], f[1] + .292 + np.cos(ring) * .032, f[2] + np.sin(ring) * .032], 1), .0095, 5, cap=False), 3)
    for s in (1, -1):
        q = curve([f + [s * .04, .05, -.02], f + [s * .13, .09, .0], f + [s * .20, .17, .01], f + [s * .205, .27, -.02]], 8)
        put(tube(q, [.038, .036, .033, .029, .024, .018, .011, .002], 7), 3)
    r = lay([-.80], [0], 0)[0]
    q = curve([r + [0, .0, .05], r + [0, .055, .0], r + [0, .10, -.07], r + [0, .175, -.10], r + [0, .235, -.075]], 9)
    put(tube(q, [.070, .066, .058, .050, .042, .034, .025, .014, .002], 8), 3)
    put(sphere(r + [0, .045, .055], .034, 7, 9), 2)
    # Girths.
    for z in (.02, -.36):
        v, t = tack.strap(c, (0, AXIS, z), (0, -1, 0), (1, 0, 0), -94, 94, .055, 20, .014, outside=(*out, 'leg'))
        put((v, t), 2)
    # A twisted rope of gold across the shoulders and the chest.
    way_ = np.array([(.20, 1.36, .14), (.34, 1.24, .16), (.40, 1.06, .21), (.39, .90, .33), (.25, .77, .52), (0, .73, .60)])
    way_ = np.concatenate([way_, way_[-2::-1] * [-1, 1, 1]])
    q = curve(way_, 54)
    Q = np.array([r for r, t in zip(c.rows, c.tags) if t in body])
    for _ in range(4):
        N = unit(np.stack([field(q + d, Q) - field(q - d, Q) for d in np.eye(3) * .006], 1))
        q = q - N * (field(q, Q) - .048)[:, None]
    D = unit(np.gradient(q, axis=0))
    A = np.cross(D, N)
    turn = np.linspace(0, 2 * np.pi * 12, len(q))[:, None]
    for k in (0, np.pi):
        put(tube(q + (N * np.cos(turn + k) + A * np.sin(turn + k)) * .017, .0205, 5), 3 if k == 0 else 1, None, ('chest', 'spine', 'faL', 'faR'))
    # Red tassels where the plates end.
    for s in (1, -1):
        for z, a in ((-.36, 98), (-.09, 100)):
            p = lay([z], [s * a], .035)[0]
            put(sphere(p + [0, -.02, 0], .024, 5, 7), 3)
            put(tube([p + [0, -.03, 0], p + [0, -.07, 0], p + [0, -.17, 0]], [.014, .027, .032], 6), 4)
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
    c.wires = {}
    c.rng_tone = c.rng.random(len(c.blades))
    c.build_blades()
    c.mesh(.017 if fast else .0115, 8600, clump, keep=keep(c), sigma=.045, smooth_weights=10)
    c.bake(paint, relief, glow, 768 if fast else 1280, looks=None if fast else {'last': paint_last})
    for s, k in ((1, 'L'), (-1, 'R')):
        eye = (h(s * .099, .086, .227), .0395 * SIZE, (s * .20, -.03, .97))
        tack.eye(c, k, *eye, 'eye' + k, 'lid' + k, slit=False, iris='#86b6d8', low='#d6eefb', lid='#3a3c4c', lash='#0d0f18', white='#dfe6f0', roll=6, droop=50, under=38)
        lids(c, k, *eye, '#5b5f78', '#0d0f18', rest=5, roll=21)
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
    tack.banner(c, (0, 1.38, -.55), 'hips')
    print('seat', c.seat)
    c.save(f'{out}/lion_snow.glb', {
        'body': dict(roughness=.86), 'eye': dict(roughness=.12), 'lid': dict(roughness=.8), 'claw': dict(roughness=.34), 'tack': dict(roughness=.55),
        'harness': dict(roughness=.42), 'flag': dict(roughness=.8, double=True)}, quality=80)

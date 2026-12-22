"""The snow lion: a white guardian with a turquoise mane of curls, eyebrows, beard, tufts and a tail like a flame."""
import sys
import numpy as np
from numba import njit, prange
import sculpt
from sculpt import *
from sculpt import _one, _smin, _flow, _twin
import tack

# The head is drawn around its own middle, then placed and sized.
HEAD, SIZE = np.array([0, 1.70, .97]), 1.20


# --- the toolkit, made to bear hundreds of small curls ----------------------------------------------------------------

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


def loupe(P, by, back=False, R=.34):
    """Space swollen around the mouth: what is done there (triangles, texels) comes out finer on the face."""
    at = h(0, -.02, .32)
    far = np.linspace(0, 6, 4000)
    big = far * (1 + (by - 1) * np.exp(-(far / R) ** 2 * .5)) + (by - 1) * R * .55 * smooth(0, R * 1.6, far)
    big = np.maximum.accumulate(big) + far * 1e-6
    d = np.asarray(P, float) - at
    l = np.linalg.norm(d, axis=1)
    return at + d * (np.interp(l, *((big, far) if back else (far, big))) / np.maximum(l, 1e-9))[:, None]


class Simplify:
    @staticmethod
    def simplify(V, T, **o):
        V, T = fast_simplification.simplify(loupe(V, 2.6).astype(np.float32), T, **o)
        return loupe(V, 2.6, True), T


class Atlas(xatlas.Atlas):
    def add_mesh(self, V, T, N):
        super().add_mesh(loupe(V, 1.9).astype(np.float32), T, N)


class Unwrap:
    Atlas, ChartOptions, PackOptions = Atlas, xatlas.ChartOptions, xatlas.PackOptions


sculpt.fast_simplification, sculpt.xatlas = Simplify, Unwrap


@njit(parallel=True, fastmath=True)
def _locks(P, Q, B, K):
    """
    For each point the nearest lock: distance, how far towards its tip (0..1), the angle around it, which piece.
    K: pieces already known (-1: look for it), so that a slope is never measured across two of them.
    """
    out = np.zeros((len(P), 4))
    for i in prange(len(P)):
        x, y, z = P[i]
        best, k, at = 1e3, 0, 0.0
        if K[i] >= 0:
            k = K[i]
            best, at = _one(Q[k], x, y, z)
        for j in range(len(Q) if K[i] < 0 else 0):
            if (np.sqrt((x - B[j, 0]) ** 2 + (y - B[j, 1]) ** 2 + (z - B[j, 2]) ** 2) - B[j, 3]) * B[j, 4] > best:
                continue
            d, t = _one(Q[j], x, y, z)
            if d < best:
                best, k, at = d, j, t
        q = Q[k]
        a = np.array([x, y, z]) - q[1:4]
        u = q[4:7] - q[1:4]
        u /= np.sqrt((u ** 2).sum())
        n = q[15:18]
        out[i, 0] = best
        out[i, 1] = q[30] + (q[31] - q[30]) * at
        out[i, 2] = np.arctan2((a * n).sum(), (a * np.cross(u, n)).sum())
        out[i, 3] = k
    return out


CURLS = ('mane', 'brow', 'beard', 'curl', 'plume')
PLAIN = ('body', 'cuff', 'leg', 'paw', 'ruff', 'head', 'muzzle', 'jaw', 'nose', 'ear')


class Lion(Creature):
    count = 0

    def lock(self, start, way, plane, length, r, turn, bones, tag='mane', wave=.5, power=2.3, n=13, k=.008, flat=.85, tip=.12, mirror=True, full=.26):
        """
        A lock of hair that leaves `start` towards `way`, sways once and rolls up at the end like a wave.
        plane: the direction the roll is seen from; turn: how many degrees it rolls (sign: which way).
        """
        d = unit(way)
        w = unit(np.asarray(plane, float) - d * np.dot(plane, d))
        side = np.cross(w, d)
        s = np.linspace(0, 1, 400)
        a = np.radians(turn) * s ** power - np.sign(turn) * wave * np.sin(np.pi * np.minimum(s / .75, 1))
        path = np.cumsum(np.cos(a)[:, None] * d + np.sin(a)[:, None] * side, 0) * length / 400 + start
        # Points closer together where it turns more.
        c = np.cumsum(np.abs(np.gradient(a)) / np.abs(np.gradient(a)).sum() * .62 + .38 / 400)
        s = np.interp(np.linspace(c[0], c[-1], n), c, s)
        p = np.stack([np.interp(s, np.linspace(0, 1, 400), path[:, i]) for i in range(3)], 1)
        fat = r * np.interp(s, [0, full, .60, .84, 1], [.80, 1, .66, .36 + tip * .3, tip])
        for m in ((1, -1) if mirror else (1,)):
            M = np.array([m, 1, 1])
            Lion.count += 1
            for i in range(n - 1):
                b = bones(s[i], s[i + 1]) if callable(bones) else bones
                self.cone(p[i] * M, p[i + 1] * M, fat[i], fat[i + 1], b if m > 0 else _twin(b), .06 if i == 0 else k, tag, squash=(w * M, flat))
                q = self.rows[-1]
                q[15:18], q[18], q[30], q[31] = w * M * m, Lion.count, s[i], s[i + 1]
        return p

    def locks(self, P, known=None):
        Q = np.array([q for q, t in zip(self.rows, self.tags) if t in CURLS])
        return _locks(np.asarray(P, float), Q, _bounds(Q), np.full(len(P), -1) if known is None else known.astype(int)).T

    def flow(self, P, N, sigma=.05):
        """Along the hair: in the curls only the nearest coil counts."""
        f = unit(_flow(P, self.Q, sigma))
        fine = _flow(P, self.Q, .012)
        near = smooth(.03, .01, self.near(P, *CURLS))[:, None]
        f = f * (1 - near) + unit(fine) * near
        f -= N * (f * N).sum(1, keepdims=True)
        return unit(f)


def h(*p):
    return HEAD + np.array(p, float) * SIZE


def local(P):
    return (P - HEAD) / SIZE


# The line between the lips, from the middle to the corner, in the head's own measures.
LIPS = np.array([(0, -.110), (.026, -.124), (.056, -.130), (.088, -.121), (.116, -.101), (.134, -.078)])


def build():
    c = Lion('lion_snow')
    c.fold = (.46, .30, .16)
    c.bone('root', None, (0, 0, 0))
    c.bone('hips', 'root', (0, 1.06, -.62))
    c.bone('spine', 'hips', (0, 1.08, -.24))
    c.bone('chest', 'spine', (0, 1.08, .16))
    c.bone('neck1', 'chest', (0, 1.24, .46))
    c.bone('neck2', 'neck1', (0, 1.44, .66))
    c.bone('head', 'neck2', (0, 1.60, .80))
    c.bone('jaw', 'head', h(0, -.07, .10))
    for s, k in ((1, 'L'), (-1, 'R')):
        c.bone('ear' + k, 'head', h(s * .20, .20, .02))
        c.bone('ear_tip' + k, 'ear' + k, h(s * .26, .28, .0))
        c.bone('mane' + k + '0', 'head', h(s * .27, .0, -.08))
        c.bone('mane' + k + '1', 'mane' + k + '0', h(s * .40, -.05, -.22))
        c.bone('mane' + k + '2', 'mane' + k + '1', h(s * .50, -.10, -.38))
        c.bone('fa' + k, 'chest', (s * .27, 1.02, .34))
        c.bone('fb' + k, 'fa' + k, (s * .30, .64, .26))
        c.bone('fc' + k, 'fb' + k, (s * .30, .30, .34))
        c.bone('fd' + k, 'fc' + k, (s * .30, .13, .38))
        c.bone('ha' + k, 'hips', (s * .23, .98, -.60))
        c.bone('hb' + k, 'ha' + k, (s * .31, .62, -.40))
        c.bone('hc' + k, 'hb' + k, (s * .30, .36, -.76))
        c.bone('hd' + k, 'hc' + k, (s * .30, .13, -.68))
    c.bone('maneM0', 'head', h(0, .20, -.14))
    c.bone('maneM1', 'maneM0', h(0, .22, -.32))
    c.bone('maneM2', 'maneM1', h(0, .14, -.50))
    T = np.array([(0, 1.22, -.88), (0, 1.38, -1.06), (0, 1.62, -1.17), (0, 1.90, -1.15), (0, 2.18, -1.04), (0, 2.46, -.96)])
    for i in range(5):
        c.bone(f'tailM{i}', 'hips' if i == 0 else f'tailM{i - 1}', T[i])
    c.tail = T

    # Body: a barrel, wide chest in front.
    c.chain([(0, 1.06, -.64), (0, 1.06, -.24), (0, 1.05, .14), (0, 1.10, .36)], [.355, .33, .375, .385], ['hips', 'spine', 'chest', 'chest'], .18, 'body')
    c.ball((0, .98, .36), (.37, .34, .33), 'chest', .16, 'body', turn=(-14, 0, 0))
    c.chain([(0, 1.22, .42), (0, 1.44, .62), (0, 1.62, .80)], [.34, .31, .29], ['neck1', 'neck2', 'head'], .16, 'body')

    # Front legs: short pillars on big paws.
    c.chain([(.25, 1.06, .34), (.30, .66, .27), (.30, .32, .34), (.30, .15, .37)], [.240, .155, .115, .125], ['faL', 'fbL', 'fcL', 'fdL'], .10, 'leg', mirror=True)
    # Hind legs: a round thigh, a strong hock.
    c.ball((.225, .96, -.58), (.225, .30, .30), 'haL', .12, 'leg', turn=(-12, 0, 0), mirror=True, flow=(0, -1, -.2))
    c.chain([(.25, .86, -.52), (.31, .60, -.42)], [.24, .165], ['haL', 'hbL'], .10, 'leg', mirror=True)
    c.chain([(.31, .60, -.42), (.30, .36, -.72), (.30, .15, -.68)], [.165, .108, .118], ['hbL', 'hcL', 'hdL'], .06, 'leg', mirror=True)
    for z, b in ((.40, 'fdL'), (-.64, 'hdL')):
        c.ball((.305, .105, z), (.172, .110, .19), b, .05, 'paw', mirror=True, flow=(0, -.2, 1), hair=.4)
        for dx, dz, r in ((-.112, .09, .062), (-.040, .142, .068), (.040, .142, .068), (.112, .09, .062)):
            c.ball((.305 + dx, r + .008, z + dz), (r, r * 1.02, r * 1.25), b, .022, 'paw', mirror=True, flow=(0, -.2, 1), hair=.4)

    face(c)
    mane(c)

    # White flames on the chest.
    for row, (y, z, n, long, r) in enumerate(((1.26, .72, 3, .32, .125), (1.08, .68, 4, .32, .125), (.90, .60, 3, .28, .115))):
        for i in range(n):
            x = (i - (n - 1) / 2) * .19
            c.cone((x, y, z - x * x * 1.4), (x * 1.12, y - long, z + .03 - x * x * 1.5), r, .009, ('neck1', 'chest') if row == 0 else 'chest', .05, 'ruff', flow=(x * .5, -1, .1))
    # Fur over the paws, behind the thighs and along the belly.
    for z, b in ((.36, 'fcL'), (-.70, 'hcL')):
        for a in (-60, -5, 50, 105):
            d = np.array([np.sin(np.radians(a)), 0, np.cos(np.radians(a))])
            c.cone(np.array([.30, .34, z]) + d * .062, np.array([.30, .165, z + .02]) + d * .165, .062, .008, b, .05, 'cuff', mirror=True)
    for y, l, z in ((1.02, .30, -.80), (.84, .28, -.76)):
        c.cone((.25, y, z), (.30, y - l, z - .16), .11, .008, 'haL', .06, 'cuff', mirror=True)
    for z in (-.30, -.08, .12):
        c.cone((.10, .76, z), (.12, .60, z - .13), .085, .008, 'spine' if z < 0 else 'chest', .06, 'cuff', mirror=True)
    # Turquoise curls at the elbows and hocks.
    c.lock((.33, .66, .17), (.25, -.35, -1), (1, .1, .3), .34, .066, 330, 'fbL', 'curl')
    c.lock((.33, .52, .20), (.2, -.75, -1), (1, .1, .3), .27, .055, 330, 'fbL', 'curl')
    c.lock((.31, .42, -.80), (.2, .05, -1), (1, .1, .2), .34, .062, 330, 'hcL', 'curl')
    c.lock((.31, .30, -.78), (.2, -.45, -1), (1, .1, .2), .26, .052, 330, 'hcL', 'curl')
    return c


def face(c):
    S = SIZE
    def ball(p, r, b='head', k=.09, tag='head', **o):
        c.ball(h(*p), np.array(r) * S, b, k * S, tag, **o)
    def cone(a, b, r1, r2, bone='head', k=.06, tag='head', **o):
        c.cone(h(*a), h(*b), r1 * S, r2 * S, bone, k * S, tag, **o)
    ball((0, .05, .02), (.275, .25, .255))
    ball((.165, -.055, .13), (.125, .125, .15), k=.09, mirror=True)
    # A broad bridge, a square muzzle of two soft pads.
    cone((0, .055, .22), (0, -.005, .375), .096, .084, tag='muzzle', k=.08, squash=((0, 1, 0), .8))
    ball((.072, -.068, .335), (.108, .084, .118), k=.05, tag='muzzle', mirror=True, flow=(1, -.2, -.6), hair=.5)
    ball((0, -.070, .36), (.07, .062, .085), k=.03, tag='muzzle', flow=(0, -1, 0), hair=.5)
    ball((0, -.150, .29), (.135, .068, .14), 'jaw', .04, 'jaw', flow=(0, -1, -.4), hair=.5)
    ball((0, -.172, .37), (.068, .048, .055), 'jaw', .04, 'jaw', flow=(0, -1, -.4), hair=.5)
    # The nose: a wide soft heart.
    ball((0, .022, .447), (.052, .030, .034), k=.012, tag='nose', hair=0)
    ball((.030, .014, .441), (.036, .027, .030), k=.012, tag='nose', hair=0, mirror=True)
    # Sockets.
    ball((.145, .055, .265), (.085, .072, .07), k=.035, op=CUT, turn=(0, 30, 10), mirror=True)
    # The mouth is a real opening, so the jaw can drop.
    lips = curve(np.c_[LIPS, LIPS[:, 0] * 0], 14)
    O = h(0, 0, 0) + lips * S
    z = (c.on_body(O, np.tile([0, 0, 1.], (14, 1)))[:, 2] - HEAD[2]) / S
    for i, (x, y, _) in enumerate(lips):
        r = .0075 * (1 - .4 * (i / 13) ** 2)
        c.cone(h(x, y, z[i] + .012), h(x * .8, y, z[i] - .14 * (1 - .6 * (i / 13) ** 3)), r * S, r * S * .8, 'head', .018, 'slit', op=CUT, mirror=i > 0)
    cone((0, -.01, .475), (0, -.10, .462), .006, .008, k=.02, op=CUT)
    # Ears: small and round.
    ball((.258, .272, .015), (.088, .092, .046), ('earL', 'ear_tipL'), k=.045, tag='ear', turn=(-8, 22, -34), mirror=True, flow=(.6, 1, 0))
    ball((.268, .282, .062), (.056, .062, .036), 'earL', k=.016, tag='inner', op=CUT, turn=(-8, 22, -34), mirror=True)


def around(a, x=.27, y=.26):
    a = np.radians(a)
    return np.array([np.sin(a) * x, np.cos(a) * y, 0])


def mane(c):
    S = SIZE
    # What the locks grow from.
    c.ball(h(0, .0, -.12), np.array((.335, .335, .20)) * S, 'head', .06, 'mass', flow=(0, -.4, -1))
    c.ball((0, 1.55, .56), (.36, .36, .26), 'neck2', .10, 'mass', flow=(0, -.8, -1))
    c.ball((0, 1.42, .38), (.30, .26, .24), 'neck1', .10, 'mass', flow=(0, -.8, -1))

    def ring(a, z, tilt, length, r, turn, bones, x=.27, y=.26, low=0, **o):
        way = around(a, 1, 1)
        t = np.radians(tilt)
        d = way * np.cos(t) + np.array([0, -low, -np.sin(t)])
        c.lock(h(*(around(a, x, y) + [0, 0, z])), d, way * np.sin(t) + np.array([0, 0, np.cos(t)]), length * S, r * S, turn, bones, **o)

    # First row, on the face: round snails, all rolling the same way down to the beard.
    for a, r in ((20, .062), (76, .074), (102, .080), (128, .080), (153, .072)):
        ring(a, .05, 24, .42, r, -430, 'head', x=.285, y=.275, wave=.25, power=1.5, tip=.2)
    # The forelock: a flame standing over the brow.
    c.lock(h(0, .24, .10), (0, 1, .25), (1, 0, 0), .48 * S, .080 * S, 300, 'head', mirror=False, wave=.6)
    # Second row: longer, between the first ones, rolling up like waves.
    side = lambda s, t: ('maneL0' if s < .35 else 'maneL1', 'maneL0' if t < .3 else 'maneL1' if t < .7 else 'maneL2')
    top = lambda s, t: ('maneM0' if s < .35 else 'maneM1', 'maneM0' if t < .3 else 'maneM1' if t < .7 else 'maneM2')
    for a, l, r in ((15, .60, .098), (42, .62, .102)):
        ring(a, -.12, 48, l, r, 330, top, x=.28, y=.29)
    for a, l, r in ((71, .68, .108), (99, .74, .112), (127, .70, .108), (152, .56, .092)):
        ring(a, -.12, 48, l, r, 330, side, x=.29, y=.29)
    # Third row, seen between the waves: straighter flames that end in a point and break the round outline.
    for a, l, r, b in ((0, .52, .105, top), (29, .62, .110, top), (57, .74, .115, side), (85, .82, .118, side), (113, .80, .115, side), (139, .66, .10, side)):
        ring(a, -.20, 49, l, r, 125, b, x=.25, y=.27, mirror=a > 0, power=2.6, wave=.35, tip=.05, n=10)
    # Fourth row: flames lying down the back of the neck and over the shoulders.
    for (x, y, z), way, l, r, b in (((.0, 1.90, .60), (0, -.35, -1), .46, .115, 'neck2'), ((.15, 1.80, .56), (.25, -.45, -1), .50, .115, 'neck2'),
                                    ((.0, 1.68, .44), (0, -.55, -1), .40, .11, ('neck2', 'neck1')), ((.17, 1.60, .44), (.4, -.5, -1), .46, .11, ('neck2', 'neck1')),
                                    ((.29, 1.42, .44), (.5, -.35, -1), .50, .115, ('neck1', 'chest'))):
        c.lock((x, y, z), way, (1, 0, 0), l, r, 110, b, mirror=x > 0, power=2.2, tip=.05, n=9)
    # Eyebrows: from the nose up and out, a curl at the temple.
    c.lock(h(.090, .184, .230), (1, -.10, -.25), (.35, .1, 1), .36 * S, .040 * S, -350, 'head', 'brow', wave=.42, full=.42, k=.012, power=2.6)
    # Beard.
    c.lock(h(0, -.20, .31), (0, -1, .05), (1, 0, 0), .41 * S, .080 * S, 190, 'jaw', 'beard', mirror=False, tip=.05)
    c.lock(h(.085, -.185, .26), (.35, -1, .05), (0, .1, 1), .40 * S, .068 * S, 360, 'jaw', 'beard')

    # The tail: a flame. A thick heart, then locks that leave it left, right and behind, smaller towards the point.
    T = curve(c.tail, 11)
    fat = np.interp(np.linspace(0, 1, 11), [0, .15, .4, .7, 1], [.10, .13, .17, .13, .05])
    b = lambda i: f'tailM{min(4, i // 2)}'
    for i in range(7):
        c.cone(T[i], T[i + 1], fat[i], fat[i + 1], (b(i), b(i + 1)), .05, 'heart')
    c.lock(T[7], (0, 1, -.05), (1, 0, 0), .86, .15, 170, ('tailM4', 'tailM4'), 'plume', mirror=False, wave=.7, power=2.4, tip=.04)
    for i, l, r, out in ((1, .74, .125, 1.0), (3, .92, .150, .85), (5, .86, .140, .55)):
        d = unit(T[i + 1] - T[i])
        c.lock(T[i] + [.05, 0, 0], d + [out, .1, -.12], (0, .15, -1), l, r, -290 if i != 3 else -150, (b(i), b(i + 1)), 'plume', power=3, wave=.4, tip=.12 if i != 3 else .04)
    for i, l, r in ((2, .72, .125), (4, .84, .145), (6, .72, .125)):
        d = unit(T[i + 1] - T[i])
        c.lock(T[i] - [0, 0, .04], d + [0, .1, -.75], (1, 0, 0), l, r, 290 if i != 4 else 140, (b(i), b(i + 1)), 'plume', mirror=False, power=3, wave=.4, tip=.12 if i != 4 else .04)


def clump(c, V, N):
    """Locks of fur big enough to show in the outline, only where the coat is plain."""
    F = c.flow(V, N)
    bare = smooth(.03, .10, c.near(V, 'muzzle', 'nose', 'jaw', 'paw', 'ear', *CURLS)) * smooth(.36, .5, np.linalg.norm((local(V) - [0, .02, .1]), axis=1))
    return (strands(V, F, .085, .36) - .5) * .030 * bare


def keep(c):
    def fn(V, skin):
        """The jaw carries exactly what is under the lips."""
        X = local(V)
        x, y, z = np.abs(X[:, 0]), X[:, 1], X[:, 2]
        line = np.interp(x, LIPS[:, 0], LIPS[:, 1])
        soft = np.interp(x, [.10, .18], [.003, .06])
        w = smooth(soft, -soft, y - line) * smooth(.08, .22, z) * smooth(.24, .16, x) * (y > -.36)
        beard = smooth(.02, .0, c.near(V, 'beard'))
        w = np.maximum(w, beard)
        here = (z > .02) & (x < .26) & (y < .02) & (y > -.7)
        j, hd = c.bones.index('jaw'), c.bones.index('head')
        s = skin.copy()
        s[:, j] = 0
        s /= np.maximum(s.sum(1, keepdims=True), 1e-6)
        only = np.zeros(len(c.bones)); only[hd] = 1
        up = (smooth(.05, .0, c.near(V, 'muzzle', 'nose')) * here)[:, None]
        s = s * (1 - up) + only * up
        only = np.zeros(len(c.bones)); only[j] = 1
        w = (w * here)[:, None]
        return s * (1 - w) + only * w
    return fn


# --- paint ------------------------------------------------------------------------------------------------------------

def _stroke(q, pts, r, ends=.7):
    """A brush stroke: thick in the middle, thin at the ends."""
    line = curve(pts, 16)
    best = np.full(len(q), 9.0)
    for i in range(len(line) - 1):
        a, b = line[i], line[i + 1]
        t = np.clip(((q - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
        w = r * np.sin(np.pi * (i + t + .35) / (len(line) - .3)) ** ends
        best = np.minimum(best, np.linalg.norm(q - a - t[:, None] * (b - a), axis=1) - w)
    return smooth(.004, -.004, best)


def signs(P):
    """On the brow, a gold sun between two red flames; a red line under each eye."""
    X = local(P)
    q = np.stack([np.abs(X[:, 0]), X[:, 1], X[:, 2] * .3], 1)
    k = [1, 1, .3]
    face = (X[:, 2] > .05) * (X[:, 1] > -.15) * smooth(.02, .035, 1.0 * np.ones(len(P)))
    gold = _stroke(q, np.array([(0, .115, .28), (.004, .165, .26), (0, .235, .2)]) * k, .024)
    red = _stroke(q, np.array([(.030, .160, .25), (.056, .205, .23), (.050, .262, .19)]) * k, .013)
    red = np.maximum(red, _stroke(q, np.array([(.070, .205, .24), (.100, .235, .21), (.104, .275, .17)]) * k, .010))
    red = np.maximum(red, _stroke(q, np.array([(.185, -.005, .26), (.232, .01, .2), (.262, .055, .13)]) * k, .013))
    return gold * face, red * face


def cloud(P, y, z, size):
    """A spiral of three brush strokes, seen from the side."""
    q = np.stack([np.zeros(len(P)), P[:, 1], P[:, 2]], 1)
    a = np.linspace(0, 1, 11)
    out = np.zeros(len(P))
    for turn, long, big in ((0, 3.4, 1), (2.6, 1.5, 1.45)):
        w = turn + a * np.pi * long
        rad = size * big * ((.12 + .88 * a) if turn == 0 else (.95 + .15 * a))
        out = np.maximum(out, _stroke(q, np.stack([a * 0, y + np.cos(w) * rad, z - np.sin(w) * rad], 1), size * .10))
    return out


def tones(c, P, N, F, coat, shade, cold, stops, sign, claw=None):
    X = local(P)
    x, y, z = np.abs(X[:, 0]), X[:, 1], X[:, 2]
    lock = strands(P, F, .05, .4)
    hair = strands(P, F, .014, .16)
    col = np.tile(coat, (len(P), 1))
    # Cold light under the body and low on the legs, as snow gives.
    col = mix(col, shade, smooth(.1, -.8, N[:, 1] + (lock - .5) * .5) * .75)
    col = mix(col, shade, smooth(.5, .2, lock) * smooth(.36, .5, np.linalg.norm(X - [0, .02, .1], axis=1)) * .5)
    leg = smooth(.05, .02, c.near(P, 'leg', 'paw'))
    col = mix(col, cold, leg * smooth(.34, .10, P[:, 1] + (lock - .5) * .16) * .55)
    # The old mark of the guardians: a cloud turning on the shoulder and on the thigh.
    swirl = np.maximum(cloud(P, .92, -.64, .155), cloud(P, .93, .40, .130)) * smooth(.24, .32, np.abs(P[:, 0]))
    col = mix(col, stops[2], swirl * .62)
    ruff = smooth(.03, .0, c.near(P, 'ruff'))
    col = mix(col, cold, ruff * smooth(.62, .30, lock) * .35)
    # Inside of the mouth, nose, ears.
    d, t, turn, who = c.locks(P)
    slit = field(P, np.array([r * np.where(np.arange(W) == 10, 0, 1) for r, g in zip(c.rows, c.tags) if g == 'slit']))
    col = mix(col, rgb('#ffdcd6'), smooth(.05, .0, c.near(P, 'muzzle')) * smooth(.12, .06, np.linalg.norm(X - [0, .0, .45], axis=1)) * .5)
    col = mix(col, rgb('#5c1f33'), smooth(.0065, .001, slit) * (d > .01))
    col = mix(col, rgb('#ef8fa0') * (1 - .25 * smooth(.02, -.01, y))[:, None], smooth(.010, .003, c.near(P, 'nose')))
    ear = smooth(.03, .006, c.near(P, 'ear')) * smooth(.23, .27, y)
    col = mix(col, rgb('#f4b6bf'), ear * smooth(.035, .015, np.linalg.norm((np.abs(X) - [.268, .282, .04]) * [1, .9, .8], axis=1) - .03) * .85)
    for wx, wy in ((.085, -.045), (.118, -.062), (.104, -.090)):
        col = mix(col, rgb('#a7b4c8'), smooth(.0085, .0045, np.hypot(x - wx, y - wy)) * (z > .3))
    # The mane: deep at the root, ice at the tip, combed.
    hue = np.stack([np.interp(t + .09 * np.cos(turn * 6) * smooth(.1, .4, t), np.linspace(0, 1, len(stops)), stops[:, i]) for i in range(3)], 1)
    comb = np.sqrt(.5 + .5 * np.cos(turn * 6))
    hue = hue * (1 - (.27 - .32 * comb) * smooth(1.1, .5, t))[:, None]
    mass = np.minimum(c.near(P, 'mass'), c.near(P, 'heart'))
    root = smooth(.03, .008, mass) * smooth(.04, -.02, z + .06)
    root = np.maximum(root, smooth(.03, .01, c.near(P, 'heart')))
    col = mix(col, stops[0] * (.8 + .35 * hair)[:, None], root)
    m = smooth(-.010, .010, c.near(P, *PLAIN) - d)
    col = mix(col, hue, m)
    gold, red = signs(P)
    col = mix(col, sign[1], red * (1 - m))
    col = mix(col, sign[0], gold * (1 - m))
    return col * (.955 + .07 * hair + .05 * (lock - .5))[:, None]


SEA = np.array([rgb(k) for k in ('#0e7799', '#1799b6', '#39bfcc', '#80dde0', '#c6f4f0', '#f4fffc')])
DAWN = np.array([rgb(k) for k in ('#2c46b4', '#2a8fca', '#30cbbf', '#86dfe0', '#a98df2', '#c9a8ff', '#f7ecff')])


def paint(c, P, N, F):
    return tones(c, P, N, F, rgb('#fffaf0'), rgb('#d3e2f4'), rgb('#a9d6ea'), SEA, (rgb('#f2a81d'), rgb('#d8303a')))


def paint_last(c, P, N, F):
    """The last stage: pearl and ice, a mane of northern lights."""
    return tones(c, P, N, F, rgb('#f7f4ff'), rgb('#d5d9f7'), rgb('#a9c4f5'), DAWN, (rgb('#14bfe6'), rgb('#7a5cf0')))


def relief(c, P, N, F):
    # The slope is asked as three heights a hair apart: all three on the same piece of lock.
    first = getattr(c, 'asked', None)
    near = first is not None and len(first[0]) == len(P) and np.abs(first[0] - P).max() < .01
    d, t, turn, who = c.locks(P, first[1] if near else None)
    if not near:
        c.asked = (P, who)
    m = smooth(-.010, .010, c.near(P, *PLAIN) - d)
    comb = np.sqrt(.5 + .5 * np.cos(turn * 6)) * .013 * smooth(1.05, .55, t) + (strands(P, F, .016, .2) - .5) * .004
    bare = smooth(.0, .05, c.near(P, 'nose')) * (.3 + .7 * smooth(.02, .12, c.near(P, 'muzzle', 'jaw', 'paw')))
    fur = (strands(P, F, .018, .22) - .5) * .007 + (strands(P, F, .05, .36) - .5) * .018
    return comb * m + fur * bare * (1 - m)


def glow(c, P, N, F):
    gold, red = signs(P)
    return gold[:, None] * rgb('#ffb030') * .55 + red[:, None] * rgb('#ff4a4a') * .3


def claws(c):
    """Claws and the two small fangs: too fine for the skin."""
    V, T, C, B = [], [], [], []
    def put(points, radii, bone, a, b):
        v, t = tube(points, radii, 5)
        k = np.clip(np.linalg.norm(v - points[0], axis=1) / np.linalg.norm(np.subtract(points[-1], points[0])), 0, 1)
        T.append(t + sum(map(len, V))); V.append(v); C.append(mix(np.tile(a, (len(v), 1)), b, k)); B.append(np.full(len(v), c.bones.index(bone)))
    for s, k in ((1, 'L'), (-1, 'R')):
        for z, b in ((.40, 'fd'), (-.64, 'hd')):
            for dx, dz in ((-.112, .09), (-.040, .142), (.040, .142), (.112, .09)):
                p = np.array([s * (.305 + dx), .062, z + dz + .066])
                put([p, p + [s * dx * .1, .002, .032], p + [s * dx * .15, -.018, .060], p + [s * dx * .15, -.044, .070]], [.019, .019, .013, .003], b + k, rgb('#3f86a0'), rgb('#123a55'))
        # A fang comes out of the upper lip and rests on the lower one.
        x, y = .072, -.128
        a, m, b = c.on_body(h(0, 0, 0) + np.array([(s * x, y + .026, .05), (s * x, y - .008, .05), (s * (x - .004), y - .032, .05)]) * SIZE, [[0, 0, 1.]] * 3, outside=('slit',))
        z = max(a[2], m[2], b[2])
        a[2], m[2], b[2] = a[2] - .012, z + .002, z + .005
        put([a, m, b], [.0155, .0140, .003], 'head', rgb('#fff6e0'), rgb('#ffffff'))
    V, T, C, B = map(np.concatenate, (V, T, C, B))
    skin = np.zeros((len(V), len(c.bones)))
    skin[np.arange(len(V)), B] = 1
    c.add('claws', V, T, 'claw', skin=skin, color=C)


def lids(c, side, center, radius, look, color, lash, rest=38, roll=4):
    """Upper lids that reach far behind the brow, so nothing opens above the eye when they come down."""
    n = unit(look)
    r = unit(np.cross([0, 1, 0], n))
    u = np.cross(n, r)
    t = np.radians(roll) * (1 if look[0] > 0 else -1)
    M = np.stack([r * np.cos(t) + u * np.sin(t), u * np.cos(t) - r * np.sin(t), n], 1)
    s = np.linspace(-1, 1, 19)
    rows = []
    for e, k in ((205, 1.10), (175, 1.10), (145, 1.10), (118, 1.10), (92, 1.10), (68, 1.10), (rest + 15, 1.10), (rest, 1.14), (rest, 1.0)):
        e = np.radians(e)
        rows.append(np.stack([np.sin(s * np.pi / 2), np.cos(s * np.pi / 2) * np.sin(e), np.cos(s * np.pi / 2) * np.cos(e)], -1) * k)
    V, T = grid(np.array(rows))
    N = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (V[T].mean(1) * N).sum() < 0:
        T = T[:, ::-1]
    C = mix(np.tile(rgb(color), (len(V), 1)), rgb(lash), np.repeat([0, 0, 0, 0, 0, 0, 0, 1., 1.], len(s)))
    c.extra = [e for e in c.extra if e['name'] != f'lid_{side}']
    c.add(f'lid_{side}', V @ M.T * radius + center, T, 'lid', bones='lid' + side, color=C)


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'out'
    fast = 'fast' in sys.argv
    c = build()
    print(Lion.count, 'locks,', len(c.rows), 'shapes')
    c.mesh(.015 if fast else .011, 14000 if fast else 16400, clump, keep=keep(c), sigma=.045)
    c.bake(paint, relief, 768 if fast else 1024, glow, looks={'last': paint_last})
    for s, k in ((1, 'L'), (-1, 'R')):
        tack.eye(c, k, h(s * .132, .045, .205), .098 * SIZE, (s * .36, .03, .93), 'eye' + k, 'lid' + k, slit=False, iris='#f7a51c', low='#ffe27a', lid='#fffaf0', lash='#15263f', white='#f6fbff', roll=4, droop=40, under=22)
        lids(c, k, h(s * .132, .045, .205), .098 * SIZE, (s * .36, .03, .93), '#fffaf0', '#15263f')
    c.skin = np.pad(c.skin, ((0, 0), (0, len(c.bones) - c.skin.shape[1])))
    claws(c)
    hair = (*CURLS, 'mass', 'heart', 'ruff')
    info = tack.saddle(c, .24, -.42, 1.06, seat_z=-.12, bones=('hips', 'spine', 'chest'), outside=(*hair, 'leg'), width=1.15)
    tack.bells(c, (0, 1.24, .52), (0, .80, .60), ('neck1', 'chest'), radius=.062, width=.07, outside=CURLS)
    tack.banner(c, (0, 1.36, -.42), 'hips')
    print('seat', info)
    c.save(f'{out}/lion_snow.glb', {
        'body': dict(roughness=.84), 'eye': dict(roughness=.12), 'lid': dict(roughness=.8), 'claw': dict(roughness=.35), 'tack': dict(roughness=.55), 'flag': dict(roughness=.8, double=True)}, quality=80)

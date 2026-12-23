"""
The blue lion: a shishi, the lion that keeps the gates of the temples, come down from its pedestal. Coat of cobalt, a mane of
locks that roll up like waves, brows of flame, clouds of gold on the shoulders and a tail that burns like a blue fire.
"""
import sys
import numpy as np
import sculpt
from sculpt import *
import tack
import tiger
from tiger import FRONT, HIND, Ink, detail, jaw_weights, shut, up

HEAD = np.array([0, 1.47, 1.02])
TAIL = np.array([(0, 1.12, -1.12), (0, 1.13, -1.32), (0, 1.27, -1.47), (0, 1.48, -1.52), (0, 1.72, -1.50)])
EYE = .079
CURLS = ('mane', 'beard', 'fire', 'tuft')
FACE = ('head', 'brow', 'bridge', 'muzzle', 'jaw', 'nose', 'flame')


def lips(P):
    """A wide mouth that comes down at its corners, as on the lions of the gates."""
    x = np.abs(P[:, 0])
    return 1.336 - 1.9 * np.maximum(0, x - .03) ** 2


tiger.HEAD, tiger.lips = HEAD, lips  # the tools of the tiger, on this face


class Azure(Creature):
    def __init__(self, name):
        super().__init__(name)
        self.locks = []

    def shade(self, P, N):
        """The mane moves with the head: it must not leave its shadow painted on the neck and the shoulders."""
        out = super().shade(P, N)
        neck = self.near(P, 'mane', 'beard', *FACE) > .012
        rows, self.rows = self.rows, [r for r, t in zip(self.rows, self.tags) if t not in ('mane', 'beard', 'jaw')]
        out[neck] = super().shade(P[neck], N[neck])
        self.rows = rows
        return out

    def curl(self, base, way, face, long, size, fat, bones, hand=1, turns=1.45, tag='mane', wave=.0, k=.0015, pole=.42):
        """
        A lock that leaves `base` along `way` and rolls up at its end like a wave. `face`: where the roll looks; long: up to
        where it begins to roll; size: how wide the roll is; hand: the side it rolls to.
        """
        n = unit(np.asarray(face, float))
        d = np.asarray(way, float)
        d = unit(d - n * (d @ n))
        s = np.cross(n, d) * hand
        b = np.asarray(base, float)
        a = np.linspace(0, turns * 2 * np.pi, max(8, int(turns * 11)))
        r = size * np.exp(-a * .235)
        mid = b + d * long + s * size
        roll = mid + (-s * np.cos(a)[:, None] + d * np.sin(a)[:, None]) * r[:, None] + n * (size * pole * (1 - r / size))[:, None]
        t = np.linspace(0, 1, 5)[:-1, None]
        stem = b + d * long * t - s * (np.sin(t * np.pi) * wave) - n * .02 * (1 - t)
        q = np.concatenate([stem, roll])
        f = np.concatenate([np.linspace(1.05, 1, 4) * fat, fat * np.exp(-a * .150)])
        m = len(q)
        bone = lambda i: bones[min(len(bones) - 1, int(i / m * len(bones)))]
        first = len(self.rows)
        for i in range(m - 1):
            self.cone(q[i], q[i + 1], f[i], f[i + 1], (bone(i), bone(i + 1)), .03 if i == 0 else k, tag, flow=q[i + 1] - q[i])
        self.locks.append((q, f, tag, (first, len(self.rows))))

    def both(self, base, way, face, *o, hand=1, bones=(), **k):
        m = np.array([-1, 1, 1])
        self.curl(base, way, face, *o, bones=bones, hand=hand, **k)
        self.curl(np.asarray(base) * m, np.asarray(way) * m, np.asarray(face) * m, *o, bones=[b[:-2] + 'R' + b[-1] if b[:5] == 'maneL' else b[:-1] + 'R' if b.endswith('L') else b for b in bones], hand=-hand, **k)


def build():
    c = Azure('lion_azure')
    c.fold = (.62, .52, .34)
    c.bone('root', None, (0, 0, 0))
    c.bone('hips', 'root', (0, 1.04, -.86))
    c.bone('spine', 'hips', (0, 1.04, -.44))
    c.bone('chest', 'spine', (0, 1.02, .10))
    c.bone('neck1', 'chest', (0, 1.15, .52))
    c.bone('neck2', 'neck1', (0, 1.32, .72))
    c.bone('head', 'neck2', (0, 1.47, .90))
    c.bone('jaw', 'head', (0, 1.375, 1.06))
    for s, k in ((1, 'L'), (-1, 'R')):
        m = np.array([s, 1, 1])
        c.bone('ear' + k, 'head', np.array((.235, 1.66, .98)) * m)
        c.bone('ear_tip' + k, 'ear' + k, np.array((.32, 1.73, .95)) * m)
        for i, p in enumerate(((.36, 1.45, .80), (.42, 1.25, .70), (.42, 1.05, .62))):
            c.bone(f'mane{k}{i}', 'neck2' if i == 0 else f'mane{k}{i - 1}', np.array(p) * m)
        for names, line, top in ((('fa', 'fb', 'fc', 'fd'), FRONT, 'chest'), (('ha', 'hb', 'hc', 'hd'), HIND, 'hips')):
            for i, n in enumerate(names):
                c.bone(n + k, top if i == 0 else names[i - 1] + k, line[i] * m)
    for i, p in enumerate(((0, 1.80, .78), (0, 1.66, .56), (0, 1.46, .42))):
        c.bone(f'maneM{i}', 'neck2' if i == 0 else f'maneM{i - 1}', p)
    for i in range(5):
        c.bone(f'tailM{i}', 'hips' if i == 0 else f'tailM{i - 1}', TAIL[i])

    # Trunk: a chest like a barrel, a waist, round haunches.
    c.ball((0, .985, -.88), (.300, .285, .33), 'hips', .16, 'body')
    c.chain([(0, .99, -.80), (0, .995, -.42), (0, .975, .05), (0, .99, .40)], [.262, .240, .285, .325], ['hips', 'spine', 'chest', 'chest'], .16, 'body')
    c.ball((0, .965, -.36), (.292, .245, .50), 'spine', .14, 'body')
    c.ball((0, .895, .24), (.375, .355, .47), 'chest', .16, 'body', turn=(-8, 0, 0))
    c.ball((0, .92, .60), (.325, .34, .24), 'chest', .14, 'body')
    c.chain([(0, 1.07, .40), (0, 1.25, .66), (0, 1.46, .88)], [.33, .30, .26], ['chest', 'neck1', 'neck2'], .16, 'body')
    c.ball((.145, 1.20, .30), (.09, .21, .16), ('chest', 'faL'), .09, 'body', turn=(28, 0, 16), mirror=True)
    c.ball((.245, 1.0, .41), (.180, .25, .215), 'faL', .08, 'body', turn=(20, 0, 0), mirror=True)

    # The head: broad and short, more mask than muzzle.
    c.ball((0, 1.545, .99), (.285, .240, .265), 'head', .10, 'head')
    c.ball((.165, 1.425, 1.055), (.150, .145, .150), 'head', .10, 'head', mirror=True)
    c.cone((0, 1.560, 1.15), (0, 1.490, 1.315), .095, .080, 'head', .06, 'bridge', squash=((0, 1, 0), .85))
    c.ball((.085, 1.405, 1.285), (.118, .092, .125), 'head', .045, 'muzzle', turn=(4, 14, -6), mirror=True)
    c.ball((.150, 1.395, 1.195), (.085, .080, .100), 'head', .05, 'muzzle', mirror=True)
    c.cone((-.055, 1.300, 1.10), (-.042, 1.284, 1.270), .115, .085, 'jaw', .05, 'jaw')
    c.cone((.055, 1.300, 1.10), (.042, 1.284, 1.270), .115, .085, 'jaw', .05, 'jaw')
    # A great round nose with wings.
    c.ball((0, 1.492, 1.405), (.054, .044, .046), 'head', .018, 'nose', hair=0)
    c.ball((.052, 1.474, 1.388), (.042, .034, .044), 'head', .016, 'nose', hair=0, mirror=True)
    c.ball((.050, 1.462, 1.428), (.017, .012, .018), 'head', .006, 'nose', op=CUT, turn=(0, 14, 14), mirror=True)
    # The hollows of the eyes and the fold of anger over the nose.
    c.ball((.128, 1.532, 1.245), (.080, .055, .062), 'head', .03, 'head', op=CUT, turn=(0, 28, 10), mirror=True)
    c.cone((.030, 1.572, 1.262), (.110, 1.598, 1.235), .034, .036, 'head', .03, 'brow', mirror=True)
    c.cone((.110, 1.598, 1.235), (.225, 1.650, 1.120), .036, .030, 'head', .03, 'brow', mirror=True)
    # The mouth, cut deep; it follows `lips`.
    for i in range(6):
        x = .018 + i * .032
        y = float(lips(np.array([[x, 0, 0]]))[0])
        slope = np.degrees(np.arctan(-3.8 * max(0, x - .03)))
        c.ball((x, y, 1.27 - .008 * i), (.026, .0112, .22 - .012 * i), 'head', .006, 'slot', op=CUT, turn=(0, 0, slope), mirror=True)
    c.cone((0, 1.445, 1.420), (0, 1.35, 1.412), .009, .011, 'head', .02, 'slot', op=CUT)
    # Brows of flame: three tongues each that sweep up and outwards.
    for a, b, d, r in (((.050, 1.605, 1.245), (.085, 1.700, 1.215), (.075, 1.800, 1.150), .036), ((.115, 1.625, 1.225), (.175, 1.725, 1.175), (.190, 1.840, 1.095), .041),
                       ((.180, 1.640, 1.170), (.270, 1.710, 1.105), (.325, 1.805, 1.020), .040)):
        q = curve([a, b, d], 7)
        f = r * np.array([1, 1.05, 1.0, .86, .64, .36, .06])
        for i in range(6):
            c.cone(q[i], q[i + 1], f[i], f[i + 1], 'head', .025 if i == 0 else .002, 'flame', mirror=True)
    # Ears: leaves, low, that come out of the mane.
    c.cone((.235, 1.660, .990), (.430, 1.790, .950), .088, .014, ('earL', 'ear_tipL'), .03, 'ear', squash=((.25, .1, 1), .55), mirror=True)
    c.cone((.262, 1.680, 1.034), (.385, 1.762, .998), .056, .010, 'earL', .014, 'inner', op=CUT, squash=((.25, .1, 1), .55), mirror=True)
    # A jewel sits on the forehead: here is only its bed.
    c.ball((0, 1.690, 1.200), (.050, .056, .040), 'head', .025, 'brow', turn=(-30, 0, 0))

    # The hood the mane grows from.
    c.ball((0, 1.60, .84), (.370, .385, .23), 'head', .10, 'mass', turn=(-16, 0, 0))
    c.ball((0, 1.44, .66), (.405, .385, .27), 'neck2', .12, 'mass')
    c.ball((.12, 1.18, .56), (.300, .290, .26), 'neck1', .12, 'mass', mirror=True)
    mane(c)
    c.grow((*FACE, 'slot', 'ear', 'inner'), [b for b in c.bones if b == 'jaw' or b.startswith('ear')], (0, 1.0, .94), 1.22)

    # Legs like columns, and paws of a stone lion.
    c.chain(FRONT, [.215, .175, .128, .120], ['faL', 'fbL', 'fcL', 'fdL'], .07, 'leg', mirror=True)
    c.ball((.288, .52, .345), (.125, .18, .155), 'fbL', .07, 'leg', mirror=True)
    c.cone((.27, .84, .26), (.270, .63, .20), .130, .080, ('faL', 'fbL'), .07, 'leg', mirror=True)
    c.chain(HIND[:2], [.285, .165], ['haL', 'hbL'], .10, 'leg', mirror=True)
    c.ball((.225, .885, -.87), (.185, .275, .29), 'haL', .07, 'leg', turn=(-20, 0, 0), mirror=True)
    c.chain(HIND[1:], [.155, .102, .104], ['hbL', 'hcL', 'hdL'], .09, 'leg', mirror=True)
    c.ball((.27, .50, -.80), (.118, .155, .135), 'hbL', .09, 'leg', turn=(35, 0, 0), mirror=True)
    for z, b in ((.50, 'fdL'), (-.935, 'hdL')):
        w = 1.08 if b == 'fdL' else 1
        c.ball((.255, .096, z), (.158 * w, .108, .175), b, .05, 'paw', mirror=True, flow=(0, -.2, 1), hair=.4)
        for dx, dz in TOES:
            c.ball((.255 + dx * w, .070, z + dz), (.055 * w, .074, .086), b, .014, 'paw', mirror=True, flow=(0, -.2, 1), hair=.4)
    c.ball((0, .97, .74), (.20, .22, .11), 'chest', .10, 'ruff', turn=(-14, 0, 0), flow=(0, -1, .1))
    # Small waves behind the elbows and the hocks.
    for base, way_, long, size, b in (((.330, .74, .215), (.1, -.10, -1), .10, .058, 'faL'), ((.335, .62, .185), (.1, -.35, -1), .07, .046, 'fbL'),
                                      ((.325, .60, -.82), (.1, -.05, -1), .10, .054, 'hbL'), ((.310, .48, -.93), (.1, -.35, -1), .06, .042, 'hbL')):
        c.both(base, way_, (1, 0, 0), long, size, size * .56, bones=(b,), hand=-1, tag='tuft', turns=1.25)
    tail(c)
    return c


TOES = ((-.108, .078), (-.039, .135), (.039, .135), (.108, .078))


def mane(c):
    """Rows of waves around the face, then down the neck and over the shoulders: the first row looks ahead, the others to the side."""
    Q = np.array([r for r, t in zip(c.rows, c.tags) if t == 'mass'])
    def skin(p, d):
        """Out of the hood from p along d, and which way it looks there."""
        d = unit(d)
        t = 0.0
        for _ in range(60):
            t += max(.002, -float(field((np.asarray(p, float) + d * t)[None], Q)[0]) * .8) if field((np.asarray(p, float) + d * t)[None], Q)[0] < 0 else 0
        q = np.asarray(p, float) + d * t
        e = np.eye(3) * .01
        return q, unit(field(q + e, Q) - field(q - e, Q))
    # The crown around the face. Degrees from the top.
    for i, a in enumerate((0, 27, 53, 79, 104, 128, 151)):
        t = np.radians(a)
        d = np.array([np.sin(t), np.cos(t), 0])
        big = (.112, .108, .110, .116, .120, .114, .100)[i]
        p = np.array([0, 1.565, 1.005]) + d * np.array([.315, .315, 0])
        if a == 0:
            for s in (1, -1):
                c.curl(p + [s * .062, 0, 0], (s * .25, 1, 0), (0, .25, 1), .100, .098, .054, bones=('head',), hand=-s)
            continue
        c.both(p, d + [0, .10, 0], d * .50 + [0, .05, .9], .085, big, big * .55, bones=('head',), hand=-1 if i % 2 else 1)
    # Three rows behind it, each lower and further back.
    rows = (((0, 1.52, .80), (16, 44, 72, 100, 128), .132, ('head', 'neck2'), -.55),
            ((0, 1.40, .62), (20, 50, 80, 110), .142, ('neck2', 'maneL0', 'maneL1'), -.75),
            ((0, 1.26, .48), (48, 80, 112), .135, ('neck1', 'maneL1', 'maneL2'), -.80))
    for j, (o, angles, big, bones, back) in enumerate(rows):
        for i, a in enumerate(angles):
            t = np.radians(a)
            d = np.array([np.sin(t), np.cos(t), .12])
            p, n = skin(o, d)
            fall = np.array([0, -.35 - .5 * smooth(40, 110, a), back])
            size = big * (.92 if i % 2 else 1.04)
            b = bones if a > 40 else tuple(x.replace('maneL', 'maneM') for x in bones)
            c.both(p, fall, n + [.35 * np.sin(t), .1, .10], .11, size, size * .55, bones=b, hand=(1 if (i + j) % 2 else -1))
    # On the back of the neck, in the middle.
    for y, z, sz, b in ((1.98, .80, .105, ('head',)), (1.80, .55, .105, ('neck2', 'maneM0', 'maneM1')), (1.55, .38, .095, ('neck1', 'maneM1', 'maneM2'))):
        for s in (1, -1):
            p, n = skin((0, y - .3, z), (s * .10, 1, -.1))
            c.curl(p, (s * .10, -.2, -1), n + [s * .9, 0, 0], .09, sz, sz * .56, bones=b, hand=s)
    # The breast: two rows under the chin.
    for y, z, xs, sz in ((1.14, .93, (.060, .290), .100), (.965, .925, (.050, .275), .096), (.80, .850, (.045,), .076)):
        for i, x in enumerate(xs):
            c.both((x, y, z - x * .45), (.25, -1, -.10), (.35 + x, .1, 1), .06, sz, sz * .58, bones=('neck1', 'chest'), hand=1)
    # The beard: it goes with the jaw.
    c.both((.052, 1.250, 1.225), (.15, -1, .02), (.2, 0, 1), .055, .050, .034, bones=('jaw',), hand=1, tag='beard', turns=1.3)
    c.both((.135, 1.270, 1.150), (.35, -1, -.05), (.6, 0, 1), .060, .056, .036, bones=('jaw',), hand=1, tag='beard', turns=1.3)


def tail(c):
    q = curve(TAIL, 13)
    f = np.interp(np.linspace(0, 1, 13), [0, .3, 1], [.125, .092, .085])
    for i in range(12):
        c.cone(q[i], q[i + 1], f[i], f[i + 1], [f'tailM{min(4, int((i + e) / 3))}' for e in (0, 1)], .05, 'tail')
    # A fire of seven tongues; the outer ones roll up, those in the middle end in a point.
    b = ('tailM2', 'tailM3', 'tailM4')
    for y, z, w, l, s in ((1.30, -1.50, (0, .55, -1), .12, .098), (1.46, -1.55, (0, .9, -1), .15, .105)):
        c.curl((.02, y, z), w, (1, 0, 0), l, s, s * .58, bones=b, hand=1, tag='fire')
        c.curl((-.02, y, z), w, (-1, 0, 0), l, s, s * .58, bones=b, hand=-1, tag='fire')
    c.both((.055, 1.42, -1.50), (.8, 1, -.1), (.2, 0, -1), .14, .088, .050, bones=b, hand=1, tag='fire')
    c.both((.050, 1.60, -1.50), (.55, 1, 0), (.1, 0, -1), .17, .088, .050, bones=b, hand=1, tag='fire')
    for x, z, h, w in ((0, 0, .54, .092), (.075, -.02, .40, .070), (-.075, -.02, .40, .070), (0, .08, .34, .066), (0, -.10, .42, .074)):
        p = np.array([x * .6, 1.62, -1.50 + z * .6])
        m = 0 if x == 0 else np.sign(x)
        g = curve([p, p + [m * .055 + .02, h * .38, z * .4 + .02], p + [m * .035 - .025, h * .72, z * .7 - .02], p + [m * .10, h, z + .05]], 8)
        r = w * np.array([1, 1.06, 1.0, .86, .66, .44, .22, .02])
        c.locks.append((g, r, 'fire', None))
        for i in range(7):
            c.cone(g[i], g[i + 1], r[i], r[i + 1], (b[min(2, i // 2)], 'tailM4'), .02 if i == 0 else .002, 'fire')


# --- drawings on the coat ---------------------------------------------------------------------------------------------

def swirl(z, y, r, turns=1.5, start=0., hand=1, n=20):
    """A spiral on the side view."""
    a = np.linspace(0, turns * 2 * np.pi, n)
    k = r * (.16 + .84 * a / a[-1])
    a = start + a * hand
    return np.stack([z + np.cos(a) * k, y + np.sin(a) * k], 1)


def clouds(c):
    """The clouds of the old paintings: rolls of gold with a long tail, on the shoulders and the haunches."""
    k = Ink(c, 4)
    def cloud(z, y, r, tail_, hand, w):
        s = swirl(z, y, r, 1.55, np.pi * (.5 if hand > 0 else .5), hand)
        k.side(np.concatenate([s, tail_]), w, .55)
    k.both(lambda m, j: None)
    def side(pts, w, press=.5, x=.12, n=60):
        def one(m, j):
            q = np.asarray(pts, float)
            O = np.stack([q[:, 0] * 0 + x, q[:, 1], q[:, 0]], 1)
            k.throw(O * m, (O + [.3, 0, 0]) * m, w, press, n)
        k.both(one)
    # Haunch: three rolls joined by their tails.
    side(np.concatenate([swirl(-.86, .92, .115, 1.5, 0, 1), [(-.99, .84), (-.94, .74), (-.80, .70), (-.66, .76)]]), .0125)
    side(np.concatenate([swirl(-.655, 1.02, .062, 1.4, np.pi, -1), [(-.60, .95), (-.60, .86), (-.66, .80)]]), .0095)
    side(np.concatenate([swirl(-1.03, 1.02, .050, 1.3, 0, 1), [(-1.09, .98), (-1.10, .90)]]), .0085)
    # Shoulder.
    side(np.concatenate([swirl(.40, .92, .095, 1.5, 0, 1), [(.29, .84), (.34, .75), (.47, .71)]]), .0120)
    side(np.concatenate([swirl(.225, .80, .052, 1.3, np.pi, -1), [(.27, .74), (.28, .66)]]), .0090)
    # A small one on each wrist and hock.
    for line, t in ((FRONT, .60), (FRONT, .68), (HIND, .70)):
        k.ring(line, t, -100, 80, .0105, .4, .01)
    return k.done()


def marks(c):
    """Gold on the face: a line under each eye that ends in a hook, two on the bridge."""
    k = Ink(c, 8)
    k.face([(.060, 1.480, 1.33), (.120, 1.462, 1.29), (.190, 1.478, 1.22), (.235, 1.520, 1.13), (.225, 1.560, 1.10)], .0105, .45)
    k.face([(.200, 1.455, 1.20), (.245, 1.440, 1.12), (.270, 1.460, 1.05)], .0085, .4)
    k.face([(.026, 1.545, 1.32), (.030, 1.575, 1.30), (.022, 1.610, 1.28)], .0080, .5)
    return k.done()


# --- colours ----------------------------------------------------------------------------------------------------------

def rolled(c, P):
    """For what is on a lock: how far along it (0 root, 1 heart of the roll), and how close to the groove between two turns."""
    s, best, groove = np.zeros(len(P)), np.full(len(P), 9.0), np.zeros(len(P))
    for q, f, _, _ in c.locks:
        i = np.flatnonzero(((P > q.min(0) - .09) & (P < q.max(0) + .09)).all(1))
        if not len(i):
            continue
        p, n = P[i], len(q) - 1
        e, u = np.empty((n, len(i))), np.empty((n, len(i)))
        for a in range(n):
            d = q[a + 1] - q[a]
            t = np.clip(((p - q[a]) @ d) / (d @ d), 0, 1)
            e[a] = np.linalg.norm(p - q[a] - t[:, None] * d, axis=1) - (f[a] + (f[a + 1] - f[a]) * t)
            u[a] = (a + t) / n
        k = e.argmin(0)
        one = np.arange(len(i))
        first, along = e[k, one], u[k, one]
        e[np.abs(np.arange(n)[:, None] - k) < 5] = 9
        other = e.min(0)
        m = first < best[i]
        # Between two locks a thin shade, between two turns of the same roll a drawn line.
        thin = .45 * smooth(.010, .0, np.abs(first - best[i]))
        groove[i[m]] = np.maximum(smooth(.020, .002, other - first), thin)[m]
        groove[i[~m]] = np.maximum(groove[i], thin)[~m]
        best[i[m]], s[i[m]] = first[m], along[m]
    return s, groove


def tones(c, P, N, F, k):
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    lock, hair = strands(P, F, .04, .26), strands(P, F, .012, .12)
    wob = (lock - .5) * .14
    col = np.tile(k['coat'], (len(P), 1))
    col = mix(col, k['high'], smooth(.10, .95, N[:, 1] + wob * 2) * .60)
    col = mix(col, k['deep'], smooth(-.05, -.75, N[:, 1] + wob * 2) * .75)
    # Belly and inside of the legs, pale as the morning.
    col = mix(col, k['belly'], smooth(-.35, -.85, N[:, 1] + wob * 2) * smooth(.0, .05, c.near(P, 'leg', 'paw')) * smooth(.8, .6, z) * .9)
    col = mix(col, k['deep'], smooth(.52, .20, y + wob) * smooth(.03, .01, c.near(P, 'leg', 'paw')) * .55)
    col = mix(col, k['high'], smooth(.17, .06, y + wob * .4) * smooth(.04, .01, c.near(P, 'paw')) * .7)
    X = c.shrunk(P)
    fx, fy, fz = np.abs(X[:, 0]), X[:, 1], X[:, 2]
    # The face: pale lips and chin, dark hollows around the eyes.
    head = smooth(.03, .008, c.near(P, 'head', 'muzzle', 'jaw', 'brow', 'bridge')) * smooth(.95, 1.03, fz)
    col = mix(col, k['high'], head * .45)
    lip = head * smooth(.034, .014, c.near(P, 'muzzle', 'jaw') + wob * .12) * smooth(1.475, 1.43, fy + wob * .25)
    col = mix(col, k['belly'], lip * .92)
    eye = ((fx - .130) / .098) ** 2 + ((fy - 1.532) / .064) ** 2
    col = mix(col, k['deep'] * .72, head * smooth(1.35, .65, eye) * (fz > 1.08))
    # Locks: dark at the root and in the grooves, light on the back, lightest in the heart of the roll.
    near = c.near(P, *CURLS)
    curly = smooth(.010, .002, near)
    i = np.flatnonzero(curly > 0)
    if len(i):
        s, groove = rolled(c, P[i])
        a = np.interp(s, [0, .20, .50, 1], [.08, .36, .66, 1.0]) + (hair[i] - .5) * .34 + (lock[i] - .5) * .22 - groove * .55
        ramp = np.stack([np.interp(a, [0, .33, .66, 1.0], np.array([k['root'], k['mane'], k['tip'], k['foam']])[:, j]) for j in range(3)], 1)
        col[i] = mix(col[i], ramp * (1 - .22 * groove)[:, None], curly[i])
    mass = smooth(.012, .0, c.near(P, 'mass')) * (1 - curly) * smooth(.0, .012, c.near(P, *FACE))
    col = mix(col, k['root'], mass)
    fl = smooth(.006, .0, c.near(P, 'flame')) * smooth(1.60, 1.64, fy)
    col = mix(col, mix(np.tile(k['gold2'], (len(P), 1)), k['gold'], smooth(1.64, 1.80, fy + wob * .4)), fl)
    # The fire of the tail burns lighter towards the top.
    fire = smooth(.010, .0, c.near(P, 'fire')) * (z < -1.2)
    up_ = smooth(1.55, 2.10, y + wob * 1.2)
    col = mix(col, k['foam'], fire * up_ * .75)
    ear = smooth(.010, .002, c.near(P, 'ear')) * smooth(.24, .27, fx)
    col = mix(col, k['coat'], ear)
    col = mix(col, mix(k['belly'], rgb('#f2a0b4'), .55), ear * smooth(.2, .6, N[:, 2]) * smooth(.004, .016, c.near(P, 'ear') + .018) * .85)
    # Clouds of gold.
    open_ = smooth(.0, .012, near) * (1 - mass)
    ink = c.ink.at(P) + (hair - .5) * .003
    col = mix(col, k['root'], smooth(.014, .003, ink) * open_ * .55)
    col = mix(col, k['gold'], smooth(.0028, -.0028, ink) * open_)
    m = c.marks.at(P)
    col = mix(col, k['gold'], smooth(.003, -.003, m) * head)
    # Nose, lips, mouth.
    nose = smooth(.007, .001, c.near(P, 'nose')) * smooth(1.440, 1.450, fy)
    col = mix(col, k['nose'], nose)
    col = mix(col, k['deep'] * .4, smooth(1.3, .8, ((fx - .050) / .019) ** 2 + ((fy - 1.462) / .014) ** 2) * (fz > 1.38))
    d = np.abs(fy - lips(X))
    inside = smooth(.06, .05, np.minimum(c.near(P, 'jaw'), c.near(P, 'muzzle')))
    mouth = (fz > 1.05) * (fx < .205) * (fy > 1.22) * inside
    col = mix(col, k['deep'] * .4, mouth * smooth(.014, .008, d))
    far_in = mouth * (d < .018) * smooth(.18, .14, fx) * smooth(-.020, -.032, np.minimum(c.near(P, 'jaw'), c.near(P, 'muzzle')))
    col = mix(col, mix(rgb('#5a1020'), rgb('#d85a66'), (fy < lips(X)) * smooth(.085, .06, fx)), far_in)
    col = mix(col, k['deep'] * .5, smooth(.010, .006, fx) * (fy > 1.34) * (fy < 1.445) * (fz > 1.36))
    return col * (.93 + .11 * hair + .09 * (lock - .5))[:, None]


DAY = dict(coat=rgb('#2a55c4'), high=rgb('#4f86ea'), deep=rgb('#173188'), belly=rgb('#d6e8ff'), root=rgb('#173a9c'), mane=rgb('#2c78e4'), tip=rgb('#5cc0f8'), foam=rgb('#e0f8ff'),
           gold=rgb('#ffc53d'), gold2=rgb('#e07f1c'), nose=rgb('#1a2860'))
NIGHT = dict(coat=rgb('#1c2f7e'), high=rgb('#3a58c0'), deep=rgb('#0f1a4e'), belly=rgb('#8fb4f4'), root=rgb('#0b1b5c'), mane=rgb('#0f62d8'), tip=rgb('#2cc4ff'), foam=rgb('#f2feff'),
             gold=rgb('#ffe27a'), gold2=rgb('#ffa92e'), nose=rgb('#0c1230'))


def paint(c, P, N, F):
    return tones(c, P, N, F, DAY)


def paint_last(c, P, N, F):
    """The last stage: a coat of night, and the mane the only light in it."""
    return tones(c, P, N, F, NIGHT)


def relief(c, P, N, F):
    bare = smooth(.0, .03, c.near(P, 'nose')) * (.40 + .60 * smooth(.02, .08, c.near(P, 'muzzle', 'jaw', 'paw')))
    return ((strands(P, F, .015, .14) - .5) * .006 + (strands(P, F, .040, .28) - .5) * .011) * bare


def clump(c, V, N):
    F = c.flow(V, N)
    return (strands(V, F, .05, .26) - .5) * .004 * smooth(.0, .03, c.near(V, 'nose', *CURLS))


def glow(c, P, N, F):
    """Gold a little, and the ends of the locks as if there were light in them."""
    near = c.near(P, *CURLS)
    out = (smooth(.0028, -.0028, c.ink.at(P)) * smooth(.0, .012, near))[:, None] * rgb('#ffb62e') * .42
    i = np.flatnonzero(near < .008)
    s, groove = rolled(c, P[i])
    out[i] = np.maximum(out[i], (smooth(.55, 1.0, s) * (1 - groove) * .30)[:, None] * rgb('#48b8ff'))
    fire = smooth(.010, .0, c.near(P, 'fire')) * (P[:, 2] < -1.2) * smooth(1.6, 2.1, P[:, 1])
    return np.maximum(out, fire[:, None] * rgb('#48b8ff') * .42)


# --- what is fixed on it ----------------------------------------------------------------------------------------------

def solid(c):
    """Fangs, claws, and the jewel of the forehead in its ring of gold."""
    for bone, name, x, z, tip in (('head', 'fangs', .100, 1.372, -.100), ('jaw', 'fangs_low', .078, 1.315, .066)):
        parts = []
        for s in (1, -1):
            p = np.array([s * x, float(lips(np.array([[x, 0, z]]))[0]) - np.sign(tip) * .02, z])
            line = curve([p, p + [s * .004, tip * .55, .010], p + [s * .006, tip * 1.2, -.004]], 6)
            parts.append(tube(up(c, line), np.array([.024, .0235, .020, .015, .008, .001]) * c.grown[2], 8))
        c.add(name, *merge(*parts), 'fang', bones=bone)
    for z, b in ((.50, 'fd'), (-.935, 'hd')):
        w = 1.08 if b == 'fd' else 1
        for s, k in ((1, 'L'), (-1, 'R')):
            parts = []
            for dx, dz in TOES:
                p = np.array([s * (.255 + dx * w), .082, z + dz + .070])
                parts.append(tube(np.array([p, p + [0, .002, .026], p + [0, -.022, .052], p + [0, -.062, .058]]), [.024, .023, .016, .002], 6))
            c.add('claws' + b + k, *merge(*parts), 'claw', bones=b + k)
    o = up(c, [0, 1.60, 1.10])
    p = c.on_body([o], [up(c, [0, 1.700, 1.25]) - o], .004)[0]
    n = unit(c.normals(p[None])[0] * .5 + [0, .35, 1])
    r = np.array([1., 0, 0])
    u = np.cross(n, r)
    M = np.stack([r, u, n], 1)
    V, T = sphere((0, 0, 0), (.036, .046, .026), 12, 16)
    c.add('jewel', V @ M.T + p, T, 'gem', bones='head')
    a = np.linspace(0, 2 * np.pi, 21)
    ring = np.stack([np.cos(a) * .041, np.sin(a) * .052, a * 0], 1) @ M.T + p
    c.add('ring', *tube(ring, .0095, 7, False), 'gold', bones='head')


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'out'
    fast = 'fast' in sys.argv
    # Hundreds of shapes: the distance that skips the far ones, written for the snow lion. Its loupe on the face stays with it.
    plain = sculpt.fast_simplification
    import lion
    sculpt.fast_simplification, sculpt.field = plain, lion.field
    c = build()
    c.ink, c.marks = clouds(c), marks(c)
    print(len(c.rows), 'shapes')
    c.mesh(.016 if fast else .0115, 16000 if fast else 21000, clump, keep=jaw_weights(c))
    shut(c)
    detail(c)
    c.bake(paint, relief, 768 if fast else 1024, glow, looks=dict(last=paint_last))
    for s, k in ((1, 'L'), (-1, 'R')):
        tack.eye(c, k, up(c, (s * .128, 1.530, 1.178)), EYE, (s * .30, -.02, .95), 'eye' + k, 'lid' + k, iris='#ffb000', low='#fff08a', slit=False, lid='#16307c', lash='#0a1234', roll=16, droop=44, under=40)
    c.skin = np.pad(c.skin, ((0, 0), (0, len(c.bones) - c.skin.shape[1])))
    solid(c)
    info = tack.saddle(c, .10, -.55, .98, seat_z=-.20, bones=('hips', 'spine', 'chest'), outside=('ruff', 'leg', 'tuft', 'mane', 'mass'))
    lean = c.rows
    c.rows = [q.copy() for q in lean]
    for q, t in zip(c.rows, c.tags):  # the cord goes over the mane, not in and out of every lock
        if t in ('mass', 'ruff'):
            q[4:7] += .105
    tack.bells(c, (0, 1.16, .66), (0, .70, .62), ('neck1', 'neck2', 'chest'), radius=.058, width=.065, outside=(*CURLS, 'jaw'))
    c.rows = lean
    tack.banner(c, (0, 1.18, -.66), 'hips')
    print('seat', info)
    c.save(f'{out}/lion_azure.glb', {
        'body': dict(roughness=.72), 'eye': dict(roughness=.12), 'lid': dict(roughness=.7), 'tack': dict(roughness=.55), 'flag': dict(roughness=.8, double=True),
        'fang': dict(color='#fff6e4', roughness=.35), 'claw': dict(color='#f3c04a', roughness=.3), 'gem': dict(color='#ff4a3a', roughness=.08, glow='#5a0a08'), 'gold': dict(color='#ffc53d', roughness=.3)})

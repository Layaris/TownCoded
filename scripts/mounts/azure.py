"""
The blue lion: a real, great lion with a coat of steel blue. Its mane is a wave of long hair, light as ice around the face and
dark as the deep sea on the chest, blown back by a wind of its own; a diadem of golden flames with a ruby, cuffs of gold on
the forearms, eyes of amber. The bones, the fur and the locks are made with the tools of the snow lion (`lion.py`), which stays as it is.
"""
import sys
import numpy as np
import lion as L
from lion import FACE, HAIR, REAR, SIZE, TOES, h, local, noise, strands
from sculpt import *
import tack


# --- the shape --------------------------------------------------------------------------------------------------------

def ways(P):
    """The hair of the mane, blown back by the wind: up and back over the crown, back along the neck, down on the chest."""
    P = np.asarray(P, float)
    x, y, z = P.T
    o = x * 0
    top = np.stack([x * .9, o + .42, o - 1.0], 1)
    side = np.stack([.24 * np.sign(x) * np.minimum(1, abs(x) / .15), o - .42 - .34 * smooth(1.9, 1.3, y), o - .95], 1)
    low = np.stack([x * .5, o - 1.0, .06 - .62 * smooth(.85, .40, z)], 1)
    a = smooth(1.86, 2.10, y)[:, None]
    b = (smooth(1.60, 1.20, y) * smooth(.40, .88, z))[:, None]
    d = side * (1 - a) + top * a
    rim = np.stack([x, y - 1.84, o], 1)
    rim = rim / np.maximum(.05, np.linalg.norm(rim, axis=1))[:, None] * .74
    rim = rim + np.stack([o, -.02 - .62 * np.minimum(1, abs(x) / .30) * smooth(2.10, 1.90, y), o - .80], 1)
    f = smooth(.94, 1.10, z)[:, None]
    d = d * (1 - f) + rim * f
    d = unit(d * (1 - b) + low * b)
    # Long slow waves, all in step: hair that moves together.
    s = np.sin(y * 7.5 - z * 6.0 + np.abs(x) * 3.0)
    wave = np.stack([noise(P + k, 2.2) - .5 for k in (0, 11.3, 23.1)], 1)
    return unit(d + wave * .95 + np.stack([.16 * s * np.sign(x), .20 * s, o], 1))


plain_locks = L.locks


def locks(c):
    """First the muscles under the skin, then the locks: longer and finer than on the snow lion, and a crest."""
    body = dict(mirror=True)
    c.cone((.27, 1.24, .20), (.34, .94, .38), .085, .115, ('chest', 'faL'), .05, 'body', **body)  # shoulder
    c.cone((.31, 1.00, .12), (.345, .76, .18), .085, .070, 'faL', .05, 'leg', **body)  # back of the arm
    c.cone((.345, .64, .335), (.335, .46, .345), .062, .044, 'fbL', .04, 'leg', **body)
    c.cone((.27, 1.22, -.60 - REAR), (.40, .93, -.42 - REAR), .085, .080, 'haL', .05, 'leg', **body)  # haunch
    c.cone((.36, 1.02, -.72 - REAR), (.375, .74, -.56 - REAR), .080, .060, 'haL', .05, 'leg', **body)
    c.cone((.345, .60, -.50 - REAR), (.325, .47, -.66 - REAR), .062, .042, 'hbL', .04, 'leg', **body)
    comb = c.comb
    def longer(p, way, length, width, lift, on, *a, **o):
        x, y, z = p
        crest = smooth(1.98, 2.16, y) * smooth(.26, .10, abs(x))
        back = smooth(1.02, .80, z) * smooth(1.2, 1.4, y)
        comb(p, way, length * (1.14 + .16 * back + .16 * crest), width * .86, lift + .05 * back + .13 * crest, on, *a, **o)
    c.comb = longer
    plain_locks(c)
    # The crest: rows of long locks over the crown, that stand in the wind like a flame.
    for z, l, n in ((1.10, .30, 5), (1.02, .38, 6), (.92, .44, 6), (.80, .46, 5)):
        for i in range(n):
            t = np.radians((i / (n - 1) * 2 - 1) * 30 + c.rng.normal(0, 3))
            p = c.on_body([[0, 1.84, z]], [[np.sin(t), np.cos(t), .10]], outside=('ear',))[0]
            if c.near(p[None], *FACE)[0] < .010:
                continue
            comb(p, L.way, l * c.rng.uniform(.9, 1.2), c.rng.uniform(.085, .125), c.rng.uniform(.18, .34), HAIR, sway=.15, twist=c.rng.normal(0, .15), ridge=.16, full=.3, root=.6)
    # Short fur at the temples and the cheeks, where the face goes into the mane.
    for s in (1, -1):
        for y, z, l in ((.170, .130, .20), (.135, .120, .22), (.100, .135, .22), (.065, .120, .22), (.030, .125, .22), (-.005, .115, .22), (-.040, .120, .22), (-.075, .125, .22), (-.110, .120, .22),
                        (.150, .070, .26), (.115, .060, .26), (.080, .070, .26), (.045, .060, .26), (.010, .065, .26), (-.03, .060, .26)):
            p = c.on_body([h(0, y, z + c.rng.normal(0, .006))], [[s, 0, 0]], outside=('ear', *HAIR))[0]
            comb(p, lambda q: np.array([s * .42, .55 * (q[1] - 1.90) - .12, -1.]), l * c.rng.uniform(.85, 1.2), c.rng.uniform(.075, .105), .16, (*FACE, *HAIR), sway=.12, twist=c.rng.normal(0, .12), ridge=.14, full=.35, root=.7)
    # A tail that ends in a flame.
    d0 = unit(c.tail[-1] - c.tail[-2])
    for i in range(34):
        a = i * 2.4
        out = unit(np.cross(d0, [1, 0, 0])) * np.cos(a) + np.array([1, 0, 0]) * np.sin(a)
        s = np.linspace(0, 1, L.ROWS)[:, None]
        long = c.rng.uniform(.34, .56) * (.75 + .4 * i / 34)
        path = c.tail[-1] - d0 * (.30 - .011 * i) + out * .020 + d0 * long * s + out * (.105 * np.sin(s * 2.7) * (1 - .45 * i / 34)) + [0, .10, 0] * s ** 2
        c.blade(path, np.tile(np.cross(d0, out), (L.ROWS, 1)), c.rng.uniform(.075, .11), 'tail', ridge=.3)
    # Fur behind the forearms and the hocks.
    for s in (1, -1):
        for i in range(6):
            for x, y, z, l in ((.29, .60, .20, .15), (.295, .52, -.70 - REAR, .15)):
                p = np.array([s * (x + .022 * (i % 3 - 1)), y - i * .040, z - .004 * i])
                comb(p, lambda q: np.array([s * .10, -.8, -.7]), l * c.rng.uniform(.8, 1.2), .058, .24, ('leg',), 'elbow', sway=.2)


L.ways, L.locks = ways, locks


# --- colours ----------------------------------------------------------------------------------------------------------

def ramp(k, v):
    k = np.array(k)
    return np.stack([np.interp(v, [.02, .28, .52, .76, 1.0], k[:, j]) for j in range(3)], 1)


def depth(P):
    """How far from the face: 0 the ice around it, 1 the deep sea on the chest and the shoulders."""
    d = np.linalg.norm((P - [0, 1.90, 1.12]) * [.9, 1.0, .85], axis=1)
    return smooth(.30, .98, d + (noise(P, 4.0) - .5) * .16)


def mane_colour(k, P, v):
    v = v + (noise(P, 5.0) - .5) * .26
    d = depth(P)
    near, mid, far = ramp(k['ice'], v), ramp(k['wave'], v), ramp(k['sea'], v)
    return mix(mix(near, mid, smooth(.0, .5, d)), far, smooth(.5, 1.0, d))


def tail_colour(k, s, f):
    """From the blue of the coat to the light of the tip."""
    return ramp(k['wave'], np.clip(s * .95 + (f - .5) * .5, 0, 1))


def ghost(P, rough):
    """Stripes that are only a darker blue, on the flanks and the legs: seen when the light falls on them."""
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    bend = z * 15 + 2.2 * np.sin(y * 5.5) + (noise(P, 3.2) - .5) * 5
    bars = smooth(.45, .95, np.sin(bend) + (rough - .5) * .5)
    legs = smooth(.45, .95, np.sin(y * 34 + z * 7 + (noise(P, 5.0) - .5) * 5) + (rough - .5) * .5)
    up = smooth(.86, .68, y)
    return np.maximum(bars * smooth(.78, 1.05, y) * smooth(.04, .16, x), legs * up * smooth(.20, .34, y))


def tones(c, P, N, F, st, k):
    if st is not None:
        col = L.hair_tones(c, P, F, st, k, np.zeros(len(P)))
        # Behind the legs the tufts are of the colour of the leg.
        elbow = np.array([b['kind'] == 'elbow' for b in c.blades])[np.clip(np.round(st[:, 2]), 0, len(c.blades) - 1).astype(int)][:, None]
        chin = np.array([b['kind'] == 'chin' for b in c.blades])[np.clip(np.round(st[:, 2]), 0, len(c.blades) - 1).astype(int)][:, None]
        col = np.where(chin, mix(np.tile(k['white'], (len(P), 1)), k['pale'], smooth(.4, 1, st[:, 0]) * .7) * (.72 + .5 * strands(P, F, .007, .14))[:, None], col)
        tail = np.array([b['kind'] == 'tail' for b in c.blades])[np.clip(np.round(st[:, 2]), 0, len(c.blades) - 1).astype(int)][:, None]
        col = np.where(tail, tail_colour(k, st[:, 0], strands(P, F, .008, .16)), col)
        return np.where(elbow, mix(np.tile(k['shade'], (len(P), 1)), k['coat'], st[:, 0]) * (.75 + .5 * strands(P, F, .008, .12))[:, None], col)
    X = local(P)
    x, y, z = np.abs(X[:, 0]), X[:, 1], X[:, 2]
    lock, hair, short = strands(P, F, .05, .45), strands(P, F, .009, .20), strands(P, F, .017, .26)
    wob = lock - .5
    fur = 1 - .15 * smooth(.04, .01, c.near(P, *FACE))
    col = np.tile(k['coat'], (len(P), 1))
    col = mix(col, k['back'], smooth(1.12, 1.42, P[:, 1] + wob * .16) * smooth(.4, .9, N[:, 1] + wob * .5) * .75)
    col = mix(col, k['high'], smooth(.15, .8, N[:, 1] * .45 + np.abs(N[:, 0]) * .55 + wob * .4) * smooth(1.30, 1.05, P[:, 1]) * .45)
    # Pale under the belly and inside the legs.
    col = mix(col, k['pale'], smooth(-.30, -.85, N[:, 1] + wob * .5) * smooth(.62, .76, P[:, 1]) * .75)
    col = mix(col, k['pale'], smooth(.20, .10, np.abs(P[:, 0]) + wob * .06) * smooth(.95, .75, P[:, 1]) * smooth(.04, .01, c.near(P, 'leg')) * .5)
    # Dark legs, and paws light as foam.
    leg = smooth(.05, .02, c.near(P, 'leg', 'paw'))
    col = mix(col, k['shade'], leg * smooth(.62, .28, P[:, 1] + wob * .22) * .70)
    col = mix(col, k['pale'], smooth(.05, .01, c.near(P, 'paw')) * smooth(.20, .07, P[:, 1] + wob * .10) * .55)
    col = mix(col, k['shade'], ghost(P, short) * .45)
    # Fur, stroke by stroke.
    col = mix(col, k['shade'], smooth(.46, .20, short) * .40 * fur)
    col = mix(col, k['shade'] * .85, smooth(.38, .14, hair) * .28 * fur)
    col = mix(col, k['high'], smooth(.58, .84, short * .5 + hair * .5) * .55 * fur)
    fold = smooth(.92, .45, c.crease(P))
    under = smooth(.10, .0, np.abs(P[:, 1] - .72) - .12) * smooth(.27, .12, np.abs(P[:, 0]))
    rear = smooth(.07, .0, np.abs(P[:, 2] - np.where(P[:, 2] > -.1, .235, -.80 - REAR))) * smooth(.95, .75, P[:, 1]) * smooth(.12, .25, P[:, 1])
    col = mix(col, k['shade'] * (.62 + .34 * short)[:, None], np.clip(fold * .6 + under * .45 + rear * .4, 0, .8) * fur)
    col = mix(col, k['shade'] * .6, smooth(.03, .0, c.near(P, 'paw')) * smooth(.62, .25, c.crease(P)) * .8)
    # The face: dark along the bridge and around the eyes, white on the lips, the chin and over the eyes, as on the great cats.
    face = smooth(.04, .01, c.near(P, *FACE)) * smooth(-.02, .10, z)
    f = lambda a, b, r, q: smooth(1.25, .55, np.hypot((x - a) / r, (y - b) / q) + (short - .5) * .5)
    col = mix(col, k['high'], face * .55)
    col = mix(col, L.fur_of_mane(c, P, F, k), face * smooth(.150, .205, y + wob * .03))
    col = mix(col, k['back'], face * smooth(.046, .020, x + wob * .02) * smooth(-.03, .03, y) * smooth(.21, .14, y) * .70)
    col = mix(col, k['pale'], face * f(.088, .148, .046, .020) * (z > .12) * .85)
    col = mix(col, k['pale'], face * f(.112, .022, .062, .034) * (z > .12) * .80)
    col = mix(col, k['white'], face * smooth(-.015, -.085, y + wob * .05 + (short - .5) * .03) * smooth(.17, .33, z + (short - .5) * .05) * .90)
    col = mix(col, k['white'], face * smooth(-.165, -.185, y) * .9)
    col = mix(col, k['shade'], face * smooth(.125, .175, x) * smooth(.26, .14, z) * .25)
    # The dark line that goes from the corner of the eye down to the lip, and one back to the temple.
    q = np.stack([x, y], 1)
    for line, r in ((((.064, .070), (.052, .046), (.050, .022)), .0065, ), (((.134, .098), (.152, .104), (.168, .102)), .0070)):
        col = mix(col, k['ink'], L.stroke(q, line, r, .5, .006) * face * (z > .08) * .7)
    # Towards the ears the face becomes mane, hair by hair.
    col = mix(col, L.fur_of_mane(c, P, F, k), smooth(.04, .01, c.near(P, *FACE)) * smooth(.170, .105, z + (short - .5) * .05))
    ear = smooth(.02, .004, c.near(P, 'ear')) * smooth(.06, .10, y)
    col = mix(col, L.fur_of_mane(c, P, F, k), ear * .8)
    col = mix(col, k['shade'] * .6, ear * smooth(.0, .02, c.near(P, 'ear') + .028) * smooth(.15, .6, N[:, 2]) * .55)
    mass = smooth(-.005, .02, c.near(P, 'body', 'leg', *FACE) - c.near(P, *HAIR))
    col = mix(col, L.fur_of_mane(c, P, F, k), mass)
    col = mix(col, k['wave'][1], smooth(.02, .0, c.near(P, 'tail')) * smooth(-1.55 - REAR, -1.73 - REAR, P[:, 2]))
    for wx, wy in ((.060, -.062), (.092, -.076), (.074, -.096), (.112, -.058), (.122, -.090)):
        col = mix(col, k['shade'], smooth(.0046, .0015, np.hypot((x - wx) * .7, y - wy)) * (z > .32) * .8)
    nose = smooth(.007, .001, c.near(P, 'nose')) * (z > .43)
    col = mix(col, k['nose'] * (1 - .35 * smooth(-.025, -.055, y))[:, None], nose)
    slit = field(P, np.array([r * np.where(np.arange(W) == 10, 0, 1) for r, g in zip(c.rows, c.tags) if g == 'slit']))
    col = mix(col, k['ink'], smooth(.0070, .0012, slit))
    eye = np.hypot((x - .099) / .046, (y - .084 - .10 * (x - .099)) / .032) + 9 * (z < .1)
    col = mix(col, k['ink'], smooth(.96, .76, eye) * .92)
    return col * (.94 + .09 * hair + .05 * wob)[:, None]


C5 = lambda s: [rgb(x) for x in s.split()]
DAY = dict(coat=rgb('#3560ae'), back=rgb('#1d3c86'), high=rgb('#5f92dc'), shade=rgb('#1b3474'), pale=rgb('#a9c8ee'), white=rgb('#e8f2ff'), ink=rgb('#0b1330'), nose=rgb('#26304f'), sign=rgb('#6fc4f6'),
           ice=C5('#2a66b8 #4f98de #86c6f6 #bfe6ff #f4fcff'), wave=C5('#123a8e #1f5cc0 #3486e2 #67b6f8 #c4ecff'), sea=C5('#081542 #102a6e #1b429c #2f66cc #6da6f0'))
NIGHT = dict(coat=rgb('#1c2c62'), back=rgb('#0c1538'), high=rgb('#3d5cae'), shade=rgb('#0c1536'), pale=rgb('#7f9fdc'), white=rgb('#c9dcfa'), ink=rgb('#04060f'), nose=rgb('#10152b'), sign=rgb('#7ff0ff'),
             ice=C5('#1a78c8 #3cbcf0 #86e8ff #c8f8ff #ffffff'), wave=C5('#0a2a78 #0f56c4 #1e96ee #4fd2ff #d2faff'), sea=C5('#040a26 #0a1c56 #123a98 #1c68dc #5cc0ff'))


def paint(c, P, N, F, st=None):
    return tones(c, P, N, F, st, DAY)


def paint_last(c, P, N, F, st=None):
    """The last stage: a coat of night, and the mane alight."""
    return tones(c, P, N, F, st, NIGHT)


def glow(c, P, N, F, st=None):
    """The tips of the hair and the tail keep a little light."""
    if st is None:
        return np.zeros((len(P), 3))
    kinds = np.array([b['kind'] for b in c.blades])[np.clip(np.round(st[:, 2]), 0, len(c.blades) - 1).astype(int)]
    f = strands(P, F, .010, .14)
    v = np.where(kinds == 'tail', smooth(.2, .9, st[:, 0]), (kinds == 'mane') * smooth(.55, 1.0, st[:, 0]) * (1 - .6 * depth(P))) * smooth(.3, .7, f)
    return v[:, None] * rgb('#2f9cf0') * .34


# --- what is fixed on it ----------------------------------------------------------------------------------------------

GOLD, DARK, LIGHT = rgb('#e2a937'), rgb('#8f5c17'), rgb('#ffdf8c')
JEWEL = (0, .168, .222)


def solid(c):
    """Claws, fangs, the mouth, the diadem and the cuffs."""
    V, T, C, W_ = [], [], [], []
    def put(vt, color, weights):
        v, t = vt
        T.append(np.asarray(t) + sum(map(len, V))); V.append(v)
        C.append(color if np.ndim(color) == 2 else np.tile(color, (len(v), 1)))
        W_.append(np.broadcast_to(weights, (len(v), len(c.bones))))
    def only(b):
        w = np.zeros(len(c.bones)); w[c.bones.index(b)] = 1
        return w
    def gilt(v, mid):
        """Gold with the light from above painted in."""
        a = smooth(-.012, .016, v[:, 1] - mid)
        return mix(mix(np.tile(DARK, (len(v), 1)), GOLD, smooth(0, .5, a)), LIGHT, smooth(.55, 1, a) * .8)
    skin = np.array([r for r, t in zip(c.rows, c.tags) if t in (*FACE, *HAIR) and r[10] == JOIN])
    def out(p):
        p = np.atleast_2d(p)
        return unit(np.stack([field(p + d, skin) - field(p - d, skin) for d in np.eye(3) * .008], 1))
    for s, side in ((1, 'L'), (-1, 'R')):
        m = np.array([s, 1, 1])
        for z, b in ((.40, 'fd'), (-.64 - REAR, 'hd')):
            for dx, dz, r in TOES:
                p = np.array([.295 + dx, r + .012, z + dz + r * .80])
                q = np.array([p + [0, .006, -.012], p + [dx * .06, .004, .034], p + [dx * .12, -.030, .064], p + [dx * .12, -.072, .072]]) * m
                v, t = tube(q, [.026, .025, .017, .002], 6)
                a = np.clip(np.linalg.norm(v - q[0], axis=1) / .11, 0, 1)
                put((v, t), mix(np.tile(rgb('#4a5676'), (len(v), 1)), rgb('#10131f'), smooth(0, .6, a)), only(b + side))
        q = curve(np.array([h(*p) for p in L.FANG]), 8) * m
        v, t = tube(q, np.interp(np.linspace(0, 1, 8), [0, .2, .7, 1], [.0165, .0170, .0112, .0012]) * SIZE, 9)
        a = np.clip((q[0, 1] - v[:, 1]) / (q[0, 1] - q[-1, 1]), 0, 1)
        put((v, t), np.stack([np.interp(a, [0, .2, 1], [x, y, z]) for x, y, z in zip(rgb('#c9ad7c'), rgb('#f0e6cc'), rgb('#ffffff'))], 1), only('head'))
        v, t = tube(np.array([h(s * .046, -.190, .400), h(s * .049, -.158, .410), h(s * .050, -.134, .404)]), np.array([.014, .011, .0015]) * SIZE, 6)
        put((v, t), rgb('#efe4c8'), only('jaw'))
        # The diadem: a double band from the jewel over the brow to the temple, and flames that rise from it.
        for pts, r in (([(.018, .160, .228), (.050, .152, .232), (.094, .166, .215), (.138, .158, .185), (.176, .128, .140)], .0074),
                       ([(.014, .186, .205), (.050, .176, .212), (.094, .187, .195), (.134, .180, .165), (.176, .128, .140)], .0044)):
            p = L.wire(c, pts, .004) * m
            v, t = tube(p, r * SIZE * np.interp(np.linspace(0, 1, len(p)), [0, .7, 1], [1.1, 1, .5]), 6)
            put((v, t), gilt(v, np.repeat(np.r_[p[:1], p, p[-1:]][:, 1], 6)), only('head'))
        for a, tall, wide, bend in (((.040, .166, .222), .072, .0125, .010), ((.072, .172, .212), .094, .0145, .024), ((.106, .174, .198), .080, .0135, .036), ((.138, .166, .175), .058, .0115, .040)):
            root = L.wire(c, [a, (a[0] + .001, a[1] + .002, a[2])], .002)[0]
            n = out(root)[0]
            up = unit(np.array([.10, 1, -.35]) - n * (np.array([.10, 1, -.35]) @ n) * .8)
            q = curve(np.array([root - up * .012 * SIZE, root + up * tall * .35 * SIZE + n * .018, root + (up * tall * .75 + np.array([bend, 0, 0]) * .4) * SIZE + n * .030, root + (up * tall + np.array([bend, 0, 0])) * SIZE + n * .022]), 8) * m
            v, t = tube(q, wide * SIZE * np.array([.7, 1.0, 1.05, .95, .75, .52, .28, .03]), 7)
            g = np.clip((v - q[0]) @ unit(q[-1] - q[0]) / np.linalg.norm(q[-1] - q[0]), 0, 1)
            put((v, t), mix(mix(np.tile(DARK, (len(v), 1)), GOLD, smooth(0, .3, g)), LIGHT, smooth(.4, 1, g)), only('head'))
        # Cuffs on the forearms: a broad band between two cords, and a point of flame in front.
        def ring(ys, lifts, turn=36):
            a = np.linspace(0, 2 * np.pi, turn + 1)
            rows = []
            for y0, l in zip(ys, lifts):
                peak = np.exp(-(np.angle(np.exp(1j * (a - np.pi / 2))) / .42) ** 2)
                yy = y0[0] + (y0[1] - y0[0]) * peak
                O = np.stack([a * 0 + .287, yy, a * 0 + np.interp(yy, [.33, .68], [.325, .245])], 1)
                rows.append(c.on_body(O, np.stack([np.cos(a), a * 0, np.sin(a)], 1), l, outside=('ruff', 'mass')))
            return np.array(rows) * m
        # Blue enamel between two cords of gold, and a wave of gold that runs on it.
        G = ring([(.365, .345), (.365, .345), (.422, .460), (.480, .575), (.480, .575)], [-.01, .018, .020, .018, -.01], 48)
        v, t = grid(G)
        w = only('fb' + side)
        put((v, t), rgb('#12307c'), w)
        put((v, t[:, ::-1]), rgb('#12307c'), w)
        a = np.linspace(0, 2 * np.pi, 73)
        low, high = ring([(.365, .345)], [.030], 72)[0], ring([(.480, .575)], [.030], 72)[0]
        q = low + (high - low) * (.5 + .30 * np.sin(a * 9))[:, None]
        v, t = tube(q, [.0085] * len(q), 5, False)
        put((v, t), gilt(v, np.repeat(q[:, 1], 5)), w)
        for e in ((.365, .345), (.480, .575)):
            p = ring([e], [.020])[0]
            v, t = tube(p, [.0155] * len(p), 6, False)
            put((v, t), gilt(v, np.repeat(p[:, 1], 6)), w)
    v, t = tube(curve(np.array([h(0, -.158, .20), h(0, -.148, .28), h(0, -.152, .34), h(0, -.160, .375)]), 7), np.array([.034, .040, .043, .042, .038, .028, .008]) * SIZE, 8)
    v[:, 1] = h(0, -.152, 0)[1] + (v[:, 1] - h(0, -.152, 0)[1]) * .45 - .010 * np.exp(-(v[:, 0] / .012) ** 2)
    put((v, t), rgb('#a8505e'), only('jaw'))
    # The jewel, in a ring of gold, with one tall flame over it.
    p = L.wire(c, [JEWEL, (0, .169, .222)], .010)[0]
    p[0] = 0
    n = out(p)[0]; n[0] = 0; n = unit(n)
    r = np.array([1., 0, 0])
    M = np.stack([r, np.cross(n, r), n], 1)
    q = curve(np.array([p, p + M @ [0, .08, .012], p + M @ [0, .155, .010]]), 7)
    v, t = tube(q, np.array([.026, .029, .026, .020, .013, .006, .001]), 7)
    put((v, t), mix(np.tile(GOLD, (len(v), 1)), LIGHT, smooth(.05, .16, np.linalg.norm(v - p, axis=1))), only('head'))
    a = np.linspace(0, 2 * np.pi, 21)
    ring_ = np.stack([np.cos(a) * .035, np.sin(a) * .047, a * 0 + .004], 1) @ M.T + p
    v, t = tube(ring_, [.0105] * 21, 6, False)
    put((v, t), gilt(v, np.repeat(ring_[:, 1], 6)), only('head'))
    V, T, C, W_ = map(np.concatenate, (V, T, C, W_))
    c.add('claws', V, T, 'claw', skin=W_, color=C)
    V, T = sphere((0, 0, 0), (.032, .044, .024), 12, 16)
    c.add('jewel', V @ M.T + p, T, 'gem', bones='head')


def iris(n):
    """Amber, with a small round pupil: the eye of a lion."""
    m = n * 3
    y, x = np.mgrid[0:m, 0:m]
    x, y = (x + .5) / m * 2 - 1, 1 - (y + .5) / m * 2
    d, a = np.hypot(x, y), np.arctan2(y, x)
    soft = lambda e, w=.02: smooth(w, -w, e)
    im = np.tile(rgb('#c9b48c'), (m, m, 1))
    rays = .5 + .5 * np.sin(a * 27 + 2 * np.sin(a * 6))
    col = mix(np.tile(rgb('#ffc640'), (m, m, 1)), rgb('#d9760e'), smooth(.25, .68, d) * (.6 + .4 * rays))
    col = mix(col, rgb('#fff0a0'), smooth(-.05, -.5, y) * .5)
    im = mix(im, col, soft(d - .72))
    im = mix(im, rgb('#2a1206'), soft(np.abs(d - .71) - .07))
    im = mix(im, rgb('#0a0608'), soft(d - .20))
    im = im * (.92 - .42 * smooth(-.1, .4, y))[..., None]
    im = mix(im, np.ones(3), soft(np.hypot(x - .22, y - .12) - .095) * .95)
    return im.reshape(n, 3, n, 3, 3).mean((1, 3))


L.mane_colour = mane_colour


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'out'
    fast = 'fast' in sys.argv
    c = L.build()
    c.name = 'lion_azure'
    c.fold = (.60, .52, .34)
    add = c.add
    c.add = lambda name, V, *a, **o: add(name, V, *a, **o) if len(V) else None  # no fur along a blanket here
    c.wires = {}
    c.rng_tone = c.rng.random(len(c.blades))
    c.build_blades()
    c.mesh(.017 if fast else .0115, 9400, L.clump, keep=L.keep(c), sigma=.045, smooth_weights=10)
    c.bake(paint, L.relief, glow, 768 if fast else 1280, looks={'last': paint_last})
    for s, k in ((1, 'L'), (-1, 'R')):
        eye = (h(s * .099, .085, .226), .0375 * SIZE, (s * .20, -.03, .97))
        tack.eye(c, k, *eye, 'eye' + k, 'lid' + k, slit=False, lid='#1d3c86', lash='#080c1c', roll=16, droop=40, under=48)
        L.lids(c, k, *eye, '#2a4f9c', '#080c1c', rest=27, roll=20)
    c.images['eye'] = iris(c.images['eye'].shape[0])
    c.skin = np.pad(c.skin, ((0, 0), (0, len(c.bones) - c.skin.shape[1])))
    solid(c)
    info = tack.saddle(c, .13, -.66, 1.08, seat_z=-.18, bones=('hips', 'spine', 'chest'), outside=('leg', 'paw', 'tail', *HAIR))
    lean = c.rows
    c.rows = [q.copy() for q in lean]
    for q, t in zip(c.rows, c.tags):  # over the hair, not in it
        if t in HAIR:
            q[4:7] += .06 if q[0] == BALL else 0
            q[7:9] += .06 if q[0] == CONE else 0
    tack.bells(c, (0, 1.36, .60), (0, .80, .60), ('neck1', 'neck2', 'chest'), radius=.062, width=.07, outside=())
    c.rows = lean
    tack.banner(c, (0, 1.42, -.80), 'hips')
    print('seat', info)
    c.save(f'{out}/lion_azure.glb', {
        'body': dict(roughness=.80), 'eye': dict(roughness=.10), 'lid': dict(roughness=.8), 'claw': dict(roughness=.28), 'tack': dict(roughness=.55),
        'flag': dict(roughness=.8, double=True), 'gem': dict(color='#e02236', roughness=.06, glow='#4a0408')}, quality=82)

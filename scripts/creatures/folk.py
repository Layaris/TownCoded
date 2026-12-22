"""
Pets and familiars that stand on their hind feet: tanuki, red panda, rabbits.

    python scripts/creatures/folk.py out/ [name ...] [fast]        then        node scripts/creatures/pack.mjs out/*.glb
"""
import sys

from beast import *
import paws
from paws import Pointed, along_tail, blossom, blush, face, flame, jewel, leaf_charm, lips, nose, tail_bones, tail_shape

HEAD = np.array([0, 1.02, .10])


def upright(name, build, ears, tail, size=.5, skull=(.43, .365, .37), muzzle=(.90, .47, .135), belly=.33, cheeks=2, fluff=1.0, feet=1.0, more_bones=None, ruff=True, arms=((.245, .64, .07), (.30, .50, .17), (.235, .42, .285))):
    c = Beast(name, build, size)
    head = c.head = HEAD.copy()
    c.up = 0
    line = np.array(tail[0], float)
    c.skeleton(root=(0, 0, 0), body=(0, .18, -.02), head=(0, .79, .03), eyes=head, earL=head + ears.at, frontL=np.array(arms[0]) - [.03, .02, 0], backL=(.17, .13, -.02), **(more_bones or {}), **tail_bones(line))
    c.ball((0, .43, 0), (belly, .335, belly * .92), 'body', .14, 'body')
    c.ball((0, .66, .01), (.235, .20, .215), 'body', .16, 'body')
    c.cone((0, .70, .01), head - [0, .14, .02], .20, .22, ('body', 'head'), .12, 'body')
    c.ball(head + [0, .02, 0], skull, 'head', .10, 'head')
    c.ball(head + [.20, -.12, .10], (.21, .185, .20), 'head', .12, 'head', mirror=True)
    my, mz, mw = muzzle
    c.cone((0, my + .035, head[2] + .14), (0, my, mz), mw * 1.25, mw * .80, 'head', .10, 'muzzle', squash=((0, 1, 0), .84), hair=.5)
    c.ball((.055, my - .012, mz + .015), (mw * .62, mw * .52, .085), 'head', .035, 'muzzle', mirror=True, hair=.4)
    c.cone((0, my - .075, head[2] + .14), (0, my - .075, mz - .03), .09, .058, 'head', .04, 'jaw', hair=.3)
    ny, nz = my + .055, mz + .085
    c.nose = np.array([0, ny, nz])
    c.mouth = [(0, ny - .03, nz + .02), (.004, ny - .082, nz + .008), (.045, ny - .104, nz - .015), (.108, ny - .066, nz - .065)]
    for a, b in zip(c.mouth, c.mouth[1:]):
        c.cone(a, b, .009, .009, 'head', .012, op=CUT, mirror=True)
    for a, b, r in (((.26, -.10, .02), (.55, -.17, -.10), .12), ((.24, -.20, .03), (.47, -.34, -.05), .11), ((.17, -.27, .04), (.28, -.42, .02), .10))[:cheeks]:
        c.cone(head + a, head + np.array(a) + (np.array(b) - a) * fluff, r, .006, 'head', .07, 'cheek', mirror=True)
    ears(c, head)
    a = np.array(arms, float)
    c.chain(a, [.098, .090, .078], ['frontL', 'frontL', 'frontL'], .05, 'arm', mirror=True)
    c.ball(a[-1] + [-.004, -.004, .02], (.076, .072, .080), 'frontL', .03, 'hand', mirror=True, hair=.4)
    for dx in (-.026, .026):
        c.cone(a[-1] + [dx, -.05, .09], a[-1] + [dx, .02, .10], .007, .005, 'frontL', .012, op=CUT, mirror=True)
    c.ball((.20, .21, .05), (.145, .17, .19), ('body', 'body'), .09, 'thigh', mirror=True)
    f = feet
    c.ball((.175, .075, .14), (.112, .075, .20 * f), 'backL', .05, 'foot', turn=(0, 10, 0), mirror=True, flow=(0, 0, 1), hair=.4)
    for dx in (-.036, .036):
        c.cone((.19 + dx + (f - 1) * .03, .05, .14 + .21 * f), (.19 + dx + (f - 1) * .03, .13, .14 + .14 * f), .008, .006, 'backL', .014, op=CUT, mirror=True)
    # Tufts at the elbows and hips.
    if ruff:
        c.cone(a[1] + [.02, .02, -.02], a[1] + [.07, -.10, -.09], .05, .005, 'frontL', .04, 'arm', mirror=True)
    c.tail = tail_shape(c, name, line, tail[1], locks=tail[2])
    c.tails = [c.tail]
    for i in range(5 if ruff else 0):
        x = (i - 2) * .10
        c.cone((x, .74, .17 - abs(x) * .4), (x * 1.35, .56 - .05 * (i % 2), .27 - abs(x) * .55), .07, .006, 'body', .055, 'ruff')
    return c


class Round(Pointed):
    """Ears of tanuki and red pandas."""

    def __init__(self, at=(.30, .30, -.03), r=.145, wide=1., point=0.):
        self.p, self.r, self.wide, self.point = np.array(at, float), r, wide, point
        self.at = self.p - [.05, .08, 0]

    def __call__(self, c, head):
        p, r = head + self.p, self.r
        c.ball(p, (r * self.wide, r, .062), 'earL', .05, 'ear', turn=(-8, 22, -24), mirror=True)
        if self.point:
            c.cone(p, p + unit([.55, .8, 0]) * (r + self.point), r * .8, .02, 'earL', .05, 'ear', squash=((.38, 0, 1), .45), mirror=True)
        c.ball(p + [.018, -.004, .052], (r * .64 * self.wide, r * .64, .040), 'earL', .02, 'inner', op=CUT, turn=(-8, 22, -24), mirror=True)
        for i in (-1, 0, 1):
            s = p + [-.055 + .03 * i, -.075, .05]
            c.cone(s, s + [.055 + .03 * i, .10 - .02 * abs(i), .03], .028, .004, 'earL', .02, 'tuft', mirror=True)


# --- tanuki -----------------------------------------------------------------------------------------------------------

TAN_TAIL = ([(0, .24, -.26), (0, .24, -.50), (.02, .38, -.76), (.04, .62, -.86), (.04, .84, -.80), (.04, .96, -.70)], [.09, .15, .195, .19, .14, .03], 12)


def tanuki_paint(coat, dark, cream, mask, own=False, mark=None):
    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        h = c.head
        col = np.tile(rgb(coat), (len(P), 1))
        mine = np.ones(len(P))

        def lay(m, color):
            nonlocal col, mine
            m = np.clip(m, 0, 1)
            col, mine = mix(col, rgb(color), m), mine * (1 - m)
        col = mix(col, col * rgb('#b99f94'), smooth(.35, 1, N[:, 1] + k.wob) * .6)
        front = np.sqrt((k.x / .235) ** 2 + ((k.y - .40) / .30) ** 2) + k.wob * 1.2
        lay(smooth(1.1, .92, front) * (N[:, 2] > .05) * k.on('body', soft=.05) * (1 - k.on('arm', 'hand', soft=.02)), cream)
        lay(k.on('ruff', soft=.04) * smooth(.30, .14, k.x + k.wob * .4), cream)
        lay(k.on('arm', 'hand', soft=.03) * smooth(.62, .50, k.y + k.wob), dark)
        lay(k.on('foot', soft=.03), dark)
        t = along_tail(c, P)
        tail = k.on('tail', soft=.05) * (P[:, 2] < -.2)
        lay(tail * smooth(.25, .8, np.sin((t + k.wob * .25) * 21)) * .9, dark)
        lay(tail * smooth(.80, .88, t + k.wob * .4), dark)
        lay(face(k, np.zeros((len(P), 3)), np.ones(3), c, .02, .02)[:, 0], cream)
        # The mask: a dark leaf around each eye, going down to the cheeks; light brows above.
        q = np.stack([k.x - .235, k.y - h[1] - .005], 1)
        q = np.stack([q[:, 0] * .86 + q[:, 1] * .5, -q[:, 0] * .5 + q[:, 1] * .86], 1)
        m = np.sqrt((q[:, 0] / .150) ** 2 + (q[:, 1] / .195) ** 2) + k.wob * .7
        headed = k.on('head', 'cheek', soft=.05) * (k.z > h[2] + .02)
        lay(smooth(1.06, .92, m) * headed, mask)
        lay(k.spot(h + [.17, .215, .30], (.115, .042, .3), .3, .8) * headed, cream)
        lay(k.on('ear', soft=.02) * (N[:, 2] < .3) * smooth(h[1] + .28, h[1] + .38, k.y), dark)
        lay(k.on('inner', soft=.02, rough=.05) * (N[:, 2] > .05) * smooth(-.005, .012, k.near('tuft')), '#d99c86')
        lay(k.on('tuft', soft=.015), cream)
        s = np.zeros(len(P))
        if mark:
            flat = P * [1, 1, 0]
            s = stroke(flat, [(0, h[1] + .15, 0), (.014, h[1] + .23, 0), (0, h[1] + .33, 0)], .028) * headed
            lay(s, mark)
        c.memo_tones = (mine if own else mine * 0), s
        return k.grain(lips(k, blush(k, col, c, much=.4), c))
    return paint, lambda c, P, N, F: c.memo_tones


def head_leaf(c, color='#4f9a45', edge='#8fce62', big=1., turn=.35, metal=0.):
    """The magic leaf on its head."""
    top = c.head + [0, .375, .06]
    d = np.array([np.sin(turn), .16, np.cos(turn)])
    a, b = top - d * .22 * big, top + d * .27 * big
    c.leaf(a, b, .155 * big, (0, 1, .1), rgb(color), 'head', n=9, bend=.10, fold=.35, thick=.012, edge=edge, rough=.38, metal=metal,
           shape=lambda t: np.sin(np.pi * np.clip(t * .93 + .07, 0, 1)) ** .75 * (1 - .25 * t))
    c.pipe([a + [0, .012, 0], a - d * .05 + [0, .03, 0], a - d * .10 + [0, .075, 0]], [.012, .011, .015], rgb('#7a5a34'), 'head', 6, 6)
    c.pipe([a, (a + b) / 2 + [0, .055 * big, 0], b], [.009, .008, .002], rgb(edge), 'head', 5, 9, rough=.5, metal=metal)


def scarf(c, color, trim=None, y=.735):
    at = c.collar((0, y, .02), (0, 1, .16), 'body', color, radius=.050, bell=False, outside=('ruff', 'cheek', 'arm'))
    return at


def bottle(c, at, bone):
    """A flask of sake, white with a blue cord."""
    at = np.asarray(at, float)
    y = np.array([-.14, -.135, -.09, -.02, .05, .085, .11, .15, .155])
    r = np.array([0, .062, .092, .096, .062, .034, .030, .040, 0])
    a = np.linspace(0, 2 * np.pi, 15)[:-1]
    R = np.stack([np.stack([np.cos(a) * q, np.full(14, h), np.sin(a) * q], 1) for h, q in zip(y, r)]) + at
    V, T = grid(R, True)
    T = facing(V, T, lambda m: (m - at) * [1, .3, 1])
    col = np.repeat(np.array([rgb('#f4ead6')] * 5 + [rgb('#2f5f9e')] + [rgb('#f4ead6')] * 3), 14, 0)
    c.plain(V, T, col, bone, rough=.3)


def kasa(c, at, bone, tilt=.0, r=.40):
    """A hat of straw."""
    a = np.linspace(0, 2 * np.pi, 25)[:-1]
    rows, cols = [], []
    for i, (q, h) in enumerate(((0, .20), (.25, .165), (.5, .115), (.75, .055), (1, -.02), (.97, -.035), (.6, .055), (0, .12))):
        p = np.stack([np.cos(a) * r * q, np.full(24, h), np.sin(a) * r * q], 1)
        rows.append(p)
        cols.append(np.where((np.arange(24) % 2)[:, None] == 0, rgb('#e2bd76'), rgb('#cda257')) * (1 if i < 5 else .62) if i != 4 else np.tile(rgb('#a87b3a'), (24, 1)))
    R = np.array(rows)
    t = np.array([[1, 0, 0], [0, np.cos(tilt), -np.sin(tilt)], [0, np.sin(tilt), np.cos(tilt)]])
    V, T = grid(R @ t.T + at, True)
    mid = np.asarray(at) + [0, .05, 0]
    f = V[T].mean(1)
    n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (n[:24 * 2].sum(0) @ (t @ [0, 1, 0])) < 0:
        T = T[:, ::-1]
    c.plain(V, T, np.concatenate(cols), bone, rough=.85)


def tanuki():
    c = upright('tanuki', 'sitter', Round(), TAN_TAIL, fluff=.95)
    p, s = tanuki_paint('#9a6a45', '#46302a', '#f3dcb8', '#4a332c')
    c.dress(p, fur_relief(short=('muzzle', 'foot', 'hand', 'jaw')), s, clump=fur_clump(.022, bare=('muzzle', 'foot', 'hand', 'jaw')))
    c.eye((.44, .02, .88), .088, .098, '#8a5426', '#4a332c', roll=4)
    nose(c, '#2a1a1e', .054)
    head_leaf(c)
    scarf(c, '#b5382f')
    bottle(c, (.30, .36, .33), 'frontL')
    c.save(OUT)


def silver_tanuki():
    c = upright('ltd_silver_tanuki', 'sitter', Round(), TAN_TAIL, fluff=1.1)
    p, s = tanuki_paint('#c3cad6', '#5a6274', '#ffffff', '#4d5568', mark='#8fd0ff')
    c.dress(p, fur_relief(short=('muzzle', 'foot', 'hand', 'jaw')), s, clump=fur_clump(.024, bare=('muzzle', 'foot', 'hand', 'jaw')))
    c.eye((.44, .02, .88), .088, .098, '#5b9fe6', '#4d5568', roll=4)
    nose(c, '#2a2630', .054)
    head_leaf(c, '#e0a83a', '#ffe08a', metal=.6)
    at = scarf(c, '#2f4f9a')
    c.bell(at + [0, -.075, .03], .072, 'body', rgb('#dfe6f2'))
    c.save(OUT)


def tanuki_copilot(legend=False):
    c = upright('tanuki-legend' if legend else 'tanuki-ai', 'sitter', Round(), TAN_TAIL, size=.47, fluff=1.1 if legend else .95, belly=.36 if legend else .33)
    p, s = tanuki_paint('#fffaf4', '#4a3430', '#fbe6c6', '#463230', own=True, mark='#a8f06a' if legend else None)
    c.dress(p, fur_relief(short=('muzzle', 'foot', 'hand', 'jaw')), s, clump=fur_clump(.022, bare=('muzzle', 'foot', 'hand', 'jaw')))
    c.eye((.44, .02, .88), .088, .098, '#6fae3e' if legend else '#8a5426', '#463230', roll=4)
    nose(c, '#2a1a1e', .054)
    if legend:
        kasa(c, c.head + [0, .29, -.02], 'head', -.10, r=.46)
        # The leaf he commands, as tall as he is, held like a banner.
        hand = np.array([.24, .43, .37])
        c.pipe([hand + [.02, -.36, .03], hand, hand + [.10, .50, -.06]], [.020, .020, .016], rgb('#6b4a2c'), 'frontL', 7, 8)
        a = hand + np.array([.09, .46, -.06])
        c.leaf(a, a + [.30, .60, -.10], .22, (.12, 0, 1), rgb('#3f9a45'), 'frontL', n=11, bend=.08, fold=.22, edge='#b6f07a', rough=.35, thick=.014, shape=lambda t: np.sin(np.pi * np.clip(t * .93 + .07, 0, 1)) ** .7 * (1 - .3 * t))
        c.pipe([a, a + [.15, .31, .035], a + [.30, .585, -.08]], [.014, .011, .003], rgb('#c8f59a'), 'frontL', 5, 9, glow=.35)
        at = scarf(c, '#2f7a3a')
        jewel(c, at + [0, -.04, .02], '#9cf06a', r=.058)
        for x in (-.20, .19):
            c.leaf((x, .06, -.1), (x * 1.6, .012, .05), .05, (0, 1, 0), rgb('#4f9a45'), 'root', edge='#b6f07a', rough=.4)
    else:
        head_leaf(c)
        at = scarf(c, '#3f8f5a')
        c.bell(at + [0, -.075, .03], .072, 'body')
    c.save(OUT)


# --- red panda --------------------------------------------------------------------------------------------------------

def panda_paint(c, P, N, F):
    k = Coat(c, P, N, F)
    h = c.head
    rust, deep, dark, cream = rgb('#d5622a'), rgb('#9c3a17'), rgb('#33201f'), rgb('#fff3e2')
    col = np.tile(rust, (len(P), 1))
    col = mix(col, deep, smooth(.35, 1, N[:, 1] + k.wob) * .45)
    body = k.on('body', 'thigh', 'ruff', soft=.05)
    col = mix(col, dark, smooth(.05, .4, N[:, 2] + k.wob * 2) * body * (k.y < h[1] - .22))
    col = mix(col, dark, k.on('arm', 'hand', 'foot', soft=.03))
    t = along_tail(c, P)
    tail = k.on('tail', soft=.05) * (P[:, 2] < -.2)
    col = mix(col, rgb('#f0b071'), tail * smooth(.0, .6, np.sin((t + k.wob * .22) * 27)))
    col = mix(col, dark, tail * smooth(.88, .94, t + k.wob * .4))
    headed = k.on('head', 'cheek', 'muzzle', 'jaw', soft=.05) * (k.z > h[2] - .02)
    col = mix(col, cream, k.on('muzzle', 'jaw', soft=.03))
    col = mix(col, cream, k.on('cheek', soft=.02) * smooth(h[1] - .02, h[1] - .10, k.y + k.wob * .6))
    col = mix(col, cream, k.spot(h + [.30, -.09, .2], (.13, .085, .3), .3, .8) * headed)
    # A tear of rust from each eye to the corner of the mouth.
    flat = P * [1, 1, 0]
    col = mix(col, deep, stroke(flat + k.wob[:, None] * [.1, 0, 0], [(.19, h[1] - .03, 0), (.225, h[1] - .14, 0), (.20, h[1] - .26, 0)], .040, .012) * headed)
    col = mix(col, cream, k.spot(h + [.155, .20, .30], (.075, .046, .3), .25, .7) * headed)
    ear = k.on('ear', soft=.02) * smooth(h[1] + .22, h[1] + .28, k.y)
    col = mix(col, cream, ear)
    col = mix(col, dark, k.on('inner', soft=.02, rough=.05) * (N[:, 2] > .05) * .85 * smooth(-.005, .012, k.near('tuft')))
    col = mix(col, cream, k.on('tuft', soft=.015))
    return k.grain(lips(k, blush(k, col, c, much=.3), c))


def red_panda():
    tail = ([(0, .24, -.26), (0, .20, -.54), (.02, .28, -.84), (.04, .52, -1.02), (.05, .80, -1.02), (.05, 1.0, -.88)], [.09, .15, .185, .195, .185, .06], 12)
    c = upright('red_panda', 'sitter', Round((.33, .29, -.02), .15, .95, .07), tail, cheeks=3, fluff=1.05)
    c.dress(panda_paint, fur_relief(short=('muzzle', 'foot', 'hand', 'jaw')), clump=fur_clump(.022, bare=('muzzle', 'foot', 'hand', 'jaw')))
    c.eye((.43, .01, .88), .086, .096, '#5a3018', '#d5622a', roll=4)
    nose(c, '#1f1518', .050)
    c.whiskers((.10, c.head[1] - .15, c.head[2] + .36), long=.28)
    # A sprig of nandina: two leaves and three berries.
    top = c.head + [.10, .36, .05]
    for d, w in (((.24, .10, .02), .055), ((-.05, .12, -.20), .05), ((-.17, .10, .10), .05)):
        c.leaf(top, top + d, w, (0, 1, .2), rgb('#3f8a45'), 'head', edge='#8fce62', bend=.12, rough=.4)
    for d in ((.03, .05, .06), (-.045, .045, .02), (.01, .095, -.01)):
        c.blob(top + d, .040, rgb('#e2342f'), 'head', 7, 10, rough=.2)
    c.save(OUT)


# --- rabbits ----------------------------------------------------------------------------------------------------------

class Long(Pointed):
    """Ears of rabbits: they bend halfway. `fold`: one tip falls forward."""

    def __init__(self, fold=False):
        self.at = np.array([.14, .28, -.06])
        self.fold = fold

    def __call__(self, c, head):
        a, b, t = head + [.135, .27, -.06], head + [.185, .60, -.10], head + [.215, .93, -.08]
        fold = [.255, .70, .03]
        for s in (1, -1):
            m = np.array([s, 1, 1])
            B = ('earL', 'earLb') if s > 0 else ('earR', 'earRb')
            sq = (np.array([.30 * s, 0, 1]), .46)
            tip = head + [.34, .50, .20] if self.fold and s > 0 else t
            c.cone(a * m, b * m, .075, .105, B, .05, 'ear', squash=sq)
            if self.fold and s > 0:  # over the top, then down along the cheek
                c.cone(b, head + fold, .105, .095, (B[1], B[1]), .05, 'ear', squash=(np.array([.2, -.5, 1]), .5))
                c.cone(head + fold, tip, .095, .026, (B[1], B[1]), .05, 'ear', squash=(np.array([.5, .5, 1]), .46))
            else:
                c.cone(b * m, tip * m, .105, .028, (B[1], B[1]), .04, 'ear', squash=sq)
            c.cone((a + [.004, .05, .042]) * m, (b + [.004, 0, .052]) * m, .040, .062, B, .02, 'inner', op=CUT, squash=sq)
            if not (self.fold and s > 0):
                c.cone((b + [.004, 0, .052]) * m, (tip + [-.004, -.07, .022]) * m, .062, .012, (B[1], B[1]), .02, 'inner', op=CUT, squash=sq)


PUFF = ([(0, .22, -.24), (0, .25, -.33), (0, .29, -.40), (0, .33, -.44)], [.10, .135, .12, .04], 9)


def rabbit_paint(coat, shade, inner, own=False, mark=None, tips=None, moon=False, petals=False):
    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        h = c.head
        col = np.tile(rgb(coat), (len(P), 1))
        mine = np.ones(len(P))

        def lay(m, color):
            nonlocal col, mine
            m = np.clip(m, 0, 1)
            col, mine = mix(col, rgb(color), m), mine * (1 - m)
        col = mix(col, col * rgb(shade), smooth(.2, 1, N[:, 1] + k.wob) * .5)
        lay(k.on('ruff', 'tail', soft=.04) * .8, '#ffffff')
        lay(k.on('muzzle', 'jaw', soft=.04) * .8, '#ffffff')
        if tips:
            lay(k.on('ear', soft=.02) * smooth(h[1] + .62, h[1] + .85, k.y + k.wob), tips)
            lay(k.on('foot', 'hand', soft=.03) * .75, tips)
        lay(k.on('inner', soft=.015, rough=.05) * (N[:, 2] > .05), inner)
        s = np.zeros(len(P))
        headed = k.on('head', soft=.05) * (k.z > h[2])
        flat = P * [1, 1, 0]
        if moon:
            d = np.hypot(P[:, 0], P[:, 1] - h[1] - .23)
            e = np.hypot(P[:, 0] - .030, P[:, 1] - h[1] - .250)
            s = smooth(.074, .066, d) * smooth(.054, .062, e) * headed
            lay(s, mark)
        if petals:
            for i in range(5):
                a = np.pi / 2 + i * 2 * np.pi / 5
                q = np.stack([P[:, 0], P[:, 1] - h[1] - .23], 1)
                r, t = q @ [np.cos(a), np.sin(a)], q @ [-np.sin(a), np.cos(a)]
                s = np.maximum(s, smooth(1.12, .9, np.sqrt(((r - .040) / .034) ** 2 + (t / .022) ** 2)) * headed)
            lay(s, mark)
        c.memo_tones = (mine if own else mine * 0), s * (1 if moon else .0)
        return k.grain(lips(k, blush(k, col, c, much=.6), c, '#8a4a50'))
    return paint, lambda c, P, N, F: c.memo_tones


def rabbit_body(name, size=.5, fold=False, **k):
    ears = Long(fold)
    return upright(name, 'hopper', ears, PUFF, size=size, skull=(.40, .355, .36), muzzle=(.90, .43, .115), belly=.32, cheeks=2, fluff=.62, feet=1.32,
                   more_bones=dict(earLb=HEAD + [.185, .60, -.10]), **k)


def rabbit(name, tones, eye, lid, size=.5, fold=False, noses='#f0879a', whisk='#ffffff', **k):
    c = rabbit_body(name, size, fold, **k)
    c.dress(tones[0], fur_relief(short=('muzzle', 'foot', 'hand', 'jaw')), tones[1], clump=fur_clump(.018, bare=('muzzle', 'foot', 'hand', 'jaw', 'ear')))
    c.eye((.50, .02, .86), .092, .118, eye, lid, roll=4)
    nose(c, noses, .038)
    c.whiskers((.09, c.head[1] - .15, c.head[2] + .33), long=.26, n=2, color=whisk)
    return c


def crescent(c, at, r, bone, color='#ffd56a', glow=.45, thick=.035, turn=0.):
    a = np.linspace(-2.05, 2.05, 15) + np.pi / 2 + np.pi + turn
    p = np.stack([np.cos(a) * r, np.sin(a) * r, a * 0], 1) + at
    c.pipe(p, thick * np.sin(np.linspace(.05, np.pi - .05, 15)) ** .8 * r / .07, rgb(color), bone, 8, rough=.3, glow=glow, metal=.3)


def moon_rabbit():
    c = rabbit('moon_rabbit', rabbit_paint('#f7f4ff', '#c3c4ec', '#c9b3f0', mark='#ffd56a', tips='#b9b6ec', moon=True), '#7a6cf0', '#f7f4ff', noses='#b58ae0')
    at = c.collar((0, .735, .02), (0, 1, .16), 'body', '#4a3f9a', radius=.040, bell=False, outside=('ruff', 'cheek', 'arm'))
    crescent(c, at + [0, -.085, .035], .062, 'body')
    # Three small stars that keep it company.
    for x, y, z, r in ((.42, 1.36, .05, .034), (-.46, 1.22, .10, .028), (-.36, 1.55, -.05, .024)):
        for d in np.eye(3)[:2]:
            c.leaf(np.array([x, y, z]) - d * r * 1.6, np.array([x, y, z]) + d * r * 1.6, r * .42, (0, 0, 1), rgb('#fff0b8'), 'head', n=5, fold=0, thick=.01, glow=1., shape=lambda t: 1 - np.abs(t * 2 - 1))
    c.save(OUT)


def sakura_rabbit():
    c = rabbit('ltd_sakura_rabbit', rabbit_paint('#ffe6ec', '#eebccb', '#ff9fb8', mark='#ff7fa3', tips='#ffb3c8', petals=True), '#e0557f', '#ffe6ec', fold=True)
    h = c.head
    at = c.collar((0, .735, .02), (0, 1, .16), 'body', '#e0688a', radius=.040, bell=True, outside=('ruff', 'cheek', 'arm'))
    blossom(c, h + [-.20, .335, .13], .13, (-.45, .75, .55), 'head')
    blossom(c, h + [-.335, .25, .10], .085, (-.8, .5, .5), 'head', color='#ffd3e0')
    blossom(c, h + [-.09, .385, .06], .075, (-.1, .9, .4), 'head', color='#ffaac6')
    for a, b in ((h + [-.30, .20, .10], h + [-.43, .10, .16]), (h + [-.13, .37, .0], h + [-.10, .44, -.12])):
        c.leaf(a, b, .035, (0, .5, 1), rgb('#6fae5a'), 'head', edge='#b7e08a', rough=.5)
    c.save(OUT)


def rabbit_qwen(legend=False):
    arms = ((.245, .64, .07), (.31, .54, .20), (.26, .52, .33)) if legend else ((.245, .64, .07), (.30, .50, .17), (.235, .42, .285))
    c = rabbit('rabbit-legend' if legend else 'rabbit', rabbit_paint('#fffdf9', '#dccbbd', '#f2a9a2', own=True, mark='#ffc53d' if legend else None, moon=legend), '#d0473f' if not legend else '#e8a020', '#fffdf9', size=.47, arms=arms)
    if legend:
        at = c.collar((0, .735, .02), (0, 1, .16), 'body', '#b8232f', radius=.042, bell=False, outside=('ruff', 'cheek', 'arm'))
        crescent(c, at + [0, -.085, .035], .064, 'body')
        # The mallet that pounds the rice of the moon, held up on its shoulder.
        hand = np.array([.26, .52, .36])
        d = unit([.16, 1, -.10])
        c.pipe([hand - d * .22, hand, hand + d * .62], [.026, .024, .026], rgb('#9a6a3c'), 'frontL', 8, 6, rough=.6)
        top = hand + d * .66
        side = unit(np.cross(d, [1, 0, .25]))
        V, T = tube(np.array([top - side * .20, top - side * .195, top + side * .195, top + side * .20]), np.array([.105, .125, .125, .105]), 16)
        V = np.concatenate([V, [top - side * .20, top + side * .20]])
        T = facing(V, T, lambda m: m - top)
        c.plain(V, T, rgb('#d9a566'), 'frontL', rough=.6)
        for s in (-1, 1):
            V, T = tube(np.array([top + side * s * .13, top + side * s * .165]), np.array([.133, .133]), 16)
            c.plain(V, facing(V, T, lambda m: m - top - side * s * .147), GOLD, 'frontL', rough=.3, metal=.8)
        # The full moon behind it.
        m = np.array([0, 1.02, -.44])
        a = np.linspace(0, 2 * np.pi, 41)
        c.pipe(np.stack([np.cos(a) * .62, np.sin(a) * .62, a * 0], 1) + m, .026, rgb('#ffd98a'), 'body', 7, rough=.4, glow=.8)
        for i in range(8):
            t = i * np.pi / 4 + .39
            p = m + [np.cos(t) * .62, np.sin(t) * .62, 0]
            c.blob(p, .042, rgb('#fff1c4'), 'body', 6, 8, glow=.9)
    else:
        c.collar((0, .735, .02), (0, 1, .16), 'body', '#7a4fb0', radius=.040, bell=True, outside=('ruff', 'cheek', 'arm'))
    c.save(OUT)


ALL = dict(tanuki=tanuki, silver_tanuki=silver_tanuki, tanuki_ai=tanuki_copilot, tanuki_legend=lambda: tanuki_copilot(True), red_panda=red_panda,
           moon_rabbit=moon_rabbit, sakura_rabbit=sakura_rabbit, rabbit=rabbit_qwen, rabbit_legend=lambda: rabbit_qwen(True))
if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != 'fast']
    OUT = args[0]
    for n in args[1:] or ALL:
        ALL[n]()

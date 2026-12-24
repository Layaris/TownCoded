"""
Who lives in the upside-down pagoda: the hungry lantern, the hopping umbrella, the fox fire, the empty armour, the storm crow, the
small spider and the two oni.

    python scripts/creatures/pit.py out/ [name ...] [fast]        then        node scripts/creatures/pack.mjs out/*.glb

They move with `foeMotion.ts`: `frontL` / `frontR` are arms (weapons included), `backL` / `backR` legs, `tail`..`end` a tongue or what
trails behind. For whoever has a mouth that opens, `head` is the part above it.
"""
import sys

from beast import *
import paws
import sky
from paws import Pointed, stroke
from sky import beak, down_relief, legs, plume, wing, feathered

RED, BLACK, IVORY = rgb('#c8281f'), rgb('#17131c'), rgb('#fff3dc')


def band(c, y, r, color, bone, h=.05, wide=None, n=28, **k):
    """A hoop, a rim, a plate that goes all around."""
    at = np.array([0, y, 0.]) if np.isscalar(y) else np.asarray(y, float)
    r = np.broadcast_to(np.asarray(r, float), 2)
    a = np.linspace(0, 2 * np.pi, n + 1)[:-1]
    w = wide or .03
    rows = [at + np.stack([np.sin(a) * (r[0] + dx), np.full(n, dy), np.cos(a) * (r[1] + dx)], 1) for dx, dy in ((-w, -h), (0, -h), (w * .5, 0), (0, h), (-w, h), (-w, -h))]
    V, T = grid(np.array(rows), True)
    f = V[T].mean(1)
    mid = np.stack([np.sin(np.arctan2(f[:, 0], f[:, 2])) * (r[0] - w * .3), f[:, 1] * 0 + at[1], np.cos(np.arctan2(f[:, 0], f[:, 2])) * (r[1] - w * .3)], 1) + at * [1, 0, 1]
    c.plain(V, facing(V, T, lambda m: m - mid), rgb(color) if isinstance(color, str) else color, bone, **k)


def fang(c, a, b, r, bone, color='#fff6e4', mirror=True, bend=(0, 0, 0)):
    a, b = np.asarray(a, float), np.asarray(b, float)
    c.pipe([a, (a + b) / 2 + bend, b], [r, r * .72, r * .06], rgb(color), bone, 7, 6, rough=.25, mirror=mirror)


def plate(c, corners, color, bone, thick=.03, edge=None, rows=5, cols=7, bow=.0, mirror=False, trim=None, **k):
    """A bent board between four corners (low left, low right, up left, up right), swollen by `bow` along its normal."""
    p = np.array(corners, float)
    us, vs = np.linspace(0, 1, cols), np.linspace(0, 1, rows)
    if trim is not None:
        # Two lines close together where the border ends: its edge is a line, not a wash.
        rim = lambda q, long: np.unique(np.concatenate([[0, .024 / long, .031 / long], q[(q > .06 / long) & (q < 1 - .06 / long)], [1 - .031 / long, 1 - .024 / long, 1]]))
        us, vs = rim(us, np.linalg.norm(p[1] - p[0])), rim(vs, np.linalg.norm(p[2] - p[0]))
        rows, cols = len(vs), len(us)
    u, v = np.meshgrid(us, vs)
    at = (1 - v)[..., None] * ((1 - u)[..., None] * p[0] + u[..., None] * p[1]) + v[..., None] * ((1 - u)[..., None] * p[2] + u[..., None] * p[3])
    n = unit(np.cross(p[1] - p[0], p[2] - p[0]))
    at = at + n * (bow * np.sin(np.pi * u) * (.7 + .3 * np.sin(np.pi * v)))[..., None]
    A, TA = grid(at + n * thick / 2)
    B, TB = grid(at - n * thick / 2)
    border = [(0, i) for i in range(cols)] + [(i, cols - 1) for i in range(1, rows)] + [(rows - 1, i) for i in range(cols - 2, -1, -1)] + [(i, 0) for i in range(rows - 2, 0, -1)]
    ids = np.array([r * cols + q for r, q in border])
    side = []
    for i, j in zip(ids, np.roll(ids, -1)):
        side += [[i, j, j + len(A)], [i, j + len(A), i + len(A)]]
    V, T = np.concatenate([A, B]), np.concatenate([TA, TB + len(A), np.array(side)])
    mid = at.reshape(-1, 3)
    T = facing(V, T, lambda m: m - mid[np.argmin(np.linalg.norm(m[:, None] - mid[None], axis=2), 1)] + 1e-4 * n)
    col = np.tile(rgb(color) if isinstance(color, str) else color, (len(V), 1))
    if trim is not None:
        e = np.minimum(np.minimum(u, 1 - u) * np.linalg.norm(p[1] - p[0]), np.minimum(v, 1 - v) * np.linalg.norm(p[2] - p[0])).ravel()
        col = mix(col, rgb(trim), np.tile((e < .0275).astype(float), 2))
    c.plain(V, T, col, bone, mirror=mirror, **k)


def open_hand(c, wrist, up, side, bone, size=1., tag='arm', claws=False):
    """A hand held open: palm, four fingers that bend a little, the thumb. `up` is where the fingers point, `side` where the thumb is."""
    wrist, up, side = np.asarray(wrist, float), unit(np.asarray(up, float)), np.asarray(side, float)
    side = unit(side - up * side.dot(up))
    out = np.cross(side, up)
    out = out * np.sign(out[2] or 1)
    at = lambda s, u, o=0.: wrist + (side * s + up * u + out * o) * size
    c.chain([at(0, -.01), at(0, .04), at(0, .075, .006)], [.030 * size, .040 * size, .038 * size], [bone], .012, tag, mirror=True)
    tips = []
    for s, u, long in ((.040, .085, .088), (.014, .098, .100), (-.014, .094, .094), (-.040, .078, .074)):
        q = [at(s * .8, u * .7), at(s * 1.15, u + long * .35, .004), at(s * 1.45, u + long * .75, .016), at(s * 1.6, u + long, .036)]
        c.chain(q, [.019 * size, .017 * size, .015 * size, .011 * size], [bone], .008, tag, mirror=True)
        tips.append(q[-2:])
    q = [at(.022, .02, .01), at(.062, .040, .018), at(.090, .076, .030)]
    c.chain(q, [.022 * size, .019 * size, .013 * size], [bone], .010, tag, mirror=True)
    tips.append(q[-2:])
    if claws:
        for a, b in tips:
            d = unit(b - a)
            fang(c, b - d * .004, b + d * .055 * size + out * .016 * size, .0125 * size, bone, claws, bend=tuple(-out * .006))


# --- hungry lantern ---------------------------------------------------------------------------------------------------

def lantern():
    """A paper lantern forgotten in the dark: it has split in the middle and it wants to eat."""
    c = Beast('pit-lantern', 'wisp', 1.05)
    m = .56  # where it opens
    c.head = np.array([0, .86, 0])
    c.skeleton(root=(0, 0, 0), body=(0, .36, 0), head=(0, m + .02, -.30), eyes=(0, .84, .0), tail=(0, .50, .10), tip=(.02, .40, .42), end=(.03, .16, .56), frontL=(.42, .52, .02), frontLb=(.62, .40, .10))
    c.ball((0, .80, 0), (.475, .36, .455), 'head', .03, 'top')
    c.ball((0, .36, 0), (.455, .30, .435), 'body', .03, 'low')
    c.ball((0, .58, -.10), (.44, .20, .33), ('body', 'head'), .05, 'low')
    # The tear: wide in front, it closes at the back.
    c.ball((0, m, .30), (.62, .105, .44), 'head', .02, 'mouth', op=CUT)
    c.ball((0, m, .06), (.36, .14, .34), 'head', .03, 'mouth', op=CUT)
    # Two little arms of shadow with claws.
    c.chain([(.38, .51, .02), (.50, .455, .03), (.59, .385, .07), (.635, .375, .125)], [.046, .034, .031, .036], ['frontL'], .02, 'arm', mirror=True)
    c.chain([(.635, .375, .125), (.655, .425, .20), (.650, .490, .270)], [.036, .030, .028], ['frontLb'], .02, 'arm', mirror=True)
    open_hand(c, (.648, .50, .28), (.10, .9, .42), (-1, .1, .2), 'frontLb', .92, claws='#ffb45a')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F, lock=.10)
        x, y, z = P.T
        a = np.arctan2(x, z)
        paper = mix(np.tile(rgb('#ff8f3a'), (len(P), 1)), rgb('#c93a1c'), smooth(.12, .52, np.abs(y - .58)))
        paper = mix(paper, rgb('#ffd27a'), smooth(.30, .06, np.abs(y - .60)) * .7)
        paper = paper * (.84 + .32 * noise(P * [1, 3, 1], 6))[:, None]
        # Ribs of bamboo under the paper.
        rib = smooth(.55, .95, np.cos((y - .58) * 2 * np.pi / .092))
        paper = mix(paper, rgb('#7a1f12'), rib * .45)
        # Old signs, soot and burns around the tear.
        for s, pts in ((1, [(.0, .20, 0), (.0, .40, 0)]), (1, [(-.10, .33, 0), (.10, .33, 0)]), (1, [(-.07, .22, 0), (.07, .22, 0)])):
            paper = mix(paper, BLACK, stroke(P * [1, 1, 0], pts, .026, .008, False) * (z > .2) * .85)
        near = c.near(P, 'mouth')
        burn = smooth(.10, .0, near + (noise(P, 11) - .5) * .09)
        paper = mix(paper, rgb('#2a0f10'), burn * .9)
        dirt = smooth(.55, .8, noise(P + 3, 5)) * .35
        paper = mix(paper, rgb('#5a2016'), dirt)
        inside = smooth(.012, -.004, near) * (np.hypot(x / .46, z / .44) < .93)
        fire = mix(np.tile(rgb('#ff7a1e'), (len(P), 1)), rgb('#fff0a8'), smooth(.42, .08, np.hypot(x, z - .02)))
        col = mix(paper, fire, inside)
        arm = k.on('arm', soft=.012, rough=.0) * (np.abs(x) > .405)
        ember = arm * smooth(.62, .80, noise(P + 5, 24)) * .8
        col = mix(col, mix(np.tile(rgb('#1d0d18'), (len(P), 1)), rgb('#5a2632'), smooth(-.2, .9, N[:, 1]) * .6), arm)
        col = mix(col, rgb('#ff7a2a'), ember * .55)
        inside, rib = inside * (1 - arm), np.maximum(rib, arm)
        glow = np.clip(ember * .5 + inside + (1 - rib) * (1 - burn) * smooth(.34, .10, np.abs(y - .58)) * .42 + .10 * (1 - rib), 0, 1)
        c.memo_tones = np.zeros(len(P)), glow
        return col

    def relief(c, P, N, F):
        return np.cos((P[:, 1] - .58) * 2 * np.pi / .092) * .012 * (np.hypot(P[:, 0], P[:, 2]) < .49) + (noise(P, 22) - .5) * .008
    c.fold = (.25, .30, .30)
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=6800, clump=lambda c, V, N: np.cos((V[:, 1] - .58) * 2 * np.pi / .092) * .010 * (np.hypot(V[:, 0], V[:, 2]) < .49))
    # One great eye and a small one that never closed well.
    c.eye((.0, .02, 1.), .165, .175, '#ffe14a', '#8a2416', origin=(-.085, .86, 0), slit=.75, roll=0, only=('top',))
    c.parts.pop()  # one eye only on this side
    c.eye((.0, .06, 1.), .085, .090, '#ffe14a', '#8a2416', origin=(.20, .90, 0), slit=.75, roll=14, only=('top',))
    c.parts.pop()
    # An angry brow of torn paper.
    for x0, x1, y0, y1, w in ((-.30, .06, 1.075, .985, .050), (.12, .33, .985, 1.07, .036)):
        p = [c.on_body(np.array([[0, .84, 0.]]), unit(np.array([[x, (y - .84), .42]])), .012, .8, ('mouth',))[0] for x, y in ((x0, y0), ((x0 + x1) / 2, (y0 + y1) / 2 + .015), (x1, y1))]
        c.pipe(p, [w * .35, w, w * .5], BLACK, 'head', 7, 8, rough=.6)
    # Teeth all along the tear.
    for i in range(7):
        a = (i - 3) * .34
        d = np.array([np.sin(a), 0, np.cos(a)])
        big = 1.25 if i in (1, 5) else .8 + .2 * (i % 2)
        fang(c, d * [.425, 0, .405] + [0, m + .098, 0], d * [.415, 0, .40] + [0, m + .098 - .125 * big, 0], .034 * big ** .5, 'head', mirror=False)
        if i < 6:
            a += .17
            d = np.array([np.sin(a), 0, np.cos(a)])
            big = 1.2 if i in (1, 4) else .75
            fang(c, d * [.415, 0, .395] + [0, m - .098, 0], d * [.405, 0, .39] + [0, m - .098 + .115 * big, 0], .032 * big ** .5, 'body', mirror=False)
    # The tongue, long and wet.
    q = curve([(0, .50, .0), (.0, .515, .24), (.02, .44, .43), (.03, .28, .52), (.03, .13, .53), (.05, .04, .60)], 15)
    V, T = tube(q, np.array([.09, .105, .115, .12, .12, .118, .115, .11, .108, .105, .10, .094, .084, .062, .012]), 10)
    j = np.argmin(np.linalg.norm(V[:, None] - q[None], axis=2), 1)
    t = j / 14
    V = q[j] + (V - q[j]) * np.where(np.abs(V[:, :1] - q[j][:, :1]) > .0, 1, 1)
    V[:, 1:] = q[j][:, 1:] + (V[:, 1:] - q[j][:, 1:]) * .42
    w = np.zeros((len(V), len(c.bones)))
    at = lambda n: c.bones.index(n)
    w[np.arange(len(V)), np.where(t < .30, at('tail'), np.where(t < .62, at('tip'), at('end')))] = 1
    soft = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1)
    w[:] = 0
    s1, s2 = soft(.18, .42, t), soft(.50, .75, t)
    w[:, at('tail')], w[:, at('tip')], w[:, at('end')] = 1 - s1, s1 * (1 - s2), s1 * s2
    red = mix(np.tile(rgb('#e0305a'), (len(V), 1)), rgb('#8f1238'), smooth(.03, .0, np.abs(V[:, 0] - q[j][:, 0])))
    c.plain(V, facing(V, T, lambda m: m - q[np.argmin(np.linalg.norm(m[:, None] - q[None], axis=2), 1)]), red, None, skin=w, rough=.16, glow=.06)
    # Lacquered rims, the hook, a torn charm, tassels.
    band(c, 1.145, .245, BLACK, 'head', .040, .05, rough=.22)
    band(c, 1.185, .215, '#b98a3a', 'head', .012, .04, rough=.3, metal=.8)
    band(c, .085, .245, BLACK, 'body', .040, .05, rough=.22)
    band(c, .045, .215, '#b98a3a', 'body', .012, .04, rough=.3, metal=.8)
    c.blob((0, 1.15, 0), (.21, .035, .21), BLACK, 'head', 6, 18, rough=.3)
    c.blob((0, .08, 0), (.21, .035, .21), BLACK, 'body', 6, 18, rough=.3)
    a = np.linspace(-.3, np.pi + 1.4, 11)
    c.pipe(np.stack([np.cos(a) * .085, 1.29 + np.sin(a) * .085, a * 0], 1), .016, rgb('#6a5a4a'), 'head', 6, rough=.35, metal=.8)
    c.leaf((.30, .33, .33), (.35, -.02, .45), .070, (.6, 0, .8), rgb('#f4ead2'), 'body', n=5, shape=lambda t: np.ones_like(t), fold=.02, across=(-1, 0, 1), rough=.95)
    c.pipe([(.316, .25, .385), (.335, .10, .435)], .010, RED, 'body', 4, 3)
    for x in (-.10, .0, .10):
        c.pipe([(x, .05, 0), (x * 1.2, -.10, .01), (x * 1.5, -.26 - .04 * (x == 0), .0)], [.022, .026, .008], RED, 'body', 6, 6, rough=.9)
    for x, y, z, r in ((.0, 1.44, .0, .060), (.50, .98, -.10, .034), (-.54, .20, .10, .030)):
        paws.flame(c, np.array([x, y, z]), r, 'head' if y > .5 else 'root', '#ff5a1e', '#ffe9a0')
    c.save(OUT, rough=.72, fuzz=.15)


# --- hopping umbrella -------------------------------------------------------------------------------------------------

def umbrella():
    """Kasa-obake: an old umbrella on one leg. It jumps on whoever is below."""
    c = Beast('pit-umbrella', 'hopper', 1.0)
    c.head = np.array([0, .98, 0])
    c.skeleton(root=(0, 0, 0), body=(0, .52, 0), head=(0, .74, 0), eyes=(0, .98, .0), tail=(0, .70, .20), tip=(.01, .56, .42), end=(.02, .36, .46), backL=(0, .54, 0), backLb=(0, .27, .02), frontL=(.30, .74, .04), frontLb=(.50, .70, .16))
    n = 14
    rad = lambda y: np.interp(y, [.42, .56, .80, 1.10, 1.40, 1.60, 1.70], [.475, .455, .375, .265, .155, .080, .045])
    ys = [.46, .60, .80, 1.05, 1.30, 1.52, 1.68]
    for a, b in zip(ys, ys[1:]):
        c.cone((0, a, 0), (0, b, 0), rad(a), rad(b), ('body' if a < .7 else 'head', 'head'), .06, 'cloth')
    # The hem goes up between one rib and the next.
    c.ball((0, .06, 0), (.66, .52, .66), 'body', .03, 'under', op=CUT)
    for i in range(n):
        a = (i + .5) / n * 2 * np.pi
        c.ball((np.sin(a) * .47, .425, np.cos(a) * .47), (.088, .085, .088), 'body', .02, 'under', op=CUT)
    c.ball((0, .73, .36), (.170, .062, .20), 'head', .02, 'mouth', op=CUT)
    # One leg with its knee, calf and foot; thin arms and open hands.
    c.chain([(0, .60, .0), (0, .46, .018), (0, .34, .030), (0, .28, .034)], [.080, .094, .072, .074], ['backL'], .03, 'skin')
    c.chain([(0, .28, .034), (0, .20, .002), (0, .115, -.012), (0, .080, .0)], [.070, .083, .052, .056], ['backLb'], .03, 'skin')
    c.ball((0, .066, .085), (.066, .040, .115), 'backLb', .03, 'skin', turn=(8, 0, 0))
    c.ball((0, .068, -.035), (.050, .044, .050), 'backLb', .03, 'skin')
    for x, z, r in ((-.055, .172, .0225), (-.024, .196, .0225), (.007, .202, .0235), (.046, .190, .030)):
        c.ball((x, .054, z), (r, r * .95, r * 1.45), 'backLb', .010, 'skin')
    c.chain([(.26, .77, .05), (.36, .72, .045), (.455, .695, .085), (.50, .705, .150)], [.036, .034, .029, .032], ['frontL'], .02, 'skin', mirror=True)
    c.chain([(.50, .705, .150), (.535, .765, .215), (.555, .825, .265)], [.032, .030, .024], ['frontLb'], .02, 'skin', mirror=True)
    open_hand(c, (.558, .832, .272), (.12, .9, .35), (-1, .25, .15), 'frontLb', 1., 'skin')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = P.T
        a = np.arctan2(x, z)
        s = a * n / (2 * np.pi)
        fold = np.abs(s - np.round(s)) * 2  # 0 on a rib
        col = np.tile(rgb('#5b2a86'), (len(P), 1))
        col = mix(col, rgb('#8a48b8'), smooth(.2, 1, fold) * .55)
        col = col * (.80 + .40 * noise(P * [1, .4, 1], 7))[:, None]
        light = smooth(1.13, 1.15, y) * smooth(1.33, 1.31, y)
        col = mix(col, rgb('#ecdcc0') * (.80 + .3 * noise(P, 12))[:, None], light)
        for r in (1.125, 1.335, .585):
            col = mix(col, rgb('#e0a83a'), smooth(.016, .008, np.abs(y - r)))
        col = mix(col, rgb('#2a1236'), smooth(.16, .04, fold) * .85)
        # Patches sewn on, a hole.
        for px, py, tone in ((.75, .95, '#b5402f'), (-1.3, .78, '#3f7f7a'), (2.5, .9, '#c98f3a')):
            u, v = angle(a - px) * rad(py), y - py
            m = smooth(.075, .068, np.maximum(np.abs(u), np.abs(v)))
            seam = smooth(.012, .005, np.abs(np.maximum(np.abs(u), np.abs(v)) - .062)) * (np.sin((u + v) * 120) > 0)
            col = mix(col, rgb(tone) * (.8 + .3 * noise(P, 20))[:, None], m)
            col = mix(col, IVORY, seam)
        near = c.near(P, 'mouth')
        col = mix(col, rgb('#2a0a1c'), smooth(.030, .0, near))
        inner = smooth(.01, -.004, near)
        col = mix(col, rgb('#6a0f2c'), inner)
        col = mix(col, rgb('#3a2014'), smooth(.02, -.01, c.near(P, 'under')) * (N[:, 1] < -.2))
        # Skin, warmer on the joints.
        wide = np.hypot(x, z)
        flesh = np.maximum(np.maximum(smooth(.24, .20, wide) * (y < .56), y < .13), smooth(.030, .040, wide - rad(y) + .02 * (c.near(P, 'skin') < c.near(P, 'cloth'))) * (np.abs(x) > .26) * (y > .62) * (c.near(P, 'skin') < .02))
        tone = mix(np.tile(rgb('#e9ad86'), (len(P), 1)), rgb('#c9765a'), smooth(.55, .85, noise(P + 9, 9)) * .5)
        tone = mix(tone, rgb('#d8755c'), np.exp(-((y - .285) / .035) ** 2) * (z > .06) * .55 + np.exp(-((y - .05) / .02) ** 2) * smooth(.15, .22, z) * .45)
        col = mix(col, tone, flesh)
        d = ((np.abs(x) - .17) / .05) ** 2 + ((y - .83) / .03) ** 2
        col = mix(col, rgb('#ff6f9a'), np.exp(-d) * .6 * (z > 0))
        c.memo_tones = np.zeros(len(P)), np.zeros(len(P))
        return col
    angle = lambda a: a - np.round(a / (2 * np.pi)) * 2 * np.pi

    def relief(c, P, N, F):
        s = np.arctan2(P[:, 0], P[:, 2]) * n / (2 * np.pi)
        cloth = smooth(.03, .0, np.hypot(P[:, 0], P[:, 2]) - rad(P[:, 1])) * (P[:, 1] > .40) * (np.hypot(P[:, 0], P[:, 2]) > .20 * (P[:, 1] < .6))
        return smooth(.30, .0, np.abs(s - np.round(s)) * 2) * .014 * cloth + (noise(P, 30) - .5) * (.002 + .004 * cloth)
    def clump(c, V, N):
        s = np.arctan2(V[:, 0], V[:, 2]) * n / (2 * np.pi)
        return (np.cos(s * 2 * np.pi) * .5) * .035 * smooth(1.6, .5, V[:, 1]) * smooth(.05, .02, np.hypot(V[:, 0], V[:, 2]) - rad(V[:, 1])) * (V[:, 1] > .43) * (np.hypot(V[:, 0], V[:, 2]) > .20 * (V[:, 1] < .6))
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=7000, clump=clump)
    c.eye((0, .02, 1.), .165, .175, '#ff3f6a', '#5b2a86', origin=(0, .985, 0), slit=.0, only=('cloth',))
    c.parts.pop()
    p = [c.on_body(np.array([[0, .98, 0.]]), unit(np.array([[x, y - .98, .33]])), .012, .8, ('mouth',))[0] for x, y in ((-.18, 1.155), (0, 1.215), (.18, 1.155))]
    c.pipe(p, [.012, .032, .012], BLACK, 'head', 7, 9, rough=.7)
    for x in (-.085, .085):
        fang(c, (x, .775, .315), (x * 1.05, .69, .345), .024, 'head', mirror=False)
    # Tongue.
    q = curve([(0, .71, .14), (0, .72, .34), (.01, .62, .45), (.02, .46, .47), (.05, .34, .52)], 12)
    V, T = tube(q, np.array([.06, .07, .078, .08, .08, .078, .076, .072, .068, .060, .044, .008]), 9)
    j = np.argmin(np.linalg.norm(V[:, None] - q[None], axis=2), 1)
    V[:, 1:] = q[j][:, 1:] + (V[:, 1:] - q[j][:, 1:]) * .45
    w = np.zeros((len(V), len(c.bones)))
    t = j / 11
    s1, s2 = np.clip((t - .2) / .25, 0, 1), np.clip((t - .55) / .25, 0, 1)
    for b, v in (('tail', 1 - s1), ('tip', s1 * (1 - s2)), ('end', s1 * s2)):
        w[:, c.bones.index(b)] = v
    c.plain(V, facing(V, T, lambda m: m - q[np.argmin(np.linalg.norm(m[:, None] - q[None], axis=2), 1)]), mix(np.tile(rgb('#f0436f'), (len(V), 1)), rgb('#a3184a'), smooth(.02, 0, np.abs(V[:, 0] - q[j][:, 0]))), None, skin=w, rough=.18)
    # The tip, the crown that holds the ribs, the ribs that stick out.
    c.pipe([(0, 1.62, 0), (0, 1.86, 0)], [.040, .020], rgb('#3a2418'), 'head', 9, 4, rough=.5)
    band(c, 1.655, .070, '#e0a83a', 'head', .030, .03, 16, rough=.3, metal=.8)
    for i in range(n):
        a = i / n * 2 * np.pi
        d = np.array([np.sin(a), 0, np.cos(a)])
        c.pipe([d * .455 + [0, .55, 0], d * .505 + [0, .395, 0]], [.018, .014], rgb('#c79a5e'), 'body', 6, 3, rough=.6)
        c.blob(d * .507 + [0, .39, 0], .024, rgb('#e0a83a'), 'body', 6, 8, rough=.3, metal=.8)
    # A tall wooden sandal.
    c.blob((0, .018, .06), (.115, .022, .235), rgb('#8a5a34'), 'backLb', 6, 16, rough=.6)
    for z in (-.055, .145):
        plate(c, [(-.092, -.082, z), (.092, -.082, z), (-.100, .010, z), (.100, .010, z)], '#6b4126', 'backLb', thick=.040, rows=3, cols=4, rough=.6)
    for s in (-1, 1):
        c.pipe([(0, .040, .205), (0, .095, .165), (s * .046, .110, .095), (s * .082, .034, .01)], .013, RED, 'backLb', 5, 7)
    c.save(OUT, rough=.82, fuzz=.2)


# --- fox fire ---------------------------------------------------------------------------------------------------------

def foxfire():
    """A blue flame behind the mask of a fox. It comes close, and then it bursts."""
    c = Beast('pit-wisp', 'wisp', .92)
    y = .58
    head = c.head = np.array([0, y, .06])
    c.skeleton(root=(0, 0, 0), body=(0, y - .22, 0), head=(0, y - .02, 0), eyes=head, tail=(0, y + .20, -.10), tip=(.02, y + .44, -.22), end=(.05, y + .64, -.26), wingL=(.24, y - .06, -.05), wingLb=(.42, y + .08, -.10))
    c.ball((0, y - .02, -.05), (.31, .30, .27), 'body', .10, 'body')
    tongues = (([(0, .10, -.10), (-.03, .34, -.20), (.06, .55, -.26), (.14, .74, -.20), (.10, .92, -.10)], (.25, .19, .13, .07, .006), ('body', 'tail', 'tip', 'end', 'end')),
               ([(.15, .10, -.10), (.28, .30, -.14), (.26, .52, -.08), (.34, .66, -.04)], (.15, .10, .05, .006), ('body', 'tail', 'tip', 'tip')),
               ([(-.15, .10, -.12), (-.30, .26, -.16), (-.34, .48, -.10), (-.26, .62, -.06)], (.15, .10, .05, .006), ('body', 'tail', 'tip', 'tip')),
               ([(0, -.14, -.14), (.05, -.32, -.22), (-.03, -.44, -.26)], (.16, .07, .006), ('body',)),
               ([(.13, -.16, -.08), (.17, -.30, -.12), (.12, -.40, -.13)], (.10, .05, .006), ('body',)),
               ([(-.13, -.16, -.08), (-.19, -.28, -.12), (-.15, -.38, -.13)], (.10, .05, .006), ('body',)),
               ([(0, .05, -.24), (.04, .20, -.40), (-.04, .40, -.44)], (.16, .10, .006), ('body', 'tail', 'tip')))
    # A solid heart, short: all around it the fire is alive.
    for pts, r, bone in tongues:
        c.chain([np.array(p) * ([.62, .62, .8] if p[1] > .12 else [1, 1, 1]) + [0, y, 0] for p in pts], np.array(r) * .80, list(bone), .08, 'tongue')
    c.chain([(.24, y - .06, -.04), (.42, y + .02, -.08), (.50, y + .20, -.06)], [.10, .062, .006], ['wingL', 'wingLb', 'wingLb'], .06, 'tongue', mirror=True)

    def paint(c, P, N, F):
        k = Coat(c, P, N, F, lock=.10)
        g = (noise(P * [1, .5, 1] + 7, 5) - .5) * .35
        up = P[:, 1] - y + g * .5
        col = mix(np.tile(rgb('#dff6ff'), (len(P), 1)), rgb('#58b8ff'), smooth(-.1, .18, np.abs(up) + g * .3))
        col = mix(col, rgb('#2b4fe0'), smooth(.22, .52, up))
        col = mix(col, rgb('#6a2fd0'), smooth(.48, .80, up))
        col = mix(col, rgb('#3a63ff'), smooth(-.10, -.34, up))
        col = mix(col, rgb('#ffffff'), smooth(.64, .82, k.lock) * .35)
        c.memo_tones = np.zeros(len(P)), np.full(len(P), .9)
        return col
    c.fold = (.10, .08, .04)
    c.dress(paint, None, lambda c, P, N, F: c.memo_tones, triangles=3600, size=512, small=256, clump=lambda c, V, N: (strands(V, c.flow(V, N), .09, .5) - .5) * .03 * smooth(.02, .12, V[:, 1] - y))
    blue = '#c4f0ff', '#3f9cff', '#5a2fe0'
    for i, (pts, r, bone) in enumerate(tongues):
        for j in range(4 if i < 3 else 2):
            turn = j * 1.7 + i
            off = np.array([np.sin(turn) * .085, .03 * j, -abs(np.cos(turn)) * .06]) * (j > 0)
            l = 1.06 - .16 * j
            c.fire([(np.array(p) - pts[0]) * [1, l, 1] * (1 + .12 * (j % 2)) + pts[0] + off * (1 + k_ * .35) + [0, y, 0] for k_, p in enumerate(pts)], np.maximum(np.array(r) * (.95 - .14 * j), .003), blue, bone, 7, 9)
    for e in (1, -1):
        for j in range(2):
            c.fire([(.20 * e, y - .10 + .10 * j, -.05), (.40 * e, y + .0 + .08 * j, -.09), (.50 * e, y + .16 + .10 * j, -.07), (.47 * e, y + .32 + .12 * j, -.04)], [.10, .085, .05, .003], blue, ('wingL', 'wingLb', 'wingLb') if e > 0 else ('wingR', 'wingRb', 'wingRb'), 7, 8)
    # The mask: white wood carved like a face, with the marks laid on by a brush; one ear is broken.
    def rim_at(a):
        low = smooth(.05, 1., -np.cos(a))
        return np.hypot(np.sin(a) * .292 * (1 - .50 * low), np.cos(a) * (.285 + .045 * low))
    def face(x, q):
        t = np.hypot(x, q) / rim_at(np.arctan2(x, q))
        g = lambda cx, cy, rx, ry: np.exp(-(((np.abs(x) - cx) / rx) ** 2 + ((q - cy) / ry) ** 2))
        return .275 + .125 * np.sqrt(np.maximum(0, 1 - np.minimum(t, 1) ** 2.4)) + .205 * g(0, -.125, .082, .098) + .035 * g(0, -.02, .05, .10) - .048 * g(.125, .045, .070, .042) + .026 * g(.12, .125, .09, .035) + .022 * g(.17, -.06, .06, .06)
    n, m = 44, 13
    a = np.linspace(0, 2 * np.pi, n + 1)[:-1]
    ts = np.linspace(.0, 1, m) ** .85
    rows = np.array([np.stack([np.sin(a) * rim_at(a) * t, np.cos(a) * rim_at(a) * t + y, face(np.sin(a) * rim_at(a) * t, np.cos(a) * rim_at(a) * t)], 1) for t in ts])
    A, TA = grid(rows, True)
    B, TB = grid(np.array([rows[-1], rows[-1] * [1.02, 1, 1] - [0, -.0, .035], rows[-1] * [.90, 1, 1] - [0, 0, .030]]), True)
    wood = lambda V: np.tile(IVORY, (len(V), 1)) * (.88 + .10 * noise(V * [3, 1, 1], 16) + .10 * smooth(.26, .40, V[:, 2]))[:, None]
    c.plain(A, facing(A, TA, lambda m: m * 0 + [0, 0, 1.]), wood(A), 'head', rough=.30)
    # Its hollow back, lit by the fire: whoever goes around it must not see through.
    back = A * [.90, 1, 1] - [0, 0, .030]
    c.plain(back, facing(back, TA, lambda m: m * 0 + [0, 0, -1.]), mix(np.tile(rgb('#1a2f8a'), (len(A), 1)), rgb('#6fb8ff'), smooth(.40, .28, A[:, 2])), 'head', rough=.8, glow=.35)
    c.plain(B, facing(B, TB, lambda m: (m - [0, y, .3]) * [1, 1, .2]), wood(B) * .82, 'head', rough=.4)

    def ink(pts, w, color, mirror=True, lift=.004, ends=(.12, .05), **k):
        """A stroke of the brush that lies on the carved wood."""
        q = curve([np.array([px, py, 0.]) for px, py in pts], 15)[:, :2]
        d = unit(np.gradient(q, axis=0))
        side = np.stack([-d[:, 1], d[:, 0]], 1)
        t = np.linspace(0, 1, 15)
        r = w * np.clip(np.sin(np.pi * (ends[0] + (1 - ends[0] - ends[1]) * t)) ** .75, .04, 1)
        R = []
        for f in (-1, -.4, .4, 1):
            e = q + side * (r * f)[:, None]
            R.append(np.stack([e[:, 0], e[:, 1] + y, face(e[:, 0], e[:, 1]) + lift + .004 * (abs(f) < 1)], 1))
        V, T = grid(np.array(R).transpose(1, 0, 2))
        c.plain(V, facing(V, T, lambda m: m * 0 + [0, 0, 1.]), rgb(color), 'head', mirror=mirror, **k)
    for pts, w in (([(.105, -.075), (.165, -.060), (.225, -.005)], .017), ([(.110, -.120), (.165, -.110), (.205, -.065)], .014), ([(.105, -.160), (.145, -.155), (.175, -.120)], .010),
                   ([(.085, .115), (.150, .150), (.205, .185)], .012)):
        ink(pts, w, '#c8202c', rough=.45)
    ink([(0, .10), (.0, .17), (0, .255)], .024, '#c8202c', False, rough=.45)
    for s_ in (1, -1):
        ink([(s_ * .046, .135), (s_ * .056, .185), (s_ * .050, .235)], .011, '#c8202c', False, rough=.45)
    # Eyes: a dark slit with a tail, a cold light at the bottom of it, a red line under.
    ink([(.050, .012), (.115, .052), (.175, .082), (.228, .135)], .034, '#0c0818', lift=.005, ends=(.10, .02), rough=.5)
    ink([(.072, -.018), (.13, .012), (.195, .060)], .008, '#c8202c', lift=.007, rough=.45)
    ink([(.092, .040), (.125, .055), (.158, .068)], .019, '#9fe6ff', lift=.012, ends=(.06, .06), glow=1.)
    c.blob((0, y - .098, face(0., -.098) - .004), (.036, .027, .026), BLACK, 'head', 9, 14, rough=.15)
    ink([(0, -.128), (.0, -.150), (.0, -.170)], .006, '#5a1018', False, rough=.5)
    ink([(.0, -.170), (.045, -.190), (.085, -.172), (.112, -.140)], .008, '#5a1018', rough=.5)
    for i, (px, py) in enumerate(((.050, -.128), (.066, -.146), (.076, -.122))):
        c.blob((px, py + y, face(px, py)), .0065, BLACK, 'head', 5, 7, mirror=True)
    ink([(-.02, .275), (-.075, .20), (-.050, .15), (-.115, .10), (-.095, .06)], .006, '#3a2a4a', False, ends=(.3, .02), rough=.8)
    for s in (1, -1):
        tip = [s * .235, y + .53, .30] if s > 0 else [s * .205, y + .42, .30]
        c.leaf((s * .175, y + .19, .315), tip, .092, (0, 0, 1), IVORY, 'head', n=6, fold=.35, thick=.02, rough=.35, shape=lambda t: (1 - t) ** .75 * (1 if s > 0 else 1) + (.0 if s > 0 else .35 * t))
        c.leaf((s * .178, y + .22, .345), np.array(tip) * [1, 1, 1] + [-.004 * s, -.08, .028], .050, (0, 0, 1), rgb('#c8202c'), 'head', n=5, fold=.3, thick=.008, rough=.4, shape=lambda t: (1 - t) ** .8)
    for s in (1, -1):
        c.pipe([(s * .27, y + .02, .30), (s * .34, y - .10, .20), (s * .31, y - .30, .14), (s * .36, y - .42, .16)], [.014, .012, .012, .010], rgb('#c8202c'), 'head', 5, 9)
        c.blob((s * .36, y - .44, .16), (.030, .036, .030), rgb('#e0a83a'), 'head', 7, 9, rough=.3, metal=.8)
    for x, yy, z, r in ((.46, y + .50, .05, .040), (-.50, y + .20, .12, .030), (-.12, y + 1.02, -.15, .030), (.44, y - .32, .02, .026)):
        paws.flame(c, np.array([x, yy, z]), r, 'tip' if yy > y + .3 else 'root', '#4a5aff', '#dff6ff')
    c.save(OUT, rough=.6, fuzz=.3, glow=.12)


# --- empty armour -----------------------------------------------------------------------------------------------------

def armour():
    """The armour of a warrior that nobody took off. Inside there is only dark, and two lights."""
    c = Beast('pit-armour', 'sitter', 1.18)
    h = c.head = np.array([0, 1.36, .03])
    c.skeleton(root=(0, 0, 0), body=(0, .62, 0), head=(0, 1.16, 0), eyes=h, tail=(0, .7, -.2), backL=(.17, .60, 0), backLb=(.19, .33, .03), frontL=(.38, 1.06, .02), frontLb=(.52, .80, .10))
    # The dark that fills it.
    c.ball(h + [0, .02, -.02], (.215, .225, .215), 'head', .04, 'void')
    c.cone((0, 1.02, 0), (0, 1.24, 0), .16, .13, ('body', 'head'), .05, 'void')
    c.cone((0, .60, 0), (0, 1.02, 0), .215, .265, 'body', .06, 'void')
    c.chain([(.33, 1.06, .02), (.50, .82, .06), (.54, .66, .24)], [.095, .080, .070], ['frontL', 'frontLb', 'frontLb'], .04, 'void', mirror=True)
    c.chain([(.16, .60, 0), (.19, .34, .03), (.20, .10, .01)], [.115, .092, .075], ['backL', 'backLb', 'backLb'], .04, 'void', mirror=True)
    c.ball((.20, .065, .07), (.10, .065, .165), 'backLb', .04, 'boot', mirror=True)
    c.ball((.545, .635, .275), (.078, .075, .082), 'frontLb', .03, 'fist', mirror=True)

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        col = np.tile(rgb('#15101f'), (len(P), 1))
        col = mix(col, rgb('#2c2450'), smooth(.3, .8, noise(P, 5)) * .8)
        weave = (np.sin(P[:, 1] * 150) * np.sin((P[:, 0] + P[:, 2]) * 150) > 0) * .25
        cloth = rgb('#3a2338') * (1 - weave)[:, None]
        col = mix(col, cloth, k.on('void', soft=.02) * (P[:, 1] < 1.0))
        col = mix(col, rgb('#241a22'), k.on('boot', 'fist', soft=.02))
        c.memo_tones = np.zeros(len(P)), np.zeros(len(P))
        return col
    c.dress(paint, lambda c, P, N, F: (noise(P, 40) - .5) * .006, lambda c, P, N, F: c.memo_tones, triangles=3600, size=512, small=256)
    lac, gold, cord = '#7a1620', '#d9a441', '#e8dcc4'
    steel = '#2a2833'
    # Cuirass: rows of laced plates.
    for i, (y, r0, r1) in enumerate(((.68, .275, .240), (.78, .290, .250), (.88, .305, .262), (.98, .318, .270))):
        band(c, y, (r0, r1), lac if i % 2 == 0 else '#5e0f1a', 'body', .054, .035, 34, rough=.28)
        band(c, y + .052, (r0 + .005, r1 + .005), gold, 'body', .007, .02, 34, rough=.3, metal=.8)
        for j in range(17):
            a = (j + .5 * (i % 2)) / 17 * 2 * np.pi
            c.blob((np.sin(a) * (r0 + .018), y + .005, np.cos(a) * (r1 + .018)), (.011, .032, .011), rgb(cord), 'body', 5, 6, rough=.9)
    plate(c, [(-.215, 1.00, .235), (.215, 1.00, .235), (-.235, 1.135, .185), (.235, 1.135, .185)], steel, 'body', .035, bow=.055, trim=gold, rough=.3, metal=.4)
    plate(c, [(.225, 1.00, -.215), (-.225, 1.00, -.215), (.245, 1.15, -.165), (-.245, 1.15, -.165)], steel, 'body', .035, bow=.055, trim=gold, rough=.3, metal=.4)
    # A crest on the chest: a ring with three commas.
    a = np.linspace(0, 2 * np.pi, 19)
    c.pipe(np.stack([np.cos(a) * .058, 1.065 + np.sin(a) * .058, a * 0 + .282 - .0 * a], 1), .010, rgb(gold), 'body', 6, rough=.3, metal=.8)
    for t in (0, 2.09, 4.19):
        c.blob((np.cos(t) * .026, 1.065 + np.sin(t) * .026, .284), (.018, .018, .012), rgb(gold), 'body', 6, 8, rough=.3, metal=.8)
    # Skirts, three flaps of three rows each.
    for t in np.linspace(0, 2 * np.pi, 8)[:-1]:
        bone = 'body'
        s, k = np.sin(t), np.cos(t)
        side = np.array([k, 0, -s])
        for row in range(3):
            y1, y0 = .645 - row * .085, .545 - row * .085
            r1, r0 = .275 + row * .030, .315 + row * .034
            m1, m0 = np.array([s * r1, y1, k * r1 * .92]), np.array([s * r0, y0, k * r0 * .92])
            w1, w0 = .125 + row * .008, .135 + row * .010
            plate(c, [m0 - side * w0, m0 + side * w0, m1 - side * w1, m1 + side * w1], lac if row % 2 == 0 else '#5e0f1a', bone, .022, bow=.02, trim=gold if row == 2 else None, rows=3, cols=5, rough=.3)
        c.pipe([m0 + [0, .23, 0] - np.array([s, 0, k]) * .03, m0 + np.array([s, 0, k]) * .018 + [0, .03, 0]], .011, rgb(cord), bone, 5, 4)
    band(c, .635, (.283, .250), '#e6d2a0', 'body', .030, .035, 30, rough=.9)
    for s in (-.05, .05):
        c.leaf((s * .4, .63, .275), (s * 2.6, .50, .33), .038, (0, .2, 1), rgb('#e6d2a0'), 'body', n=5, rough=.9)
    # Shoulders: big hanging shields.
    for row in range(4):
        y1, y0 = 1.165 - row * .078, 1.080 - row * .078
        x1, x0 = .400 + row * .042, .438 + row * .044
        plate(c, [(x0, y0, .165), (x0, y0, -.155), (x1, y1, .155), (x1, y1, -.145)], lac if row % 2 == 0 else '#5e0f1a', 'frontL', .028, bow=.030, trim=gold if row in (0, 3) else None, rows=3, cols=6, mirror=True, rough=.28)
        for z in (-.09, 0, .09):
            c.blob((x0 + .034 - abs(z) * .12, y0 + .045, z), (.012, .026, .011), rgb(cord), 'frontL', 5, 6, rough=.9, mirror=True)
    # Arms and legs in iron.
    for p, q, r, bone in (((.50, .80, .08), (.54, .69, .21), .098, 'frontLb'), ((.19, .34, .045), (.20, .14, .025), .104, 'backLb')):
        p, q = np.array(p), np.array(q)
        for i in range(4):
            t0, t1 = i / 4, (i + .92) / 4
            V, T = tube(np.array([p + (q - p) * t0, p + (q - p) * t1]), np.array([r * (1 - .12 * t0), r * (1 - .12 * t1)]) * (1.06 if i % 2 else 1), 10)
            c.plain(V, facing(V, T, lambda m: m - (p + (q - p) * ((t0 + t1) / 2))), rgb(steel) if i % 2 else rgb(lac), bone, rough=.3, metal=.3, mirror=True)
    c.blob((.19, .355, .085), (.082, .080, .070), rgb(gold), 'backLb', 9, 12, rough=.3, metal=.7, mirror=True)
    c.blob((.20, .022, .075), (.115, .022, .185), rgb('#6b4a2c'), 'backLb', 6, 14, rough=.8, mirror=True)
    # Helmet: a bowl with ribs, neck guard, wings, crescent horns.
    top = h + [0, .105, -.012]
    n = 24
    a = np.linspace(0, 2 * np.pi, n + 1)[:-1]
    rows = [top + np.stack([np.sin(a) * .262 * np.sin(t) * (1 + .018 * np.cos(a * 12)), np.full(n, np.cos(t) * .235), np.cos(a) * .272 * np.sin(t) * (1 + .018 * np.cos(a * 12))], 1) for t in np.linspace(.02, np.pi / 2 + .12, 9)]
    V, T = grid(np.array(rows), True)
    c.plain(V, facing(V, T, lambda m: m - top), mix(np.tile(rgb(steel), (len(V), 1)), rgb('#565064'), (np.cos(np.tile(a, 9) * 12) > .4) * .6), 'head', rough=.26, metal=.5)
    band(c, top + [0, -.030, 0], (.272, .284), gold, 'head', .020, .03, 34, rough=.3, metal=.8)
    c.blob(top + [0, .245, 0], (.036, .026, .036), rgb(gold), 'head', 7, 10, rough=.25, metal=.85)
    for row in range(4):
        for j in range(9):
            t = np.pi + (j - 4) * .44
            r = .285 + row * .038
            y1, y0 = top[1] - .035 - row * .052, top[1] - .098 - row * .056
            sd = np.array([np.cos(t), 0, -np.sin(t)])
            d = np.array([np.sin(t), 0, np.cos(t)])
            m1, m0 = d * r + [0, y1, 0], d * (r + .046) + [0, y0, 0]
            plate(c, [m0 - sd * .075, m0 + sd * .075, m1 - sd * .070, m1 + sd * .070], lac if row % 2 == 0 else '#5e0f1a', 'head', .018, bow=.006, trim=gold if row == 3 else None, rows=3, cols=4, rough=.28)
    for s in (1, -1):
        plate(c, [(s * .262, top[1] - .06, .13), (s * .330, top[1] - .07, .055), (s * .305, top[1] + .06, .165), (s * .385, top[1] + .045, .080)], lac, 'head', .020, bow=.02 * s, trim=gold, rows=4, cols=5, rough=.28)
    plate(c, [(-.215, top[1] - .010, .220), (.215, top[1] - .010, .220), (-.170, top[1] + .055, .215), (.170, top[1] + .055, .215)], '#17131c', 'head', .018, bow=.105, trim=gold, rows=3, cols=9, rough=.25)
    b = top + np.array([0, .085, .272])
    c.blob(b, (.050, .050, .022), rgb(gold), 'head', 8, 12, rough=.25, metal=.85)
    c.leaf(b + [.03, .01, 0], b + [.31, .37, .03], .072, (0, 0, 1), rgb('#f0c35a'), 'head', n=11, bend=-.0, fold=.06, thick=.016, rough=.25, metal=.8, mirror=True, shape=lambda t: (1 - t) ** .62 * (.55 + .9 * t))
    # The mask: lacquer, a snarl, a white moustache, and the eyes.
    m = h + np.array([0, -.075, .0])
    u = np.linspace(-1.15, 1.15, 17)
    v = np.linspace(0, 1, 7)
    rows = []
    for t in v:
        r = .232 - .030 * t
        puff = .030 * np.exp(-((np.abs(u) - .52) / .22) ** 2) * np.exp(-((t - .22) / .2) ** 2) + .040 * np.exp(-(u / .16) ** 2) * np.exp(-((t - .18) / .22) ** 2) + .034 * np.exp(-(u / .3) ** 2) * np.exp(-((t - .92) / .16) ** 2)
        rows.append(np.stack([np.sin(u) * (r + puff), np.full(17, m[1] + .048 - t * .188), np.cos(u) * (r + puff) * 1.02 + .012], 1))
    V, T = grid(np.array(rows))
    N0 = facing(V, T, lambda q: q * [1, 0, 1])
    back = V * [.90, 1, .90]
    col = np.tile(rgb('#3a0d14'), (len(V), 1))
    W = np.concatenate([V, back])
    c.plain(W, np.concatenate([N0, N0[:, ::-1] + len(V)]), np.concatenate([col, col * .4]), 'head', rough=.24)
    y = m[1] - .060
    c.pipe([(-.105, y + .012, .222), (-.05, y - .012, .248), (.05, y - .012, .248), (.105, y + .012, .222)], [.012, .030, .030, .012], rgb('#0a0610'), 'head', 8, 9, rough=.9)
    for x, l in ((-.078, .042), (-.045, .030), (-.015, .026), (.015, .026), (.045, .030), (.078, .042)):
        z = .262 - abs(x) * .32
        fang(c, (x, y + .024, z), (x, y + .024 - l, z + .006), .012, 'head', '#f0c35a', False)
        if abs(x) < .07:
            fang(c, (x + .012, y - .034, z), (x + .012, y - .034 + l * .8, z + .006), .011, 'head', '#f0c35a', False)
    for s in (1, -1):
        for i in range(3):
            c.pipe([(s * .030, y + .055, .272), (s * (.10 + .02 * i), y + .050 - .018 * i, .262), (s * (.185 + .012 * i), y - .010 - .040 * i, .215)], [.018, .016, .003], rgb('#efe6da'), 'head', 6, 8, rough=.95)
    for i in range(5):
        x = (i - 2) * .028
        c.pipe([(x, y - .082, .235), (x * 1.3, y - .14, .235), (x * 1.6, y - .20 - .02 * (i == 2), .205)], [.018, .014, .002], rgb('#efe6da'), 'head', 6, 6, rough=.95)
    for s in (1, -1):
        c.pipe([(s * .040, h[1] - .002, .222), (s * .090, h[1] + .014, .218), (s * .140, h[1] + .036, .188)], [.010, .024, .006], rgb('#7fe8ff'), 'head', 8, 7, glow=1.)
        paws.flame(c, np.array([s * .150, h[1] + .040, .200]), .020, 'head', '#3a8cff', '#c8f6ff')
    # The shield: boards of wood with an iron rim, and a demon painted on it. On the left arm of who looks at us.
    H = np.array([-.60, .66, .40])
    for i in range(5):
        x = (i - 2) * .118
        hgt = .50 + .035 * (2 - abs(i - 2))
        z = -.018 * abs(i - 2)
        wood = rgb('#5e4030') * (.86 + .12 * (i % 2) + .05 * (i == 2))
        plate(c, [H + [x - .058, -hgt, z], H + [x + .058, -hgt, z], H + [x - .058, hgt, z], H + [x + .058, hgt, z]], wood, 'frontRb', .045, rows=8, cols=3, rough=.8)
    for yy in (-.36, .36):
        c.pipe([H + [-.30, yy, -.005], H + [0, yy, .040], H + [.30, yy, -.005]], .024, rgb('#3a3844'), 'frontRb', 6, 9, rough=.35, metal=.6)
        for x in (-.24, -.12, 0, .12, .24):
            c.blob(H + [x, yy, .060 - abs(x) * .14], .018, rgb(gold), 'frontRb', 6, 8, rough=.3, metal=.8)
    a = np.linspace(0, 2 * np.pi, 25)
    c.pipe(np.stack([H[0] + np.cos(a) * .185, H[1] + np.sin(a) * .185, H[2] + .036 - np.abs(np.cos(a)) * .022], 1), .016, RED, 'frontRb', 6, rough=.5)
    for s in (1, -1):
        c.blob(H + [s * .070, .035, .034], (.036, .026, .012), rgb('#f0c35a'), 'frontRb', 6, 10, glow=.35)
        c.pipe([H + [s * .02, .055, .040], H + [s * .07, .080, .040], H + [s * .13, .105, .030]], [.010, .016, .004], RED, 'frontRb', 5, 6)
        fang(c, H + [s * .052, -.060, .036], H + [s * .060, -.125, .040], .015, 'frontRb', mirror=False)
        c.pipe([H + [s * .05, .165, .034], H + [s * .085, .25, .036], H + [s * .06, .32, .036]], [.022, .016, .003], RED, 'frontRb', 6, 6)
    c.pipe([H + [-.09, -.052, .034], H + [0, -.072, .040], H + [.09, -.052, .034]], [.006, .015, .006], RED, 'frontRb', 5, 7)
    # The blade, long and curved.
    g = np.array([.545, .635, .30])
    c.pipe([g + [0, -.05, -.17], g + [0, 0, 0], g + [0, .035, .14]], .026, rgb('#1c1824'), 'frontLb', 8, 6, rough=.8)
    for i in range(5):
        t = i / 4
        c.blob(g + [0, -.05 + .085 * t, -.15 + .27 * t], (.030, .016, .012), rgb(cord), 'frontLb', 5, 8, rough=.9)
    c.blob(g + [0, .045, .165], (.075, .070, .016), rgb(gold), 'frontLb', 8, 14, rough=.3, metal=.8)
    q = curve([g + [0, .05, .17], g + [0, .20, .52], g + [0, .47, .86], g + [0, .66, 1.02]], 14)
    V = []
    for i, p in enumerate(q):
        d = unit(q[min(i + 1, 13)] - q[max(i - 1, 0)])
        up = np.array([0, d[2], -d[1]])
        w = .046 * (1 - (i / 13) ** 5 * .97)
        V.append([p + up * w * .8, p + [.013, 0, 0], p - up * w, p - [.013, 0, 0]])
    V, T = grid(np.array(V), True)
    edge = np.tile([0, .3, 1, .3], 14)
    c.plain(V, facing(V, T, lambda m: (m - q[np.argmin(np.linalg.norm(m[:, None] - q[None], axis=2), 1)])), mix(np.tile(rgb('#8f9ab0'), (len(V), 1)), rgb('#ffffff'), edge), 'frontLb', rough=.18, metal=.75, glow=edge * .12)
    c.save(OUT, rough=.8, fuzz=.1)


# --- storm crow -------------------------------------------------------------------------------------------------------

def stormcrow():
    """Black as a cloud, with lightning between its feathers."""
    c = Beast('pit-crow', 'bird', .98)
    head = c.head = np.array([0, 1.02, .20])
    c.cheek = (.24, -.10)
    c.skeleton(root=(0, 0, 0), body=(0, .40, -.02), head=(0, .80, .10), eyes=head, tail=(0, .50, -.34), tip=(0, .46, -.55), backL=(.14, .36, .0), backLb=(.145, .22, -.03), wingL=(.24, .74, .02), wingLb=(.24 + .40, .86, .07))
    c.ball((0, .56, -.03), (.29, .285, .37), 'body', .10, 'body', turn=(-20, 0, 0))
    c.cone((0, .56, -.24), (0, .48, -.50), .16, .06, ('body', 'tail'), .10, 'rump')
    c.cone((0, .70, .04), head - [0, .08, .02], .22, .22, ('body', 'head'), .10, 'body')
    c.ball(head, (.285, .260, .290), 'head', .08, 'head')
    for x, y, z, r in ((0, .40, -.30, .085), (.09, .40, -.30, .070), (-.09, .40, -.30, .070), (.17, .28, -.32, .062), (-.17, .28, -.32, .062), (0, .24, -.42, .07)):
        c.cone(head + [x * .7, .16, -.02], head + [x * 1.6, y - .02, z - .06], r, .006, 'head', .05, 'crest')
    for i in range(9):
        a = (i - 4) * .44
        s = np.array([np.sin(a) * .20, .82, .08 + np.cos(a) * .20])
        c.cone(s, s + [np.sin(a) * .13, -.26, .10 * np.cos(a)], .085, .006, 'body', .05, 'ruff')
    for a, b, r in (((.10, .11, .20), (.31, .20, .10), .050), ((.06, .07, .24), (.24, .10, .22), .040)):
        c.cone(head + a, head + b, r, .006, 'head', .025, 'brow', mirror=True)

    def parts(k, c, P, N):
        g = noise(P + 2., 3.) - .5
        bolt = np.zeros(len(P))
        # Forks of lightning down the breast, straight from bend to bend.
        for q, r in (([(0, .80), (.055, .725), (.025, .70), (.095, .60), (.060, .575), (.135, .44)], .0085), ([(.095, .60), (.150, .565), (.135, .54), (.190, .47)], .006), ([(.055, .725), (.120, .705), (.115, .68), (.180, .64)], .0065),
                     ([(.21, .79), (.255, .70), (.225, .67), (.285, .55)], .0075), ([(.225, .67), (.19, .60)], .005)):
            for (x0, y0), (x1, y1) in zip(q, q[1:]):
                bolt = np.maximum(bolt, stroke(P * [1, 1, 0], [(x0, y0, 0), ((x0 + x1) / 2, (y0 + y1) / 2, 0), (x1, y1, 0)], r, .004) * (P[:, 2] > .0))
        c.bolt = bolt
        return [(smooth(.0, .9, N[:, 1] + g * 1.2) * .7, '#3f4a8a'), (k.on('crest', soft=.03) * smooth(head[1] + .16, head[1] + .36, k.y), '#6f8bff'), (bolt, '#fff27a')]
    p, s = feathered('#262a4a', '#14142a', [parts], blushed=0.)
    c.dress(p, down_relief(), lambda c, P, N, F: (np.zeros(len(P)), c.bolt), triangles=4400, clump=fur_clump(.016))
    c.eye((.62, .10, .78), .074, .070, '#ffe04a', '#262a4a', roll=22, slit=.4, only=('head',))
    beak(c, head + [0, -.040, .21], head + [0, -.11, .73], .104, .110, '#5a5570', '#1c1926', hook=.12)
    legs(c, (.14, .36, .0), (.145, .22, -.03), (.145, .05, .02), .030, '#6a6278', .19, thigh=.11, claw='#ffd84a')
    k = '#252848'
    wing(c, (.24, .74, .02), .40, .50, (.50, .72), (k, '#1c1e3a', '#15162c'), ('#4a5aa8', '#5a78e0', '#fff27a'), count=(8, 8), glow=.0, lift=.16)
    for i in range(7):
        a = (i - 3) / 3
        b = np.array([a * .08, .52, -.44])
        plume(c, b, b + [a * .26, -.05 - abs(a) * .02, -.50 + abs(a) * .08], .072, (0, 1, .1), '#1c1e3a', 'tip' if i % 2 else 'tail', '#5a78e0', n=6, bend=.05)
    # Sparks that jump from a wing to the other.
    for side in (1, -1):
        for a in ([(.42, 1.0, .08), (.52, 1.10, .12), (.55, 1.02, .10), (.68, 1.14, .10)], [(.80, .98, .05), (.90, 1.08, .06), (.94, 1.0, .06), (1.05, 1.09, .02)]):
            c.pipe(np.array(a) * [side, 1, 1], [.013, .011, .010, .002], rgb('#fff7b0'), 'wingL' if side > 0 and a[0][0] < .6 else 'wingLb' if side > 0 else 'wingR' if a[0][0] < .6 else 'wingRb', 4, glow=1.)
    c.save(OUT, fuzz=.7)


# --- small spider -----------------------------------------------------------------------------------------------------

def spider():
    c = Beast('pit-spider', 'sitter', .92)
    feet = []
    for s in (1, -1):
        for a in (.80, .22, -.34, -.92):
            d = np.array([np.cos(a) * s, 0, np.sin(a)])
            hip = np.array([0, .30, .02]) + d * [.15, 0, .17]
            feet.append([hip, hip + d * .30 + [0, .30, 0], hip + d * .58 + [0, -.06, 0], hip + d * .68 + [0, -.30, 0]])
    head = c.head = np.array([0, .34, .24])
    c.skeleton(root=(0, 0, 0), body=(0, .30, 0), head=(0, .32, .12), eyes=head, tail=(0, .34, -.14), tip=(0, .40, -.36), **{f'{b}{i + 2}': p for i, q in enumerate(feet) for b, p in zip(('tail', 'tip', 'end'), q)})
    c.ball((0, .30, .0), (.20, .14, .21), 'body', .06, 'chest')
    c.ball(head, (.185, .160, .165), 'head', .05, 'chest')
    c.ball((0, .43, -.38), (.31, .28, .34), 'tip', .05, 'abdomen', turn=(-16, 0, 0))
    for i, (a, k, b, e) in enumerate(feet):
        t, u, v = f'tail{i + 2}', f'tip{i + 2}', f'end{i + 2}'
        c.cone(a, k, .046, .034, (t, t), .03, 'leg')
        c.cone(k, b, .038, .022, (u, u), .014, 'leg')
        c.cone(b, e, .025, .007, (v, v), .014, 'leg')
        c.ball(k, .042, t, .02, 'knee')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = P.T
        col = mix(np.tile(rgb('#2a1838'), (len(P), 1)), rgb('#5a3074'), smooth(-.2, .9, N[:, 1] + k.wob * 2) * .7)
        ab = k.on('abdomen', soft=.02, rough=.05)
        skull = lambda cx, cy, rx, ry: smooth(1.1, .92, np.sqrt(((np.abs(x) - cx) / rx) ** 2 + ((z - cy) / ry) ** 2))
        up = (N[:, 1] > .15) * ab
        col = mix(col, rgb('#ff8a3c'), ab * smooth(.3, .6, np.sin(z * 26 + np.abs(x) * 6)) * smooth(.55, .0, N[:, 1]))
        # A skull on its back.
        s = np.maximum(skull(0, -.44, .15, .115), smooth(.012, 0, np.maximum(np.abs(x) - .085, np.abs(z + .29) - .06)))
        s = s * (1 - skull(.062, -.425, .042, .038)) * (1 - skull(0, -.352, .018, .022)) * (1 - (np.abs(np.sin(x * 60)) < .25) * (z > -.31))
        col = mix(col, rgb('#ffe9d2'), s * up)
        col = mix(col, rgb('#ff8a3c'), k.on('leg', soft=.02) * smooth(.35, .6, np.sin(y * 30 + np.hypot(x, z) * 20)) * .8)
        c.memo_tones = np.zeros(len(P)), np.zeros(len(P))
        return k.grain(col, .8)
    c.dress(paint, lambda c, P, N, F: (strands(P, F, .014, .06) - .5) * .010, lambda c, P, N, F: c.memo_tones, triangles=6000, size=1024, small=256, sigma=.03, clump=fur_clump(.012, bare=(), width=.05))
    # Bristles: along the legs, a ruff behind the head, around the tail.
    r = np.random.default_rng(5)
    hair = lambda a, d, long, bone, tone='#4a2a5e', w=.008: c.pipe([a - d * .012, a + d * long * .55, a + d * long + np.array([0, -.10, 0]) * long], [w, w * .6, .0006], rgb(tone), bone, 3, rough=.7)
    for i, (a, k, b, e) in enumerate(feet):
        for p, q, bone, r0, r1, m in ((a, k, 'tail', .044, .036, 7), (k, b, 'tip', .037, .023, 9), (b, e, 'end', .024, .010, 5)):
            ax = unit(q - p)
            for j in range(m):
                t = (j + .6) / (m + .3)
                d = unit(np.cross(ax, unit(r.normal(size=3))))
                d = unit(d * [1, .6, 1] + [0, .5, 0] - ax * .45 * (1 if bone != 'tail' else -1))
                hair(p + (q - p) * t + d * (r0 + (r1 - r0) * t) * .8, d, .055 + .035 * r.random(), f'{bone}{i + 2}', ('#4a2a5e', '#ff9a4a')[j % 3 == 1])
    for i in range(16):
        t = i / 15 * 2 * np.pi
        o = np.array([np.sin(t), np.cos(t) * .9, 0])
        hair(np.array([0, .34, .115]) + o * .145, unit(o + [0, .1, .25]), .085 + .03 * r.random(), 'head', ('#6a4080', '#ff9a4a')[i % 4 == 1], .011)
    for i in range(26):
        d = unit(np.array([r.normal(), r.normal() * .8 + .15, -abs(r.normal()) - .35]))
        p = c.on_body(np.array([[0, .43, -.38]]), d[None], -.004, .8)[0]
        hair(p, unit(d + [0, .1, -.3]), .06 + .03 * r.random(), 'tip', '#4a2a5e', .010)
    c.eye((.40, .20, .88), .060, .064, '#ff3b30', '#5a3074', slit=.2, roll=16, only=('chest',))
    for d, r in (((.12, .62, .72), .022), ((.44, .62, .62), .020), ((.78, .34, .55), .018)):
        p = c.on_body(head[None], unit(np.array([d])), .0, .8)[0]
        c.blob(p, r, rgb('#ff3b30'), 'head', 6, 8, rough=.12, glow=.6, mirror=True)
    for x in (.055,):
        c.pipe([head + [x, -.08, .13], head + [x * 1.3, -.13, .20]], [.034, .026], rgb('#3a2050'), 'head', 7, 4, rough=.5, mirror=True)
        fang(c, head + [x * 1.3, -.13, .20], head + [x * .8, -.24, .21], .024, 'head', '#ffd9a0', bend=(.012, 0, .02))
    c.save(OUT, rough=.6, fuzz=.8)


# --- the two oni ------------------------------------------------------------------------------------------------------

def oni(red=True):
    """Two brothers. The red one carries the iron club, the blue one two great cleavers... and one horn less."""
    c = Beast('pit-oni-red' if red else 'pit-oni-blue', 'sitter', 1.70)
    base, deep, light, hair = ('#d8402c', '#8a1a1c', '#ff8a5c', '#f2ead8') if red else ('#3f7fd6', '#1c3a8a', '#7fc0ff', '#2a2440')
    h = c.head = np.array([0, 1.26, .16])
    c.skeleton(root=(0, 0, 0), body=(0, .44, 0), head=(0, 1.02, .08), eyes=h, tail=(0, .5, -.2), backL=(.20, .44, 0), backLb=(.235, .25, .04), frontL=(.44, 1.00, .02), frontLb=(.64, .74, .10))
    # A chest like a door, a belly, short strong legs, arms that touch the knees.
    c.ball((0, .60, .03), (.36, .27, .30), 'body', .10, 'belly')
    c.ball((0, .88, .0), (.42, .25, .28), 'body', .10, 'chest')
    c.ball((.165, .90, .16), (.185, .125, .125), 'body', .05, 'chest', turn=(0, 14, -8), mirror=True)
    c.ball((.36, 1.02, -.02), (.19, .16, .18), ('body', 'frontL'), .08, 'chest', mirror=True)
    c.cone((0, 1.02, .02), h - [0, .06, .06], .20, .19, ('body', 'head'), .08, 'neck')
    c.chain([(.44, 1.00, .0), (.60, .78, .04), (.66, .74, .08)], [.165, .150, .120], ['frontL', 'frontL', 'frontLb'], .06, 'arm', mirror=True)
    c.ball((.535, .90, .05), (.115, .135, .125), 'frontL', .05, 'arm', mirror=True)
    c.cone((.65, .74, .08), (.70, .58, .30), .135, .098, 'frontLb', .06, 'arm', mirror=True)
    c.ball((.705, .555, .35), (.100, .100, .105), 'frontLb', .04, 'hand', mirror=True)
    # Fingers closed around what it holds, the thumb over them.
    hold, along = np.array([.705, .555, .36]), unit(np.array([.05, .52, .85]))
    reach = unit(np.array([.05, -.16, .22]) - along * (np.array([.05, -.16, .22]) @ along))
    out_ = np.cross(along, reach)
    out_ = out_ * np.sign(out_[0])
    ring_ = lambda o, t, r: hold + along * o + (out_ * np.cos(t) + reach * np.sin(t)) * r
    for i in range(4):
        o = (i - 1.5) * .058
        c.chain([ring_(o, -.2, .080), ring_(o * 1.02, .75, .112), ring_(o, 1.7, .110), ring_(o * .95, 2.6, .088)], [.040, .040, .037, .030], ['frontLb'], .012, 'finger', mirror=True)
    c.chain([ring_(.075, 3.6, .085), ring_(.125, 3.0, .110), ring_(.120, 2.2, .118)], [.044, .040, .030], ['frontLb'], .016, 'finger', mirror=True)
    c.chain([(.20, .46, 0), (.245, .28, .05), (.245, .12, .02)], [.185, .140, .110], ['backL', 'backLb', 'backLb'], .06, 'leg', mirror=True)
    c.ball((.255, .075, .10), (.140, .078, .200), 'backLb', .05, 'foot', turn=(0, 10, 0), mirror=True)
    for dx in (-.055, .015, .085):
        c.ball((.262 + dx, .062, .285), (.040, .050, .055), 'backLb', .025, 'foot', mirror=True)
    # Head: heavy jaw, brow, ears, nose.
    c.ball(h, (.285, .265, .265), 'head', .08, 'head')
    c.ball(h + [0, -.12, .07], (.262, .165, .235), 'head', .07, 'jaw')
    c.cone(h + [.045, .090, .235], h + [.21, .150, .165], .062, .050, 'head', .035, 'brow', mirror=True)
    c.ball(h + [0, -.005, .275], (.075, .055, .070), 'head', .035, 'nose')
    c.ball(h + [.052, -.015, .262], (.042, .036, .042), 'head', .025, 'nose', mirror=True)
    c.ball(h + [.185, -.045, .165], (.095, .080, .090), 'head', .06, 'cheek', mirror=True)
    c.cone(h + [.26, .02, -.02], h + [.44, .10, -.08], .070, .008, 'head', .04, 'ear', squash=((.2, 0, 1), .5), mirror=True)
    c.ball(h + [0, -.155, .290], (.150, .042, .10), 'head', .015, 'mouth', op=CUT)
    # A mane.
    rng = np.random.default_rng(5 if red else 9)
    for row, (up, out, long, n) in enumerate(((.20, .12, .30, 7), (.13, .22, .34, 10), (.0, .25, .38, 9))):
        for i in range(n):
            a = .75 + i / (n - 1) * (2 * np.pi - 1.5)
            d = np.array([np.sin(a), 0, np.cos(a)])
            s = h + d * out + [0, up, -.03]
            e = s + d * long * (.62 + .2 * rng.random()) + [0, long * (.45 - .42 * row) * (1 if red else .7), -.06]
            c.cone(s, e, .095, .008, 'head', .045, 'mane')
    for i in range(6):
        x = (i - 2.5) * .075
        c.cone(h + [x, .20, .10], h + [x * 1.5, .36 + .05 * (i % 2), .06], .070, .008, 'head', .04, 'mane')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = k.x, k.y, P[:, 2]
        n = noise(P, 7) * .5 + noise(P, 19) * .5
        col = np.tile(rgb(base), (len(P), 1))
        col = mix(col, rgb(deep), np.clip(smooth(.3, -.8, N[:, 1]) * .6 + smooth(.55, .8, n) * .30, 0, 1))
        col = mix(col, rgb(light), smooth(.35, 1, N[:, 1] + (n - .5)) * .40)
        col = mix(col, rgb(light), k.spot(np.array([0, .60, .30]), (.21, .19, .3), .5, .2) * .35 * (N[:, 2] > .2))
        # Lines of the muscles.
        for pts, r in (([(0, 1.0, 0), (0, .60, 0)], .012), ([(.03, .775, 0), (.18, .765, 0), (.31, .82, 0)], .014), ([(.02, .66, 0), (.16, .655, 0)], .009), ([(.02, .56, 0), (.15, .55, 0)], .009)):
            col = mix(col, rgb(deep), stroke(P * [1, 1, 0], pts, r, .012) * (N[:, 2] > .25) * (z > .1) * .75 * (1 - k.on('arm', 'hand', soft=.02)))
        # War signs: rings on the arms, waves on the shoulders.
        sign = '#ffe2a0' if red else '#e6f6ff'
        arm = k.on('arm', soft=.03)
        ring = np.linalg.norm(np.stack([x, y, z], 1) - np.array([.44, 1.00, .0]), axis=1)
        col = mix(col, rgb('#2a1020') if red else rgb('#0e1840'), arm * (smooth(.012, .006, np.abs(ring - .30)) + smooth(.010, .005, np.abs(ring - .335))) * .9)
        hot = np.zeros(len(P))
        for pts, r in (([(.10, .97, 0), (.20, 1.03, 0), (.30, .98, 0), (.27, .90, 0), (.20, .93, 0)], .013), ([(0, h[1] + .20, 0), (0, h[1] + .10, 0)], .014), ([(.21, h[1] - .02, 0), (.24, h[1] - .11, 0), (.20, h[1] - .20, 0)], .014)):
            hot = np.maximum(hot, stroke(P * [1, 1, 0], pts, r, .006) * (N[:, 2] > .0) * (z > .05))
        hot = hot * (1 - arm)
        col = mix(col, rgb(sign), hot)
        col = mix(col, rgb(deep) * .55, smooth(.02, .0, c.near(P, 'mouth')))
        mane = k.on('mane', soft=.02, rough=.1)
        col = mix(col, mix(np.tile(rgb(hair), (len(P), 1)), rgb(hair) * (.62 if red else 1.9), smooth(.4, .9, strands(P, F, .03, .4))), mane)
        col = mix(col, rgb('#f0d8a0') * .9, smooth(.02, .0, np.linalg.norm(np.stack([(x - .262) % .07 - .035, (y - .075) * 1.4, z - .335], 1), axis=1) - .02) * k.on('foot', soft=.02))
        c.memo_tones = np.zeros(len(P)), hot * .8
        return k.grain(col, .25)

    def relief(c, P, N, F):
        on = smooth(.02, 0, c.near(P, 'mane'))
        return on * ((strands(P, F, .018, .25) - .5) * .016 + (strands(P, F, .05, .35) - .5) * .02) + (1 - on) * ((noise(P, 24) - .5) * .008 + (noise(P, 60) - .5) * .003)
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=8000, clump=lambda c, V, N: (strands(V, c.flow(V, N), .06, .3) - .5) * .022 * smooth(.03, 0, c.near(V, 'mane')))
    c.eye((.40, .06, .90), .060, .052, '#ffd23c' if red else '#7ff0ff', deep, slit=.55, roll=18, only=('head', 'brow', 'cheek', 'jaw'))
    # Claws.
    for i in range(4):
        o = (i - 1.5) * .055
        fang(c, ring_(o, 2.55, .108), ring_(o, 3.05, .082), .020, 'frontLb', '#3a2620' if red else '#1c2038')
    # Fangs from below, teeth.
    for x, l, r in ((.115, .125, .030), (.055, .050, .018), (.015, .040, .015)):
        z = .335 - x * .45
        fang(c, h + [x, -.185, z - .02], h + [x * 1.08, -.185 + l, z + .01], r, 'head', bend=(.006, 0, .012))
    fang(c, h + [.075, -.115, .300], h + [.078, -.170, .315], .016, 'head')
    # Horns: two for one, one in the middle of the brow for the other.
    def horn(a, b, m, r, mirror):
        p = curve([a, m, b], 11)
        V, T = tube(p, r * (1 - np.linspace(0, 1, 11) ** 1.4 * .96) * (1 + .05 * np.sin(np.arange(11) * 2.6)), 10)
        t = np.repeat(np.linspace(0, 1, 11), 10) if len(V) == 110 else np.linalg.norm(V - p[0], axis=1) / np.linalg.norm(p[-1] - p[0])
        c.plain(V, facing(V, T, lambda m: m - p[np.argmin(np.linalg.norm(m[:, None] - p[None], axis=2), 1)]), mix(np.tile(rgb('#4a2a22'), (len(V), 1)), rgb('#ffe6b0'), np.clip(t, 0, 1) ** .7), 'head', rough=.32, mirror=mirror)
    if red:
        horn(h + [.125, .20, .10], h + [.30, .58, .10], h + [.27, .33, .14], .072, True)
    else:
        horn(h + [0, .20, .16], h + [0, .66, .22], h + [0, .42, .30], .080, False)
        horn(h + [.19, .17, .04], h + [.30, .34, .02], h + [.27, .24, .05], .045, True)
    # Tiger skin with a belt of rope and gourds.
    n = 96
    a = np.linspace(0, 2 * np.pi, n + 1)[:-1]
    rows = []
    zig = .040 * np.abs((np.arange(n) % 6) - 3) / 3 + .03 * np.sin(a * 3)
    for t in np.linspace(0, 1, 9):
        r = .345 + .055 * t
        rows.append(np.stack([np.sin(a) * r * 1.06, .52 - t * (.215 + zig), np.cos(a) * r * .94 + .015], 1))
    R = np.array(rows)
    V, T = grid(np.concatenate([R, R[::-1] * [.93, 1, .93]]), True)
    for _ in range(1):
        pass
    # Stripes that taper: from the belt down and from the hem up, never the same twice.
    A_, q = np.tile(a, 18), (.52 - V[:, 1]) / .235
    st = 0.
    for i in range(15):
        at, up = i / 15 * 2 * np.pi + .13 * np.sin(i * 7.), i % 2
        dist = np.abs((A_ - at - .16 * np.sin(q * 3. + i * 2.) + np.pi) % (2 * np.pi) - np.pi)
        st = np.maximum(st, smooth(.022, .0, dist - .078 * np.clip(q if up else 1.05 - q, 0, 1) ** .8))
    tiger = mix(np.tile(rgb('#f2a93a') if red else rgb('#e8e2d6'), (len(V), 1)), rgb('#2a1a18'), st)
    f = V[T].mean(1)
    mid = f * [.965, 1, .965]
    outer = np.hypot(f[:, 0] / 1.06, (f[:, 2] - .015) / .94) > np.interp(f[:, 1], [.26, .52], [.386, .334])
    T = facing(V, T, lambda m: (m - [0, 0, .015]) * [1, 0, 1] * np.where(outer, 1, -1)[:, None])
    legsw = np.zeros((len(V), len(c.bones)))
    low = smooth(.46, .28, V[:, 1]) * .55 * smooth(.02, .16, np.abs(V[:, 0]))
    legsw[:, c.bones.index('body')] = 1 - low
    for i, b in ((1, 'backL'), (-1, 'backR')):
        legsw[:, c.bones.index(b)] = low * (np.sign(V[:, 0]) == i)
    c.plain(V, T, tiger, None, skin=legsw, rough=.95)
    band(c, (0, .525, .015), (.372, .335), '#7a4a26' if red else '#2c3352', 'body', .034, .04, 34, rough=.7)
    c.blob((0, .525, .355), (.070, .060, .030), GOLD, 'body', 8, 12, rough=.25, metal=.85)
    # Beads of skulls... small ones, white: they only scare.
    for i in range(9):
        t = (i - 4) * .27
        p = c.on_body(np.array([[0, .98, -.02]]), unit(np.array([[np.sin(t), -.16 * np.cos(t) - .06, np.cos(t)]])), .032, .9, ('arm', 'hand', 'jaw', 'mane', 'head'))[0]
        r = .046 if i != 4 else .066
        c.blob(p, (r, r * 1.02, r * .9), rgb('#f3e7d0'), 'body', 8, 11, rough=.6)
        fwd = unit(np.array([np.sin(t), 0, np.cos(t)]))
        sd = np.array([fwd[2], 0, -fwd[0]])
        for s in (-1, 1):
            c.blob(p + fwd * r * .78 + sd * s * r * .36 + [0, r * .06, 0], r * .25, rgb('#2a1418'), 'body', 5, 6, rough=.9)
    for bone, p, q, r in (('frontLb', (.665, .69, .16), (.690, .62, .255), .126), ('backLb', (.245, .19, .035), (.245, .13, .022), .128)):
        p, q = np.array(p), np.array(q)
        V, T = tube(np.array([p, (p + q) / 2, q]), np.array([r, r * 1.02, r * .96]), 14)
        c.plain(V, facing(V, T, lambda m: m - (p + q) / 2), rgb('#c9963c') if red else rgb('#aab4c8'), bone, rough=.3, metal=.8, mirror=True)
    if red:
        # The iron club: eight sides, studs in rows.
        g = np.array([.705, .555, .36])
        d = unit(np.array([.05, .52, .85]))
        c.pipe([g - d * .30, g + d * .18], [.036, .040], rgb('#4a2c1c'), 'frontLb', 8, 5, rough=.8)
        c.blob(g - d * .32, .058, GOLD, 'frontLb', 8, 10, rough=.3, metal=.8)
        p = np.array([g + d * t for t in (.16, .20, .55, .95, 1.10, 1.14)])
        V, T = tube(p, np.array([.060, .085, .118, .150, .145, .08]), 8)
        c.plain(V, facing(V, T, lambda m: m - g - ((m - g) @ d)[:, None] * d + d * .02 * ((m - g) @ d - .6)[:, None]), rgb('#3a3a48'), 'frontLb', rough=.38, metal=.6)
        s = unit(np.cross(d, [1, 0, 0])); u = np.cross(d, s)
        for j, t in enumerate((.30, .46, .62, .78, .94)):
            r = np.interp(t, [.2, .95], [.082, .142])
            for i in range(6):
                b = (i + .5 * (j % 2)) / 6 * 2 * np.pi
                o = s * np.cos(b) + u * np.sin(b)
                c.pipe([g + d * t + o * r * .9, g + d * t + o * (r + .055)], [.032, .004], rgb('#e8c26a'), 'frontLb', 7, rough=.3, metal=.8)
        for t in (.21, 1.05):
            V, T = tube(np.array([g + d * (t - .02), g + d * (t + .02)]), np.array([1, 1]) * (np.interp(t, [.2, 1.05], [.095, .158])), 14)
            c.plain(V, facing(V, T, lambda m: m - g - d * t), GOLD, 'frontLb', rough=.28, metal=.8)
    else:
        # Two cleavers, wide as a door.
        for sg, bone in ((1, 'frontLb'), (-1, 'frontRb')):
            g = np.array([.705 * sg, .555, .36])
            d = unit(np.array([.10 * sg, .50, .86]))
            c.pipe([g - d * .20, g + d * .14], .038, rgb('#2c3352'), bone, 8, 4, rough=.85)
            c.blob(g - d * .22, .050, rgb('#c8d2e6'), bone, 7, 9, rough=.3, metal=.8)
            up = unit(np.cross([sg * 1., 0, 0], d)) * sg
            t = np.array([0, .10, .30, .60, .80, .86])
            lo = np.array([-.05, -.10, -.14, -.17, -.17, -.06])
            hi = np.array([.05, .075, .080, .095, .150, .230])
            ring = []
            for q, a0, b0 in zip(t, lo, hi):
                m = g + d * (.14 + q)
                ring.append([m + up * b0, m + np.array([.024, 0, 0]) + up * (b0 * .3), m + up * a0, m - np.array([.024, 0, 0]) + up * (b0 * .3)])
            V, T = grid(np.array(ring), True)
            cap = [[0, 1, 2], [0, 2, 3], [20, 21, 22], [20, 22, 23]]
            T = np.concatenate([T, cap])
            mid = g + d * .55 + up * -.02
            edge = np.tile([.2, .1, 1, .1], 6)
            T = facing(V, T, lambda m: (m - mid) * [30, 1, 1])
            c.plain(V, T, mix(np.tile(rgb('#5a6684'), (len(V), 1)), rgb('#f2f8ff'), edge), bone, rough=.22, metal=.7, glow=edge * .15)
            for q in (.55, .70):
                c.pipe([g + d * (.14 + q) + up * .01 + [.034, 0, 0], g + d * (.14 + q) + up * .01 - [.034, 0, 0]], .026, rgb('#1c2038'), bone, 9, rough=.4, metal=.6)
    c.save(OUT, rough=.62, fuzz=.30)


ALL = dict(lantern=lantern, umbrella=umbrella, foxfire=foxfire, armour=armour, crow=stormcrow, spider=spider, oni_red=oni, oni_blue=lambda: oni(False))
if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != 'fast']
    OUT = args[0]
    for n in args[1:] or ALL:
        sky._NETS.clear()
        ALL[n]()

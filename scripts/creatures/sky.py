"""
Pets and familiars of air, water and fire: cranes, crow, uguisu, baby dragon, koi, little lights.

    python scripts/creatures/sky.py out/ [name ...] [fast]        then        node scripts/creatures/pack.mjs out/*.glb
"""
import sys

from beast import *
import folk
from paws import antlers, along_tail, blossom, blush, flame, jewel, lips, nose, tail_bones, tail_shape

# --- birds ------------------------------------------------------------------------------------------------------------


def feather(t):
    return np.minimum(1, (t + .12) * 3.2) * (1 - np.clip((t - .72) / .28, 0, 1) ** 2.4)


def plume(c, a, b, wide, up, color, bone, edge=None, n=5, bend=0., **k):
    c.leaf(a, b, wide, up, rgb(color) if isinstance(color, str) else color, bone, n=n, bend=bend, fold=.16, thick=.008, edge=edge, shape=feather, across=(-1, 0, 1), rough=k.pop('rough', .7), **k)


def wing(c, at, arm, hand, long, colors, edges=None, count=(7, 6), own=0., glow=0., lift=.10):
    """
    A wing spread out to the side (+x, and its twin). `at`: shoulder; `arm`, `hand`: lengths; `long`: of the feathers at the shoulder and at the tip.
    colors: small feathers, flight feathers of the arm, of the hand. The game folds it (petMotion.ts).
    """
    at = np.asarray(at, float)
    wrist = at + [arm, lift * .7, .05]
    end = wrist + [hand, lift * .3, -.04]
    c.pipe([at - [.04, 0, 0], (at + wrist) / 2 + [0, .01, .03], wrist], [.050, .052, .040], rgb(colors[0]), 'wingL', 7, 6, own=own, mirror=True)
    c.pipe([wrist, (wrist + end) / 2 + [0, 0, .02], end], [.040, .030, .010], rgb(colors[0]), 'wingLb', 7, 5, own=own, mirror=True)
    up = np.array([0, 1, .12])
    e = edges or (None, None, None)
    # Flight feathers of the arm, then of the hand, fanned out.
    for i in range(count[0]):
        t = (i + .3) / count[0]
        p = at + (wrist - at) * t
        d = unit([.10 + .25 * t, -.05, -1])
        plume(c, p - [0, .012 + .002 * (i % 2), 0], p + d * (long[0] + (long[1] - long[0]) * t * .5), .062 + .012 * t, up, colors[1], 'wingL', e[1], bend=.05, own=own, glow=glow, mirror=True)
    for i in range(count[1]):
        t = i / (count[1] - 1)
        p = wrist + (end - wrist) * (t * .92 + .02)
        a = -np.pi / 2 + .32 + t * 1.02
        d = np.array([np.cos(a), -.03 + .06 * t, np.sin(a)])
        plume(c, p - [0, .010 + .002 * (i % 2), 0], p + d * (long[0] * .5 + long[1] * .5 + long[1] * .28 * np.sin(np.pi * t)), .055, up, colors[2], 'wingLb', e[2], bend=.05, own=own, glow=glow, mirror=True)
    # Two rows of small feathers over them.
    for row, (k, w, y) in enumerate(((.56, .056, .022), (.32, .050, .040))):
        n = count[0] + count[1] - 4 - row
        for i in range(n):
            t = i / (n - 1)
            q = t * (arm + hand * .72)
            on_arm = q < arm
            p = at + (wrist - at) * (q / arm) if on_arm else wrist + (end - wrist) * ((q - arm) / hand)
            a = -np.pi / 2 + .12 + max(0, t - .45) * 1.3
            d = np.array([np.cos(a), -.04, np.sin(a)])
            plume(c, p + [0, y, .02], p + d * long[0] * k * (1 - .25 * t) + [0, y * .5, 0], w, up, colors[0], 'wingL' if on_arm else 'wingLb', e[0], n=4, bend=.07, own=own, mirror=True)


def beak(c, base, tip, w, h, color, dark=None, hook=0., bone='head', gape=.16):
    base, tip = np.asarray(base, float), np.asarray(tip, float)
    d = tip - base
    n, m = 9, 12
    a = np.linspace(0, 2 * np.pi, m + 1)[:-1]
    for low in (0, 1):
        rows, cols, mids = [], [], []
        for t in np.linspace(0, 1, n):
            k = (1 - t) ** .62 if not low else (1 - t) ** .8
            mid = base + d * (t if not low else t * .90) - np.array([0, hook * t ** 2.2 * (1 if not low else .5) + (low * h * gape * 2.2), 0])
            mids.append(mid)
            rows.append(mid + np.stack([np.cos(a) * w * max(k, .06), np.sin(a) * h * max(k, .06) * (1 if not low else .55), a * 0], 1))
            cols.append(np.tile(mix(rgb(color), rgb(dark or color), smooth(.25, 1, t) * (1 if dark else 0)) * (.86 if low else 1), (m, 1)))
        rows.insert(0, np.tile(base + [0, -low * h * .3, 0], (m, 1))); cols.insert(0, cols[0])
        V, T = grid(np.array(rows), True)
        # Away from the line in its middle, which bends down with the hook: a straight one leaves the tip inside out.
        fine = curve(np.array(mids), 60)
        T = facing(V, T, lambda q: q - fine[np.argmin(np.linalg.norm(q[:, None] - fine[None], axis=2), 1)])
        c.plain(V, T, np.concatenate(cols), bone, rough=.38)


def legs(c, hip, knee, foot, r, color, toes=.13, thigh=None, claw='#2a2430'):
    """Thin legs with three toes in front and one behind."""
    hip, knee, foot = (np.array(p, float) for p in (hip, knee, foot))
    col = rgb(color)
    if thigh:
        c.cone(hip + [0, .05, .02], knee + (hip - knee) * .30, thigh, r * 1.5, 'backL', .07, 'thigh', mirror=True)
    c.pipe([hip, knee], [r * 1.25, r], col, 'backL', 7, 4, rough=.5, mirror=True)
    c.blob(knee, r * 1.45, col, 'backLb', 6, 8, rough=.5, mirror=True)
    p = curve([knee, (knee + foot) / 2 + [0, 0, .004], foot], 7)
    rr = r * (1 + .08 * np.sin(np.arange(7) * 3.1))
    V, T = tube(p, rr, 7)
    c.plain(V, facing(V, T, lambda m: m - p[np.argmin(np.linalg.norm(m[:, None] - p[None], axis=2), 1)]), col, 'backLb', rough=.5, mirror=True)
    for a, k in ((-.52, 1), (0, 1.15), (.52, 1), (np.pi - .1, .62)):
        d = np.array([np.sin(a), 0, np.cos(a)]) * toes * k
        q = [foot + [0, .006, 0], foot + d * .5 + [0, r * .9, 0], foot + d + [0, -foot[1] + r * .75, 0]]
        c.pipe(q, [r * .95, r * .85, r * .62], col, 'backLb', 6, 5, rough=.5, mirror=True)
        c.pipe([q[2], q[2] + d / np.linalg.norm(d) * r * 1.9 - [0, r * .4, 0]], [r * .55, r * .08], rgb(claw), 'backLb', 5, rough=.3, mirror=True)


def down_relief(big=.006, size=.056):
    """Small feathers laid one on the other."""
    fur = fur_relief(.004, .006)

    def fn(c, P, N, F):
        return fur(c, P, N, F) + overlap(P, N, F, size) * big * smooth(.02, .12, np.minimum(c.near(P, *[t for t in ('mask',) if t in c.tags]), 9))
    return fn


_NETS = {}


def overlap(P, N, F, size, long=1.25):
    """Rows of rounded scales or feathers: 0 at the border, 1 in the middle, each over the next one."""
    from scipy.spatial import cKDTree
    if (size, len(P)) not in _NETS:
        # Places spread evenly on the skin: thrown at random, thinned, then pushed apart until they sit like tiles.
        rng = np.random.default_rng(7)
        pool = P[rng.permutation(len(P))[:60000]]
        tree, free, g = cKDTree(pool), np.ones(len(pool), bool), []
        for i in range(len(pool)):
            if free[i]:
                g.append(pool[i])
                free[tree.query_ball_point(pool[i], size * .72)] = False
        g = np.array(g)
        for _ in range(8):
            i = cKDTree(g).query(pool)[1]
            n = np.maximum(np.bincount(i, minlength=len(g)), 1)
            m = np.stack([np.bincount(i, pool[:, a], len(g)) for a in range(3)], 1) / n[:, None]
            g = pool[tree.query(m)[1]]
        _NETS[size, len(P)] = cKDTree(g)
    net = _NETS[size, len(P)]
    d, i = net.query(P, k=8)
    r = P[:, None] - net.data[i]
    along = (r * F[:, None]).sum(2)
    across = np.sqrt(np.maximum((r ** 2).sum(2) - along ** 2, 0))
    e = np.sqrt((across / (size * .60)) ** 2 + (along / (size * long * .62)) ** 2)
    # The one that starts most forward lies over the others.
    j = np.where(e < 1, along, 9).argmin(1)
    k = np.arange(len(P))
    inside = np.clip(1 - e[k, j], 0, 1)
    return np.where(e.min(1) < 1, np.minimum(1, inside * 3.2) ** .7 * (.72 + .28 * np.clip(along[k, j] / size + .5, 0, 1)), .0)


def feathered(base, low, parts=(), own=False, blushed=.4, line=None):
    """`parts`: functions (k, c, P, N) -> list of (mask, colour)."""
    def paint(c, P, N, F):
        k = Coat(c, P, N, F, lock=.04)
        col = np.tile(rgb(base), (len(P), 1))
        mine = np.ones(len(P))
        m = smooth(.1, -.7, N[:, 1] + k.wob) * .55
        col = mix(col, rgb(low), m)
        rows = overlap(P, N, F, .056)
        col = col * (.92 + .08 * smooth(0, .5, rows))[:, None]
        for fn in parts:
            for m, color in fn(k, c, P, N):
                m = np.clip(m, 0, 1)
                col, mine = mix(col, rgb(color), m), mine * (1 - m)
        if blushed:
            h = c.head
            d = ((k.x - c.cheek[0]) / .062) ** 2 + ((k.y - h[1] - c.cheek[1]) / .036) ** 2
            col = mix(col, rgb('#ff8f86'), np.exp(-d) * blushed * (k.z > h[2] - .02))
        c.memo_tones = (mine if own else mine * 0), np.zeros(len(P))
        return k.grain(col, .6)
    return paint, lambda c, P, N, F: c.memo_tones


def crane_body(name, size=.52):
    c = Beast(name, 'bird', size)
    head = c.head = np.array([0, 1.66, .27])
    c.cheek = (.12, -.055)
    c.skeleton(root=(0, 0, 0), body=(0, .72, -.02), head=(0, 1.10, .24), eyes=head, tail=(0, .90, -.36), tip=(0, .86, -.52), backL=(.115, .70, -.03), backLb=(.12, .40, -.07), wingL=(.17, .98, .12), wingLb=(.17 + .30, 1.05, .17))
    c.ball((0, .87, -.06), (.255, .235, .36), 'body', .10, 'body', turn=(-14, 0, 0))
    c.ball((0, .95, .14), (.19, .20, .19), 'body', .10, 'body')
    c.cone((0, .93, -.26), (0, .90, -.50), .15, .05, ('body', 'tail'), .10, 'rump')
    line = [(0, 1.0, .20), (0, 1.16, .32), (0, 1.32, .315), (0, 1.48, .245), (0, 1.60, .24)]
    c.chain(line, [.135, .098, .082, .080, .095], [('body')] + ['head'] * 4, .07, 'neck')
    c.ball(head, (.172, .160, .180), 'head', .06, 'head')
    c.ball(head + [.06, -.035, .06], (.10, .085, .10), 'head', .06, 'head', mirror=True)
    c.ball(head + [0, .128, .0], (.095, .045, .110), 'head', .025, 'cap')
    for i in range(5):  # down at the base of the neck
        a = (i - 2) * .55
        s = np.array([np.sin(a) * .10, 1.02, .16 + np.cos(a) * .13])
        c.cone(s, s + [np.sin(a) * .06, -.16, .05 * np.cos(a)], .055, .006, 'body', .045, 'ruff')
    return c


def crane_parts(cap, dark):
    def fn(k, c, P, N):
        h = c.head
        throat = k.on('neck', soft=.05) * smooth(-.25, .2, N[:, 2] + k.wob * 2) * smooth(1.20, 1.27, k.y + k.wob)
        throat = np.maximum(throat, k.on('head', soft=.03) * smooth(h[1] - .055, h[1] - .085, k.y + k.wob * .3) * smooth(h[2] + .16, h[2] + .10, P[:, 2]))
        return [(throat, dark), (k.on('cap', soft=.022, rough=.15), cap)]
    return fn


def crane(name, tones, size, eye, beaks, leg, wings, edges=None, plumes='#20222c', legend=False, own=0., glow=0., extra=None):
    c = crane_body(name, size)
    p, s = tones
    c.dress(p, down_relief(), s, triangles=4600, clump=fur_clump(.010))
    c.eye((.62, .06, .79), .058, .068, eye, '#f4f2ee', roll=6)
    h = c.head
    beak(c, h + [0, -.010, .15], h + [0, -.055, .47], .044, .040, beaks[0], beaks[1])
    c.blob(h + [.026, .008, .235], (.006, .006, .016), INK, 'head', 4, 6, mirror=True)
    legs(c, (.115, .72, -.03), (.12, .40, -.07), (.12, .025, -.03), .021, leg, .15, thigh=.085)
    wing(c, (.17, .98, .12), .30, .30, (.36, .44), wings, edges, own=0., glow=glow)
    # The black plumes that fall over the tail.
    n = 9 if legend else 7
    for i in range(n):
        a = (i - (n - 1) / 2) / ((n - 1) / 2)
        b = np.array([a * .08, .96 - abs(a) * .03, -.33])
        long = (.62 if legend else .36) * (1 - .22 * abs(a))
        plume(c, b, b + [a * (.30 if legend else .16), (.10 if legend else -.18) - abs(a) * (.16 if legend else .05), -long], .060, (0, 1, -.35), plumes, 'tail' if i % 2 else 'tip', edges[2] if legend else None, n=7, bend=.22, glow=glow)
    if extra:
        extra(c)
    c.save(OUT, fuzz=.6)


def crane_star(c):
    at = c.collar((0, 1.075, .235), (0, 1, .55), 'body', '#4a6fd0', radius=.020, bell=False, outside=('ruff',), n=22)
    star(c, at + [0, -.05, .035], .060, 'body', '#8fb4ff')


def star(c, at, r, bone, color, glow=.35):
    """A star with four points."""
    n = 16
    a = np.linspace(0, 2 * np.pi, n + 1)[:-1]
    k = np.abs(np.cos(2 * a)) ** 3.2 * .78 + .22
    ring = np.stack([np.sin(a) * r * k, np.cos(a) * r * k, a * 0], 1) + at
    V = np.concatenate([ring, [at + [0, 0, r * .3], at - [0, 0, r * .3]]])
    T = [[i, (i + 1) % n, n] for i in range(n)] + [[(i + 1) % n, i, n + 1] for i in range(n)]
    c.plain(V, outward(V, np.array(T), at), rgb(color), bone, rough=.25, glow=glow)


def lucky_knot(c):
    at = c.collar((0, 1.075, .235), (0, 1, .55), 'body', '#d2323c', radius=.022, bell=False, outside=('ruff',), n=22)
    at = at + [0, -.01, .03]
    # A mizuhiki knot: three loops red, white and gold, and a plum blossom.
    for r, color in ((.090, '#d2323c'), (.068, '#fff6ea'), (.046, '#e8b04a')):
        for s in (1, -1):
            a = np.linspace(-.6, 2 * np.pi - 1.3, 12)
            p = np.stack([s * (r * .95 - np.cos(a) * r * .95), np.sin(a) * r * .62, a * 0 + .004], 1) + at
            c.pipe(p, .0095, rgb(color), 'body', 5, rough=.35, metal=.4 if color == '#e8b04a' else 0)
        c.pipe([at, at + [r * .5, -r * 1.5, .01]], .0085, rgb(color), 'body', 5, 4, rough=.35, mirror=True)
    blossom(c, at + [0, 0, .014], .055, (0, .1, 1), 'body', color='#ff6f86', heart='#ffd76a')


def crane_gemini():
    crane('crane', feathered('#ffffff', '#c9cfe2', [crane_parts('#d8323a', '#262835')], own=True), .52, '#b5452e', ('#c9b36a', '#7d6a3a'), '#4a4650', ('#fbfaf6', '#fbfaf6', '#262835'), extra=crane_star)


def lucky_crane():
    crane('ltd_lucky_crane', feathered('#fffdf8', '#f3d9c4', [crane_parts('#e0303a', '#30242c')]), .54, '#c4452e', ('#e8a23c', '#c06a24'), '#c8443a', ('#fffaf0', '#fff3e0', '#d2323c'), edges=(None, '#ffd9b0', '#8c1c28'), plumes='#c42f3a', extra=lucky_knot)


def crane_legend():
    def crown(c):
        h = c.head
        for i in range(5):
            a = (i - 2) * .34
            b = h + [np.sin(a) * .05, .150, -.03]
            t = b + np.array([np.sin(a) * .30, .34 - abs(a) * .12, -.16])
            plume(c, b, t, .024, (0, .3, 1), '#ffd35a', 'head', '#fff3c0', n=6, bend=-.12, glow=.45)
            c.blob(t, .024, rgb('#ff8a4a'), 'head', 6, 8, glow=.6, rough=.3)
        at = c.collar((0, 1.075, .235), (0, 1, .55), 'body', '#e8b04a', radius=.026, bell=False, outside=('ruff',), n=22)
        star(c, at + [0, -.06, .035], .080, 'body', '#ffe08a', .7)
        # Eyes at the end of the long plumes.
        for i in range(9):
            a = (i - 4) / 4
            long = .62 * (1 - .22 * abs(a))
            p = np.array([a * .38, 1.06 - abs(a) * .19, -.33 - long * .93])
            c.blob(p + [0, .012, 0], (.040, .014, .052), rgb('#ff8a4a'), 'tail' if i % 2 else 'tip', 6, 9, glow=.55, rough=.3)
            c.blob(p + [0, .020, 0], (.020, .014, .027), rgb('#fff0a8'), 'tail' if i % 2 else 'tip', 6, 8, glow=.9, rough=.3)
        # A ring of light behind the head.
        a = np.linspace(0, 2 * np.pi, 33)
        c.pipe(np.stack([np.cos(a) * .30, np.sin(a) * .30, a * 0 - .12], 1) + h, .013, rgb('#ffdf86'), 'head', 6, rough=.4, glow=.9)
    crane('crane-legend', feathered('#ffffff', '#f0cf8e', [crane_parts('#ffb52e', '#8c5a1c')], own=True), .53, '#ffb52e', ('#f2b63c', '#b9761c'), '#c88a2c',
          ('#fffaf0', '#ffe7ad', '#f0b43a'), edges=(None, '#f7c65a', '#fff0b4'), plumes='#efb032', legend=True, glow=.18, extra=crown)


def crow(legend=False):
    c = Beast('crow-legend' if legend else 'crow', 'bird', .60)
    head = c.head = np.array([0, 1.04, .13])
    c.cheek = (.24, -.10)
    c.skeleton(root=(0, 0, 0), body=(0, .36, -.02), head=(0, .80, .06), eyes=head, tail=(0, .50, -.34), tip=(0, .44, -.52), backL=(.14, .32, .0), backLb=(.145, .18, -.03), wingL=(.26, .72, .04), wingLb=(.26 + .26, .79, .09))
    c.ball((0, .52, -.03), (.315, .30, .345), 'body', .10, 'body', turn=(-16, 0, 0))
    c.cone((0, .52, -.24), (0, .46, -.46), .17, .07, ('body', 'tail'), .10, 'rump')
    c.cone((0, .68, .02), head - [0, .10, .02], .24, .26, ('body', 'head'), .10, 'body')
    c.ball(head, (.345, .315, .325), 'head', .08, 'head')
    c.ball(head + [.14, -.10, .10], (.17, .15, .17), 'head', .10, 'head', mirror=True)
    for x, y, z, r in ((0, .52, -.10, .075), (.07, .46, -.13, .065), (-.07, .46, -.13, .065), (.12, .37, -.19, .055), (-.12, .37, -.19, .055)):  # a ruffled crest
        c.cone(head + [x * .8, .25, .02], head + [x * 1.5, y - .02, z - .06], r, .006, 'head', .05, 'crest')
    for i in range(6):
        a = (i - 2.5) * .42
        s = np.array([np.sin(a) * .20, .76, .05 + np.cos(a) * .20])
        c.cone(s, s + [np.sin(a) * .07, -.20, .05 * np.cos(a)], .075, .006, 'body', .055, 'ruff')
    c.cone(head + [.24, -.12, .0], head + [.40, -.22, -.10], .09, .006, 'head', .06, 'cheek', mirror=True)
    violet = '#7f7ab8' if not legend else '#c9a04a'

    def parts(k, c, P, N):
        # Black feathers have blue and violet in them.
        g = noise(P + 2., 3.) - .5
        m = smooth(.0, .9, N[:, 1] + g * 1.2) * .6
        q = [(m, '#b9c4ff' if not legend else '#c0b4ff'), (k.on('crest', soft=.03) * smooth(head[1] + .30, head[1] + .46, k.y), violet)]
        return q
    p, s = feathered('#e9e6f6', '#8a86a8', [parts], own=True, blushed=.35)
    # The tint of the owner is very dark: the light parts of the picture keep the shape readable.
    def keep(c, P, N, F):
        own, shine = s(c, P, N, F)
        return np.maximum(own, .72), shine
    c.dress(p, down_relief(), keep, triangles=4600, clump=fur_clump(.014))
    c.eye((.50, .03, .86), .086, .100, '#8fb0ff' if not legend else '#ffb52e', '#3a3848', roll=8, slit=.15)
    beak(c, head + [0, -.045, .27], head + [0, -.13, .60], .100, .088, '#5a5666', '#2c2a36', hook=.05)
    for x in (.045, -.045):  # bristles at the base
        plume(c, head + [x, .02, .27], head + [x * 1.3, -.01, .42], .026, (0, 1, .4), '#33313f', 'head', n=4)
    legs(c, (.14, .32, .0), (.145, .18, -.03), (.145, .03, .01), .026, '#8d7a80' if not legend else '#d0a24a', .15, thigh=.11)
    k = '#2f2e40'
    wing(c, (.26, .72, .04), .26, .28, (.34, .42), (k, '#26253a', '#1f1e30'), ('#4a4866', '#4d4a78', '#5f5a96' if not legend else '#e0a83a'))
    for i in range(5):
        a = (i - 2) / 2
        b = np.array([a * .07, .50, -.40])
        plume(c, b, b + [a * .15, -.06 - abs(a) * .02, -.38 + abs(a) * .05], .062, (0, 1, .1), '#26253a', 'tip' if i % 2 else 'tail', '#5f5a96' if not legend else '#e0a83a', n=6, bend=.05)
    if legend:
        # The great tengu: a red mask on the side of the head, the little black hat, the cord with pompoms, a fan of feathers.
        m = head + np.array([.235, .19, .11])
        n = unit([.62, .55, .40])
        side = unit(np.cross([0, 1, 0], n)); up = np.cross(n, side)
        red = rgb('#d0302c')
        rows = 8
        t = np.linspace(0, 1, rows); a = np.linspace(0, 2 * np.pi, 19)[:-1]
        V = np.array([m + n * (.055 * np.cos(q * np.pi / 2) - .02) + side * np.outer(np.cos(a), [np.sin(q * np.pi / 2) * .125])  + up * np.outer(np.sin(a), [np.sin(q * np.pi / 2) * .150]) for q in t])
        W, T = grid(V, True)
        c.plain(W, facing(W, T, lambda q: q - m + n * .1), red, 'head', rough=.28)
        c.pipe([m + n * .03, m + n * .14 + up * .015, m + n * .25 + up * .05], [.038, .030, .022], red, 'head', 9, 7, rough=.28)
        for s in (1, -1):
            c.blob(m + n * .032 + side * s * .055 + up * .030, (.024, .017, .024), rgb('#ffe9a8'), 'head', 6, 8, rough=.3, glow=.2)
            c.pipe([m + n * .045 + side * s * .015 + up * .052, m + n * .035 + side * s * .06 + up * .085, m + n * .005 + side * s * .112 + up * .075], [.020, .022, .006], rgb('#f6efe2'), 'head', 6, 6)
        c.pipe([m + n * .035 - side * .05 - up * .085, m + n * .045 - up * .072, m + n * .035 + side * .05 - up * .085], .010, rgb('#3a1014'), 'head', 5, 5)
        hat = head + [-.06, .315, .10]
        V, T = tube(np.array([hat, hat + [0, .015, 0], hat + [-.01, .115, 0], hat + [-.01, .135, 0]]), np.array([.095, .100, .070, .045]), 8)
        c.plain(V, facing(V, T, lambda q: q - hat - [0, .06, 0]), rgb('#23202c'), 'head', rough=.3)
        for s in (1, -1):
            c.pipe([hat + [s * .09, .02, .03], head + [s * .30, .02, .16], head + [s * .20, -.24, .20]], .009, rgb('#c8323c'), 'head', 5, 9)
        at = c.collar((0, .745, .07), (0, 1, .25), 'body', '#c8952e', radius=.034, bell=False, outside=('ruff', 'cheek'))
        for x, y, z in ((0, -.05, .03), (.15, -.0, -.02), (-.15, -.0, -.02)):
            c.blob(at + [x, y, z], .062, rgb('#e8542f'), 'body', 8, 11, rough=.9)
        h2 = np.array([.17, .33, .36])  # the fan, held in front by the body
        c.pipe([h2 + [.02, -.15, 0], h2 + [0, .02, 0]], .016, rgb('#6b4a2c'), 'body', 7, 3)
        for i in range(7):
            a = (i - 3) * .33
            plume(c, h2 + [0, .0, .002 * i], h2 + [np.sin(a) * .25, np.cos(a) * .27, .01 * i - .02], .058, (0, 0, 1), '#fbf5e6', 'body', '#d0302c', n=6)
        c.blob(h2, .030, GOLD, 'body', 7, 9, metal=.7, rough=.3)
    else:
        c.collar((0, .745, .07), (0, 1, .25), 'body', '#6a5ad0', radius=.034, bell=True, outside=('ruff', 'cheek'), bell_color=rgb('#cfd6e6'))
    c.save(OUT, fuzz=.8)


def uguisu():
    c = Beast('ltd_uguisu', 'bird', .56)
    head = c.head = np.array([0, .80, .16])
    c.cheek = (.20, -.075)
    c.skeleton(root=(0, 0, 0), body=(0, .26, -.02), head=(0, .60, .08), eyes=head, tail=(0, .42, -.34), tip=(0, .44, -.54), backL=(.115, .20, .02), backLb=(.12, .115, -.01), wingL=(.25, .56, .06), wingLb=(.25 + .19, .61, .10))
    c.ball((0, .40, -.02), (.300, .275, .345), 'body', .10, 'body', turn=(-14, 0, 0))
    c.cone((0, .42, -.24), (0, .44, -.44), .15, .06, ('body', 'tail'), .10, 'rump')
    c.cone((0, .52, .04), head - [0, .06, .02], .24, .24, ('body', 'head'), .10, 'body')
    c.ball(head, (.285, .262, .275), 'head', .08, 'head')
    c.ball(head + [.12, -.075, .09], (.14, .125, .14), 'head', .08, 'head', mirror=True)
    c.cone(head + [0, .20, .02], head + [0, .33, -.12], .08, .006, 'head', .06, 'crest')
    for i in range(5):
        a = (i - 2) * .45
        s = np.array([np.sin(a) * .18, .50, .08 + np.cos(a) * .19])
        c.cone(s, s + [np.sin(a) * .05, -.15, .04 * np.cos(a)], .065, .006, 'body', .05, 'ruff')

    def parts(k, c, P, N):
        h = c.head
        belly = smooth(.15, -.35, N[:, 1] + k.wob * 2 - .35 * smooth(.1, .5, P[:, 2])) * (1 - k.on('head', soft=.05))
        q = np.stack([k.x * 0, k.y, k.z], 1)
        brow = stroke(q, [(0, h[1] + .075, h[2] + .22), (0, h[1] + .115, h[2] + .10), (0, h[1] + .07, h[2] - .06)], .024) * (k.x > .08)
        lore = stroke(q, [(0, h[1] + .005, h[2] + .25), (0, h[1] + .03, h[2] + .16), (0, h[1] + .02, h[2] + .0)], .018) * (k.x > .08)
        chin = k.on('head', soft=.05) * smooth(h[1] - .05, h[1] - .11, k.y + k.wob * .5) * smooth(h[2] - .02, h[2] + .08, P[:, 2])
        return [(belly, '#f3f0d0'), (chin, '#fbf8e2'), (brow, '#f6f4d4'), (lore, '#5a6a2c')]
    p, s = feathered('#9fb84c', '#c9d28a', [parts], blushed=.5)
    c.dress(p, down_relief(), s, triangles=4600, clump=fur_clump(.012))
    c.eye((.56, .06, .82), .066, .076, '#6a3f1e', '#9fb84c', roll=4)
    beak(c, head + [0, -.030, .24], head + [0, -.055, .43], .048, .040, '#8a6a3c', '#4a3626')
    legs(c, (.115, .20, .02), (.12, .115, -.01), (.12, .022, .02), .018, '#b98a62', .11, thigh=.075)
    wing(c, (.25, .56, .06), .19, .20, (.27, .31), ('#93ad42', '#7f9a38', '#6c8530'), ('#b9cf6a', '#a9c25a', '#4f6424'), count=(6, 5), lift=.07)
    for i in range(5):
        a = (i - 2) / 2
        b = np.array([a * .05, .45, -.38])
        plume(c, b, b + [a * .10, .05, -.34 + abs(a) * .05], .048, (0, 1, .1), '#7f9a38', 'tip' if i % 2 else 'tail', '#4f6424', n=6, bend=.05)
    # A sprig of plum, that flowers when it sings.
    top = head + [.13, .235, .05]
    c.pipe([top + [-.16, .02, .03], top, top + [.10, .07, -.05]], [.012, .013, .007], rgb('#6b4a34'), 'head', 6, 8)
    blossom(c, top + [-.07, .03, .04], .078, (-.1, .8, .6), 'head', color='#ff9ab8', heart='#ffe08a')
    blossom(c, top + [.04, .035, .035], .060, (.4, .8, .5), 'head', color='#ffc2d6')
    c.blob(top + [.105, .075, -.05], .024, rgb('#ff7f9f'), 'head', 6, 8, rough=.5)
    c.save(OUT, fuzz=.7)


# --- baby dragon ------------------------------------------------------------------------------------------------------

def scale_relief(size=.07, high=.016, soft=('muzzle', 'jaw', 'hand', 'foot', 'mane')):
    def fn(c, P, N, F):
        tags = [t for t in soft if t in c.tags]
        k = smooth(.0, .06, c.near(P, *tags)) if tags else 1
        return overlap(P, N, F, size) * high * k
    return fn


def baby_dragon():
    class Frill:
        at = np.array([.30, .10, -.10])

        def __call__(self, c, head):
            for (a, b, r) in (((.28, .10, -.10), (.62, .26, -.26), .10), ((.29, .0, -.08), (.62, .02, -.24), .09)):
                c.cone(head + a, head + b, r, .012, 'earL', .05, 'ear', squash=((.25, 0, 1), .40), mirror=True)
    tail = ([(0, .22, -.24), (0, .17, -.48), (.02, .16, -.74), (.05, .26, -.98), (.07, .48, -1.10), (.07, .64, -1.08)], [.20, .165, .13, .095, .06, .05], 0)
    c = folk.upright('baby_dragon', 'dragon', Frill(), tail, size=.52, muzzle=(.885, .53, .165), belly=.34, cheeks=0, feet=1.05, ruff=False, arms=((.245, .62, .08), (.33, .50, .20), (.29, .43, .32)),
                     more_bones=dict(wingL=(.13, .66, -.22), wingLb=(.42, .92, -.30)))
    h = c.head
    # Belly plates.
    c.ball((0, .40, .06), (.24, .30, .275), 'body', .03, 'belly')
    for i, y in enumerate((.20, .30, .40, .50, .60)):
        a = np.linspace(-1.15, 1.15, 9)
        r = .345 - .5 * abs(y - .38) ** 1.5
        p = np.stack([np.sin(a) * r * .80, a * 0 + y - .03 * np.cos(a), np.cos(a) * r * 1.0 + .015], 1)
        for q, w in zip(p, p[1:]):
            c.cone(q, w, .009, .009, 'body', .014, op=CUT)
    c.cone(h + [.05, .30, .02], h + [.09, .47, -.10], .05, .006, 'head', .05, 'mane', mirror=True)
    c.cone(h + [0, .33, .10], h + [0, .52, .02], .06, .006, 'head', .05, 'mane')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        col = np.tile(rgb('#58c9a8'), (len(P), 1))
        col = mix(col, rgb('#2a8f8a'), smooth(.2, 1, N[:, 1] + (noise(P, 4) - .5) * .8) * .65)
        t = along_tail(c, P) * k.on('tail', soft=.05) * (P[:, 2] < -.2)
        col = mix(col, rgb('#2a8f8a'), smooth(.4, 1, t) * .7)
        rows = overlap(P, N, F, .07)
        col = col * (.80 + .22 * smooth(0, .6, rows))[:, None]
        cream = rgb('#ffe9b8')
        belly = k.on('belly', soft=.022, rough=.1) * (N[:, 2] > .15) * (k.y < .74)
        under = k.on('tail', soft=.05) * smooth(-.45, -.7, N[:, 1])
        low = k.on('jaw', soft=.03, rough=.1) + k.on('muzzle', soft=.03, rough=.1) * smooth(h[1] - .15, h[1] - .20, k.y)
        col = mix(col, cream * (1 - .10 * smooth(.2, .8, np.sin(k.y * 62)))[:, None], np.clip(np.maximum(np.maximum(belly, under), low), 0, 1))
        col = mix(col, rgb('#8fe8c8'), k.on('muzzle', soft=.04, rough=.1) * .45 * (N[:, 1] > .1))
        col = mix(col, rgb('#ff9f5a'), k.on('mane', soft=.02) * smooth(h[1] + .30, h[1] + .42, k.y + k.wob))
        col = mix(col, rgb('#ff9f5a'), k.on('ear', soft=.02) * smooth(.34, .58, k.x + k.wob))
        dots = k.spot(h + [.30, .10, .18], (.028, .028, .2), .2, .1) + k.spot(h + [.345, .03, .16], (.022, .022, .2), .2, .1)
        col = mix(col, rgb('#d9ffe8'), np.clip(dots, 0, 1) * (k.z > h[2]))
        return k.grain(lips(k, blush(k, col, c, much=.6), c, '#1f4a48'), .4)
    c.dress(paint, scale_relief())
    c.eye((.46, .04, .88), .098, .116, '#ff9a2e', '#58c9a8', slit=.65, roll=8)
    n = c.nose
    c.blob(n + [.055, .012, -.02], (.018, .013, .014), rgb('#1f4a48'), 'head', 6, 8, mirror=True)
    c.pipe([n + [.055, -.10, .0], n + [.058, -.135, .008]], [.014, .002], rgb('#fffaf0'), 'head', 6, rough=.3, mirror=True)  # two milk teeth
    # Horns with rings, spines, claws.
    q = curve([h + [.17, .30, -.02], h + [.22, .44, -.07], h + [.235, .58, -.03]], 12)
    V, T = tube(q, np.linspace(.058, .010, 12) * (1 + .10 * np.sin(np.arange(12) * 2.4)), 9)
    c.plain(V, facing(V, T, lambda m: m - q[np.argmin(np.linalg.norm(m[:, None] - q[None], axis=2), 1)]), mix(np.tile(rgb('#ffcf6a'), (len(V), 1)), rgb('#fff3cc'), smooth(q[0][1], q[-1][1], V[:, 1])), 'head', rough=.4, mirror=True)
    back = [((0, 1.22, -.27), 'head', .10), ((0, 1.03, -.29), 'head', .10), ((0, .74, -.24), 'body', .10), ((0, .56, -.31), 'body', .115), ((0, .38, -.38), 'body', .11)]
    tl = curve(c.tail, 40)
    back += [((0, 0, 0), b, r, i) for i, b, r in ((14, 'tail', .10), (20, 'tip', .09), (26, 'tip', .075), (31, 'end', .06))]
    for s in back:
        if len(s) == 4:
            p, t = tl[s[3]], unit(tl[s[3] + 1] - tl[s[3] - 1])
            up = unit(np.array([0, 1, 0]) - t * t[1])
        else:
            p, up = np.array(s[0]), unit(np.array([0, .35, -1]))
            t = np.array([0, -1, -.35])
            p = p - up * .5
        a = c.on_body(p[None], up[None], -.02, .9)[0]
        c.leaf(a, a + up * s[2] * 1.25 + t * s[2] * .7, s[2] * .62, (1, 0, 0), rgb('#ff9f5a'), s[1], n=5, fold=0, thick=.022, edge='#ffd79a', rough=.5, shape=lambda t: (1 - t) ** .8)
    e, d = c.tail[-1], unit(c.tail[-1] - c.tail[-3])
    c.leaf(e - d * .05, e + d * .26, .13, (0, .3, 1), rgb('#ff9f5a'), 'end', n=8, fold=.1, thick=.022, edge='#ffd79a', rough=.5, shape=lambda t: np.sin(np.pi * np.clip(t, 0, 1) ** .7))
    # Wings: an arm, three fingers, skin between them.
    s0, el = np.array([.13, .66, -.22]), np.array([.42, .92, -.30])
    tips = [np.array(p) for p in ((.92, 1.02, -.34), (.80, .66, -.40), (.56, .46, -.40), (.24, .44, -.32))]
    c.pipe([s0, (s0 + el) / 2 + [-.02, .03, 0], el], [.044, .036, .032], rgb('#3aa894'), 'wingL', 8, 6, rough=.6, mirror=True)
    c.pipe([el - [0, .02, 0], el + [.0, .07, .0]], [.026, .004], rgb('#ffe9b8'), 'wingLb', 6, rough=.4, mirror=True)
    for t in tips[:3]:
        c.pipe([el, (el + t) / 2 + [0, .035, 0], t], [.026, .019, .006], rgb('#3aa894'), 'wingLb', 7, 8, rough=.6, mirror=True)
    fans = [(el, tips[0], tips[1], 'wingLb'), (el, tips[1], tips[2], 'wingLb'), (el, tips[2], tips[3], 'wingLb')]
    for o, a, b, bone in fans:
        n1, n2 = 6, 7
        rows = []
        for i in range(n1):
            r = i / (n1 - 1)
            u = np.linspace(0, 1, n2)[:, None]
            edge = a * (1 - u) + b * u
            edge = edge + (o - edge) * (.20 * np.sin(np.pi * u))  # scalloped
            m = o + (edge - o) * r
            m[:, 1] += .035 * np.sin(np.pi * r) * (1 - u[:, 0]) * 0 + .02 * np.sin(np.pi * u[:, 0]) * r
            rows.append(m)
        A, T = grid(np.array(rows))
        t = np.repeat(np.linspace(0, 1, n1), n2)
        col = mix(np.tile(rgb('#ff9f5a'), (len(A), 1)), rgb('#ffd98f'), smooth(.1, 1, t))
        w = None
        if b is tips[3]:  # the last fold is held by the back too
            w = np.zeros((len(A), len(c.bones)))
            u = np.tile(np.linspace(0, 1, n2), n1) * t
            w[:, c.bones.index('wingL')], w[:, c.bones.index('wingLb')] = u, 1 - u
        off = np.array([0, .0, .006])
        for s in (1, -1):
            N = np.array([.1, .15, s * 1.])
            T2 = facing(A, T, lambda m: np.tile(N, (len(m), 1)))
            c.plain(A + off * s, T2, col, bone, rough=.6, glow=.12, skin=w, mirror=True)
    c.save(OUT, rough=.55, fuzz=.35)


# --- koi --------------------------------------------------------------------------------------------------------------

def fin(c, base, tips, bone, color, edge, rays=7, thick=.007, glow=.1, mirror=False, own=0., curl=0., skin=None):
    """A fan of skin between a line of roots and a line of tips, with rays: the tips can be more than two, for a wavy border."""
    a = curve(base, rays * 2 + 1)
    b = curve(tips, rays * 2 + 1)
    n = 6
    t = np.linspace(0, 1, n)[:, None, None]
    ray = (np.arange(rays * 2 + 1) % 2 == 0)
    b = b - (b - a) * (np.where(ray, 0, .07)[:, None])
    nrm = unit(np.cross(b[len(b) // 2] - a[len(a) // 2], a[-1] - a[0] + (b[-1] - b[0]) * .5))
    R = a + (b - a) * t + nrm * (curl * np.sin(np.linspace(0, np.pi * 1.4, n)))[:, None, None]
    R = R + nrm * np.where(ray, thick, -thick * .2)[None, :, None] * (1 - t * .7)
    A, T = grid(R)
    k = np.repeat(t.ravel(), len(a))
    col = mix(np.tile(rgb(color), (len(A), 1)), rgb(edge), smooth(.15, 1, k))
    col = col * np.tile(np.where(ray, .88, 1.04), n)[:, None]
    for s in (1, -1):
        T2 = facing(A, T, lambda m: np.tile(nrm * s, (len(m), 1)))
        c.plain(A + nrm * s * thick * .6, T2, col, bone, rough=.45, glow=glow, mirror=mirror, own=own * (1 - smooth(.1, .8, k)), skin=None if skin is None else skin(A))


def koi():
    c = Beast('koi', 'koi', .56)
    y = .78
    head = c.head = np.array([0, y + .02, .36])
    c.cheek = (.2, -.08)
    c.skeleton(root=(0, 0, 0), body=(0, y, .10), head=(0, y, .24), eyes=head, tail=(0, y, -.22), tip=(0, y + .01, -.52), end=(0, y + .02, -.66), wingL=(.21, y - .10, .20), wingLb=(.36, y - .16, .10))
    pts = [(0, y - .01, .50), (0, y, .30), (0, y + .01, .02), (0, y + .01, -.26), (0, y + .01, -.50), (0, y + .02, -.68)]
    r = [.155, .235, .262, .195, .115, .075]
    bones = ['head', 'head', 'body', 'tail', 'tip', 'end']
    for i in range(5):
        c.cone(pts[i], pts[i + 1], r[i], r[i + 1], (bones[i], bones[i + 1]), .10, 'body' if i else 'head', squash=((1, 0, 0), .88), flow=(0, 0, -1))
    c.ball((0, y + .02, .40), (.205, .185, .21), 'head', .08, 'head')
    c.ball((.10, y - .045, .42), (.125, .11, .14), 'head', .07, 'head', mirror=True)
    c.ball((0, y - .055, .585), (.085, .052, .06), 'head', .035, 'lip')
    c.ball((0, y - .06, .640), (.048, .022, .04), 'head', .015, 'mouth', op=CUT)
    # The line of the gills.
    a = np.linspace(-1.0, 1.0, 8)
    p = np.stack([.24 * np.cos(a * .9) + .0, y + np.sin(a) * .16 - .01, .235 + .055 * np.cos(a)], 1)
    for q, w in zip(p, p[1:]):
        c.cone(q, w, .010, .010, 'head', .016, op=CUT, mirror=True)

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        col = np.tile(rgb('#fffaf2'), (len(P), 1))
        n = noise(P + 5.3, 3.4) - .5
        blots = [((.03, y + .23, .42), (.15, .20, .17)), ((-.05, y + .22, .04), (.24, .22, .17)), ((.06, y + .18, -.34), (.20, .22, .17))]
        red = np.zeros(len(P))
        for at, r in blots:
            red = np.maximum(red, smooth(1.06, .98, np.sqrt((((P - at) / r) ** 2).sum(1)) + n * .7))
        black = np.zeros(len(P))
        for at, r in (((.12, y + .20, .22), (.06, .10, .06)), ((-.13, y + .16, -.16), (.07, .10, .06)), ((.02, y + .20, -.55), (.09, .08, .05))):
            black = np.maximum(black, smooth(1.1, .95, np.sqrt((((P - at) / r) ** 2).sum(1)) + n * .9))
        rows = overlap(P, N, F, .062, 1.05)
        scaled = smooth(.27, .20, P[:, 2])
        net = 1 - scaled * .20 * (1 - smooth(0, .45, rows))
        col = mix(col, rgb('#ffffff'), red)
        ink = black * (1 - red * 0)
        col = mix(col, rgb('#2c2c3a'), ink)
        col = col * net[:, None]
        mine = red * (1 - ink)
        # The unmarked skin has a breath of the colour below.
        col = mix(col, rgb('#ffd9b8'), smooth(-.3, -1, N[:, 1]) * .5 * (1 - red))
        h = c.head
        d = ((k.x - .19) / .055) ** 2 + ((k.y - y + .07) / .034) ** 2
        col = mix(col, rgb('#ff8f86'), np.exp(-d) * .55 * (P[:, 2] > .38))
        col = mix(col, rgb('#c8645a'), k.on('mouth', soft=.012, rough=0) * .8)
        c.memo_tones = mine, np.zeros(len(P))
        return col
    c.dress(paint, lambda c, P, N, F: overlap(P, N, F, .062, 1.05) * .012 * smooth(.27, .20, P[:, 2]), lambda c, P, N, F: c.memo_tones)
    c.eye((.80, .22, .56), .066, .074, '#6a4a2a', '#fffaf2', bulge=.45)
    white, tip = '#fff4e6', '#ffffff'
    fin(c, [(0, y + .235, .16), (0, y + .225, .0), (0, y + .175, -.20)], [(0, y + .40, .02), (0, y + .47, -.18), (0, y + .30, -.40)], 'body', '#ffffff', tip, 8, own=1.)
    fin(c, [(.205, y - .09, .22), (.215, y - .11, .13)], [(.50, y - .15, .22), (.60, y - .20, .02), (.44, y - .20, -.12)], 'wingL', '#ffffff', tip, 7, mirror=True, own=1., curl=.02)
    fin(c, [(.10, y - .20, -.10), (.09, y - .19, -.18)], [(.22, y - .36, -.16), (.20, y - .36, -.32)], 'tail', white, tip, 5, mirror=True)
    fin(c, [(0, y - .13, -.36), (0, y - .10, -.48)], [(0, y - .29, -.46), (0, y - .23, -.62)], 'tip', white, tip, 5)
    for s in (1, -1):
        fin(c, [(0, y + .02 + s * .055, -.64), (0, y + .02 + s * .005, -.67)], [(.02 * s, y + .02 + s * .36, -.98), (0, y + .02 + s * .27, -1.10), (0, y + .02 + s * .05, -.92)], 'end', '#ffffff', tip, 8, own=1., curl=.03 * s)
    for a, b in (((.055, y - .08, .60), (.17, y - .20, .62)), ((.075, y - .09, .56), (.20, y - .15, .50))):
        c.pipe([a, (np.array(a) + b) / 2 + [.02, -.045, .02], b], [.012, .010, .003], rgb('#ffe6cc'), 'head', 5, 6, mirror=True)
    for x, yy, z, r in ((.30, 1.18, .42, .040), (.38, 1.32, .34, .026), (-.34, 1.10, -.1, .030)):
        bubble(c, (x, yy, z), r, 'body')
    c.save(OUT, rough=.32, fuzz=.4)


def bubble(c, at, r, bone):
    c.blob(at, r, rgb('#bfeaf6'), bone, 8, 11, rough=.12, glow=.25)
    c.blob(np.array(at) + [-r * .4, r * .45, r * .7], r * .22, rgb('#ffffff'), bone, 5, 6, glow=1.)


def sky_dragon():
    """The koi that went up the waterfall."""
    c = Beast('koi-legend', 'koi', .56)
    line = np.array([(0, 1.06, .50), (0, 1.00, .30), (0, .84, .14), (.04, .66, -.02), (.10, .60, -.24), (.06, .70, -.46), (-.06, .88, -.60), (-.12, 1.06, -.70), (-.06, 1.22, -.86), (.02, 1.30, -1.02)])
    head = c.head = np.array([0, 1.10, .52])
    c.skeleton(root=(0, 0, 0), body=(.0, .78, .06), head=(0, 1.0, .32), eyes=head, tail=(.10, .60, -.24), tip=(-.06, .88, -.60), end=(-.10, 1.12, -.74), wingL=(.16, .66, .0), wingLb=(.24, .60, .02))
    q = curve(line, 22)
    r = np.interp(np.linspace(0, 1, 22), [0, .12, .35, .6, .85, 1], [.13, .15, .185, .155, .095, .035])
    names = ['head'] * 3 + ['body'] * 7 + ['tail'] * 5 + ['tip'] * 4 + ['end'] * 3
    for i in range(21):
        c.cone(q[i], q[i + 1], r[i], r[i + 1], (names[i], names[i + 1]), .06, 'body', flow=q[i + 1] - q[i])
    c.line = q
    c.ball(head + [0, .03, 0], (.215, .185, .215), 'head', .07, 'head')
    c.ball(head + [.10, -.035, .06], (.12, .11, .14), 'head', .06, 'head', mirror=True)
    c.cone(head + [0, -.03, .14], head + [0, -.045, .33], .115, .088, 'head', .06, 'muzzle', squash=((0, 1, 0), .8))
    c.ball(head + [.050, -.018, .385], (.058, .048, .05), 'head', .03, 'muzzle', mirror=True)
    c.cone(head + [0, -.10, .12], head + [0, -.112, .30], .075, .05, 'head', .03, 'jaw')
    ny, nz = head[1] - .015, head[2] + .43
    c.nose = np.array([0, ny, nz])
    c.mouth = [(0, ny - .060, nz + .0), (.03, ny - .072, nz - .01), (.075, ny - .078, nz - .07), (.115, ny - .040, nz - .18)]
    for a, b in zip(c.mouth, c.mouth[1:]):
        c.cone(a, b, .009, .009, 'head', .012, op=CUT, mirror=True)
    for a, b, rr in (((.17, .02, -.06), (.40, .10, -.26), .075), ((.17, -.05, -.05), (.38, -.10, -.22), .070), ((.10, .16, -.08), (.20, .30, -.32), .070), ((.10, -.13, -.02), (.22, -.28, -.12), .060)):
        c.cone(head + a, head + b, rr, .006, 'head', .045, 'mane', mirror=True)
    c.cone(head + [0, .17, -.06], head + [0, .34, -.30], .08, .006, 'head', .05, 'mane')
    # Small legs with three claws.
    for at, bone, z in ((q[8], 'wingL', 0), (q[13], 'tail', 1)):
        a = at + [.10, -.06, 0]
        c.chain([a, a + [.10, -.10, .04], a + [.12, -.20, .13]], [.070, .048, .042], [bone], .05, 'leg', mirror=not z)
        if z:
            b = at * [1, 1, 1] + [-.10, -.06, 0]
            c.chain([b, b + [-.10, -.10, .04], b + [-.12, -.20, .13]], [.070, .048, .042], [bone], .05, 'leg')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        col = np.tile(rgb('#fffaf4'), (len(P), 1))
        i = np.linalg.norm(P[:, None] - q[None], axis=2).argmin(1)
        d = unit(np.gradient(q, axis=0))[i]
        up = unit(np.array([0, 1, 0]) - d * d[:, 1:2])
        # On the way down its belly looks ahead: the side of the skin that is under.
        u = (N * unit(up + [0, 0, -.55])).sum(1)
        belly = smooth(-.35, -.55, u) * (1 - k.on('head', 'muzzle', soft=.04)) * (1 - k.on('leg', soft=.03))
        rows = overlap(P, N, F, .058, 1.05)
        col = col * (.78 + .24 * smooth(0, .5, rows))[:, None]
        mine = 1 - belly
        t = i / 21
        col = mix(col, rgb('#fff0c8') * (1 - .16 * smooth(.3, .9, np.sin(t[:, None] * 130))), belly)
        low = np.clip(k.on('jaw', soft=.025, rough=.1) + k.on('muzzle', soft=.02, rough=.1) * smooth(ny - .05, ny - .09, k.y), 0, 1)
        col, mine = mix(col, rgb('#fff0d8'), low), mine * (1 - low)
        m = k.on('mane', soft=.03)
        col, mine = mix(col, rgb('#fff3d8'), m), mine * (1 - m)
        h = c.head
        d = ((k.x - .165) / .055) ** 2 + ((k.y - h[1] + .055) / .034) ** 2
        col = mix(col, rgb('#ff8f86'), np.exp(-d) * .5 * (P[:, 2] > h[2] + .08))
        c.memo_tones = mine, np.zeros(len(P))
        return k.grain(lips(k, col, c, '#6a2a24'), .4)
    c.dress(paint, scale_relief(.058, .014, ('muzzle', 'mane', 'jaw')), lambda c, P, N, F: c.memo_tones, clump=lambda c, V, N: (strands(V, c.flow(V, N), .05, .22) - .5) * .02 * smooth(.04, 0, c.near(V, 'mane')))
    c.eye((.58, .16, .80), .070, .080, '#ffb52e', '#fffaf4', slit=.6, roll=12)
    c.blob(c.nose + [.035, .012, -.02], (.013, .010, .012), rgb('#6a2a24'), 'head', 5, 7, mirror=True)
    c.nose = c.nose
    for s in (1,):
        for line2, rr in (([(.07, 0, -.03), (.24, .06, .06), (.36, -.06, .0), (.50, .04, -.10)], .013),):
            c.pipe(np.array(line2) + c.nose, [rr, rr * .8, rr * .6, rr * .2], rgb('#ffd76a'), 'head', 6, 14, rough=.35, glow=.25, mirror=True)
    h0 = c.head
    c.head = h0 - [0, .12, 0]
    antlers(c, False, '#e8b04a', '#fff0b4', metal=.3, glow=.25)
    c.head = h0
    # A crest of flame along the back.
    g = np.gradient(q, axis=0)
    for i in range(3, 21):
        t = unit(g[i])
        up = unit(unit(np.array([0, 1, 0]) - t * t[1]) + [0, 0, -.35 if i < 9 else 0])
        a = c.on_body(q[i][None], up[None], -.015, .5)[0]
        s = .15 * np.sin(np.pi * (i - 1) / 21) ** .5
        c.leaf(a, a + up * s * .75 + t * s * .95, s * .40, np.cross(t, up), rgb('#ffb52e'), names[i], n=5, fold=0, thick=.012, edge='#fff0b4', glow=.35, rough=.4, shape=lambda t: (1 - t) ** .7)
    e, d = q[-1], unit(q[-1] - q[-3])
    for a in (-.65, 0, .65):
        w = unit(d + np.array([0, np.cos(1.57 - a) * 1.0, 0]) + [a * .5, 0, 0])
        c.leaf(e - d * .03, e + w * (.36 if a == 0 else .27), .075, (1, .2, 0), rgb('#ffb52e'), 'end', n=7, fold=.1, thick=.016, edge='#fff3c4', glow=.4, bend=.12 * np.sign(a))
    for at in (q[8] + [.22, -.26, .13], q[8] * [-1, 1, 1] + [-.22, -.26, .13]):
        for a in (-.5, 0, .5):
            d = np.array([np.sin(a), -.35, np.cos(a)]) * .085
            c.pipe([at, at + d * .6 + [0, .012, 0], at + d], [.022, .016, .003], rgb('#ffe9b0'), 'wingL' if at[0] > 0 else 'wingR', 6, 4, rough=.35)
    # The pearl it follows, and the clouds it lies on.
    pearl = np.array([0, .80, .66])
    c.blob(pearl, .085, rgb('#dff6ff'), 'body', 12, 16, rough=.1, glow=.45)
    for i in range(3):
        a = i * 2.1 + .5
        flame(c, pearl + [np.cos(a) * .07, .05, np.sin(a) * .07], .028, 'body', '#ffb52e', '#fff3c4')
    for at, s, b in (((.20, .36, .05), 1., 'root'), ((-.22, .40, -.30), .85, 'root'), ((.10, .74, -.92), .62, 'tip')):
        cloud(c, at, s, b)
    c.save(OUT, rough=.38, fuzz=.5)


def cloud(c, at, s, bone, color='#fdfdff', low='#cfe2f6'):
    for x, y, z, r in ((0, 0, 0, .10), (.11, -.015, .01, .075), (-.11, -.01, -.01, .080), (.045, .045, -.03, .070), (.19, -.03, 0, .045), (-.19, -.03, 0, .048)):
        V, T = sphere(np.array(at) + np.array([x, y, z]) * s, np.array([r, r * .72, r * .85]) * s, 8, 11)
        c.plain(V, outward(V, T, np.array(at) + np.array([x, y, z]) * s), mix(np.tile(rgb(low), (len(V), 1)), rgb(color), smooth(-.05 * s, .05 * s, V[:, 1] - at[1])), bone, rough=.95, glow=.12)


# --- little lights ----------------------------------------------------------------------------------------------------

def wisp(legend=False):
    c = Beast('wisp-legend' if legend else 'wisp', 'wisp', .56)
    y = .60
    head = c.head = np.array([0, y, .06])
    c.skeleton(root=(0, 0, 0), body=(0, y - .22, 0), head=(0, y - .02, 0), eyes=head, tail=(0, y + .26, -.04), tip=(.02, y + .52, -.12), end=(.05, y + .70, -.10), wingL=(.24, y - .06, -.05), wingLb=(.38, y + .10, -.08))
    c.ball((0, y - .02, 0), (.325, .30, .30), 'body', .10, 'body')
    c.ball((0, y - .13, .03), (.29, .20, .27), 'body', .12, 'body')
    main = [(0, y + .12, -.02), (-.02, y + .34, -.08), (.05, y + .54, -.13), (.13, y + .70, -.08), (.12, y + .84, .02)]
    c.chain(main, [.24, .165, .105, .055, .008], ['body', 'tail', 'tip', 'end', 'end'], .10, 'tongue')
    for a, b, d, r, bone in (((.17, .10, -.02), (.27, .30, -.05), (.25, .50, .0), .12, 'tail'), ((-.17, .10, -.03), (-.29, .24, -.06), (-.33, .42, -.01), .12, 'tail'), ((0, .12, -.18), (.03, .32, -.28), (-.03, .52, -.27), .13, 'tail'),
                             ((-.06, .20, .10), (-.12, .36, .10), (-.08, .48, .15), .085, 'tail')):
        p = [np.array(q) + [0, y, 0] for q in (a, b, d)]
        c.chain(p, [r, r * .62, .008], ['body', bone, bone], .07, 'tongue')
    c.chain([(.24, y - .08, -.02), (.40, y - .02, -.05), (.48, y + .12, -.03)], [.095, .060, .008], ['wingL', 'wingLb', 'wingLb'], .06, 'tongue', mirror=True)
    c.chain([(.10, y - .24, -.06), (.14, y - .38, -.10), (.06, y - .47, -.12)], [.10, .055, .008], ['body'], .06, 'tongue')
    c.chain([(-.10, y - .24, -.02), (-.13, y - .35, -.05), (-.19, y - .41, -.04)], [.10, .05, .008], ['body'], .06, 'tongue')
    c.mouth = [(0, y - .085, .3), (.02, y - .098, .3), (.045, y - .092, .3), (.062, y - .070, .3)]

    def paint(c, P, N, F):
        k = Coat(c, P, N, F, lock=.09)
        # Light in the middle, full colour towards the tips, like a flame.
        heart = np.sqrt((P[:, 0] / .30) ** 2 + ((P[:, 1] - y + .08) / .30) ** 2 + ((P[:, 2] - .25) / .42) ** 2)
        g = (noise(P * [1, .5, 1] + 7, 5) - .5) * .35
        warm = smooth(1.35, .55, heart + g)
        col = np.tile(rgb('#ffffff'), (len(P), 1)) * .92
        far = smooth(.25, .62, P[:, 1] - y + g * .4)
        col = mix(col, rgb('#c9b8ff'), smooth(1.0, 2.0, heart + g) * .35)
        col = mix(col, rgb('#ffffff'), warm)
        mine = 1 - warm * .82
        lines = smooth(.62, .80, k.lock) * smooth(.9, 1.4, heart) * .45
        col, mine = mix(col, rgb('#ffffff'), lines), mine * (1 - lines * .7)
        d = ((k.x - .20) / .058) ** 2 + ((k.y - y + .055) / .034) ** 2
        b = np.exp(-d) * .75 * (P[:, 2] > .1)
        col, mine = mix(col, rgb('#ff8fa6'), b), mine * (1 - b)
        flat = P * [1, 1, 0]
        smile = stroke(flat, [np.array(q) * [1, 1, 0] for q in c.mouth], .010, .005) * (P[:, 2] > .1)
        col, mine = mix(col, rgb('#4a2440'), smile), mine * (1 - smile)
        c.memo_tones = mine, np.zeros(len(P))
        return col
    c.fold = (.12, .10, .06)
    c.dress(paint, None, lambda c, P, N, F: c.memo_tones, clump=lambda c, V, N: (strands(V, c.flow(V, N), .09, .5) - .5) * .02 * smooth(.02, .12, V[:, 1] - y))
    c.eye((.42, .06, .90), .070, .098, '#5a3a6a' if not legend else '#ffb52e', '#ffffff', roll=3, slit=0. if not legend else .3, only=('body', 'tongue'))
    # Sparks around it.
    sparks = [(.44, y + .36, .10, .030), (-.46, y + .18, .12, .024), (-.30, y + .60, -.05, .020)]
    if legend:
        sparks += [(.36, y + .62, -.10, .024), (-.50, y - .14, .0, .028), (.52, y - .22, .05, .022)]
    for x, yy, z, r in sparks:
        c.blob((x, yy, z), (r, r * 1.35, r), rgb('#ffffff'), 'tip' if yy > y + .3 else 'root', 6, 8, glow=.9, own=.55)
    if legend:
        # A crown of gold with five points and gems, and a ring of small flames that goes around it.
        top = np.array([0, y + .235, .035])
        n = 40
        a = np.linspace(0, 2 * np.pi, n + 1)[:-1]
        k = np.abs(((a / (2 * np.pi) * 8) % 1) - .5) * 2
        rx, rz = .235, .215
        lo = np.stack([np.sin(a) * rx, a * 0 - .02 , np.cos(a) * rz], 1) + top
        hi = np.stack([np.sin(a) * rx * 1.16, .065 + k ** 1.4 * .115, np.cos(a) * rz * 1.16], 1) + top
        inner = lambda p: (p - top) * [.90, 1, .90] + top
        V, T = grid(np.array([inner(lo), lo - [0, .012, 0], (lo + hi) / 2 * [1, 1, 1], hi, inner(hi), inner((lo + hi) / 2), inner(lo)]), True)
        ax = lambda m: np.stack([m[:, 0] * 0, m[:, 1] * 0, m[:, 2] * 0], 1)
        f = V[T].mean(1)
        ring = np.arctan2(f[:, 0], f[:, 2])
        mid = np.stack([np.sin(ring) * rx * 1.02, f[:, 1] * 0 + top[1] + .05, np.cos(ring) * rz * 1.02 + top[2]], 1)
        T = facing(V, T, lambda m: (m - mid) * [1, .25, 1])
        c.plain(V, T, GOLD * [1.05, 1.05, 1.1], 'body', rough=.25, metal=.8, glow=.12)
        for i in range(8):
            t = (i + .5) / 8 * 2 * np.pi
            p = top + [np.sin(t) * rx * 1.09, .025, np.cos(t) * rz * 1.09]
            c.blob(p, .026, rgb('#ffffff'), 'body', 6, 8, rough=.12, glow=.5, own=.8)
            t = i / 8 * 2 * np.pi
            c.blob(top + [np.sin(t) * rx * 1.17, .19, np.cos(t) * rz * 1.17], .020, rgb('#fff3c4'), 'body', 6, 8, rough=.2, glow=.5)
        for i in range(5):
            t = i / 5 * 2 * np.pi + .3
            p = np.array([np.sin(t) * .56, y - .20 + .05 * np.cos(t * 2), np.cos(t) * .50])
            small = Flamelet(c, p, .050, 'root')
        jewel(c, np.array([0, y - .175, .295]), '#ffd76a', r=.040)
    c.save(OUT, rough=.55, fuzz=.75, glow=lambda V: .42 + .20 * smooth(.1, .6, V[:, 1] - y))


def Flamelet(c, at, r, bone):
    n, m = 8, 9
    t = np.linspace(0, 1, n)
    prof = np.array([0, .66, .96, .96, .72, .44, .2, 0])
    a = np.linspace(0, 2 * np.pi, m + 1)[:-1]
    V, T = grid(np.array([at + np.stack([np.cos(a) * r * prof[i] + np.sin(t[i] * 5) * r * .25 * t[i], np.full(m, t[i] * r * 3. - r * .6), np.sin(a) * r * prof[i]], 1) for i in range(n)]), True)
    k = np.repeat(t, m)
    c.plain(V, facing(V, T, lambda q: (q - at) * [1, .2, 1]), rgb('#ffffff'), bone, rough=.9, glow=.8, own=smooth(.0, .5, k))


ALL = dict(crane=crane_gemini, lucky_crane=lucky_crane, crane_legend=crane_legend, crow=crow, crow_legend=lambda: crow(True), uguisu=uguisu, baby_dragon=baby_dragon,
           koi=koi, koi_legend=sky_dragon, wisp=wisp, wisp_legend=lambda: wisp(True))
if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != 'fast']
    OUT = args[0]
    for n in args[1:] or ALL:
        _NETS.clear()
        ALL[n]()

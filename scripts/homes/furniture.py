"""
The furniture of the homes, each a function that builds it around the origin, so rooms can use it too.

    python scripts/homes/furniture.py out/ [futon tansu ...]
"""
import sys

import numpy as np

from kit import Model, blob, mix, noise3, rgb, smooth, turn, unit

DARK, WALNUT, CEDAR, PALE, HONEY = '#6b422e', '#87553b', '#b47a4e', '#d8ae7e', '#c5925f'
BRASS, IRON, INK = '#e9bb5c', '#4a4a50', '#2d3542'
WASHI = '#f6ecd6'


# --- small things many pieces share ---------------------------------------------------------------------------------------

def tassel(m, at, size=.05, color='#e8c98a', drop=(0, -1, 0)):
    """A knot and its threads."""
    d = unit(drop)
    at = np.asarray(at, float)
    m.add(*blob(size * .26, at), color, vary=.03)
    for i in range(7):
        a = i * .9
        o = np.array([np.cos(a), 0, np.sin(a)]) * size * .22
        m.tube([at + d * size * .12, at + d * size * .6 + o, at + d * size * 1.15 + o * 1.5], (lambda t: size * (.10 - .05 * t)), 4, color, 'cloth', n=4, caps=False, vary=.08, ao=.6)


def lattice(m, w, h, cols, rows, t=.016, d=.018, color=WALNUT, z=0, look='matte', back=True):
    """Thin bars crossing in a frame centred at the origin."""
    for i in range(1, cols):
        m.box((t, h, d), (-w / 2 + w * i / cols, 0, z), color, bevel=.003, seg=0, vary=.04, hide='' if back else 'z-', look=look)
    for i in range(1, rows):
        m.box((w, t, d * .8), (0, -h / 2 + h * i / rows, z), color, bevel=.003, seg=0, vary=.04, hide='' if back else 'z-', look=look)


def frame(m, w, h, t=.05, d=.05, color=DARK, z=0, foot=None, bevel=.008, look='matte'):
    """Two posts and two rails, inside w x h."""
    foot = foot or t
    for s in (-1, 1):
        m.box((t, h, d), (s * (w - t) / 2, 0, z), color, bevel=bevel, seg=.3, look=look)
    m.box((w - 2 * t, t, d * .94), (0, (h - t) / 2, z), color, bevel=bevel, seg=.3, look=look)
    m.box((w - 2 * t, foot, d * .94), (0, -(h - foot) / 2, z), color, bevel=bevel, seg=.3, look=look)


def paper(m, w, h, z=0, look='matte', color=WASHI, both=True, n=6, puff=0.0):
    x, y = np.meshgrid(np.linspace(-w / 2, w / 2, n + 1), np.linspace(-h / 2, h / 2, n + 1), indexing='ij')
    P = np.stack([x, y, np.full_like(x, z)], -1)
    m.sheet(P, color, 'washi', look, ao=.55)
    if both:
        m.sheet(P - [0, 0, .004], color, 'washi', look, flip=True, ao=.55)


def stud(m, at, r=.012, color=BRASS, d=(0, 0, 1)):
    m.lathe([(r, 0), (r * .92, r * .35), (r * .55, r * .72), (0, r * .85)], at, 8, color, look='metal', R=_to(d), ao=.4)


def _to(d):
    from kit import aim
    return aim(d)


def lantern(m, r=.1, h=.26, glow='glow', color='#ffd9a0', wood=DARK, sides=4, handle=True):
    """A small lamp of paper and wood (andon), standing at the origin."""
    m.box((r * 2.5, .02, r * 2.5), (0, .012, 0), wood, bevel=.005, seg=0)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box((.018, h, .018), (sx * r, h / 2 + .01, sz * r), wood, bevel=.004, seg=0)
            m.box((.03, .018, .03), (sx * r * 1.12, .0, sz * r * 1.12), wood, bevel=.004, seg=0)
    for i in range(4):
        with m.at(ry=i * 90):
            y = np.linspace(.03, h - .01, 4)
            x = np.linspace(-r * .93, r * .93, 5)
            X, Y = np.meshgrid(x, y, indexing='ij')
            warm = mix(rgb('#fff0c8'), rgb('#f2a24e'), (np.clip(np.hypot(X / r, (Y - h * .42) / h * 1.6), 0, 1) ** 1.5)[..., None])
            m.sheet(np.stack([X, Y, np.full_like(X, r * .9)], -1), warm, 'washi', glow, ao=.2)
            m.box((.008, h - .03, .008), (0, h / 2, r * .93), wood, bevel=0, seg=0)
            for k in (.36, .68):
                m.box((r * 1.86, .008, .008), (0, h * k, r * .93), wood, bevel=0, seg=0)
            m.box((r * 2.0, .02, .02), (0, h + .0, r), wood, bevel=.004, seg=0)
    m.box((r * 2.36, .018, r * 2.36), (0, h + .02, 0), wood, bevel=.006, seg=0)
    if handle:
        m.tube([(-r, h + .02, 0), (-r * .8, h + r * .9, 0), (0, h + r * 1.25, 0), (r * .8, h + r * .9, 0), (r, h + .02, 0)], .008, 6, IRON, 'plain', 'iron', n=11)


def vase(m, profile, at=(0, 0, 0), color='#4d8f8c', drip=None, sides=22, look='glaze', foot='#6b5145'):
    """A pot: glaze that thins on the rim and stops short of the foot."""
    p = np.asarray(profile, float)
    h = p[:, 1].max()
    c = []
    for r, y in p:
        k = y / h
        base = mix(rgb(color) * .82, rgb(color) * 1.08, k)
        base = mix(rgb(foot), base, float(smooth(.05, .14, k)))
        if drip:
            base = mix(base, rgb(drip), float(smooth(.62, .86, k)))
        c.append(base)
    o = m.rng.random() * 9
    m.lathe(p, at, sides, tex='glaze', look=look, colors=c, wave=lambda a, y: 1 + .012 * np.sin(a * 2 + o) + .008 * np.sin(a * 5 + y * 30))


INKS = ['#9c4a3e', '#3f6d6a', '#31476b', '#c08a3e', '#6a4a68', '#5f7f4e', '#b86a5a', '#d9c39a', '#2f3b46']


def book(m, x, y, bw, bh, bd, ink, lean=0, z=-.07):
    with m.at(x, y, z + m.rng.random() * .02, rz=lean):
        m.box((bw, bh, bd), (bw / 2, bh / 2, 0), ink, 'cloth', bevel=.007, seg=0, vary=.05, hide='z-')
        m.box((bw * .72, .006, bd * .94), (bw / 2, bh + .001, -.002), '#efe3c6', 'straw', bevel=0, seg=0)
        for k in (.14, .82):
            m.box((bw * 1.01, .010, .006), (bw / 2, bh * k, bd / 2 - .001), BRASS, 'plain', 'metal', bevel=0, seg=0)
        if bw > .036:
            m.box((bw * .6, bh * .3, .004), (bw / 2, bh * .52, bd / 2 + .001), WASHI, 'washi', bevel=0, seg=0)


def books(m, x0, x1, y, high=.3, z=-.07, deep=.22):
    """A row of bound books from x0 to x1, the last one leaning."""
    r, x = m.rng, x0
    while x < x1 - .05:
        bw = .026 + r.random() * .030
        book(m, x, y, bw, high * (.72 + r.random() * .24), deep + r.random() * .04, INKS[r.integers(9)], z=z)
        x += bw + .002
    book(m, x + .012, y, .034, high * .84, deep, INKS[r.integers(9)], lean=13, z=z)


def scrolls(m, x, y, z=0, long=.27):
    for i, (dx, dy) in enumerate([(0, 0), (.09, 0), (.18, 0), (.045, .075), (.135, .075), (.09, .15)]):
        p = np.array([x + dx, y + .043 + dy, z])
        m.tube([p + [0, 0, .09 - long], p + [0, 0, .09]], .040, 12, WASHI, 'washi', vary=.03)
        for e in (.10, .08 - long):
            m.tube([p + [0, 0, e - .015], p + [0, 0, e + .03]], .014, 8, DARK)
        m.lathe([(.043, -.012), (.043, .012)], p + [0, 0, -.03], 12, INKS[i % 5], 'cloth', R=turn(90))


# --- the pieces -----------------------------------------------------------------------------------------------------------

def bookshelf(m):
    w, h, d = 1.18, 1.29, .40
    y0 = .03
    for s in (-1, 1):
        m.box((.055, h - .10, d), (s * (w / 2 - .055), y0 + (h - .06) / 2 - .02, -.03), WALNUT, bevel=.012, seg=.2)
        m.box((.012, h - .22, .012), (s * (w / 2 - .055), y0 + h / 2 - .02, d / 2 - .028), HONEY, bevel=.003, seg=0)
        for z in (-.16, .10):
            m.box((.07, .05, .07), (s * (w / 2 - .055), y0 + .0, z), DARK, bevel=.012)
    m.box((w, .06, d + .09), (0, y0 + h - .06, -.03), CEDAR, bevel=.02, seg=.2)
    m.box((w - .05, .03, d + .03), (0, y0 + h - .105, -.03), DARK, bevel=.008, seg=.3)
    levels = [.10, .47, .82]
    for y in levels:
        m.box((w - .13, .035, d - .02), (0, y0 + y, -.03), HONEY, bevel=.007, seg=.2)
    m.box((w - .14, .07, .03), (0, y0 + .055, d / 2 - .075), DARK, bevel=.006)
    for i in range(6):  # the back, board by board
        bw = (w - .13) / 6
        m.box((bw - .006, h - .16, .014), (-(w - .13) / 2 + bw * (i + .5), y0 + h / 2 - .02, -.215), '#8a5a3c', bevel=.003, seg=.3, vary=.08)
    r = m.rng
    # Bound books standing, some leaning on the last one.
    for shelf, (a, b) in enumerate([(-.51, .12), (-.12, .51), (-.51, .02)]):
        books(m, a, b, y0 + levels[shelf] + .018, (.30, .29, .30)[shelf])
    # Lying down in a pile, with a cat of clay on top; scrolls; a pot with a plant.
    y = y0 + levels[0] + .018
    for i in range(4):
        with m.at(.32, y + .022 + i * .044, -.05, ry=(-9, 6, -3, 11)[i]):
            m.box((.27 - i * .015, .038, .20), color=INKS[(i * 2 + 1) % 9], tex='cloth', bevel=.008, seg=0)
            m.box((.262 - i * .015, .026, .19), (.006, 0, .007), '#efe3c6', 'straw', bevel=0, seg=0)
    cat(m, (.32, y + .197, -.05), .062)
    y = y0 + levels[1] + .018
    scrolls(m, -.42, y)
    y = y0 + levels[2] + .018
    vase(m, [(0, .002), (.045, 0), (.052, .01), (.075, .06), (.078, .10), (.062, .135), (.066, .15), (.056, .148), (.05, .12)], (.26, y, -.03), '#c9b38a', sides=16, drip='#6f8f86')
    for i in range(9):
        a = i * 2.4
        m.leaf((.26, y + .14, -.03), (np.cos(a), .9 + .3 * np.sin(i), np.sin(a)), .13, .026, '#4c7d4e', bend=.55)
    with m.at(.46, y, -.02, ry=-20):
        hourglass(m)


def cat(m, at, r, color='#f3e9d8'):
    """A small lucky cat of clay."""
    at = np.asarray(at, float)
    m.lathe([(0, 0), (r * .8, 0), (r * .92, r * .25), (r * .82, r * .8), (r * .5, r * 1.25)], at, 14, color, look='glaze', squash=(1, .85))
    m.add(*blob(r * .68, at + [0, r * 1.62, r * .06], 2, (1.08, .92, .95)), color, look='glaze')
    for s in (-1, 1):
        m.lathe([(r * .26, 0), (r * .12, r * .26), (0, r * .40)], at + [s * r * .40, r * 2.06, 0], 6, color, look='glaze', R=turn(z=-s * 14))
        m.add(*blob(r * .07, at + [s * r * .26, r * 1.70, r * .66]), '#26282c', look='glaze')
    m.add(*blob(r * .06, at + [0, r * 1.55, r * .71]), '#c96b62')
    m.tube([at + [r * .6, r * .7, r * .3], at + [r * .98, r * 1.3, r * .4], at + [r * .8, r * 1.95, r * .42]], [r * .24, r * .22, r * .24], 7, color, 'plain', 'glaze')
    m.lathe([(r * .56, -r * .06), (r * .62, 0), (r * .56, r * .06)], at + [0, r * 1.16, 0], 14, '#b23a34', 'cloth')
    m.add(*blob(r * .13, at + [0, r * 1.05, r * .55]), BRASS, look='metal')


def hourglass(m):
    for y in (.01, .17):
        m.lathe([(0, -.01), (.045, -.01), (.05, 0), (.045, .01), (0, .01)], (0, y, 0), 12, DARK)
    for i in range(3):
        a = i * 2.1
        m.tube([(.038 * np.cos(a), .01, .038 * np.sin(a)), (.038 * np.cos(a), .17, .038 * np.sin(a))], .005, 5, BRASS, 'plain', 'metal')
    m.lathe([(.03, .02), (.034, .045), (.007, .09), (.034, .135), (.03, .16)], (0, 0, 0), 12, '#dce9e4', look='glaze')


def floor_lamp(m):
    """A tall lamp: ribs of bamboo in paper, on three legs tied with cord."""
    for i in range(3):
        a = np.radians(30 + 120 * i)
        c, s = np.cos(a), np.sin(a)
        m.tube([(c * .30, .012, s * .30), (c * .17, .14, s * .17), (c * .035, .42, s * .035), (c * .05, .52, s * .05)], [.022, .019, .016, .015], 8, WALNUT, n=12)
        m.lathe([(0, 0), (.03, 0), (.034, .012), (.024, .03), (0, .034)], (c * .30, 0, s * .30), 10, DARK)
    m.lathe([(0, .19), (.16, .19), (.17, .2), (.16, .212), (0, .212)], (0, 0, 0), 24, CEDAR, 'wood')
    for y in (.405, .425, .445):
        m.lathe([(.042, -.010), (.053, 0), (.042, .010)], (0, y, 0), 12, '#d9c08a', 'straw')
    m.tube([(0, .4, 0), (0, .56, 0)], .02, 10, DARK)
    # The shade: a gourd of paper drawn over hoops.
    y0, y1 = .50, .955
    ts = np.linspace(0, 1, 33)
    prof, cols = [], []
    for t in ts:
        r = .150 + .155 * np.sin(np.pi * np.clip(t * .86 + .10, 0, 1)) ** .8
        hoop = np.abs(((t * 8) % 1) - .5) * 2
        r -= .010 * (1 - hoop ** 2)
        warm = np.exp(-((t - .36) / .34) ** 2)
        prof.append((r, y0 + (y1 - y0) * t))
        cols.append(mix(rgb('#d99a56'), rgb('#ffedc2'), warm) * (1 - .10 * (hoop > .85)))
    m.lathe(prof, (0, 0, 0), 32, tex='washi', look='glow', colors=cols)
    for i in range(9):
        t = i / 8
        r = .150 + .155 * np.sin(np.pi * np.clip(t * .86 + .10, 0, 1)) ** .8
        m.lathe([(r - .003, -.0035), (r + .003, 0), (r - .003, .0035)], (0, y0 + (y1 - y0) * t, 0), 32, '#8a5f3c', 'plain')
    for y, r in ((y0 - .004, .153), (y1 + .004, .198)):
        m.lathe([(r - .012, -.014), (r + .008, -.012), (r + .008, .012), (r - .012, .014)], (0, y, 0), 28, DARK, 'wood')
    m.lathe([(.19, .93), (.10, .90), (0, .89)], sides=24, color='#ffedc2', tex='washi', look='glow')
    m.tube([(-.13, .965, 0), (0, .985, 0), (.13, .965, 0)], .008, 6, DARK, n=7)
    tassel(m, (.0, .50, .165), .055, '#b4483c')


def futon(m):
    n = 34
    w, d = 1.16, 1.84
    x, z = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, 48), indexing='ij')
    q = lambda k: (np.clip((1 - np.abs(x) ** 8) * (1 - np.abs(z) ** 12), 0, 1)) ** k
    # Mattress, two layers with a piped edge.
    for i, (y, c) in enumerate([(.058, '#efe4cd'), (.152, '#f8f1e2')]):
        m.box((w + .01 - i * .03, .092, d + .01 - i * .03), (0, y, 0), c, 'cloth', bevel=.030, seg=.09, vary=.02)
        ring(m, w + .012 - i * .03, d + .012 - i * .03, y, .009, '#7f93a8' if i else '#c9a877')
    # The quilt: squares sewn down, a wave of folds, turned back near the pillow to show its lining.
    qx, qz = w * .53, d * .5
    X = x * qx
    Zt = np.linspace(-.40, 1, 48)[None] * np.ones((n, 1))
    Z = Zt * qz
    stitch = np.minimum(np.abs(((X / .19 + .5) % 1) - .5), np.abs(((Z / .19 + .5) % 1) - .5)) * 2
    top = .255 + .030 * np.clip(stitch * 2.0, 0, 1) ** .55 + .014 * np.sin(X * 6 + Z * 3) * np.sin(Z * 5)
    side = np.abs(x)
    drop = smooth(.93, 1.0, side) + smooth(.95, 1, Zt) * (1 - smooth(.93, 1.0, side))
    Y = top - drop * .13
    P = np.stack([X * (1 + .012 * np.sin(Z * 9) * (side > .9)), Y, Z], -1)
    base = np.array([rgb('#416490')])
    c = np.broadcast_to(base, P.shape).copy()
    c = c * (1 + .10 * (noise3(np.stack([X * 6, Z * 6, X * 0], -1)) - .5))[..., None]
    m.sheet(P, c, 'cloth', uv=np.stack([X, Z], -1), flip=True)
    skirt(m, P, .155)
    # Crests of white thread along the quilt.
    for i in range(4):
        for j in range(5):
            cx, cz = -.40 + i * .267, -.10 + j * .20 + (.0 if i % 2 else .05)
            crest(m, (cx, .291, cz), .050, '#e9e2cf' if (i + j) % 3 else '#d98c86')
    # The turned edge.
    t = np.linspace(0, 1, 9)
    x1 = np.linspace(-1, 1, 24)
    a = t * np.pi
    fold = np.stack(np.broadcast_arrays(x1[:, None] * qx * 1.005, .295 + .030 * np.sin(a)[None] + .006 * np.sin(x1 * 9)[:, None], -.40 * qz - .03 * np.sin(a)[None] + (a[None] / np.pi) * .24), -1)
    m.sheet(fold, '#f2ead9', 'cloth', flip=True, double=True)
    # Pillow, round and long, with a cloth around its middle.
    m.cushion((.62, .20, .30), (0, .275, -.70), '#fbf6ea', puff=.36, n=18, edge=.12)
    m.cushion((.34, .212, .312), (0, .277, -.70), '#c9665c', puff=.36, n=14, edge=.14, pinch=.0)
    for s in (-1, 1):
        tassel(m, (s * .312, .275, -.58), .045, '#c9665c', (s, -.6, 0))


def ring(m, w, d, y, r, color):
    """Piping all around a rectangle."""
    k = .06
    pts = [(cx * (w / 2 - k) + np.cos(np.radians(a + b)) * k, y, cz * (d / 2 - k) + np.sin(np.radians(a + b)) * k)
           for cx, cz, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for b in (0, 45, 90)]
    pts.append(pts[0])
    m.tube(pts, r, 6, color, 'cloth', n=40, caps=False, bend=False)


def skirt(m, P, to):
    """The sides of a cloth, from its border straight down to a height."""
    edge = np.concatenate([P[0, :], P[1:, -1], P[-1, -2::-1]])
    low = edge.copy()
    low[:, 1] = to + .004 * np.sin(np.arange(len(edge)) * 1.3)
    low[:, 0] *= 1.02
    m.sheet(np.stack([edge, (edge + low) / 2 * [1.01, 1, 1], low], 1), '#37567e', 'cloth', double=True)


def crest(m, at, r, color, petals=5, y=.003):
    """A flat plum blossom sewn on cloth."""
    at = np.asarray(at, float)
    for i in range(petals):
        a = 2 * np.pi * i / petals
        c = at + [np.sin(a) * r * .56, y, np.cos(a) * r * .56]
        t = np.linspace(0, 2 * np.pi, 10)[:-1]
        V = np.concatenate([[c], c + np.stack([np.sin(t), 0 * t, np.cos(t)], 1) * r * .40])
        k = np.arange(9)
        m.add(V, np.stack([np.zeros(9, int), 1 + k, 1 + (k + 1) % 9], 1), color, 'cloth', uv=V[:, [0, 2]], N=np.tile([0, 1., 0], (10, 1)), ao=.2, solid=False)


def ikebana(m):
    """A low dish of water on a lacquer stand: a branch of plum, irises, a stone."""
    m.box((.72, .028, .42), (0, .10, 0), '#2c2226', 'plain', 'lacquer', bevel=.010, seg=.1)
    for s in (-1, 1):
        m.box((.05, .075, .38), (s * .27, .044, 0), '#2c2226', 'plain', 'lacquer', bevel=.010)
        m.box((.09, .014, .40), (s * .27, .008, 0), '#a8433a', 'plain', 'lacquer', bevel=.004)
    y = .114
    prof = [(0, .004), (.20, 0), (.225, .012), (.262, .062), (.275, .098), (.268, .104), (.250, .090), (.236, .072)]
    vase(m, prof, (0, y, 0), '#3f7f80', drip='#9cc3b0', sides=36)
    m.lathe([(.245, .074), (0, .075)], (0, y, 0), 30, '#5fa5a0', look='water', ao=.5)
    for i, (x, z, r) in enumerate([(.10, .06, .055), (.16, .01, .036), (.045, .105, .030)]):
        m.stone(r, (x, y + .075, z), '#6d6f70', 2, squash=(1, .7, .9), moss='#6f8f4a')
    # A flower holder of iron needles.
    m.lathe([(.06, .06), (.062, .09), (0, .09)], (-.06, y, -.01), 14, IRON, 'plain', 'iron')
    root = np.array([-.06, y + .08, -.01])

    def branch(pts, r0, r1):
        p = root + np.asarray(pts, float)
        m.tube(p, [r0, (r0 + r1) / 2, r1], 7, '#5a4038', 'wood', n=len(p) * 5, wave=lambda a, t: 1 + .16 * np.sin(3 * a + 25 * t))
        return p
    b1 = branch([(0, 0, 0), (-.05, .26, .0), (.03, .52, -.04), (-.06, .82, -.02), (.05, 1.10, .02), (.02, 1.235, .04)], .021, .007)
    b2 = branch([(-.045, .30, 0), (-.16, .44, .04), (-.20, .62, .06), (-.29, .74, .05)], .013, .005)
    b3 = branch([(.0, .58, -.03), (.14, .70, .02), (.25, .72, .04), (.37, .86, .03)], .012, .004)
    b4 = branch([(-.04, .84, -.02), (-.16, .95, .0), (-.20, 1.08, .02)], .009, .004)
    r = m.rng
    spots = [(b, i, t) for b in (b1, b2, b3, b4) for i in range(len(b) - 1) for t in (.35, .85)]
    for n, (b, i, t) in enumerate(spots):
        if b is b1 and i < 2:
            continue
        p = b[i] + (b[i + 1] - b[i]) * t
        d = unit(r.normal(size=3) + [0, .3, .9])
        if n % 4 == 3:
            m.add(*blob(.015, p + d * .02, 1, (1, 1.2, 1)), '#d9607a', vary=.05)
        else:
            m.flower(p + d * .012, d, .046 + r.random() * .014, '#f6c3cd', '#f1c75a', 5, .4, notch=.1, tip='#e98ba2', turns=r.random() * 6)
    # Irises and their blades.
    for i, (dx, hh, lean) in enumerate([(.035, .42, .10), (.065, .30, .28), (.0, .26, -.25)]):
        q = root + [dx, 0, .03]
        top = q + [lean * .5, hh, .05]
        m.tube([q, (q + top) / 2 + [lean * .05, 0, 0], top], .007, 6, '#5d8a4f', 'plain', 'satin', n=6)
        for k in range(3):
            a = k * 2.09 + i
            m.leaf(top, (np.sin(a), .55, np.cos(a)), .085, .030, '#5a55a8', bend=1.0, tip='#8f86d8', fold=.1)
            m.leaf(top, (np.sin(a + 1), 2.4, np.cos(a + 1)), .062, .018, '#6d63bd', bend=.1, tip='#b3a8ea')
        m.add(*blob(.011, top + [0, .012, 0]), '#e9b83f')
    for i in range(8):
        a = i * .8 - 2.6
        m.leaf(root + [.02, 0, .02], (np.sin(a) * .42, 1, .18 + .1 * np.cos(i)), .28 + .10 * (i % 3), .015, '#46794a', bend=.16, fold=.4, rows=6, tip='#83ad5c')


def kamidana(m):
    """A small shrine on its shelf: three doors, a straw rope with paper lightning, sakaki in white vases, lamps."""
    m.box((1.08, .05, .52), (0, .115, .02), PALE, bevel=.010, seg=.15)
    m.box((1.02, .03, .46), (0, .076, .02), CEDAR, bevel=.006, seg=.2)
    for s in (-1, 1):  # carved brackets
        with m.at(s * .40, .06, -.02):
            m.box((.05, .058, .40), (0, -.030, 0), WALNUT, bevel=.012)
    y = .14
    # Two steps, then the house.
    m.box((.74, .035, .36), (0, y + .017, -.02), PALE, bevel=.006, seg=.2)
    m.box((.66, .035, .28), (0, y + .052, -.05), PALE, bevel=.006, seg=.2)
    y += .07
    H = .34
    for x in (-.30, -.105, .105, .30):
        m.tube([(x, y, .06), (x, y + H, .06)], .017, 10, PALE, caps=False)
        m.lathe([(.022, 0), (.024, .012), (.018, .02)], (x, y, .06), 10, BRASS, look='metal')
    m.box((.62, H, .20), (0, y + H / 2, -.07), '#d9b182', bevel=.006, seg=.12)
    m.box((.68, .030, .05), (0, y + H - .015, .06), PALE, bevel=.006)
    for i, x in enumerate((-.203, 0, .203)):  # doors
        w = .165
        for s in (-1, 1):
            with m.at(x + s * w / 4, y + .155, .036):
                m.box((w / 2 - .006, .27, .012), color=HONEY, bevel=.003, seg=0)
                m.box((w / 2 - .034, .10, .008), (0, .065, .006), '#8f5c39', bevel=.002, seg=0)
                m.box((w / 2 - .034, .10, .008), (0, -.065, .006), '#8f5c39', bevel=.002, seg=0)
                stud(m, (-s * .024, 0, .008), .008)
    m.lathe([(0, 0), (.045, 0), (.048, .006), (.040, .012), (0, .013)], (0, y + .17, .064), 20, '#cfd8d6', look='metal', R=turn(90))
    m.lathe([(.047, 0), (.054, .008), (.047, .016)], (0, y + .17, .058), 20, BRASS, look='metal', R=turn(90))
    # The roof: curved boards of bark, layer over layer, with crossed finials and logs.
    top = y + H
    for layer in range(5):
        k = layer / 4
        w = .98 - .04 * k
        x = np.linspace(-w / 2, w / 2, 13)
        t = np.linspace(-1, 1, 15)
        z = t * (.235 - .012 * layer)
        yy = top + .012 + layer * .017 + .165 * (1 - np.abs(t)) ** 1.35 * (1 - .06 * k)
        flare = .022 * np.abs(x / (w / 2)) ** 4
        P = np.stack(np.broadcast_arrays(x[:, None], yy[None] + flare[:, None], z[None] - .02), -1)
        c = mix(rgb('#4d6f62'), rgb('#6d9180'), k)
        m.sheet(P, c, 'wood', flip=True)
        low = P - [0, .017, 0]
        for e in (0, -1):
            m.sheet(np.stack([P[:, e], low[:, e]], 1), c * .8, 'wood', flip=e == -1)
            m.sheet(np.stack([P[e, :], low[e, :]], 1), c * .8, 'wood', flip=e == 0)
        if layer == 0:
            m.sheet(low, c * .7, 'wood')
    ridge = top + .262
    m.box((.96, .034, .05), (0, ridge - .010, -.02), DARK, bevel=.006)
    for i in range(5):
        x = -.36 + i * .18
        m.tube([(x, ridge + .020, -.085), (x, ridge + .020, .045)], [.017, .020, .017], 10, HONEY)
        for z in (-.086, .046):
            m.lathe([(0, 0), (.018, 0), (.018, .004), (0, .005)], (x, ridge + .02, z), 10, BRASS, look='metal', R=turn(90 if z > 0 else -90))
    for s in (-1, 1):
        for q in (-1, 1):
            m.beam((s * .455, ridge - .05, -.02 - q * .05), (s * .455, ridge + .105, -.02 + q * .065), .022, .030, color=PALE, bevel=.004, seg=0)
    # Straw rope and paper.
    pts = [(-.36, y + H - .02, .125), (-.18, y + H - .065, .14), (0, y + H - .080, .145), (.18, y + H - .065, .14), (.36, y + H - .02, .125)]
    m.rope(pts, .026, twists=11, sides=6)
    for i in range(5):
        x = -.24 + i * .12
        yy = y + H - .085 - .012 * (1 - abs(i - 2) / 2)
        shide(m, (x, yy, .152), .032)
    for i in range(3):
        x = -.18 + i * .18
        tassel(m, (x, y + H - .085, .145), .06, '#d9bd78')
    # Offerings.
    for s in (-1, 1):
        vase(m, [(0, 0), (.022, 0), (.026, .01), (.036, .045), (.030, .075), (.018, .10), (.024, .12), (.016, .118)], (s * .43, .14, .10), '#f3f1ea', foot='#f3f1ea', sides=14)
        for i in range(9):
            a = i * 2.4
            m.leaf((s * .43, .255 + .012 * i, .10), (np.cos(a), .75, np.sin(a)), .085, .024, '#2f6b45', bend=.4, tip='#5f9a5c')
        with m.at(s * .43, .14, -.10):
            lantern(m, .045, .16, wood='#7a3b30', handle=False)
    for x, h in ((-.09, .05), (.09, .05), (0, .022)):
        vase(m, [(0, 0), (.024, 0), (.030, .012), (.030, h), (.022, h + .012), (.012, h + .012)], (x, .14 + .035, .145), '#f6f4ee', foot='#f6f4ee', sides=12)
    m.lathe([(.024, .024), (.012, .034), (0, .038)], (0, .175, .145), 10, '#ffffff', 'plaster')


def shide(m, at, w):
    """Paper folded in lightning."""
    x, y, z = at
    for i in range(4):
        a = np.array([[x + w * (.30 * (i % 2) - .5), y - i * w * .62, z + .004 * i], [x + w * (.30 * (i % 2) + .5), y - i * w * .62 - w * .22, z + .004 * i]])
        b = a - [w * .10, w * .92, -.006]
        m.sheet(np.stack([a, b], 0), '#fbfaf4', 'washi', double=True, ao=.35, solid=False)


def low_table(m, w=1.36, d=.98, h=.63):
    """A chabudai: a round-cornered top of matched boards, a drawer, legs bent like a cat's."""
    n = 7
    for i in range(n):
        bw = (w - .16) / n
        m.box((bw - .002, .046, d - .02), (-(w - .16) / 2 + bw * (i + .5), h - .012, 0), CEDAR, bevel=.004, seg=.16, grain='z', vary=.07)
    for s in (-1, 1):  # bread-board ends with butterfly keys
        m.box((.082, .052, d), (s * (w / 2 - .041), h - .012, 0), WALNUT, bevel=.016, seg=.16)
    for z in (-.25, .25):
        for i in range(3):
            x = (-.38, 0, .38)[i]
            for s in (-1, 1):
                m.beam((x, h + .0125, z), (x + s * .030, h + .0125, z), .012, .003, color='#4a2c20', bevel=0, seg=0)
                m.box((.012, .003, .030), (x + s * .030, h + .0125, z), '#4a2c20', bevel=0, seg=0)
    for s in (-1, 1):
        m.box((w - .30, .10, .028), (0, h - .085, s * (d / 2 - .11)), WALNUT, bevel=.008, seg=.2)
        m.box((.028, .10, d - .24), (s * (w / 2 - .15), h - .085, 0), WALNUT, bevel=.008, seg=.2)
    m.box((.40, .075, .02), (0, h - .086, d / 2 - .092), HONEY, bevel=.005)
    handle(m, (0, h - .082, d / 2 - .080), .05)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - .15), sz * (d / 2 - .12)
            m.tube([(x, h - .04, z), (x + sx * .028, h - .20, z + sz * .022), (x + sx * .012, h - .42, z + sz * .010), (x + sx * .042, .035, z + sz * .032)], [.052, .050, .032, .040], 12, WALNUT, n=14)
            m.lathe([(0, -.005), (.044, -.005), (.050, .010), (.044, .028), (.034, .034)], (x + sx * .042, .035, z + sz * .032), 12, BRASS, look='metal')
    return h + .012


def handle(m, at, w, color=IRON):
    """A drop handle on its two plates."""
    x, y, z = at
    for s in (-1, 1):
        m.lathe([(0, 0), (.015, 0), (.016, .003), (.008, .008), (0, .010)], (x + s * w * .8, y + .012, z), 10, color, look='iron', R=turn(90))
    m.tube([(x - w * .8, y + .012, z + .010), (x - w * .72, y - .022, z + .016), (x, y - .034, z + .018), (x + w * .72, y - .022, z + .016), (x + w * .8, y + .012, z + .010)], .0058, 6, color, 'plain', 'iron', n=11)


def shoji_screen(m):
    """Three leaves of paper that fold, with a mountain painted in ink across them."""
    w, h = .575, 1.60
    for i, (x, z, a) in enumerate([(-.585, -.03, 17), (0, -.03, -17), (.585, -.03, 17)]):
        with m.at(x, h / 2 + .035, z, ry=a):
            frame(m, w, h, .042, .04, DARK, foot=.05)
            m.box((w - .09, .30, .016), (0, -h / 2 + .20, 0), HONEY, bevel=.004, seg=.1)
            for k in range(4):
                m.box((.008, .27, .022), (-.17 + k * .113, -h / 2 + .20, 0), WALNUT, bevel=.002, seg=0)
            m.box((w - .08, .03, .034), (0, -h / 2 + .365, 0), DARK, bevel=.005)
            ph = h - .435
            with m.at(0, .174):
                X, Y = np.meshgrid([-.247, .247], [-ph / 2, ph / 2], indexing='ij')
                P = np.stack([X, Y, np.full_like(X, .002)], -1)
                m.picture(P, 'screen', st=np.stack([(i + .5 + X / .52) / 3, Y / ph + .5], -1), ao=.5)
                m.sheet(P - [0, 0, .006], rgb(WASHI), 'washi', flip=True, ao=.5)
                lattice(m, w - .08, ph, 3, 5, .010, .010, WALNUT, z=-.010)
            for sx in (-1, 1):  # corner plates
                for sy in (-1, 1):
                    m.box((.05, .05, .044), (sx * (w / 2 - .024), sy * (h / 2 - .024), 0), BRASS, 'plain', 'metal', bevel=.004, seg=0)
            m.box((.055, .035, .07), (-w / 2 + .03, -h / 2 - .017, 0), DARK, bevel=.008)
            m.box((.055, .035, .07), (w / 2 - .03, -h / 2 - .017, 0), DARK, bevel=.008)
    for s in (-1, 1):
        for y in (.4, .85, 1.35):
            m.lathe([(.011, -.03), (.013, 0), (.011, .03)], (s * .2925, y, -.03 + (-.085 if s < 0 else .085)), 8, BRASS, look='metal')


def tansu(m):
    """A chest of drawers with iron at every corner."""
    w, h, d = 1.36, 1.05, .62
    y0 = .05
    m.box((w, h - .05, d - .03), (0, y0 + (h - .05) / 2, -.02), '#7d4a30', bevel=.012, seg=.14)
    m.box((w + .08, .055, d + .08), (0, y0 + h - .022, -.01), WALNUT, bevel=.018, seg=.16)
    m.box((w - .06, .05, d - .10), (0, .028, -.02), DARK, bevel=.008)
    rows = [(.26, [1]), (.26, [.5, .5]), (.22, [.36, .36, .28]), (.16, [.5, .5])]
    y = y0 + .035
    z = d / 2 - .035
    for r, (hh, cols) in enumerate(rows):
        x = -(w - .10) / 2
        for k in cols:
            cw = (w - .10) * k
            cx, cy = x + cw / 2, y + hh / 2
            m.box((cw - .014, hh - .014, .034), (cx, cy, z + .006), CEDAR, bevel=.007, seg=.12, vary=.06)
            # Iron: corners, lock plate, handle.
            for sx in (-1, 1):
                for sy in (-1, 1):
                    plate(m, (cx + sx * (cw / 2 - .008), cy + sy * (hh / 2 - .008), z + .0245), -sx * .05, -sy * .05)
            m.lathe([(0, 0), (.030, 0), (.032, .003), (.026, .006), (0, .007)], (cx, cy + .015, z + .023), 6 if r % 2 else 12, IRON, look='iron', R=turn(90))
            handle(m, (cx, cy + .012, z + .030), min(.085, cw * .16))
            x += cw
        y += hh + .004
    for s in (-1, 1):  # straps
        m.box((.045, h - .05, .010), (s * (w / 2 - .020), y0 + (h - .05) / 2, z + .012), IRON, 'plain', 'iron', bevel=.003, seg=0)
        for i in range(6):
            stud(m, (s * (w / 2 - .020), y0 + .06 + i * .175, z + .016), .011, '#6b6a70')
        for zz in (-.27, .22):
            m.box((.010, h - .06, .05), (s * (w / 2 + .001), y0 + (h - .05) / 2, zz), IRON, 'plain', 'iron', bevel=.002, seg=0)
        with m.at(s * (w / 2 + .006), .74, -.02, ry=s * 90):
            handle(m, (0, 0, 0), .10)


def plate(m, at, sx, sy):
    """A corner of iron: a curved triangle lying on the wood."""
    x, y, z = at
    t = np.linspace(0, 1, 5)
    a = np.stack([x + sx * t, np.full(5, y), np.full(5, z)], 1)
    b = np.stack([x + sx * t ** 1.6 * .98, y + sy * (1 - t) ** 1.6, np.full(5, z)], 1)
    m.sheet(np.stack([a, b], 0), IRON, 'plain', 'iron', flip=sx * sy > 0, ao=.3, solid=False)


def tea_set(m):
    """An iron kettle on a tray, two raku bowls, a whisk, sweets."""
    m.box((1.20, .026, .72), (0, .030, 0), '#6b2f27', 'plain', 'lacquer', bevel=.010, seg=.1)
    for s in (-1, 1):
        m.box((1.22, .046, .026), (0, .050, s * .36), '#4c211d', 'plain', 'lacquer', bevel=.010, seg=.2)
        m.box((.026, .046, .70), (s * .60, .050, 0), '#4c211d', 'plain', 'lacquer', bevel=.010, seg=.2)
        m.box((.12, .018, .60), (s * .42, .009, 0), '#4c211d', 'plain', 'lacquer', bevel=.004)
    y = .043
    # Kettle: cast iron with hail all around, resting on a ring of straw.
    with m.at(-.26, y, -.04):
        m.lathe([(.13, 0), (.155, .012), (.13, .026)], sides=24, color='#c9a765', tex='straw')
        prof = [(0, .022), (.12, .020), (.150, .04), (.185, .085), (.200, .135), (.190, .19), (.150, .235), (.095, .256), (.085, .262), (.086, .272), (.078, .272)]
        c = [mix(rgb('#2d3438'), rgb('#4a5558'), i / 10) for i in range(11)]
        m.lathe(prof, sides=30, tex='stone', look='iron', colors=c)
        for r_ in range(4):
            for i in range(22):
                a = 2 * np.pi * (i + .5 * (r_ % 2)) / 22
                yy = .105 + r_ * .028
                rr = np.interp(yy, [p[1] for p in prof[2:7]], [p[0] for p in prof[2:7]])
                m.add(*blob(.0068, (np.sin(a) * rr, yy, np.cos(a) * rr), 0), '#59656a', look='iron', ao=.3, solid=False)
        m.lathe([(.080, .266), (.083, .276), (.055, .290), (.016, .296), (.012, .302), (.020, .312), (.018, .326), (0, .332)], sides=20, color='#6e6a52', look='metal')
        m.tube([(-.165, .13, 0), (-.235, .155, 0), (-.262, .205, 0), (-.292, .232, 0)], [.036, .028, .021, .017], 10, '#3a4448', 'stone', 'iron', n=10)
        m.tube([(-.13, .225, 0), (-.155, .32, 0), (-.09, .42, 0), (0, .445, 0), (.09, .42, 0), (.155, .32, 0), (.13, .225, 0)], .0105, 8, '#2f3639', 'plain', 'iron', n=22)
        m.tube([(-.075, .434, 0), (0, .449, 0), (.075, .434, 0)], .017, 8, '#c9a765', 'straw', n=9)
    for x, z, c, dr in ((.12, .17, '#3a3033', '#b2563f'), (.36, .02, '#7f9a86', '#d8dcc4')):
        with m.at(x, y, z, ry=40 * x):
            prof = [(0, .012), (.040, .010), (.043, 0), (.052, 0), (.055, .014), (.088, .040), (.098, .080), (.095, .118), (.089, .121), (.084, .112), (.085, .085)]
            vase(m, prof, color=c, drip=dr, sides=24, foot='#4d3b33')
            m.lathe([(.087, .084), (.05, .087), (0, .088)], sides=20, color='#7fa04c', look='water', ao=.5)
    # Whisk of split bamboo, and its scoop.
    with m.at(.42, y, -.20):
        m.lathe([(0, 0), (.020, 0), (.022, .05), (.021, .055)], sides=12, color='#d9bb7c', tex='wood')
        m.lathe([(.023, .050), (.026, .056), (.023, .062)], sides=12, color=INK, tex='cloth')
        for i in range(18):
            a = i * 2 * np.pi / 18
            s, c_ = np.sin(a), np.cos(a)
            m.tube([(s * .020, .055, c_ * .020), (s * .036, .09, c_ * .036), (s * .030, .128, c_ * .030), (s * .020, .134, c_ * .020)], .0024, 4, '#e6cd95', 'plain', n=6, caps=False, ao=.6)
    m.tube([(.10, .054, -.26), (.24, .056, -.25), (.29, .066, -.247), (.315, .078, -.245)], [.007, .006, .010, .008], 6, '#c99f5e', n=10)
    # A small plate with three sweets.
    with m.at(-.02, y, .22):
        vase(m, [(0, .004), (.05, 0), (.06, .006), (.095, .018), (.098, .022), (.09, .022), (.05, .010), (0, .009)], color='#31476b', sides=22, drip='#5f79a0')
        for i, c in enumerate(('#f0b4bd', '#f4efe0', '#9dba76')):
            a = i * 2.09 + .4
            m.add(*blob(.030, (.036 * np.sin(a), .032, .036 * np.cos(a)), 2, (1, .82, 1)), c, 'glaze', 'satin')


def tokonoma(m, back=True):
    """The alcove: a raised floor, a post left as the tree made it, a scroll, a vase with a camellia."""
    w, d, h = 1.34, .68, 1.55
    m.box((w, .10, d), (0, .055, 0), WALNUT, bevel=.012, seg=.14)
    m.box((w - .10, .022, d - .09), (0, .112, -.02), '#b98452', bevel=.006, seg=.12)
    m.box((w - .06, .03, .045), (0, .115, d / 2 - .035), DARK, 'plain', 'lacquer', bevel=.010)
    zb = -d / 2 + .04
    X, Y = np.meshgrid(np.linspace(-w / 2 + .05, w / 2 - .05, 16), np.linspace(.11, h - .06, 18), indexing='ij')
    m.sheet(np.stack([X, Y, np.full_like(X, zb)], -1), '#b9ab7c', 'plaster')
    m.box((w - .06, h - .12, .03), (0, h / 2 + .02, zb - .02), '#a89a6c', 'plaster', bevel=.004, seg=.3)
    # Left: squared. Right: a trunk of cypress, polished, with its knots.
    m.box((.075, h - .06, .075), (-w / 2 + .05, h / 2 + .02, d / 2 - .33), DARK, bevel=.012, seg=.2)
    x = w / 2 - .065
    m.tube([(x, .08, d / 2 - .30), (x + .006, .5, d / 2 - .305), (x - .006, 1.0, d / 2 - .295), (x + .004, h - .02, d / 2 - .30)], [.058, .050, .047, .050], 14, '#b3764a', 'wood', 'satin', n=22,
           wave=lambda a, t: 1 + .05 * np.sin(2 * a + 9 * t) + .10 * np.exp(-((t - .36) / .03) ** 2) * (np.cos(a - 1) > .6) + .09 * np.exp(-((t - .70) / .03) ** 2) * (np.cos(a - 2.4) > .6))
    m.box((w, .085, .09), (0, h - .015, d / 2 - .30), DARK, bevel=.012, seg=.2)
    m.box((w - .15, .16, .025), (0, h - .125, d / 2 - .31), '#cfc295', 'plaster', bevel=.003, seg=.15)
    m.box((w - .13, .022, .035), (0, h - .210, d / 2 - .31), WALNUT, bevel=.005)
    scroll(m, (-.14, .36, zb + .022), .34, .92)
    # The vase: bamboo green over clay, one camellia.
    with m.at(.30, .124, .08):
        m.lathe([(0, 0), (.12, 0), (.125, .008), (.12, .018), (0, .018)], sides=6, color='#2c2226', look='lacquer')
        vase(m, [(0, .018), (.048, .018), (.055, .028), (.092, .09), (.098, .14), (.075, .20), (.036, .245), (.030, .275), (.042, .30), (.034, .30), (.026, .275)], color='#5f8f86', drip='#b9cfa9', sides=22)
        m.tube([(0, .27, 0), (.03, .38, .01), (-.02, .50, .02), (.05, .60, .03)], [.009, .008, .006, .005], 6, '#5f4436', n=12)
        m.tube([(.0, .44, .015), (-.09, .50, .03), (-.13, .57, .03)], .005, 5, '#5f4436', n=7)
        for p, r_ in (((.055, .605, .035), .070), ((-.135, .575, .035), .045)):
            m.flower(p, (.1, .35, 1), r_, '#c23b3f', '#f1c75a', 6, .5, tip='#dd6a62')
            m.flower(np.array(p) + [0, 0, .010], (.1, .35, 1), r_ * .66, '#b52f37', '#f1c75a', 5, .8, turns=.5)
        for i, (p, dd) in enumerate([((.03, .38, .01), (.9, .5, .4)), ((.02, .42, .01), (-.8, .5, .6)), ((.0, .50, .02), (.9, .8, .1)), ((.04, .57, .03), (-.5, 1, .1)), ((-.10, .52, .03), (-.6, -.3, .7)), ((.03, .34, .01), (.4, .1, 1)), ((.05, .60, .03), (.9, .2, .5))]):
            m.leaf(p, dd, .115, .030, '#2f6643', bend=.35, tip='#5c9560')


def scroll(m, at, w, h):
    """A hanging scroll: brocade, paper, a painting, rollers. `at`: middle of its lower edge."""
    x, y, z = at
    with m.at(x, y + h / 2, z):
        for hh, ww, c, zz, tx in ((h, w, '#6d7a55', 0, 'cloth'), (h * .80, w * .84, '#d8c08a', .003, 'cloth')):
            m.box((ww, hh, .004), (0, 0, zz), c, tx, bevel=0, seg=.1, hide='z-', ao=.6)
        ph, pw = h * .66, w * .70
        X, Y = np.meshgrid([-.5, .5], [-.5, .5], indexing='ij')
        m.picture(np.stack([X * pw, Y * ph, np.full_like(X, .0075)], -1), 'scroll', ao=.3)
        for s, r_ in ((1, .012), (-1, .019)):
            m.tube([(-w * .54, s * h / 2, .006), (w * .54, s * h / 2, .006)], r_, 10, DARK)
            if s < 0:
                for q in (-1, 1):
                    m.tube([(q * w * .54, s * h / 2, .006), (q * (w * .54 + .03), s * h / 2, .006)], [.016, .023, .021], 10, '#efe6d2', 'plain', 'glaze', n=5)
        m.tube([(-w * .3, h / 2, .006), (0, h / 2 + .10, -.004), (w * .3, h / 2, .006)], .004, 5, '#b9a36a', 'cloth', bend=False, n=3)
        for q in (-1, 1):
            m.box((.016, h * .16, .003), (q * w * .17, h / 2 - h * .085, .005), '#8d3f36', 'cloth', bevel=0, seg=0)


def zabuton(m):
    """Two cushions, one half on the other, with a tie in the middle and tassels at the corners."""
    def one(size, at, ry, color, thread, motif):
        with m.at(*at, ry=ry):
            def colors(x, z):
                c = np.broadcast_to(rgb(color), (*x.shape, 3)).copy()
                r = np.hypot(x, z)
                if motif == 'ring':
                    k = smooth(.05, .02, np.abs(r - .52)) * .8
                else:
                    k = smooth(.05, .0, np.abs(((x + z) * 3) % 1 - .5) - .06) * .22
                return mix(c, rgb(thread), k[..., None])
            m.cushion((size, .21, size), (0, .105, 0), color, puff=.42, n=26, edge=.10, colors=colors, dent=.40, pinch=.07)
            k = size / 2 * .985
            ring(m, size * .972, size * .972, .105, .009, thread)
            m.add(*blob(.020, (0, .165, 0), 1, (1.2, .6, 1.2)), thread, 'cloth')
            for i in range(4):
                a = i * np.pi / 2
                m.tube([(0, .168, 0), (np.cos(a) * .035, .178, np.sin(a) * .035), (np.cos(a) * .06, .166, np.sin(a) * .06)], .005, 5, thread, 'cloth', n=5)
            for sx in (-1, 1):
                for sz in (-1, 1):
                    tassel(m, (sx * k * .97, .105, sz * k * .97), .062, thread, (sx, -.8, sz))
    one(.72, (-.30, .004, -.02), 4, '#3f6f73', '#e6d2a0', 'ring')
    one(.70, (.24, .085, .02), -13, '#a24a55', '#efd9a8', 'stripe')


def aquarium(m):
    """The tank on the shelf: posts of lacquer with brass, gravel, stones, wood and plants. The game adds water, glass and fish."""
    w, h, d = 1.44, .84, .55
    m.box((w, .06, d), (0, .032, 0), DARK, bevel=.014, seg=.2)
    m.box((w - .05, .045, d - .05), (0, .082, 0), CEDAR, bevel=.008, seg=.2)
    m.box((w - .03, .018, .010), (0, .035, d / 2), BRASS, 'plain', 'metal', bevel=.002, seg=0)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - .035), sz * (d / 2 - .035)
            m.box((.034, h - .16, .034), (x, .10 + (h - .16) / 2, z), DARK, bevel=.007, seg=.2)
            for y in (.13, h - .09):
                m.box((.044, .03, .044), (x, y, z), BRASS, 'plain', 'metal', bevel=.006, seg=0)
        m.box((.03, .025, d - .08), (sx * (w / 2 - .035), h - .085, 0), DARK, bevel=.006)
    # A lid of slats with a handle.
    for s in (-1, 1):
        m.box((w, .035, .05), (0, h - .052, s * (d / 2 - .025)), WALNUT, bevel=.009, seg=.2)
        m.box((.05, .035, d - .10), (s * (w / 2 - .025), h - .052, 0), WALNUT, bevel=.009, seg=.2)
    for i in range(17):
        m.box((.030, .016, d - .09), (-w / 2 + .10 + i * (w - .20) / 16, h - .045, 0), '#8d5a3a', bevel=.004, seg=0, vary=.08)
    m.tube([(-.09, h - .036, 0), (-.08, h - .008, 0), (.08, h - .008, 0), (.09, h - .036, 0)], .007, 6, BRASS, 'plain', 'metal', n=12)
    # The back: deep water painted on it, lighter above.
    X, Y = np.meshgrid(np.linspace(-w / 2 + .05, w / 2 - .05, 30), np.linspace(.10, h - .08, 16), indexing='ij')
    k = (Y - .1) / .66
    c = mix(rgb('#173f4f'), rgb('#4fa39f'), (k ** 1.2)[..., None])
    c = mix(c, rgb('#9fd6c4'), (np.clip(noise3(np.stack([X * 5 + Y * 2.4, X * 0, X * 0], -1)) - .58, 0, 1) * 1.6 * k)[..., None])
    m.sheet(np.stack([X, Y, np.full_like(X, -d / 2 + .03)], -1), c, look='glaze', ao=.4)
    reef(m, w - .10, d - .10, .10)


def reef(m, w, d, y, big=1.0):
    """The bottom of a tank."""
    r = m.rng
    X, Z = np.meshgrid(np.linspace(-w / 2, w / 2, 40), np.linspace(-d / 2, d / 2, 14), indexing='ij')
    H = .045 + .05 * noise3(np.stack([X * 2.4, Z * 3, X * 0], -1)) + .05 * smooth(.1, -.5, Z / d) * big
    c = mix(rgb('#cdb88c'), rgb('#efe0b8'), noise3(np.stack([X * 30, Z * 30, X * 0], -1))[..., None])
    m.sheet(np.stack([X, y + H, Z], -1), c, 'plaster', flip=True)
    ground = lambda x, z: y + float(np.interp(z, [-d / 2, d / 2], [.115, .06]))
    for i in range(26):
        x, z = (r.random() - .5) * w * .94, (r.random() - .5) * d * .8
        m.stone(.012 + r.random() * .016, (x, ground(x, z), z), ['#d9cbb0', '#8c8f8a', '#b9836a', '#6d7a7c'][i % 4], 1, squash=(1, .6, 1), tex='plain')
    for x, z, s in ((-w * .33, -.05, .105), (-w * .24, .06, .06), (-w * .41, .06, .055), (w * .31, -.04, .12), (w * .41, .05, .06)):
        m.stone(s * big ** .5, (x, ground(x, z) + s * .3, z), '#5f6a6b', 2, rough=.3, squash=(1, .95, .8), moss='#5d8a4d')
    # Driftwood across the middle.
    p = [(-w * .16, ground(0, 0) - .01, .05), (-w * .06, y + .16, .0), (w * .05, y + .21, -.06), (w * .13, y + .33, -.05)]
    m.tube(p, [.032, .026, .018, .008], 8, '#6b4a34', 'wood', n=16, wave=lambda a, t: 1 + .2 * np.sin(3 * a + 14 * t))
    m.tube([p[1], (w * .0, y + .30, .03), (-w * .03, y + .40, .04)], [.016, .010, .005], 6, '#6b4a34', 'wood', n=9)
    for n, (cx, cz, k, tall, col) in enumerate([(-w * .38, -.10, 9, .36, '#3f8a56'), (-w * .20, -.12, 7, .25, '#7fae4a'), (w * .24, -.12, 9, .40, '#2f7a5a'), (w * .40, -.10, 7, .28, '#b0504a'), (w * .06, -.13, 6, .22, '#6aa04f')]):
        for i in range(k):
            a = i * 2.4
            q = (cx + .028 * np.cos(a), ground(cx, cz) - .01, cz + .02 * np.sin(a))
            m.leaf(q, (np.cos(a) * .22, 1, np.sin(a) * .14 + .06), tall * (.6 + .4 * r.random()), .016, col, bend=.18 * np.cos(a * 2), fold=.35, rows=6, tip=mix(rgb(col), rgb('#cfe08a'), .5), up=(0, 0, 1))


BOXES = dict(bookshelf=((-.59, .03, -.29), (.59, 1.32, .23)), floor_lamp=((-.33, 0, -.33), (.33, 1.0, .33)))
PIECES = dict(bookshelf=bookshelf, floor_lamp=floor_lamp, futon=futon, ikebana=ikebana, kamidana=kamidana, low_table=low_table, shoji_screen=shoji_screen, tansu=tansu, tea_set=tea_set, tokonoma=tokonoma, zabuton=zabuton, aquarium=aquarium)

if __name__ == '__main__':
    out, *only = sys.argv[1:]
    for name in only or PIECES:
        m = Model(name)
        PIECES[name](m)
        lo, hi = m.bounds()
        m.shade(.014, .34, ground=lo[1])
        print(np.round(lo, 2), np.round(hi, 2))
        m.save(out)

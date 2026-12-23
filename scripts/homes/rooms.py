"""
The rooms of the homes: the main one for each width (`washitsu-2` ... `-5`, with `f` where the fish tank hangs) and the six that are added.

    python scripts/homes/rooms.py out/ [room_tea washitsu-3 ...]

Sizes are fixed by the game: `homePlan.ts` says where the walls, the alcove, the entrance and what stands in each room are solid.
"""
import sys

import numpy as np

import furniture as F
from furniture import BRASS, CEDAR, DARK, HONEY, INK, IRON, PALE, WALNUT, WASHI
from kit import Model, aim, blob, mix, noise3, rgb, smooth, turn, unit

TOP = 2.25
IN = -1.5      # inner face of the back wall
FRONT = 1.97


def grid(x0, x1, y0, y1, step):
    n = lambda a, b: np.linspace(a, b, max(2, int(round(abs(b - a) / step)) + 1))
    return np.meshgrid(n(x0, x1), n(y0, y1), indexing='ij')


# --- floors ---------------------------------------------------------------------------------------------------------------

def mat(m, x0, z0, x1, z1, y, border='#2f5a55', long=None):
    """A tatami: rush laid across, cloth on its long sides."""
    long = long or ('x' if x1 - x0 > z1 - z0 else 'z')
    g = .004
    X, Z = grid(x0 + g, x1 - g, z0 + g, z1 - g, .15)
    uv = np.stack([Z, X] if long == 'x' else [X, Z], -1) + m.rng.random(2) * 3
    m.sheet(np.stack([X, np.full_like(X, y), Z], -1), mix(rgb('#cdc286'), rgb('#dccf9a'), m.rng.random()), 'tatami', uv=uv, flip=True, vary=.02)
    w = .034
    for s in (0, 1):
        a = (x0 + g, z0 + g + s * (z1 - z0 - 2 * g - w), x1 - g) if long == 'x' else (x0 + g + s * (x1 - x0 - 2 * g - w), z0 + g, z1 - g)
        if long == 'x':
            X, Z = grid(a[0], a[2], a[1], a[1] + w, .15)
        else:
            X, Z = grid(a[0], a[0] + w, a[1], a[2], .15)
        m.sheet(np.stack([X, np.full_like(X, y + .003), Z], -1), border, 'cloth', uv=np.stack([X, Z], -1), flip=True)
        # Small gold diamonds woven in the border.
        n = int((x1 - x0 if long == 'x' else z1 - z0) / .12)
        for i in range(n):
            t = (i + .5) / n
            c = (x0 + (x1 - x0) * t, a[1] + w / 2) if long == 'x' else (a[0] + w / 2, z0 + (z1 - z0) * t)
            V = np.array([[c[0] + d * .009, y + .0045, c[1] + e * .009] for d, e in ((1, 0), (0, 1), (-1, 0), (0, -1))])
            m.add(V, [[0, 2, 1], [0, 3, 2]], '#c9a75a', 'plain', N=np.tile([0, 1., 0], (4, 1)), ao=.5, solid=False)


def boards(m, x0, z0, x1, z1, y, n, color=HONEY, along='z', cut=1.7, h=.03):
    """A floor of boards, joints out of step."""
    W = (x1 - x0 if along == 'z' else z1 - z0) / n
    a0, a1 = (z0, z1) if along == 'z' else (x0, x1)
    for i in range(n):
        t = a0 - m.rng.random() * cut * .7
        while t < a1:
            a, b = max(t, a0), min(t + cut, a1)
            if b - a > .03:
                c = ((x0 if along == 'z' else z0) + W * (i + .5), (a + b) / 2)
                s = (W - .004, h, b - a - .004) if along == 'z' else (b - a - .004, h, W - .004)
                m.box(s, (c[0], y - h / 2, c[1]) if along == 'z' else (c[1], y - h / 2, c[0]), color, bevel=.004, seg=.18, grain=along, vary=.07, hide='y-')
            t += cut


def base(m, x0, x1, y, dye=False):
    """What the room stands on, and its front sill."""
    w, c = x1 - x0, (x0 + x1) / 2
    m.box((w, .14, FRONT + 1.58), (c, y - .125, (FRONT - 1.58) / 2), DARK, bevel=.012, seg=.5, grain='x', hide='y+')
    m.box((w, .055, .10), (c, y - .027, FRONT - .05), WALNUT, bevel=.012, seg=.3)
    m.box((w, .018, .010), (c, y - .055, FRONT + .006), '#ffffff' if dye else BRASS, 'plain', 'dye' if dye else 'metal', bevel=.003, seg=.5)
    m.box((.05, .055, FRONT + 1.5), (x1 - .025, y - .027, (FRONT - 1.5) / 2), WALNUT, bevel=.010, seg=.3)


# --- walls ----------------------------------------------------------------------------------------------------------------

def panel(m, x0, x1, y0, y1, color, tex='plaster', step=.14, z=0.0, look='matte', hole=None):
    """Part of a wall facing +z at z. `hole`: (cx, cy, r) round, or (x0, x1, y0, y1)."""
    if hole is None:
        X, Y = grid(x0, x1, y0, y1, step)
        c = rgb(color) * (1 + .07 * (noise3(np.stack([X * 1.3, Y * 1.3, X * 0 + z], -1)) - .5))[..., None]
        return m.sheet(np.stack([X, Y, np.full_like(X, z)], -1), c, tex, look, uv=np.stack([X, Y], -1) * 1.6)
    if len(hole) == 4:
        a, b, c, d = hole
        for q in ((x0, a, y0, y1), (b, x1, y0, y1), (a, b, y0, c), (a, b, d, y1)):
            if q[1] - q[0] > .01 and q[3] - q[2] > .01:
                panel(m, *q, color, tex, step, z, look)
        return
    cx, cy, r = hole
    t = np.sort(np.concatenate([np.linspace(0, 2 * np.pi, 65), [np.arctan2(y - cy, x - cx) % (2 * np.pi) for x in (x0, x1) for y in (y0, y1)]]))
    ux, uy = np.cos(t), np.sin(t)
    with np.errstate(divide='ignore'):
        far = np.minimum(np.where(ux > 1e-9, (x1 - cx) / ux, np.where(ux < -1e-9, (x0 - cx) / ux, 9)), np.where(uy > 1e-9, (y1 - cy) / uy, np.where(uy < -1e-9, (y0 - cy) / uy, 9)))
    k = np.linspace(0, 1, 7)[:, None]
    rr = r + (far - r)[None] * k
    P = np.stack([cx + ux * rr, cy + uy * rr, np.full_like(rr, z)], -1)
    m.sheet(P, color, tex, look, uv=P[..., :2] * 1.6)


def post(m, x, y0, y1, z, w=.085, color=DARK, d=None):
    m.box((w, y1 - y0, d or w), (x, (y0 + y1) / 2, z), color, bevel=.010, seg=.22)


def walls(m, x0, x1, y, plaster, bays, hole=None, low='boards', side=None, wood=(DARK, WALNUT), back=True, side_bays=2, rail=1.80, low_color=HONEY):
    """The back wall and the left one, with their timber: posts, rails, boards below, plaster above. `bays`: where posts stand on the back wall."""
    dark, warm = wood
    side = side or plaster
    lo = y + .46 if low else y
    xi = x0 + .07
    if back:
        panel(m, xi, x1, lo, TOP - .05, plaster, z=IN, hole=hole)
        # Behind: seen only from outside.
        m.box((x1 - x0, TOP - y, .03), ((x0 + x1) / 2, (TOP + y) / 2, -1.595), '#8a6a4c', bevel=0, seg=.5, hide='z+')
        if low:
            panel(m, xi, x1, y, lo, '#3a281f', 'plain', .4, IN - .002)
            n = int((x1 - xi) / .165)
            w = (x1 - xi) / n
            for i in range(n):
                m.box((w - .004, .40, .022), (xi + w * (i + .5), y + .25, IN + .008), low_color, bevel=.004, seg=.2, vary=.07, hide='z-')
            m.box((x1 - xi, .034, .055), ((xi + x1) / 2, lo - .004, IN + .022), warm, bevel=.008, seg=.3)
        m.box((x1 - xi, .07, .045), ((xi + x1) / 2, y + .035, IN + .020), dark, bevel=.008, seg=.3)
        m.box((x1 - xi, .062, .06), ((xi + x1) / 2, rail, IN + .024), warm, bevel=.010, seg=.3)
        for x in bays:
            post(m, x, y, TOP - .06, IN + .012, .07, warm)
            m.box((.05, .05, .012), (x, rail, IN + .060), BRASS, 'plain', 'metal', bevel=.004, seg=0)
        m.box((x1 - x0 + .04, .105, .15), ((x0 + x1) / 2, TOP - .045, IN + .0), dark, bevel=.014, seg=.3)
    # The left wall, both faces: the next room sees the other one.
    with m.at(xi, 0, 0, ry=90):  # its x runs towards -z
        panel(m, -FRONT + .04, -IN, lo, TOP - .05, side)
        if low:
            panel(m, -FRONT + .04, -IN, y, lo, '#3a281f', 'plain', .4, -.002)
            n = 20
            w = (FRONT - IN) / n
            for i in range(n):
                m.box((w - .004, .40, .022), (-FRONT + w * (i + .5), y + .25, .008), low_color, bevel=.004, seg=.2, vary=.07, hide='z-')
            m.box((FRONT - IN, .034, .055), (-(FRONT + IN) / 2, lo - .004, .022), warm, bevel=.008, seg=.3)
        m.box((FRONT - IN, .07, .045), (-(FRONT + IN) / 2, y + .035, .020), dark, bevel=.008, seg=.3)
        m.box((FRONT - IN, .062, .06), (-(FRONT + IN) / 2, rail, .024), warm, bevel=.010, seg=.3)
        for i in range(1, side_bays):
            post(m, -FRONT + (FRONT - IN) * i / side_bays, y, TOP - .06, .012, .07, warm)
    with m.at(x0 + .005, 0, 0, ry=-90):
        panel(m, IN - .08, FRONT - .04, y, TOP - .05, '#dccba6')
        m.box((FRONT - IN, .40, .012), ((FRONT + IN) / 2, y + .2, .002), HONEY, bevel=.003, seg=.4)
        m.box((FRONT - IN, .05, .02), ((FRONT + IN) / 2, y + .42, .004), warm, bevel=.004, seg=.4)
    m.box((.125, .105, FRONT + 1.6), (x0 + .048, TOP - .045, (FRONT - 1.6) / 2), dark, bevel=.014, seg=.3)
    post(m, x0 + .075, y, TOP + .015, IN + .02, .12, dark)
    post(m, x0 + .055, y, TOP + .015, FRONT - .055, .11, dark)
    if back:
        post(m, x1 - .045, y, TOP + .015, IN + .02, .10, dark)


# --- windows --------------------------------------------------------------------------------------------------------------

def view(m, x0, x1, y0, y1, z, kind, wide):
    """What is seen from a window, by day and by night. `wide`: width over height of the picture, cut at the sides to fit."""
    k = min(1, (x1 - x0) / (y1 - y0) / wide)
    st = np.array([[[.5 + s * k / 2, t] for t in (0., 1.)] for s in (-1, 1)])
    P = np.array([[[x, y, z] for y in (y0, y1)] for x in (x0, x1)])
    for night in (0, 1):
        m.picture(P, f'{kind}{night}', ('day', 'night')[night], st)


def disc_view(m, cx, cy, r, z, looks, wide=1.0):
    R, T = np.meshgrid([0, r], np.linspace(0, 2 * np.pi, 49), indexing='ij')
    X, Y = np.sin(T) * R, np.cos(T) * R
    for name, look in looks:
        m.picture(np.stack([cx + X, cy + Y, np.full_like(X, z)], -1), name, look, np.stack([.5 + X / (2 * r) / wide, .5 + Y / (2 * r)], -1), flip=True)


def shoji(m, x0, x1, y0, y1, z, cols=3, rows=4, wood=WALNUT, low=0.0):
    """A sliding leaf: paper, thin bars, a board below when it reaches the floor."""
    w, h = x1 - x0, y1 - y0
    with m.at((x0 + x1) / 2, (y0 + y1) / 2, z):
        F.frame(m, w, h, .036, .030, wood)
        ph = h - .06 - low
        with m.at(0, low / 2):
            X, Y = grid(-w / 2 + .03, w / 2 - .03, -ph / 2, ph / 2, .12)
            m.sheet(np.stack([X, Y, np.full_like(X, -.004)], -1), '#fbf3e0', 'washi', 'pane', ao=.5)
            F.lattice(m, w - .06, ph, cols, rows, .012, .016, wood, z=.004)
        if low:
            m.box((w - .06, low, .014), (0, -h / 2 + .03 + low / 2, 0), HONEY, bevel=.003, seg=.2)
            m.box((w - .06, .024, .026), (0, -h / 2 + .03 + low, 0), wood, bevel=.004, seg=.3)
        m.lathe([(0, .0), (.016, .0), (.018, .004), (.012, .005), (0, .002)], (w / 2 - .018, -.02, .016), 10, BRASS, look='metal', R=turn(90))


def wide_window(m, x0, x1, y0, y1, kind='fuji', leaves=True):
    """A window with a view, its sill, and two leaves of paper pushed aside."""
    d = .07
    view(m, x0, x1, y0, y1, IN - d, kind, 2.7 if kind == 'fuji' else 1.5)
    for a, b, h in ((x0, x1, y0), (x0, x1, y1)):
        m.box((b - a + .14, .05, .15), ((a + b) / 2, h + (-.02 if h == y0 else .02), IN - .005), DARK, bevel=.010, seg=.3)
    for x in (x0, x1):
        m.box((.05, y1 - y0 + .06, .15), (x, (y0 + y1) / 2, IN - .005), DARK, bevel=.010, seg=.3)
    m.box((x1 - x0 + .22, .030, .20), ((x0 + x1) / 2, y0 - .055, IN + .035), WALNUT, bevel=.010, seg=.2)
    for s in (-1, 1):
        m.box((.04, .075, .10), ((x0 + x1) / 2 + s * (x1 - x0) * .36, y0 - .105, IN + .03), DARK, bevel=.010)
    if leaves:
        w = (x1 - x0) * .25
        shoji(m, x0 + .015, x0 + .015 + w, y0 + .01, y1 - .01, IN - .012, 2, 4)
        shoji(m, x1 - .015 - w, x1 - .015, y0 + .01, y1 - .01, IN - .012, 2, 4)


def round_window(m, cx, cy, r, looks, wide=1.0, bars=True):
    disc_view(m, cx, cy, r + .05, IN - .075, looks, wide)
    a = np.linspace(0, 2 * np.pi, 49)
    ring = np.stack([cx + np.sin(a) * (r + .012), cy + np.cos(a) * (r + .012), np.full(49, IN - .01)], 1)
    prof = [(-.012, -.075), (-.012, .035), (.004, .050), (.040, .050), (.052, .036), (.052, .0)]
    P = np.array([[[cx + np.sin(t) * (r + p), cy + np.cos(t) * (r + p), IN + q] for t in a] for p, q in prof])
    uv = np.stack(np.broadcast_arrays(a[None] * r, np.cumsum([0, .11, .02, .036, .02, .036])[:, None]), -1)
    m.sheet(P, WALNUT, 'wood', uv=uv, close=True, flip=True)
    if bars:
        for k in (-.42, 0.08, .55):
            h = np.sqrt(1 - k * k) * r
            m.tube([(cx + k * r, cy - h, IN - .02), (cx + k * r, cy + h, IN - .02)], .009, 6, DARK)
        h = np.sqrt(1 - .3 ** 2) * r
        m.tube([(cx - h, cy - .3 * r, IN - .012), (cx + h, cy - .3 * r, IN - .012)], .009, 6, DARK)
    return (cx, cy, r + .008)


def ranma(m, x0, x1, y0, y1, z=IN):
    """A carved transom: waves cut in a board."""
    m.box((x1 - x0, y1 - y0, .012), ((x0 + x1) / 2, (y0 + y1) / 2, z + .008), '#9a6a42', bevel=.003, seg=.3)
    n = int((x1 - x0) / .105)
    for r in range(2):
        for i in range(n):
            x = x0 + (x1 - x0) * (i + .5 + .5 * (r % 2)) / n
            if x > x1 - .04:
                continue
            for k in (1, .55):
                a = np.linspace(0, np.pi, 7)
                y = y0 + .02 + r * (y1 - y0) * .38
                m.tube(np.stack([x + np.cos(a) * .050 * k, y + np.sin(a) * (y1 - y0) * .44 * k, np.full(7, z + .017)], 1), .0055, 3, PALE, n=7, bend=False, caps=False, ao=.6)


# --- the main room ----------------------------------------------------------------------------------------------------------

def genkan(m, x, z, y=0):
    """The entrance: stones, a pair of zori, a lamp, umbrellas in a jar."""
    with m.at(x, y, z):
        for i, (cx, cz, w, d) in enumerate([(-.24, -.18, .34, .36), (.14, -.19, .38, .34), (-.20, .19, .42, .34), (.19, .18, .32, .36)]):
            m.box((w - .012, .034, d - .012), (cx, .012, cz), ['#a7a396', '#98968c', '#b2ab9a', '#9c9a92'][i], 'stone', bevel=.012, seg=.1, vary=.03)
        for s in (-1, 1):  # sandals of straw with red thongs
            with m.at(.02 + s * .062, .030, .20, ry=s * 5 + 186):
                a = np.linspace(0, 2 * np.pi, 25)
                L = lambda k, yy: np.stack([np.sin(a) * .046 * k * (1 + .10 * np.cos(a)), np.full(25, yy), np.cos(a) * .115 * k], 1)
                m.sheet(np.array([L(1, 0), L(1.03, .010), L(1, .022), L(.9, .024), L(.4, .022), L(0.01, .022)]), '#d9bd7e', 'straw', close=True, flip=True)
                for q in (-1, 1):
                    m.tube([(0, .024, .060), (q * .018, .046, .035), (q * .040, .024, -.022)], .0075, 6, '#b8372f', 'cloth', 'satin', n=8)
        with m.at(.24, .03, -.20):
            F.lantern(m, .085, .30)
        with m.at(-.24, .03, -.20):
            F.vase(m, [(0, 0), (.062, 0), (.070, .012), (.085, .10), (.080, .19), (.070, .23), (.078, .245), (.066, .243), (.060, .2)], color='#54707a', drip='#9fb3a5', sides=18)
            for i, (c, l) in enumerate((('#a83a34', 7), ('#2f5474', -9))):  # closed umbrellas
                with m.at(.012 * (1 - 2 * i), .02, .01 * i, rz=l, ry=30 * i):
                    m.tube([(0, 0, 0), (0, .60, 0)], .007, 6, DARK)
                    m.lathe([(.010, .10), (.030, .16), (.026, .42), (.012, .52), (0, .53)], sides=14, color=c, tex='washi', wave=lambda a, y: 1 + .16 * np.cos(a * 7))
                    m.tube([(0, .60, 0), (0, .66, 0), (.03, .68, 0), (.045, .65, 0)], .008, 6, WALNUT, n=8)


def alcove(m, x, z):
    """The tokonoma against the left wall, shallow: x is the face of the wall."""
    with m.at(x, 0, z, ry=90):
        w, d = 1.44, .33
        m.box((w, .085, d), (0, .045, d / 2), WALNUT, bevel=.012, seg=.14)
        m.box((w - .06, .014, d - .05), (0, .092, d / 2 - .01), HONEY, bevel=.004, seg=.12)
        m.box((w + .02, .034, .034), (0, .090, d - .010), '#33262a', 'plain', 'lacquer', bevel=.010, seg=.3)
        panel(m, -w / 2, w / 2, .09, 1.70, '#9aa27c', z=.014)
        m.box((.075, 1.75, .075), (-w / 2 + .02, .90, d - .12), DARK, bevel=.012, seg=.2)
        xx = w / 2 - .03
        m.tube([(xx, .08, d - .12), (xx + .008, .6, d - .125), (xx - .008, 1.2, d - .115), (xx, 1.75, d - .12)], [.055, .048, .046, .048], 14, '#c08a5a', 'wood', 'satin', n=24,
               wave=lambda a, t: 1 + .04 * np.sin(2 * a + 9 * t) + .10 * np.exp(-((t - .36) / .025) ** 2) * (np.cos(a - 1) > .6))
        m.box((w + .06, .085, .10), (0, 1.735, d - .12), DARK, bevel=.012, seg=.2)
        m.box((w - .06, .20, .02), (0, 1.60, d - .125), '#cfc49a', 'plaster', bevel=.003, seg=.15)
        m.box((w - .06, .022, .034), (0, 1.495, d - .125), WALNUT, bevel=.005, seg=.3)
        F.scroll(m, (-.12, .42, .030), .36, .98)
        with m.at(.44, .10, .15, scale=.52, ry=-12):
            F.ikebana(m)
        # An incense burner on a small stand.
        with m.at(-.50, .10, .17):
            m.box((.15, .012, .11), (0, .035, 0), '#33262a', 'plain', 'lacquer', bevel=.004)
            for s in (-1, 1):
                m.box((.014, .03, .09), (s * .055, .014, 0), '#33262a', 'plain', 'lacquer', bevel=.003)
            F.vase(m, [(0, .041), (.028, .041), (.034, .05), (.040, .075), (.034, .092), (.036, .097), (.030, .097)], color='#6fa08f', sides=16)
            m.lathe([(.034, .097), (.026, .110), (.010, .116), (.012, .124), (0, .128)], sides=14, color=BRASS, look='metal')


def washitsu(m, cols, fish):
    w = cols * 1.4 + 1
    x0, x1 = -w / 2 - .07, w / 2 + .02
    left, right = -w / 2, w / 2 + .02
    base(m, x0, x1, 0, dye=True)
    boards(m, left, -1.5, right, -1.29, 0, 2, '#c79a68', 'x', 1.5)
    boards(m, left, 1.755, right, FRONT - .09, 0, 1, '#c79a68', 'x', 1.5)
    boards(m, left, -1.29, left + .5, 1.755, 0, 4, '#c79a68', 'z', 1.4)
    boards(m, right - .5, -1.29, right - .05, 1.755, 0, 4, '#c79a68', 'z', 1.4)
    for i in range(cols):
        a = left + .5 + i * 1.4
        if i % 2:
            for k in range(4):
                mat(m, a, -1.29 + k * .761, a + 1.4, -1.29 + (k + 1) * .761, .004)
        else:
            for k in range(2):
                for q in range(2):
                    mat(m, a + q * .7, -1.29 + k * 1.5225, a + (q + 1) * .7, -1.29 + (k + 1) * 1.5225, .004)
    # The frame under the mats, seen in the gaps.
    X, Z = grid(left + .45, right - .45, -1.3, 1.77, .3)
    m.sheet(np.stack([X, np.full_like(X, -.006), Z], -1), '#6e5a3c', flip=True)
    span = min(w - 1.96 if fish else w * .60, 3.0)
    cx = right - span / 2 - .22 if fish else w * .10
    a, b = cx - span / 2, cx + span / 2
    bays = [x for x in (left + i * w / cols for i in range(1, cols)) if x < a - .12 or x > b + .12]
    walls(m, x0, x1, 0, '#e8dabb', bays, hole=(a, b, .78, 1.62), side='#e3d3b0', side_bays=1)
    wide_window(m, a, b, .78, 1.62, 'fuji')
    ranma(m, a, b, 1.875, 2.11)
    alcove(m, left, -.38)
    genkan(m, left + .47, 1.52)
    with left_wall(m, left - .07):
        fan(m, -.76, 1.06, .34, '#f3e6c8', '#a83a34', -9)
    if fish:
        x = left + .83
        m.box((1.50, .046, .62), (x, 1.052, IN + .31), WALNUT, bevel=.012, seg=.15)
        for d in (-.55, .55):
            m.box((.06, .06, .50), (x + d, 1.0, IN + .25), DARK, bevel=.012)
            m.beam((x + d, .72, IN + .03), (x + d, .985, IN + .44), .05, .05, color=DARK, bevel=.010)
    else:
        gap = a - .12 - (left + .12)
        k = min(.60, gap / 1.12)
        if k > .3:
            with m.at((left + .12 + a - .12) / 2, 1.36, IN + .17, scale=k):
                F.kamidana(m)


# --- what hangs on the walls and lies on the floor: nothing here is solid, nothing stands out more than a hand ------------------

def left_wall(m, x0=None):
    """Work on the wall at the left: x runs towards the back (x = -z), z comes out of it."""
    return m.at((X0 if x0 is None else x0) + .07, 0, 0, ry=90)


def fan(m, x, y, r, c0, c1, lean=0, sticks=13):
    """An open fan: pleated paper with a band of colour, thin sticks, a cord."""
    with m.at(x, y, .022, rz=lean):
        n = sticks * 2
        a = np.linspace(-1.15, 1.15, n + 1)
        k = np.array([.42, .55, .70, .84, 1.0])
        A, K = np.meshgrid(a, k * r, indexing='ij')
        fold = np.where(np.arange(n + 1) % 2, .012, .0)[:, None] * (K / r)
        c = mix(rgb(c0), rgb(c1), smooth(.52, .60, K / r)[..., None])
        c = mix(c, rgb('#dcb35a'), (np.abs(K / r - .56) < .03)[..., None] * .9)
        m.sheet(np.stack([np.sin(A) * K, np.cos(A) * K, fold], -1), c, 'washi', double=True, ao=.5)
        for t in a[::2]:
            m.beam((0, 0, .004), (np.sin(t) * r * .97, np.cos(t) * r * .97, .002), .010, .004, color=CEDAR, bevel=0, seg=0)
        F.stud(m, (0, 0, .008), .014)
        F.tassel(m, (0, -.03, .012), .07, c1)


def framed(m, x, y, w, h, color='#f3e9d2'):
    """A flat frame of dark wood with its paper; returns the grid to paint on."""
    with m.at(x, y, .016):
        F.frame(m, w + .07, h + .07, .035, .030, DARK)
        m.box((w, h, .006), (0, 0, -.004), color, 'washi', bevel=0, seg=.2, hide='z-')


def fish_print(m, x, y, w, h, ink, turned=1):
    """A fish printed with ink on paper, as fishermen keep the memory of a great catch."""
    framed(m, x, y, w, h)
    X, Y = grid(-w / 2 + .012, w / 2 - .012, -h / 2 + .012, h / 2 - .012, .011)
    u, v = X / w * 2 * turned, Y / h * 2
    body = np.sqrt(np.clip(1 - (u / .66) ** 2, 0, 1)) * .46 * (1 - .20 * u)
    inside = smooth(.05, -.05, np.abs(v) - body)
    tail = smooth(.05, -.05, np.abs(np.abs(v) - (-.52 - u) * 1.25) - .13 - (-.55 - u) * .3) * (u < -.52) * (u > -.90)
    fin = smooth(.05, -.03, v - body - .20 * np.clip(1 - (u / .38) ** 2, 0, 1)) * (v > 0) * (np.abs(u) < .38) * (.55 + .45 * np.sin(u * 60))
    scales = .72 + .28 * np.sin(u * 34 + np.sin(v * 22) * 1.2) * np.sin(v * 26)
    head = u > .36
    k = np.maximum(np.maximum(inside * np.where(head, .85, scales), tail * (.7 + .3 * np.sin(v * 40))), fin * .8)
    k = np.where(np.hypot(u - .47, (v - .10) * h / w) < .045, 0, k) * (.78 + .22 * noise3(np.stack([X * 40, Y * 40, X * 0], -1)))
    c = mix(rgb('#f5ecd6'), rgb(ink), np.clip(k, 0, 1)[..., None])
    c = np.where((np.maximum(np.abs(u - turned * .84), np.abs(v + .74)) < .09)[..., None], rgb('#c03a30'), c)
    with m.at(x, y, .020):
        m.sheet(np.stack([X, Y, X * 0], -1), c, 'washi', ao=.4)


def rug(m, x, z, w, d, ground, line, motif, round_=False):
    """A woven rug, thin enough to walk on: border, field with small stars of hemp, fringes at its ends."""
    if round_:
        # Rings side by side, each of its own colour, and a flower of eight petals on top: clean edges at any distance.
        t = np.linspace(0, 2 * np.pi, 57)
        flat = lambda r, t_, y, c, **k: m.sheet(np.stack([x + np.sin(t_) * r * w / 2, np.full_like(r, y), z + np.cos(t_) * r * d / 2], -1), c, 'cloth',
                                              uv=np.stack([np.sin(t_) * r * w / 2, np.cos(t_) * r * d / 2], -1), ao=.6, **k)
        ends = (0, .10, .27, .31, .82, .86, .90, .955, 1)
        for r0, r1, c in zip(ends, ends[1:], (line, ground, line, ground, motif, ground, line, ground)):
            R, T = np.meshgrid([r0, r1], t, indexing='ij')
            flat(R, T, FY + .013, c)
        for i in range(16):
            big = i % 2 == 0
            k, e = np.meshgrid(np.linspace(0, 1, 11), [-1., 0., 1.], indexing='ij')
            mid = i * np.pi / 8
            for size, c in ((1, line if big else motif), (.72, motif if big else ground)):
                r = .36 + (.40 if big else .22) * (.5 + (k - .5) * size)
                flat(r, mid + e * np.sin(np.pi * k) ** .8 * (.15 if big else .07) * size, FY + (.0165 if size == 1 else .0195), c, solid=False)
        return
    X, Z = grid(-w / 2, w / 2, -d / 2, d / 2, .032)
    e = np.minimum(w / 2 - np.abs(X), d / 2 - np.abs(Z))
    q = .36
    a, b = np.abs((X / q) % 1 - .5), np.abs((Z / q) % 1 - .5)
    star = (np.abs(a + b - .5) < .075) | (np.maximum(a, b) < .07)
    c = np.where((e > .15)[..., None] & star[..., None], rgb(motif), rgb(ground))
    c = np.where(((e > .07) & (e < .115))[..., None], rgb(line), c)
    for s_ in (-1, 1):
        for i in range(int(d / .045)):
            zz = z - d / 2 + .02 + i * .045
            m.box((.055, .004, .012), (x + s_ * (w / 2 + .024), FY + .010, zz), line, 'cloth', bevel=0, seg=0, hide='y-')
    m.sheet(np.stack([x + X, np.full_like(X, FY + .013), z + Z], -1), c * (.94 + .10 * noise3(np.stack([X * 9, Z * 9, X * 0], -1)))[..., None], 'cloth', uv=np.stack([X, Z], -1), flip=True, ao=.6)


def wind_chime(m, x, y, z, color):
    """A bell of glass, its clapper and the strip of paper the wind moves."""
    m.tube([(x, y, z), (x, y - .10, z)], .003, 4, '#8c3b34', 'cloth', n=2)
    m.lathe([(.004, -.10), (.030, -.108), (.052, -.135), (.056, -.165), (.046, -.195), (.043, -.193), (.050, -.165)], (x, y, z), 18, color, look='glaze', ao=.3)
    m.lathe([(.0555, -.170), (.0575, -.165), (.0555, -.155)], (x, y, z), 18, '#d9534a', look='glaze', ao=.3)
    m.tube([(x, y - .13, z), (x, y - .30, z)], .002, 4, '#8c3b34', 'cloth', n=2)
    m.box((.045, .15, .003), (x, y - .37, z), '#f6ecd6', 'washi', bevel=0, seg=.08, R=turn(y=24))
    m.box((.030, .035, .004), (x, y - .34, z), color, 'plain', bevel=0, seg=0, R=turn(y=24))


def towels(m, x, y, colors):
    """Cotton towels over a rail of bamboo."""
    w = len(colors) * .26 + .08
    for s_ in (-1, 1):
        m.box((.04, .07, .09), (x + s_ * w / 2, y, .045), WALNUT, bevel=.008)
    bamboo(m, (x - w / 2 - .05, y + .01, .075), (x + w / 2 + .05, y + .01, .075), .016, '#b9b25e', 3)
    for i, col in enumerate(colors):
        cx = x - w / 2 + .17 + i * .26
        t, U = np.meshgrid(np.linspace(0, 1, 14), np.linspace(-.105, .105, 9), indexing='ij')
        long = .46 - .07 * (i % 2)
        P = np.stack([cx + U * (1 - .08 * t), y + .030 - t * long, .098 + .006 * np.sin(U * 60) * t], -1)
        stripe = (np.abs(t - .80) < .045) | (np.abs(t - .68) < .02)
        m.sheet(P, np.where(stripe[..., None], rgb(col), rgb('#f4efe2')), 'cloth', double=True, flip=True, ao=.6)
        m.box((.21, .014, .046), (cx, y + .030, .076), '#f4efe2', 'cloth', bevel=.005, seg=.05)


def shelf(m, x, y, w, d=.10):
    m.box((w, .026, d), (x, y, d / 2), WALNUT, bevel=.007, seg=.12)
    for s_ in (-1, 1):
        m.box((.026, .075, d * .8), (x + s_ * w * .40, y - .048, d * .4), DARK, bevel=.007)


# --- the rooms that are added ------------------------------------------------------------------------------------------------

X0, X1, FY = -1.92, 1.94, .035


def tatami_floor(m, border):
    a, b = X0 + .07, X1 - .05
    X, Z = grid(a, b, -1.5, 1.88, .3)
    m.sheet(np.stack([X, np.full_like(X, FY - .008), Z], -1), '#6e5a3c', flip=True)
    w, d = (b - a) / 4, 3.38 / 4
    # Mats turning around the middle, as they are laid for good luck.
    for q in ((0, 0, 1, 2), (1, 0, 3, 1), (3, 0, 4, 2), (1, 1, 3, 2), (0, 2, 2, 3), (2, 2, 3, 4), (3, 2, 4, 4), (0, 3, 2, 4)):
        mat(m, a + q[0] * w, -1.5 + q[1] * d, a + q[2] * w, -1.5 + q[3] * d, FY, border)


def room_tea(m):
    base(m, X0, X1, FY)
    tatami_floor(m, '#37543f')
    win = (.36, 1.62, .72, 1.55)
    walls(m, X0, X1, FY, '#c9b483', [-.30], hole=win, side='#bfa977')
    wide_window(m, *win, 'garden')
    ranma(m, -.26, 1.80, 1.875, 2.11)
    x0, x1 = -1.78, -.40
    m.box((x1 - x0, .10, .78), ((x0 + x1) / 2, FY + .05, -1.10), WALNUT, bevel=.014, seg=.14)
    m.box((x1 - x0 - .05, .014, .74), ((x0 + x1) / 2, FY + .102, -1.11), HONEY, bevel=.005, seg=.12)
    m.box((x1 - x0 + .02, .035, .036), ((x0 + x1) / 2, FY + .102, -.715), '#33262a', 'plain', 'lacquer', bevel=.010, seg=.3)
    y = FY + .109
    F.scroll(m, (-1.33, .66, IN + .020), .34, .98)
    m.tube([(-.40, FY, -.76), (-.394, .9, -.765), (-.404, 1.4, -.755), (-.40, 1.76, -.76)], [.050, .044, .042, .044], 14, '#b98455', 'wood', 'satin', n=26, wave=lambda a, t: 1 + .05 * np.sin(2 * a + 9 * t))
    m.box((x1 - x0 + .16, .095, .10), ((x0 + x1) / 2 + .02, 1.735, -.76), DARK, bevel=.012, seg=.2)
    m.box((x1 - x0 + .06, .40, .03), ((x0 + x1) / 2, 1.97, -.76), '#d2be90', 'plaster', bevel=.003, seg=.14)
    m.box((x1 - x0 + .16, .06, .06), ((x0 + x1) / 2 + .02, 2.18, -.76), DARK, bevel=.010, seg=.2)
    m.box((.03, .40, .74), (-.40, 1.97, -1.13), '#d2be90', 'plaster', bevel=.003, seg=.14)
    m.box((.09, .095, .74), (-.40, 1.735, -1.13), DARK, bevel=.012, seg=.2)
    # A brazier of clay with the kettle, a shelf for the tea things.
    with m.at(-1.40, y, -1.02, scale=.92, ry=8):
        F.tea_set(m)
    with m.at(-.68, y, -1.22):
        for s in (-1, 1):
            for q in (-1, 1):
                m.tube([(s * .17, 0, q * .13), (s * .17, .56, q * .13)], .011, 8, '#33262a', 'plain', 'lacquer')
        for yy in (.04, .30, .56):
            m.box((.40, .016, .32), (0, yy, 0), '#4c2a26', 'plain', 'lacquer', bevel=.005, seg=.1)
        F.vase(m, [(0, .05), (.05, .05), (.062, .07), (.070, .13), (.055, .17), (.058, .185), (.048, .185)], (-.07, 0, 0), '#8b5a40', drip='#d5bf8a', sides=18)
        m.lathe([(0, .05), (.04, .05), (.042, .10), (.040, .13), (0, .134)], (.09, 0, .02), 16, '#2c2226', look='lacquer')
        F.vase(m, [(0, .31), (.035, .31), (.040, .32), (.066, .35), (.070, .39), (.064, .39), (.058, .36)], (.06, 0, .02), '#40332f', drip='#a8563f', sides=18)
        F.vase(m, [(0, .31), (.030, .31), (.034, .32), (.056, .345), (.060, .375), (.055, .375), (.05, .35)], (-.09, 0, .0), '#7f9a86', drip='#dfe0cc', sides=18)
        F.vase(m, [(0, .57), (.032, .57), (.045, .60), (.050, .64), (.026, .70), (.020, .76), (.028, .78), (.018, .775)], (0, 0, 0), '#6f8f9a', drip='#dfe6da', sides=18)
        m.flower((.0, .83, .01), (.2, .5, 1), .045, '#f7f2e4', '#f1c75a', 6, .5)
        m.tube([(0, .74, 0), (.0, .83, .005)], .004, 5, '#5d7a45', 'plain')
        for i in range(4):
            m.leaf((0, .79, 0), (np.cos(i * 1.7), .5, np.sin(i * 1.7)), .09, .02, '#48784a')
    F_hang(m, 1.18, 1.78, '#a83a34')
    with left_wall(m):
        fan(m, -1.42, 1.02, .34, '#f3e6c8', '#a83a34', 14)
        fan(m, -.72, 1.16, .34, '#f3e6c8', '#2f5a55', -12)
        # Bowls for the guests on a small shelf.
        shelf(m, .30, 1.16, .74)
        for i, c in enumerate(('#40332f', '#7f9a86', '#a8563f', '#6f8f9a')):
            F.vase(m, [(0, 0), (.022, 0), (.026, .008), (.042, .030), (.046, .062), (.041, .062), (.037, .04)], (.04 + i * .175, 1.173, .052), c, drip='#e4dcc2' if i % 2 else '#a8563f', sides=16)


def F_hang(m, x, y, color):
    """A small lamp of paper hung from the rail."""
    m.tube([(x, y + .03, IN + .06), (x, y + .03, IN + .16), (x, y - .02, IN + .17)], .007, 6, IRON, 'plain', 'iron', n=8)
    n = 25
    t = np.linspace(0, 1, n)
    r = .035 + .038 * np.sin(np.pi * np.clip(t, .0, 1)) ** .6 - .004 * (np.abs(((t * 6) % 1) - .5) < .22)
    c = [mix(rgb(color), rgb('#ffcf8a'), .55 * np.exp(-((k - .45) / .3) ** 2)) for k in t]
    m.lathe(np.stack([r, y - .21 + t * .17], 1), (x, 0, IN + .17), 16, tex='washi', look='glow', colors=c)
    for yy in (y - .212, y - .038):
        m.lathe([(.0, -.008), (.036, -.008), (.036, .008), (0, .008)], (x, yy, IN + .17), 12, '#33262a')
    F.tassel(m, (x, y - .225, IN + .17), .05, color)


def room_study(m):
    base(m, X0, X1, FY)
    tatami_floor(m, '#2f4a6b')
    hole = round_window(m, .72, 1.20, .52, (('garden0', 'day'), ('garden1', 'night')), 1.5)
    walls(m, X0, X1, FY, '#e9dfc8', [-.36], hole=hole, side='#e4d8bd')
    # A desk built in the corner, shelves out of step above it.
    a, b = -1.80, -.46
    m.box((b - a, .050, .74), ((a + b) / 2, .47, -1.12), CEDAR, bevel=.014, seg=.12)
    for x in (a + .03, b - .03):
        m.box((.05, .42, .66), (x, .245, -1.13), WALNUT, bevel=.012, seg=.15)
    m.box((.36, .36, .60), (a + .24, .265, -1.15), WALNUT, bevel=.008, seg=.2)
    for i in range(3):
        m.box((.32, .105, .02), (a + .24, .145 + i * .118, -.846), HONEY, bevel=.006)
        F.handle(m, (a + .24, .15 + i * .118, -.834), .035)
    m.box((b - a - .5, .05, .03), ((a + b) / 2 + .2, .42, -.80), WALNUT, bevel=.006)
    y = .497
    with m.at(-.95, y, -1.02):  # paper, brush, ink
        m.box((.42, .006, .30), (0, .002, 0), '#37543f', 'cloth', bevel=.002, seg=.1)
        X, Z = grid(-.14, .14, -.11, .11, .012)
        k = np.zeros_like(X)
        for px, pz, qx, qz, wd in ((-.05, -.07, .06, -.075, .010), (-.0, -.09, -.01, .01, .012), (-.06, -.02, .06, -.03, .011), (-.01, .0, -.07, .08, .011), (.01, -.0, .075, .075, .014)):
            d = np.array([qx - px, qz - pz]); L = d @ d
            t = np.clip(((X - px) * d[0] + (Z - pz) * d[1]) / L, 0, 1)
            k = np.maximum(k, smooth(wd, wd * .5, np.hypot(X - px - t * d[0], Z - pz - t * d[1])))
        k = np.where(np.maximum(np.abs(X - .112), np.abs(Z - .085)) < .014, 0, k)
        c = mix(rgb('#faf4e4'), rgb('#22262c'), k[..., None])
        c = np.where((np.maximum(np.abs(X - .112), np.abs(Z - .085)) < .013)[..., None], rgb('#c03a30'), c)
        m.sheet(np.stack([X, .008 + .012 * np.clip(np.abs(X) - .11, 0, 1) * 6, Z], -1), c, 'washi', flip=True)
        for s in (-1, 1):
            m.box((.30, .014, .012), (0, .016, s * .105), IRON, 'plain', 'iron', bevel=.003)
        m.box((.10, .026, .15), (.30, .013, .0), '#35383d', 'stone', 'satin', bevel=.008)
        m.box((.07, .004, .09), (.30, .0265, .015), '#15171b', 'plain', 'glaze', bevel=.001)
        m.box((.022, .018, .07), (.30, .036, -.045), '#1c1d21', 'plain', 'satin', bevel=.003)
        F.vase(m, [(0, 0), (.038, 0), (.042, .01), (.040, .11), (.043, .12), (.035, .12), (.033, .09)], (.30, 0, -.20), '#7fa0a8', drip='#e6ead9', sides=16)
        for i in range(5):
            a_ = i * 1.3
            p = np.array([.30 + .015 * np.cos(a_), .06, -.20 + .015 * np.sin(a_)])
            q = p + [.03 * np.cos(a_), .16 + .02 * i, .03 * np.sin(a_)]
            m.tube([p, q], .005, 6, ['#b98455', '#33262a', '#a83a34', '#d9bb7c', '#54707a'][i], 'plain')
            m.lathe([(.006, 0), (.009, .012), (.005, .030), (0, .042)], q, 8, '#3a2c26', R=None)
    with m.at(-1.60, y, -1.28):
        F.lantern(m, .09, .30)
    for x, w, yy in ((-1.44, .70, 1.04), (-.80, .66, 1.24), (-1.44, .70, 1.50)):
        m.box((w, .030, .30), (x, yy, IN + .15), WALNUT, bevel=.008, seg=.15)
        for s in (-1, 1):
            m.box((.03, .06, .22), (x + s * w * .40, yy - .042, IN + .11), DARK, bevel=.008)
    m.box((.030, .22, .28), (-1.105, 1.14, IN + .15), WALNUT, bevel=.008)
    F.books(m, -1.76, -1.30, 1.056, .25, IN + .15, .19)
    F.books(m, -1.10, -.72, 1.256, .25, IN + .15, .19)
    F.books(m, -1.54, -1.14, 1.516, .23, IN + .15, .19)
    F.scrolls(m, -.66, 1.255, IN + .19, .25)
    F.cat(m, (-1.20, 1.056, IN + .15), .055)
    F.vase(m, [(0, 0), (.04, 0), (.05, .015), (.066, .07), (.05, .12), (.026, .15), (.032, .17), (.022, .168)], (-1.68, 1.516, IN + .15), '#31476b', drip='#e9ebe0', sides=18)
    F.scroll(m, (1.52, .72, IN + .012), .28, .92)
    rug(m, .28, .72, 2.1, 1.35, '#34507a', '#d9b36a', '#89a3bf')
    with left_wall(m):
        # Two painted panels, and a rack for the brushes.
        for x in (-1.36, -.78):
            framed(m, x, 1.20, .44, .64)
            m.picture(np.array([[[x + a * .215, 1.20 + b * .315, .022] for b in (-1, 1)] for a in (-1, 1)]), 'screen', ao=.4)
        m.box((.62, .035, .030), (.36, 1.52, .018), WALNUT, bevel=.007, seg=.2)
        for i in range(6):
            x, l = .10 + i * .104, .20 + .05 * ((i * 2) % 3)
            m.tube([(x, 1.52, .040), (x, 1.485, .040)], .003, 4, '#b8372f', 'cloth', n=2)
            m.tube([(x, 1.485, .040), (x, 1.485 - l, .040)], .0075 + .002 * (i % 3), 7, ['#b98455', '#33262a', '#a83a34'][i % 3], n=2)
            m.lathe([(0, 0), (.006, .018), (.013, .050), (.010, .075), (0, .078)], (x, 1.485 - l - .070, .040), 9, '#3a2c26' if i % 2 else '#efe3c8')


def room_aquarium(m):
    base(m, X0, X1, FY)
    tatami_floor(m, '#2c6670')
    win = (1.04, 1.72, .72, 1.55)
    walls(m, X0, X1, FY, '#bcd0c8', [.88], hole=win, side='#b3c8c1')
    view(m, *win, IN - .07, 'garden', 1.5)
    shoji(m, win[0] + .01, win[0] + .34, win[2], win[3], IN - .012, 2, 4)
    for x in win[:2]:
        m.box((.05, .90, .15), (x, 1.135, IN - .005), DARK, bevel=.010, seg=.3)
    for y in win[2:]:
        m.box((.80, .05, .15), (1.38, y, IN - .005), DARK, bevel=.010, seg=.3)
    m.box((.84, .028, .19), (1.38, .67, IN + .035), WALNUT, bevel=.010, seg=.2)
    # The cabinet, and the great tank in it. The water of the game lies at y 1.254, its fish swim around z -1.14.
    a, b, c = -1.74, .80, -.48
    zf = -.80
    zc, d = (IN + zf) / 2, zf - IN
    m.box((b - a, .055, d), ((a + b) / 2, FY + .03, zc), DARK, bevel=.012, seg=.3)
    m.box((b - a - .06, .42, d - .05), (c, .29, zc - .01), WALNUT, bevel=.010, seg=.15)
    for i in range(4):
        x = a + .33 + i * (b - a - .66) / 3
        w = (b - a - .16) / 4
        m.box((w - .02, .36, .022), (x, .29, zf - .022), CEDAR, bevel=.007, seg=.12)
        with m.at(x, .29, zf - .010):
            F.frame(m, w - .10, .28, .022, .014, DARK)
            for k in range(1, 7):
                m.box((.010, .24, .008), (-(w - .14) / 2 + (w - .14) * k / 7, 0, 0), DARK, bevel=0, seg=0)
        F.stud(m, (x + (w / 2 - .035) * (1 if i % 2 == 0 else -1), .29, zf - .010), .014)
    m.box((b - a + .02, .05, d + .02), (c, .525, zc), CEDAR, bevel=.014, seg=.15)
    for x in (a + .10, b - .10):
        for z in (zf - .035, IN + .05):
            m.box((.075, .80, .075), (x, .94, z), DARK, bevel=.012, seg=.2)
            for y in (.58, 1.30):
                m.box((.088, .034, .088), (x, y, z), BRASS, 'plain', 'metal', bevel=.006, seg=0)
        with m.at(x, .94, zc, ry=90):
            X, Y = grid(-d / 2 + .06, d / 2 - .06, -.39, .39, .2)
            for s in (-1, 1):
                m.sheet(np.stack([X, Y, np.full_like(X, s * .012)], -1), '#4f8d92', look='glaze', flip=s < 0, ao=.5)
    m.box((b - a + .04, .16, d + .03), (c, 1.40, zc), WALNUT, bevel=.016, seg=.15)
    m.box((b - a + .08, .035, d + .07), (c, 1.49, zc), DARK, bevel=.012, seg=.2)
    with m.at(c, 1.40, zf + .018):
        for i in range(11):
            x = -1.10 + i * .22
            for k in (1, .6):
                q = np.linspace(0, np.pi, 8)
                m.tube(np.stack([x + np.cos(q) * .10 * k, -.05 + np.sin(q) * .085 * k, np.zeros(8)], 1), .006, 4, BRASS, 'plain', 'metal', n=8, bend=False, caps=False)
    m.box((2.1, .012, .10), (c, 1.316, zf - .10), '#fff3d0', 'plain', 'flame', bevel=.003, seg=0)
    # Deep water behind, painted, with light coming down.
    X, Y = grid(c - 1.13, c + 1.13, .55, 1.32, .075)
    k = (Y - .55) / .77
    col = mix(rgb('#14455c'), rgb('#59b3b0'), (k ** 1.1)[..., None])
    col = mix(col, rgb('#d3f1dc'), (np.clip(noise3(np.stack([X * 4 + Y * 2, X * 0, X * 0], -1)) - .56, 0, 1) * 1.9 * k)[..., None])
    for i, (h, cc) in enumerate((('#1f5f66', .30), ('#174a52', .20))):
        r = cc + .22 * (noise3(np.stack([X * (3 + i * 2) + i * 9, X * 0, X * 0], -1)) - .35)
        col = mix(col, rgb(h), (smooth(.03, -.03, k - r) * .75)[..., None])
    m.sheet(np.stack([X, Y, np.full_like(X, IN + .10)], -1), col, look='glaze', ao=.35)
    with m.at(c, 0, -1.12):
        F.reef(m, 2.24, .52, .545, 1.35)
    X, Y = grid(c - 1.10, c + 1.10, .555, 1.32, .4)
    m.sheet(np.stack([X, Y, np.full_like(X, zf - .03)], -1), '#bfe6e2', look='glass', solid=False)
    # On top: a boat in a bottle of glass, shells, a plant that hangs.
    with m.at(-1.45, 1.508, -1.15):
        F.vase(m, [(0, 0), (.06, 0), (.072, .015), (.092, .07), (.088, .10), (.070, .125), (.076, .138), (.062, .135)], color='#e2ddc8', drip='#7fa9a3', sides=20)
        for i in range(14):
            q = i * 2.4
            m.leaf((0, .13, 0), (np.cos(q), .6 - .05 * i, np.sin(q)), .20, .024, '#4d8a52', bend=.9, tip='#a9cf7e')
    with m.at(.35, 1.508, -1.12):
        for i, (x, s) in enumerate(((0, .060), (.13, .038))):
            p = np.array([[x + s * (.2 + t) * np.cos(9 * t) * .9, s * (.3 + .9 * (1 - t)), s * (.2 + t) * np.sin(9 * t) * .9] for t in np.linspace(0, 1, 26)])
            m.tube(p, lambda t, s=s: s * (.10 + .48 * t), 8, ('#f0cdb6', '#e9e0cc')[i], 'plain', 'glaze', n=26)
    rug(m, .25, .72, 1.9, 1.9, '#2c6670', '#e3cf9a', '#7fb8b0', round_=True)
    with left_wall(m):
        fish_print(m, -1.20, 1.36, .74, .36, '#2a3640')
        fish_print(m, -1.20, .86, .74, .36, '#8f3a30', -1)
        # Rods on their rack, a float of glass in its net.
        for y in (.92, 1.52):
            m.box((.52, .045, .050), (.24, y, .024), WALNUT, bevel=.008, seg=.2)
        for i, x in enumerate((.06, .24, .42)):
            bamboo(m, (x, .66, .062), (x + .02 * (i - 1), 1.74, .062), .013, ('#c2a24e', '#a7a14e', '#b98455')[i], 6)
            m.lathe([(.019, .0), (.021, .02), (.021, .17), (.018, .19)], (x, .66, .062), 10, ('#a83a34', '#31476b', '#33262a')[i], 'cloth')
        m.add(*blob(.082, (.93, 1.30, .085), 2), '#6fb7a8', look='glaze')
        for k in range(6):
            t = np.linspace(0, 2 * np.pi, 15)
            a = k * np.pi / 6
            m.tube(np.stack([.93 + np.cos(t) * np.cos(a) * .085, 1.30 + np.sin(t) * .085, .085 + np.cos(t) * np.sin(a) * .085], 1), .0035, 4, '#d9bd7e', 'cloth', n=15, bend=False, caps=False)
        m.tube([(.93, 1.385, .085), (.93, 1.56, .02)], .005, 5, '#d9bd7e', 'cloth', n=2)


def room_onsen(m):
    base(m, X0, X1, FY)
    # Slabs of slate, wet and dark near the water, and a walk of cedar.
    a, b = X0 + .07, X1 - .05
    X, Z = grid(a, b, -1.5, 1.88, .3)
    m.sheet(np.stack([X, np.full_like(X, FY - .012), Z], -1), '#4c4a45', flip=True)
    rows = [-1.5, -.98, -.46, .06, .56, 1.04, 1.48, 1.88]
    for i, (z0, z1) in enumerate(zip(rows, rows[1:])):
        x = a
        while x < b - .02:
            w = .42 + m.rng.random() * .36
            x2 = b if x + w > b - .25 else x + w
            wet = 1 - .22 * float(smooth(.9, .0, max(0, z0 + .2)))
            m.box((x2 - x - .014, .05, z1 - z0 - .014), ((x + x2) / 2, FY - .025, (z0 + z1) / 2), rgb(['#8f978f', '#7f8a88', '#9b9a8c', '#868d92'][m.rng.integers(4)]) * wet, 'stone', 'satin', bevel=.010, seg=.13, vary=.03, hide='y-')
            x = x2
    # Cedar all around; above, a great painting on tiles as in the old bath houses.
    walls(m, X0, X1, FY, '#d9c7a0', [], hole=(-1.70, 1.76, .52, 1.76), low_color='#b47a4e', side='#cfa878')
    m.picture(np.array([[[x, y, IN + .004] for y in (.52, 1.14, 1.76)] for x in np.linspace(-1.70, 1.76, 9)]), 'mural', ao=.7)
    for x in (-1.71, 1.77):
        m.box((.05, 1.30, .05), (x, 1.14, IN + .02), WALNUT, bevel=.010, seg=.3)
    # The pool: big stones leaning on each other, mossy outside.
    cx, cz, rx, rz = -.30, -.90, 1.18, .50
    t = np.linspace(0, 2 * np.pi, 49)
    k = np.linspace(0, 1, 9)[:, None]
    P = np.stack([cx + np.cos(t) * rx * 1.02 * k, np.full((9, 49), .205), cz + np.sin(t) * rz * 1.04 * k], -1)
    glint = noise3(np.stack([P[..., 0] * 7, P[..., 2] * 12, P[..., 0] * 0], -1))
    wc = mix(mix(rgb('#2f8f93'), rgb('#8fd3c4'), k[..., None] ** 2 * np.ones((1, 49, 1))), rgb('#dff5ea'), (smooth(.62, .8, glint) * .5)[..., None])
    m.sheet(P, wc, look='water', close=True, ao=.35, flip=True)
    n = 19
    for i in range(n):
        q = 2 * np.pi * i / n + .1
        s = .150 + .045 * m.rng.random()
        x, z = cx + np.cos(q) * (rx + .07), cz + np.sin(q) * (rz + .05)
        z = max(z, IN + .12)
        m.stone(s, (x, FY + s * .42, z), ['#7f8782', '#6d7577', '#98948a', '#868b86'][i % 4], 2, rough=.24, squash=(1.05, .92, .85), moss='#6f9148' if i % 2 else None, look='satin')
        if i % 2:
            m.stone(.06 + .03 * m.rng.random(), (cx + np.cos(q + .1) * (rx + .22), FY + .02, cz + np.sin(q + .1) * (rz + .17)), '#8f938c', 2, squash=(1, .7, 1), moss='#6f9148') if abs(x) < 1.5 and z > -.9 and cz + np.sin(q + .1) * (rz + .17) < -.25 else None
    # Water comes down a length of bamboo.
    with m.at(.93, 0, -1.22):
        bamboo(m, (.10, FY, -.02), (.10, .74, -.02), .036, '#8fae5a', 4)
        bamboo(m, (.18, .66, -.04), (-.30, .54, .10), .030, '#a7bd68', 3)
        m.tube([(-.30, .54, .10), (-.36, .44, .12), (-.375, .21, .125)], [.012, .010, .015], 7, '#d3f0ea', 'plain', 'water', n=10, caps=False, ao=.2)
        m.lathe([(.05, 0), (.07, .006), (.085, 0)], (-.375, .207, .125), 16, '#e9fbf4', look='water', ao=.2)
    # A bucket, a ladle, a folded towel; a lantern of stone.
    with m.at(1.42, FY, -.62):
        pail(m)
    with m.at(1.52, FY, -1.22, scale=.9):
        stone_lamp(m)
    with m.at(-.9, FY + .30, -.36, ry=14):
        for i in range(3):
            m.box((.20 - i * .004, .022, .12), (0, .011 + i * .022, 0), '#f4efe2' if i % 2 == 0 else '#8fb4c4', 'cloth', bevel=.009, seg=.05)
    for i in range(12):  # ferns in the corner
        q = i * .52 - 1.57
        m.leaf((-1.74, FY + .06, -.34), (np.cos(q) * .8 + .3, .9 + .1 * (i % 3), np.sin(q) * .9), .30 + .04 * (i % 3), .030, '#3f7a4c', bend=.7, tip='#93c46f', rows=6)
    for i in range(8):
        m.box((.105, .022, 1.24), (.62 + i * .125, FY + .030, 1.14), '#c08a5a', bevel=.006, seg=.2, vary=.06)
    for z in (.72, 1.56):
        m.box((1.02, .022, .07), (1.06, FY + .011, z), WALNUT, bevel=.004)
    with left_wall(m):
        towels(m, -1.18, 1.42, ('#2f6f8a', '#a83a34', '#4f8a5a'))
        # Pails of cedar in a pile, soaps.
        shelf(m, .20, 1.10, .92, .13)
        for i, (x, y) in enumerate(((-.10, 1.113), (.10, 1.113), (.0, 1.205))):
            with m.at(x, y, .068):
                m.lathe([(0, .004), (.052, .004), (.062, .088), (.056, .089), (.050, .02), (0, .02)], sides=18, color='#d3a36c', tex='wood')
                m.lathe([(.058, .034), (.0625, .040), (.0595, .046)], sides=18, color='#b98a4a', tex='straw')
        for i, c in enumerate(('#e9c7b8', '#cfe0c0', '#f1e3b0')):
            m.box((.075, .030, .055), (.34 + i * .095, 1.128, .062), c, 'glaze', 'satin', bevel=.010, seg=.03)


def bamboo(m, a, b, r, color='#7fa04f', joints=4, tip=True):
    a, b = np.asarray(a, float), np.asarray(b, float)
    n = joints * 8
    f = lambda t: r * (1 - .05 * np.cos(t * joints * 2 * np.pi)) * (1 + .13 * np.exp(-((((t * joints) % 1) - .5) / .035) ** 2))
    t = np.linspace(0, 1, n + 1)
    L = np.linalg.norm(b - a)
    c = [rgb(color) * (.92 + .10 * m.rng.random()) * (.72 if abs(((k * joints) % 1) - .5) < .06 else 1) for k in t]
    m.lathe([(f(k), k * L) for k in t], a, 12, look='satin', colors=c, R=aim(b - a))
    d = unit(b - a)
    for e, s in ((b, 1), (a, -1)):
        m.lathe([(r * .95, 0), (r * .70, .001), (r * .66, -.02), (0, -.02)] if s > 0 else [(r * .95, 0), (0, .001)], e, 12, '#d9cf92', R=aim(d * s))


def pail(m):
    m.lathe([(0, .012), (.115, .012), (.115, 0), (.125, 0), (.145, .17), (.133, .172), (.124, .10)], sides=26, color='#d3a36c', tex='wood', wave=lambda a, y: 1 + .012 * (np.abs(np.sin(a * 6.5)) < .12))
    for y, r in ((.035, .131), (.125, .142)):
        m.lathe([(r - .004, -.012), (r + .005, -.008), (r + .005, .008), (r - .004, .012)], (0, y, 0), 26, '#b98a4a', 'straw')
    m.lathe([(.128, .12), (.06, .121), (0, .121)], sides=20, color='#8fd0c4', look='water', ao=.5)
    for s in (-1, 1):
        m.box((.030, .17, .014), (s * .134, .20, 0), '#c08a5a', bevel=.004)
    m.tube([(-.15, .27, 0), (.15, .27, 0)], .011, 8, '#c08a5a')
    m.lathe([(0, 0), (.035, 0), (.038, .05), (.032, .05), (.030, .01)], (.02, .125, .03), 12, '#d9b37c', 'wood', R=turn(z=-28))
    m.tube([(.05, .16, .03), (.24, .27, .06)], .007, 6, '#c08a5a')


def stone_lamp(m, lit=True):
    """A lantern of stone: foot, post, fire box, roof like a hat."""
    st = '#9a9d96'
    kw = dict(tex='stone', color=st)
    m.lathe([(0, 0), (.165, 0), (.17, .03), (.15, .06), (.09, .085), (.07, .10)], sides=6, **kw)
    m.lathe([(.062, .09), (.055, .18), (.055, .26), (.066, .34)], sides=16, wave=lambda a, y: 1 + .07 * np.exp(-((y - .22) / .02) ** 2), **kw)
    m.lathe([(.06, .335), (.135, .375), (.14, .40), (.12, .41), (0, .41)], sides=6, **kw)
    for i in range(6):
        with m.at(ry=60 * i + 30):
            m.box((.022, .15, .022), (0, .485, .098), st, 'stone', bevel=.005, seg=0)
            m.box((.10, .026, .018), (0, .425, .085), st, 'stone', bevel=.004, seg=0)
            m.box((.10, .022, .018), (0, .548, .085), st, 'stone', bevel=.004, seg=0)
    m.lathe([(.068, .415), (.074, .48), (.068, .56)], sides=12, color='#ffe3a6', look='flame', tex='washi')
    m.lathe([(.05, .555), (.20, .565), (.215, .585), (.195, .60), (.11, .645), (.05, .69), (.035, .70), (.042, .715), (.03, .745), (0, .775)], sides=24, wave=lambda a, y: 1 + .06 * np.cos(a * 6) * (y < .62) , **kw)


def room_sky(m):
    """For looking at the moon: walls of midnight blue with clouds of gold leaf."""
    base(m, X0, X1, FY)
    tatami_floor(m, '#3a3566')
    hole = round_window(m, .40, 1.17, .625, (('moon', 'moon'),))
    walls(m, X0, X1, FY, '#34436f', [], hole=hole, side='#2f3d68', low_color='#7b5a48')
    for i, (x, y, w) in enumerate([(-1.30, 1.55, .62), (-1.05, 1.36, .44), (1.50, 1.62, .46), (-1.45, .74, .50), (1.52, .66, .46)]):
        cloud(m, x, y, w, IN + .006)
    with m.at(X0 + .078, 0, 0, ry=90):
        for x, y, w in ((-1.2, 1.5, .8), (.12, 1.20, .6), (.9, 1.52, .6), (-.9, .78, .6), (.55, .80, .66)):
            cloud(m, x, y, w, .004)
        # The moon from new to full and back, in brass on dark lacquer.
        for i in range(7):
            x, k = -1.58 + i * .19, (i - 3) / 3
            y = 1.17 + .055 * np.cos((i - 3) * .52)
            m.lathe([(0, .010), (.068, .010), (.074, .004), (.074, 0)], (x, y, .006), 24, '#1b2038', look='lacquer', R=turn(x=90), ao=.4)
            t = np.linspace(-np.pi / 2, np.pi / 2, 13)
            edge = np.cos(t) * .060
            other = -edge * (1 - 2 * abs(k)) if abs(k) < 1 else edge * .86
            s_ = 1 if k <= 0 else -1
            m.sheet(np.stack([np.stack([x + s_ * other, y + np.sin(t) * .060, np.full(13, .0185)], 1), np.stack([x + s_ * edge, y + np.sin(t) * .060, np.full(13, .0185)], 1)]), '#ecd08a', 'glaze', 'metal', double=True, ao=.3)
    rug(m, .25, .72, 2.0, 2.0, '#2f3d68', '#d9ae55', '#8f8ac0', round_=True)
    # On a stand: susuki grass, dumplings for the moon, a small lamp.
    with m.at(-1.375, FY, -1.03):
        m.box((.52, .026, .58), (0, .33, 0), '#33262a', 'plain', 'lacquer', bevel=.008, seg=.1)
        m.box((.48, .010, .54), (0, .312, 0), '#a83a34', 'plain', 'lacquer', bevel=.003)
        for s in (-1, 1):
            for q in (-1, 1):
                m.tube([(s * .22, .32, q * .25), (s * .235, .18, q * .265), (s * .215, .06, q * .245), (s * .24, .012, q * .27)], [.020, .018, .013, .018], 8, '#33262a', 'plain', 'lacquer', n=10)
        y = .343
        F.vase(m, [(0, y), (.05, y), (.06, y + .01), (.075, y + .08), (.055, y + .15), (.030, y + .19), (.040, y + .21), (.03, y + .208)], (-.12, 0, -.14), '#5a55a8', drip='#cfd0ea', sides=18)
        for i in range(9):
            q = i * .7
            p0 = np.array([-.12, y + .19, -.14])
            tip = p0 + [.10 * np.cos(q) + .03, .40 + .05 * (i % 3), .06 + .08 * np.sin(q)]
            m.tube([p0, (p0 + tip) / 2 + [0, .04, 0], tip], .003, 4, '#cbbd86', 'plain', n=6, caps=False, ao=.2)
            for k in range(7):
                e = tip + np.array([.012 * k * np.cos(q), -.012 * k + .02, .008 * k])
                m.leaf(e, (np.cos(q) * .8 + .2 * np.sin(k * 3), .75 - .1 * k, .4 * np.sin(q + k)), .085, .009, '#efe3bd', bend=.6, tip='#fff8e2', rows=3, ao=.25)
        with m.at(.09, y, .08):
            m.box((.22, .10, .22), (0, .05, 0), PALE, bevel=.006)
            m.box((.27, .016, .27), (0, .107, 0), PALE, bevel=.005)
            z = .115
            for lay, k in enumerate((3, 2, 1)):
                for i in range(k):
                    for j in range(k):
                        m.add(*blob(.036, ((i - (k - 1) / 2) * .068, z + .034 + lay * .052, (j - (k - 1) / 2) * .068), 2), '#fbf7ea', look='satin')
        with m.at(.15, y, -.20):
            F.lantern(m, .055, .20)


def cloud(m, x, y, w, z):
    """A cloud of gold leaf: long rounded bars, one on the other."""
    for i, (dx, dy, k) in enumerate(((0, 0, 1), (.20, .045, .58), (-.16, -.045, .66))):
        W, H = w * k, .042
        t = np.linspace(0, 2 * np.pi, 25)[:-1]
        P = np.stack([x + dx * w + np.sign(np.cos(t)) * (W / 2 - H / 2) + np.cos(t) * H / 2, y + dy + np.sin(t) * H / 2, np.full(24, z + i * .0008)], 1)
        V = np.concatenate([P, [[x + dx * w, y + dy, z + i * .0008]]])
        s = .85 + .3 * noise3(V * 9)
        m.add(V, [[24, k_, (k_ + 1) % 24] for k_ in range(24)], rgb('#d9ae55') * s[:, None], 'glaze', 'metal', uv=V[:, :2], N=np.tile([0, 0, 1.], (25, 1)), ao=.3, solid=False)


def room_engawa(m):
    """The veranda: polished boards, paper doors on the side, and a garden right outside."""
    base(m, X0, X1, FY)
    a, b = X0 + .07, X1 - .05
    boards(m, a, -1.42, b, 1.88, FY, 13, '#c48f5c', 'x', 1.9)
    m.box((b - a, .07, .10), ((a + b) / 2, FY - .02, -1.46), DARK, bevel=.014, seg=.3)
    walls(m, X0, X1, FY, '#e3d3b0', [], back=False, low=None, side='#e3d3b0')
    # Paper doors along the left side, one ajar.
    with m.at(X0 + .10, 0, 0, ry=90):
        for i in range(4):
            shoji(m, -1.86 + i * .84 + (.07 if i == 2 else 0), -1.02 + i * .84 + (.07 if i == 2 else 0), FY + .02, 1.77, (.010, .032)[i % 2], 3, 5, low=.34)
    # Two posts and a beam: beyond them, green.
    for x in (X0 + .075, X1 - .045):
        post(m, x, FY - .1, TOP + .015, IN + .02, .11, DARK)
    m.box((X1 - X0 + .04, .115, .13), ((X0 + X1) / 2, TOP - .045, IN + .0), DARK, bevel=.014, seg=.3)
    m.box((X1 - X0, .05, .06), ((X0 + X1) / 2, 1.90, IN + .02), WALNUT, bevel=.010, seg=.3)
    ranma(m, X0 + .14, X1 - .10, 1.93, 2.15, IN - .01)
    # A blind of reeds half rolled up.
    for i in range(17):
        m.tube([(-1.66, 1.86 - i * .017, IN + .055), (-.42, 1.86 - i * .017, IN + .055)], .0075, 5, mix(rgb('#c9b06e'), rgb('#e2cd8e'), m.rng.random()), 'plain', caps=False)
    m.tube([(-1.68, 1.575, IN + .065), (-.40, 1.575, IN + .065)], .034, 12, '#c2a562', 'straw')
    for x in (-1.42, -.66):
        m.tube([(x, 1.87, IN + .085), (x, 1.54, IN + .105)], .006, 5, '#8c3b34', 'cloth')
        F.tassel(m, (x, 1.545, IN + .105), .07, '#b4483c')
    garden(m)
    for x, c in ((.02, '#8fcfd6'), (.30, '#e9a9b8')):
        wind_chime(m, x, 1.885, IN + .03, c)
    # In the corner: a basin of stone fed by bamboo, on its own bed of pebbles.
    with m.at(1.08, FY, -1.25):
        m.box((1.0, .022, .44), (0, .008, 0), WALNUT, bevel=.008, seg=.15)
        for i in range(46):
            x, z = (m.rng.random() - .5) * .92, (m.rng.random() - .5) * .37
            m.stone(.024 + .012 * m.rng.random(), (x, .024, z), ['#c9c5b6', '#a7a89f', '#8d9290', '#ddd6c2'][i % 4], 1, squash=(1, .6, 1), tex='plain')
        m.lathe([(0, .02), (.15, .02), (.175, .07), (.18, .19), (.165, .235), (.13, .24), (.115, .20), (0, .19)], (.06, 0, 0), 22, '#8d918b', 'stone', wave=lambda q, y: 1 + .05 * np.sin(3 * q + 1) + .03 * np.sin(5 * q + y * 9))
        m.lathe([(.122, .222), (.06, .223), (0, .223)], (.06, 0, 0), 20, '#5fa5a0', look='water', ao=.4)
        bamboo(m, (-.27, .02, -.08), (-.27, .60, -.08), .030, '#7f9f4f', 3)
        bamboo(m, (-.33, .52, -.09), (-.05, .43, .0), .024, '#94ad5a', 2)
        m.tube([(-.05, .43, .0), (-.02, .38, .005), (-.012, .23, .006)], [.009, .008, .010], 6, '#d3f0ea', 'plain', 'water', n=8, caps=False, ao=.2)
        m.tube([(-.10, .262, .06), (.26, .262, .02)], .010, 7, '#a7bd68', 'plain')
        m.lathe([(0, 0), (.030, 0), (.034, .045), (.028, .045)], (.10, .262, .055), 12, '#d9b37c', 'wood', R=turn(z=80))
        for i in range(9):
            q = i * .7
            m.leaf((.36, .03, -.10), (np.cos(q), 1.1, np.sin(q)), .24 + .04 * (i % 3), .022, '#3f7a4c', bend=.8, tip='#93c46f', rows=6)


def garden(m):
    """Moss, stepping stones, maple and bamboo, before a fence."""
    z0, z1 = -2.30, -1.53
    X, Z = grid(X0, X1, z0, z1, .07)
    H = -.06 + .07 * noise3(np.stack([X * 2.2, Z * 2.2, X * 0], -1)) + .10 * smooth(-1.7, -2.3, Z)
    n = noise3(np.stack([X * 7, Z * 7, X * 0 + 3], -1))
    m.sheet(np.stack([X, H, Z], -1), mix(rgb('#58813f'), rgb('#9dbb5c'), n[..., None]), 'plaster', flip=True)
    m.box((X1 - X0, .12, z1 - z0), ((X0 + X1) / 2, -.13, (z0 + z1) / 2), '#6b5136', 'stone', bevel=.02, seg=.4, hide='y+')
    y = lambda x: float(np.interp(0, [0, 1], [.0, .0]))
    for i, (x, z, s) in enumerate([(-1.45, -1.72, .15), (-1.05, -1.78, .13), (-.62, -1.72, .155), (-.20, -1.80, .13), (.22, -1.73, .15)]):
        m.stone(s, (x, -.02, z), '#9a9d96', 2, squash=(1.1, .42, .85), flat=.45, moss='#7f9d4c')
    for x, z, s in ((-1.70, -2.05, .20), (.62, -1.98, .24), (.88, -1.80, .13), (-.86, -2.12, .14)):
        m.stone(s, (x, .02, z), '#7b817e', 2, rough=.28, squash=(1, 1.0, .85), moss='#6f9148')
    with m.at(-1.30, .0, -2.02, scale=.98):
        stone_lamp(m)
    # The fence: bamboo tied with black cord.
    k = 34
    for i in range(k):
        x = X0 + .03 + (X1 - X0 - .06) * i / (k - 1)
        m.tube([(x, -.05, z0), (x, 1.02 + .02 * np.sin(i * 7), z0)], .024, 7, mix(rgb('#b9a35c'), rgb('#d3c07c'), m.rng.random()), 'plain', 'satin', n=2, vary=.03)
    for yy in (.22, .58, .92):
        m.tube([(X0, yy, z0 + .036), (X1, yy, z0 + .036)], .022, 8, '#a58f4e', 'plain', 'satin')
        for i in range(8):
            x = X0 + .25 + i * .48
            m.lathe([(.030, -.012), (.034, 0), (.030, .012)], (x, yy, z0 + .030), 8, '#2f2a2a', 'cloth', R=turn(z=90))
    for i, (x, z, h) in enumerate([(.42, -2.16, 1.96), (.60, -2.20, 1.80), (1.62, -2.18, 1.95), (1.76, -2.05, 1.7), (1.45, -2.22, 1.86)]):
        bamboo(m, (x, -.02, z), (x + .05 * np.sin(i * 3), h, z + .03), .030, '#6fa04a', 7)
        for j in range(16):
            t = .40 + .58 * m.rng.random()
            p = np.array([x + .05 * np.sin(i * 3) * t, h * t, z + .03 * t])
            q = m.rng.random() * 6.28
            for e in (-.35, 0, .35):
                m.leaf(p, (np.cos(q + e), .25, np.sin(q + e) * .5 + .3), .20 + .06 * m.rng.random(), .016, '#5f9a48', bend=.8, tip='#b9d67c', rows=4)
    # A small maple, red.
    m.tube([(-.32, -.03, -2.08), (-.36, .32, -2.05), (-.24, .66, -2.06), (-.30, .98, -2.02)], [.042, .032, .022, .012], 9, '#6b5044', n=16, wave=lambda a_, t: 1 + .12 * np.sin(3 * a_ + 9 * t))
    ends = [(-.30, 1.02, -2.02), (-.02, 1.08, -2.0), (-.58, 1.12, -1.98), (-.12, .86, -1.92), (-.52, .82, -1.98)]
    for e in ends[1:]:
        m.tube([(-.28, .62, -2.06), (np.array(e) + (-.28, .7, -2.06)) / 2 + [0, .06, 0], e], [.018, .012, .006], 6, '#6b5044', n=8)
    for e in ends:
        for j in range(36):
            d = unit(m.rng.normal(size=3))
            p = np.array(e) + d * [.20, .09, .15] * (.5 + .6 * m.rng.random())
            col = ['#c8432f', '#dd6a35', '#b5332f', '#e8963e'][m.rng.integers(4)]
            R = m.rng.random() * 6.28
            for q in (-.9, 0, .9):
                m.leaf(p, (np.sin(R + q), .15 + .2 * d[1], np.cos(R + q)), .062, .013, col, bend=.4, tip=col, rows=3)


ROOMS = {'room_engawa': room_engawa, 'room_tea': room_tea, 'room_study': room_study, 'room_aquarium': room_aquarium, 'room_onsen': room_onsen, 'room_sky': room_sky}
for n in range(2, 6):
    for f in ('', 'f'):
        ROOMS[f'washitsu-{n}{f}'] = lambda m, n=n, f=f: washitsu(m, n, bool(f))

if __name__ == '__main__':
    out, *only = sys.argv[1:]
    for name in only or ROOMS:
        m = Model(name)
        ROOMS[name](m)
        print(*(np.round(v, 2) for v in m.bounds()))
        m.shade(.024, .55)
        m.save(out)

"""The flying koi: a pearl and crimson butterfly carp that swims in the air, with fins like silk veils."""
import json, struct, sys
import numpy as np
from sculpt import *
from sculpt import _webp, _vertex_normals
import tack

# The body from the head to the tail: z, middle height, half height, half width.
SHAPE = np.array([(.80, 1.000, .295, .262), (.62, 1.005, .372, .300), (.40, 1.000, .425, .318), (.15, 1.000, .437, .320), (-.10, 1.005, .420, .304), (-.35, 1.010, .372, .268),
                  (-.60, 1.018, .295, .210), (-.80, 1.026, .222, .150), (-.96, 1.032, .172, .104), (-1.10, 1.035, .150, .072)])
JOINTS = (.55, .30, .06, -.18, -.42, -.64, -.85, -1.02)


def at_z(z, k):
    return np.interp(-np.asarray(z), -SHAPE[:, 0], SHAPE[:, k])


def outward(V, T):
    """Every closed piece of a mesh turned with its face outside."""
    g = sparse.csr_matrix((np.ones(len(T) * 3), (T.ravel(), np.roll(T, 1, 1).ravel())), (len(V),) * 2)
    label = sparse.csgraph.connected_components(g, False)[1][T[:, 0]]
    q = V - V.mean(0)
    size = np.bincount(label, np.einsum('ij,ij->i', q[T[:, 0]], np.cross(q[T[:, 1]], q[T[:, 2]])))
    return np.where((size[label] < 0)[:, None], T[:, ::-1], T)


def pipe(points, radii, sides=10, cap=True):
    V, T = tube(points, radii, sides, cap)
    return V, outward(V, T)


def build():
    c = Creature('koi_sky')
    c.fold = (.30, .42, .40)
    c.bone('root', None, (0, 1, 0))
    for i, z in enumerate(JOINTS):
        c.bone(f'b{i}', 'root' if i == 0 else f'b{i - 1}', (0, 1.01, z))
    c.bone('head', 'b0', (0, 1.0, .58))
    c.bone('jaw', 'head', (0, .905, .86))
    for s, k in ((1, 'L'), (-1, 'R')):
        for i, p in enumerate(((.27, .79, .35), (.60, .80, .22), (.88, .80, -.06))):
            c.bone(f'fin{k}{i}', f'fin{k}{i - 1}' if i else 'b0', (s * p[0], *p[1:]))
        for i, p in enumerate(((.13, .64, -.10), (.25, .47, -.25))):
            c.bone(f'bel{k}{i}', f'bel{k}{i - 1}' if i else 'b2', (s * p[0], *p[1:]))
        for i, p in enumerate(((.125, .905, 1.03), (.235, .80, .97))):
            c.bone(f'whisk{k}{i}', f'whisk{k}{i - 1}' if i else 'head', (s * p[0], *p[1:]))
    for k, s in (('U', 1), ('D', -1)):
        for i, (y, z) in enumerate(((.05, -1.08), (.26, -1.32), (.40, -1.62))):
            c.bone(f'tail{k}{i}', f'tail{k}{i - 1}' if i else 'b7', (0, 1.035 + s * y, z))
    c.bone('dorsal0', 'b5', (0, 1.30, -.68))
    c.bone('dorsal1', 'dorsal0', (0, 1.50, -.92))

    # Trunk: one smooth spindle.
    p = curve(SHAPE, 24)
    for a, b in zip(p[:-1], p[1:]):
        i = int(np.clip(np.searchsorted(-np.array(JOINTS), -(a[0] + b[0]) / 2) - 1, 0, 7))
        c.cone((0, a[1], a[0]), (0, b[1], b[0]), a[2] - .004, b[2] - .004, f'b{i}', .03, 'body', squash=((1, 0, 0), (a[3] + b[3]) / (a[2] + b[2])), flow=(0, 0, -1))
    # Head: round forehead, short blunt snout.
    H = dict(flow=(0, 0, -1))
    c.ball((0, 1.015, .70), (.272, .286, .300), 'head', .10, 'head', **H)
    c.ball((0, .968, .930), (.198, .162, .200), 'head', .12, 'head', **H)
    c.ball((.165, .935, .775), (.125, .165, .175), 'head', .08, 'head', mirror=True, **H)
    # Gill covers: a rounded plate that stands out, and the groove behind it.
    c.ball((.200, .980, .645), (.140, .235, .145), 'head', .045, 'gill', turn=(0, 14, 0), mirror=True, **H)
    # Lips: a small smile.
    lip = [(0, .930, 1.128), (.042, .933, 1.118), (.080, .944, 1.082), (.108, .972, 1.034)]
    for a, b in zip(lip[:-1], lip[1:]):
        c.cone(a, b, .036, .033 if b[2] > 1.05 else .018, 'head', .03, 'lip', mirror=True, **H)
    c.ball((0, .868, .955), (.135, .068, .125), 'jaw', .06, 'jaw', **H)
    low = [(0, .868, 1.096), (.042, .874, 1.086), (.080, .896, 1.050), (.108, .936, 1.012)]
    for a, b in zip(low[:-1], low[1:]):
        c.cone(a, b, .032, .028 if b[2] > 1.03 else .014, 'jaw', .025, 'lip', mirror=True, **H)
    cut = [(0, .898, 1.160), (.038, .902, 1.150), (.064, .912, 1.130)]
    for a, b in zip(cut[:-1], cut[1:]):
        c.cone(a, b, .011, .011 if b[2] > 1.14 else .008, 'head', .024, op=CUT, mirror=True)
    # Nostrils, a soft brow over the eye, the bed of the eye.
    c.ball((.082, 1.066, 1.045), (.028, .018, .024), 'head', .02, 'head', mirror=True, **H)
    c.ball((.086, 1.076, 1.064), (.015, .010, .013), 'head', .012, op=CUT, mirror=True)
    c.ball((.218, 1.048, .882), (.080, .108, .112), 'head', .05, 'socket', turn=(0, 0, 0), mirror=True, **H)
    # Where the sail grows.
    top = lambda z: at_z(z, 1) + at_z(z, 2)
    c.cone((0, top(-.50) - .03, -.50), (0, top(-1.0) - .02, -1.0), .034, .026, ('b4', 'b7'), .05, 'root', squash=((1, 0, 0), .8), **H)
    return c


# --- scales -----------------------------------------------------------------------------------------------------------

_z = np.linspace(1.2, -1.4, 600)
_s = np.concatenate([[0], np.cumsum(-np.diff(_z) / at_z((_z[1:] + _z[:-1]) / 2, 2))])
AROUND, RHO, STEP = 30, .74, .56


def coords(P):
    """Along the body in steps that shrink with it, and the turn around it from the top (left side positive)."""
    s = np.interp(-P[:, 2], -_z, _s)
    a = np.arctan2(P[:, 0] / at_z(P[:, 2], 3), (P[:, 1] - at_z(P[:, 2], 1)) / at_z(P[:, 2], 2))
    return s * AROUND / (2 * np.pi) / STEP, a / (2 * np.pi) * AROUND


def scales(P):
    """Rows of overlapping scales, those nearer the head on top: height, line at the edge, and the middle of each one (z, turn)."""
    u, v = coords(P)
    n = len(P)
    h, line, cu, cv = np.zeros(n), np.zeros(n), u.copy(), v.copy()
    base = np.floor(u)
    for k in (1, 0, -1, -2):
        i = base + k
        off = .5 * (i % 2)
        j = np.round(v - off) + off
        du, dv = (u - i) * STEP, v - j
        d = np.hypot(du, dv)
        on = smooth(RHO, RHO - .10, d)
        own = .35 + .55 * du / RHO - .28 * (dv / RHO) ** 2
        h = h + (own - h) * on
        line = line + (smooth(RHO - .30, RHO - .06, d) - line) * on
        # The shadow it drops on the next one.
        line = np.maximum(line, smooth(RHO + .16, RHO, d) * (1 - on) * .9)
        hard = d < RHO - .04
        cu, cv = np.where(hard, i + .15, cu), np.where(hard, j, cv)
    z = np.interp(cu * STEP * 2 * np.pi / AROUND, _s, _z)
    return h, line, z, cv / AROUND * 2 * np.pi, np.sin(cu * 127.1 + np.round(cv * 2) * 311.7) * .5 + .5


def scaled(P):
    """1 on the body, 0 on the head: scales begin behind the gill covers and at the nape."""
    y = (P[:, 1] - 1.0) / .40
    edge = .515 + .13 * np.clip(y, 0, 2) ** 2 * 1.0 + .10 * np.clip(-y, 0, 2) ** 2
    return smooth(edge + .035, edge - .015, P[:, 2])


# --- paint ------------------------------------------------------------------------------------------------------------

PEARL, SNOW, CRIMSON, WINE, SUMI, GOLD = (rgb(h) for h in ('#fbf4ea', '#ffffff', '#e0251c', '#a80f1a', '#1d1a2a', '#f6bd4a'))

# The design: patches as (z, turn in degrees, half length, half turn, slant). The turn is from the top of the back, + is the left side.
RED = [(.40, 12, .20, 62, .5), (.20, -34, .15, 52, -.4), (.30, 78, .10, 26, .3),
       (-.22, 40, .19, 60, -.6), (-.36, -8, .13, 40, .2), (-.40, 84, .10, 26, 0),
       (-.52, -66, .12, 44, .5), (-.88, -8, .12, 100, .3), (-.80, 50, .09, 50, 0)]
INK = [(.035, 38, .075, 26, 1.2), (.02, -76, .055, 20, -.8), (-.07, -98, .035, 13, 0), (-.655, 22, .055, 34, .8), (-.60, 62, .03, 16, 0), (-.30, -100, .05, 16, .6), (.46, -70, .05, 18, .5)]


def patches(z, a, P, spots, wob=.16):
    """How deep inside the patches (about 0 on the edge, positive inside)."""
    w = (noise(P, 5.5) - .5) * 2 * wob + (noise(P, 13) - .5) * wob * .8
    best = np.full(len(z), -9.0)
    a = np.degrees(a)
    for z0, a0, rz, ra, slant in spots:
        da = (a - a0 + 180) % 360 - 180
        dz = z - z0 + slant * da / 360 * .45
        d = 1 - np.sqrt((dz / rz) ** 2 + (da / ra) ** 2)
        m = np.maximum(.35 - np.abs(best - d), 0) / .35
        best = np.maximum(best, d) + m ** 2 * .35 / 4
    return best + w


def crest(P):
    """The mark on the brow: a lotus of three flames, the same on both sides."""
    x, z = np.abs(P[:, 0]), P[:, 2]
    def petal(x0, z0, turn, long, wide):
        t = np.radians(turn)
        a, b = (x - x0) * np.sin(t) + (z - z0) * np.cos(t), (x - x0) * np.cos(t) - (z - z0) * np.sin(t)
        q = np.clip(a / long, 0, 1)
        w = wide * np.sin(np.pi * np.clip(q, 0, 1) ** .72) ** .85 * (1 - .25 * q)
        return np.where((a > 0) & (a < long), w - np.abs(b), -np.hypot(np.maximum(np.abs(a - long / 2) - long / 2, 0), b) - .002)
    d = np.maximum(petal(0, .60, 0, .400, .064), petal(.032, .585, 34, .265, .044))
    d = np.maximum(d, petal(.056, .562, 66, .185, .030))
    return np.where(P[:, 1] > 1.10, d, -1)


def paint(c, P, N, F):
    h, line, zc, ac, luck = scales(P)
    on = scaled(P)
    _, v = coords(P)
    a = v / AROUND * 2 * np.pi
    # Edges follow the scales on the body, as on real koi.
    z, t = P[:, 2] + (zc - P[:, 2]) * on, a + (ac - a) * on
    C = np.stack([np.sin(t) * at_z(z, 3), at_z(z, 1) + np.cos(t) * at_z(z, 2), z], 1)
    C = np.where(on[:, None] > .5, C, P)
    low = smooth(-.05, -.75, N[:, 1])
    col = np.tile(PEARL, (len(P), 1))
    # Mother-of-pearl: each scale a breath of pink or blue.
    col = mix(col, rgb('#ffe3e0'), on * smooth(.55, 1, luck) * .55)
    col = mix(col, rgb('#dfe6ff'), on * smooth(.45, 0, luck) * .60)
    col = mix(col, rgb('#fff3dc'), low * .8)
    body_line = on * line * (1 - .75 * low)
    col = mix(col, rgb('#c9b4c4'), body_line * .50)
    red = patches(z, t, C, RED)
    red = np.where(on > .5, red, np.where(P[:, 2] > .5, -1, red))
    r = smooth(-.012, .012, red)
    deep = mix(np.tile(CRIMSON, (len(P), 1)), rgb('#f2452a'), smooth(.0, .5, luck) * .35)
    deep = mix(deep, WINE, body_line * .75)
    col = mix(col, deep, r)
    ink = smooth(-.012, .012, np.where(on > .5, patches(z, t, C, INK, .22), -1))
    col = mix(col, mix(np.tile(SUMI, (len(P), 1)), rgb('#5a5578'), body_line * .6), ink)
    # The head: smooth, warmed with gold at the snout, round the eyes and along the gill.
    head = 1 - on
    x = np.abs(P[:, 0])
    gold = np.maximum(smooth(.90, 1.10, P[:, 2]) * .8, smooth(.05, .0, c.near(P, 'lip')) * .9) * smooth(-.95, -.2, N[:, 1])
    gold = np.maximum(gold, smooth(.060, .0, c.near(P, 'socket')) * .55)
    col = mix(col, rgb('#fbc65a'), head * gold * .70)
    b = crest(P)
    col = mix(col, GOLD, head * smooth(-.017, -.011, b))
    col = mix(col, CRIMSON, head * smooth(-.004, .004, b))
    col = mix(col, rgb('#ff9f8d'), head * smooth(1, .2, ((P[:, 1] - .955) / .075) ** 2 + ((P[:, 2] - .80) / .085) ** 2) * (x > .15) * .45)
    col = mix(col, rgb('#eeb044'), head * curl(P) * .9)
    # A thin gold thread along the edge of the gill cover.
    col = mix(col, GOLD, smooth(.022, .010, np.abs(gill_edge(P))) * (x > .17) * smooth(1.27, 1.2, P[:, 1]) * smooth(.72, .79, P[:, 1]) * .8)
    col = mix(col, rgb('#6f3b36'), smooth(.008, .001, mouth(P)))
    col = mix(col, GOLD, smooth(.035, .0, c.near(P, 'root')) * .35 * (1 - r))
    return col * (.95 + .08 * h * on)[:, None]


def gill_edge(P):
    y = (P[:, 1] - .985) / .245
    return P[:, 2] - (.515 + .125 * np.clip(np.abs(y), 0, 1.2) ** 2.2)


def curl(P):
    """A cloud curl on each gill cover, and a flame of two strokes behind the eye."""
    y, z = P[:, 1] - .985, P[:, 2] - .635
    q, t = np.hypot(y, z), np.arctan2(y, -z)
    out = np.zeros(len(P))
    for k in (0, 1):
        turn = t / (2 * np.pi) + k
        r = .014 + .040 * turn
        out = np.maximum(out, smooth(.009, .005, np.abs(q - r) + .004 * (turn < .1) + .012 * smooth(1.25, 1.5, turn)) * (turn > .0) * (turn < 1.5))
    for y0, bow, long in ((1.085, .30, .125), (1.050, .10, .095)):
        a = (.800 - P[:, 2]) / long
        w = .010 * np.sin(np.pi * np.clip(a, 0, 1)) ** .7
        out = np.maximum(out, smooth(.003, -.002, np.abs(P[:, 1] - y0 - bow * long * a ** 2) - w) * (a > 0) * (a < 1))
    return out * (np.abs(P[:, 0]) > .16)


def mouth(P):
    x = np.abs(P[:, 0])
    line = curve([(0, .898, 1.137), (.044, .904, 1.126), (.086, .926, 1.086), (.108, .946, 1.056)], 18)
    q = np.stack([x, P[:, 1], P[:, 2]], 1)
    return np.min([np.linalg.norm(q - p, axis=1) for p in line], 0) - .004


def stars(P, seed=0.0):
    """Little lights: one here and there in a lattice of cells."""
    f = 11.0
    q = P * f
    cell = np.floor(q)
    out = np.zeros(len(P))
    r = lambda k: np.modf(np.abs(np.sin(cell @ np.array([127.1, 311.7, 74.7]) + k * 19.19 + seed) * 43758.5453))[0]
    centre = np.stack([r(1), r(2), r(3)], 1) * .5 + .25
    d = np.linalg.norm(q - cell - centre, axis=1)
    size = .05 + .13 * r(4) ** 3
    out = smooth(size * 1.6, size * .5, d) * (r(5) > .45)
    return out


def paint_last(c, P, N, F):
    """The last stage: old gold with a night sky down the back."""
    h, line, zc, ac, luck = scales(P)
    on = scaled(P)
    _, v = coords(P)
    a = v / AROUND * 2 * np.pi
    z, t = P[:, 2] + (zc - P[:, 2]) * on, a + (ac - a) * on
    low = smooth(-.05, -.75, N[:, 1])
    body_line = on * line
    gold = mix(np.tile(rgb('#ffb52a'), (len(P), 1)), rgb('#ffdf7e'), np.where(on > .5, smooth(.4, 1, luck) * .6, smooth(.75, 1.12, P[:, 2]) * .6))
    gold = mix(gold, rgb('#fff1c4'), low * .75)
    gold = mix(gold, rgb('#b8661a'), body_line * (.75 - .4 * low))
    wave = np.degrees(np.abs(t)) + 13 * np.sin(z * 11) + 7 * np.sin(z * 23 + 1)
    back = smooth(66, 60, wave) * np.where(on > .5, 1, smooth(.585, .565, P[:, 2]) * (P[:, 1] > 1.2))
    edge = smooth(80, 74, wave) * on
    night = mix(np.tile(rgb('#3a2a9c'), (len(P), 1)), rgb('#2456d8'), smooth(35, 62, wave))
    night = mix(night, rgb('#7c4fe0'), smooth(.45, .75, noise(P, 4.5)) * .6)
    night = mix(night, rgb('#160f52'), body_line * .7)
    col = mix(gold, rgb('#5b8cf5'), edge * .85)
    col = mix(col, night, back)
    col = mix(col, rgb('#fff6d8'), np.maximum(stars(P), stars(P * 1.7, 3.1)) * np.maximum(back, edge * .5))
    b = crest(P)
    col = mix(col, rgb('#fff3cf'), (1 - on) * smooth(-.017, -.011, b))
    col = mix(col, rgb('#3b2fb4'), (1 - on) * smooth(-.004, .004, b))
    col = mix(col, rgb('#fff3cf'), smooth(.022, .010, np.abs(gill_edge(P))) * (np.abs(P[:, 0]) > .17) * smooth(1.27, 1.2, P[:, 1]) * smooth(.72, .79, P[:, 1]) * .8)
    col = mix(col, rgb('#4a5fe0'), (1 - on) * curl(P) * .9)
    col = mix(col, rgb('#6e3a14'), smooth(.008, .001, mouth(P)))
    return col


def relief(c, P, N, F):
    h, line, *_ = scales(P)
    low = smooth(-.2, -.9, N[:, 1])
    out = h * .0125 * scaled(P) * (1 - .55 * low)
    return out - smooth(.020, .0, np.abs(gill_edge(P) + .018)) * .010 * (np.abs(P[:, 0]) > .16) * smooth(1.30, 1.2, P[:, 1]) * smooth(.70, .78, P[:, 1]) + (1 - scaled(P)) * curl(P) * .004


def glow(c, P, N, F):
    """A thread of light along the sides, and the mark on the brow."""
    h, line, zc, ac, luck = scales(P)
    side = np.exp(-((np.degrees(np.abs(ac)) - 92) / 5.5) ** 2) * scaled(P) * (1 - line) * smooth(-1.1, -.9, P[:, 2])
    b = crest(P)
    side = np.maximum(side, curl(P) * (1 - scaled(P)))
    ring = smooth(-.019, -.011, b) * smooth(.004, -.004, b) * (1 - scaled(P))
    return (side * .30 + ring * .5)[:, None] * rgb('#ffcf70')


# --- fins -------------------------------------------------------------------------------------------------------------

def veil(base, d0, d1, long, nu, nv, wave, turns=1.6, phase=0.0, bend=1.0):
    """
    A sheet of rays: base(u) where each ray starts, d0(u) and d1(u) its direction at the start and at the end, long(u) its length.
    wave: how far the edge swings out of the sheet.
    """
    u = np.linspace(0, 1, nu)
    v = np.linspace(0, 1, nv)
    B, A, E, L = (np.array([np.asarray(f(x), float) for x in u]) for f in (base, d0, d1, long))
    fine = np.linspace(0, 1, 60)
    P = np.empty((nv, nu, 3))
    for i in range(nu):
        d = unit(unit(A[i])[None] * (1 - fine[:, None] ** bend) + unit(E[i])[None] * fine[:, None] ** bend)
        path = np.concatenate([[np.zeros(3)], np.cumsum((d[1:] + d[:-1]) / 2, 0)]) / 59 * L[i]
        P[:, i] = B[i] + np.stack([np.interp(v, fine, path[:, k]) for k in range(3)], 1)
    n = unit(np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)))
    w = np.sin(2 * np.pi * (turns * u[None] - .55 * v[:, None]) + phase) * v[:, None] ** 1.5 + .35 * np.sin(2 * np.pi * (turns * 2.3 * u[None] - .8 * v[:, None]) + phase * 2 + 1) * v[:, None] ** 2.5
    return P + n * w[..., None] * wave, u, v


TILES = {'tailU': (0, 0), 'tailD': (1, 0), 'pect': (0, 1), 'dorsal': (1, 1)}
RAYS = {'tailU': 15, 'tailD': 15, 'pect': 14, 'dorsal': 13}


def fin_picture(size, last=False):
    """The four silks in one picture: colour, how see-through, and the relief of the rays."""
    n = size // 2
    im, hi = np.zeros((size, size, 4)), np.zeros((size, size, 3))
    v, u = np.mgrid[0:n, 0:n]
    # A margin around each tile, so nothing bleeds in from the next.
    u, v = ((u + .5) / n - .02) / .96, ((v + .5) / n - .02) / .96
    for name, (tx, ty) in TILES.items():
        k = RAYS[name]
        def height(u, v):
            x = u * k
            i = np.round(x)
            fork = smooth(.30, 1.0, v) * .27
            d = np.minimum(np.abs(x - i - fork), np.abs(x - i + fork))
            return np.exp(-(d / (.085 + .02 * v)) ** 2), .5 + .5 * np.cos(2 * np.pi * x)
        ray, puff = height(u, v)
        q = np.stack([u * 3, v * 2, np.full_like(u, tx * 5 + ty * 9.0)], -1).reshape(-1, 3)
        cloud = noise(q, 2.2).reshape(n, n)
        fine = noise(q * [9, 1.2, 1], 3).reshape(n, n)
        if last:
            root, silk, edge, gold = rgb('#ffc648'), rgb('#5a63e8'), rgb('#b9a4ff'), rgb('#ffe39a')
            col = mix(np.tile(root, (n, n, 1)), silk, smooth(.12, .55, v + (cloud - .5) * .35))
            col = mix(col, rgb('#8d4fe6'), smooth(.45, .75, cloud) * smooth(.3, .6, v) * .6)
            col = mix(col, edge, smooth(.72, 1.0, v + (cloud - .5) * .1))
        else:
            silk, edge, gold = rgb('#fffaf4'), rgb('#ffffff'), rgb('#f2a227')
            col = np.tile(silk, (n, n, 1))
            # A flush of crimson from the root, long flames between the rays.
            reach = dict(tailU=.52, tailD=.40, pect=.34, dorsal=.60)[name]
            flame = reach + (cloud - .5) * .55 + (fine - .5) * .30 - .10 * puff
            col = mix(col, rgb('#ff8a70'), smooth(flame + .20, flame - .02, v) * .75)
            col = mix(col, CRIMSON, smooth(flame + .015, flame - .06, v))
            if name in ('tailD', 'dorsal'):
                spot = np.hypot((u - .35) / .16, (v - .28) / .22) + (cloud - .5) * 1.2
                col = mix(col, SUMI, smooth(.95, .82, spot) * .92)
            col = mix(col, rgb('#ffcf73'), smooth(.84, 1.0, v + (cloud - .5) * .12) * .85)
        x = u * k
        fork = smooth(.30, 1.0, v) * .27
        thread = np.exp(-(np.minimum(np.abs(x - np.round(x) - fork), np.abs(x - np.round(x) + fork)) / .12) ** 2)
        col = mix(col, gold, np.clip(thread * 1.2, 0, 1) * (.88 - .30 * v))
        col = col * (.93 + .07 * puff + .06 * (fine - .5))[..., None]
        if last:
            s = stars(np.stack([u * 1.9 + tx * 3, v * 1.9 + ty * 3, np.full_like(u, .03)], -1).reshape(-1, 3)).reshape(n, n)
            col = mix(col, np.ones(3), s * smooth(.3, .5, v))
        # Silk: solid at the root, thinner outside; the hem is scalloped between the rays.
        a = 1 - .24 * smooth(.2, .85, v) * (1 - .7 * ray)
        a = np.minimum(a, 1) + .12 * smooth(.90, .97, v)
        hem = 1.0 - .045 * (1 - puff) ** 1.5 - .02 * fine
        a = np.clip(a, 0, 1) * smooth(hem + .004, hem - .010, v)
        im[ty * n:(ty + 1) * n, tx * n:(tx + 1) * n] = np.concatenate([col, a[..., None]], -1)
        H = lambda u, v: height(u, v)[0] * (1 - .45 * v) + .8 * height(u, v)[1]
        e = .002
        s = .018
        du, dv = (H(u + e, v) - H(u - e, v)) / (2 * e) * s, (H(u, v + e) - H(u, v - e)) / (2 * e) * s
        hi[ty * n:(ty + 1) * n, tx * n:(tx + 1) * n] = unit(np.stack([-du, dv, np.ones_like(du)], -1)) * .5 + .5
    # A strip of plain gold in the margin, for the whiskers.
    strip = np.linspace(0, 1, n)[:, None]
    w = 8 * size // 1024
    im[n:, :w, :3] = mix(np.tile(rgb('#e2882a' if not last else '#5a4be0'), (n, 1)), rgb('#ffd873' if not last else '#ffe39a'), strip[:, 0])[:, None]
    im[n:, :w, 3] = 1
    hi[n:, :w] = (.5, .5, 1)
    return np.clip(im, 0, 1), hi


def tile_uv(name, u, v):
    tx, ty = TILES[name]
    U, V = np.meshgrid(u, v)
    return np.stack([(tx + .02 + .96 * U) / 2, (ty + .02 + .96 * V) / 2], -1).reshape(-1, 2)


def along(c, t, names, knots, floor=None, soft=.0):
    """Weights along a chain: t is how far out, knots where each bone begins. floor: weights of the body, held at the root."""
    W = np.zeros((len(t), len(c.bones)))
    m = np.concatenate([[knots[0]], (np.array(knots[1:]) + np.array(knots[:-1])) / 2 + .06, [1]])
    # Each bone rules from its joint to the next; halves are shared around the joints.
    at = np.array([(a + b) / 2 for a, b in zip(knots, [*knots[1:], 1.15])])
    for i, n in enumerate(names):
        W[:, c.bones.index(n)] = np.interp(t, at, np.eye(len(names))[i])
    if floor is not None:
        k = smooth(soft, 0, t)[:, None]
        W = W * (1 - k) + floor * k
    return W


def body_weights(c, z):
    """Which joints of the spine move a slice of the body: each rules the stretch behind it."""
    ends = [*JOINTS, -1.20]
    mid = np.array([(a + b) / 2 for a, b in zip(ends[:-1], ends[1:])])
    W = np.zeros((len(z), len(c.bones)))
    for i in range(8):
        W[:, c.bones.index(f'b{i}')] = np.interp(-z, -mid, np.eye(8)[i])
    return W


def keep(c):
    """The trunk bends by its place along the spine alone, so no slice is ever twisted."""
    spine = [c.bones.index(f'b{i}') for i in range(8)]
    def fn(V, skin):
        out = skin.copy()
        part = skin[:, spine].sum(1, keepdims=True)
        out[:, spine] = 0
        return out + body_weights(c, V[:, 2]) * part
    return fn


def fins(c, dense=1.0):
    parts = []
    m = lambda n: max(8, int(n * dense))
    lerp = lambda a, b: (lambda u: np.asarray(a, float) * (1 - u) + np.asarray(b, float) * u)
    dot = lambda *k: (lambda u: np.array([(1 - u) ** 2, 2 * u * (1 - u), u ** 2]) @ np.array(k, float))

    def put(name, tile, P, u, v, weights):
        V, T = grid(P)
        parts.append((V, T, tile_uv(tile, u, v), weights(np.repeat(v, len(u)), V)))

    # Tail: two long lobes, forked.
    P, u, v = veil(lerp((0, 1.165, -1.04), (0, 1.030, -1.12)), dot((0, 1.0, -.42), (0, .60, -.9), (0, .02, -1)), dot((0, -.05, -1), (0, -.10, -1), (0, -.02, -1)),
                   dot(1.34, 1.02, .52), m(30), m(24), .115, 1.25, .4)
    put('tailU', 'tailU', P, u, v, lambda t, V: along(c, t, ['tailU0', 'tailU1', 'tailU2'], [0, .33, .66], body_weights(c, V[:, 2]), .10))
    P, u, v = veil(lerp((0, .905, -1.04), (0, 1.040, -1.12)), dot((0, -1.0, -.42), (0, -.60, -.9), (0, -.02, -1)), dot((0, -.12, -1), (0, -.12, -1), (0, -.08, -1)),
                   dot(1.26, 1.00, .50), m(30), m(24), .115, 1.25, 2.4)
    put('tailD', 'tailD', P, u, v, lambda t, V: along(c, t, ['tailD0', 'tailD1', 'tailD2'], [0, .33, .66], body_weights(c, V[:, 2]), .10))
    # Fins of the breast, wide as wings.
    A, B = c.on_body([(0, .86, .400), (0, .82, .262)], [(1, -.20, 0), (1, -.17, 0)], -.02)
    P, u, v = veil(lerp(A, B), dot((.95, .52, -.05), (.85, .22, -.60), (.45, -.10, -.9)), dot((.60, -.62, -.72), (.30, -.50, -1), (.02, -.25, -1)),
                   dot(1.22, 1.12, .55), m(30), m(24), .085, 1.5, 1.0)
    for s, k in ((1, 'L'), (-1, 'R')):
        Q = P * [s, 1, 1]
        put('fin', 'pect', Q, u, v, lambda t, V: along(c, t, [f'fin{k}0', f'fin{k}1', f'fin{k}2'], [0, .33, .66]))
    # Fins of the belly.
    P, u, v = veil(lerp((.130, .655, -.09), (.120, .670, -.20)), dot((.55, -.80, -.45), (.42, -.7, -.7), (.2, -.45, -.9)), dot((.25, -.30, -.95), (.15, -.25, -1), (.05, -.15, -1)),
                   dot(.70, .60, .36), m(16), m(14), .05, 1.0, .5)
    for s, k in ((1, 'L'), (-1, 'R')):
        put('bel', 'pect', P * [s, 1, 1], u, v, lambda t, V: along(c, t, [f'bel{k}0', f'bel{k}1'], [0, .45]))
    # The sail on the back.
    top = lambda z: float(at_z(z, 1) + at_z(z, 2))
    P, u, v = veil(lambda u: (0, top(-.50 - .50 * u) - .03, -.50 - .50 * u), dot((0, 1, -.22), (0, .85, -.6), (0, .45, -.9)), dot((0, -.10, -1), (0, .0, -1), (0, .0, -1)),
                   dot(.86, .82, .46), m(28), m(16), .075, 1.5, .8)
    put('dorsal', 'dorsal', P, u, v, lambda t, V: along(c, t, ['dorsal0', 'dorsal1'], [0, .5], body_weights(c, V[:, 2]), .55))
    # Under the tail.
    low = lambda z: float(at_z(z, 1) - at_z(z, 2))
    P, u, v = veil(lambda u: (0, low(-.70 - .17 * u) + .03, -.70 - .17 * u), dot((0, -.85, -.55), (0, -.65, -.8), (0, -.3, -1)), dot((0, -.25, -1), (0, -.2, -1), (0, -.1, -1)),
                   dot(.50, .40, .26), m(16), m(14), .035, 1.0, 2.0)
    put('anal', 'pect', P, u, v, lambda t, V: body_weights(c, V[:, 2] * .5 + -.80 * .5))
    # Whiskers, in the gold of the rays.
    for s, k in ((1, 'L'), (-1, 'R')):
        line = curve(np.array([(.112, .925, 1.030), (.165, .885, 1.045), (.232, .812, 1.000), (.290, .748, .900), (.365, .742, .790)]) * [s, 1, 1], 14)
        V, T = pipe(line, np.linspace(.021, .004, 14), 7)
        t = np.repeat(np.concatenate([[0], np.linspace(0, 1, 14), [1]]), 7)
        W = along(c, t, [f'whisk{k}0', f'whisk{k}1'], [0, .5])
        parts.append((V, T, np.stack([np.full(len(t), .0035), (1.05 + .9 * t) / 2], 1), W))
    V, T = merge(*[(p[0], p[1]) for p in parts])
    print('fins', len(T), 'triangles, box', V.min(0).round(2), V.max(0).round(2))
    c.add('fins', V, T, 'fin', skin=np.concatenate([p[3] for p in parts]), uv=np.concatenate([p[2] for p in parts]))


def saddle(c, bones):
    """A light saddle for a fish: a cloth cut like a wave, a low cushion that follows the back, two thin girths."""
    V, T, C = [], [], []
    n = 0
    hide = ('root', 'gill', 'head')

    def put(vt, color):
        nonlocal n
        v, t = vt
        V.append(v); T.append(np.asarray(t) + n); C.append(tack.paint(len(v), color) if np.isscalar(color) else color)
        n += len(v)

    def over(z, a, lift):
        """Points over the back: z along it, a the turn from the top in degrees."""
        z, a, lift = np.broadcast_arrays(np.asarray(z, float), np.asarray(a, float), np.asarray(lift, float))
        r = np.radians(a).ravel()
        O = np.stack([np.zeros(r.size), np.ones(r.size), z.ravel()], 1)
        D = np.stack([np.sin(r), np.cos(r), np.zeros(r.size)], 1)
        P = c.on_body(O, D, 0, outside=hide)
        N = c.normals(P)
        return (P + N * lift.ravel()[:, None]).reshape(*z.shape, 3)

    front, back = .315, -.43
    mid, half = (front + back) / 2, (front - back) / 2
    # The hem: longest in the middle, with three soft waves.
    drop = lambda z: 66 + 26 * np.sqrt(np.maximum(0, 1 - ((z - mid) / (half * 1.12)) ** 2)) + 3.5 * np.cos((z - mid) / half * np.pi * 2.5)
    out = lambda vt: tack._out(vt, 1.0)
    z = np.linspace(back, front, 17)
    s = np.linspace(-1, 1, 33)
    put(out(grid(over(z[:, None], drop(z)[:, None] * s, .020))), 0)
    ring = lambda k, lift: np.concatenate([over(back + k, drop(back) * s, lift), over(z[1:], drop(z[1:]), lift), over(front - k, drop(front) * s[::-1], lift)[1:], over(z[-2:0:-1], -drop(z[-2:0:-1]), lift)])
    a, b = ring(0, .020), ring(0, -.02)
    for e in ((a, b), (b, a)):
        put(grid(np.array(e), True), 5)
    # Border and a second thin line inside it.
    for inset, w, lift, col in ((.0, .046, .030, 1), (.080, .013, .027, 1)):
        zi = np.linspace(back + inset, front - inset, 17)
        d = drop(zi) - inset * 150
        for z0, z1 in ((zi[0], zi[0] + w), (zi[-1] - w, zi[-1])):
            put(out(grid(over(np.linspace(z0, z1, 3)[:, None], (drop(z0) - inset * 150) * s, np.array([.4, 1, .4])[:, None] * .010 + lift - .006))), col)
        for side in (-1, 1):
            put(out(grid(over(zi[:, None], side * (d[:, None] - np.linspace(w, 0, 3) * 150), np.array([.4, 1, .4]) * .010 + lift - .006))), col)
    # Tassels where the hem dips.
    for side in (-1, 1):
        for q in (-.8, 0, .8):
            at = mid + q * half
            p = over(np.array([at]), side * drop(np.array([at])), .022)[0]
            put(sphere(p + [0, -.022, 0], .024, 6, 8), 3)
            put(pipe([p + [0, -.03, 0], p + [0, -.07, 0], p + [0, -.16, 0]], [.012, .026, .031], 7), 4)
    # The cushion: thick in the middle, higher at both ends, and gold cord around it.
    sz, long, wide = .055, .205, 29
    u, w = np.linspace(-1, 1, 19), np.linspace(-1, 1, 17)
    U, X = np.meshgrid(u, w, indexing='ij')
    edge = np.sqrt(np.maximum(0, 1 - np.abs(X) ** 2.6))
    zz = sz + U * long * (.80 + .20 * edge)
    round_ = np.minimum(np.sqrt(np.maximum(0, 1 - np.abs(U) ** 6)), np.sqrt(np.maximum(0, 1 - np.abs(X) ** 4)))
    rise = .020 + round_ * (.042 + .060 * np.abs(U) ** 3 * np.where(U > 0, 1.25, 1.1) * (1 - .55 * np.abs(X) ** 2))
    put(out(grid(over(zz, X * wide * (1 - .16 * (1 - U ** 2)), rise))), 2)
    rim = np.concatenate([np.stack([zz[:, k], (X * wide * (1 - .16 * (1 - U ** 2)))[:, k]], 1)[::o] for k, o in ((0, 1),)] + [np.stack([zz[-1], X[-1] * wide], 1)[1:]]
                         + [np.stack([zz[:, -1], (X * wide * (1 - .16 * (1 - U ** 2)))[:, -1]], 1)[::-1][1:]] + [np.stack([zz[0], X[0] * wide], 1)[::-1][1:-1]])
    line = over(sz + (rim[:, 0] - sz) * 1.05, rim[:, 1] * 1.05, .034)
    put(pipe(np.concatenate([line, line[:1]]), .016, 7, False), 3)
    # The pommel, a golden pearl.
    p = over(np.array([sz + long * .93]), np.array([0.0]), .085)[0]
    put(pipe([p - [0, .06, 0], p + [0, .035, .012]], [.024, .016], 8), 3)
    put(sphere(p + [0, .065, .014], .042, 10, 14), 3)
    for gz in (front - .13, back + .15):
        d = float(drop(gz)) - 4
        put(tack.strap(c, (0, 1.0, gz), (0, -1, 0), (1, 0, 0), -180 + d, 180 - d, .042, 24, .012, outside=hide), 2)
    V, T, C = np.concatenate(V), np.concatenate(T), np.concatenate(C)
    c.add('saddle', V, T, 'tack', skin=tack._only(c, V, bones), color=C)
    top = over(np.array([sz]), np.array([0.0]), .062)[0]
    return dict(seat=[0, round(float(top[1]), 3), sz])


def bells(c):
    """A cord behind the head; the bells hang from it, away from the body."""
    z, hide = .455, ('root',)
    parts = [tack.strap(c, (0, 1.0, z), (0, -1, 0), (1, 0, 0), -180, 180, .036, 48, .016, puff=.014, outside=hide)]
    colors = [tack.paint(len(parts[0][0]), 4)]
    for a in np.radians((-58, -29, 0, 29, 58)):
        d = np.array([np.sin(a), -np.cos(a), 0])
        r = .056 if a == 0 else .042
        at = c.on_body([(0, 1.0, z)], [d], .030, outside=hide)[0]
        down = unit(d + [0, -.8, 0])
        p = at + down * (r + .012)
        side = unit(np.cross(down, [0, 0, 1.0]))
        v, t = sphere(p, r, 13, 14, np.stack([np.cross(down, side), down, side], 1))
        slot = (np.abs((v - p) @ down - r * .30) < r * .15)
        parts.append((v, t)); colors.append(np.where(slot[:, None], rgb('#7a5310'), tack.paint(len(v), 3)))
        parts.append(pipe([at - down * .012, p - down * r * .8], .013, 6)); colors.append(tack.paint(len(parts[-1][0]), 3))
    V, T = merge(*parts)
    c.add('bells', V, T, 'tack', skin=tack._only(c, V, ('b0',)), color=np.concatenate(colors))


def lids(c, k, center, radius, look, roll, up=47, down=62, color='#fdeccb', ink='#2a1626'):
    """
    Lids of a fish: a cap that slips from behind the brow, so no gap opens above it when the game turns it down, and a low rim.
    up, down: how far from the middle of the eye the two edges stay at rest, in degrees.
    """
    n = unit(look)
    r = unit(np.cross([0, 1, 0], n))
    u = np.cross(n, r)
    t = np.radians(roll) * (1 if look[0] > 0 else -1)
    M = np.stack([r * np.cos(t) + u * np.sin(t), u * np.cos(t) - r * np.sin(t), n], 1)
    for name, edge, far, h in (('lid', up, 205, 1.09), ('lidb', -down, -150, 1.07)):
        k_ = np.concatenate([np.linspace(0, .93, 13), [.966, 1, 1]])
        thick = np.concatenate([np.full(13, h), [h * 1.01, h * 1.025, .99]])
        e = np.radians(far + (edge - far) * k_)[:, None]
        lon = np.linspace(-1, 1, 21)[None] * np.pi / 2
        q = np.stack([np.sin(lon) * np.ones_like(e), np.cos(lon) * np.sin(e), np.cos(lon) * np.cos(e)], -1) * thick[:, None, None]
        V, T = grid(q)
        N = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        if (V[T].mean(1) * N).sum() < 0:
            T = T[:, ::-1]
        dark = np.repeat((k_ > .94) * 1.0, 21)
        part = next(e for e in c.extra if e['name'] == f'{name}_{k}')
        V = V @ M.T * radius + center
        W = np.zeros((len(V), len(c.bones)))
        W[:, c.bones.index('lid' + k if name == 'lid' else 'head')] = 1
        part.update(V=V, T=T, N=_vertex_normals(V, T), skin=W, color=mix(np.tile(rgb(color), (len(V), 1)), rgb(ink), dark))


def finish(path, normal, glow=.30):
    """What the common writer does not know: silk is see-through, has its own relief and lets some light pass."""
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j, data = json.loads(b[20:20 + n]), b[28 + n:]
    pic = _webp(normal, 84)
    j['bufferViews'].append(dict(buffer=0, byteOffset=len(data), byteLength=len(pic)))
    j['images'].append(dict(bufferView=len(j['bufferViews']) - 1, mimeType='image/webp'))
    j['textures'].append(dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=len(j['images']) - 1))))
    data += pic + b'\0' * (-len(pic) % 4)
    j['buffers'][0]['byteLength'] = len(data)
    m = next(m for m in j['materials'] if m['name'] == 'fin')
    m.update(alphaMode='BLEND', doubleSided=True, normalTexture=dict(index=len(j['textures']) - 1, scale=1), emissiveTexture=dict(m['pbrMetallicRoughness']['baseColorTexture']), emissiveFactor=[glow] * 3)
    t = json.dumps(j, separators=(',', ':')).encode()
    t += b' ' * (-len(t) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(data)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(data), b'BIN\0') + data)


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'out'
    fast = 'fast' in sys.argv
    c = build()
    c.mesh(.018 if fast else .012, 6000 if fast else 8600, keep=keep(c))
    c.bake(paint, relief, 768 if fast else 1024, glow, looks={'last': paint_last})
    for s, k in ((1, 'L'), (-1, 'R')):
        tack.eye(c, k, np.array([s * .224, 1.054, .895]), .101, (s * .86, .06, .50), 'eye' + k, 'lid' + k, slit=False, iris='#f2a01e', low='#ffe27a', lid='#fbe3b4', lash='#2a1626', roll=-16)
        c.extra[-3]['uv'] = .5 + (c.extra[-3]['uv'] - .5) * .87  # a larger iris, gentler
        lids(c, k, np.array([s * .224, 1.054, .895]), .101, (s * .86, .06, .50), -16)
    c.skin = np.pad(c.skin, ((0, 0), (0, len(c.bones) - c.skin.shape[1])))
    fins(c, .8 if fast else .93)
    pic, normal = fin_picture(1024)[0], fin_picture(768)[1]
    c.images['fin'] = pic
    trunk = ('b0', 'b1', 'b2', 'b3', 'b4')
    info = saddle(c, trunk)
    bells(c)
    tack.banner(c, (0, 1.36, -.475), 'b4', tall=1.05)
    pole = next(e for e in c.extra if e['name'] == 'banner')
    pole['T'] = outward(pole['V'], pole['T'])
    pole['N'] = _vertex_normals(pole['V'], pole['T'])
    c.seat = info['seat']
    print('seat', info)
    path = f'{out}/koi_sky.glb'
    c.save(path, {'body': dict(roughness=.42), 'fin': dict(roughness=.5), 'eye': dict(roughness=.1), 'lid': dict(roughness=.6), 'tack': dict(roughness=.55), 'flag': dict(roughness=.8, double=True)})
    finish(path, normal)
    with open(f'{out}/koi_sky-last-fin.webp', 'wb') as f:
        f.write(_webp(fin_picture(1024, True)[0], 88))

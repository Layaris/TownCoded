"""
The homes seen from the island: tent, straw hut, minka, machiya, pagoda, and the pictures of the added floors.

    python scripts/homes/homes.py out/ [home_2 ...]

Each fills the box the game knows (`fit`): doors, curtains, collisions and labels are placed on it. `dye` takes the colour of the owner
(paint it white), `roof` and `thatch` get the snow, `window-N` lights up at dusk, N says which first.
"""
import sys

import numpy as np

import furniture as F
from furniture import BRASS, CEDAR, DARK, HONEY, INK, IRON, PALE, WALNUT, WASHI
from kit import Model, blob, mix, noise3, rgb, smooth, turn, unit
from rooms import bamboo, boards, pail, panel, stone_lamp

SLATE = ['#3d5b78', '#466a86', '#36506c', '#52748b', '#3a5a6e']
EARTH = ['#84766a', '#938273', '#75695f', '#a08d7a', '#80796f']


class Home(Model):
    """Seen from the street, and many at once: small pieces keep sharp edges (a third of the triangles)."""
    def box(self, size, at=(0, 0, 0), color='#ffffff', *a, **k):
        t = np.sort(np.asarray(size, float))
        if t[0] < .045:
            k.update(bevel=0)
        k['seg'] = 0 if t[2] < .5 else .5
        super().box(size, at, color, *a, **k)


# --- roofs ----------------------------------------------------------------------------------------------------------------

def slope(m, w, z, y, run, rise, cols, rows, colors, hip=0.0, sag=.10, lift=0.0, thick=.05, kind='tile', look='roof', under='#7a5038', rafters=True, ends=True, bump=.020, light=False, faces=True):
    """One side of a roof looking at +z: its eave w wide at height y and depth z, climbing `rise` while it goes back `run`. `hip`: how far in from each end the ridge starts."""
    prof = {'tile': np.array([0, .92, .92, 0, -.2]), 'shingle': np.array([.0, .12, .0]), 'thatch': np.array([0, .5])}[kind]
    at = {'tile': np.array([0, .11, .33, .44, .72]), 'shingle': np.array([.03, .5, .97]), 'thatch': np.array([0, .5])}[kind]
    s = np.concatenate([(i + at) / cols for i in range(cols)] + [[1.0]])
    b = np.concatenate([np.tile(prof, cols), [0]])
    # Lines of points for each row: its free end stands above the row below, which is dark right under it.
    cut = np.array([0, .45, .93]) if kind == 'thatch' else np.array([0, .74, .985])
    high, shade = np.array([1.0, .6, .1] if kind == 'thatch' else [1.0, .4, .15]), np.array([1.06, .98, .62] if kind == 'thatch' else [1.12, .96, .42])
    if light:
        cut, high, shade = cut[[0, 2]], high[[0, 2]], np.array([1.14, .60])
    t = (np.arange(rows)[:, None] + cut).ravel() / rows
    step, dark = np.tile(high, rows), np.tile(shade, rows)
    t, step, dark = np.append(t, 1), np.append(step, .1), np.append(dark, .9)
    S, T_ = np.meshgrid(s, t, indexing='ij')
    top = np.minimum(1, np.minimum(S, 1 - S) * w / max(hip, 1e-6)) if hip else np.ones_like(S)
    V = np.minimum(T_, top)

    def place(S, V, out):
        lifted = lift * np.abs(2 * S - 1) ** 5 * (1 - V) ** 2
        Y = y + rise * V - sag * rise * np.sin(np.pi * V) + lifted
        k = unit(np.array([0, run, rise]))
        if kind == 'thatch' and np.ndim(out) == 0 and out < 0:  # straw is cut plumb
            return np.stack([(S - .5) * w * .985, Y + out * 1.25, z - run * V - .03], -1)
        return np.stack([(S - .5) * w, Y + k[1] * out, z - run * V + k[2] * out], -1)

    out = b[:, None] * bump + step[None] * bump * 1.05
    if kind == 'thatch':
        n = noise3(np.stack([S * w * 7, V * 6, S * 0], -1)) - .5
        out = (.05 * n + .034 * step[None]) * smooth(0, .12, top - V if hip else np.ones_like(V))
    P = place(S, V, out)
    # A colour for each tile.
    pick = np.array([rgb(c) for c in colors])
    ci = np.minimum((S * cols).astype(int), cols - 1)
    ri = np.minimum((T_ * rows * .9999 + 1e-6).astype(int), rows - 1)
    table = m.rng.integers(len(pick), size=(cols, rows))
    c = pick[table[ci, ri]] * (1 + .14 * (m.rng.random((cols, rows)) - .5))[ci, ri][..., None]
    if kind == 'tile':  # the pans are darker than the covers
        c = c * (.66 + .38 * (b[:, None] > .3))[..., None]
    if kind == 'thatch':
        n = noise3(np.stack([S * w * 16, V * 2.5, S * 0 + 5], -1))
        c = mix(rgb(colors[0]), rgb(colors[1]), np.clip(n * 1.7 - .3, 0, 1)[..., None])
    c = c * np.where(T_ > top, 1, dark[None])[..., None]
    uv = np.stack([S * w, V * np.hypot(run, rise)], -1)
    m.sheet(P, c, 'straw' if kind == 'thatch' else 'wood' if kind == 'shingle' else 'glaze', look, uv=uv[..., ::-1] if kind == 'shingle' else uv)
    # Below: boards, and the thickness of the edge.
    s2 = np.linspace(0, 1, 13)
    S2, V2 = np.meshgrid(s2, np.linspace(0, 1, 5), indexing='ij')
    top2 = np.minimum(1, np.minimum(S2, 1 - S2) * w / max(hip, 1e-6)) if hip else np.ones_like(S2)
    m.sheet(place(S2, np.minimum(V2, top2), -thick), under, 'straw' if kind == 'thatch' else 'wood', 'thatch' if kind == 'thatch' else 'matte', flip=True)
    S3, D = np.meshgrid(s, np.linspace(0, 1, 5 if kind == 'thatch' else 2), indexing='ij')
    hi, lo = place(s, 0 * s, out[:, 0]), place(s, 0 * s, -thick)
    edge = mix(hi[:, None], lo[:, None], D[..., None])
    if kind == 'thatch':
        edge = edge + np.stack([0 * D, 0 * D, .022 * np.sin(np.pi * D) ** .5], -1)
        ec = mix(rgb(colors[1]) * 1.02, rgb(colors[2]) * .9, D[..., None]) * (.80 + .34 * m.rng.random((len(s), 5)))[..., None]
    else:
        ec = rgb(colors[0]) * .8
    m.sheet(edge, ec, 'straw' if kind == 'thatch' else 'plain', look, flip=True)
    if ends and not hip:
        for e in (0, 1):
            Q = np.stack([place(np.full(9, float(e)), np.linspace(0, 1, 9), o) for o in (out[0].max() if kind != 'thatch' else .03, -thick)], 1)
            m.sheet(Q, under if kind != 'thatch' else colors[1], 'straw' if kind == 'thatch' else 'wood', look if kind == 'thatch' else 'matte', flip=e == 1)
    if kind == 'tile' and faces:  # round faces along the eave
        for i in range(cols):
            p = place(np.array((i + .22) / cols), np.array(0.0), bump * .9)
            m.lathe([(bump * 1.5, -.010), (bump * 1.5, .010), (0, .014)], p + [0, -bump * .3, .006], 7, rgb(colors[i % len(colors)]) * .95, 'plain', look, R=turn(90))
    if rafters:
        n = max(3, int(w / .19))
        for i in range(n):
            q = (i + .5) / n
            if hip and min(q, 1 - q) * w < .10:
                continue
            a, b_ = place(np.array(q), np.array(.02), -thick - .018), place(np.array(q), np.array(min(.42, min(q, 1 - q) * w / hip if hip else 1)), -thick - .018)
            m.beam(a, b_, .030, .036, color='#8a5a3c', bevel=0, seg=0, vary=.05)
    return lambda q, v, o=0.0: place(np.array(float(q)), np.array(float(v)), o)


def ridge(m, a, b, r=.045, color='#36506c', ends=True, look='roof', rings=.11, horn=True):
    """A row of round tiles over a course of flat ones, a face at each end."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    L, d = np.linalg.norm(b - a), unit(b - a)
    n = max(3, int(L / rings) * 4 + 1)
    m.tube([a, b], [r * (1.0 if i % 4 else 1.18) for i in range(n)], 9, color, 'glaze', look, n=n, bend=False, ao=.4)
    down = np.array([0, -r * .95, 0])
    m.beam(a + down, b + down, r * 2.5, r * .7, color=rgb(color) * .8, tex='plain', look=look, bevel=.006, ao=.5)
    if ends:
        for p, s in ((a, -1), (b, 1)):
            e = p + d * s * .008
            m.lathe([(0, -.02), (r * 1.7, -.02), (r * 1.7, .010), (r * 1.2, .022), (r * .5, .020), (0, .034)], e, 12, rgb(color) * 1.08, 'plain', look, R=F._to(d * s))
            if horn:
                m.tube([e + [0, r * 1.1, 0], e + d * s * r * .5 + [0, r * 2.2, 0], e + d * s * r * 1.7 + [0, r * 3.1, 0]], [r * .55, r * .42, r * .12], 6, rgb(color) * 1.05, 'plain', look, n=7)


# --- walls ----------------------------------------------------------------------------------------------------------------

def window(m, x, y, w, h, n, z=.02, cols=4, rows=4, wood=DARK, sill=True, hood=False):
    """Paper lit from within, thin bars, a frame."""
    with m.at(x, y, z):
        X, Y = np.meshgrid(np.linspace(-w / 2 + .01, w / 2 - .01, 5), np.linspace(-h / 2 + .01, h / 2 - .01, 5), indexing='ij')
        warm = mix(rgb('#fff0cc'), rgb('#eec88c'), np.clip(np.hypot(X / w * 2, Y / h * 2) * .7, 0, 1)[..., None])
        m.sheet(np.stack([X, Y, np.full_like(X, -.006)], -1), warm, 'washi', f'window-{n}', ao=.3, solid=False)
        F.lattice(m, w - .02, h - .02, cols, rows, .010, .012, wood, z=0, back=False)
        F.frame(m, w + .05, h + .05, .034, .045, wood, bevel=.006)
        if sill:
            m.box((w + .11, .022, .075), (0, -h / 2 - .034, .012), WALNUT, bevel=.005, seg=0)
        if hood:
            for i in range(5):
                with m.at((i - 2) * (w + .14) / 5, h / 2 + .085, .07, rx=28):
                    m.box(((w + .14) / 5 - .006, .012, .17), color='#7b5a42', bevel=.003, seg=0, vary=.10)


def bars(m, x, y, w, h, n, step=.034, z=.03, wood=DARK, lit=0, back='#e9c88e'):
    """The close upright bars of a town house, light behind."""
    with m.at(x, y, z):
        X, Y = np.meshgrid(np.linspace(-w / 2, w / 2, 4), np.linspace(-h / 2, h / 2, 4), indexing='ij')
        m.sheet(np.stack([X, Y, np.full_like(X, -.018)], -1), back, 'washi', f'window-{lit}', ao=.3, solid=False)
        k = int(w / step)
        for i in range(k):
            m.box((step * .48, h, .020), (-w / 2 + step * (i + .5) + (w - k * step) / 2, 0, 0), wood, bevel=0, seg=0, vary=.06, hide='z-')
        for yy in (-.22, .22):
            m.box((w, .020, .026), (0, yy * h * 1.4, .002), wood, bevel=.003, seg=0)
        F.frame(m, w + .05, h + .05, .034, .055, wood, bevel=.006)


def noren(m, x, y, w, h, z=.05, n=3, crest=True):
    """A curtain at the door, in the colour of the owner."""
    for i in range(n):
        ww = w / n
        X, Y = np.meshgrid(np.linspace(0, ww - .008, 5), np.linspace(0, -h, 6), indexing='ij')
        wave = .012 * np.sin(X / ww * 6 + i * 2) * (-Y / h) + .012 * (-Y / h) ** 2
        white = np.ones((*X.shape, 3)) * (.80 + .16 * np.sin(X / ww * 6 + i * 2 + 1.2))[..., None]
        P = np.stack([x - w / 2 + i * ww + X, y + Y, z + wave], -1)
        m.sheet(P, white, 'cloth', 'dye', double=True, flip=True, solid=False)
    m.tube([(x - w / 2 - .05, y + .006, z), (x + w / 2 + .05, y + .006, z)], .011, 6, WALNUT)
    if crest:
        c = np.array([x, y - h * .48, z + .022])
        for q in range(4):
            a = q * np.pi / 2 + np.pi / 4
            V = np.array([c + [np.cos(a) * .040 + np.cos(a + d) * .024, np.sin(a) * .040 + np.sin(a + d) * .024, 0] for d in (0, np.pi / 2, np.pi, 3 * np.pi / 2)])
            m.add(V, [[0, 1, 2], [0, 2, 3]], '#fdf6e4', 'cloth', N=np.tile([0, 0, 1.], (4, 1)), solid=False, ao=.3)


def door(m, x, y0, w, h, z=.02, leaves=2, wood='#5b3a2a'):
    """Sliding doors: bars above, boards below."""
    with m.at(x, y0 + h / 2, z):
        for i in range(leaves):
            with m.at(-w / 2 + (i + .5) * w / leaves, 0, .012 * (i % 2)):
                ww = w / leaves
                m.box((ww, h, .016), (0, 0, -.012), wood, bevel=.003, seg=.2, hide='z-')
                X, Y = np.meshgrid([-ww / 2 + .03, ww / 2 - .03], [-h * .12, h / 2 - .04], indexing='ij')
                m.sheet(np.stack([X, Y, np.full_like(X, -.002)], -1), '#eac58a', 'washi', 'window-0', ao=.3, solid=False)
                for k in range(1, 5):
                    m.box((.009, h * .60, .012), (-ww / 2 + ww * k / 5, h * .18, .004), wood, bevel=0, seg=0)
                F.frame(m, ww, h, .026, .024, DARK, bevel=.005)
                m.box((ww, .022, .022), (0, -h * .13, .003), DARK, bevel=.004, seg=0)
        F.frame(m, w + .08, h + .06, .045, .06, DARK, bevel=.008)


def timber(m, w, y0, y1, posts, rails, z=.0, color=DARK, t=.065):
    for x in posts:
        m.box((t, y1 - y0, t), (x, (y0 + y1) / 2, z), color, bevel=.009, seg=.2)
    for y in rails:
        m.box((w, t * .8, t * .82), (0, y, z), color, bevel=.008, seg=.3)


def wainscot(m, x0, x1, y0, y1, z=.012, color=CEDAR, step=.11):
    n = max(1, int(round((x1 - x0) / step)))
    w = (x1 - x0) / n
    for i in range(n):
        m.box((w - .004, y1 - y0, .018), (x0 + w * (i + .5), (y0 + y1) / 2, z), color, bevel=.003, seg=0, vary=.08, hide='z-')


def footing(m, w, d, y0, y1, zc=0, n=.26):
    """Stones under a house, set close."""
    m.box((w - .06, y1 - y0, d - .06), (0, (y0 + y1) / 2, zc), '#5e5a55', 'stone', bevel=.01, seg=.4)
    for side, L in ((0, w), (90, d), (180, w), (270, d)):
        with m.at(0, 0, zc, ry=side):
            off = (d if side % 180 == 0 else w) / 2
            x = -L / 2
            while x < L / 2 - .02:
                s = min(n * (.7 + .6 * m.rng.random()), L / 2 - x)
                if L / 2 - x - s < .08:
                    s = L / 2 - x
                m.box((s - .010, y1 - y0, .07), (x + s / 2, (y0 + y1) / 2, off - .035), ['#8f938c', '#7e847f', '#a09a8c', '#858a8c'][m.rng.integers(4)], 'stone', bevel=.016, seg=.12, vary=.05)
                x += s


def step_stone(m, x, z, w=.42, d=.22, h=.10):
    m.box((w, h, d), (x, h / 2, z), '#9b9d95', 'stone', bevel=.03, seg=.08)
    for s in (-1, 1):  # sandals left at the door
        with m.at(x + s * .035, h + .004, z, ry=s * 6):
            m.box((.044, .012, .105), (0, .004, 0), '#d9bd7e', 'straw', bevel=.005, seg=0)
            for q in (-1, 1):
                m.tube([(0, .010, .032), (q * .010, .026, .012), (q * .019, .010, -.012)], .004, 4, '#b8372f', 'plain', n=5)


def pot(m, x, y, z, r=.07, color='#4d7f86', kind='pine'):
    F.vase(m, [(0, 0), (r * .72, 0), (r * .8, r * .12), (r, r * 1.0), (r * .98, r * 1.2), (r * 1.08, r * 1.28), (r * .94, r * 1.3), (r * .9, r * 1.12), (0, r * 1.1)], (x, y, z), color, sides=14)
    top = np.array([x, y + r * 1.1, z])
    if kind == 'pine':
        m.tube([top, top + [r * .3, r * .9, 0], top + [-r * .2, r * 1.8, 0], top + [r * .2, r * 2.6, 0]], [r * .20, r * .15, r * .11, r * .06], 6, '#6b4a38', n=9)
        for q, k in ((( .75, 1.5, .1), .62), ((-.8, 2.0, -.1), .66), ((.15, 2.9, 0), .74)):
            V, T = blob(r * k, top + np.array(q) * r, 2 if r > .055 else 1, (1.25, .52, 1))
            n = noise3(V * 34)
            m.add(V + (n - .5)[:, None] * r * .22, T, mix(rgb('#2f6246'), rgb('#7fae5f'), np.clip((V[:, 1] - top[1] - q[1] * r) / r * 1.3 + .4 + (n - .5), 0, 1)[:, None]), 'straw', uv=V[:, :2])
    elif kind == 'leaves':
        for i in range(13):
            a = i * 2.4
            m.leaf(top, (np.cos(a), 1.3 - .07 * i, np.sin(a)), r * 2.0, r * .34, '#3f7a4c', bend=.55, tip='#93c46f', rows=4)
    else:
        for i in range(9):
            a, h = i * 2.4, r * (1.2 + .5 * (i % 3))
            p = top + [np.cos(a) * r * .55, h, np.sin(a) * r * .55]
            m.tube([top, p], .004, 4, '#4f7d45', 'plain', caps=False)
            m.leaf(top + [np.cos(a) * r * .3, h * .5, np.sin(a) * r * .3], (np.cos(a), .4, np.sin(a)), r * .8, r * .2, '#4b8350', rows=3)
            m.add(*blob(r * .36, p, 1, (1, .8, 1)), kind, 'plain', vary=.10)


def hung_lamp(m, x, y, z, r=.055, h=.15, color=None, n=0):
    """A round lamp of paper on a hook. White when the owner's colour paints it."""
    m.tube([(x, y + h + .05, z - .03), (x, y + h + .055, z), (x, y + h, z)], .005, 5, IRON, 'plain', 'iron', n=5)
    t = np.linspace(0, 1, 13)
    rr = r * (.55 + .45 * np.sin(np.pi * t) ** .6) * (1 - .06 * (np.abs(((t * 6) % 1) - .5) < .2))
    c = [mix(rgb(color or '#ffe2ac'), rgb('#ffd08a'), .35 * np.exp(-((k - .5) / .25) ** 2)) for k in t]
    m.lathe(np.stack([rr, y + t * h], 1), (x, 0, z), 12, tex='washi', look=f'window-{n}', colors=c)
    for yy in (y - .004, y + h + .002):
        m.lathe([(0, -.007), (r * .62, -.007), (r * .62, .007), (0, .007)], (x, yy, z), 10, '#33262a')


def firewood(m, x, y, z, w=.44, rows=4):
    r = .036
    for j in range(rows):
        for i in range(int(w / (2 * r)) - j % 2):
            p = np.array([x - w / 2 + r * (1 + j % 2) + i * 2 * r, y + r + j * r * 1.75, z])
            m.tube([p - [0, 0, .11], p + [0, 0, .11]], r * (.86 + .14 * m.rng.random()), 7, ['#8a6248', '#7a543e', '#9a7050'][m.rng.integers(3)], n=2, vary=.05)
            m.lathe([(r * .82, 0), (0, .001)], p + [0, 0, .111], 7, '#e0b98a', 'plain', R=turn(90))


def persimmons(m, x, y, z, n=5):
    m.tube([(x, y, z), (x, y - .055 * n, z)], .003, 4, '#cdb98a', 'plain', caps=False)
    for i in range(n):
        m.lathe([(0, -.020), (.016, -.014), (.023, 0), (.016, .013), (0, .017)], (x + .006 * (-1) ** i, y - .035 - i * .052, z), 7, color='#e2783a', look='satin', vary=.05)


# --- the homes ------------------------------------------------------------------------------------------------------------

def home_0(m):
    """A tent of heavy canvas on a floor of planks, a lamp inside, everything needed to start."""
    m.box((1.60, .05, 1.60), (0, .045, 0), DARK, bevel=.012, seg=.4)
    boards(m, -.84, -.84, .84, .84, .10, 11, '#c0905f', 'z', .9, .04)
    for x in (-.7, 0, .7):
        for z in (-.72, .72):
            m.stone(.10, (x, .02, z), '#8d918b', 2, squash=(1, .42, 1))
    # The canvas: two sides that sag between ridge and edge, sewn in stripes.
    top, eave, half, front, back = 1.36, .66, .80, .70, -.74
    ys = lambda t: eave + (top - eave) * t - .075 * np.sin(np.pi * t)
    for s in (-1, 1):
        n = 10
        zs = np.linspace(back - .06, front + .10, 2 * n + 1)
        t = np.linspace(-.10, 1, 11)
        for k in range(n):
            Z, T_ = np.meshgrid(np.linspace(zs[2 * k], zs[2 * k + 2], 4), t, indexing='ij')
            belly = -.022 * np.cos((Z - back) / (front - back) * np.pi * 2) * np.sin(np.pi * np.clip(T_, 0, 1))
            X = s * (half * (1 - T_) + .02)
            Y = ys(np.clip(T_, 0, 1)) + np.minimum(T_, 0) * .9 + belly
            Y = Y - (T_ < -.02) * .022 * np.abs(np.sin((Z - zs[0]) / (zs[2] - zs[0]) * np.pi))
            dyed = k % 2 == 0
            fold = .90 + .08 * np.sin(Z * 21) * (1 - np.clip(T_, 0, 1))
            c = (np.ones(3) if dyed else rgb('#f3e7cd')) * fold[..., None]
            m.sheet(np.stack([X, Y, Z], -1), c, 'cloth', 'dye' if dyed else 'matte', flip=s > 0, uv=np.stack([Z, T_], -1) * 1.0)
            m.sheet(np.stack([X - s * .012, Y - .010, Z], -1)[:, ::3], rgb('#d9c8a4'), 'cloth', flip=s < 0, solid=False)
        # Rope along the edge, pegs and lines.
        m.tube([(s * (half + .02), eave - .01, back - .06), (s * (half + .02), eave - .02, 0), (s * (half + .02), eave - .01, front + .10)], .011, 6, '#d6bb84', 'straw')
        for z in (-.62, 0, .66):
            a, b = np.array([s * (half + .02), eave - .01, z]), np.array([s * .845, .12, z * 1.12])
            m.rope([a, b], .012, twists=8, sides=4)
            m.tube([b + [0, .03, 0], b + [0, -.06, 0]], [.018, .013], 6, WALNUT)
            m.add(*blob(.018, a + (b - a) * .35, 1), '#b98a4a')
        # Walls under the edge.
        Z, Y = np.meshgrid(np.linspace(back, front, 15), np.linspace(.10, eave + .03, 6), indexing='ij')
        X = s * (half - .035 + .012 * np.sin(Z * 26) * (1 - Y))
        m.sheet(np.stack([X, Y, Z], -1), rgb('#efe2c5') * (.92 + .08 * np.sin(Z * 26))[..., None], 'cloth', flip=s < 0, double=True)
    # Front and back: heavy cloth, the front one tied open.
    tri = lambda y: np.interp(y, [.10, eave, top], [half - .04, half - .04, .015])
    for z, open_ in ((back, False), (front, True)):
        for s in (-1, 1):
            K, Y = np.meshgrid(np.linspace(0, 1, 9), np.linspace(.10, top - .02, 13), indexing='ij')
            outer = tri(Y)
            inner = (.04 + .27 * smooth(1.05, .30, Y) + .05 * np.exp(-((Y - .52) / .10) ** 2)) if open_ else np.zeros_like(Y)
            inner = np.minimum(inner, outer * .96)
            X = inner + (outer - inner) * K
            wave = .020 * np.sin(K * 11 + 1) * smooth(1.2, .3, Y) + (.05 * (1 - K) * smooth(.9, .35, Y) if open_ else 0)
            P = np.stack([s * X, Y, z + (1 if open_ else -1) * wave], -1)
            m.sheet(P, rgb('#f3e7cd') * (.90 + .10 * np.sin(K * 11 + 2))[..., None], 'cloth', flip=(s < 0) == open_, double=open_)
            if open_:
                m.tube([(s * (inner[0, 4] + .01), Y[0, 4], z + .07), (s * (inner[0, 4] + .10), Y[0, 4] + .01, z + .055), (s * (outer[0, 4]), Y[0, 4] + .03, z + .02)], .012, 6, '#ffffff', 'cloth', 'dye')
                F.tassel(m, (s * (inner[0, 4] + .02), Y[0, 4] - .01, z + .085), .06, '#e9c777')
    # Poles, ridge, a pennant.
    for z in (back - .05, front + .08):
        m.tube([(0, .09, z), (0, top + .10, z)], [.020, .017], 9, WALNUT)
        m.add(*blob(.032, (0, top + .115, z), 2), BRASS, look='metal')
    m.tube([(0, top + .012, back - .09), (0, top + .012, front + .13)], .022, 9, DARK)
    zf = front + .08
    m.tube([(0, top + .10, zf), (0, 1.60, zf)], .008, 6, DARK)
    X, Y = np.meshgrid(np.linspace(0, .22, 6), [1.0, 0], indexing='ij')
    m.sheet(np.stack([X, 1.585 - (1 - Y) * .12 * (1 - X / .24) - X * .16, zf + .018 * np.sin(X * 26)], -1), '#ffffff', 'cloth', 'dye', double=True, solid=False)
    # Inside: a quilt, a lamp. Outside: a chest, a kettle on the fire, a lamp on the pole.
    m.box((.62, .02, .9), (0, .11, .1), '#a7604c', 'cloth', bevel=.006, seg=.2)
    with m.at(.0, .10, -.18):
        m.box((.40, .07, .72), (0, .035, 0), '#f3e9d5', 'cloth', bevel=.025, seg=.1)
        m.box((.42, .05, .50), (0, .085, .08), '#46678c', 'cloth', bevel=.022, seg=.1)
        m.cushion((.26, .09, .16), (0, .11, -.26), '#f7efe0')
    m.sheet(np.array([[[k * (tri(y) - .07), y, back + .02] for y in (.12, .4, eave, 1.0, top - .06)] for k in (-.96, 0, .96)]), '#ffdba0', 'cloth', 'window-1', ao=.4, solid=False)
    with m.at(.27, .12, .30):
        F.lantern(m, .05, .15, glow='window-0')
    m.tube([(.0, 1.12, zf), (.0, 1.13, zf + .07)], .008, 5, IRON, 'plain', 'iron')
    hung_lamp(m, -.62, .46, .79, .055, .14)
    m.tube([(-.62, .10, .74), (-.62, .70, .74), (-.62, .705, .80)], .013, 6, WALNUT, n=9)
    with m.at(.60, .10, .73, ry=-12):
        m.box((.30, .18, .20), (0, .09, 0), CEDAR, bevel=.010, seg=.1)
        m.box((.32, .035, .22), (0, .195, 0), WALNUT, bevel=.010, seg=.1)
        for x in (-.11, .11):
            m.box((.022, .20, .205), (x, .095, .004), IRON, 'plain', 'iron', bevel=.003, seg=0)
        m.box((.035, .045, .012), (0, .15, .105), BRASS, 'plain', 'metal', bevel=.003, seg=0)
    with m.at(.52, .10, .72):
        m.lathe([(0, .215), (.05, .215), (.062, .25), (.05, .295), (.03, .31), (0, .312)], (.03, 0, 0), 14, IRON, look='iron')
    m.fit((-.98, 0, -1.01), (.98, 1.65, 1.01), .35)


def home_1(m):
    """A hut of straw and clay among pots: small, warm, a little crooked."""
    footing(m, 2.0, 1.72, 0, .10, 0, .22)
    m.box((2.02, .05, 1.76), (0, .125, 0), DARK, bevel=.012, seg=.4)
    boards(m, -1.02, -.88, 1.02, .90, .175, 12, '#bd8c5c', 'z', 1.2, .035)
    bw, bd, y0, y1 = 1.52, 1.12, .175, .98
    zc = -.10
    for side in (0, 90, 180, 270):
        with m.at(0, 0, zc, ry=side):
            L, off = (bw, bd / 2) if side % 180 == 0 else (bd, bw / 2)
            with m.at(0, 0, off):
                clay = '#d9b983'
                panel(m, -L / 2, L / 2, y0, y1 + .06, clay, 'straw', .12)
                timber(m, L + .06, y0, y1 + .05, [-L / 2, L / 2] + ([-.26, .26] if side == 0 else [0] if side == 180 else []), [y0 + .02, y1], color='#7a4f36', t=.062)
                if side in (90, 270):
                    window(m, 0, .63, .36, .32, 2 + side // 90, z=.012, cols=4, rows=3)
                    wainscot(m, -L / 2 + .03, L / 2 - .03, y0 + .04, .40, color='#b07a50')
                elif side == 180:
                    wainscot(m, -L / 2 + .03, L / 2 - .03, y0 + .04, .45, color='#b07a50')
                else:
                    for s, n in ((-1, 1), (1, 2)):
                        wainscot(m, *sorted((s * .30, s * (L / 2 - .03))), y0 + .04, .40, color='#b07a50')
                        # Round windows with woven bamboo.
                        with m.at(s * .51, .665, .014):
                            a = np.linspace(0, 2 * np.pi, 25)
                            m.lathe([(.148, .0), (.0, .0)], sides=24, color='#ffe5b0', tex='washi', look=f'window-{n}', R=turn(90), ao=.3)
                            m.tube(np.stack([np.cos(a) * .158, np.sin(a) * .158, np.full(25, .008)], 1), .020, 7, WALNUT, n=25, bend=False, caps=False)
                            for q in (-.09, -.03, .03, .09):
                                h = np.sqrt(.152 ** 2 - q * q)
                                m.tube([(q, -h, .010), (q, h, .010)], .0065, 5, '#c9a862', 'plain', caps=False)
                                m.tube([(-h, q, .016), (h, q, .016)], .0065, 5, '#b8944f', 'plain', caps=False)
                    door(m, 0, y0, .44, .66, .014)
                    noren(m, 0, .87, .50, .24, .075)
    noren(m, 0, .985, 1.70, .13, .775, 8, crest=False)
    # Four posts of the porch.
    for s in (-1, 1):
        m.tube([(s * .92, .16, .74), (s * .915, .6, .745), (s * .92, 1.02, .73)], [.036, .031, .034], 9, '#8a5c40', n=9)
        m.beam((s * .92, 1.0, .74), (s * .92, 1.0, -.7), .05, color=DARK)
    m.box((1.96, .06, .06), (0, 1.0, .74), DARK, bevel=.010, seg=.3)
    # The roof: thick straw, four sides, logs crossed on the ridge.
    straw = ['#c99a4c', '#edcf86', '#8a6232']
    w, d, rise = 2.24, 2.0, .80
    for side in (0, 90, 180, 270):
        with m.at(ry=side):
            ww, dd = (w, d) if side % 180 == 0 else (d, w)
            run = d / 2 if side % 180 == 0 else (w - .80) / 2
            slope(m, ww, dd / 2, .93, run, rise, int(ww / .06), 5, straw, hip=(w - .80) / 2 if side % 180 == 0 else d / 2, sag=.07, thick=.13, kind='thatch', look='thatch', under='#a77f45', rafters=False)
            pts = np.array([[-ww / 2 + v * ((w - .80) / 2 if side % 180 == 0 else d / 2), .93 + rise * v - .07 * rise * np.sin(np.pi * v) + .012, dd / 2 - v * run] for v in np.linspace(0, 1, 9)])
            m.tube(pts, [.050, .046, .046, .05], 8, '#dcb565', 'straw', 'thatch', ao=.35, n=15, bend=False, wave=lambda a_, t_: 1 + .10 * np.sin(t_ * 60))
    y = .93 + rise
    m.tube([(-.46, y + .0, 0), (.46, y + .0, 0)], .085, 10, '#d8b266', 'straw', 'thatch', n=9)
    for i in range(5):
        x = -.36 + i * .18
        for s in (-1, 1):
            m.tube([(x + s * .010, y - .10, s * .16), (x + s * .010, y + .13, -s * .055)], [.021, .017], 7, '#7c5238', n=2)
        m.lathe([(.090, -.014), (.096, 0), (.090, .014)], (x, y, 0), 12, '#ffffff', 'cloth', 'dye', R=turn(z=90))
    m.tube([(-.52, y + .085, 0), (.52, y + .085, 0)], .022, 8, '#8a5c40')
    # Around: lamps, pots, corn drying, a jar of water, a broom.
    for s in (-1, 1):
        hung_lamp(m, s * .70, .70, .79, .065, .17, '#e4674f', 1)
    pot(m, -.60, .178, .70, .070, '#b5654a', 'leaves')
    pot(m, .62, .178, .70, .066, '#4d7f86', 'pine')
    pot(m, .84, .178, .66, .045, '#c9a45c', '#e58fa6')
    for i in range(6):
        x = -.40 + i * .030
        m.add(*blob(.020, (x, .90 - .02 * (i % 2), .78), 1, (.75, 2.0, .75)), '#efc04f', 'plain', vary=.06)
    m.tube([(-.44, .955, .775), (-.22, .955, .775)], .005, 4, '#cdb98a', 'plain')
    with m.at(-.84, .178, .62):
        F.vase(m, [(0, 0), (.055, 0), (.085, .05), (.095, .12), (.075, .18), (.060, .20), (.068, .215), (.056, .21)], color='#6b4a3a', drip='#a88a5e', sides=16)
    m.tube([(.985, .18, .30), (.90, .70, .30)], .010, 6, WALNUT)
    for i in range(9):
        m.tube([(.975, .30, .30), (.99 + .012 * (i % 3), .175, .30 + (i - 4) * .012)], [.008, .004], 4, '#d3b36a', 'straw', caps=False)
    step_stone(m, 0, .905, .46, .20, .10)
    m.fit((-1.13, 0, -1.00), (1.13, 1.92, 1.02), .09)


def home_2(m):
    """A farmhouse: white walls and dark timber, a veranda in front, a wide tiled roof."""
    footing(m, 2.86, 2.16, 0, .13, -.04)
    m.box((2.80, .06, 2.10), (0, .16, -.04), DARK, bevel=.014, seg=.4)
    y0, y1, bw, zf, zb = .20, 1.30, 2.36, .58, -.98
    boards(m, -1.38, zf - .02, 1.38, 1.04, y0 + .012, 5, '#c48f5c', 'x', 1.1, .04)
    m.box((2.78, .06, .05), (0, y0 - .02, 1.03), WALNUT, bevel=.012, seg=.3)
    boards(m, -1.38, zb - .08, 1.38, zf, y0, 6, '#8a6244', 'x', 1.4, .03)
    dy = (zf + zb) / 2
    for side in (0, 90, 180, 270):
        L, off = (bw, (zf - zb) / 2) if side % 180 == 0 else (zf - zb, bw / 2)
        with m.at(0, 0, dy, ry=side), m.at(0, 0, off):
            posts = {0: [-L / 2, -.36, .36, L / 2], 90: [-L / 2, 0, L / 2], 180: [-L / 2, -.4, .4, L / 2], 270: [-L / 2, 0, L / 2]}[side]
            panel(m, -L / 2, L / 2, y0, y1 + (.10 if side % 180 == 0 else 0), '#efe4cb')
            timber(m, L + .07, y0, y1 + .04, posts, [y0 + .025, .56, 1.12] if side else [y0 + .025, 1.12], t=.075)
            if side == 0:
                door(m, 0, y0 + .03, .62, .82, .018)
                noren(m, 0, 1.07, .70, .28, .10)
                for s, n in ((-1, 1), (1, 3)):
                    window(m, s * .77, .72, .62, .62, n, .022, 5, 4)
                    wainscot(m, *sorted((s * .40, s * 1.14)), y0 + .05, .36)
            elif side == 180:
                window(m, -.78, .82, .5, .40, 6, .022, 4, 3)
                window(m, .78, .82, .5, .40, 7, .022, 4, 3)
                wainscot(m, -L / 2 + .04, L / 2 - .04, y0 + .05, .54)
            else:
                window(m, .40, .84, .46, .38, 4 + side // 90, .022, 4, 3, hood=True)
                wainscot(m, -L / 2 + .04, L / 2 - .04, y0 + .05, .54)
                # The gable: plaster, a beam, short posts, a carved board.
                gy, half, rise = y1 - .02, L / 2 + .12, .80
                for i, (a, b) in enumerate(((0, .33), (.33, .66), (.66, .97))):
                    X = np.array([[-half * (1 - a), -half * (1 - b)], [0, 0], [half * (1 - a), half * (1 - b)]])
                    m.sheet(np.stack([X, np.array([[gy + rise * a, gy + rise * b]] * 3), np.zeros((3, 2))], -1), '#efe4cb', 'plaster')
                m.box((L * .86, .075, .07), (0, gy + .24, .012), DARK, bevel=.010, seg=.3)
                for x in (-.32, 0, .32):
                    m.box((.055, .24, .055), (x, gy + .12, .010), WALNUT, bevel=.008)
                m.box((.06, .36, .06), (0, gy + .44, .010), DARK, bevel=.008)
    # Posts of the veranda, and the beam they carry.
    for x in (-1.33, -.62, .62, 1.33):
        m.stone(.055, (x, y0 + .012, .97), '#8d918b', 1, squash=(1, .4, 1))
        m.box((.072, .92, .072), (x, y0 + .48, .97), DARK, bevel=.010, seg=.2)
    m.box((2.78, .085, .085), (0, 1.12, .97), DARK, bevel=.012, seg=.3)
    # The roof.
    rw, half, y, rise = 3.14, 1.29, 1.10, 1.02
    for side in (0, 180):
        with m.at(ry=side):
            f = slope(m, rw, half, y, half, rise, 23, 11, EARTH, sag=.09, lift=.03, thick=.055)
            for q in (0, 1):  # boards of the gable and a row of tiles over them
                pts = np.array([f(q, v, .0) for v in np.linspace(0, 1, 7)])
                s = 1 if q else -1
                m.tube(pts + [s * -.03, .036, 0], .032, 7, '#5f5650', 'glaze', 'roof', n=25, bend=False)
                for a, b in zip(pts[:-1], pts[1:]):
                    m.beam(a + [s * .004, -.045, 0], b + [s * .004, -.045, 0], .030, .085, color=DARK, bevel=.004, seg=0)
    top = y + rise
    ridge(m, (-rw / 2 + .02, top + .05, 0), (rw / 2 - .02, top + .05, 0), .052, '#5f5650')
    for s in (-1, 1):  # the pendant of the gable
        m.lathe([(.055, -.012), (.06, 0), (.055, .012)], (s * (rw / 2 + .0), top - .10, 0), 6, WALNUT, 'wood', R=turn(z=90))
    # A vent for the smoke on the ridge.
    with m.at(-.55, top + .02, 0):
        m.box((.52, .13, .26), (0, .06, 0), DARK, bevel=.010)
        for i in range(8):
            for s in (-1, 1):
                m.box((.022, .10, .012), (-.21 + i * .06, .065, s * .133), WALNUT, bevel=0, seg=0)
        for side in (0, 180):
            with m.at(ry=side):
                slope(m, .64, .20, .115, .20, .11, 5, 2, EARTH, sag=0, thick=.02, rafters=False, bump=.014)
        m.tube([(-.32, .238, 0), (.32, .238, 0)], .024, 7, '#5f5650', 'glaze', 'roof')
    # Life around it.
    step_stone(m, 0, 1.16, .56, .24, .13)
    for x, n in ((-1.12, 0), (1.12, 2)):
        hung_lamp(m, x, .82, 1.045, .055, .16, n=n)
    for i in range(4):
        persimmons(m, -1.02 + i * .085, 1.07, .985, 4 + i % 2)
    firewood(m, 1.02, y0 + .02, .72, .40, 5)
    with m.at(-1.05, y0 + .012, .82):
        F.vase(m, [(0, 0), (.08, 0), (.115, .06), (.125, .15), (.10, .23), (.085, .25), (.095, .265), (.08, .26)], color='#5b3f33', drip='#9a7a50', sides=18)
        m.lathe([(0, .262), (.10, .262), (.10, .275), (.02, .28), (.018, .295), (0, .297)], sides=14, color=CEDAR, tex='wood')
    m.cushion((.20, .05, .20), (-.52, y0 + .035, .84), '#ffffff', look='dye')
    for a, b in ((-1.29, -.66), (-.58, .58), (.66, 1.29)):  # a short curtain under the eave
        noren(m, (a + b) / 2, 1.09, b - a, .15, 1.0, max(2, int((b - a) / .2)), crest=False)
    m.box((.20, .014, .14), (-.76, y0 + .028, .85), '#7b3b2c', look='lacquer', bevel=0)
    F.vase(m, [(0, 0), (.034, 0), (.052, .025), (.046, .055), (.020, .068), (.012, .080), (0, .084)], (-.79, y0 + .035, .84), '#5d8a86', sides=12)
    m.tube([(-.745, y0 + .06, .84), (-.715, y0 + .075, .84), (-.705, y0 + .09, .84)], [.010, .006], 6, '#5d8a86', 'glaze', 'glaze', n=5)
    for z in (.82, .88):
        F.vase(m, [(0, 0), (.012, 0), (.018, .022), (.014, .022), (0, .008)], (-.69, y0 + .035, z), '#e9e0c8', sides=9)
    pot(m, .50, y0 + .012, .93, .058, '#4d7f86', 'pine')
    m.fit((-1.61, 0, -1.33), (1.61, 2.34, 1.33), .075)


def home_3(m):
    """A town house of two floors: close bars, a curtain, a skirt of tiles, small windows above."""
    # The strip in front: stones and a walk of boards.
    for i in range(13):
        x = -1.22 + i * .203
        m.stone(.085 + .02 * m.rng.random(), (x, .02, 1.63), ['#9a9d96', '#868b86', '#aaa496'][i % 3], 1, squash=(1.1, .42, .85), flat=.45)
    boards(m, -1.26, 1.12, 1.26, 1.50, .085, 11, '#b87f52', 'z', 1, .045)
    for z in (1.18, 1.44):
        m.box((2.5, .05, .06), (0, .03, z), DARK, bevel=.008, seg=.4)
    footing(m, 2.30, 2.0, 0, .11, -.02)
    m.box((2.26, .06, 1.96), (0, .14, -.02), DARK, bevel=.012, seg=.4)
    y0, y1, y2, bw, zf, zb = .17, 1.20, 2.12, 2.04, .74, -.94
    dy = (zf + zb) / 2
    boards(m, -1.10, zf, 1.10, .96, y0 + .008, 3, '#b87f52', 'x', 1.2, .03)
    for side in (0, 90, 180, 270):
        L, off = (bw, (zf - zb) / 2) if side % 180 == 0 else (zf - zb, bw / 2)
        with m.at(0, 0, dy, ry=side), m.at(0, 0, off):
            if side == 0:
                panel(m, -L / 2, L / 2, y0, y1, '#ddc79e')
                timber(m, L + .07, y0, y1 + .05, [-L / 2, -.30, .30, L / 2], [y0 + .025, y1 - .12], t=.07)
                bars(m, -.66, .62, .60, .72, 0, lit=1)
                bars(m, .66, .62, .60, .72, 0, lit=2)
                door(m, 0, y0 + .02, .50, .82, .014)
                noren(m, 0, 1.03, .58, .30, .085, 4)
                for s in (-1, 1):  # curved bamboo that keeps the wall clean
                    for i in range(13):
                        x = s * .66 - .29 + i * .048
                        m.tube([(x, y0 + .27, .035), (x, y0 + .16, .10), (x, y0 + .005, .135)], .011, 5, mix(rgb('#b59a50'), rgb('#d6c27c'), m.rng.random()), 'plain', 'satin', n=6, caps=False)
                    for yy, zz in ((.24, .065), (.10, .125)):
                        m.tube([(s * .66 - .32, y0 + yy, zz), (s * .66 + .32, y0 + yy, zz)], .009, 5, '#9a7f42', 'plain')
            else:
                panel(m, -L / 2, L / 2, y0, y1 - .05, '#ddc79e')  # they meet behind a beam, never one over the other
                wainscot(m, -L / 2 + .03, L / 2 - .03, y0 + .04, .70, color='#8f5c3e')
                timber(m, L + .07, y0, y1 + .05, [-L / 2, 0, L / 2], [y0 + .025, .72, y1 - .05], t=.066)
                window(m, .42, .95, .38, .32, 3 + side // 90, .02, 4, 3)
            # Upstairs.
            panel(m, -L / 2, L / 2, y1 - (0 if side == 0 else .05), y2 - (.02 if side % 180 else -.02), '#f1e7d2')
            timber(m, L + .06, y1, y2 + .01, [-L / 2, L / 2] + ([-.34, .34] if side == 0 else [0]), [y1 + .16, y2 - .06], t=.062)
            if side == 0:
                for k, x in enumerate((-.68, 0, .68)):
                    window(m, x, 1.72, .50 if k != 1 else .52, .40, 4 + k, .02, 6, 3)
                    # A rail to lean on.
                    for yy in (1.42, 1.50):
                        m.box((.60, .018, .02), (x, yy, .085), WALNUT, bevel=.004, seg=0)
                    for q in (-1, 0, 1):
                        m.box((.018, .11, .02), (x + q * .27, 1.455, .085), WALNUT, bevel=.004, seg=0)
            else:
                window(m, 0 if side == 180 else -.40, 1.72, .40, .34, 6 + side // 90, .02, 4, 3)
            if side % 180:
                gy, half, rise = y2 - .02, L / 2 + .06, .66
                X = np.array([[-half, -.02], [0, 0], [half, .02]])
                m.sheet(np.stack([X, np.array([[gy, gy + rise]] * 3), np.zeros((3, 2))], -1), '#f1e7d2', 'plaster')
                m.box((L * .72, .06, .06), (0, gy + .20, .010), DARK, bevel=.008, seg=.3)
                m.box((.055, .40, .055), (0, gy + .38, .010), DARK, bevel=.008)
                with m.at(0, gy + .10, .012):  # crest
                    m.lathe([(.055, 0), (.05, .010), (0, .012)], sides=6, color='#ffffff', look='dye', R=turn(90))
    # The skirt of tiles between the floors.
    if True:
        f = slope(m, 2.40, 1.17, 1.12, .48, .26, 18, 4, SLATE, sag=.05, lift=.015, thick=.04)
        for q in (0, 1):
            m.tube(np.array([f(q, v, .016) for v in (0, .5, 1)]) + [(.5 - q) * .05, .012, 0], .026, 7, SLATE[2], 'glaze', 'roof', n=9, bend=False)
        m.tube([(-1.19, 1.405, .70), (1.19, 1.405, .70)], .030, 8, SLATE[2], 'glaze', 'roof')
    for x in (-1.04, 1.04):
        m.beam((x, .98, zf + .02), (x, 1.10, 1.06), .05, .055, color=DARK)
        m.beam((x, .74, zf + .02), (x, 1.05, .98), .038, .04, color=WALNUT)
    # The roof, and walls that stand above it at the sides against fire.
    rw, half, y, rise, zc = 2.44, 1.10, 2.03, .74, -.10
    for side in (0, 180):
        with m.at(0, 0, zc, ry=side):
            f = slope(m, rw, half, y, half, rise, 18, 9, SLATE, sag=.08, lift=.02, thick=.05)
            for q in (0, 1):
                s = 1 if q else -1
                pts = np.array([f(q, v, .0) for v in np.linspace(0, 1, 6)])
                m.tube(pts + [s * -.03, .034, 0], .030, 7, SLATE[2], 'glaze', 'roof', n=21, bend=False)
                for a, b in zip(pts[:-1], pts[1:]):
                    m.beam(a + [s * .003, -.042, 0], b + [s * .003, -.042, 0], .028, .075, color=DARK, bevel=.004, seg=0)
    ridge(m, (-rw / 2 + .01, y + rise + .045, zc), (rw / 2 - .01, y + rise + .045, zc), .046, SLATE[2])
    # A sign, lamps, tubs, a shelf of goods, a bench.
    with m.at(0, 1.395, .84, rx=-14):
        m.box((.50, .19, .026), (0, .0, 0), '#8f5c3e', bevel=.008, seg=.1)
        F.frame(m, .53, .22, .024, .034, DARK, bevel=.005)
        for i in range(3):  # brush marks, no words
            x = -.14 + i * .14
            m.box((.060, .012, .006), (x, .035, .016), '#f0d48a', 'plain', 'metal', bevel=.002, seg=0)
            m.box((.012, .095, .006), (x, .0, .016), '#f0d48a', 'plain', 'metal', bevel=.002, seg=0)
            with m.at(x, -.02, .016, rz=38 * (-1) ** i):
                m.box((.055, .010, .006), color='#f0d48a', tex='plain', look='metal', bevel=.002, seg=0)
    for s in (-1, 1):
        hung_lamp(m, s * .98, .74, 1.02, .062, .19, n=0 if s < 0 else 1)
    pot(m, -1.10, y0 + .01, .90, .056, '#4d7f86', 'pine')
    with m.at(.98, .085, 1.30, scale=.62):
        pail(m)
    with m.at(-.86, .085, 1.30):  # bench with a red cloth
        m.box((.52, .028, .17), (0, .155, 0), CEDAR, bevel=.007, seg=.15)
        for x in (-.20, .20):
            m.box((.03, .14, .14), (x, .07, 0), WALNUT, bevel=.006)
        m.box((.34, .012, .186), (.03, .172, 0), '#ffffff', 'cloth', 'dye', bevel=.004, seg=.08)
        F.vase(m, [(0, 0), (.022, 0), (.03, .02), (.028, .045), (.024, .045)], (-.13, .17, .02), '#7fa0a8', sides=10)
    pot(m, 1.12, .085, 1.22, .050, '#c9a45c', '#e58fa6')
    m.fit((-1.32, 0, -1.06), (1.32, 2.95, 1.74), .10)


def bracket(m, x, y, z, k=1.0, ry=0, color='dye', plain=False):
    """The stacked blocks that carry an eave."""
    look, c = ('dye', '#ffffff') if color == 'dye' else ('matte', color)
    with m.at(x, y, z, ry=ry, scale=k):
        m.box((.075, .05, .075), (0, 0, 0), c, 'wood', look, bevel=0, seg=0, hide='y-')
        m.box((.24, .036, .05), (0, .042, .01), c, 'wood', look, bevel=0, seg=0)
        m.box((.05, .036, .19), (0, .042, .05), c, 'wood', look, bevel=0, seg=0)
        if plain:
            return
        for q in (-.095, 0, .095):
            m.box((.05, .034, .05), (q, .078, .01), '#e9d9b0', bevel=0, seg=0, hide='y-')
        m.box((.05, .034, .05), (0, .078, .12), '#e9d9b0', bevel=0, seg=0, hide='y-')


def rail(m, half, y, h=.12, gap=None):
    """A railing around a square balcony."""
    for side in range(4):
        with m.at(ry=90 * side):
            open_ = gap if side == 0 else None
            for yy, t in ((h, .024), (h * .55, .016), (.02, .018)):
                for a, b in ([(-half - .05, -open_), (open_, half + .05)] if open_ else [(-half - .05, half + .05)]):
                    m.box((b - a, t, t), ((a + b) / 2, y + yy, half), '#ffffff', 'wood', 'dye', bevel=0, seg=0)
            n = max(2, int(half * 2 / .17))
            for i in range(n + 1):
                x = -half + 2 * half * i / n
                if open_ and abs(x) < open_:
                    continue
                m.box((.022, h, .022), (x, y + h / 2, half), '#ffffff', 'wood', 'dye', bevel=0, seg=0)
            for s in (-1, 1):
                m.box((.036, h + .05, .036), (s * half, y + h / 2 + .01, half), '#ffffff', 'wood', 'dye', bevel=0, seg=0)
                if s > 0:
                    m.lathe([(.022, 0), (.028, .015), (.016, .035), (.006, .05), (0, .06)], (s * half, y + h + .03, half), 8, BRASS, look='metal')


def storey(m, half, y0, y1, first, big=False, wall='#f4ead6', plain=False):
    """One floor of the tower: red posts, white walls, windows with bars, brackets above."""
    for side in range(4):
        with m.at(ry=90 * side), m.at(0, 0, half):
            panel(m, -half, half, y0, y1, wall, step=.5 if plain else .14)
            posts = [-half, -half / 3, half / 3, half]
            for x in posts:
                m.lathe([(.040, y0), (.040, y1)], (x, 0, 0), 6 if plain else 8, '#ffffff', 'wood', 'dye')
                if big:
                    m.lathe([(.055, y0), (.055, y0 + .03), (.042, y0 + .035)], (x, 0, 0), 10, BRASS, look='metal')
            for y, t in ((y0 + .035, .05), (y1 - .03, .055), (y0 + (y1 - y0) * .30, .034)):
                m.box((2 * half, t, .05), (0, y, .004), '#ffffff', 'wood', 'dye', bevel=.008, seg=0)
            h = (y1 - y0)
            w = 2 * half / 3 - .10
            for k in (-1, 0, 1):
                x = k * 2 * half / 3
                if k == 0 and (big or side % 2 == 0):  # doors with studs of gold
                    dh = h * .72
                    m.box((w + .03, dh, .02), (x, y0 + .06 + dh / 2, .010), '#4a2a26', bevel=.004, seg=0, hide='z-')
                    for q in (-1, 1):
                        m.box((w / 2 + .005, dh - .03, .02), (x + q * (w / 4 + .005), y0 + .06 + dh / 2, .020), '#7b3b2c', bevel=.005, seg=0, hide='z-')
                        for i in range(3):
                            for j in range(2):
                                if big:
                                    F.stud(m, (x + q * (w * .13 + j * w * .22), y0 + .11 + (i + .5) * (dh - .08) / 3, .031), .010)
                else:
                    wh = h * .40
                    with m.at(x, y0 + h * .56, .012):
                        X, Y = np.meshgrid([-w / 2, 0, w / 2], [-wh / 2, 0, wh / 2], indexing='ij')
                        m.sheet(np.stack([X, Y, np.zeros_like(X)], -1), '#ffe3a8', 'washi', f'window-{(first + side * 2 + (k > 0)) % 11}', ao=.3, solid=False)
                        F.frame(m, w + .03, wh + .03, .022, .03, '#3f5f52', bevel=.004)
                        for i in range(1, 6):
                            m.box((.010, wh, .014), (-w / 2 + w * i / 6, 0, .008), '#3f5f52', 'plain', bevel=0, seg=0)
            for x in posts:
                bracket(m, x, y1 + .02, .02, .82 if big else .66, plain=plain)


def under_eave(m, f, w, hip, reach, step=.115):
    """What is seen from below: red rafters side by side with their ends painted yellow, the beam that carries them, a bigger rafter at the corner."""
    n = int(w / step)
    red, thick = '#b23a28', .047
    for i in range(n):
        q = (i + .5) / n
        far = min(reach, min(q, 1 - q) * w / hip - .02)
        if far < .10:
            continue
        a, b = f(q, .012, -thick), f(q, far, -thick)
        x, d = np.array([.024, 0, 0]), np.array([0, -.044, 0])
        P = np.array([[a - x, a - x + d, a + x + d, a + x], [b - x, b - x + d, b + x + d, b + x]])
        m.sheet(P, np.array([[rgb(red) * k] * 4 for k in (1.12, .80)]), 'wood', uv=np.array([[[0, v], [.4, v]] for v in (0, .04, .08, .12)]).transpose(1, 0, 2), flip=True, solid=False)
        m.sheet(np.array([[a - x, a + x], [a - x + d, a + x + d]]) + [0, 0, .001], '#f6d37a', flip=True, solid=False, ao=.4)
    v = reach * .52
    ends = [f(q, v, -thick - .058) for q in (v * hip / w, 1 - v * hip / w)]
    m.beam(ends[0], ends[1], .050, .046, color='#ffffff', look='dye', bevel=0, seg=.3)
    # The roof is hollow in the middle: the beam of the corner goes down with it.
    q = [f(k * hip / w + .003, k, -thick - .042) for k in np.linspace(.004, reach, 5)]
    for a, b in zip(q, q[1:]):
        m.beam(a, b + (b - a) * .02, .056, .062, color='#8f3022', bevel=0, seg=.3)
    a, b = q[:2]
    m.beam(a - (b - a) * .04, a + (b - a) * .06, .066, .072, color=BRASS, tex='plain', look='metal', bevel=0, seg=0)


def eaves(m, half, y, run, rise, cols, rows, lift, top_half, gold=True, tiles=SLATE, plain=False, wall=None):
    """A square roof with corners that turn up."""
    for side in range(4):
        with m.at(ry=90 * side):
            f = slope(m, 2 * half, half, y, run, rise, cols, rows, tiles, hip=run, sag=.16, lift=lift, thick=.045, under='#f2ddd6', bump=.019, light=True, rafters=False, faces=not plain)
            under_eave(m, f, 2 * half, run, (half - (wall or half - run)) / run)
            pts = np.array([f(v * run / (2 * half), v, .022) for v in np.linspace(0, 1, 9)])
            m.tube(pts, .030, 6, tiles[4], 'glaze', 'roof', n=9, bend=False, ao=.3)
            c = pts[0]
            m.tube([pts[1], c, c + unit([-1, .55, 1]) * .10], [.034, .034, .012], 7, tiles[2], 'glaze', 'roof', n=9)
            if gold:
                m.lathe([(.034, -.02), (.036, .0), (.026, .016), (0, .024)], c + np.array([-1, .1, 1]) * .010, 10, BRASS, look='metal', R=F._to((-1, .1, 1)))
                b = c + [.045, -.105, -.045]  # a bell for the wind
                m.tube([b + [0, .065, 0], b], .004, 4, IRON, 'plain', 'iron')
                m.lathe([(.030, -.055), (.024, -.035), (.020, -.01), (.010, .004), (0, .006)], b, 8, BRASS, look='metal')
                m.tube([b + [0, -.05, 0], b + [0, -.09, 0]], .003, 4, BRASS, 'plain', 'metal')
                m.box((.022, .026, .003), b + [0, -.10, 0], BRASS, 'plain', 'metal', bevel=0, seg=0)


NIGHT = ['#4a3f74', '#564a86', '#40376a', '#625597', '#4b4378']
GOLD = '#d9a93c'
GILT = ['#d99f2e', '#e8b445', '#c78c26', '#f0c45c', '#cf962a']


def terrace(m, tiles=SLATE):
    """The terrace of stone, the first floor and its roof, up to the first balcony (y 1.5)."""
    footing(m, 2.32, 2.32, 0, .14, 0, .30)
    m.box((2.36, .035, 2.36), (0, .155, 0), '#b9b7ab', 'stone', bevel=.012, seg=.3)
    footing(m, 1.96, 1.96, .17, .27, 0, .28)
    m.box((2.0, .03, 2.0), (0, .285, 0), '#c6c3b6', 'stone', bevel=.012, seg=.25)
    for i in range(3):
        m.box((.62 - i * .02, .10, .13), (0, .05 + i * .09, 1.36 - i * .12), '#aeb0a8', 'stone', bevel=.014, seg=.14)
    for s in (-1, 1):
        m.box((.09, .20, .40), (s * .37, .13, 1.22), '#9b9d95', 'stone', bevel=.02, seg=.14)
        with m.at(s * .90, .172, 1.03, scale=.52):
            stone_lamp(m, lit=True)
    rail(m, .93, .30, .13, gap=.30)
    storey(m, .72, .30, 1.10, 0, True)
    for s in (-1, 1):
        hung_lamp(m, s * .24, .74, .80, .040, .11, '#ffdca0', 0)
    eaves(m, 1.34, 1.13, .78, .40, 15, 6, .13, .56, tiles=tiles, wall=.72)
    pot(m, -.62, .30, .82, .050, '#4d7f86', 'pine')
    pot(m, .62, .30, .82, .050, '#4d7f86', 'pine')


def spire(m, y):
    """Nine rings, a flame, a jewel."""
    m.box((.17, .07, .17), (0, y + .02, 0), BRASS, 'plain', 'metal', bevel=.012, seg=0)
    m.lathe([(.075, 0), (.085, .025), (.05, .05), (.022, .06)], (0, y + .055, 0), 14, BRASS, look='metal')
    m.tube([(0, y + .08, 0), (0, y + .62, 0)], [.018, .011], 8, BRASS, 'plain', 'metal')
    for i in range(8):
        r = .070 - i * .0048
        m.lathe([(r * .35, -.004), (r, -.009), (r * 1.08, 0), (r, .009), (r * .35, .004)], (0, y + .15 + i * .042, 0), 14, BRASS, look='metal')
    for q in range(4):
        with m.at(0, y + .52, 0, ry=90 * q):
            m.leaf((0, 0, 0), (.5, 1, 0), .11, .022, BRASS, bend=-.25, tip='#fff0b8', look='metal', rows=4, ao=.2)
    m.add(*blob(.030, (0, y + .655, 0), 2, (1, 1.25, 1)), BRASS, look='metal')


def home_4(m):
    """A tower of three roofs on a terrace of stone: posts in the owner's colour, gold at every corner."""
    terrace(m)
    m.box((1.24, .06, 1.24), (0, 1.53, 0), DARK, bevel=.010, seg=.3)
    rail(m, .60, 1.55, .11)
    storey(m, .50, 1.55, 2.10, 3)
    eaves(m, 1.10, 2.13, .68, .36, 13, 5, .115, .42, wall=.50)
    m.box((.96, .05, .96), (0, 2.49, 0), DARK, bevel=.010, seg=.3)
    rail(m, .46, 2.505, .10)
    storey(m, .37, 2.505, 2.96, 6)
    eaves(m, .90, 2.99, .90, .58, 11, 6, .105, 0, wall=.37)
    spire(m, 3.52)
    m.fit((-1.42, 0, -1.42), (1.42, 4.22, 1.31), .12)


# Pagodas keep growing, one floor after the other: the game piles these pieces up (Tower.tsx). From ten floors the roofs are the colour of
# the night, one floor in three has a golden roof and the top has a crown. The next piece starts at the height said here.

def tower_base(grand):
    return lambda m: terrace(m, NIGHT if grand else SLATE)


def tower_floor(grand, gold=False):
    """From its balcony (y 0) to the next one (y .96). Half a roof: 1.10."""
    def build(m):
        m.box((1.24, .06, 1.24), (0, 0, 0), DARK, bevel=.010, seg=.3)
        rail(m, .60, .02, .11)
        storey(m, .50, .02, .57, 0, wall=GOLD if gold else '#f4ead6', plain=True)
        eaves(m, 1.10, .60, .68, .36, 11, 4, .115, .42, tiles=GILT if gold else NIGHT if grand else SLATE, plain=True, wall=.50)
    return build


def tower_top(grand):
    """The last floor, its closed roof and the spire. Half a roof: .90."""
    def build(m):
        m.box((.96, .05, .96), (0, 0, 0), DARK, bevel=.010, seg=.3)
        rail(m, .46, .015, .10)
        storey(m, .37, .015, .47, 0, wall=GOLD if grand else '#f4ead6')
        eaves(m, .90, .50, .90, .58, 11, 6, .105, 0, tiles=NIGHT if grand else SLATE, wall=.37)
        if not grand:
            return spire(m, 1.03)
        with m.at(0, 1.03, 0, scale=1.45):  # a crown of petals and a jewel full of light
            spire(m, 0)
            for q in range(8):
                with m.at(0, .07, 0, ry=45 * q):
                    m.leaf((.05, 0, 0), (1, .75, 0), .19, .055, BRASS, bend=-.5, tip='#fff0b8', look='metal', rows=5, ao=.2)
            m.add(*blob(.085, (0, .74, 0), 2, (1, 1.2, 1)), '#8fe6ff', 'plain', 'window-0', ao=0)
            m.lathe([(.10, -.007), (.118, 0), (.10, .007)], (0, .74, 0), 20, BRASS, look='metal')
    return build


def floors(n):
    def build(m):
        """The house with one more floor (or two): only for the pictures of the shop."""
        footing(m, 1.06, .96, 0, .06, 0, .16)
        y, w, d, h = .07, .92, .82, .34
        for k in range(n + 1):
            new = k == n
            m.box((w + .14, .035, d + .14), (0, y + .017, 0), HONEY if new else WALNUT, bevel=.008, seg=.2)
            for side in range(4):
                L, off = (w, d / 2) if side % 2 == 0 else (d, w / 2)
                with m.at(ry=90 * side), m.at(0, 0, off):
                    panel(m, -L / 2, L / 2, y + .03, y + h, '#f4ead6' if new else '#ddc79e')
                    timber(m, L + .04, y + .03, y + h, [-L / 2, 0, L / 2], [y + .05, y + h - .015], color=CEDAR if new else DARK, t=.040)
                    for i, x in enumerate((-L / 4, L / 4)):
                        window(m, x, y + .19, L / 2 - .15, .17, k * 2 + i, .014, 4, 3, wood=WALNUT if new else DARK, sill=False)
            if k:
                for side in range(4):
                    half = (w if side % 2 else d) / 2 + .055
                    L = (w if side % 2 == 0 else d) + .11
                    with m.at(ry=90 * side):
                        m.box((L, .014, .014), (0, y + .13, half), '#ffffff', 'wood', 'dye', bevel=.003, seg=0)
                        for i in range(7):
                            m.box((.012, .10, .012), (-L / 2 + L * i / 6, y + .08, half), '#ffffff', 'wood', 'dye', bevel=.002, seg=0)
            y += h
            if k < n:
                for side in range(4):
                    L, off = (w, d / 2) if side % 2 == 0 else (d, w / 2)
                    with m.at(ry=90 * side):
                        slope(m, L + .26, off + .13, y - .055, .13, .065, 11, 2, SLATE, hip=.13, sag=0, thick=.018, rafters=False, bump=.010, light=True)
        for side in (0, 180):
            with m.at(ry=side):
                slope(m, w + .28, d / 2 + .15, y - .03, d / 2 + .15, .34, 14, 6, SLATE, sag=.08, lift=.02, thick=.028, bump=.012, light=True)
        for side in (90, 270):
            with m.at(ry=side), m.at(0, 0, w / 2):
                m.sheet(np.stack([np.array([[-d / 2 - .06, -.01], [0, 0], [d / 2 + .06, .01]]), np.array([[y - .01, y + .27]] * 3), np.zeros((3, 2))], -1), '#f4ead6', 'plaster')
        ridge(m, (-w / 2 - .14, y + .335, 0), (w / 2 + .14, y + .335, 0), .024, SLATE[2], rings=.07)
        hung_lamp(m, -w / 2 - .02, .22, d / 2 + .06, .026, .07)
    return build


HOMES = {'home_0': home_0, 'home_1': home_1, 'home_2': home_2, 'home_3': home_3, 'home_4': home_4, 'floor_1': floors(1), 'floor_2': floors(2),
         'tower_base': tower_base(False), 'tower_floor': tower_floor(False), 'tower_top': tower_top(False),
         'tower_base_grand': tower_base(True), 'tower_floor_grand': tower_floor(True), 'tower_floor_gold': tower_floor(True, True), 'tower_top_grand': tower_top(True)}

if __name__ == '__main__':
    out, *only = sys.argv[1:]
    for name in only or HOMES:
        m = Home(name)
        HOMES[name](m)
        print(*(np.round(v, 2) for v in m.bounds()))
        m.shade(.02 if name != 'home_4' else .024, .5, ground=None if name.startswith(('tower_floor', 'tower_top')) else 0, power=.72)
        m.save(out)

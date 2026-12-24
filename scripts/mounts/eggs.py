"""The five eggs, each in its own nest, and the little stable. `python eggs.py out/ [name...]`; the egg is a mesh of its own, on the bone `egg`."""
import json, struct, sys
import numpy as np
from sculpt import *
from sculpt import _vertex_normals, _linear

TALL, WIDE, LOW = .70, .275, .045  # the shell: height, widest radius, where its foot is
PIC = 512


# --- small tools ------------------------------------------------------------------------------------------------------

def outward(V, T):
    """Every closed piece turned with its face outside."""
    g = sparse.csr_matrix((np.ones(len(T) * 3), (T.ravel(), np.roll(T, 1, 1).ravel())), (len(V),) * 2)
    label = sparse.csgraph.connected_components(g, False)[1][T[:, 0]]
    q = V - V.mean(0)
    size = np.bincount(label, np.einsum('ij,ij->i', q[T[:, 0]], np.cross(q[T[:, 1]], q[T[:, 2]])))
    return np.where((size[label] < 0)[:, None], T[:, ::-1], T)


def pipe(points, radii, sides=6, cap=True):
    V, T = tube(points, radii, sides, cap)
    return V, outward(V, T)


def clean(V, T):
    """Without the triangles that have no area."""
    a = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1)
    return V, T[a > 1e-9]


def facets(V, T):
    """Sharp edges: each triangle with corners of its own."""
    return V[T].reshape(-1, 3), np.arange(len(T) * 3).reshape(-1, 3)


def box(lo, hi, cut=.012):
    """A beam with its edges planed: 6 faces and 12 thin bevels."""
    lo, hi = np.minimum(lo, hi).astype(float), np.maximum(lo, hi).astype(float)
    m, h = (lo + hi) / 2, (hi - lo) / 2
    if not cut:
        k = np.array([(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float)
        T = np.array([(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)])
        return facets(m + k * h, outward(k, T))
    cut = min(cut, h.min() * .6)
    pts, ids = [], {}
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                for ax in range(3):
                    s = np.array([sx, sy, sz], float)
                    p = s * (h - cut)
                    p[ax] = s[ax] * h[ax]
                    ids[sx, sy, sz, ax] = len(pts)
                    pts.append(m + p)
    T = []
    def quad(a, b, c, d):
        T.extend([(a, b, c), (a, c, d)])
    for ax in range(3):
        u, v = (ax + 1) % 3, (ax + 2) % 3
        for s in (-1, 1):
            q = []
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                k = [0, 0, 0]
                k[ax], k[u], k[v] = s, a, b
                q.append(ids[(*k, ax)])
            quad(*q)
        for a in (-1, 1):
            for b in (-1, 1):
                k0, k1 = [0, 0, 0], [0, 0, 0]
                k0[ax], k1[ax] = -1, 1
                for k in (k0, k1):
                    k[u], k[v] = a, b
                quad(ids[(*k0, u)], ids[(*k0, v)], ids[(*k1, v)], ids[(*k1, u)])
    V, T = np.array(pts), np.array(T)
    N = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    T = np.where((((V[T].mean(1) - m) * N).sum(1) < 0)[:, None], T[:, ::-1], T)
    return facets(V, T)


class Pile:
    """Pieces with a colour each, gathered in one mesh."""
    def __init__(self):
        self.V, self.T, self.C, self.n = [], [], [], 0

    def put(self, vt, color):
        V, T = clean(*vt)
        color = rgb(color) if isinstance(color, str) else np.asarray(color, float)
        self.V.append(V); self.T.append(T + self.n)
        self.C.append(np.broadcast_to(color, (len(V), 3)))
        self.n += len(V)

    def done(self):
        return np.concatenate(self.V), np.concatenate(self.T), np.clip(np.concatenate(self.C), 0, 1)


# --- the shell --------------------------------------------------------------------------------------------------------

def shell_line(t):
    """Outline of the egg, t from the foot (0) to the tip (1): radius and height."""
    a = np.pi * np.asarray(t, float)
    y = -np.cos(a)
    return WIDE * np.sin(a) ** .97 * (1 - .13 * y - .05 * y ** 2) * 1.03, LOW + (y + 1) / 2 * TALL


def shell(rows=21, cols=30):
    t = np.linspace(0, 1, rows)
    u = np.linspace(0, 1, cols + 1)
    r, y = shell_line(t)
    a = (u - .5) * 2 * np.pi
    P = np.stack([r[:, None] * np.sin(a), y[:, None] * np.ones_like(a), r[:, None] * np.cos(a)], -1)
    V, T = grid(P)
    V, T = clean(V, T[:, ::-1])
    e = 1e-3
    r1, y1 = shell_line(np.clip(t + e, 0, 1)); r0, y0 = shell_line(np.clip(t - e, 0, 1))
    n = np.stack([(y1 - y0)[:, None] * np.sin(a), -(r1 - r0)[:, None] * np.ones_like(a), (y1 - y0)[:, None] * np.cos(a)], -1)
    N = unit(n).reshape(-1, 3)
    N[:cols + 1], N[-cols - 1:] = (0, -1, 0), (0, 1, 0)
    return outward_from(V, T, N), N, np.stack(np.meshgrid(u, 1 - t), -1).reshape(-1, 2)


def outward_from(V, T, N):
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    return (V, T[:, ::-1]) if (f * N[T[:, 0]]).sum() < 0 else (V, T)


class Skin:
    """The picture of a shell being painted: x is the way around from the front, y the height, both in tiles on the shell itself."""
    def __init__(self, base):
        v, u = np.mgrid[0:PIC, 0:PIC]
        self.t = 1 - (v + .5) / PIC
        self.a = ((u + .5) / PIC - .5) * 2 * np.pi
        self.r, self.y = shell_line(self.t)
        self.P = np.stack([self.r * np.sin(self.a), self.y, self.r * np.cos(self.a)], -1)
        fine = np.linspace(0, 1, 400)
        r, y = shell_line(fine)
        self.s = np.interp(self.t, fine, np.concatenate([[0], np.cumsum(np.hypot(np.diff(r), np.diff(y)))]))
        self.s -= np.interp(.5, fine, np.concatenate([[0], np.cumsum(np.hypot(np.diff(r), np.diff(y)))]))
        self.col = np.tile(rgb(base), (PIC, PIC, 1))
        self.high = np.zeros((PIC, PIC))
        self.lit = np.zeros((PIC, PIC, 3))

    def noise(self, f, k=0):
        return noise(self.P.reshape(-1, 3) + k, f).reshape(PIC, PIC)

    def around(self, times=1, at=0.0):
        """Local flat coordinates, repeated: the figure is drawn `times` times, the first at the angle `at`."""
        w = 2 * np.pi / times
        a = (self.a - at + w / 2) % w - w / 2
        return a * self.r, self.s

    def wash(self, color, k):
        self.col = mix(self.col, rgb(color) if isinstance(color, str) else color, np.clip(k, 0, 1))

    def lay(self, d, color, up=.006, glow=None, strong=.8, rim=None, rim_w=.010, soft=.0032, fill=.22):
        """A painted figure that stands out: d is how deep inside it (tiles). `rim`: colour of its border, which also glows."""
        on = smooth(-soft, soft, d)
        self.wash(color, on)
        if rim:
            line = on * smooth(rim_w + soft, rim_w - soft, d)
            self.wash(rim, line)
        self.high = np.maximum(self.high * (1 - on * .0), on * up * smooth(-.004, .012, d))
        if glow:
            edge = smooth(-.010, -.001, d) * smooth(.010, .002, d)
            self.lit = np.maximum(self.lit, (np.maximum(edge, on * fill) * strong)[..., None] * rgb(glow))
        return on


def stroke(x, y, pts, w, n=26):
    """How deep inside a brush stroke along a smooth line; w: widths at even steps along it."""
    line = curve(np.array([(*p, 0) for p in pts], float), n)[:, :2]
    f = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(w)), w)
    best = np.full(np.shape(x), -9.0)
    for i in range(n - 1):
        a, b = line[i], line[i + 1]
        d = b - a
        t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d @ d + 1e-12), 0, 1)
        best = np.maximum(best, f[i] + (f[i + 1] - f[i]) * t - np.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t))
    return best


def spiral(x, y, c, r, turns=1.6, start=0.0, w=.012, hand=1):
    """A curl: it opens from the centre and thins out at the end."""
    k = np.linspace(0, 1, 26)
    a = start + hand * k * turns * 2 * np.pi
    q = r * (.10 + .90 * k)
    return stroke(x, y, np.stack([c[0] + q * np.cos(a), c[1] + q * np.sin(a)], 1), [w * .8, w * 1.15, w * 1.25, w, w * .15], 40)


def disc(x, y, c, r):
    return r - np.hypot(x - c[0], y - c[1])


# --- the five ---------------------------------------------------------------------------------------------------------

def fox():
    k = Skin('#fff0d6')
    k.wash('#ffd9a8', smooth(.10, .40, k.s) * .8)
    # Fire climbs from the foot.
    for lift, col, up, amp in ((.07, '#ffb45c', .003, .115), (.0, '#f47f2c', .006, .105), (-.085, '#c93a1f', .009, .09)):
        w = k.a * 7
        s = w + .75 * np.sin(w + .6)
        tongue = np.abs(np.modf((s / (2 * np.pi)) % 1.0)[0] * 2 - 1) ** 1.25
        small = np.abs(((s * 2 + 1.7) / (2 * np.pi)) % 1.0 * 2 - 1) ** 1.3
        h = -.225 + lift + amp * tongue + amp * .42 * small * (1 - tongue)
        k.lay((h - k.s) * .7, col, up, '#ff8a3a' if lift == 0 else None, .9)
    # Three tails that open like a fan, front and back.
    x, y = k.around(2)
    for bend, far in ((-1, 0), (1, 0), (0, 1)):
        if far:
            line, w = [(0, -.13), (.018, -.02), (-.016, .10), (.012, .235)], [.014, .036, .046, .036, .001]
        else:
            line, w = [(bend * .012, -.13), (bend * .075, -.055), (bend * .118, .040), (bend * .098, .135), (bend * .138, .185)], [.014, .034, .045, .036, .001]
        d = stroke(x, y, line, w)
        k.lay(d + .011, '#8e2417', .004)
        k.lay(d, '#f2782a', .010, '#ff9a4a', .85)
        tip = np.array(line[-1])
        near = np.hypot(x - tip[0], y - tip[1])
        zig = .115 + .012 * np.sin((x * 1.0 - y * .4) * 190)
        k.wash('#fff6e4', smooth(-.003, .003, d) * smooth(zig + .004, zig - .004, near))
        k.wash('#c94f1c', smooth(0, .004, d) * smooth(.0065, .003, np.abs(stroke(x, y, line, [0, 0]))) * smooth(zig, zig + .02, near) * .8)
    # Flame signs between them, and one on the crown.
    x, y = k.around(2, np.pi / 2)
    for dx, dy, q in ((0, .045, 1.25), (-.062, -.02, .75), (.062, -.02, .75)):
        d = np.maximum(stroke(x, y, [(dx, dy - .045 * q), (dx - .012 * q, dy), (dx + .010 * q, dy + .065 * q)], [.020 * q, .024 * q, .001]),
                       stroke(x, y, [(dx + .012 * q, dy - .04 * q), (dx + .036 * q, dy), (dx + .030 * q, dy + .035 * q)], [.014 * q, .012 * q, .001]))
        k.lay(d, '#d6271f', .008, '#ff5a3a', 1.0)
    crown = .060 + .045 * np.cos(k.a * 5)
    k.lay(crown - (TALL * .62 - k.s) * .75, '#e2452a', .007, '#ff5a3a', .8)
    return k


def lion():
    k = Skin('#fbfdff')
    k.wash('#d3ecf6', smooth(.0, -.40, k.s) * .9)
    k.wash('#eaf3ff', smooth(.45, .8, k.noise(9)) * .8)
    teal, deep, light = '#18a9b4', '#0c6f8d', '#7fe6e6'
    # Curls of the mane, large ones around the middle, small ones in the gaps, as on carved lions.
    def curl(times, at, c, r, w, hand):
        x, y = k.around(times, at)
        d = spiral(x, y, c, r, 1.55, 1.2 if hand > 0 else np.pi - 1.2, w, hand)
        tail = stroke(x, y, [(c[0] + hand * r * .55, c[1] - r * .80), (c[0] + hand * r * .1, c[1] - r * 1.22), (c[0] - hand * r * .8, c[1] - r * 1.35)], [w * .3, w * 1.1, w * .2])
        d = np.maximum(d, tail)
        k.lay(d + .006, deep, .004)
        k.lay(d, teal, .011, light, .95)
        k.wash(light, smooth(w * .55, w * .95, d) * .7)
    curl(3, 0, (0, .040), .108, .0190, 1)
    curl(3, np.pi / 3, (0, -.055), .092, .0170, -1)
    curl(3, np.pi / 3, (0, .160), .056, .0120, 1)
    curl(3, 0, (0, -.165), .050, .0115, -1)
    # A crown of locks that turn, with drops of gold between them.
    n = 6
    q = np.clip((TALL * .60 - k.s) / .150, 0, 1.3)
    w = 2 * np.pi / n
    turn = (k.a - .55 * q ** 1.6 + w / 2) % w - w / 2
    d = (w * .50 * (1 - np.clip(q, 0, 1) ** 1.6) - np.abs(turn)) * np.maximum(k.r, .02) * .8 + np.where(q >= 1, -.05, 0)
    k.lay(d + .006, deep, .004)
    k.lay(d, teal, .010, light, .95)
    k.wash(light, smooth(.010, .020, d) * .7)
    x, y = k.around(n, w / 2 + .25)
    k.lay(disc(x, y, (0, .262), .0115), '#f5bd49', .011, '#ffd97a', .8)
    # Waves of ice at the foot.
    w = k.a * 9
    for lift, col in ((0, '#8fdbe6'), (-.045, '#3fb9c9')):
        k.lay((-.235 + lift + .020 * np.sin(w + lift * 40) + .008 * np.sin(2 * w + 1) - k.s) * .85, col, .005, light, .6)
    return k


def tiger():
    k = Skin('#f6a823')
    k.wash('#ffd45e', smooth(.42, .8, k.noise(7)) * .45)
    k.wash('#e27d12', smooth(.12, .42, k.s) * .75)
    k.wash('#fff3d8', smooth(-.14, -.27, k.s + (k.noise(16) - .5) * .05))
    ink, gold = '#1c1310', '#ffc24d'
    rough = (k.noise(60) - .5) * .006
    # Stripes: pairs of brush strokes from both flanks towards the front and the back.
    for turn in (0, 1):
        x, y = k.around(2, turn * np.pi / 2)
        side = x if turn == 0 else x
        if turn == 0:
            # The mark of the king.
            for yy, half, w in ((.170, .060, .0135), (.112, .046, .0125), (.050, .074, .0150)):
                k.lay(stroke(x, y, [(-half, yy - .006), (0, yy + .010), (half, yy - .006)], [.002, w, w * 1.1, w, .002]) + rough, ink, .009, gold, .9, fill=0)
            k.lay(stroke(x, y, [(0, .178), (.002, .11), (0, .040)], [.008, .0115, .008]) + rough, ink, .009, gold, .9, fill=0)
            for s in (-1, 1):
                k.lay(stroke(x * s, y, [(.030, -.215), (.060, -.125), (.040, -.055), (.012, -.022)], [.001, .016, .013, .001]) + rough, ink, .009, gold, .9, fill=0)
                k.lay(stroke(x * s, y, [(.050, .245), (.072, .222), (.105, .220)], [.001, .011, .001]) + rough, ink, .009, gold, .9, fill=0)
        else:
            for i, yy in enumerate((.225, .145, .055, -.040, -.135, -.215)):
                reach = (.105, .150, .185, .190, .160, .120)[i]
                w = (.015, .021, .026, .026, .022, .016)[i]
                for s in (-1, 1):
                    q = yy + (.012 if s > 0 else -.018)
                    k.lay(stroke(x * s, y, [(.012, q - .034), (reach * .35, q - .016), (reach * .72, q + .010), (reach, q + .050)], [.002, w * .9, w, w * .6, .0005]) + rough, ink, .009, gold, .9, fill=0)
                    if i in (1, 3, 4):
                        k.lay(stroke(x * s, y, [(reach * .55, q - .038), (reach * .80, q - .026), (reach * 1.04, q + .004)], [.0005, w * .5, .0005]) + rough, ink, .008, gold, .7, fill=0)
    k.lay((k.s - .325 + .012 * np.cos(k.a * 6)) * .9, ink, .007, gold, .8, fill=0)
    return k


def dragon():
    k = Skin('#0f7a5c')
    # Scales, edges downwards, those above on top.
    n, step = 20, .052
    u, v = k.a / (2 * np.pi) * n, -k.s / step + 40
    h, line, tint = np.zeros((PIC, PIC)), np.zeros((PIC, PIC)), np.zeros((PIC, PIC))
    base = np.floor(v)
    for j in (1, 0, -1, -2):
        i = base + j
        off = .5 * (i % 2)
        c = np.round(u - off) + off
        du, dv = np.abs(u - c), (v - i) * .62
        d = np.sqrt(du ** 2 + dv ** 2) + .10 * smooth(.2, .0, du) * -1
        on = smooth(.70, .64, d)
        h = h + (.35 + .75 * dv - .3 * du ** 2 - h) * on
        line = line + (smooth(.50, .64, d) - line) * on
        r = np.modf(np.abs(np.sin(i * 127.1 + (c % n) * 311.7) * 4375.5))[0]
        tint = tint + (r - tint) * on
    k.wash('#25b884', np.clip(h, 0, 1) * .75)
    k.wash('#8df0c0', smooth(.55, 1, tint) * .28)
    k.wash('#0a4f49', smooth(.3, -.3, h) * .7)
    k.wash('#d9f7c4', line * .55)
    k.high += np.clip(h, 0, 1) * .009
    k.lit += (line * .22)[..., None] * rgb('#7dffc4')
    gold, dark = '#f4bb3f', '#8a5a12'
    # Two bands of gold with beads and a key between them.
    for y0, w in ((-.205, .030), (.215, .024)):
        d = w - np.abs(k.s - y0)
        k.lay(d + .006, dark, .006)
        k.lay(d, gold, .013, '#ffd76a', .35)
        m = 14 if y0 < 0 else 10
        x, y = k.around(m)
        cell = 2 * np.pi * k.r / m
        q = w * .56
        key = np.maximum.reduce([stroke(x, y - y0, p, [.0033, .0033], 6) for p in (
            [(-q * 1.5, -q), (q * .9, -q)], [(q * .9, -q), (q * .9, q * .55)], [(q * .9, q * .55), (-q * .45, q * .55)], [(-q * .45, q * .55), (-q * .45, -q * .2)])])
        k.wash('#9c3514', smooth(-.0015, .0015, key))
        k.high -= smooth(-.002, .002, key) * .004
    # The pearl in its flames, front and back.
    x, y = k.around(2)
    y = y - .005
    for s in (-1, 1):
        for p, w in ((([(.052, -.055), (.100, -.030), (.112, .030), (.082, .075), (.100, .118)]), [.004, .017, .017, .011, .0005]),
                     (([(.040, -.070), (.075, -.105), (.125, -.095), (.160, -.055)]), [.003, .013, .011, .0005]),
                     (([(.018, .062), (.040, .095), (.024, .128), (.034, .158)]), [.003, .013, .009, .0005])):
            d = stroke(x * s, y, p, w)
            k.lay(d + .007, dark, .009)
            k.lay(d, gold, .015, '#ffd76a', .9)
    d = disc(x, y, (0, 0), .066)
    k.lay(d + .007, dark, .010)
    k.lay(d, gold, .016, '#ffd76a', .7)
    k.lay(d - .012, '#ffffff', .020, '#fff0c0', .9, fill=.75)
    k.wash('#ffb9a8', smooth(0, .004, d - .012) * smooth(.0, -.05, y) * .6)
    k.wash('#ffffff', smooth(.017, .010, np.hypot(x + .018, y - .022)))
    # The crown.
    k.lay((k.s - .318 + .014 * np.cos(k.a * 8)) * .9, gold, .012, '#ffd76a', .5, rim=dark, rim_w=.006)
    return k


def koi():
    k = Skin('#fdf6ee')
    k.wash('#ffe5e2', smooth(.5, .85, k.noise(8)) * .5)
    k.wash('#e6edff', smooth(.45, .15, k.noise(6, 3)) * .5)
    # Soft scales under the colour.
    n, step = 22, .046
    u, v = k.a / (2 * np.pi) * n, -k.s / step + 40
    line = np.zeros((PIC, PIC))
    cx, cy = u.copy(), v.copy()
    for j in (1, 0, -1, -2):
        i = np.floor(v) + j
        off = .5 * (i % 2)
        c = np.round(u - off) + off
        d = np.hypot(u - c, (v - i) * .60)
        on = smooth(.70, .64, d)
        line = line + (smooth(.46, .64, d) - line) * on
        cx, cy = np.where(d < .67, c, cx), np.where(d < .67, i + .2, cy)
    k.wash('#d3bccb', line * .30)
    k.high += (1 - line) * .0022
    a, s = cx / n * 2 * np.pi, (40 - cy) * step
    # Patches whose edges follow the scales.
    def patch(spots, w):
        best = np.full((PIC, PIC), -9.0)
        q = np.stack([np.sin(a) * WIDE, s, np.cos(a) * WIDE], -1).reshape(-1, 3)
        wob = (noise(q, 9).reshape(PIC, PIC) - .5) * w
        for a0, s0, ra, rs, lean in spots:
            da = (a - np.radians(a0) + np.pi) % (2 * np.pi) - np.pi
            best = np.maximum(best, 1 - np.hypot(da * k.r.max() / ra, (s - s0 - lean * da) / rs))
        return (best + wob) * .06
    red = patch([(20, .165, .145, .120, -.10), (-34, .060, .110, .090, .10), (150, .120, .150, .085, .10), (112, -.030, .070, .070, 0), (-112, .185, .095, .075, .05), (-150, -.020, .085, .065, -.1)], .7)
    k.lay(red, '#dd241d', .005, '#ff6a4a', .8, soft=.0022)
    k.wash('#a30f1a', smooth(0, .004, red) * line * .6)
    ink = patch([(62, .080, .045, .050, .2), (-78, .040, .040, .045, -.2), (-172, .215, .050, .035, 0)], .8)
    k.lay(ink, '#201c2e', .005, None, soft=.0022)
    # Waves in fans at the foot, blue on blue, with a hem of gold.
    rows = [(-.105, '#2a62b8'), (-.150, '#3f8fd0'), (-.195, '#2a62b8'), (-.240, '#3f8fd0'), (-.285, '#234f9c')]
    m = 11
    for i, (y0, col) in enumerate(rows):
        w = 2 * np.pi / m
        aa = (k.a + (i % 2) * w / 2 + w / 2) % w - w / 2
        rad = .098 * np.maximum(k.r / WIDE, .35) ** .5
        x, y = aa * k.r, k.s - y0 + .078
        d = np.maximum(rad - np.hypot(x, y), 0) * 1.0
        d = np.where(np.hypot(x, y) < rad, d, rad - np.hypot(x, y))
        d = np.where(k.s < y0 - .045, np.maximum(d, .01), d)
        k.lay(d, col, .006 + .001 * i, '#7fd0ff', .75)
        for q in (.0, .022, .044):
            k.wash('#f8fbff' if q else '#ffd778', smooth(.0045, .0025, np.abs(d - q - .004)) * (d > -.001) * (1 if q == 0 else .9))
    # A lotus of three flames on the crown, as on the brow of the koi.
    x = ((k.a + np.pi / 6) % (np.pi / 3) - np.pi / 6)
    q = np.clip((TALL * .62 - k.s) / .115, 0, 1.2)
    k.lay((.34 * np.sin(np.pi * np.clip(1 - q, 0, 1) ** .8 * .5) ** .8 - np.abs(x)) * np.maximum(k.r, .02) * .9 + np.where(q >= 1, -.05, 0), '#dd241d', .007, '#ffcf70', .9, rim='#f2b23c', rim_w=.006)
    return k


# --- nests ------------------------------------------------------------------------------------------------------------

def lathe(p, cols, wobble=None):
    """A turned shape from (radius, height) pairs."""
    p = np.asarray(p, float)
    a = np.linspace(0, 2 * np.pi, cols + 1)[:-1]
    P = np.stack([p[:, :1] * np.sin(a), p[:, 1:] * np.ones_like(a), p[:, :1] * np.cos(a)], -1)
    if wobble:
        P = wobble(P, a)
    V, T = grid(P, True)
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    return (V, T[:, ::-1]) if f[:, 1].sum() < 0 else (V, T)


def shade(V, C, low=.0, high=.16, k=.55):
    """Darker towards the ground and under the egg."""
    r = np.hypot(V[:, 0], V[:, 2])
    s = (k + (1 - k) * smooth(low, high, V[:, 1])) * (1 - .35 * smooth(.23, .16, r))
    return C * s[:, None]


def leaf(root, way, long, wide, up=.4, droop=.8, fold=.25, seg=6, twist=0.0):
    """A leaf folded along its rib."""
    way = unit(way)
    side = unit(np.cross(way, [0, 1, 0]))
    t = np.linspace(0, 1, seg)
    mid = np.asarray(root) + way * (t * long)[:, None] + np.array([0, 1, 0]) * ((up * t - droop * t ** 2) * long)[:, None]
    w = wide * np.sin(np.pi * np.clip(t * .93 + .07, 0, 1)) ** .8 * (1 - t ** 5)
    s = side * np.cos(twist) + np.array([0, 1, 0]) * np.sin(twist)
    P = np.stack([mid + s * w[:, None] + [0, 1, 0] * (w * fold)[:, None], mid, mid - s * w[:, None] + [0, 1, 0] * (w * fold)[:, None]], 1)
    return grid(P)


def nest_straw(p, R):
    p.put(lathe([(0, .012), (.20, .018), (.30, .075), (.335, .10), (.37, .055), (.36, 0)], 20), '#a8752e')
    tones = [rgb(h) for h in ('#e9c264', '#d6a544', '#f6dc8e', '#c08c34', '#edcd78')]
    for i in range(33):
        a0 = R.uniform(0, 2 * np.pi)
        span = R.uniform(.9, 1.7)
        a = a0 + np.linspace(0, span, 6)
        r = R.uniform(.27, .385) + np.linspace(R.uniform(-.03, .02), R.uniform(.0, .055), 6)
        if i % 3 == 0:  # some lower, outside
            r = r * .3 + .7 * .385
        h = .115 - .055 * (i % 3 == 0) - (np.abs(r - .325) / .075) ** 2 * .05 + R.uniform(-.02, .035) + .028 * np.sin(np.linspace(0, 3, 6) + i)
        q = np.stack([np.sin(a) * r, np.maximum(h, .012), np.cos(a) * r], 1)
        q[-1] += [0, R.uniform(0, .045), 0]
        q[0] += [0, R.uniform(-.01, .03), 0]
        V, T = pipe(curve(q, 6), np.array([.35, 1, 1, 1, .9, .3]) * R.uniform(.011, .017), 3, False)
        p.put((V, T), tones[i % 5] * R.uniform(.9, 1.06))


def nest_ice(p, R):
    def lump(P, a):
        k = P.shape[0]
        w = 1 + .05 * np.sin(a * 5 + 1) + .04 * np.sin(a * 3)
        P = P.copy()
        P[2:, :, 0] *= w; P[2:, :, 2] *= w
        P[1:-1, :, 1] *= 1 + .22 * np.sin(a * 4 + 2) + .10 * np.sin(a * 7)
        return P
    V, T = lathe([(0, .012), (.19, .02), (.255, .085), (.305, .125), (.355, .115), (.395, .06), (.41, 0)], 28, lump)
    p.put((V, T), mix(np.tile(rgb('#b9dcef'), (len(V), 1)), rgb('#ffffff'), smooth(.0, .10, V[:, 1])))
    for i in range(15):
        a = i / 15 * 2 * np.pi + R.uniform(-.12, .12)
        r = R.uniform(.325, .385)
        big = R.uniform(.55, 1.0) * (1.25 if i % 3 == 0 else .8)
        o = np.array([np.sin(a) * r, .035, np.cos(a) * r])
        d = unit([np.sin(a) * R.uniform(.35, .8), 1, np.cos(a) * R.uniform(.35, .8)])
        L = .175 * big
        V, T = pipe([o, o + d * L * .68, o + d * L], [.026 * big, .031 * big, .001], 6, False)
        V, T = clean(V, T)
        c = V[T].mean(1)
        face = np.repeat(mix(np.tile(rgb('#4fc3dc'), (len(T), 1)), rgb('#e4fbff'), smooth(.02, .19, c[:, 1])) * R.uniform(.88, 1.08, (len(T), 1)), 3, 0)
        p.put(facets(V, T), face)


def nest_bamboo(p, R):
    p.put(lathe([(0, .012), (.20, .018), (.29, .085), (.335, .105), (.365, .05), (.34, 0)], 18), '#3c5a22')
    # Two rings of cane under the leaves.
    for y, r, k in ((.040, .355, 0), (.092, .330, .5)):
        for i in range(5):
            a = (i + k + np.linspace(.03, .97, 4)) / 5 * 2 * np.pi
            q = np.stack([np.sin(a) * r, np.full(4, y), np.cos(a) * r], 1)
            p.put(pipe(q, [.021, .018, .018, .021], 5, False), '#b9b04a' if i % 2 else '#a3a83f')
    tones = [rgb(h) for h in ('#5f9a33', '#7db843', '#467f2b', '#97c956')]
    for i in range(38):
        a = i / 38 * 2 * np.pi * 2.0 + R.uniform(-.1, .1)
        top = i % 2
        r = .285 + .03 * top + R.uniform(-.015, .02)
        o = np.array([np.sin(a) * r, .085 + .025 * top + R.uniform(0, .015), np.cos(a) * r])
        t = a + R.uniform(.5, 1.25) * (1 if i % 4 < 2 else -1)
        V, T = leaf(o, (np.sin(t), 0, np.cos(t)), R.uniform(.19, .27), R.uniform(.022, .030), R.uniform(.25, .55), R.uniform(.55, .95), .45, 6, R.uniform(-.5, .5))
        rib = np.tile([0, 1, 0], len(V) // 3)[:, None] * .25
        p.put((V, T), tones[i % 4] * R.uniform(.9, 1.1) * (1 + rib))


def nest_cloud(p, R):
    # Puffs joined in one soft cloud.
    k = Creature('cloud')
    n = 8
    for i in range(n):
        a = i / n * 2 * np.pi + .2
        q = (.108, .084, .098, .080)[i % 4]
        k.ball((np.sin(a) * .305, .052, np.cos(a) * .305), (q, q * .85, q), None, .035)
        b = a + np.pi / n
        k.ball((np.sin(b) * .335, .030, np.cos(b) * .335), (.066, .060, .066), None, .03)
    k.ball((0, .015, 0), (.27, .05, .27), None, .04)
    k.cone((0, -.30, 0), (0, -.301, 0), .301, .30, None, .012, op=CUT)
    k.bone('root', None, (0, 0, 0))
    k.mesh(.016, 760, smooth_weights=0)
    V, T = k.V, k.T
    p.put((V, T), mix(np.tile(rgb('#93a4ea'), (len(V), 1)), rgb('#ffffff'), smooth(-.01, .105, V[:, 1])))
    # A ring of gold holds the clouds; three curls rise from it.
    a = np.linspace(0, 2 * np.pi, 25)
    ring = np.stack([np.sin(a) * .268, .122 + .008 * np.sin(a * 3), np.cos(a) * .262], 1)
    p.put(pipe(ring, .017, 5, False), '#f4b93c')
    for i in range(3):
        b = i / 3 * 2 * np.pi + .52
        o, s = np.array([np.sin(b), 0, np.cos(b)]), np.array([np.cos(b), 0, -np.sin(b)])
        k = np.linspace(0, 1, 11)
        w = -.6 + k * 4.9
        q = .062 * (1 - k * .72)
        line = o * .392 + s[None] * (q * np.cos(w) - .012)[:, None] + np.array([0, 1, 0]) * (.088 + q * np.sin(w))[:, None] + o * (k * .012)[:, None]
        p.put(pipe(line, np.linspace(.014, .009, 11), 4), '#ffcb52')


def nest_lily(p, R):
    # A great round leaf, its rim turned up, a notch at the back.
    a = np.linspace(-np.pi + .10, np.pi - .10, 41)
    r = np.array([0, .10, .19, .26, .325, .372, .395])
    h = np.array([.014, .016, .022, .040, .078, .128, .158])
    w = np.array([0, 0, .1, .25, .5, .9, 1.1])
    rr = r[:, None] * (1 + .035 * w[:, None] * np.sin(a * 5 + .6))
    P = np.stack([rr * np.sin(a), h[:, None] + .016 * w[:, None] * np.sin(a * 7), rr * np.cos(a)], -1)
    V, T = grid(P)
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    T = T[:, ::-1] if f[:, 1].sum() < 0 else T
    vein = np.tile((np.arange(41) % 4 == 0) * 1.0, 7)
    C = mix(np.tile(rgb('#3f9a56'), (len(V), 1)), rgb('#a5dc83'), np.clip(vein * .55 + np.repeat(smooth(.30, .395, r), 41) * .45, 0, 1))
    C = mix(C, rgb('#d88a9b'), np.repeat((r > .39) * .55, 41))
    p.put((V, T), C)
    # A lotus at its side, a bud at the other.
    for at, q, rings in (((.300, .110, .255), 1.0, ((7, .30, .085), (6, .75, .075), (4, 1.25, .055))), ((-.335, .115, .180), .62, ((5, .75, .085), (4, 1.3, .08)))):
        o = np.array(at)
        for j, (n, open_, long) in enumerate(rings):
            for i in range(n):
                b = (i + j * .5) / n * 2 * np.pi
                d = np.array([np.sin(b) * np.cos(open_), 0, np.cos(b) * np.cos(open_)])
                V, T = leaf(o + d * .012 * q, d + 1e-6, long * q * 1.10, .036 * q, np.tan(min(open_, 1.25)), -.35 if j == 0 else .25, .5, 4)
                t = np.repeat(np.linspace(0, 1, 4), 3)
                p.put((V, T), mix(np.tile(rgb('#fff0f2'), (len(V), 1)), rgb('#f2789a'), smooth(.25, 1, t)))
        if q == 1:
            p.put(sphere(o + [0, .028, 0], (.020, .016, .020), 5, 7), '#f7c94a')
    # Beads of water.
    for i in range(7):
        b = R.uniform(0, 2 * np.pi)
        q = R.uniform(.010, .017)
        p.put(sphere([np.sin(b) * .312, .085, np.cos(b) * .312], q, 5, 6), '#d8f6ff')


def nue():
    """Night with lightning in it, three claw marks that glow, a coil of the snake at the foot."""
    k = Skin('#2c2352')
    k.wash('#5b4a9c', smooth(.42, .85, k.noise(6)) * .55)
    k.wash('#120d28', smooth(.12, .42, k.s) * .8)
    k.wash('#7a5cc0', smooth(-.12, -.28, k.s + (k.noise(14) - .5) * .06) * .5)
    bolt, light, gold = '#a8e4ff', '#6ab8ff', '#ffd36a'
    rough = (k.noise(60) - .5) * .004
    for turn in (0, 1):
        x, y = k.around(2, turn * np.pi / 2)
        if turn == 0:
            # The face: two burning eyes in the red mask of a monkey.
            k.lay(.104 + .012 * np.cos(np.arctan2(x, y - .055) * 2) - np.hypot(x / 1.2, y - .055) + rough, '#c8372a', .010, '#ff6a4a', .25)
            for s in (-1, 1):
                k.lay(stroke(x * s, y, [(.022, .058), (.055, .074), (.086, .098)], [.003, .017, .002]), '#ffd21c', .008, '#ffd21c', 1.1)
                k.lay(stroke(x * s, y, [(.014, .092), (.052, .112), (.098, .138)], [.004, .012, .002]), '#1a1030', .008, gold, .0)
                k.lay(stroke(x * s, y, [(.012, .012), (.040, .004), (.062, .018)], [.004, .006, .002]), '#1a1030', .006, gold, .0)
            for q in (-1, 0, 1):
                k.lay(stroke(x, y, [(q * .040, .168), (q * .046, .215), (q * .040, .258)], [.001, .0095, .001]), bolt, .008, light, 1.3)
        else:
            for s in (-1, 1):
                k.lay(stroke(x * s, y, [(.020, .235), (.075, .165), (.040, .120), (.098, .035), (.058, .000), (.105, -.085)], [.001, .009, .010, .010, .008, .001]) + rough, bolt, .009, light, 1.3)
                k.lay(stroke(x * s, y, [(.098, .035), (.135, .010), (.128, -.035)], [.007, .006, .001]) + rough, bolt, .008, light, 1.0)
    # The snake that sleeps around it.
    w = -.205 + .020 * np.sin(k.a * 3)
    k.lay(.030 - np.abs(k.s - w), '#2f9a72', .014, '#5af0b0', .18)
    k.lay(.030 - np.abs(((k.a * 8 / np.pi) % 1) - .5) * .13 - np.abs(k.s - w) * 1.3, gold, .006, gold, .5)
    return k


def nest_smoke(p, R):
    """Curls of night smoke, with embers of blue fire."""
    for i in range(26):
        b = i / 26 * 2 * np.pi + R.uniform(-.1, .1)
        r = R.uniform(.24, .34)
        q = R.uniform(.055, .095)
        p.put(sphere([np.sin(b) * r, q * .62, np.cos(b) * r], (q, q * .72, q), 8, 10), ('#4a3d78', '#6a5aa0', '#3a2f62', '#8a7cc0')[i % 4])
    for i in range(12):
        b = R.uniform(0, 2 * np.pi)
        q = R.uniform(.010, .018)
        p.put(sphere([np.sin(b) * .325, R.uniform(.08, .13), np.cos(b) * .325], q, 5, 6), '#9fe0ff')


def azure():
    """Waves that roll up all around, clouds of gold between them, and on the front the jewel of the gate keeper."""
    k = Skin('#2a55c4')
    k.wash('#5c93f0', smooth(.42, .85, k.noise(6)) * .5)
    k.wash('#143080', smooth(.0, -.34, k.s) * .75)
    deep, wave, foam, gold, line = '#143080', '#3f98ee', '#def6ff', '#ffc53d', '#a8640e'
    def roll(times, at, c, r, w, hand):
        x, y = k.around(times, at)
        d = np.maximum(spiral(x, y, c, r, 1.6, 1.2 if hand > 0 else np.pi - 1.2, w, hand),
                       stroke(x, y, [(c[0] + hand * r * .55, c[1] - r * .80), (c[0] + hand * r * .1, c[1] - r * 1.22), (c[0] - hand * r * .8, c[1] - r * 1.35)], [w * .3, w * 1.1, w * .2]))
        k.lay(d + .006, deep, .004)
        k.lay(d, wave, .012, '#48b8ff', .35)
        k.wash(foam, smooth(w * .45, w * .95, d) * .75)
    roll(4, 0, (0, -.150), .078, .0155, 1)
    roll(4, np.pi / 4, (0, -.045), .080, .0155, -1)
    # Flames of gold that open around the jewel, front and back.
    x, y = k.around(2)
    for s in (-1, 1):
        for a, b, c, w in (((.026, .075), (.040, .145), (.030, .215), .019), ((.050, .070), (.082, .125), (.092, .190), .020), ((.072, .055), (.118, .085), (.146, .135), .017)):
            d = stroke(x * s, y, [a, b, c], [w * .75, w, .001])
            k.lay(d + .005, line, .005)
            k.lay(d, gold, .011, '#ffb62e', .5)
    k.lay(disc(x, y, (0, .062), .034), gold, .010, '#ffb62e', .5)
    k.lay(disc(x, y, (0, .062), .024), '#e8322a', .013, '#ff4a3a', .8)
    k.wash('#ffd0c0', disc(x, y, (-.008, .071), .006) > 0)
    # Small rolls of cloud on the sides, and a crown of waves on the tip.
    x, y = k.around(2, np.pi / 2)
    for s in (-1, 1):
        d = spiral(x * s, y, (.045, .110), .048, 1.4, 0, .0085, 1)
        k.lay(d + .004, line, .004)
        k.lay(d, gold, .009, '#ffb62e', .6)
    k.lay((k.s - TALL * .60 + .06 + .018 * np.cos(k.a * 8)) * .75, foam, .008, '#48b8ff', .5)
    return k


def nest_waves(p, R):
    """A ring of small waves, and their foam."""
    for i in range(13):
        b = i / 13 * 2 * np.pi
        out, side = np.array([np.sin(b), 0, np.cos(b)]), np.array([np.cos(b), 0, -np.sin(b)])
        q = (1, .78)[i % 2]
        a = np.linspace(0, 2.5 * np.pi, 15)
        r = .062 * q * np.exp(-a * .16)
        o = out * .285 + [0, .095 * q, 0]
        line = o + side * (np.cos(a) * r)[:, None] + np.array([0, 1, 0]) * (np.sin(a) * r)[:, None] + out * (a * .004)[:, None]
        line = np.concatenate([[o + side * .062 * q - side * .10 + [0, -.10 * q, 0], o + side * .062 * q + [0, -.07 * q, 0]], line])
        t = np.linspace(0, 1, len(line))
        V, T = pipe(line, .030 * q * (1 - .55 * t), 7)
        near = np.argmin(np.linalg.norm(V[:, None] - line[None], axis=2), axis=1) / (len(line) - 1)
        p.put((V, T), mix(np.tile(rgb(('#1f4fc0', '#2c78e4')[i % 2]), (len(V), 1)), rgb('#e0f8ff'), smooth(.25, 1, near)))
    for i in range(16):
        b = R.uniform(0, 2 * np.pi)
        q = R.uniform(.012, .022)
        p.put(sphere([np.sin(b) * .335, q + R.uniform(0, .05), np.cos(b) * .335], q, 5, 7), '#e8faff')


EGGS = {'lion_azure': (azure, nest_waves), 'nue_abyss': (nue, nest_smoke), 'fox_celestial': (fox, nest_straw), 'lion_snow': (lion, nest_ice), 'tiger_royal': (tiger, nest_bamboo), 'dragon_sky': (dragon, nest_cloud), 'koi_sky': (koi, nest_lily)}


def rework(path, fn):
    """Opens a finished file, changes its description, closes it."""
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j, rest = json.loads(b[20:20 + n]), b[20 + n:]
    fn(j)
    t = json.dumps(j, separators=(',', ':')).encode()
    t += b' ' * (-len(t) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 20 + len(t) + len(rest)) + struct.pack('<I4s', len(t), b'JSON') + t + rest)
    return len(t) + len(rest) + 20


def egg(name, out):
    paint, nest = EGGS[name]
    c = Creature('egg_' + name)
    c.bone('root', None, (0, 0, 0))
    c.bone('egg', 'root', (0, LOW, 0))
    c.bone('heart', 'egg', (0, LOW + TALL * .5, 0))  # nothing hangs on these two: places for sparks and for the hatching
    c.bone('tip', 'egg', (0, LOW + TALL, 0))
    (c.V, c.T), c.N, c.uv = shell()
    c.skin = np.tile([0.0, 1.0, 0.0, 0.0], (len(c.V), 1))
    k = paint()
    # Shade near the nest, a soft light on the crown.
    k.col = k.col * (1 - .42 * smooth(.17, .06, k.y))[..., None] * np.array([1, 1, 1])
    # From heights to the relief: across is du, up is ds.
    wide = 2 * np.pi * np.maximum(k.r, .03) / PIC
    tall = np.abs(np.gradient(k.s, axis=0)) + 1e-6
    dx = (np.roll(k.high, -1, 1) - np.roll(k.high, 1, 1)) / 2 / wide
    dy = -np.gradient(k.high, axis=0) / tall
    fade = smooth(.0, .06, np.minimum(k.t, 1 - k.t))
    c.images = dict(color=k.col, normal=unit(np.stack([-dx * fade, -dy * fade, np.ones_like(dx)], -1)) * .5 + .5, glow=k.lit)
    p = Pile()
    nest(p, np.random.default_rng(7))
    V, T, C = p.done()
    V = V * ((.95, 1, .95) if nest is nest_lily else (.88, 1.12, .88))
    V[:, 1] = np.maximum(V[:, 1], .004)
    c.add('nest', V, T, 'nest', bones='root', color=shade(V, C))
    print(name, len(c.T), '+', len(T), 'triangles, box', np.minimum(V.min(0), c.V.min(0)).round(2), np.maximum(V.max(0), c.V.max(0)).round(2))
    path = f'{out}/egg_{name}.glb'
    c.save(path, {'body': dict(roughness=.38), 'nest': dict(roughness=.35 if nest is nest_ice else .75, double=True)})

    def rename(j):
        for q in (j['nodes'], j['meshes'], j['materials']):
            for e in q:
                if e.get('name') == 'body':
                    e['name'] = 'egg'
        j['materials'][0]['emissiveFactor'] = [.45] * 3  # the game makes it beat: emissiveIntensity from 1 to 3
    print(rework(path, rename) // 1024, 'KB')


# --- the stable -------------------------------------------------------------------------------------------------------

def stable(out):
    R = np.random.default_rng(5)
    p, g = Pile(), Pile()
    RED, WOOD, DARK, BLACK, TILE, STRAW = (rgb(h) for h in ('#c8402a', '#b07a45', '#7a4a28', '#2c2427', '#4a5a74', '#e2bd62'))
    some = lambda c, k=.08: c * (1 + R.uniform(-k, k))
    X, Z, H = 1.02, .84, 1.42
    # Stone feet, posts, beams.
    for x in (-X, X):
        for z in (-Z, Z):
            p.put(box((x - .125, 0, z - .125), (x + .125, .10, z + .125), .03), some(rgb('#9a9ca3')))
            p.put(pipe([(x, .08, z), (x, .24, z)], [.082, .082], 8), BLACK)
            p.put(pipe([(x, .22, z), (x, H, z)], [.070, .066], 8), RED)
            p.put(pipe([(x, H - .12, z), (x, H - .07, z)], [.080, .080], 8), rgb('#e9b13f'))
    for z in (-Z, Z):
        p.put(box((-X - .24, H - .03, z - .065), (X + .24, H + .11, z + .065), .02), RED)
        for x in (-X - .24, X + .24):
            p.put(box((x - .018, H - .04, z - .072), (x + .018, H + .12, z + .072), 0), rgb('#e9b13f'))
    p.put(box((-X, H - .26, Z - .035), (X, H - .17, Z + .035), 0), some(RED, .04))
    for x in (-X, X):
        p.put(box((x - .055, H + .02, -Z), (x + .055, H + .12, Z), 0), some(RED, .04))
        # Gable: a short post and a board of the triangle.
        p.put(box((x - .045, H + .1, -.05), (x + .045, 1.93, .05), 0), RED)
        for s in (-1, 1):
            V = np.array([(x, H + .12, 0), (x, H + .12, s * .80), (x, 1.90, 0)])
            p.put((V, np.array([(0, 1, 2)])), some(rgb('#f3e6cc'), .03))
    # Back wall of boards up to the waist, lattice above; low rails at the sides.
    n = 9
    for i in range(n):
        a, b = -X + .06 + (2 * X - .12) * i / n, -X + .06 + (2 * X - .12) * (i + 1) / n
        p.put(box((a + .006, .10, -Z - .02), (b - .006, .78, -Z + .025), 0), some(WOOD, .12))
    p.put(box((-X, .76, -Z - .04), (X, .84, -Z + .045), .014), DARK)
    for i in range(1, 8):
        x = -X + 2 * X * i / 8
        p.put(box((x - .016, .82, -Z - .014), (x + .016, H, -Z + .014), 0), some(DARK))
    p.put(box((-X, 1.10, -Z - .02), (X, 1.135, -Z + .02), 0), DARK)
    for x in (-X, X):
        for y in (.36, .66):
            p.put(box((x - .028, y, -Z), (x + .028, y + .075, Z), 0), some(WOOD))
    # Roof: two slopes that sweep up at the eaves and at the four corners, with rows of round tiles.
    cols, rows, half, eave = 13, 5, 1.30, 1.20
    def slope(u, v):
        """u across (-1..1), v from the ridge (0) to the eave (1)."""
        z = v * eave
        y = 2.07 - .84 * v + .30 * v ** 2.4 + .10 * np.abs(u) ** 3.2 * (.35 + .65 * v ** 2)
        return u * half * (1 + .02 * v), y, z
    m = cols * 3 + 1
    u = (np.arange(m) // 3 + np.array([0, .30, .70])[np.arange(m) % 3]) / cols * 2 - 1
    wave = np.array([0, .95, .95])[np.arange(m) % 3] * .044
    for s in (-1, 1):
        P, C = [], []
        for r in range(rows):
            for v, lift in ((r / rows, .0), ((r + 1) / rows + .012, .026)):
                x, y, z = slope(u, v)
                P.append(np.stack([x, y + wave + lift, s * z * np.ones(m)], -1))
                C.append(np.where((np.arange(m) % 3 == 0)[:, None], TILE * .55, TILE * (1.18 if lift else .86)) * (1 + .06 * np.sin(np.arange(m) // 3 * 2.4 + r * 1.7))[:, None])
        V, T = grid(np.array(P))
        f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        p.put((V, T[:, ::-1] if f[:, 1].sum() < 0 else T), np.concatenate(C))
        # Underside: light boards, and the round ends of the tiles along the eave.
        uu, vv = np.meshgrid(np.linspace(-1, 1, 7), np.linspace(0, 1, 4))
        x, y, z = slope(uu * .985, vv * .985)
        V, T = grid(np.stack([x, y - .035, s * z], -1))
        f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        p.put((V, T[:, ::-1] if f[:, 1].sum() > 0 else T), rgb('#8a5a34') * .8)
        for i in range(cols):
            x, y, z = slope((i + .5) / cols * 2 - 1, 1.012)
            o = np.array([x, y + .034, s * (z + .002)])
            a = np.linspace(0, 2 * np.pi, 8)[:-1]
            V = np.concatenate([[o + [0, 0, s * .014]], o + np.stack([np.cos(a) * .046, np.sin(a) * .046, 0 * a], 1)])
            T = np.array([(0, 1 + k, 1 + (k + 1) % 7) for k in range(7)])
            p.put((V, T if s > 0 else T[:, ::-1]), np.concatenate([[rgb('#e9b13f')], np.tile(TILE * .8, (7, 1))]))
        x, y, z = slope(u[::3], 1.0)
        edge = np.stack([x, y - .012, s * z * np.ones(len(x))], 1)
        p.put(pipe(edge, .030, 4), RED * .92)
        # Barge boards on the gables.
        for e in (-1, 1):
            v = np.linspace(0, 1, 7)
            x, y, z = slope(np.full(7, float(e)), v)
            line = np.stack([x + e * .012, y + .004, s * z], 1)
            P = np.stack([line + [0, .05, 0], line + [e * .022, .02, 0], line + [e * .022, -.07, 0], line + [0, -.09, 0]], 1)
            V, T = grid(P)
            f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
            p.put((V, T[:, ::-1] if f[:, 0].sum() * e < 0 else T), RED)
    # Ridge, with turned-up ends of gold.
    x = np.linspace(-1, 1, 9)
    ridge = np.stack([x * 1.33, 2.12 + .10 * np.abs(x) ** 3.2, 0 * x], 1)
    p.put(pipe(ridge, .072, 7), TILE * .72)
    p.put(pipe(ridge + [0, .062, 0], .030, 6), TILE * 1.1)
    for s in (-1, 1):
        o = ridge[-1 if s > 0 else 0]
        p.put(pipe(curve([o + [-s * .02, .03, 0], o + [s * .06, .07, 0], o + [s * .075, .15, 0], o + [s * .02, .185, 0]], 7), [.046, .044, .034, .026, .018, .010, .003], 6), rgb('#e9b13f'))
    # Hay on the floor: a soft heap with blades standing out.
    gx, gz = np.meshgrid(np.linspace(-.93, .93, 12), np.linspace(-.76, .80, 10))
    q = np.stack([gx, 0 * gx, gz], -1).reshape(-1, 3)
    edge = np.clip(1 - np.maximum(np.abs(gx) / .97, np.abs(gz - .02) / .82) ** 6, 0, 1)
    hh = edge * (.05 + .16 * noise(q, 3.1).reshape(gx.shape) + .05 * noise(q, 8.0).reshape(gx.shape) + .10 * smooth(.2, -.7, gz))
    V, T = grid(np.stack([gx + .04 * np.sin(gz * 9), hh, gz + .04 * np.sin(gx * 8)], -1))
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    p.put((V, T[:, ::-1] if f[:, 1].sum() < 0 else T), mix(np.tile(rgb('#cf9d3a'), (len(V), 1)), rgb('#ffdf7c'), smooth(.03, .24, V[:, 1])) * (.86 + .24 * noise(V, 14))[:, None])
    for i in range(260):
        x, z = R.uniform(-.88, .88), R.uniform(-.70, .84)
        k = np.argmin((gx - x) ** 2 + (gz - z) ** 2)
        o = np.array([x, hh.ravel()[k] - .02, z])
        a = R.uniform(0, 2 * np.pi)
        d = unit([np.cos(a), R.uniform(.08, .55), np.sin(a)]) * R.uniform(.13, .26)
        w = unit(np.cross(d, [.2, 1, .1])) * .013
        p.put((np.array([o - w, o + w, o + d]), np.array([(0, 1, 2)])), np.array([.72, .72, 1.05])[:, None] * rgb(['#f7d777', '#e3b048', '#ffe9a6'][i % 3]))
    # Trough: a hollow log box on two feet, with greens and an apple or two.
    ox, oz = .52, .56
    for a, b, c in (((-.32, .10, -.13), (.32, .34, -.09), 0), ((-.32, .10, .09), (.32, .34, .13), 0), ((-.32, .10, -.13), (-.27, .34, .13), .02), ((.27, .10, -.13), (.32, .34, .13), .02), ((-.30, .10, -.11), (.30, .15, .11), 0),
                    ((-.25, .0, -.15), (-.18, .12, .15), 0), ((.18, .0, -.15), (.25, .12, .15), 0)):
        p.put(box(np.array(a) + [ox, 0, oz], np.array(b) + [ox, c, oz], 0), some(WOOD * (.95 if a[1] else .7)))
    V, T = grid(np.stack([*(lambda a, b: (a + ox, .29 + .05 * np.sin(a * 23) * np.cos(b * 31), b + oz))(*np.meshgrid(np.linspace(-.275, .275, 7), np.linspace(-.095, .095, 3)))], -1))
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    p.put((V, T[:, ::-1] if f[:, 1].sum() < 0 else T), rgb('#7fb548'))
    for dx, dz, c in ((-.14, .02, '#d8322a'), (-.05, -.03, '#e8b53a'), (.10, .02, '#d8322a')):
        p.put(sphere([ox + dx, .345, oz + dz], .045, 5, 7), c)
    # The rope of rice straw on the front beam, thick in the middle, twisted, with folded papers.
    t = np.linspace(-1, 1, 21)
    y0, z0 = H - .235, Z + .085
    mid = np.stack([t * .80, y0 + .055 - .105 * (1 - t ** 2), z0 * np.ones(21)], 1)
    fat = .020 + .034 * (1 - t ** 2)
    for k in range(2):
        w = t * 17 + k * np.pi
        p.put(pipe(mid + np.stack([0 * w, np.cos(w), np.sin(w)], 1) * fat[:, None] * .55, fat * .72, 4), rgb('#e8cf8a') if k else rgb('#cfae5e'))
    for i in (-.52, -.18, .18, .52):
        o = np.array([i * 1.0, y0 + .055 - .105 * (1 - (i / .8) ** 2) - .035, z0 + .012])
        for k in range(4):
            a = o + [(k % 2) * .042 - .02, -k * .058, .004 * k]
            V = np.array([a + [0, 0, 0], a + [.062, -.014, 0], a + [.062, -.078, 0], a + [0, -.064, 0]])
            p.put((V, np.array([(0, 2, 1), (0, 3, 2)])), rgb('#ffffff') * (1 if k % 2 == 0 else .88))
    # A paper lantern under the eave: the paper glows.
    o = np.array([-X + .30, H - .33, Z + .16])
    o = np.array([-.93, 1.02, Z + .22])
    p.put(pipe([o + [0, .40, -.22], o + [0, .42, -.02], o + [0, .36, 0]], .013, 5), BLACK)
    p.put(pipe([o + [0, .37, 0], o + [0, .165, 0]], .006, 4), BLACK)
    h = np.linspace(-1, 1, 10)
    prof = np.stack([.128 * np.sqrt(np.maximum(0, 1 - (h * .86) ** 2)) * (1 + .035 * (np.arange(10) % 2)), h * .150], 1)
    V, T = lathe(prof, 12)
    V, T = V + o, T
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (f * (V[T].mean(1) - o)).sum() < 0:
        T = T[:, ::-1]
    g.put((V, T), mix(np.tile(rgb('#ff9a3c'), (len(V), 1)), rgb('#ffe9b0'), smooth(1.1, .1, np.abs(V[:, 1] - o[1]) / .15)))
    for s in (-1, 1):
        p.put(pipe([o + [0, s * .142, 0], o + [0, s * .172, 0]], .070, 10), BLACK)
    p.put(sphere(o + [0, -.195, 0], .020, 5, 7), rgb('#e9b13f'))
    p.put(pipe([o + [0, -.20, 0], o + [0, -.235, 0], o + [0, -.32, 0]], [.008, .022, .026], 6), RED)

    c = Creature('stable')
    c.bone('root', None, (0, 0, 0))
    V, T, C = p.done()
    # The roof keeps the light off what is under it.
    N = _vertex_normals(V, T)
    inside = smooth(1.25, .55, np.maximum(np.abs(V[:, 0]) / 1.05, np.abs(V[:, 2]) / .9)) * (V[:, 1] < 1.9)
    C = C * (1 - .22 * inside)[:, None] * (.80 + .20 * smooth(0, .35, V[:, 1]))[:, None]
    C = C * (1 + .035 * np.sin(V[:, 1] * 70 + V[:, 0] * 9))[:, None]
    write(f'{out}/stable.glb', [('stable', V, T, N, C, 'stable'), ('lantern', *g.done()[:2], None, g.done()[2], 'lantern')],
          {'stable': dict(roughness=.8, double=True), 'lantern': dict(roughness=.9, glow='#ff9d45')})


def write(path, parts, materials):
    """A file without bones: things that stand still."""
    g = Glb()
    for k, m in materials.items():
        r = dict(name=k, pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=0, roughnessFactor=m['roughness']))
        if m.get('double'):
            r['doubleSided'] = True
        if m.get('glow'):
            r['emissiveFactor'] = _linear(rgb(m['glow']))
        g.json['materials'].append(r)
    total, lo, hi = 0, np.full(3, 9.0), np.full(3, -9.0)
    for name, V, T, N, C, material in parts:
        N = _vertex_normals(V, T) if N is None else N
        c = np.where(C <= .04045, C / 12.92, ((np.clip(C, 0, 1) + .055) / 1.055) ** 2.4)
        c = np.concatenate([np.clip(c, 0, 1), np.ones((len(V), 1))], 1)
        a = dict(POSITION=g.data(V.astype(np.float32), 'VEC3', 34962), NORMAL=g.data(N.astype(np.float32), 'VEC3', 34962), COLOR_0=g.data((c * 65535).astype(np.uint16), 'VEC4', 34962, True))
        i = g.data(T.astype(np.uint16).ravel(), 'SCALAR', 34963)
        g.json['meshes'].append(dict(name=name, primitives=[dict(attributes=a, indices=i, material=list(materials).index(material))]))
        g.json['scenes'][0]['nodes'].append(g.node(name=name, mesh=len(g.json['meshes']) - 1))
        total += len(T)
        lo, hi = np.minimum(lo, V.min(0)), np.maximum(hi, V.max(0))
    for k in ('images', 'textures', 'samplers'):
        if not g.json[k] or k == 'samplers':
            del g.json[k]
    print(f'{path}: {g.write(path) // 1024} KB, {total} triangles, box {lo.round(2)} {hi.round(2)}')


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'out'
    which = [a for a in sys.argv[2:] if a != 'fast'] or [*EGGS, 'stable']
    for n in which:
        stable(out) if n == 'stable' else egg(n, out)

"""Pieces that many decorations share: sprays of leaves, blossoms, mounds of moss, snow, roofs, paper lanterns, ropes, bamboo."""
from kit import *
from props import OAK, OAK_DARK, CEDAR, PLUM, nail, rope, leaf
from land import GRASS, GRASS_DARK, GRASS_LIGHT, boulder, lay, tufts, small_lantern

RED, RED_DARK, INK, IVORY, GOLD, COPPER = '#c8402f', '#93271f', '#2f2a2e', '#f3ead4', '#e6bb5c', '#7fa892'


def spray(m, at, to, length, width, colour, dark, seed=0, bend=.2, jitter=.18):
    """Many narrow leaves at once: from `at` along `to`, folded, with two faces."""
    rng = np.random.default_rng(seed)
    at, d = np.atleast_2d(np.asarray(at, float)), unit(np.atleast_2d(np.asarray(to, float)))
    n = len(at)
    l = length * rng.uniform(.75, 1.2, n)[:, None]
    side = unit(np.cross(d, [0, 1, 0]) + 1e-5)
    up = np.cross(side, d)
    mid = at + d * l * .45 + up * l * .05
    tip = at + d * l - np.array([0, 1, 0]) * l * bend
    w = side * width * np.asarray(rng.uniform(.8, 1.15, n))[:, None]
    V = np.stack([at, mid + w - up * width * .3, tip, mid - w - up * width * .3], 1).reshape(-1, 3)
    k = np.arange(n)[:, None] * 4
    T = np.concatenate([k + [0, 1, 2], k + [0, 2, 3]])
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    flip = f[:, 1] < 0
    T[flip] = T[flip][:, ::-1]
    c, k0 = tone(colour), tone(dark)
    t = np.clip(rng.uniform(.35, 1, n)[:, None] + np.array([-.35, 0, .12, 0]), 0, 1).ravel()
    C = mix(np.broadcast_to(k0, V.shape), np.broadcast_to(c, V.shape), t) * (1 + rng.uniform(-jitter, jitter, n).repeat(4))[:, None]
    N = unit(np.repeat(up + [0, .5, 0], 4, 0))
    m.bits.append(dict(V=np.concatenate([V, V]), T=np.concatenate([T, T[:, ::-1] + len(V)]), N=np.concatenate([N, N]), C=np.concatenate([C, C * .86]), material='leaf', glow=None, ao=.4))


def blossom(m, at, face, r, petals='#ffd0dc', deep='#e8829f', heart='#f2c14e', count=5, cup=.3, seed=0, notch=.0, stamens=True, material='leaf', layers=1):
    """A real flower: petals with a rounded edge around a heart, looking towards `face`."""
    face = unit(np.asarray(face, float))
    a = unit(np.cross(face, [0.02, 1, .03]) + 1e-6)
    b = np.cross(face, a)
    P, D, T = [], [], []
    wide = PI / count * 2.15
    for q in range(layers):
        k = 1 - q * .32
        for i in range(count):
            g = i * TAU / count + seed * .7 + q * PI / count
            i0 = len(P)
            for s, u, h in ((0, .10, 0), (-.42, .55, .4), (-.30, .92, .9), (0, 1 - notch, 1), (.30, .92, .9), (.42, .55, .4)):
                P.append([np.cos(g + s * wide) * u * k, np.sin(g + s * wide) * u * k, h * cup * k + q * .12 + (.05 if s else 0)]); D.append(u)
            T += [[i0, i0 + j + 1, i0 + j] for j in range(1, 5)]
    P, D, T = np.array(P) * r, np.array(D), np.array(T)
    V = np.asarray(at, float) + P[:, :1] * a + P[:, 1:2] * b + P[:, 2:] * face
    f = np.cross(V[T[0, 1]] - V[T[0, 0]], V[T[0, 2]] - V[T[0, 0]])
    T = T if f @ face > 0 else T[:, ::-1]
    C = mix(np.broadcast_to(tone(deep), V.shape), np.broadcast_to(tone(petals), V.shape), smooth(.05, .75, D))
    N = unit(face + unit(V - np.asarray(at)) * .35 + [0, .15, 0])
    m.bits.append(dict(V=np.concatenate([V, V]), T=np.concatenate([T, T[:, ::-1] + len(V)]), N=np.concatenate([N, N]), C=np.concatenate([C, C * .84]), material=material, glow=None, ao=.25))
    m.put(ico(0), heart, 'leaf', at=np.asarray(at) + face * r * .10, size=r * .17, crease=180, ao=0, edge=0)
    if stamens:
        for i in range(count):
            g = (i + .5) * TAU / count + seed * .7
            m.put(ico(0), heart, 'leaf', at=np.asarray(at) + (a * np.cos(g) + b * np.sin(g)) * r * .30 + face * r * .22, size=r * .065, crease=180, ao=0, edge=0)


def mound(m, rx, rz, h, seed=0, green='#7fae4d', dark='#4d7f3c', y=0.0, sides=30, stones=0, stone_size=.05):
    """A soft hill of moss, with stones around if wanted."""
    a = np.arange(sides) * TAU / sides
    rng = np.random.default_rng(seed)
    w = 1 + .06 * np.cos(a * 3 + seed) + .04 * np.cos(a * 5 + seed * 2)
    rows = [(1, 0), (.985, h * .30), (.90, h * .60), (.70, h * .86), (.38, h * .98)]
    V = np.concatenate([np.stack([np.cos(a) * rx * w * s, np.full(sides, y + q), np.sin(a) * rz * w * s], 1) for s, q in rows] + [[[0, y + h, 0]]])
    V[:, 1] += (noise(V * 1.0 + seed, 9) - .5) * h * .35 * (V[:, 1] > y + h * .2)
    T = []
    for i in range(len(rows) - 1):
        for j in range(sides):
            k = (j + 1) % sides
            T += [[i * sides + j, (i + 1) * sides + j, (i + 1) * sides + k], [i * sides + j, (i + 1) * sides + k, i * sides + k]]
    n = (len(rows) - 1) * sides
    T += [[n + j, len(V) - 1, n + (j + 1) % sides] for j in range(sides)]
    paint = lambda P, N: mix(np.broadcast_to(tone(dark), P.shape), np.broadcast_to(tone(green), P.shape), np.clip(noise(P + seed, 14) * .7 + (P[:, 1] - y) / max(h, 1e-6) * .5, 0, 1)) * (.93 + .14 * noise(P, 40))[:, None]
    m.put((V, np.array(T)), paint, 'leaf', crease=180, edge=0)
    for i in range(stones):
        b = i * TAU / stones + rng.uniform(-.06, .06); s = stone_size * rng.uniform(.8, 1.25)
        k = np.interp(b % TAU, a, w)
        m.put(rock((s * 1.2, s * .85, s), i + seed * 7, 1), stone('#b4b4ae', moss=.25, seed=i), 'stone', at=(np.cos(b) * rx * k, y + s * .25, np.sin(b) * rz * k), turn=(0, -np.degrees(b) + 90, 0), crease=35)


def snow(m, at, r, h, seed=0, squash=1.0, detail=2):
    """A pillow of snow."""
    V, T = ico(detail)
    V = V.copy()
    V[:, 1] = np.where(V[:, 1] > 0, V[:, 1], V[:, 1] * .22)
    V *= (1 + (noise(V * 1.0 + seed, 1.8) - .5) * .30)[:, None]
    m.put((V, T), fade('#f6f9ff', '#c3d2e6', a=.0, b=.6, vary=.02), 'matte', at=at, size=(r, h, r * squash), crease=180, ao=.5, edge=0)


def cane(m, x, z, h, r=.03, seed=0, lean=(0, 0), step=.24, colour='#8fae4e', dark='#5f8a3e', cut=None, base=0.0):
    """A bamboo culm with its nodes. `cut`: the top is sliced at an angle and shows its pale inside."""
    rng = np.random.default_rng(seed)
    since = m.count
    ys = [base]
    y = base + step * rng.uniform(.5, .9)
    while y < h - step * .35:
        ys.append(y); y += step * rng.uniform(.88, 1.12)
    prof = [[r, base]]
    for y in ys[1:]:
        prof += [[r * .985, y - .013], [r * 1.16, y - .004], [r * 1.02, y + .004], [r * 1.10, y + .010], [r * .985, y + .020]]
    prof += [[r * .97, h]]
    if cut is None:
        prof += [[r * .5, h + .004], [0, h + .004]]
    V, T = lathe(prof, 12, flat=True)
    if cut is not None:
        V2, T2 = lathe([[r * .97, h], [r * .80, h + .001], [r * .78, h - r * 1.4], [0, h - r * 1.4]], 12, flat=True)
        for q in (V, V2):
            top = q[:, 1] > h - r * 1.6
            q[top, 1] += q[top, 0] * np.tan(np.radians(cut))
    node = np.array(ys)
    def paint(P, N):
        d = np.abs(P[:, 1:2] - node[None]).min(1)
        c = mix(np.broadcast_to(tone(dark), P.shape), np.broadcast_to(tone(colour), P.shape), np.clip(P[:, 1] / max(h, 1e-6) * .5 + noise(P * [1, .3, 1] + seed, 8) * .7, 0, 1))
        return mix(c, np.broadcast_to(tone('#dfe0b4'), P.shape), smooth(.022, .004, d) * .7)
    m.put((V, T), paint, 'satin', crease=50)
    if cut is not None:
        m.put((V2, T2), fade('#efe2b0', '#a08c56', a=0, b=.8), 'matte', crease=50)
    m.group(at=(x, 0, z), turn=(lean[0], seed * 50, lean[1]), since=since)
    return ys


def paper_lantern(m, at, r, h, paper='#ffe2ad', glow='#c98a42', material='matte', ribs=7, cap=INK, seal=None, tassel=RED, squash=1.0, sides=20):
    """A chochin: ribs of bamboo under lit paper, black rims, a tassel."""
    x, y, z = at
    prof = []
    for i in range(ribs * 2 + 1):
        t = i / (ribs * 2)
        b = np.sin(PI * (.10 + .80 * t)) ** .62
        prof.append([r * b * (1.0 if i % 2 else .955), h * (t - .5)])
    p = tone(paper)
    paint = lambda P, N: p * (.90 + .16 * smooth(-.5, .1, P[:, 1] / h) + .05 * noise(P, 20 / r * .1))[:, None] * (1 - .16 * smooth(.985, .955, np.hypot(P[:, 0], P[:, 2]) / (r * np.sin(PI * (.10 + .80 * np.clip(P[:, 1] / h + .5, 0, 1))) ** .62 + 1e-9)))[:, None]
    m.put(lathe(prof, sides, flat=True), paint, material, at=at, crease=70, glow=glow, ao=.25, edge=0)
    q = r * np.sin(PI * .10) ** .62
    for s in (-1, 1):
        ring_ = [[q * 1.10, -.012 * h / .2], [q * 1.16, 0], [q * 1.10, .014 * h / .2], [q * .5, .02 * h / .2], [0, .02 * h / .2]]
        m.put(lathe(ring_, 14, flat=True), cap, 'lacquer', at=(x, y + s * h * .5, z), turn=(0 if s > 0 else 180, 0, 0), crease=50)
    if seal:
        for g in (0, PI):
            a = np.linspace(0, TAU, 24, endpoint=False)
            m.put(ring(r * .30, r * .035, 18, 5), seal, 'matte', at=(x + np.sin(g) * r * 1.0, y, z + np.cos(g) * r * 1.0), turn=(90, 0, 0) if g == 0 else (90, 180, 0), crease=180, ao=0)
            for k in range(5):
                b = k * TAU / 5
                m.put(ball((r * .075, r * .11, r * .02), 1), seal, 'matte', at=(x + np.sin(b) * r * .13, y + np.cos(b) * r * .13, z + np.cos(g) * r * 1.005), turn=(0, 0, -np.degrees(b)), crease=180, ao=0)
    if tassel:
        m.put(ball(r * .09, 1), GOLD, 'gold', at=(x, y - h * .5 - r * .16, z), crease=180)
        m.put(lathe([[r * .10, 0], [r * .085, r * .28], [r * .03, r * .42], [0, r * .43]], 8), fade(tassel, RED_DARK), 'cloth', at=(x, y - h * .5 - r * .62, z), crease=180)


def shide(m, at, h=.09, turn=0, colour='#fbf8ee'):
    """The folded paper that hangs from a sacred rope."""
    w = h * .30
    since = m.count
    for i in range(3):
        o = [[-w, 0], [w * .8, 0], [w, -h * .42], [-w * .8, -h * .42]]
        m.put(plate(o, .004), colour, 'matte', at=((i - 1) * w * .55, -i * h * .30, (i % 2) * .005), crease=30, ao=.3, edge=0)
    m.group(at=at, turn=(0, turn, 0), since=since)


def twisted(m, points, radius, strands=3, turns=6, colour='#dcc585', rows=40, sides=5):
    """A rope of straw: strands wound around each other, thinner at the ends when `radius` says so."""
    p = np.asarray(points, float)
    r = np.broadcast_to(np.asarray(radius, float), len(p))
    line = spline(np.column_stack([p, r]), rows)
    c, r = line[:, :3], line[:, 3]
    t = unit(np.gradient(c, axis=0))
    n = unit(np.cross(t, [0.01, .02, 1]))
    b = np.cross(t, n)
    for k in range(strands):
        a = np.linspace(0, turns * TAU, rows) + k * TAU / strands
        q = c + (n * np.cos(a)[:, None] + b * np.sin(a)[:, None]) * (r * .52)[:, None]
        m.put(tube(q, r * .60, sides, rows), wood(colour, grain=.28, seed=k), 'cloth', crease=180)


def branchy(m, start, tips, r0, r1, bark, rows=8, sides=6, sag=.0, seed=0):
    """Branches from one point to many, with a bend each."""
    rng = np.random.default_rng(seed)
    start = np.asarray(start, float)
    for i, e in enumerate(tips):
        e = np.asarray(e, float)
        k = (start + e) / 2 + rng.normal(size=3) * np.linalg.norm(e - start) * .10 + [0, sag, 0]
        m.put(tube([start, k, e], [r0, (r0 + r1) / 2, r1], sides, rows), bark, 'wood', crease=180)


def gable(m, w, d, y, rise, tile='#4f7f78', low='#35605c', thick=.035, tiles=14, rows=5, ends=True, ridge='#2f5450', curve=.25, over=.0):
    """A roof with two slopes along x: rows of round tiles, a ridge with ends."""
    for s in (-1, 1):
        t = np.linspace(0, 1, rows + 1)
        def slope(u, v, s=s):
            z = s * d * v
            yy = y + rise * (1 - v) - curve * rise * np.sin(PI * v) * .5
            return (u - .5) * 2 * w, yy, z
        V, T = sheet(slope, 6, 8, thick)
        f = V[T].mean(1)
        m.put((V, T), wood(low, 0), 'wood', crease=40)
        for i in range(tiles):
            x = (i + .5) / tiles * 2 * w - w
            v = np.linspace(.02, 1.03, 8)
            pts = np.stack([np.full(8, x), y + rise * (1 - v) - curve * rise * np.sin(PI * v) * .5 + thick * .55, s * d * v], 1)
            c = tone(tile) * (1 + .12 * np.sin(i * 2.3 + s))
            m.put(tube(pts, w / tiles * .62, 6, 8), fade(np.clip(c, 0, 1), np.clip(c * .72, 0, 1)), 'glaze', crease=60, ao=.8)
            m.put(ball((w / tiles * .70, w / tiles * .70, .012), 1), ridge, 'glaze', at=(x, pts[-1][1], s * (d * 1.03 + .008)), crease=180)
    m.put(tube([[-w * 1.02, y + rise + thick * .9, 0], [w * 1.02, y + rise + thick * .9, 0]], thick * 1.05, 8, 2), ridge, 'glaze', crease=60)
    if ends:
        for s in (-1, 1):
            m.put(lathe([[thick * 1.3, 0], [thick * 1.5, thick * .5], [thick * 1.2, thick], [0, thick * 1.05]], 12, flat=True), ridge, 'glaze', at=(s * w * 1.01, y + rise + thick * .9, 0), turn=(0, 0, -90 * s), crease=50)

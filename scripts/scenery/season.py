"""The prizes of the season path: picnic, weeping cherry, goldfish stall, mikoshi, red bridge, moon table, snow hut, kotatsu."""
from bits import *
from garden import koi
from festival import fishflag

SNOW = lambda P, N: mix(np.broadcast_to(tone('#c4d6ea'), P.shape), np.broadcast_to(tone('#ffffff'), P.shape), smooth(-.7, .5, N[:, 1])) * (.96 + .07 * noise(P, 22))[:, None]


def teacup(m, x, y, z, c='#8fbfae', low='#5f9484', s=1.0):
    m.put(lathe([[.030, 0], [.034, .006], [.052, .030], [.056, .085], [.050, .085], [.047, .068], [0, .068]], 20, flat=True), fade(c, low, 1, 0, .08), 'glaze', at=(x, y, z), size=s, crease=50); m.put(lathe([[.047, .070], [0, .071]], 18, flat=True), '#b5cf62', 'glaze', at=(x, y, z), size=s, ao=.3, edge=0)


def triangle_rice(m, at, turn, s=1.0):
    q = np.linspace(0, TAU, 28, endpoint=False)
    r = .085 * (1 - .20 * np.cos(q * 3)) ** -.9 * .86
    o = np.stack([np.sin(q) * r, np.cos(q) * r], 1)
    since = m.count
    m.put(plate(o, .062, .018), lambda P, N: mix(np.broadcast_to(tone('#e9e4d6'), P.shape), np.broadcast_to(tone('#ffffff'), P.shape), noise(P, 90)), 'satin', crease=60)
    m.put(box(.080, .072, .070, .006, 1), '#263f33', 'satin', at=(0, -.030, 0))
    m.group(at=at, turn=turn, size=s, since=since)


def petal(m, at, r, turn, c='#ffc1d3'):
    m.put(plate([[0, -r], [r * .7, -r * .1], [r * .45, r * .8], [0, r * .55], [-r * .45, r * .8], [-r * .7, -r * .1]], .003), c, 'leaf', at=at, turn=(-90, turn, 0), ao=0, edge=0)


def picnic(name):
    m = Model(name)
    rng = np.random.default_rng(3)
    # The cloth: checks woven in, a hem, a corner that turns up.
    f = lambda u, v: ((u - .5) * 1.34, .034 + .005 * (np.sin(u * 13 + v * 5) + np.sin(v * 11 - u * 4)) + .060 * smooth(.84, 1.0, u) * smooth(.80, 1.0, v), (v - .5) * 1.02)
    def check(P, N):
        a, b = np.floor((P[:, 0] + .67) / .0957) % 2, np.floor((P[:, 2] + .51) / .0927) % 2
        c = np.where((a + b == 2)[:, None], tone('#d8344f'), np.where((a + b == 1)[:, None], tone('#f58a98'), tone('#fff3ec')))
        hem = np.maximum(np.abs(P[:, 0]) / .67, np.abs(P[:, 2]) / .51) > .965
        return np.where(hem[:, None], tone('#b02440'), c)
    P = sheet(f, 57, 45, .016)
    # Every check keeps its own edge: the triangles are painted one by one.
    V, T = P[0][P[1]].reshape(-1, 3), np.arange(len(P[1]) * 3).reshape(-1, 3)
    mid = np.repeat(V.reshape(-1, 3, 3).mean(1), 3, 0)
    n = np.repeat(unit(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])), 3, 0)
    if n[0][1] < 0:
        T, n = T[:, ::-1], -n
    m.bits.append(dict(V=V, T=T, N=n, C=check(mid, n), material='cloth', glow=None, ao=1))
    m.put(box(1.36, .012, 1.04, .004), '#7a9c4a', 'leaf', at=(0, .006, 0))
    # Three lacquer boxes; the top one is open.
    since = m.count
    for i in range(3):
        c = ('#8c1f30', '#2b1c25', '#8c1f30')[i]
        m.put(box(.36, .108, .36, .018, 2), wood(c, 0, grain=.06), 'lacquer', at=(0, .058 + i * .114, 0), turn=(0, (i - 1) * 3, 0))
        for d in (0, 90):
            for s in (-1, 1):
                m.put(box(.350, .008, .008, .002), GOLD, 'gold', at=turned_by((0, d, 0)) @ [0, .106 + i * .114, s * .178], turn=(0, d + (i - 1) * 3, 0))
        for s in (-1, 1):  # gold blossoms on the sides
            blossom(m, (s * .09, .060 + i * .114, .182), (0, 0, 1), .030, GOLD, '#b57f2a', '#fff0b8', cup=.05, stamens=False, material='gold')
        blossom(m, (.182, .060 + i * .114, .05), (1, 0, 0), .030, GOLD, '#b57f2a', '#fff0b8', cup=.05, stamens=False, material='gold')
    y = .345
    m.put(box(.325, .012, .325, .004), '#3a1420', 'lacquer', at=(0, y, 0))
    for i, (x, z) in enumerate(((-.11, -.11), (-.03, -.11), (-.11, -.03), (-.03, -.03))):  # rolls of rice
        m.put(lathe([[.037, 0], [.039, .006], [.039, .046], [.036, .050]], 14, flat=True), '#22382e', 'satin', at=(x, y, z), crease=50); m.put(lathe([[.036, .050], [.020, .055], [0, .055]], 14, flat=True), '#ffffff', 'satin', at=(x, y, z), crease=60); m.put(ball((.012, .006, .012), 1), ('#ff8a5c', '#ffd45c')[i % 2], 'satin', at=(x, y + .056, z), crease=180, ao=0)
    for i in range(3):  # sweet omelette, shrimp, greens
        m.put(box(.055, .045, .070, .014, 2), stone('#f8c94c', vary=.12), 'satin', at=(.055 + i * .042, y + .028, -.105), turn=(0, 0, 14))
    for i in range(2):
        q = np.linspace(-.3, 2.6, 9)
        m.put(tube(np.stack([.055 + i * .062 + np.sin(q) * .020, y + .028 + .008 * i + np.zeros(9), .015 + np.cos(q) * .036], 1), np.linspace(.019, .007, 9), 8, 14), lambda P, N: mix(np.broadcast_to(tone('#ff8a63'), P.shape), np.broadcast_to(tone('#fff0e2'), P.shape), smooth(.2, .8, np.sin(P[:, 2] * 190 + P[:, 0] * 90))), 'glaze', crease=180)
    for i in range(9):
        m.put(ball((.022, .016, .020), 1), ('#6fae4d', '#8cc65f', '#4f8f45')[i % 3], 'leaf', at=(-.12 + (i % 5) * .030, y + .014 + .006 * (i % 2), .075 + (i // 5) * .036), crease=180)
    for i in range(3):
        m.put(ball(.026, 2), '#e8362f', 'glaze', at=(.055 + i * .046, y + .024, .105 - .010 * (i % 2)), crease=180); m.put(ico(0), '#4f8f45', 'leaf', at=(.055 + i * .046, y + .050, .105 - .010 * (i % 2)), size=.009)
    m.group(at=(-.36, .030, -.19), turn=(0, 11, 0), since=since)
    since = m.count
    m.put(box(.375, .040, .375, .012, 2), wood('#8c1f30', 0, grain=.06), 'lacquer')
    q = np.linspace(0, TAU, 5, endpoint=False)
    blossom(m, (0, .021, 0), (0, 1, 0), .095, GOLD, '#b57f2a', '#fff0b8', cup=.03, stamens=True, material='gold'); m.put(ring(.135, .005, 40, 5), GOLD, 'gold', at=(0, .021, 0), crease=180, ao=0)
    m.group(at=(-.075, .195, -.235), turn=(0, 11, -72), since=since)
    # Dango in a cup.
    m.put(lathe([[.070, 0], [.078, .008], [.088, .06], [.082, .150], [.074, .150], [.076, .06], [0, .05]], 26, flat=True), lambda P, N: mix(np.broadcast_to(tone('#3f7fa0'), P.shape), np.broadcast_to(tone('#e8f3f4'), P.shape), smooth(.006, .002, np.abs(P[:, 1] - .09 - .012 * np.sin(np.arctan2(P[:, 0], P[:, 2]) * 8)))), 'glaze', at=(.40, .028, -.23), crease=50)
    for x, z, lz, lx in ((-.02, .01, 14, -6), (.015, -.01, -5, 4), (.02, .02, -22, 9)):
        s = m.count
        m.put(tube([[0, 0, 0], [0, .43, 0]], .0065, 6, 2), '#d9b37a', 'wood', crease=60)
        for i, c in enumerate((('#8fc06a', '#6a9a4a'), ('#fffaf0', '#e6dcc8'), ('#ff9dbd', '#e2708f'))):
            m.put(ball((.050, .046, .050), 3), fade(*c, a=-.03, b=.03), 'glaze', at=(0, .195 + i * .088, 0), crease=180)
        m.group(at=(.40 + x, .06, -.23 + z), turn=(lx, 0, lz), since=s)
    # Rice balls on a dish, teapot, cups.
    m.put(lathe([[.10, 0], [.11, .008], [.200, .030], [.205, .036], [.195, .040], [.11, .020], [0, .018]], 36, flat=True), lambda P, N: mix(np.broadcast_to(tone('#fffaf2'), P.shape), np.broadcast_to(tone('#5b9ab8'), P.shape), smooth(.008, .003, np.abs(np.hypot(P[:, 0], P[:, 2]) - .178))), 'glaze', at=(.10, .030, .20), crease=50)
    triangle_rice(m, (.03, .120, .19), (-8, 28, 0)); triangle_rice(m, (.17, .120, .22), (-10, -18, 0)); triangle_rice(m, (.11, .118, .12), (-14, 6, 0), .95)
    for i in range(3):
        m.put(lathe([[.022, 0], [.022, .008], [0, .009]], 12, flat=True), '#f7cf52', 'satin', at=(.10 + i * .032, .052 + i * .003, .305 - i * .008), turn=(8, i * 30, 6))
    since = m.count
    m.put(lathe([[.060, 0], [.072, .008], [.120, .055], [.125, .095], [.100, .135], [.055, .150], [0, .150]], 28, 20), lambda P, N: mix(np.broadcast_to(tone('#1f5f50'), P.shape), np.broadcast_to(tone('#4fa38a'), P.shape), smooth(.02, .13, P[:, 1]) * .6 + noise(P, 30) * .4), 'glaze', crease=180)
    m.put(lathe([[.062, .143], [.058, .156], [.022, .168], [.018, .176], [.024, .188], [0, .198]], 20, 14), '#2f7a66', 'glaze', crease=180)
    m.put(tube([[.10, .075, 0], [.155, .090, 0], [.185, .135, 0]], [.030, .020, .015], 10, 9), '#3b8a74', 'glaze', crease=180)
    m.put(tube([[-.085, .125, 0], [-.085, .215, 0], [0, .265, 0], [.085, .215, 0], [.085, .125, 0]], .011, 7, 20), wood('#c79a5a', None), 'wood', crease=180)
    m.group(at=(-.40, .030, .22), turn=(0, 28, 0), since=since)
    teacup(m, -.20, .030, .30); teacup(m, .38, .030, .28, '#e8a0b2', '#c06f88')
    # A young cherry leans over the cloth.
    b = wood('#6b463b', 1, grain=.4, seed=4)
    m.put(tube([[.60, 0, -.40], [.585, .26, -.40], [.625, .52, -.37], [.57, .80, -.33]], [.060, .046, .038, .026], 9, 16), b, 'wood', crease=70)
    mound(m, .13, .13, .04, 3, y=.018)
    m.bits[-1]['V'] += np.array([.60, 0, -.40])
    tips = [(.32, 1.00, -.12), (.44, 1.12, -.34), (.66, 1.10, -.12), (.72, 1.02, -.44), (.30, .82, -.30), (.55, .95, .02), (.76, .84, -.22)]
    branchy(m, (.585, .74, -.34), tips, .024, .008, b, seed=5)
    pts = [np.array(p) for p in tips]
    foliage(m, tips, [.105, .11, .11, .10, .09, .095, .09], 420, .070, '#c56a8c', '#f5a7bf', '#ffe6ea', 4, tilt=.8, droop=.1, core_detail=1)
    for i in range(34):
        c = pts[i % 7]; d = unit(rng.normal(size=3) + [0, .2, .3])
        blossom(m, c + d * .108, d, .050, ('#ffe3ec', '#ffc9d8', '#fff4f4')[i % 3], '#e8799b', cup=.35, seed=i, notch=.10, stamens=False)
    for i in range(20):
        petal(m, (rng.uniform(-.6, .62), .052, rng.uniform(-.45, .46)), .020, rng.uniform(0, 360), ('#ffc1d3', '#ff9dbb')[i % 2])
    return m


def weeping(name):
    m = Model(name, fold=(.34, .48, .38))
    rng = np.random.default_rng(12)
    mound(m, .72, .72, .13, 6, '#93c65a', '#5a8f45', stones=11, stone_size=.055, y=0)
    b = wood('#6b4238', 1, grain=.45, fine=1.4, seed=6)
    m.put(tube([[.02, .05, 0], [-.05, .32, .03], [.06, .64, .0], [.0, .98, -.02], [.05, 1.36, 0], [.0, 1.62, .0]], [.150, .115, .095, .085, .070, .045], 11, 34), b, 'wood', crease=70)
    for i in range(6):
        a = i * TAU / 6 + .3
        m.put(tube([[.02, .17, 0], [np.cos(a) * .15, .13, np.sin(a) * .15], [np.cos(a) * .27, .06, np.sin(a) * .27]], [.060, .040, .012], 7, 7), b, 'wood', crease=180)
    puffs = [((0, 1.90, 0), (.44, .24, .42)), ((-.40, 1.72, .10), (.32, .20, .30)), ((.40, 1.74, -.05), (.32, .20, .32)), ((.08, 1.70, .40), (.34, .19, .28)), ((-.10, 1.72, -.40), (.34, .19, .28)), ((.30, 1.62, .32), (.24, .15, .22)), ((-.34, 1.60, -.26), (.24, .15, .22))]
    c, r = zip(*puffs)
    for p in c[1:5]:
        m.put(tube([[.02, 1.28, 0], np.array([p[0] * .5, 1.55, p[2] * .5]), p], [.050, .036, .016], 7, 8), b, 'wood', crease=180)
    foliage(m, c, r, 1300, .088, '#b85a80', '#f29ab6', '#ffe3e8', 5, spots=[('#fff4f2', .14)], tilt=.8, droop=.1)
    V, T, N, d = leaves(c, r, 130, .115, 9, shape='flower', shell=(1.0, 1.06), tilt=.5)
    C = np.where(d['middle'][:, None], tone('#d9567f'), mix(np.broadcast_to(tone('#ffc4d2'), V.shape), np.broadcast_to(tone('#fff4f2'), V.shape), d['chance']))
    m.bits.append(dict(V=V, T=T, N=N, C=C, material='leaf', glow=None, ao=.3))
    # The falling branches: a thread of wood, flowers all along.
    P, D, S = [], [], []
    for i in range(30):
        a = i * TAU / 30 + rng.uniform(-.08, .08)
        q = .52 + .20 * rng.random()
        x, z = np.cos(a) * q, np.sin(a) * q * .97
        y0, l = 1.68 - .08 * rng.random(), rng.uniform(.55, 1.08)
        t = np.linspace(0, 1, 6)
        line = np.stack([x * (.75 + .33 * np.sin(t * PI / 2)), y0 + .05 * np.sin(PI * np.minimum(t * 2, 1)) - l * t ** 1.3, z * (.75 + .33 * np.sin(t * PI / 2))], 1)
        m.put(tube(line, np.linspace(.008, .003, 6), 4, 8, caps=False), '#7a5040', 'wood', crease=180, ao=.3)
        k = int(l * 17)
        fine = spline(line, k)
        for j in range(2, k):
            for _ in range(2 if j < k * .7 else 1):
                e = unit(rng.normal(size=3) * [1, .4, 1] + [np.cos(a) * .7, .1, np.sin(a) * .7])
                P.append(fine[j] + e * .020); D.append(e); S.append(.050 * (1.15 - .45 * j / k) * rng.uniform(.85, 1.2))
    for i, (p, e, s) in enumerate(zip(P, D, S)):
        blossom(m, p, e, s, ('#ffd9e4', '#ffbfd2', '#fff0f3', '#ff9fbd')[i % 4], '#dd6a90', cup=.45, seed=i, stamens=False)
        if i % 3:
            m.bits.pop()
    # Paper lanterns among the branches.
    for i, (a, q, y) in enumerate(((.9, .52, .92), (2.3, .50, 1.16), (3.9, .54, .86), (5.4, .50, 1.10), (1.6, .46, 1.34))):
        x, z = np.cos(a) * q, np.sin(a) * q
        m.put(tube([[x, 1.62, z], [x, y + .10, z]], .004, 4, 2), INK, 'iron', ao=0); paper_lantern(m, (x, y, z), .082, .165, ('#ffb3b8', '#ffdca4')[i % 2], ('#d8485a', '#d08a3a')[i % 2], ribs=5, seal=('#fff3e4', '#d8453b')[i % 2], sides=16)
    for i in range(26):
        a, q = rng.uniform(0, TAU), rng.uniform(.2, .68)
        petal(m, (np.cos(a) * q, .135 * np.sqrt(max(1 - (q / .74) ** 2.6, 0)) + .012, np.sin(a) * q), .020, rng.uniform(0, 360), ('#ffc1d3', '#fff0f4')[i % 2])
    m.put(box(.34, .030, .13, .008, 1), wood('#b98352', 0), 'wood', at=(.30, .23, .36), turn=(0, 40, 0))
    for s in (-1, 1):
        m.put(box(.03, .13, .10, .006), wood('#7a5140', 1), 'wood', at=(.30 + s * .10, .155, .36 - s * .084), turn=(0, 40, 0))
    return m


def goldfish(name):
    m = Model(name)
    W, Dp, H = .58, .36, .50
    # The tub: staves with painted waves, a thick rim, the water.
    blue = fade('#3f97cf', '#1b568a', 1, -.16, .16)
    def scallops(length, at, turn):
        """Waves in white lacquer along a side of the tub."""
        since = m.count
        n = int(length / .145)
        for r in range(2):
            for i in range(n + r):
                x = (i - (n + r - 1) / 2) * .145
                for q in (.066, .044, .022):
                    t = np.linspace(.10, PI - .10, 9 if q > .03 else 6)
                    m.put(tube(np.stack([x + np.cos(t) * q, -.085 + r * .10 + np.sin(t) * q, np.zeros(len(t))], 1), .0055, 4, len(t), squash=.6), '#f4fbff', 'satin', crease=180, ao=.2)
        m.group(at=at, turn=(0, turn, 0), since=since)
    for z in (-1, 1):
        m.put(box(W * 2, .36, .03, .008, 1, (6, 3, 1)), blue, 'lacquer', at=(0, .28, z * (Dp - .015))); scallops(W * 2 - .06, (0, .28, z * (Dp + .001)), 0 if z > 0 else 180)
    for x in (-1, 1):
        m.put(box(.03, .36, Dp * 2 - .02, .008, 1, (1, 3, 4)), blue, 'lacquer', at=(x * (W - .015), .28, 0)); scallops(Dp * 2 - .06, (x * (W + .001), .28, 0), 90 * x)
    m.put(box(W * 2, .04, Dp * 2, .008), '#1b3f5e', 'lacquer', at=(0, .10, 0))
    for z in (-1, 1):
        m.put(box(W * 2 + .07, .055, .075, .020, 2, (6, 1, 1)), wood('#f2ead8', 0, grain=.12), 'satin', at=(0, .475, z * (Dp - .005)))
    for x in (-1, 1):
        m.put(box(.075, .055, Dp * 2 + .07, .020, 2, (1, 1, 5)), wood('#f2ead8', 2, grain=.12), 'satin', at=(x * (W - .005), .475, 0))
    n = 22
    g = lambda u, v: ((u - .5) * (W * 2 - .04), .445 + .004 * np.sin(u * 30) * np.sin(v * 22), (v - .5) * (Dp * 2 - .04))
    m.put(sheet(g, n, 16), lambda P, N: mix(np.broadcast_to(tone('#58b7d6'), P.shape), np.broadcast_to(tone('#c9f0f8'), P.shape), smooth(.50, .72, noise(P * [1, 0, 1], 11)) * .8), 'glaze', crease=180, ao=.4, edge=0)
    if m.bits[-1]['N'][:, 1].mean() < 0:
        m.bits[-1]['T'] = m.bits[-1]['T'][:, ::-1]; m.bits[-1]['N'] *= -1
    for i, (x, z, h, c, s) in enumerate(((-.36, .12, 50, '#ff7a2e', '#ffd9a8'), (-.10, .18, -70, '#ff5a2a', '#fff1dc'), (.12, -.05, 120, '#fffaf0', '#f0452e'), (.36, .14, 20, '#ff7a2e', '#ff4d22'), (.33, -.17, -130, '#2c2a36', '#4a4658'), (-.30, -.16, 160, '#ff9a3c', '#fff1dc'), (.02, -.22, -20, '#ff5a2a', '#ff8a4c'))):
        koi(m, (x, z), h, .165, c, s, i, .6 * (-1) ** i, .452)
        m.put(ring(.075, .0022, 26, 4), '#f2fdff', 'glaze', at=(x + .03, .449, z), crease=180, ao=0, edge=0)
    # Poles, awning, sign with the goldfish.
    for x in (-.60, .60):
        for z in (-.36, .40):
            m.put(box(.046, 1.36 if z < 0 else 1.16, .046, .010, 1, (1, 7, 1)), wood('#7a4a34', 1, seed=x + z), 'wood', at=(x, .68 if z < 0 else .58, z)); m.put(box(.066, .035, .066, .010), '#3a2c2a', 'wood', at=(x, .018, z))
    k = 9
    w = 1.32 / k
    for i in range(k):
        x0 = -.66 + i * w
        def f(u, v, x0=x0):
            drop = smooth(.86, 1.0, v)
            y = 1.40 - .27 * v - .030 * np.sin(PI * v) - drop * (.085 + .038 * np.sin(PI * u)) + drop * .02
            return x0 + w * u, y, np.minimum(-.42 + 1.12 * v, .66)
        m.put(sheet(f, 7, 20, .012), lambda P, N, i=i: np.broadcast_to(tone('#e0453a' if i % 2 == 0 else '#fbf0dc'), P.shape) * (1.03 - .20 * smooth(1.10, .98, P[:, 1]))[:, None], 'cloth', crease=70)
    for s in (-1, 1):
        m.put(tube([[s * .60, 1.11, .40], [s * .60, 1.045, .655]], .012, 6, 2), wood('#7a4a34', 2), 'wood', crease=60)
    m.put(tube([[-.68, 1.40, -.42], [.68, 1.40, -.42]], .018, 7, 2), wood('#7a4a34', 0), 'wood', crease=60)
    for x in (-.24, .24):
        m.put(box(.030, .42, .030, .006), wood('#7a4a34', 1), 'wood', at=(x, 1.53, -.28))
    m.put(box(.62, .30, .028, .010, 1), wood('#e9c690', 0, grain=.18), 'wood', at=(0, 1.59, -.26)); m.put(box(.70, .035, .06, .010), wood('#7a4a34', 0), 'wood', at=(0, 1.755, -.265)); m.put(box(.66, .022, .035, .006), wood('#7a4a34', 0), 'wood', at=(0, 1.43, -.262))
    since = m.count
    fishflag(m, (0, 0, 0), .40, .075, '#f4622a', '#ffd9a0', 1, 1)
    m.group(at=(-.20, 1.60, -.235), size=(1, 1, .35), since=since)
    for i, (x, y) in enumerate(((-.20, 1.66), (-.235, 1.61), (.23, 1.52), (.20, 1.67))):
        m.put(ring(.014 + .004 * (i % 2), .0035, 14, 4), '#4f9fc8', 'matte', at=(x, y, -.243), turn=(90, 0, 0), crease=180, ao=0)
    for s in (-1, 1):
        m.put(tube([[s * .60, 1.09, .46], [s * .60, 1.06, .47]], .005, 4, 2), INK, 'iron'); paper_lantern(m, (s * .60, .955, .475), .092, .19, '#ff9f8c', '#d23c34', ribs=6, seal='#fff3e4')
    # A bag with a fish already won, scoops of paper, bowls.
    m.put(tube([[-.14, 1.14, .30], [-.14, .93, .30]], .0045, 4, 3), '#d8453b', 'cloth', ao=0)
    m.materials['bag'] = dict(rough=.06, metal=0, alpha=.38)
    m.put(lathe([[0, -.115], [.060, -.10], [.085, -.045], [.078, .02], [.040, .075], [.014, .105], [.040, .150], [.030, .150]], 20, 18), '#c9f1fb', 'bag', at=(-.14, .80, .30), crease=180, ao=0, edge=0)
    m.put(lathe([[0, -.105], [.054, -.092], [.076, -.045], [.072, .005], [0, .008]], 18, 12), '#7fd0e6', 'bag', at=(-.14, .80, .30), crease=180, ao=0, edge=0)
    koi(m, (-.14, .30), 60, .105, '#ff6a2a', '#ffd9a8', 1, .5, .765); m.put(ring(.016, .006, 12, 5), '#d8453b', 'cloth', at=(-.14, .905, .30), crease=180)
    for x, z, t, c in ((-.40, .33, 30, '#ff8fae'), (.22, .345, -20, '#6fc3a4'), (.32, .33, 24, '#ffd05c')):
        s = m.count
        m.put(ring(.050, .006, 24, 5), c, 'satin', crease=180); m.put(lathe([[.048, 0], [.048, .002], [0, .002]], 20, flat=True), '#fffdf6', 'matte', ao=.2, edge=0); m.put(tube([[0, 0, .05], [0, .004, .15]], [.007, .009], 6, 3), c, 'satin', crease=180)
        m.group(at=(x, .512, z), turn=(8, t, 0), since=s)
    for x, z, c in ((.50, -.33, '#f3efe2'), (.50, -.33, '#cfe6ee')):
        m.put(lathe([[.040, 0], [.075, .040], [.082, .060], [.076, .060], [.05, .022], [0, .015]], 22, flat=True), c, 'glaze', at=(x, .505 + (.022 if c == '#cfe6ee' else 0), z), crease=50)
    return m


def mikoshi(name):
    m = Model(name)
    black, gold = '#241d28', '#f0c65a'
    # Stands and the long beams the bearers hold.
    for x in (-.40, .40):
        for z in (-.34, .34):
            m.put(box(.07, .20, .07, .012), wood('#6a4030', 1, seed=x + z), 'wood', at=(x, .12, z))
        m.put(box(.085, .05, .86, .012), wood('#6a4030', 2, seed=x), 'wood', at=(x, .03, 0)); m.put(box(.075, .045, .80, .012), wood('#6a4030', 2, seed=x + 1), 'wood', at=(x, .235, 0))
    for z in (-.25, .25):
        m.put(box(1.52, .070, .070, .018, 2, (8, 1, 1)), wood('#8a5138', 0, seed=z), 'wood', at=(0, .295, z))
        for s in (-1, 1):
            m.put(box(.085, .080, .080, .016, 1), gold, 'gold', at=(s * .725, .295, z)); rope(m, (s * .47, .295, z), .052, 4, .013, '#e9e0cc', turn=(0, 0, 90))
    for x in (-.42, .42):
        m.put(box(.060, .060, .74, .016, 1, (1, 1, 5)), wood('#8a5138', 2, seed=x), 'wood', at=(x, .355, 0))
    # Lacquer base in steps, a fence, a small torii on every side.
    for w, h, y in ((.74, .060, .415), (.66, .050, .470), (.72, .030, .510)):
        m.put(box(w, h, w * .94, .010, 1), wood(black, 0, grain=.05), 'lacquer', at=(0, y, 0))
        for s in (-1, 1):
            m.put(box(w + .006, .010, .010, .003), gold, 'gold', at=(0, y + h * .30, s * w * .47)); m.put(box(.010, .010, w * .94 + .006, .003), gold, 'gold', at=(s * w / 2, y + h * .30, 0))
    for s in (-1, 1):
        for i in range(5):
            m.put(ball((.026, .018, .006), 1), gold, 'gold', at=((i - 2) * .125, .470, s * .313), crease=180); m.put(ball((.006, .018, .026), 1), gold, 'gold', at=(s * .333, .470, (i - 2) * .115), crease=180)
        for y in (.565, .605):
            m.put(box(.68, .014, .014, .004), '#d33c30', 'lacquer', at=(0, y, s * .315)); m.put(box(.014, .014, .64, .004), '#d33c30', 'lacquer', at=(s * .335, y, 0))
        for i in range(7):
            u = (i - 3) / 3
            m.put(box(.016, .10, .016, .004), '#d33c30', 'lacquer', at=(u * .335, .572, s * .315)); m.put(box(.016, .10, .016, .004), '#d33c30', 'lacquer', at=(s * .335, .572, u * .315))
            if abs(u) == 1 or i == 3:
                m.put(ball((.014, .020, .014), 1), gold, 'gold', at=(u * .335, .640, s * .315), crease=180); m.put(ball((.014, .020, .014), 1), gold, 'gold', at=(s * .335, .640, u * .315), crease=180)
    # The body: gold panels, pillars, doors with a round crest.
    m.put(box(.40, .36, .38, .008, 1, (4, 4, 4)), lambda P, N: mix(np.broadcast_to(tone('#c98f2f'), P.shape), np.broadcast_to(tone('#ffe08c'), P.shape), smooth(-.18, .18, P[:, 1])), 'gold', at=(0, .705, 0))
    for x in (-1, 1):
        for z in (-1, 1):
            m.put(tube([[x * .205, .525, z * .195], [x * .205, .90, z * .195]], .022, 10, 3), '#d33c30', 'lacquer', crease=60)
            for y in (.545, .875):
                m.put(ring(.023, .006, 14, 5), gold, 'gold', at=(x * .205, y, z * .195), crease=180)
    for t in (0, 90, 180, 270):
        s = m.count
        d = .194 if t % 180 == 0 else .204
        for x in (-.072, .072):
            m.put(box(.132, .26, .016, .005), wood('#8c2a26', 1, grain=.08), 'lacquer', at=(x, .69, d)); m.put(ring(.030, .005, 20, 5), '#fff0b4', 'gold', at=(x, .72, d + .010), turn=(90, 0, 0), crease=180, ao=0)
            for y in (.585, .795):
                m.put(box(.115, .012, .008, .003), '#fff0b4', 'gold', at=(x, y, d + .009), ao=.2)
            for i in range(4):
                b = i * TAU / 4 + PI / 4
                m.put(ball((.008, .008, .004), 1), '#fff0b4', 'gold', at=(x + np.cos(b) * .016, .72 + np.sin(b) * .016, d + .011), crease=180, ao=0)
        m.put(box(.012, .27, .014, .003), gold, 'gold', at=(0, .69, d + .008))
        m.put(box(.40, .030, .025, .006), black, 'lacquer', at=(0, .885, d + .006))
        for i in range(5):  # brackets under the roof
            m.put(box(.040, .030, .06, .006), gold, 'gold', at=((i - 2) * .095, .915, d + .02)); m.put(box(.060, .018, .075, .005), '#d33c30', 'lacquer', at=((i - 2) * .095, .938, d + .02))
        m.put(lathe([[.040, 0], [.042, .004], [.034, .010], [0, .011]], 22, flat=True), '#fff6d6', 'glaze', at=(0, .845, d + .012), turn=(90, 0, 0), crease=50)
        m.group(turn=(0, t, 0), since=s)
    # The roof: four curved faces with corners that fly up, golden ribs, crests.
    n, k = 81, 9
    a = np.linspace(0, TAU, n)
    e = np.abs(((a / (TAU / 4) + .5) % 1) - .5) * 2      # 0 in the middle of a side, 1 on a corner
    e = 1 - np.abs(((a / (TAU / 4)) % 1) - .5) * 2
    e = 1 - e
    sq = 1 / np.maximum(np.abs(np.cos(a)), np.abs(np.sin(a)))
    q = np.linspace(0, 1, k)
    corner = (sq - 1) / (2 ** .5 - 1)
    rows = [np.stack([np.cos(a) * sq * (.045 + .465 * v), 1.42 - .43 * v ** .62 + corner ** 4 * .130 * v ** 4, np.sin(a) * sq * (.045 + .465 * v) * .95], 1) for v in q]
    for lift, back in ((0, False), (-.030, True)):
        V, T = np.concatenate(rows) + [0, lift, 0], grid_faces(k, n)
        f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        T = T if (f[:, 1].sum() > 0) != back else T[:, ::-1]
        V, T = weld(V, T)
        m.put((V, T), wood('#d33c30', 0, grain=.05) if back else (lambda P, N: mix(np.broadcast_to(tone('#1b1620'), P.shape), np.broadcast_to(tone('#4a3d52'), P.shape), smooth(1.0, 1.4, P[:, 1]))), 'lacquer', crease=50)
    edge = rows[-1]
    m.put(tube(edge + [0, -.012, 0], .022, 6, n), gold, 'gold', crease=180); m.put(tube(rows[-2] + [0, .004, 0], .006, 5, n), gold, 'gold', crease=180, ao=.4)
    for i in range(4):
        b = i * TAU / 4 + PI / 4
        line = np.stack([np.cos(b) * 2 ** .5 * (.045 + .465 * q), 1.436 - .43 * q ** .62 + .130 * q ** 4, np.sin(b) * 2 ** .5 * (.045 + .465 * q) * .95], 1)
        tip = line[-1]; o = np.array([np.cos(b), 0, np.sin(b)])
        m.put(tube(np.concatenate([line, [tip + o * .05 + [0, .035, 0], tip + o * .075 + [0, .095, 0], tip + o * .055 + [0, .130, 0]]]), np.interp(np.linspace(0, 1, 12), [0, .4, .7, .85, 1], [.020, .024, .026, .018, .008]), 8, 30), gold, 'gold', crease=180)
        m.put(tube([tip + [0, -.03, 0], tip + [0, -.10, 0]], .005, 4, 2), gold, 'gold'); m.put(lathe([[.034, -.075], [.030, -.03], [.012, 0], [0, .002]], 12), gold, 'gold', at=tip + [0, -.095, 0], crease=180); m.put(lathe([[.024, -.10], [.020, -.04], [.007, 0]], 9), '#7b3fa8', 'cloth', at=tip + [0, -.165, 0], crease=180)
        c = i * TAU / 4
        d = np.array([np.cos(c), 0, np.sin(c) * .95])
        p = d * .33 + [0, 1.195, 0]
        s = m.count
        m.put(lathe([[.060, 0], [.064, .006], [.056, .016], [.046, .012], [0, .014]], 26, flat=True), gold, 'gold', crease=50)
        for j in range(3):
            g = j * TAU / 3
            m.put(ball((.018, .008, .026), 1), '#c23a2e', 'lacquer', at=(np.sin(g) * .022, .014, np.cos(g) * .022), turn=(0, np.degrees(g), 0), crease=180, ao=0)
        m.group(turn=(48, 0, 0), since=s); m.group(at=p, turn=(0, 90 - np.degrees(c), 0), since=s)
    # Purple cords in garlands under the eaves.
    for t in (0, 90, 180, 270):
        s = m.count
        for j in range(3):
            u = np.linspace(0, 1, 9)
            x = -.42 + (j + u) * .28
            twisted(m, np.stack([x, .955 - .085 * np.sin(PI * u) + .035 * np.abs(x / .42) ** 4, np.full(9, .465)], 1), .017, 2, 4, '#8a4fc0', 16, 5)
        for j in (-1, 1):
            m.put(ball(.020, 1), gold, 'gold', at=(j * .14, .955, .470), crease=180); m.put(lathe([[.022, -.09], [.018, -.035], [.006, 0]], 9), '#8a4fc0', 'cloth', at=(j * .14, .94, .470), crease=180)
        m.group(turn=(0, t, 0), since=s)
    # The phoenix on its jewel.
    m.put(lathe([[.075, 1.395], [.082, 1.415], [.050, 1.435], [.030, 1.46], [.055, 1.49], [.050, 1.52], [.015, 1.54]], 20, flat=True), gold, 'gold', crease=60)
    k = Clay()
    k.ball((0, 1.655, 0), (.045, .055, .080), .02); k.limb([(0, 1.68, .055), (0, 1.76, .085), (0, 1.80, .07)], [.030, .021, .026], .02); k.cone((0, 1.80, .085), (0, 1.79, .135), .015, .003, .01); k.limb([(0, 1.62, -.04), (0, 1.58, -.02)], [.022, .015], .015)
    m.put(k.skin(.009, 1500), gold, 'gold', crease=180)
    for s in (-1, 1):
        m.put(tube([[s * .018, 1.61, .01], [s * .022, 1.53, .02]], .007, 5, 3), gold, 'gold', crease=180); m.put(ball(.005, 1), INK, 'glaze', at=(s * .020, 1.806, .085), ao=0)
        for i in range(6):  # wings raised
            t = i / 5
            p = np.array([s * .035, 1.68, .035 - t * .07]); g = np.array([s * (.17 + .06 * np.sin(PI * t)), 1.90 - .20 * t, .02 - t * .16])
            m.put(tube([p, (p + g) / 2 + [s * .02, -.012, 0], g], [.010, .020, .005], 6, 8, squash=.35), ('#ffe08a', '#f0b840')[i % 2], 'gold', crease=180)
    for i in range(5):  # tail
        u = (i - 2) / 2
        m.put(tube([[u * .02, 1.66, -.07], [u * .06, 1.76, -.15], [u * .12, 1.90 - abs(u) * .05, -.17], [u * .16, 1.955 - abs(u) * .08, -.12]], [.012, .018, .018, .006], 6, 12, squash=.4), ('#ffe08a', '#f0b840')[i % 2], 'gold', crease=180); m.put(ball((.013, .013, .008), 1), '#e2453d', 'glaze', at=(u * .16, 1.95 - abs(u) * .08, -.12), crease=180)
    for i in range(3):
        m.put(tube([[0, 1.822, .06], [(i - 1) * .015, 1.86, .045 - i * .003], [(i - 1) * .028, 1.875, .03]], [.006, .005, .002], 5, 5), '#e2453d', 'lacquer', crease=180)
    return m


def bridge(name):
    m = Model(name)
    red, dark = '#d5402f', '#8f2622'
    # Two banks and the stream between them, with stones and waves.
    for q in (-1, 1):
        since = m.count
        mound(m, .40, .46, .17, 4 + q, '#a9b85a', '#6f8440', sides=26)
        m.group(at=(q * .52, 0, .02), since=since)
    f = lambda u, v: ((u - .5) * (.66 + .05 * np.sin(v * 9)) + .05 * np.sin(v * 5), .055 + .006 * np.sin(v * 26 + u * 7), (v - .5) * 1.30)
    m.put(sheet(f, 12, 30, .05), lambda P, N: mix(np.broadcast_to(tone('#4fb0cc'), P.shape), np.broadcast_to(tone('#d3f3f8'), P.shape), smooth(.55, .74, noise(P * [1.6, 0, .7], 12)) * .9), 'glaze', crease=60, edge=0)
    rng = np.random.default_rng(5)
    for i, (x, z, s) in enumerate(((-.26, .52, .10), (.30, .55, .11), (-.30, .34, .075), (.27, .30, .06), (-.24, -.50, .10), (.28, -.52, .09), (.02, .60, .055), (-.05, -.58, .07), (.33, -.28, .06))):
        m.put(rock((s * 1.2, s * .8, s), i + 2, 2), stone('#a9abab', moss=.3, seed=i), 'stone', at=(x, .06, z), turn=(0, i * 47, 0), crease=35)
    arc = lambda x: .17 + .30 * np.cos(x / .84 * PI / 2) ** 1.05
    X = np.linspace(-.80, .80, 27)
    # Planks along the arch, two beams under them.
    for i in range(18):
        x = -.765 + i * .09
        lean = np.degrees(np.arctan((arc(x + .01) - arc(x - .01)) / .02))
        m.put(box(.084, .026, .50, .006), wood('#b9774a', 2, seed=i, grain=.26), 'wood', at=(x, arc(x), 0), turn=(0, 0, lean))
        for z in (-.20, .20):
            m.put(ball((.007, .004, .007), 1), '#4a3a36', 'iron', at=(x, arc(x) + .014, z), ao=0)
    for z in (-.235, .235):
        line = np.stack([X, arc(X) - .035, np.full(27, z)], 1)
        m.put(tube(line, .032, 8, 27, squash=1.0), wood(dark, 0, grain=.12), 'lacquer', crease=50)
        for x in (-.30, .30):
            m.put(box(.05, arc(x) - .02, .05, .010), wood(dark, 1, grain=.1), 'lacquer', at=(x, (arc(x) - .02) / 2, z * .92))
        # Rail: posts with bronze onion caps, three bars that follow the arch.
        for i in range(7):
            x = -.78 + i * .26
            y = arc(x)
            h = .30 if i in (0, 6) else .25
            m.put(tube([[x, y - .06, z], [x, y + h, z]], .026 if i in (0, 6) else .021, 10, 3), wood(red, 1, grain=.08), 'lacquer', crease=60)
            m.put(lathe([[.030, 0], [.032, .012], [.022, .020], [.031, .042], [.027, .062], [.008, .085], [0, .095]], 14, 16), GOLD, 'gold', at=(x, y + h - .005, z), size=1.1 if i in (0, 6) else .85, crease=180); m.put(ring(.026, .006, 14, 5), GOLD, 'gold', at=(x, y + .05, z), crease=180)
        for d, r in ((.225, .020), (.145, .012), (.075, .012)):
            m.put(tube(np.stack([X, arc(X) + d, np.full(27, z)], 1), r, 8, 27), wood(red, 0, grain=.08), 'lacquer', crease=180)
    # The maple that leans over the water.
    b = wood('#5f4038', 1, grain=.45, fine=1.5, seed=3)
    m.put(tube([[.56, .05, -.42], [.52, .38, -.42], [.60, .70, -.38], [.50, 1.02, -.34], [.52, 1.24, -.32]], [.095, .070, .058, .046, .030], 10, 24), b, 'wood', crease=70)
    for i in range(5):
        a = i * TAU / 5
        m.put(tube([[.56, .20, -.42], [.56 + np.cos(a) * .10, .15, -.42 + np.sin(a) * .10], [.56 + np.cos(a) * .19, .08, -.42 + np.sin(a) * .19]], [.045, .028, .010], 6, 6), b, 'wood', crease=180)
    puffs = [((.50, 1.42, -.34), (.34, .20, .32)), ((.16, 1.24, -.26), (.30, .17, .28)), ((.80, 1.24, -.34), (.27, .16, .27)), ((.52, 1.20, -.06), (.30, .16, .24)), ((.46, 1.22, -.62), (.28, .15, .20)), ((-.08, 1.12, -.16), (.20, .12, .19))]
    c, r = zip(*puffs)
    branchy(m, (.52, .98, -.35), c[1:], .036, .012, b, seed=2)
    foliage(m, c, r, 1250, .105, '#8f2320', '#e2542a', '#ffb545', 6, shape='maple', spots=[('#f2c33f', .16), ('#c9302a', .18)], tilt=.7, droop=.3)
    for i in range(24):
        x, z = rng.uniform(-.75, .85), rng.uniform(-.55, .6)
        if abs(z) < .24:
            y = arc(x) + .018
        elif abs(x) < .26:
            y = .092
        else:
            y = .18 * max(0, 1 - ((abs(x) - .52) / .40) ** 2 - (z / .46) ** 2) ** .45 + .012
            if y < .03:
                continue
        a = np.linspace(0, TAU, 11)[:-1]
        o = np.stack([np.sin(a), np.cos(a)], 1) * np.where(np.arange(10) % 2, .014, .036)[:, None]
        m.put(plate(o, .004), ('#e2542a', '#f2a93b', '#c9302a')[i % 3], 'leaf', at=(x, y, z), turn=(-90, i * 53, 0), ao=0, edge=0)
    tufts(m, [(-.80, .08, .20), (.82, .08, .24), (-.60, .15, -.26)], 2, .10, 6, '#c9c86a', '#80904a')
    return m


def rabbit(m, at, turn, s=1.0, ear='#ffb3c1'):
    """A white rabbit that sits and looks up."""
    since = m.count
    k = Clay()
    k.ball((0, .105, -.02), (.088, .098, .108), .03); k.ball((0, .215, .045), (.066, .062, .068), .03); k.ball((0, .195, .090), (.036, .030, .030), .02)
    for q in (-1, 1):
        k.ball((q * .068, .060, .010), (.040, .058, .062), .02); k.ball((q * .058, .020, .070), (.026, .020, .046), .015); k.ball((q * .030, .070, .085), (.020, .050, .022), .012)
        k.cone((q * .026, .255, .025), (q * .046, .395, -.020), .022, .013, .015)
    k.ball((0, .075, -.130), (.034, .034, .032), .01)
    V, T = k.skin(.0065, 2600)
    m.put((V, T), lambda P, N: mix(np.broadcast_to(tone('#e2dbe2'), P.shape), np.broadcast_to(tone('#ffffff'), P.shape), smooth(-.7, .3, N[:, 1])), 'satin', crease=180, edge=.3)
    for q in (-1, 1):
        m.put(tube([[q * .030, .285, .044], [q * .044, .375, .008]], [.011, .006], 6, 5, squash=.4), ear, 'satin', crease=180, ao=0)
        m.put(ball((.0105, .013, .008), 1), '#c4303c', 'glaze', at=(q * .040, .232, .096), crease=180, ao=0); m.put(ball((.014, .008, .004), 1), '#ffb3c1', 'satin', at=(q * .050, .205, .088), turn=(0, q * 40, 0), ao=0, crease=180)
    m.put(ball((.008, .006, .006), 1), '#f08a9c', 'satin', at=(0, .207, .120), crease=180, ao=0)
    m.group(at=at, turn=(0, turn, 0), size=s, since=since)


def moonview(name):
    m = Model(name)
    # The low table of the porch: planks, legs, a runner of cloth.
    for i in range(6):
        m.put(box(1.26, .042, .148, .010, 1, (7, 1, 1)), wood('#b97f4c', 0, seed=i, grain=.30), 'wood', at=(-.04, .200, -.375 + i * .150))
    for z in (-.36, .36):
        m.put(box(1.20, .055, .06, .012), wood('#7a4a34', 0, seed=z), 'wood', at=(-.04, .152, z))
    for x in (-.56, .48):
        m.put(box(.06, .055, .74, .012), wood('#7a4a34', 2, seed=x), 'wood', at=(x, .150, 0))
        for z in (-.36, .36):
            m.put(box(.085, .155, .085, .014), wood('#7a4a34', 1, seed=x + z), 'wood', at=(x, .078, z))
    T = .222
    # The moon: a disc of light in a round window of wood, with a cloud and the rabbit that pounds rice.
    since = m.count
    m.put(lathe([[.355, -.012], [.355, .012], [0, .016]], 56, flat=True), lambda P, N: mix(np.broadcast_to(tone('#ffe48e'), P.shape), np.broadcast_to(tone('#fffbe0'), P.shape), smooth(.40, .62, noise(P * [1, 0, 1] + 3, 6))), 'satin', turn=(90, 0, 0), crease=40, glow='#a88a3c', ao=.1, edge=0)
    m.put(lathe([[.355, .012], [.355, -.012], [0, -.016]][::-1], 40, flat=True), '#f0d888', 'satin', turn=(90, 0, 0), crease=40, edge=0)
    m.put(ring(.375, .030, 64, 10), wood('#6b4031', None, grain=.25), 'wood', turn=(90, 0, 0), crease=180); m.put(ring(.400, .007, 64, 5), GOLD, 'gold', turn=(90, 0, 0), crease=180); m.put(ring(.350, .006, 64, 5), GOLD, 'gold', turn=(90, 0, 0), crease=180)
    pale = '#e9c45c'
    for o, (x, y, r) in enumerate(((.03, .02, .075), (.05, .105, .046), (-.07, -.02, .04), (.14, -.05, .03))):  # the shape in the moon
        m.put(ball((r, r * .9, .006), 2), pale, 'satin', at=(x, y, .014), crease=180, ao=0, edge=0)
    for x in (.03, .075):
        m.put(ball((.014, .055, .005), 1), pale, 'satin', at=(x, .175, .014), turn=(0, 0, -14 if x > .05 else 8), crease=180, ao=0, edge=0)
    m.put(box(.018, .16, .006, .002), pale, 'satin', at=(-.10, .06, .014), turn=(0, 0, 24), ao=0); m.put(plate([[-.05, -.05], [.05, -.05], [.065, .04], [-.065, .04]], .006), pale, 'satin', at=(-.13, -.12, .014), ao=0)
    for y, w, x in ((-.21, .40, .02), (-.255, .30, -.09), (-.235, .16, .22)):
        m.put(ball((w * .5, .020, .012), 2), '#fff6e2', 'satin', at=(x, y, .030), crease=180, ao=0)
    for q in (-1, 1):
        m.put(box(.045, .30, .05, .010), wood('#6b4031', 1), 'wood', at=(q * .33, -.33, 0))
    m.put(box(.80, .045, .11, .012), wood('#6b4031', 0), 'wood', at=(0, -.475, 0))
    m.group(at=(.10, T + .500, -.33), turn=(0, -6, 0), since=since)
    # Pampas grass in a vase.
    m.put(lathe([[.050, 0], [.058, .008], [.095, .075], [.088, .130], [.040, .185], [.050, .215], [.043, .218], [.030, .185], [0, .18]], 28, 24), lambda P, N: mix(mix(np.broadcast_to(tone('#1f3a78'), P.shape), np.broadcast_to(tone('#4d78c0'), P.shape), smooth(.02, .2, P[:, 1])), np.broadcast_to(tone('#eef4ff'), P.shape), smooth(.008, .003, np.abs(P[:, 1] - .095 - .012 * np.sin(np.arctan2(P[:, 0], P[:, 2]) * 7)))), 'glaze', at=(-.38, T, -.24), crease=180)
    for i, (dx, dz, h) in enumerate(((-.20, .02, .92), (-.07, -.03, 1.05), (.05, .02, .98), (-.13, .08, .80), (.12, .06, .82))):
        p = np.array([[-.38, T + .16, -.24], [-.38 + dx * .3, T + h * .55, -.24 + dz * .5], [-.38 + dx, T + h, -.24 + dz]])
        m.put(tube(p, [.007, .006, .003], 5, 10), '#a9a256', 'leaf', crease=180)
        q = spline(p, 30)[-9:]
        d = unit(q[-1] - q[0])
        at = np.repeat(q, 9, 0); rng = np.random.default_rng(i)
        out = unit(rng.normal(size=(81, 3))) * .55 + d
        spray(m, at, out, .085, .009, '#fff3d8', '#cbb07e', i, .55, .08)
    a = np.linspace(-1, 1, 15)
    spray(m, np.tile([[-.38, T + .20, -.24]], (15, 1)), np.stack([a, np.full(15, 1.3), .6 * np.cos(a * 9)], 1), .36, .010, '#9fb06a', '#66803f', 4, .5)
    # Moon dumplings on their stand of cypress.
    m.put(box(.26, .100, .24, .008), wood('#e6c48c', 0, grain=.14), 'wood', at=(.10, T + .050, .05)); m.put(box(.36, .022, .34, .008), wood('#efd09a', 0, grain=.14), 'wood', at=(.10, T + .112, .05))
    for q in (-1, 1):
        m.put(box(.36, .035, .012, .004), wood('#efd09a', 0, grain=.14), 'wood', at=(.10, T + .135, .05 + q * .168)); m.put(box(.012, .035, .34, .004), wood('#efd09a', 2, grain=.14), 'wood', at=(.10 + q * .175, T + .135, .05))
    m.put(lathe([[.030, 0], [.030, .004], [0, .005]], 16, flat=True), '#6b4031', 'matte', at=(.10, T + .055, .168), turn=(90, 0, 0), ao=0)
    m.put(box(.30, .004, .28, .001), '#ffffff', 'matte', at=(.10, T + .126, .05), turn=(0, 45, 0)); y = T + .165
    for r, n in enumerate((3, 2, 1)):
        for i in range(n * n):
            x, z = (i % n - (n - 1) / 2) * .092, (i // n - (n - 1) / 2) * .092
            m.put(ball(.050, 3), fade('#fffdf6' if r < 2 else '#ffe9a0', '#e3dccb' if r < 2 else '#e0b450', a=-.05, b=.03), 'satin', at=(.10 + x, y + r * .070, .05 + z), crease=180)
    rabbit(m, (-.42, T, .16), 28, .95)
    teacup(m, .42, T, .24, '#7a4a3c', '#4f2f2a')
    # A dish of chestnuts and a persimmon, leaves blown on the table.
    m.put(lathe([[.05, 0], [.095, .012], [.100, .020], [.05, .010], [0, .010]], 26, flat=True), '#5f7f6a', 'glaze', at=(-.10, T, .32), crease=50)
    for i in range(3):
        g = i * TAU / 3
        m.put(ball((.030, .026, .024), 2), lambda P, N: mix(np.broadcast_to(tone('#7a3f24'), P.shape), np.broadcast_to(tone('#d8a86a'), P.shape), smooth(-.008, -.014, P[:, 1])), 'glaze', at=(-.10 + np.cos(g) * .034, T + .034, .32 + np.sin(g) * .034), turn=(0, g * 57, 12), crease=180)
    for i, (x, z) in enumerate(((.30, .36), (.50, .02), (-.52, .36), (.24, .30), (-.56, -.02))):
        a = np.linspace(0, TAU, 11)[:-1]
        o = np.stack([np.sin(a), np.cos(a)], 1) * np.where(np.arange(10) % 2, .018, .048)[:, None]
        m.put(plate(o, .004), ('#e2542a', '#f2a93b', '#c9302a')[i % 3], 'leaf', at=(x, T + .006, z), turn=(-90 + 6, i * 53, 0), ao=.2, edge=0)
    return m


def kamakura(name):
    m = Model(name)
    # A dome of packed snow with a door: an outer skin and an inner one, joined at the mouth.
    k = Clay()
    k.ball((-.06, .02, -.10), (.70, .74, .66), .05)
    k.ball((-.06, -.02, -.10), (.565, .62, .53), .02, op=1); k.ball((-.06, .14, .50), (.245, .36, .40), .02, op=1); k.cone((-.06, .0, .50), (-.06, .22, .50), .235, .235, .02, op=1)
    q = np.linspace(-.22, PI + .22, 11)
    for i in range(10):
        a, b = [(-.06 + np.cos(g) * .285, .20 + np.sin(g) * .30, .47) for g in (q[i], q[i + 1])]
        k.cone(a, b, .062, .062, .03)
    k.ball((-.06, -.04, .05), (.84, .115, .74), .06)
    V, T = k.skin(.019, 9500)
    V[:, 1] = np.maximum(V[:, 1], 0)
    V += (noise(V, 9) - .5)[:, None] * unit(V - [-.06, .1, -.1]) * .012
    def packed(P, N):
        r = np.hypot((P[:, 0] + .06), P[:, 2] + .10)
        c = SNOW(P, N)
        inside = (np.sqrt(((P[:, 0] + .06) / .60) ** 2 + ((P[:, 1]) / .65) ** 2 + ((P[:, 2] + .10) / .56) ** 2) < 1.02) & (P[:, 1] > .09)
        # Blocks of snow, one course over the other.
        row = np.floor(P[:, 1] / .135)
        g = np.arctan2(P[:, 0] + .06, P[:, 2] + .10) * 3.2 + row * .5
        seam = np.maximum(smooth(.014, .004, np.abs((P[:, 1] / .135 + .5) % 1 - .5) * .135), smooth(.014, .004, np.abs((g + .5) % 1 - .5) * .2)) * (P[:, 1] > .10) * (r > .3)
        c = mix(c, np.broadcast_to(tone('#a9c1dd'), P.shape), seam * .55 * ~inside)
        return np.where(inside[:, None], mix(c, np.broadcast_to(tone('#ffd59a'), P.shape), np.full(len(P), .62)), c)
    m.put((V, T), packed, 'matte', crease=180, edge=.3)
    # Warm inside: tatami, a red rug, a brazier with rice cakes, a cushion.
    m.put(lathe([[.52, .070], [.52, .088], [0, .090]], 36, flat=True), '#c9b46a', 'cloth', at=(-.06, 0, -.10), crease=50); m.put(lathe([[.40, .088], [.40, .100], [0, .101]], 40, flat=True), lambda P, N: np.where((np.abs(np.hypot(P[:, 0], P[:, 2]) - .34) < .02)[:, None], tone('#ffe3a0'), tone('#d8402f')), 'cloth', at=(-.06, 0, -.04), crease=50)
    m.put(lathe([[.10, .10], [.115, .11], [.13, .20], [.118, .205], [.105, .16], [0, .16]], 24, flat=True), '#4a4650', 'iron', at=(-.06, 0, -.06), crease=50); m.put(lathe([[.105, .175], [0, .19]], 20), '#ff8a3c', 'satin', at=(-.06, 0, -.06), crease=180, glow='#c8501c')
    for i in range(5):
        m.put(tube([[-.17, .208, -.12 + i * .03], [.05, .208, -.12 + i * .03]], .004, 4, 2), '#2f2a2e', 'iron', ao=0)
    for x, z in ((-.10, -.08), (-.01, -.03), (-.06, -.12)):
        m.put(ball((.032, .020, .026), 2), lambda P, N: mix(np.broadcast_to(tone('#fffaf0'), P.shape), np.broadcast_to(tone('#c98a4a'), P.shape), smooth(.008, .018, P[:, 1]) * .5), 'satin', at=(x, .222, z), crease=180)
    for x, z, c in ((-.33, .00, '#3f5fa8'), (.21, -.02, '#e0a63a')):
        m.put(box(.18, .045, .18, .020, 2), c, 'cloth', at=(x, .115, z), turn=(0, 20 * np.sign(x), 0))
    m.put(ball((.05, .05, .05), 2), '#ffe2a0', 'satin', at=(-.06, .52, -.12), crease=180, glow='#d8923a'); m.put(tube([[-.06, .56, -.12], [-.06, .62, -.12]], .004, 4, 2), INK, 'iron')
    # A little altar niche of snow blocks above the door: rope and paper.
    t = np.linspace(-1, 1, 13)
    twisted(m, np.stack([-.06 + t * .24, .585 - .045 * (1 - t ** 2) - .02, .545 + .02 * (1 - t ** 2)], 1), .020, 2, 9, '#dcc585', 34, 5)
    for x in (-.17, -.06, .05):
        shide(m, (x, .535 - .02 * (1 - abs(x + .06) * 5), .575), .075)
    # Lantern on its pole, icicles, a snow rabbit, lit snow lamps, firs.
    m.put(tube([[.68, .0, .34], [.68, .60, .34], [.71, .72, .36], [.79, .735, .40]], [.024, .021, .017, .012], 8, 14), wood('#6a4030', 1), 'wood', crease=180); snow(m, (.70, .725, .355), .055, .035, 2)
    m.put(tube([[.79, .735, .40], [.79, .66, .40]], .004, 4, 2), INK, 'iron'); paper_lantern(m, (.79, .555, .40), .085, .17, '#ffd08a', '#d98a3a', ribs=5, seal='#d8453b')
    snow(m, (.68, .02, .34), .15, .09, 5)
    k = Clay(); k.ball((.30, .125, .66), (.115, .080, .085), .02)
    m.put(k.skin(.012, 700), SNOW, 'matte', crease=180, edge=0)
    for q in (-1, 1):
        leaf(m, (.225, .185, .66 + q * .030), (.30, .285, .66 + q * .055), .030, '#5fa24f', '#2f6a3a', 1); m.put(ball(.013, 1), '#e0322f', 'glaze', at=(.200, .145, .66 + q * .040), crease=180)
    for x, z in ((-.50, .60), (-.66, .42)):  # small snow lamps
        m.put(lathe([[.085, .02], [.080, .12], [.060, .17], [.035, .18], [.030, .15], [.045, .06], [0, .05]], 18, flat=True), SNOW, 'matte', at=(x, .03, z), crease=60, edge=0); m.put(ball((.030, .042, .030), 1), '#ffe08a', 'satin', at=(x, .115, z), crease=180, glow='#e09a38', ao=0)
        m.put(lathe([[.036, 0], [.036, .003], [0, .004]], 14, flat=True), '#ffe6a4', 'satin', at=(x + .0, .12, z + .078), turn=(82, 0, 0), glow='#d98a2c', ao=0)
    for x, z, s in ((-.78, -.38, 1.0), (.66, -.42, .8)):
        for i, (r, h, y) in enumerate(((.13, .20, .06), (.105, .18, .19), (.075, .17, .31))):
            n = 40
            g = np.arange(n) * 2.4; w = np.sqrt((np.arange(n) + 1) / n)
            at = np.stack([x + np.cos(g) * r * s * .35 * w, s * (y + h * (1 - w * .8)), z + np.sin(g) * r * s * .35 * w], 1)
            spray(m, at, np.stack([np.cos(g), np.full(n, -.25), np.sin(g)], 1), .115 * s, .020, '#4f8a5f', '#275040', i, .15)
            snow(m, (x, s * (y + h * .82), z), r * .50 * s, .050 * s, i, detail=1)
    return m


def kotatsu(name):
    m = Model(name)
    # Tatami with green borders.
    for x in (-.375, .375):
        m.put(dense(box(.742, .035, 1.46, .008), .2), lambda P, N: mix(np.broadcast_to(tone('#b9ad62'), P.shape), np.broadcast_to(tone('#e3d99a'), P.shape), .5 + .5 * np.sin(P[:, 2] * 260)), 'cloth', at=(x, .018, 0), crease=50)
        for s in (-1, 1):
            m.put(box(.050, .038, 1.465, .008), '#2f6a4c', 'cloth', at=(x + s * .347, .0185, 0))
    # The quilt: from the table it falls in folds, printed with snow flowers.
    n, k = 97, 13
    a = np.linspace(0, TAU, n)
    sq = (np.abs(np.cos(a)) ** 5 + np.abs(np.sin(a)) ** 5) ** (-1 / 5)
    rows = []
    for v in np.linspace(0, 1, k):
        r = .425 + .235 * v ** 1.5
        fold = 1 + .035 * v * np.cos(a * 12 + 1.2 * np.sin(a * 3)) + .015 * v * np.cos(a * 7)
        rows.append(np.stack([np.cos(a) * sq * r * fold, .455 - .405 * v ** .92 + .004 * np.cos(a * 12), np.sin(a) * sq * r * fold], 1))
    V, T = np.concatenate(rows), grid_faces(k, n)
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (f * (V[T].mean(1) - [0, .2, 0])).sum() < 0:
        T = T[:, ::-1]
    V, T = weld(V, T)
    def quilt(P, N):
        c = mix(np.broadcast_to(tone('#1f3f86'), P.shape), np.broadcast_to(tone('#3f72c4'), P.shape), smooth(.05, .42, P[:, 1]))
        return np.where((P[:, 1] < .105)[:, None], mix(c, np.broadcast_to(tone('#f4e6c8'), P.shape), smooth(.105, .09, P[:, 1])), c)
    m.put((V, T), quilt, 'cloth', crease=180)
    for i in range(20):
        g = i * TAU / 20 + .08
        v = (.40, .68)[i % 2]
        sqg = (abs(np.cos(g)) ** 5 + abs(np.sin(g)) ** 5) ** (-1 / 5)
        r = .425 + .235 * v ** 1.5
        fold = 1 + .035 * v * np.cos(g * 12 + 1.2 * np.sin(g * 3)) + .015 * v * np.cos(g * 7)
        p = np.array([np.cos(g) * sqg * r * fold, .455 - .405 * v ** .92, np.sin(g) * sqg * r * fold])
        j = np.argmin(((V - p) ** 2).sum(1))
        side = np.array([np.sign(p[0]), 0, 0]) if abs(p[0]) > abs(p[2]) else np.array([0, 0, np.sign(p[2])])
        d = unit(side + [0, .32, 0])
        s = m.count
        for q in range(6):
            b = q * TAU / 6
            m.put(box(.0085, .050, .005, .001), '#f4f9ff', 'cloth', at=(np.sin(b) * .026, np.cos(b) * .026, 0), turn=(0, 0, -np.degrees(b)), ao=0, edge=0); m.put(ball((.010, .010, .004), 0), '#f4f9ff', 'cloth', at=(np.sin(b) * .046, np.cos(b) * .046, 0), ao=0, edge=0)
        yaw = np.degrees(np.arctan2(side[0], side[2]))
        for bit in m.bits[s:]:
            R = turned_by((0, yaw, 0)) @ turned_by((-20, 0, 0))
            bit['V'] = bit['V'] @ R.T + p + d * .010; bit['N'] = bit['N'] @ R.T
    # The table top, with a border and grain.
    m.put(box(.94, .050, .94, .018, 2, (5, 1, 5)), wood('#b8743f', 0, seed=2, grain=.34), 'wood', at=(0, .485, 0)); m.put(box(.80, .006, .80, .003, 1, (5, 1, 5)), wood('#cf8c52', 0, seed=5, grain=.34), 'wood', at=(0, .512, 0))
    for x, z, t, c, d in ((.80, .02, 6, '#f2c04a', '#c98a24'), (.02, .80, -8, '#e0453a', '#a32a2c')):
        V, T = box(.32, .090, .32, .042, 3, (4, 1, 4))
        V[:, 1] -= .022 * np.exp(-(V[:, 0] ** 2 + V[:, 2] ** 2) / .006) * (V[:, 1] > 0)
        m.put((V, T), fade(c, d, a=-.04, b=.04), 'cloth', at=(x, .080, z), turn=(0, t, 0), crease=180); m.put(ball((.014, .008, .014), 1), '#fff3da', 'cloth', at=(x, .100, z), crease=180)
        for q in range(4):
            g = q * TAU / 4 + PI / 4
            p = turned_by((0, t, 0)) @ np.array([np.cos(g) * .205, 0, np.sin(g) * .205])
            m.put(ball((.016, .020, .016), 1), '#fff3da', 'cloth', at=(x + p[0], .078, z + p[2]), crease=180)
    # Mandarins in a red bowl; one peeled on the table.
    m.put(lathe([[.055, 0], [.060, .008], [.150, .065], [.158, .078], [.148, .080], [.06, .025], [0, .02]], 34, flat=True), lambda P, N: np.where((P[:, 1] > .072)[:, None], tone(GOLD), tone('#b3282b')), 'lacquer', at=(.20, .515, -.16), crease=50)
    def mandarin(x, y, z, s=1.0, t=0):
        V, T = ico(2)
        V = V * [.066, .054, .066]
        V[:, 1] -= .012 * np.exp(-(V[:, 0] ** 2 + V[:, 2] ** 2) / .0004) * (V[:, 1] > 0)
        m.put((V, T), lambda P, N: mix(np.broadcast_to(tone('#e8751c'), P.shape), np.broadcast_to(tone('#ffae3e'), P.shape), smooth(-.05, .04, P[:, 1]) * .8 + noise(P, 90) * .2), 'satin', at=(x, y, z), turn=(t, t * 3, 0), size=s, crease=180); m.put(ball((.012, .006, .012), 1), '#4f7f3a', 'leaf', at=(x, y + .042 * s, z), crease=180)
        leaf(m, (x, y + .044 * s, z), (x + .055 * s, y + .062 * s, z + .02), .022 * s, '#5fa24f', '#2f6a3a', 1, lobes=1)
    for i in range(3):
        g = i * TAU / 3 + .3
        mandarin(.20 + np.cos(g) * .072, .592, -.16 + np.sin(g) * .072, 1, 8 * i)
    mandarin(.20, .672, -.16, .95); mandarin(.24, .568, .20, .85)
    for i in range(7):
        g = i * TAU / 7
        m.put(ball((.012, .017, .028), 1), '#ffb04a', 'satin', at=(.02 + np.cos(g) * .020, .532, .30 + np.sin(g) * .020), turn=(0, 90 - np.degrees(g), 0), crease=180)
    for i in range(5):
        g = i * TAU / 5
        m.put(ball((.022, .003, .034), 1), '#f08a2a', 'satin', at=(.02 + np.cos(g) * .055, .518, .30 + np.sin(g) * .055), turn=(8, 90 - np.degrees(g), 0), crease=180)
    teacup(m, .36, .515, .33, '#6f8f7a', '#4a6a58', 1.0)
    for i in range(2):  # steam
        q = np.linspace(0, 1, 9)
        m.put(tube(np.stack([.35 + i * .022 + .014 * np.sin(q * 7 + i * 2), .61 + q * .17, .33 + .010 * np.cos(q * 6)], 1), .006 * np.sin(PI * (q * .85 + .1)), 5, 14), '#ffffff', 'satin', crease=180, ao=0, glow='#4a4a4a')
    # The cat asleep, curled in a ring.
    k = Clay()
    g = np.linspace(.4, 4.9, 9)
    for i in range(8):
        a, b = [(-.20 + np.cos(t) * .098, .585, -.02 + np.sin(t) * .098) for t in (g[i], g[i + 1])]
        r = (.062, .078, .088, .092, .090, .082, .070, .055)[i]
        k.cone(a, b, r, r, .035, 'b')
    k.ball((-.20, .57, -.02), (.11, .055, .11), .03, 'b')
    k.ball((-.13, .595, .105), (.082, .070, .074), .025, 'h'); k.ball((-.115, .575, .160), (.036, .028, .030), .02, 'h')
    for s in (-1, 1):
        k.cone((-.13 + s * .045, .640, .095), (-.13 + s * .064, .700, .085), .028, .006, .012, 'h')
    k.limb([(-.16, .56, -.14), (-.05, .55, -.10), (.0, .548, .02), (-.03, .548, .12)], [.034, .032, .030, .024], .015, 't')
    k.ball((-.19, .545, .155), (.030, .022, .038), .012, 'b')
    V, T = k.skin(.0068, 5200)
    def calico(P, N):
        c = mix(np.broadcast_to(tone('#dfd3c6'), P.shape), np.broadcast_to(tone('#fffaf0'), P.shape), smooth(-.6, .3, N[:, 1]))
        g = noise(P + 1.7, 7.5)
        c = mix(c, np.broadcast_to(tone('#f0953f'), P.shape), smooth(.55, .60, g))
        c = mix(c, np.broadcast_to(tone('#4b3b38'), P.shape), smooth(.61, .65, noise(P + 8.2, 7.0)))
        tail = (P[:, 0] > -.06) & (P[:, 1] < .60) & (P[:, 2] < .10)
        c = np.where(tail[:, None], tone('#f0953f') * (1 - .18 * (np.sin(P[:, 2] * 110) > .3))[:, None], c)
        return c * (.97 + .06 * noise(P, 60))[:, None]
    m.put((V, T), calico, 'satin', crease=180, edge=.3)
    for s in (-1, 1):
        q = np.linspace(-1, 1, 7)
        m.put(tube(np.stack([-.13 + s * .036 + q * .016, .602 - .006 * (1 - q * q), .176 - np.abs(s * .036 + q * .016) * .30 + 0 * q], 1), .0035, 5, 9), INK, 'satin', crease=180, ao=0)
        m.put(plate([[-.014, 0], [.014, 0], [0, .034]], .006), '#ef8f8a', 'satin', at=(-.13 + s * .056, .648, .114), turn=(-10, 0, -s * 14), crease=40, ao=0)
        for w in (-1, 1):
            m.put(tube([[-.115 + s * .025, .578 + w * .006, .183], [-.115 + s * .085, .582 + w * .016, .165]], [.0018, .0008], 4, 3), INK, 'satin', ao=0)
    m.put(ball((.008, .006, .006), 1), '#e8716c', 'satin', at=(-.115, .588, .190), crease=180, ao=0)
    return m


D = 'decorazioni/'
MODELS = {D + 'path_sakura_picnic': picnic, D + 'path_sakura_tree': weeping, D + 'path_matsuri_goldfish': goldfish, D + 'path_matsuri_mikoshi': mikoshi,
          D + 'path_momiji_bridge': bridge, D + 'path_momiji_moonview': moonview, D + 'path_yuki_kamakura': kamakura, D + 'path_yuki_kotatsu': kotatsu}

"""Trophies of the games, of the shore and of the sky course, and the decorations won with the albums."""
from bits import *
from garden import koi, lily, STONE, lantern_body
from charms import daruma

FROST = '#c9d9ea'


def ghost(m, at, s=1.0):
    """The ghost of the island: a drop of cloth with a wavy hem, small hands, a paper triangle on its brow."""
    since = m.count
    n, k = 22, 40
    t = np.linspace(0, 1, n)
    a = np.linspace(0, TAU, k + 1)
    r = np.interp(t, [0, .06, .16, .34, .58, .84, 1], [.02, .16, .25, .285, .27, .30, .34])
    y = 1.0 - .86 * t
    rows = [np.stack([np.cos(a) * q * (1 + .10 * np.cos(a * 6) * v ** 4), y0 - .055 * np.cos(a * 6 + .5) * v ** 5, np.sin(a) * q * (1 + .10 * np.cos(a * 6) * v ** 4) - .05 * v ** 2], 1) for q, y0, v in zip(r, y, t)]
    V, T = np.concatenate(rows), grid_faces(n, k + 1)
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (f * (V[T].mean(1) - [0, .5, 0]))[:, [0, 2]].sum() < 0:
        T = T[:, ::-1]
    V, T = weld(V, T)
    body = lambda P, N: mix(np.broadcast_to(tone('#bfe3f4'), P.shape), np.broadcast_to(tone('#ffffff'), P.shape), smooth(.12, .55, P[:, 1]))
    m.put((V, T), body, 'satin', crease=180, glow='#2c3b44', edge=0); m.put((V, T[:, ::-1]), '#a8cfe4', 'satin', crease=180, edge=0)
    for q in (-1, 1):
        m.put(tube([[q * .20, .60, .12], [q * .29, .60, .24], [q * .24, .66, .32], [q * .22, .72, .34]], [.055, .052, .046, .036], 9, 10), body, 'satin', crease=180, glow='#2c3b44', edge=0)
        m.put(ball((.036, .050, .018), 2), INK, 'glaze', at=(q * .095, .755, .262), turn=(-6, q * 20, 0), crease=180, ao=0); m.put(ball(.012, 1), '#ffffff', 'glaze', at=(q * .095 + .012, .778, .280), ao=0)
        m.put(ball((.034, .020, .008), 1), '#ff9fae', 'satin', at=(q * .165, .69, .232), turn=(0, q * 34, 0), crease=180, ao=0, edge=0)
    m.put(ball((.022, .028, .012), 1), '#8a2f3f', 'satin', at=(0, .685, .285), crease=180, ao=0)
    m.put(plate([[-.075, 0], [.075, 0], [0, .13]], .010, .003), '#ffffff', 'matte', at=(0, .845, .225), turn=(-24, 0, 0), crease=30, ao=.2)
    m.put(tube([[np.cos(q) * .225, .862 + .012 * np.sin(q), np.sin(q) * .225] for q in np.linspace(0, TAU, 24)], .010, 6, 34), '#dfe7ee', 'cloth', crease=180)
    m.group(at=at, size=s, since=since)


def snowman(name):
    m = Model(name)
    white = lambda s: (lambda P, N: mix(np.broadcast_to(tone(FROST), P.shape), np.broadcast_to(tone('#ffffff'), P.shape), smooth(-.8, .5, N[:, 1])) * (.96 + .07 * noise(P * 1.0 + s, 26))[:, None])
    k = Clay()
    k.ball((0, .37, 0), (.445, .385, .435), .05); k.ball((0, .93, .01), (.315, .30, .305), .04)
    for i in range(10):
        a = i * TAU / 10 + .3
        k.ball((np.cos(a) * .40, .06, np.sin(a) * .40), (.13 + .03 * (i % 3), .075, .12), .06)
    V, T = k.skin(.017, 5200)
    V[:, 1] = np.maximum(V[:, 1], 0)
    V += (noise(V, 13) - .5)[:, None] * unit(V - [0, .5, 0]) * .012
    m.put((V, T), white(1), 'matte', crease=180, edge=0)
    # The knitted scarf: ribs of wool and a fringe.
    t = np.linspace(0, TAU, 41)
    def wool(P, N):
        a = np.arctan2(P[:, 0], P[:, 2])
        return mix(np.broadcast_to(tone('#a3252b'), P.shape), np.broadcast_to(tone('#ec5044'), P.shape), .5 + .5 * np.sin(a * 46 + P[:, 1] * 60))
    m.put(tube(np.stack([np.sin(t) * .265, .695 + .018 * np.cos(t), .012 + np.cos(t) * .258], 1), .062, 10, 96, squash=.9), wool, 'cloth', crease=180)
    f = lambda u, v: (.145 + (u - .5) * .135 + .02 * v, .69 - .35 * v, .275 + .15 * np.sin(np.minimum(v * 1.35, 1.0) * PI / 2) + .012 * np.cos(u * 3))
    m.put(sheet(f, 9, 26, .032), lambda P, N: np.where(((P[:, 1] > .40) & (P[:, 1] < .435) | (P[:, 1] > .455) & (P[:, 1] < .47))[:, None], tone('#ffe5a8'), mix(np.broadcast_to(tone('#a3252b'), P.shape), np.broadcast_to(tone('#ec5044'), P.shape), .5 + .5 * np.sin(P[:, 0] * 260))), 'cloth', crease=70)
    for i in range(7):
        x = .100 + i * .0205
        m.put(tube([[x, .345, .425], [x + .002, .305, .432]], [.009, .006], 5, 3), '#d8453b', 'cloth', crease=180)
    # Face: coal eyes, carrot, a smile of pebbles.
    F = lambda x, y: np.array([x, .93 + y, .01 + np.sqrt(max(1 - (x / .315) ** 2 - (y / .30) ** 2, 0)) * .305])
    for s in (-1, 1):
        p = F(s * .105, .065)
        m.put(ball((.036, .046, .020), 2), '#2a2830', 'glaze', at=p, turn=(0, s * 20, 0), crease=180, ao=0); m.put(ball(.010, 1), '#ffffff', 'glaze', at=p + [.010, .016, .020], ao=0)
        m.put(ball((.046, .028, .010), 1), '#ff9dac', 'satin', at=F(s * .185, -.015), turn=(0, s * 38, 0), crease=180, ao=0, edge=0)
        m.put(tube([F(s * .075, .150) + [0, 0, .004], F(s * .115, .158) + [0, 0, .004], F(s * .150, .132) + [0, 0, .004]], .009, 5, 6), '#4a3a34', 'wood', crease=180, ao=0)
    q = np.linspace(0, 1, 14)
    V, T = tube(np.stack([.010 * np.sin(q * 5), .935 - .015 * q, .30 + q * .215], 1), .043 * (1 - q) ** .8 + .003, 11, 14)
    m.put((V, T), lambda P, N: mix(np.broadcast_to(tone('#e8701f'), P.shape), np.broadcast_to(tone('#ffa648'), P.shape), .5 + .5 * np.sin(P[:, 2] * 170 + np.sin(P[:, 0] * 80))), 'satin', crease=180, ao=.3)
    for i in range(6):
        x = -.085 + i * .034
        m.put(rock((.0135, .0125, .010), i, 1), '#2a2830', 'satin', at=F(x, -.118 + 3.6 * x * x) + [0, 0, .003], crease=40, ao=0)
    for i, (y, z) in enumerate(((.55, .405), (.40, .448), (.25, .428))):
        m.put(lathe([[.030, 0], [.034, .006], [.030, .014], [.014, .012], [0, .012]], 14, flat=True), '#34303a', 'lacquer', at=(-.025, y, z - .012), turn=(80 - i * 12, 0, 0), crease=50)
    # Straw hat, woven, with a cap of snow.
    def straw(P, N):
        a = np.arctan2(P[:, 0], P[:, 2]); r = np.hypot(P[:, 0], P[:, 2])
        return mix(np.broadcast_to(tone('#b98a45'), P.shape), np.broadcast_to(tone('#f2d692'), P.shape), .5 + .35 * np.sin(a * 72) + .25 * np.sin(r * 130))
    hat = m.count
    m.put(lathe([[.17, .03], [.30, -.018], [.50, -.085], [.512, -.078], [.506, -.062], [.34, .045], [.16, .145], [.04, .195], [0, .20]], 72, flat=True), straw, 'cloth', crease=60)
    m.put(ring(.505, .012, 48, 6), '#a9793a', 'cloth', at=(0, -.073, 0), crease=180); m.put(ring(.285, .012, 40, 6), '#c8402f', 'cloth', at=(0, .078, 0), crease=180); m.put(ball((.030, .026, .030), 1), '#a9793a', 'cloth', at=(0, .205, 0), crease=180)
    snow(m, (.03, .125, .02), .235, .085, 3, detail=3); snow(m, (-.17, .045, .15), .12, .05, 5); snow(m, (.22, .035, -.14), .14, .05, 6)
    m.group(at=(0, 1.215, -.01), turn=(5, 0, -6), since=hat)
    bark = wood('#7a5440', None, grain=.4, seed=2)
    for s in (-1, 1):
        branchy(m, (s * .34, .56, .04), [(s * .74, .87, .11)], .028, .016, bark, seed=3 + s)
        for a, b in (((s * .60, .765, .09), (s * .745, .72, .16)), ((s * .68, .83, .10), (s * .70, .98, .08)), ((s * .55, .72, .08), (s * .60, .86, .03))):
            m.put(tube([a, (np.array(a) + b) / 2 + [0, .012, 0], b], [.015, .011, .006], 6, 6), bark, 'wood', crease=180)
        m.put(ball((.026, .012, .02), 1), '#ffffff', 'matte', at=(s * .60, .785, .09), crease=180, ao=0)
    m.put(tube([[.715, .735, .15], [.712, .69, .155]], .005, 4, 2), INK, 'iron', crease=180)
    paper_lantern(m, (.712, .575, .155), .098, .185, '#ffd996', '#d98a3a', ribs=6, seal='#d8453b')
    for x, z, r in ((-.42, .32, .13), (.36, -.34, .15), (.40, .30, .10)):
        snow(m, (x, .0, z), r, .10, int(x * 9 + 9))
    for i, (x, z) in enumerate(((-.36, .40), (-.30, .43))):  # nandina leaves and berries at its feet
        leaf(m, (x, .05, z), (x - .07 + i * .12, .13, z + .06), .035, '#4f8a4c', '#2f5f3a', i)
        m.put(ball(.018, 1), '#e0322f', 'glaze', at=(x + .03, .07, z + .03), crease=180)
    return m


def ghost_jar(name):
    m = Model(name)
    m.put(lathe([[.395, 0], [.425, .018], [.440, .050], [.415, .085], [.385, .100], [0, .100]], 48, flat=True), wood('#7c4a34', None, grain=.3, seed=3), 'wood', crease=50)
    m.put(ring(.428, .010, 48, 6), GOLD, 'gold', at=(0, .052, 0), crease=180)
    for i in range(8):
        a = i * TAU / 8
        m.put(ball((.016, .012, .006), 1), GOLD, 'gold', at=(np.sin(a) * .418, .085, np.cos(a) * .418), turn=(-50, np.degrees(a), 0), crease=180)
    # Inside: moss, pebbles and a lily that lights up.
    m.put(lathe([[.365, .10], [.36, .135], [.22, .160], [0, .168]], 36, 14), lambda P, N: mix(np.broadcast_to(tone('#3e7c6a'), P.shape), np.broadcast_to(tone('#8fd0a0'), P.shape), noise(P, 16)), 'leaf', crease=180, glow='#12332c')
    for i in range(9):
        a = i * 2.4; r = .20 + .12 * ((i * 7) % 5) / 5
        m.put(rock((.030, .020, .026), i, 1), '#bfe0ea', 'stone', at=(np.cos(a) * r, .155, np.sin(a) * r), crease=35, glow='#1d3a44')
    for i, (x, z, h) in enumerate(((-.24, .12, .13), (.25, .02, .16), (.17, -.22, .12), (-.17, -.2, .17))):
        m.put(tube([[x, .15, z], [x + .01, .15 + h * .6, z], [x + .03, .15 + h, z + .01]], .006, 5, 6), '#5fa88c', 'leaf', crease=180)
        m.put(lathe([[.012, -.030], [.028, -.018], [.026, .008], [.010, .020], [0, .022]], 10), '#c8f6ff', 'satin', at=(x + .03, .15 + h - .010, z + .01), crease=180, glow='#4aa9c0')
    ghost(m, (0, .165, .0), .68)
    for i in range(7):
        a = i * 2.3 + 1
        m.put(ball(.013 + .004 * (i % 2), 1), '#d6fbff', 'satin', at=(np.sin(a) * .29, .35 + i * .085, np.cos(a) * .24), crease=180, glow='#6fdcf0', ao=0)
    # The glass: one thin pane, its rims and the reflections.
    m.materials['ghost-glass'] = dict(rough=.05, metal=0, alpha=.22); m.materials['ghost-shine'] = dict(rough=.05, metal=0, alpha=.45)
    prof = [[.385, .100], [.420, .125], [.432, .20], [.436, .45], [.430, .72], [.395, .88], [.365, .955]]
    m.put(lathe(prof, 40, flat=True), '#c8f1fb', 'ghost-glass', crease=180, ao=0, edge=0)
    for y, r in ((.105, .398), (.958, .368)):
        m.put(ring(r, .012, 48, 6), '#e4faff', 'glaze', at=(0, y, 0), crease=180, glow='#3b5f69')
    for a0, w, y0, y1 in ((.62, .15, .24, .80), (.92, .05, .30, .72), (3.6, .12, .30, .78)):
        def streak(u, v, a0=a0, w=w, y0=y0, y1=y1):
            y = y0 + (y1 - y0) * v
            r = np.interp(y, [p[1] for p in prof], [p[0] for p in prof]) + .004
            a = a0 + (u - .5) * w * np.sin(PI * np.clip(v * .9 + .05, 0, 1)) ** .4
            return np.sin(a) * r, y, np.cos(a) * r
        m.put(sheet(streak, 4, 12, .003), '#ffffff', 'ghost-shine', crease=180, ao=0, edge=0)
    # Cloth over the lid, tied with a rope, and the paper that keeps it shut.
    n = 72
    a = np.linspace(0, TAU, n + 1)
    rows = []
    for r, y, w in ((0, 1.150, 0), (.12, 1.146, 0), (.25, 1.120, 0), (.345, 1.065, .1), (.392, 1.00, .3), (.395, .965, .5), (.440, .905, 1.0), (.462, .860, 1.4)):
        q = 1 + .030 * w * np.cos(a * 14 + .7 * np.sin(a * 3))
        rows.append(np.stack([np.sin(a) * r * q, y - .012 * w * np.cos(a * 14 + 1), np.cos(a) * r * q], 1))
    V, T = weld(np.concatenate(rows), grid_faces(len(rows), n + 1))
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (f * (V[T].mean(1) - [0, .8, 0])).sum() < 0:
        T = T[:, ::-1]
    def cloth(P, N):
        a = np.arctan2(P[:, 0], P[:, 2]); r = np.hypot(P[:, 0], P[:, 2])
        c = mix(np.broadcast_to(tone('#b32a2f'), P.shape), np.broadcast_to(tone('#e8523f'), P.shape), smooth(.86, 1.12, P[:, 1]))
        return mix(c, np.broadcast_to(tone('#ffe3a0'), P.shape), smooth(.010, .004, np.abs(r - .30)) * (P[:, 1] > 1) + smooth(.878, .870, P[:, 1]))
    m.put((V, T), cloth, 'cloth', crease=180); m.put((V, T[:, ::-1]), '#7c1f26', 'cloth', crease=180)
    t = np.linspace(0, TAU, 33)
    twisted(m, np.stack([np.sin(t) * .402, np.full(33, .972), np.cos(t) * .402], 1), .024, 2, 26, '#ead7a4', 90, 5)
    for s in (-1, 1):
        q = np.linspace(0, 1, 12)
        twisted(m, np.stack([s * (.02 + .125 * np.sin(PI * q)), .985 + .075 * np.sin(TAU * q) , .425 + .020 * np.sin(PI * q)], 1), .016, 2, 5, '#ead7a4', 22, 5)
        twisted(m, [[s * .02, .98, .430], [s * .06, .90, .475], [s * .05, .82, .470]], .014, 2, 4, '#ead7a4', 14, 5)
        m.put(lathe([[.026, -.05], [.020, -.02], [.008, 0]], 9), '#ead7a4', 'cloth', at=(s * .05, .815, .470), crease=180)
    f = lambda u, v: ((u - .5) * .125, 1.10 - .20 * v, .345 + .115 * smooth(0, .65, v) + .012 * np.sin(v * 7))
    m.put(sheet(f, 5, 16, .007), '#fff6da', 'matte', at=(0, 0, .004), crease=70)
    m.put(ring(.030, .006, 20, 5), '#d8362f', 'matte', at=(0, .952, .474), turn=(90, 0, 0), crease=180, ao=0)
    for y in (1.005, .912):
        m.put(box(.055 if y < 1 else .07, .010, .004, .001), '#d8362f', 'matte', at=(0, y, .474 if y < .98 else .462), ao=0)
    return m


def hill_flag(name):
    m = Model(name)
    # A round hill with a soft foot: the lawn goes up, it is not a cake on a plate.
    H = .34
    out = lambda b: .74 * (1 + .05 * np.cos(b * 3 + 2) + .035 * np.cos(b * 5 + 4))
    high = lambda x, z: H * (1 - smooth(.08, 1, np.hypot(x, z) / out(np.arctan2(z, x)))) + .020 * np.sin(x * 7 + 1) * np.sin(z * 6) * smooth(1, .6, np.hypot(x, z) / .74)
    n, k = 22, 64
    q, b = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, TAU, k + 1), indexing='ij')
    x, z = np.cos(b) * out(b) * q, np.sin(b) * out(b) * q
    V, T = weld(np.stack([x, high(x, z), z], -1).reshape(-1, 3), grid_faces(n, k + 1))
    T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    T = np.where(f[:, 1:2] < 0, T[:, ::-1], T)
    def lawn(P, N):
        c = mix(np.broadcast_to(GRASS_DARK, P.shape), np.broadcast_to(GRASS, P.shape), np.clip(.25 + P[:, 1] / H * .6 + (noise(P * [1, 0, 1] + 3, 5) - .5) * .7, 0, 1))
        return mix(c, np.broadcast_to(GRASS_LIGHT, P.shape), smooth(.55, .9, noise(P * [1, 0, 1], 9)) * .6)
    m.put(dense((V, T), .05), lawn, 'leaf', crease=180, edge=0)
    rng = np.random.default_rng(4)
    # Boulders that come out of the side, and a path of slabs that climbs to the pole.
    for i, (b, r, s) in enumerate(((.35, .60, .20), (.62, .66, .12), (2.35, .58, .23), (2.75, .66, .13), (3.9, .62, .17), (4.15, .52, .10), (5.35, .60, .21), (5.70, .67, .12))):
        px, pz = np.cos(b) * r, np.sin(b) * r
        lay(m, boulder(rng, 11, 3), (px, high(px, pz) + s * .12, pz), (s * 1.15, s * .8, s), (0, PI / 2 - b, 0), tone(('#b9b8b0', '#a9aaa6', '#c6c3b8')[i % 3]), .45, whole=True, alone=True, top=1)
    for i, (px, pz) in enumerate(((.06, .68), (-.03, .56), (.05, .45), (-.02, .34), (.03, .23), (-.01, .13))):
        lean = np.degrees(np.arctan2(high(px, pz - .05) - high(px, pz + .05), .10))
        m.put(rock((.080, .020, .052), i + 20, 2), stone('#cfcabd', seed=i, vary=.2), 'stone', at=(px, high(px, pz) + .006, pz), turn=(lean, i * 9 - 20, 0), crease=35)
    spots = []
    while len(spots) < 74:
        px, pz = rng.uniform(-.74, .74, 2)
        if .06 < np.hypot(px, pz) < .72 and not (abs(px) < .11 and pz > 0):
            spots.append((px, float(high(px, pz)), pz))
    tufts(m, spots, 3, .062, 6)
    for i in range(18):
        px, py, pz = spots[i * 4]
        c = (('#ffffff', '#f3c94f'), ('#ffd0de', '#e2688f'), ('#fff0a8', '#e09a2c'))[i % 3]
        m.put(tube([[px, py, pz], [px + .004, py + .045, pz]], .0028, 4, 3, caps=False), '#6fa04e', 'leaf', ao=.3)
        blossom(m, (px + .004, py + .047, pz), (px * .5, 1, pz * .5 + .2), .024, c[0], c[1], cup=.2, stamens=False, seed=i)
    # The pole and the banner of the king of the hill.
    m.put(tube([[0, .30, 0], [0, 1.36, 0]], [.026, .020], 10, 8), wood('#6d4432', 1, grain=.3), 'wood', crease=60)
    for y in (.42, .60, 1.28):
        m.put(ring(.026, .006, 16, 5), GOLD, 'gold', at=(0, y, 0), crease=180)
    m.put(lathe([[.030, 0], [.036, .012], [.016, .026], [.034, .055], [.030, .080], [0, .105]], 14, 18), GOLD, 'gold', at=(0, 1.355, 0), crease=180)
    m.put(tube([[-.03, 1.30, 0], [.42, 1.30, 0]], .011, 7, 3), wood('#6d4432', 0), 'wood', crease=60); m.put(ball(.018, 1), GOLD, 'gold', at=(.43, 1.30, 0), crease=180)
    def flag(u, v):
        x = .035 + .36 * u
        y = 1.29 - .56 * v + .075 * smooth(.80, 1, v) * (1 - np.abs(u - .5) * 2)
        return x, y, .030 * np.sin(v * 6 + u * 2) * (v * .8 + .2) + .015 * np.sin(u * 5)
    def red(P, N):
        u, v = (P[:, 0] - .035) / .36, (1.29 - P[:, 1]) / .56
        edge = np.minimum(np.minimum(u, 1 - u) * .36, v * .56)
        c = mix(np.broadcast_to(tone('#e0382f'), P.shape), np.broadcast_to(tone('#99202a'), P.shape), smooth(0, 1.1, v))
        return mix(c, np.broadcast_to(tone(GOLD), P.shape), smooth(.030, .024, edge) * smooth(.012, .018, edge))
    m.put(sheet(flag, 33, 40, .008), red, 'cloth', crease=70)
    crown = np.array([[-.095, -.055], [.095, -.055], [.115, .065], [.055, .010], [0, .085], [-.055, .010], [-.115, .065]])
    for z, t in ((.012, 0), (-.012, 180)):
        zz = .030 * np.sin(.42 * 6 + 1) * .55 + .009
        m.put(plate(crown, .007, .002), '#ffe08a', 'gold', at=(.215, 1.055, zz + z), turn=(-4, t, 0), crease=30, ao=.2)
        for x, y in ((-.115, .072), (0, .094), (.115, .072)):
            m.put(ball((.014, .014, .007), 1), '#ffe08a', 'gold', at=(.215 + x, 1.055 + y, zz + z), crease=180, ao=0)
    for i in range(9):
        x = .055 + i * .040
        y = .735 + .075 * (1 - abs((x - .035) / .36 - .5) * 2)
        z = .030 * np.sin(6 + (x - .035) / .36 * 2) + .015 * np.sin((x - .035) / .36 * 5)
        m.put(tube([[x, y, z], [x, y - .035, z + .004]], [.007, .009], 5, 2), GOLD, 'cloth', crease=180)
    m.put(tube([[.02, 1.31, 0], [.06, 1.20, .05], [.03, 1.05, .055], [.055, .93, .05]], .008, 6, 14), '#ffe9b8', 'cloth', crease=180); m.put(lathe([[.020, -.05], [.015, -.02], [.006, 0]], 8), GOLD, 'cloth', at=(.055, .93, .05), crease=180)
    return m


def cup(name):
    m = Model(name)
    for w, h, d, y, c in ((.74, .085, .58, .043, '#2c1f27'), (.64, .055, .49, .113, '#4a2f3a'), (.56, .150, .42, .213, '#33222b')):
        m.put(box(w, h, d, .016, 2, (4, 1, 4)), wood(c, 0, grain=.16, seed=y), 'lacquer', at=(0, y, 0))
    for w, d, y in ((.655, .505, .087), (.575, .435, .143), (.575, .435, .285)):
        for z in (-1, 1):
            m.put(box(w, .010, .010, .003), GOLD, 'gold', at=(0, y, z * d / 2))
        for x in (-1, 1):
            m.put(box(.010, .010, d, .003), GOLD, 'gold', at=(x * w / 2, y, 0))
    m.put(box(.34, .092, .014, .006, 1), '#ffe9a4', 'gold', at=(0, .213, .214))
    for i in range(3):  # three shapes for the games: hill, ghost, bomb
        x = (i - 1) * .095
        m.put(ring(.030, .004, 20, 5), '#b57f2a', 'gold', at=(x, .213, .223), turn=(90, 0, 0), crease=180, ao=0)
    m.put(plate([[-.020, -.012], [.020, -.012], [0, .020]], .005), '#b57f2a', 'gold', at=(-.095, .213, .224), ao=0); m.put(ball((.014, .018, .004), 1), '#b57f2a', 'gold', at=(0, .213, .224), ao=0); m.put(ball((.017, .017, .004), 1), '#b57f2a', 'gold', at=(.095, .209, .224), ao=0)
    bright = lambda P, N: mix(np.broadcast_to(tone('#c98a2a'), P.shape), np.broadcast_to(tone('#ffe48f'), P.shape), smooth(.3, 1.2, P[:, 1]))
    m.put(lathe([[.200, .290], [.205, .305], [.180, .325], [.095, .360], [.052, .42], [.046, .50], [.085, .525], [.088, .545], [.050, .565], [.060, .60]], 48, flat=True), bright, 'gold', crease=50)
    for i in range(12):
        a = i * TAU / 12
        m.put(ball((.022, .010, .040), 1), '#ffdf85', 'gold', at=(np.sin(a) * .135, .342, np.cos(a) * .135), turn=(26, np.degrees(a), 0), crease=180)
    m.put(lathe([[.050, .585], [.150, .625], [.255, .715], [.320, .85], [.345, 1.0], [.350, 1.12], [.372, 1.165], [.378, 1.180], [.362, 1.188], [.336, 1.14], [.330, 1.0], [.300, .86], [.2, .74], [0, .70]], 64, flat=True), bright, 'gold', crease=60)
    # Gadroons around the bowl, a band of waves, laurels.
    for i in range(20):
        a = i * TAU / 20
        q = np.linspace(0, 1, 9)
        rr = np.interp(q, [0, .35, .7, 1], [.075, .19, .268, .312]); yy = np.interp(q, [0, .35, .7, 1], [.602, .655, .735, .835])
        m.put(tube(np.stack([np.sin(a) * rr, yy, np.cos(a) * rr], 1), .021 * np.sin(PI * (q * .85 + .12)) ** .6, 7, 10), '#f6cd66', 'gold', crease=180, ao=.7)
    for y, r in ((.865, .326), (1.085, .3535)):
        m.put(ring(r, .008, 60, 6), '#fff0b4', 'gold', at=(0, y, 0), crease=180)
    for s in (-1, 1):
        m.put(tube([[s * .335, 1.07, 0], [s * .47, 1.13, 0], [s * .585, 1.06, 0], [s * .575, .90, 0], [s * .46, .80, 0], [s * .35, .775, 0], [s * .295, .80, 0]], [.030, .034, .034, .030, .028, .024, .016], 10, 34), bright, 'gold', crease=180)
        m.put(tube([[s * .585, 1.06, 0], [s * .625, 1.12, 0], [s * .600, 1.17, 0], [s * .565, 1.15, 0]], [.022, .018, .014, .010], 7, 14), bright, 'gold', crease=180); m.put(ball(.022, 2), '#ff6b5c', 'glaze', at=(s * .585, 1.055, .030), crease=180)
        for i in range(6):
            t = i / 5
            a = s * (.95 - t * .82); r = .341
            y = .885 + .13 * np.sin(t * PI * .55)
            m.put(ball((.030, .013, .008), 1), '#fff3c0', 'gold', at=(np.sin(a) * r, y + .014, np.cos(a) * r), turn=(0, np.degrees(a), s * (60 - 40 * t)), crease=180, ao=.4); m.put(ball((.026, .011, .008), 1), '#fff3c0', 'gold', at=(np.sin(a) * r, y - .012, np.cos(a) * r), turn=(0, np.degrees(a), s * (-30 - 30 * t)), crease=180, ao=.4)
    crown = np.array([[-.075, -.045], [.075, -.045], [.095, .060], [.045, .012], [0, .080], [-.045, .012], [-.095, .060]])
    m.put(plate(crown, .022, .006), '#fff3c0', 'gold', at=(0, .965, .352), turn=(-7, 0, 0), crease=30, ao=.4)
    for x, y in ((-.095, .066), (0, .088), (.095, .066)):
        m.put(ball(.013, 1), '#ff6b5c', 'glaze', at=(x, .965 + y, .354), crease=180, ao=0)
    # Tokens heaped inside, and the star.
    rng = np.random.default_rng(6)
    col = [('#ff9fb8', '#d95a80'), ('#97e8cf', '#3fa88a'), ('#ffe08a', '#d9992c'), ('#a9c8ff', '#5a82d0')]
    for i in range(22):
        a, r = i * 2.4, .26 * np.sqrt((i % 11 + .5) / 11)
        c, d = col[i % 4]
        y = 1.115 + .10 * (1 - (r / .27) ** 2) + .02 * (i > 10)
        q = m.count
        m.put(lathe([[.070, 0], [.076, .006], [.076, .016], [.070, .022], [.054, .022], [.052, .017], [0, .017]], 20, flat=True), c, 'satin', crease=50, ao=.7)
        o = np.array([[np.sin(k * TAU / 10) * (.034 if k % 2 == 0 else .015), np.cos(k * TAU / 10) * (.034 if k % 2 == 0 else .015)] for k in range(10)])
        m.put(plate(o, .006), d, 'satin', at=(0, .019, 0), turn=(-90, 0, 0), ao=0)
        m.group(at=(np.cos(a) * r, y, np.sin(a) * r), turn=(rng.uniform(-28, 28), i * 50, rng.uniform(-28, 28)), since=q)
    o = np.array([[np.sin(k * TAU / 10) * (.185 if k % 2 == 0 else .088), np.cos(k * TAU / 10) * (.185 if k % 2 == 0 else .088)] for k in range(10)])
    V = np.concatenate([np.column_stack([o, np.zeros(10)]), [[0, 0, .055], [0, 0, -.055]]])
    T = np.concatenate([[[k, 10, (k + 1) % 10], [k, (k + 1) % 10, 11]] for k in range(10)])
    f = np.cross(V[T[0, 1]] - V[T[0, 0]], V[T[0, 2]] - V[T[0, 0]])
    m.put((V, T if f[2] > 0 else T[:, ::-1]), '#fff2b0', 'gold', at=(0, 1.375, 0), crease=10, glow='#8a6420', ao=0)
    for s, c in ((-1, '#e4473c'), (1, '#fff4dc')):  # ribbons
        m.put(sheet(lambda u, v, s=s: (s * (.075 + .20 * v + .03 * np.sin(v * 6)) + (u - .5) * .05, .545 - .30 * v, .06 + .20 * v ** .6 + .02 * np.sin(v * 8 + s)), 4, 20, .006), c, 'cloth', crease=70)
        m.put(tube([[0, .545, .075], [s * .07, .585, .10], [s * .105, .555, .095], [s * .06, .525, .09], [0, .545, .075]], .013, 7, 18, squash=.7), c, 'cloth', crease=180)
    m.put(ball((.024, .020, .018), 1), '#e4473c', 'cloth', at=(0, .547, .092), crease=180)
    return m


def gyotaku(name):
    m = Model(name)
    w = lambda ax, s=0: wood('#5d3b2e', ax, seed=s, grain=.28)
    for x in (-.60, .60):
        m.put(box(.085, 1.46, .085, .016, 1, (1, 8, 1)), w(1, x), 'wood', at=(x, .73, 0)); m.put(rock((.10, .055, .10), int(x * 5 + 5), 2), stone(STONE, moss=.4, seed=3), 'stone', at=(x, .015, 0), crease=35)
        m.put(box(.05, .30, .055, .012), w(1), 'wood', at=(x, .16, .085), turn=(-22, 0, 0)); m.put(box(.05, .30, .055, .012), w(1), 'wood', at=(x, .16, -.085), turn=(22, 0, 0))
        for y in (.42, 1.32):
            rope(m, (x, y, 0), .062, 3, .012)
    m.put(box(1.48, .080, .070, .014, 1, (8, 1, 1)), w(0, 1), 'wood', at=(0, .42, 0)); m.put(box(1.48, .080, .070, .014, 1, (8, 1, 1)), w(0, 2), 'wood', at=(0, 1.325, 0))
    for s in (-1, 1):
        for y in (.42, 1.325):
            m.put(box(.018, .092, .082, .004), GOLD, 'brass', at=(s * .745, y, 0))
    since = m.count
    gable(m, .85, .185, 1.475, .115, '#b8443a', '#6a3a2e', .022, 21, 3, curve=.15, ridge='#7c2a27')
    # Paper on its board, the ink print of a great fish.
    m.put(box(1.13, .80, .026, .008, 1), wood('#c79a63', 1, seed=4), 'wood', at=(0, .872, -.012))
    curl = lambda u, v: ((u - .5) * 1.06, .505 + .735 * v, .012 + .010 * np.sin(u * 7 + v * 3) * np.abs(v - .5) + .035 * smooth(.10, 0, v) * (1 - u) ** 2)
    m.put(sheet(curl, 26, 18, .006), lambda P, N: mix(np.broadcast_to(tone('#efe0bf'), P.shape), np.broadcast_to(tone('#fffaf0'), P.shape), noise(P * [1, 1, .1], 7)) * (1 - .10 * smooth(.40, .55, np.abs(P[:, 0])))[:, None], 'matte', crease=60)
    ink = lambda P, N: mix(np.broadcast_to(tone('#23242c'), P.shape), np.broadcast_to(tone('#6c6f78'), P.shape), smooth(.52, .80, noise(P * [1.0, 2.2, 1], 26)))
    t = np.linspace(0, 1, 30)
    top = .165 * np.sin(PI * t ** .72) ** .85; low = -.155 * np.sin(PI * t ** .80) ** .9
    body = np.concatenate([np.column_stack([.40 - t * .70, top]), np.column_stack([.40 - t[::-1] * .70, low[::-1]])[1:-1]])
    fishy = m.count
    m.put(dense(plate(body, .006, .002), .055), ink, 'matte', crease=30, ao=0)
    m.put(dense(plate([[-.26, .02], [-.36, .10], [-.47, .185], [-.43, .06], [-.415, 0], [-.43, -.06], [-.48, -.175], [-.36, -.09], [-.26, -.02]], .006, .002), .06), ink, 'matte', crease=30, ao=0)
    for o in ([[.20, .15], [.10, .255], [-.02, .25], [-.12, .20], [-.15, .115], [.0, .15]], [[.10, -.13], [.03, -.225], [-.05, -.21], [-.02, -.135]], [[-.10, -.10], [-.17, -.19], [-.21, -.16], [-.19, -.075]]):
        m.put(dense(plate(o, .006, .002), .06), ink, 'matte', crease=30, ao=0)
    pale = '#f6ecd4'
    for i in range(6):  # rays of the fins, and scales left white by the paper
        x = .15 - i * .050
        m.put(tube([[x, .150 - .004 * i, .005], [x - .045, .235 - .012 * i, .005]], .0025, 4, 2), pale, 'matte', ao=0)
        m.put(tube([[-.30, .010 * (i - 2.5), .005], [-.435, .052 * (i - 2.5), .005]], .0025, 4, 2), pale, 'matte', ao=0)
    for r in range(5):
        for i in range(9 - abs(r - 2)):
            x, y = .165 - i * .046 - (r % 2) * .023, .075 - r * .040
            q = np.linspace(-1.1, 1.1, 6)
            m.put(tube(np.stack([x - np.cos(q) * .020, y + np.sin(q) * .019, np.full(6, .005)], 1), .0026, 4, 6, caps=False), pale, 'matte', ao=0)
    m.put(tube([[.235, .105, .005], [.200, .03, .005], [.225, -.075, .005]], .004, 4, 8), pale, 'matte', ao=0); m.put(tube([[.395, -.012, .005], [.345, -.030, .005], [.325, -.022, .005]], .0035, 4, 5), pale, 'matte', ao=0)
    m.put(lathe([[.026, 0], [.026, .004], [0, .005]], 18, flat=True), pale, 'matte', at=(.300, .045, .003), turn=(90, 0, 0), ao=0); m.put(lathe([[.012, 0], [.012, .004], [0, .005]], 12, flat=True), '#1d1d24', 'satin', at=(.302, .045, .006), turn=(90, 0, 0), ao=0)
    m.group(at=(0, .885, .021), turn=(0, 0, 5), size=1.05, since=fishy)
    # A red seal with a wave, a brush and an ink stone at the foot.
    m.put(box(.090, .090, .005, .002), '#d0302c', 'matte', at=(.425, .585, .020), turn=(0, 0, -3), ao=0)
    for i in range(2):
        q = np.linspace(0, 1, 9)
        m.put(tube(np.stack([.392 + q * .066, .600 - i * .030 + .009 * np.sin(q * TAU * 1.0), np.full(9, .024)], 1), .004, 4, 10), '#fff3e0', 'matte', ao=0)
    for x in (-.40, 0, .40):
        m.put(box(.040, .060, .030, .006), '#d8a24a', 'brass', at=(x, 1.262, .012))
    m.put(tube([[.42, .465, .055], [.62, .478, .07]], [.012, .009], 7, 4), wood('#d9b06c', 0), 'wood', crease=60); m.put(lathe([[.012, 0], [.017, .025], [.010, .055], [0, .075]], 9), '#26242c', 'cloth', at=(.42, .465, .055), turn=(0, 0, 90), crease=180)
    m.put(box(.15, .035, .10, .010, 1), '#3b3b45', 'stone', at=(.15, .478, .055)); m.put(ball((.050, .006, .032), 2), '#15151b', 'glaze', at=(.15, .494, .055), crease=180, ao=0)
    paper_lantern(m, (-.70, 1.17, .10), .070, .15, '#ffdca0', '#c98a42', ribs=5, seal='#d8453b'); m.put(tube([[-.70, 1.31, .02], [-.70, 1.255, .10]], .005, 4, 2), INK, 'iron', crease=180)
    tufts(m, [(-.68, .01, .10), (.68, .01, -.10), (.50, .01, .10)], 2, .09, 6)
    return m


def bronze(P, N):
    c = mix(np.broadcast_to(tone('#8f6a35'), P.shape), np.broadcast_to(tone('#e2bd6c'), P.shape), smooth(.45, 1.15, P[:, 1]))
    return mix(c, np.broadcast_to(tone('#6fa58c'), P.shape), smooth(.52, .74, noise(P * [1, .7, 1], 8)) * smooth(1.1, .55, P[:, 1]) * .75)


def sky_bell(name):
    m = Model(name)
    k = Clay()
    for x, h, z, r in ((0, .13, 0, .36), (-.42, .11, .10, .25), (.44, .10, .06, .25), (.17, .10, .32, .23), (-.18, .10, -.30, .24), (.25, .10, -.28, .22), (-.22, .10, .34, .20), (.58, .06, -.12, .15), (-.58, .06, -.10, .15), (0, .06, .46, .14)):
        k.ball((x, h, z), (r * 1.12, r * .60, r * 1.05), .05)
    V, T = k.skin(.02, 4200)
    V[:, 1] = np.minimum(V[:, 1], .245 + .02 * noise(V, 6))
    m.put((V, T), lambda P, N: mix(np.broadcast_to(tone('#a9c8ec'), P.shape), np.broadcast_to(tone('#ffffff'), P.shape), smooth(-.7, .45, N[:, 1])), 'matte', crease=180, glow='#1c2632', edge=0)
    S = .86
    since = m.count
    for i in range(3):
        m.put(box(1.26 - i * .08, .055, .80 - i * .08, .014, 1, (6, 1, 4)), stone('#c9c5ba', moss=.15, seed=i), 'stone', at=(0, .028 + i * .05, 0))
    red, dark = '#cf3f30', '#8f2a27'
    for x in (-1, 1):
        for z in (-1, 1):
            m.put(tube([[x * .53, .14, z * .32], [x * .46, 1.56, z * .245]], [.050, .042], 14, 9), fade(red, dark, a=.1, b=.9), 'lacquer', crease=60)
            m.put(lathe([[.080, 0], [.086, .02], [.078, .07], [.055, .09]], 14, flat=True), '#3a343c', 'lacquer', at=(x * .53, .13, z * .32), crease=50); m.put(ring(.052, .007, 16, 5), GOLD, 'gold', at=(x * .52, .245, z * .310), crease=180)
        m.put(box(.055, .065, .72, .012), wood(red, 2, grain=.1), 'lacquer', at=(x * .47, 1.40, 0)); m.put(box(.05, .055, .66, .012), wood(red, 2, grain=.1), 'lacquer', at=(x * .50, .42, 0))
    for z in (-.25, .25):
        m.put(box(1.18, .075, .065, .014, 1, (6, 1, 1)), wood(red, 0, grain=.1), 'lacquer', at=(0, 1.50, z)); m.put(box(1.06, .05, .05, .012), wood(red, 0, grain=.1), 'lacquer', at=(0, 1.36, z * 1.02))
        for x in (-.60, .60):
            m.put(box(.014, .085, .075, .004), GOLD, 'gold', at=(x, 1.50, z))
        for x in (-.24, 0, .24):  # little struts under the roof
            m.put(box(.07, .05, .05, .012), '#f3e2bd', 'matte', at=(x, 1.435, z)); m.put(box(.13, .022, .055, .008), GOLD, 'gold', at=(x, 1.462, z))
    m.put(box(.085, .095, .62, .014), wood('#7a4632', 2), 'wood', at=(0, 1.505, 0))
    roof = m.count
    gable(m, .82, .54, 1.545, .33, '#4f8796', '#8a3a2e', .032, 18, 5, curve=.32, ridge='#2f5563')
    for s in (-1, 1):
        m.put(plate([[-.30, 0], [.30, 0], [0, .20]], .025, .004), wood('#f0dcb4', 0), 'wood', at=(s * .66, 1.56, 0), turn=(0, 90, 0), crease=30); m.put(ring(.045, .009, 18, 6), GOLD, 'gold', at=(s * .68, 1.64, 0), turn=(0, 0, 90), crease=180)
        m.put(tube([[s * .82, 1.90, 0], [s * .90, 1.93, 0], [s * .93, 2.00, 0], [s * .89, 2.02, 0]], [.030, .024, .015, .008], 8, 12), GOLD, 'gold', crease=180)
        for z in (-1, 1):  # wind bells on the corners
            m.put(tube([[s * .80, 1.55, z * .53], [s * .80, 1.49, z * .53]], .004, 4, 2), INK, 'iron'); m.put(lathe([[.030, -.055], [.026, -.02], [.010, 0], [0, .002]], 10), GOLD, 'gold', at=(s * .80, 1.492, z * .53), crease=180)
    # The bell: bands, bosses, a boss for the log, the dragon it hangs from.
    m.put(lathe([[.292, .60], [.315, .605], [.318, .640], [.300, .672], [.282, .70], [.272, .86], [.262, 1.02], [.240, 1.16], [.190, 1.26], [.10, 1.315], [0, 1.325]], 44, 26), bronze, 'brass', crease=180); m.put(lathe([[.282, .60], [.26, .72], [.2, .95], [0, 1.1]][::-1], 30, flat=True), '#2f3a34', 'brass', crease=180)
    for y, r in ((.625, .3195), (.735, .2815), (.900, .2725), (1.075, .2585), (1.165, .241)):
        m.put(ring(r, .0085, 56, 6), '#f3d48c', 'brass', at=(0, y, 0), crease=180)
    for i in range(4):
        a = i * TAU / 4 + PI / 4
        q = np.linspace(.74, 1.16, 9)
        for d in (-.05, .05):
            r = np.interp(q, [.7, .86, 1.02, 1.16], [.282, .272, .262, .240]) + .002
            m.put(tube(np.stack([np.sin(a + d) * r, q, np.cos(a + d) * r], 1), .006, 5, 10), '#f3d48c', 'brass', crease=180)
    for r_ in range(2):
        for i in range(24):
            a = i * TAU / 24 + .13
            if min(abs(((a - PI / 4) % (TAU / 4))), TAU / 4 - abs(((a - PI / 4) % (TAU / 4)))) < .10:
                continue
            m.put(ball(.0125, 1), '#ffe5a6', 'brass', at=(np.sin(a) * (.256 - r_ * .008), 1.105 + r_ * .036, np.cos(a) * (.256 - r_ * .008)), crease=180)
    for a in (0, PI / 2, PI, -PI / 2):
        s, c = np.sin(a), np.cos(a)
        m.put(lathe([[.052, 0], [.052, .010], [.030, .016], [0, .018]], 20, flat=True), '#ffe5a6', 'brass', at=(s * .272, .815, c * .272), turn=(90 * c, 0, -90 * s) if abs(c) > .5 else (0, 0, -90 * s), crease=50)
        for i in range(8):
            b = i * TAU / 8
            p = np.array([s * .286, .815 + np.sin(b) * .036, c * .286]) + np.array([c, 0, -s]) * np.cos(b) * .036
            m.put(ball(.009, 1), '#f3d48c', 'brass', at=p, crease=180, ao=0)
    m.put(tube([[-.075, 1.31, 0], [-.085, 1.39, 0], [0, 1.445, 0], [.085, 1.39, 0], [.075, 1.31, 0]], [.030, .026, .024, .026, .030], 9, 20), bronze, 'brass', crease=180)
    m.put(tube([[0, 1.50, .05], [0, 1.44, .05], [0, 1.41, 0], [0, 1.44, -.05], [0, 1.50, -.05]], .013, 6, 14), '#4a4650', 'iron', crease=180)
    # The log on its ropes and a cord with shide.
    m.put(tube([[.36, .815, 0], [.80, .815, 0]], .052, 14, 6), wood('#b07a4c', 0, grain=.3), 'wood', crease=60)
    for x in (.42, .74):
        m.put(ring(.054, .009, 18, 5), '#4a4650', 'iron', at=(x, .815, 0), turn=(0, 0, 90), crease=180)
    for x in (.46, .70):
        for z in (-.03, .03):
            m.put(tube([[x, .84, z], [min(x, .55), 1.48, z * 6]], .008, 5, 4), '#ead9ae', 'cloth', crease=180)
    t = np.linspace(0, 1, 11)
    m.put(tube([[.79, .80, 0], [.83, .62, .03], [.82, .45, .05]], .012, 6, 8), '#d8453b', 'cloth', crease=180); m.put(lathe([[.030, -.08], [.024, -.03], [.008, 0]], 10), '#d8453b', 'cloth', at=(.82, .455, .05), crease=180)
    twisted(m, np.stack([-.50 + t, 1.33 - .10 * np.sin(PI * t), np.full(11, .31)], 1), .020, 2, 12, '#ead7a4', 40, 5)
    for i, x in enumerate((-.28, 0, .28)):
        shide(m, (x, 1.33 - .10 * np.sin(PI * (x + .5)) - .01, .33), .085, 0)
    m.group(at=(0, .205, 0), size=S, since=since)
    for i, (x, y, z, r) in enumerate(((-.64, .26, .22, .07), (.70, .30, .24, .055))):  # stray puffs with a star
        o = np.array([[np.sin(q * TAU / 10) * (r if q % 2 == 0 else r * .45), np.cos(q * TAU / 10) * (r if q % 2 == 0 else r * .45)] for q in range(10)])
        m.put(plate(o, .018, .006), '#ffe487', 'gold', at=(x, y, z), turn=(0, 20 - i * 40, 12), crease=30, glow='#7a5a1c', ao=0)
    return m


D = 'decorazioni/'
MODELS = {D + 'isle_snowman': snowman, D + 'isle_ghost_jar': ghost_jar, D + 'isle_hill_flag-v2': hill_flag, D + 'isle_cup': cup, D + 'gyotaku_board': gyotaku, D + 'sky_bell': sky_bell}

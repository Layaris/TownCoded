"""Decorations of the fairs and of the seasons: stalls, games, drum, kites, dolls, altar, chest, loom, lamp."""
from bits import *


def stall_counter(m, w, d, h, y0=0, c=OAK_DARK, c2='#a8693f'):
    """Counter of upright planks with a thick top."""
    n = int(w * 2 / .115)
    for z in (-1, 1):
        for i in range(n):
            x = -w + (i + .5) * 2 * w / n
            m.put(box(2 * w / n - .006, h, .028, .007), wood(c2, 1, seed=i + z * 3, grain=.26), 'wood', at=(x, y0 + h / 2, z * (d - .014)))
    for x in (-1, 1):
        for i in range(max(2, int(d * 2 / .13))):
            k = max(2, int(d * 2 / .13)); z = -d + (i + .5) * 2 * d / k
            m.put(box(.028, h, 2 * d / k - .006, .007), wood(c2, 1, seed=i + x * 5, grain=.26), 'wood', at=(x * (w - .014), y0 + h / 2, z))
    for y in (y0 + .05, y0 + h - .05):
        m.put(box(w * 2 + .03, .030, d * 2 + .03, .008), wood(c, 0, seed=y), 'wood', at=(0, y, 0))


def ramen_bowl(m, x, y, z, s=1.0, seed=0):
    m.put(lathe([[.030, 0], [.034, .010], [.055, .030], [.070, .062], [.066, .064], [.060, .052], [0, .052]], 16, flat=True), lambda P, N: mix(np.broadcast_to(tone('#c8402f'), P.shape), np.broadcast_to(tone('#f6e8cf'), P.shape), smooth(.008, .003, np.abs(P[:, 1] - .046)) * (np.hypot(P[:, 0], P[:, 2]) > .055)), 'glaze', at=(x, y, z), size=s, crease=50)
    m.put(lathe([[.062, .054], [0, .056]], 16, flat=True), fade('#e9b257', '#c9853a'), 'glaze', at=(x, y, z), size=s, crease=60, edge=0)
    rng = np.random.default_rng(seed)
    for i in range(5):
        a = rng.uniform(0, TAU); q = np.linspace(0, 1, 5)
        m.put(tube(np.stack([np.cos(a + q * 2) * .040 * (1 - q * .4), .058 + .004 * np.sin(q * 9), np.sin(a + q * 2) * .040 * (1 - q * .4)], 1), .0045, 5, 8), '#f7dc98', 'satin', at=(x, y, z), size=s, crease=180, ao=.3)
    m.put(ball((.016, .010, .016), 1), '#fff8ea', 'glaze', at=(x - .024 * s, y + .062 * s, z + .012 * s), size=s, crease=180); m.put(ball((.008, .006, .008), 1), '#f2a63a', 'glaze', at=(x - .024 * s, y + .070 * s, z + .012 * s), size=s, crease=180)
    m.put(lathe([[.016, 0], [.016, .006], [0, .007]], 10, flat=True), '#fff3f3', 'satin', at=(x + .022 * s, y + .060 * s, z + .018 * s), size=s); m.put(ring(.008, .0022, 10, 4), '#ee7f9c', 'satin', at=(x + .022 * s, y + .067 * s, z + .018 * s), size=s, crease=180, ao=0)
    m.put(box(.032, .003, .022, .001), '#27483a', 'satin', at=(x + .010 * s, y + .074 * s, z - .034 * s), turn=(-60, 20, 0), size=s)
    for i in range(6):
        m.put(ico(0), '#7fbf52', 'leaf', at=(x + rng.uniform(-.02, .02) * s, y + .063 * s, z + rng.uniform(-.02, .02) * s), size=.004 * s, ao=0)


def curtain(m, x0, x1, y0, y1, z, colour='#23395d', sign=None, parts=4, depth=.012):
    """Noren: strips of cloth on a rod. `sign`: what is painted on every strip."""
    m.put(tube([[x0 - .03, y1, z], [x1 + .03, y1, z]], .010, 7, 2), wood('#c89a5c', 0), 'wood', crease=60)
    w = (x1 - x0) / parts
    for i in range(parts):
        a = x0 + i * w
        f = lambda u, v, a=a, i=i: (a + .004 + (w - .008) * u, y1 + .004 - (y1 - y0) * v, z + depth * np.sin(u * 5 + i * 1.7) * v + .02 * v * np.sin(i * 2.1 + 1))
        m.put(sheet(f, 7, 7, .008), lambda P, N: tone(colour) * (1.05 - .25 * smooth(y1, y0, P[:, 1]))[:, None], 'cloth', crease=70)
        if sign:
            cx, cy = a + w / 2, (y0 + y1) / 2 - .005
            zz = z + depth * np.sin(2.5 + i * 1.7) * .5 + .010 * np.sin(i * 2.1 + 1) + .008
            sign(m, cx, cy, zz, i)


def ramen_stall(name):
    m = Model(name)
    m.put(box(1.72, .055, 1.02, .015, 1), wood(OAK_DARK, 0, seed=1), 'wood', at=(-.03, .028, .08))
    for i in range(9):
        m.put(box(1.70, .012, .105, .004), wood('#8f5f40', 0, seed=i), 'wood', at=(-.03, .058, -.37 + i * .112))
    stall = m.count
    stall_counter(m, .72, .24, .50)
    m.group(at=(-.03, .06, -.08), since=stall)
    m.put(box(1.58, .045, .62, .014, 2, (8, 1, 3)), wood('#c98f5a', 0, seed=5, grain=.24), 'wood', at=(-.03, .585, -.05))
    m.put(box(1.58, .035, .16, .012, 1), wood('#d9a56c', 0, seed=6, grain=.2), 'wood', at=(-.03, .625, .20))
    # Posts, beams, roof.
    for x in (-.76, .70):
        for z in (-.33, .26):
            m.put(box(.055, 1.16, .055, .012, 1, (1, 5, 1)), wood(OAK_DARK, 1, seed=x + z), 'wood', at=(x, .64, z))
    for z in (-.33, .26):
        m.put(box(1.60, .05, .045, .010), wood(OAK_DARK, 0, seed=z), 'wood', at=(-.03, 1.22, z))
    for x in (-.76, .70):
        m.put(box(.045, .05, .72, .010), wood(OAK_DARK, 2, seed=x), 'wood', at=(x, 1.24, -.03))
    since = m.count
    gable(m, .87, .50, 1.225, .36, '#4f8f86', '#6a4433', .032, 17, 4, curve=.22)
    m.group(at=(-.03, 0, -.03), since=since)
    for s in (-1, 1):  # gable ends
        m.put(plate([[-.40, 0], [.40, 0], [0, .29]], .025, .004), wood('#c98f5a', 0, seed=s), 'wood', at=(-.03 + s * .74, 1.24, -.03), turn=(0, 90, 0), crease=30)
        m.put(ring(.050, .010, 18, 6), GOLD, 'gold', at=(-.03 + s * .76, 1.35, -.03), turn=(0, 0, 90), crease=180)
    def bowl_sign(m, x, y, z, i):
        if i % 2 == 0:
            q = np.linspace(PI, TAU, 14)
            m.put(plate(np.stack([np.cos(q), np.sin(q)], 1) * .045, .004), '#fbf1da', 'matte', at=(x, y, z), crease=40, ao=0)
            for k in range(3):
                m.put(tube([[x - .02 + k * .02, y + .012, z], [x - .015 + k * .02, y + .028, z], [x - .022 + k * .02, y + .045, z]], .0035, 4, 6), '#fbf1da', 'matte', crease=180, ao=0)
        else:
            m.put(ring(.034, .005, 18, 5), '#fbf1da', 'matte', at=(x, y, z), turn=(90, 0, 0), crease=180, ao=0)
            m.put(ball((.014, .014, .003), 1), '#f2b84b', 'matte', at=(x, y, z), crease=180, ao=0)
    curtain(m, -.70, .64, .985, 1.195, .285, '#c43d32', bowl_sign, 6)
    # On the counter: bowls, chopsticks, sauces, a steaming pot, stacked cups.
    for x, z, k in ((-.50, .195, 1), (-.06, .20, 2), (.38, .195, 3)):
        ramen_bowl(m, x, .642, z, 1.05, k)
        for q in (0, .012):
            m.put(tube([[x + .095, .650, z - .06 + q], [x + .105, .650, z + .075 + q]], .0032, 5, 2), '#8c2f2a', 'lacquer', crease=180)
    m.put(lathe([[.105, 0], [.115, .015], [.118, .12], [.124, .128], [.108, .130], [.104, .11], [0, .11]], 22, flat=True), fade('#8b9096', '#5c6067'), 'iron', at=(.42, .607, -.12), crease=40)
    m.put(lathe([[.104, .112], [0, .116]], 18, flat=True), '#e6ac52', 'glaze', at=(.42, .607, -.12), edge=0)
    for s in (-1, 1):
        m.put(ring(.026, .007, 12, 5), '#5c6067', 'iron', at=(.42 + s * .124, .70, -.12), turn=(90, 0, 0), crease=180)
    m.put(lathe([[.10, 0], [.108, .008], [.108, .055], [.100, .06], [0, .06]], 18, flat=True), wood('#d8b272', 1), 'wood', at=(.14, .607, -.13)); m.put(lathe([[.112, .06], [.112, .072], [.03, .082], [0, .083]], 18, flat=True), wood('#e2c084', 0), 'wood', at=(.14, .607, -.13)); m.put(box(.05, .02, .016, .005), OAK, 'wood', at=(.14, .698, -.13))
    for i in range(5):
        for j in range(3 - i % 2):
            m.put(lathe([[.022, 0], [.032, .036], [.028, .037], [.022, .010], [0, .010]], 12, flat=True), ('#e9dfc8', '#5b8fa8', '#d9c9a0')[i % 3], 'glaze', at=(-.60 + i * .085, .607 + j * .028, -.18), crease=50)
    for x, c in ((.62, '#3d2a24'), (.575, '#c43d32'), (.655, '#d9a24a')):
        m.put(lathe([[.016, 0], [.018, .05], [.008, .066], [.008, .078], [0, .08]], 10, flat=True), c, 'glaze', at=(x, .642, .16), crease=50)
    # Shelf at the back with jars and a hanging menu.
    m.put(box(1.44, .025, .13, .007), wood('#b87f50', 0), 'wood', at=(-.03, .93, -.31))
    for i in range(9):
        c = ('#c8a66a', '#5f8f7c', '#b2503f', '#e3d6b8')[i % 4]
        m.put(lathe([[.030, 0], [.040, .02], [.040, .065], [.026, .082], [.030, .090], [.026, .100], [0, .102]], 12, flat=True), fade(c, tone(c) * .75), 'glaze', at=(-.60 + i * .145, .943, -.31), crease=50)
    for i in range(6):
        m.put(box(.055, .15, .008, .002), '#f1dfb4', 'matte', at=(-.58 + i * .22, .84, -.255), turn=(0, 0, (-1) ** i * 2))
        for k in range(3):
            m.put(box(.022 + .008 * (k % 2), .008, .003, .001), INK, 'matte', at=(-.58 + i * .22, .88 - k * .032, -.249), ao=0)
    for x in (-.76, .70):
        paper_lantern(m, (x + (.02 if x < 0 else -.02), .95, .385), .080, .22, '#ff8f6a', '#c1492c', ribs=6, tassel=None, sides=16)
        m.put(tube([[x, 1.22, .26], [x + (.02 if x < 0 else -.02), 1.21, .37], [x + (.02 if x < 0 else -.02), 1.07, .385]], .008, 5, 8), INK, 'iron', crease=180)
        for k in range(3):
            m.put(box(.030, .008, .004, .001), '#3a2320', 'matte', at=(x + (.02 if x < 0 else -.02), 1.0 - k * .045, .465), ao=0)
    # Stools with cushions.
    for x in (-.50, -.05, .40):
        m.put(lathe([[.085, .265], [.092, .275], [.092, .295], [.080, .300], [0, .302]], 16, flat=True), wood('#b87f50', 0, seed=x), 'wood', at=(x, 0, .445), crease=50)
        m.put(lathe([[.075, .300], [.084, .312], [.078, .330], [.05, .336], [0, .335]], 16, 8), '#b8443c', 'cloth', at=(x, 0, .445), crease=180)
        for k in range(4):
            a = k * TAU / 4 + .78
            m.put(tube([[x + np.cos(a) * .055, .275, .445 + np.sin(a) * .055], [x + np.cos(a) * .088, .06, .445 + np.sin(a) * .088]], [.013, .011], 6, 2), wood(OAK_DARK, 1), 'wood', crease=60)
        m.put(ring(.072, .007, 16, 5), wood(OAK_DARK), 'wood', at=(x, .14, .445), crease=180)
    return m


def arcade(name):
    m = Model(name)
    # Side panels cut in one curve; the machine between them.
    o = [[-.25, 0], [.31, 0], [.31, .56], [.345, .60], [.345, .665], [.20, .735], [.135, 1.03], [.215, 1.10], [.235, 1.30], [.17, 1.365], [-.19, 1.365], [-.25, 1.30]]
    for s in (-1, 1):
        def side(P, N):
            y, z = P[:, 1], P[:, 0]
            c = mix(np.broadcast_to(tone('#37307c'), P.shape), np.broadcast_to(tone('#6a4bb5'), P.shape), smooth(.0, 1.3, y))
            return c
        V, T = plate(o, .032, .006)
        m.put((V, T), side, 'lacquer', at=(s * .268, 0, 0), turn=(0, -90, 0), crease=30)
        # Shooting star painted on the side, in stripes of colour.
        for k, c in enumerate(('#ff6b8b', '#ffc65a', '#5fe0d8')):
            t = np.linspace(0, 1, 14)
            z, y = -.19 + t * .40, .24 + k * .035 + .62 * t ** 1.7
            pts = np.stack([z, y], 1); up = np.array([-.5, .85]) * .0145
            m.put(plate(np.concatenate([pts + up, (pts - up)[::-1]]), .004), c, 'satin', at=(s * .286, 0, 0), turn=(0, -90, 0), crease=30, ao=0, edge=0)
        a = np.linspace(0, TAU, 11)[:-1] + .2
        m.put(plate(np.stack([np.cos(a), np.sin(a)], 1) * (np.where(np.arange(10) % 2, .045, .10))[:, None], .006), '#fff0b8', 'satin', at=(s * .288, .93, .03), turn=(0, -90, 0), crease=30, ao=0)
        # Trim of light along the front edge.
        t = [[s * .268, .03, .318], [s * .268, .55, .318], [s * .268, .60, .352], [s * .268, .665, .352], [s * .268, .74, .206], [s * .268, 1.03, .142], [s * .268, 1.10, .222], [s * .268, 1.30, .242], [s * .268, 1.372, .175], [s * .268, 1.372, -.19]]
        for p, q in zip(t, t[1:]):
            m.put(tube([p, q], .009, 6, 2), '#7ff3ee', 'satin', crease=180, glow='#2f9c98', ao=0, edge=0)
    W = .506
    dark = plain('#262338', vary=.03)
    m.put(box(W, .56, .50, .01), dark, 'lacquer', at=(0, .30, .03))
    m.put(box(W, .60, .32, .01), dark, 'lacquer', at=(0, .98, -.07))
    m.put(box(.60, .05, .60, .012), INK, 'iron', at=(0, .025, .02))
    # Lower front: coin door, painted wave.
    m.put(box(.44, .40, .014, .006), '#3b3560', 'lacquer', at=(0, .31, .284))
    m.put(box(.15, .20, .018, .006, 1), fade('#565b66', '#3a3e48'), 'iron', at=(0, .27, .294))
    for x in (-.032, .032):
        m.put(box(.030, .050, .010, .004), '#1a1c22', 'matte', at=(x, .31, .305)); m.put(box(.006, .026, .006, .001), '#ffb35a', 'satin', at=(x, .31, .310), glow='#c26a22', ao=0)
    m.put(box(.07, .04, .010, .003), '#15171c', 'matte', at=(0, .22, .305)); m.put(ball((.007, .007, .005), 1), GOLD, 'gold', at=(.056, .27, .305), crease=180)
    for k, c in enumerate(('#ff6b8b', '#ffc65a', '#5fe0d8')):
        m.put(box(.43, .010, .006, .001), c, 'satin', at=(0, .455 + k * .018, .292), ao=0, edge=0)
    # Control panel.
    since = m.count
    m.put(box(W, .035, .175, .008), fade('#4a3f86', '#352d66'), 'satin', at=(0, 0, 0))
    m.put(box(W - .02, .004, .155, .002), '#241f3f', 'satin', at=(0, .019, 0))
    for x, c in ((-.155, '#e8423c'), (.075, '#3f8ff0')):
        m.put(lathe([[.026, .02], [.026, .025], [.010, .028], [0, .028]], 14, flat=True), INK, 'satin', at=(x, 0, .01)); m.put(tube([[x, .02, .01], [x + .004, .085, .008]], .006, 6, 2), '#c9ccd2', 'iron', crease=180)
        m.put(ball(.022, 2), c, 'glaze', at=(x + .004, .095, .008), crease=180)
        for i in range(4):
            b = ('#ffd34d', '#ff7d9c', '#6be3c8', '#fff4e0')[i]
            m.put(lathe([[.016, .02], [.016, .028], [.012, .032], [0, .033]], 12, flat=True), b, 'glaze', at=(x + .065 + (i % 2) * .038, 0, -.012 + (i // 2) * .038 - (i % 2) * .008), glow=tone(b) * .25, ao=.3)
    m.group(at=(0, .685, .262), turn=(25, 0, 0), since=since)
    # The screen in its frame: a rabbit runs under the moon.
    since = m.count
    m.put(box(W, .33, .02, .004), '#17151f', 'satin', at=(0, 0, -.006))
    for w, h, x, y in ((.43, .020, 0, .134), (.43, .020, 0, -.134), (.020, .285, -.215, 0), (.020, .285, .215, 0)):
        m.put(box(w, h, .014, .004), '#0f0e16', 'satin', at=(x, y, .008))
    lit = dict(ao=0, edge=0)
    m.put(box(.41, .25, .004, 0, 1, (10, 8, 1)), lambda P, N: mix(np.broadcast_to(tone('#2b57b0'), P.shape), np.broadcast_to(tone('#0f1742'), P.shape), smooth(-.08, .11, P[:, 1])), 'satin', at=(0, 0, .006), glow='#1a3c86', **lit)
    px = .0125
    def sprite(rows, x, y, table, z=.0095):
        for j, r in enumerate(rows):
            i = 0
            while i < len(r):
                if r[i] == '.':
                    i += 1; continue
                k = i
                while k < len(r) and r[k] == r[i]:
                    k += 1
                c, g = table[r[i]]
                m.put(box((k - i) * px, px, .002, 0), c, 'satin', at=(x + (i + k) / 2 * px, y - j * px, z), glow=g, **lit)
                i = k
    sprite(['..www..', '.wwwww.', 'wwwwwww', 'wwwwwww', 'wwwwwww', '.wwwww.', '..www..'], .085, .108, {'w': ('#fff3c4', '#b8a86a')})
    sprite(['.w.w..', '.w.w..', '.wwww.', '.wkwkw', '.wwwww', 'wwwww.', '.w..w.'], -.105, -.010, {'w': ('#ffffff', '#8f9ab8'), 'k': ('#ff5f8f', '#a03050')})
    sprite(['gggggggggggggggg....gggggggggggg', 'bbbbbbbbbbbbbbbb....bbbbbbbbbbbb', 'bbbbbbbbbbbbbbbb....bbbbbbbbbbbb'], -.200, -.095, {'g': ('#7df08a', '#2f9a48'), 'b': ('#c98a54', '#5a3418')})
    sprite(['oo', 'oo'], .02, .005, {'o': ('#ffd34d', '#b8862a')}); sprite(['oo', 'oo'], .065, .022, {'o': ('#ffd34d', '#b8862a')}); sprite(['oo', 'oo'], .110, .005, {'o': ('#ffd34d', '#b8862a')})
    for i in range(9):
        sprite(['s'], -.19 + ((i * 37) % 38) * .010, .10 - ((i * 13) % 9) * .010, {'s': ('#d9ecff', '#7f9ac0')})
    m.group(at=(0, .885, .158), turn=(-12, 0, 0), since=since)
    # Marquee lit from behind, speakers.
    m.put(box(W, .17, .03, .008), '#2a2440', 'satin', at=(0, 1.205, .205), turn=(6, 0, 0))
    m.put(box(W - .03, .135, .008, .003), lambda P, N: mix(np.broadcast_to(tone('#ff6f9f'), P.shape), np.broadcast_to(tone('#ffc46b'), P.shape), smooth(-.2, .2, P[:, 0])), 'satin', at=(0, 1.205, .222), turn=(6, 0, 0), glow='#b84a5c', **lit)
    for i, x in enumerate((-.17, -.085, 0, .085, .17)):
        if i == 2:
            a = np.linspace(0, TAU, 11)[:-1] + PI / 2
            m.put(plate(np.stack([np.cos(a), np.sin(a)], 1) * (np.where(np.arange(10) % 2, .022, .050))[:, None], .006), '#fffbe0', 'satin', at=(x, 1.203, .229), turn=(6, 0, 0), glow='#b8ac70', **lit)
        else:
            for k in range(2):
                m.put(box(.050, .016, .006, .003), '#fffbe0', 'satin', at=(x, 1.222 - k * .038, .229), turn=(6, 0, 0), glow='#b8ac70', **lit)
    m.put(box(W, .05, .08, .006), '#1d1a2b', 'matte', at=(0, 1.085, .165), turn=(-28, 0, 0))
    for x in (-.14, .14):
        for i in range(5):
            m.put(box(.008, .032, .004, .001), '#0c0b12', 'matte', at=(x - .03 + i * .015, 1.071, .205), turn=(-28, 0, 0), ao=0)
    m.put(box(W, .03, .36, .008), '#2a2440', 'satin', at=(0, 1.352, -.01))
    return m


def rocket(m, x, y, z, h, r, c1, c2, lean=(0, 0), stripes=True):
    since = m.count
    m.put(tube([[0, -h * .7, 0], [0, h * .1, 0]], r * .16, 5, 2), wood('#d8b272', 1), 'wood', crease=180)
    m.put(lathe([[r * .9, 0], [r, .004], [r, h * .62], [r * .92, h * .64]], 12, 14), lambda P, N: np.where((np.sin(np.arctan2(P[:, 0], P[:, 2]) + P[:, 1] / h * 9) > .2)[:, None], tone(c1), tone(c2)), 'satin', crease=60)
    m.put(lathe([[r * 1.18, h * .62], [r * 1.18, h * .635], [r * .5, h * .84], [0, h]], 12, flat=True), c1, 'satin', crease=60)
    m.put(ring(r * 1.02, r * .10, 12, 4), GOLD, 'gold', at=(0, h * .05, 0), crease=180)
    m.group(at=(x, y, z), turn=(lean[0], 0, lean[1]), since=since)


def firework_stand(name):
    m = Model(name)
    stall_counter(m, .56, .235, .42, .0, '#4d342b', '#96583c')
    m.put(box(1.22, .045, .56, .013, 2, (8, 1, 3)), wood('#c98f5a', 0, seed=3), 'wood', at=(0, .44, 0))
    for x in (-.57, .57):
        for z in (-.24, .24):
            m.put(box(.044, .70 if z < 0 else .54, .044, .010, 1, (1, 5, 1)), wood('#4d342b', 1, seed=x + z), 'wood', at=(x, .46 + (.35 if z < 0 else .27), z))
    # Awning of striped cloth with a scalloped edge.
    n = 9
    w = 1.26 / n
    for i in range(n):
        x0 = -.63 + i * w
        def f(u, v, x0=x0):
            y = 1.175 - .16 * v - .025 * np.sin(PI * v)
            z = -.29 + .60 * v
            drop = smooth(.86, 1.0, v)
            y = y - drop * (.075 + .035 * np.sin(PI * u)) + drop * .02
            z = np.minimum(z, .300)
            return x0 + w * u, y, z
        m.put(sheet(f, 7, 18, .012), lambda P, N, i=i: np.broadcast_to(tone('#d8453b' if i % 2 == 0 else '#fbf0dc'), P.shape) * (1.03 - .22 * smooth(1.02, .92, P[:, 1]))[:, None], 'cloth', crease=70)
    m.put(tube([[-.625, 1.165, -.285], [.625, 1.165, -.285]], .016, 7, 2), wood('#4d342b', 0), 'wood', crease=60)
    # Trays of fireworks: rockets, fountains, sparklers, a big ball shell.
    for k, (x, wd) in enumerate(((-.37, .34), (0, .34), (.37, .34))):
        m.put(box(wd, .085, .30, .008), wood('#e0bb84', 0, seed=k), 'wood', at=(x, .505, .02)); m.put(box(wd - .03, .01, .27, .002), '#5a3a2c', 'matte', at=(x, .544, .02))
    pal = [('#e8423c', '#fff1d8'), ('#3a86d8', '#ffe08a'), ('#f4a63a', '#fff1d8'), ('#7a4fc0', '#ffd0e0'), ('#2fa58a', '#fff1d8')]
    for i in range(9):
        a, b = pal[i % 5]
        rocket(m, -.49 + (i % 5) * .060, .56, -.05 + (i // 5) * .10 + .02 * (i % 2), .22 + .03 * (i % 3), .023, a, b, (-6 + 3 * (i % 4), 4 - 2 * (i % 5)))
    for i in range(6):
        a, b = pal[(i + 2) % 5]
        x, z = -.10 + (i % 3) * .10, -.045 + (i // 3) * .125
        h = .13 if i < 3 else .10
        m.put(lathe([[.042, 0], [.042, h], [.036, h + .004], [.030, h - .012], [0, h - .012]], 14, flat=True), lambda P, N, a=a, b=b, h=h: np.where((np.abs(P[:, 1] - h * .5) < h * .22)[:, None], tone(b), tone(a)), 'satin', at=(x, .545, z), crease=50)
        m.put(plate(np.stack([np.cos(np.linspace(0, TAU, 11)[:-1]), np.sin(np.linspace(0, TAU, 11)[:-1])], 1) * np.where(np.arange(10) % 2, .010, .022)[:, None], .003), a, 'satin', at=(x, .545 + h * .5, z + .043), ao=0)
        m.put(tube([[x, .545 + h - .01, z], [x + .008, .565 + h, z + .004], [x + .002, .58 + h, z + .010]], .0035, 4, 5), '#b9a27a', 'cloth', crease=180)
    for i in range(16):
        a = i * TAU / 16
        m.put(tube([[.27, .54, .06], [.27 + np.cos(a) * .035, .74, .06 + np.sin(a) * .035]], .0045, 4, 2), ('#e8423c', '#f4a63a', '#3a86d8', '#d8c8a0')[i % 4], 'satin', crease=180)
    m.put(lathe([[.040, .54], [.046, .545], [.050, .63], [.046, .632], [0, .60]], 14, flat=True), '#4f8f86', 'glaze', at=(.27, 0, .06), crease=50)
    m.put(ball((.080, .080, .080), 3), lambda P, N: mix(np.broadcast_to(tone('#33303f'), P.shape), np.broadcast_to(tone('#d8453b'), P.shape), smooth(.018, .012, np.abs(P[:, 1] * .9 + P[:, 0] * .3))), 'satin', at=(.44, .620, .03), crease=180)
    m.put(tube([[.44, .695, .03], [.45, .73, .04], [.43, .755, .045]], .006, 5, 6), '#d8c08a', 'cloth', crease=180)
    # Lanterns and a banner with a burst.
    for x in (-.555, .555):
        paper_lantern(m, (x, .845, .30), .060, .155, '#ffd79a', '#c98a42', ribs=5, tassel=None, sides=14)
        m.put(tube([[x, 1.0, .285], [x, .925, .30]], .005, 5, 2), INK, 'cloth', crease=180)
    m.put(box(.50, .235, .014, .004), '#27325c', 'cloth', at=(0, .235, .262))
    for r, c, k, q in ((.095, '#ff8a6a', 12, .010), (.066, '#ffd86a', 12, .009), (.036, '#fff3d8', 8, .008)):
        for i in range(k):
            a = i * TAU / k + r
            m.put(ball((q * .55, q * 1.5, .003), 1), c, 'satin', at=(np.sin(a) * r, .235 + np.cos(a) * r, .271), turn=(0, 0, -np.degrees(a)), crease=180, ao=0, edge=0)
    for x in (-.17, .17):
        for i in range(8):
            a = i * TAU / 8
            m.put(ball((.004, .011, .003), 0), '#7fe0d8' if x < 0 else '#ff9fc0', 'satin', at=(x + np.sin(a) * .032, .285 + np.cos(a) * .032, .271), turn=(0, 0, -np.degrees(a)), crease=180, ao=0, edge=0)
    return m


def taiko(name):
    m = Model(name)
    # The barrel lies on its stand, skins to front and back.
    cy, R, L = .565, .345, .170
    since = m.count
    prof = [[R * .905, -L], [R * .95, -L + .02], [R * 1.0, -L * .5], [R * 1.02, 0], [R * 1.0, L * .5], [R * .95, L - .02], [R * .905, L]]
    def staves(P, N):
        a = np.arctan2(P[:, 0], P[:, 2])
        k = np.floor(a / TAU * 18)
        gap = np.abs((a / TAU * 18) % 1 - .5) * 2
        g = noise(np.stack([a * 6, P[:, 1] * 2, k], 1), 3)
        return tone('#a63a2a') * (.82 + .30 * g + .10 * np.sin(k * 5))[:, None] * (1 - .55 * smooth(.90, 1, gap))[:, None]
    m.put(lathe(prof, 72, 8), staves, 'lacquer', crease=60)
    for s in (-1, 1):
        def skin(P, N):
            r = np.hypot(P[:, 0], P[:, 2])
            return mix(np.broadcast_to(tone('#f2e3c0'), P.shape), np.broadcast_to(tone('#c9a06a'), P.shape), smooth(.12, R * .95, r) * .75) * (.95 + .1 * noise(P, 14))[:, None]
        m.put(lathe([[R * .955, -.045], [R * .965, -.02], [R * .93, .002], [R * .86, .010], [R * .6, .011], [R * .3, .011], [0, .011]], 40, flat=True), skin, 'satin', at=(0, s * L, 0), turn=(0 if s > 0 else 180, 0, 0), crease=60, edge=.4)
        for i in range(24):
            a = i * TAU / 24
            m.put(ball((.0145, .0145, .0145), 1), '#2f2b2e', 'iron', at=(np.cos(a) * R * .965, s * (L - .036), np.sin(a) * R * .965), crease=180)
        m.put(ring(R * .905, .007, 40, 5), INK, 'cloth', at=(0, s * (L + .004), 0), crease=180)
        # Three swirling commas.
        for k in range(3):
            b = k * TAU / 3
            t = np.linspace(0, 1, 15)
            g = b + t * 2.5
            rr = .060 + .058 * t ** .6
            w = .050 * (1 - t) ** .8 * np.where(t < .1, .8 + 2 * t, 1)
            c = np.stack([np.cos(g) * rr, np.sin(g) * rr], 1)
            d = np.stack([np.cos(g), np.sin(g)], 1)
            o = np.concatenate([c + d * w[:, None], (c - d * w[:, None])[::-1][1:]])
            m.put(plate(o, .004), '#b5362c' if s > 0 else '#2f2b2e', 'satin', at=(0, s * (L + .013), 0), turn=(-90 * s, 0, 0), crease=30, ao=0, edge=0)
    m.group(at=(0, cy, 0), turn=(90, 0, 0), since=since)
    for x in (-1, 1):
        m.put(ring(.050, .010, 18, 6), GOLD, 'gold', at=(x * (R + .035), cy + .03, 0), turn=(90, 0, 0), crease=180); m.put(ball((.022, .022, .022), 1), GOLD, 'gold', at=(x * R * 1.03, cy + .075, 0), crease=180)
    # The stand: two cradles with feet, a brace, red cords.
    w = lambda k, s=0: wood('#5b3427', k, grain=.22, seed=s)
    for z in (-.12, .12):
        for s in (-1, 1):
            m.put(tube([[s * .325, .03, z * 1.55], [s * .265, .16, z * 1.2], [s * .24, .335, z]], [.036, .031, .028], 8, 9, squash=.85), w(1, s + z), 'lacquer', crease=60)
        t = np.linspace(-1, 1, 9)
        m.put(tube(np.stack([t * .27, cy - np.sqrt((R + .028) ** 2 - (t * .27) ** 2), np.full(9, z)], 1), .028, 8, 12), w(0, z), 'lacquer', crease=60)
        m.put(box(.52, .042, .042, .010), w(0, z + 2), 'lacquer', at=(0, .125, z * 1.25))
    for s in (-1, 1):
        m.put(box(.072, .05, .44, .014, 1, (1, 1, 4)), w(2, s), 'lacquer', at=(s * .30, .026, 0))
        m.put(box(.035, .035, .27, .008), w(2, s + 4), 'lacquer', at=(s * .245, .185, 0))
        for z in (-.215, .215):
            m.put(box(.078, .055, .022, .006), GOLD, 'gold', at=(s * .30, .027, z))
    # Sticks resting on the foot, with a red strap.
    for i, z in enumerate((.185, .215)):
        m.put(tube([[-.13, .155 + i * .004, z], [.15, .165, z + .012 - i * .02]], [.0125, .0105], 8, 2), wood('#e0bd86', 0, seed=i), 'wood', crease=60)
    for q in (-1, 1):
        m.put(tube([[q * .20, .150, .15], [q * .21, .10, .16], [q * .205, .05, .155]], .006, 5, 6), RED, 'cloth', crease=180)
    return m


def hina(name):
    m = Model(name)
    # Three steps under a red carpet, gold screen, court of dolls. Fits a .73 x .93 x .42 box.
    W = .345
    lac = '#2f2528'
    for i, (y, z, d) in enumerate(((.075, .0, .40), (.205, -.065, .27), (.335, -.13, .14))):
        m.put(box(W * 2, .15 if i == 0 else .13, d, .006), lac, 'lacquer', at=(0, y, z))
        def cloth(P, N, y=y):
            x = np.abs(P[:, 0])
            c = np.broadcast_to(tone('#c9352f'), P.shape) * (.94 + .12 * noise(P, 12))[:, None]
            c = mix(c, np.broadcast_to(tone('#3f7f5a'), P.shape), smooth(.262, .264, x))
            c = mix(c, np.broadcast_to(tone('#f3d98a'), P.shape), smooth(.006, .003, np.abs(x - .270)) + smooth(.006, .003, np.abs(x - .300)))
            return c
        top = y + (.075 if i == 0 else .065)
        m.put(box(.62, .006, d + .008, .002, 1, (40, 1, 2)), cloth, 'cloth', at=(0, top + .002, z + .002))
        m.put(box(.62, .128 if i else .146, .006, .002, 1, (40, 3, 1)), cloth, 'cloth', at=(0, top - .063 if i else top - .071, z + d / 2 + .003))
        m.put(box(W * 2 + .01, .010, .010, .003), GOLD, 'gold', at=(0, top - (.128 if i else .140), z + d / 2 + .006))
    # The screen: six gold leaves with clouds and a branch of blossom.
    for i in range(6):
        x = -.275 + i * .110
        s = (-1) ** i
        m.put(box(.108, .40, .010, .003, 1, (3, 8, 1)), lambda P, N, i=i: mix(np.broadcast_to(tone('#f2cf74'), P.shape), np.broadcast_to(tone('#d9a441'), P.shape), noise(P + i, 9)), 'gold', at=(x, .605, -.185), turn=(0, s * 14, 0))
        for y in (.408, .802):
            m.put(box(.110, .012, .014, .003), lac, 'lacquer', at=(x, y, -.185), turn=(0, s * 14, 0))
    b = '#5a3a30'
    m.put(tube([[-.32, .50, -.160], [-.22, .62, -.163], [-.12, .67, -.160], [.0, .75, -.163]], [.008, .006, .005, .003], 5, 12), b, 'wood', crease=180)
    for i, (x, y) in enumerate(((-.29, .57), (-.22, .66), (-.16, .63), (-.10, .70), (-.03, .73), (-.26, .60), (.02, .77))):
        blossom(m, (x, y, -.155), (0, 0, 1), .022, '#fff0f3', '#ec86a6', cup=.2, seed=i, stamens=False)
    def doll(x, y, z, s, robe, robe2, inner, crown=None, fan=None, hair_long=False, man=False):
        since = m.count
        # Layers of silk that open like a bell.
        for k, (c, r, h) in enumerate(((robe, 1.0, 1.0), (robe2, .985, .97))):
            pass
        def silk(P, N):
            a = np.arctan2(P[:, 0], P[:, 2])
            c = mix(np.broadcast_to(tone(robe) * .80, P.shape), np.broadcast_to(tone(robe), P.shape), smooth(0, .10, P[:, 1]))
            v = np.abs(a) - .10 - .4 * smooth(.13, .02, P[:, 1])
            for q, col in enumerate((robe2, inner, '#fff6e6')):
                c = mix(c, np.broadcast_to(tone(col), P.shape), smooth(.12 - q * .10, .09 - q * .10, v))
            dots = smooth(.80, .92, np.sin(a * 11) * np.sin(P[:, 1] * 130))
            return mix(c, np.broadcast_to(tone(GOLD), P.shape), dots * (v > .14) * .8)
        prof = [[.095, 0], [.100, .008], [.092, .030], [.070, .075], [.054, .110], [.040, .136], [.018, .150], [0, .152]]
        m.put(lathe(prof, 20, 11), silk, 'cloth', size=(1.08, 1, .82), crease=180, edge=.3)
        for q in (-1, 1):
            V, T = ball((.040, .052, .030), 1)
            m.put((V, T), lambda P, N: mix(np.broadcast_to(tone(robe), P.shape), np.broadcast_to(tone(robe2), P.shape), smooth(-.02, -.045, P[:, 1])), 'cloth', at=(q * .062, .080, .030), turn=(0, 0, q * 28), crease=180)
            m.put(ball((.013, .013, .013), 1), '#f9e2cc', 'satin', at=(q * .020, .072, .066), crease=180)
        m.put(ball((.036, .040, .036), 2), '#fbeadb', 'satin', at=(0, .185, .004), crease=180, edge=0)
        hair = '#27222b'
        V, T = ball((.041, .042, .041), 2)
        keep = ~((V[T].mean(1)[:, 2] > .013) & (V[T].mean(1)[:, 1] < .020))
        m.put((V, T[keep]), hair, 'satin', at=(0, .188, -.001), crease=180, edge=0, ao=.4)
        if hair_long:
            m.put(ball((.042, .085, .018), 2), hair, 'satin', at=(0, .120, -.052), turn=(14, 0, 0), crease=180, edge=0)
            for q in (-1, 1):
                m.put(ball((.014, .030, .016), 1), hair, 'satin', at=(q * .040, .175, .010), crease=180, edge=0)
        else:
            m.put(ball((.014, .012, .012), 1), hair, 'satin', at=(0, .232, -.012), crease=180, edge=0)
        for q in (-1, 1):
            m.put(ball((.0038, .0050, .002), 1), '#2a2228', 'satin', at=(q * .0125, .186, .0395), crease=180, ao=0, edge=0)
            m.put(ball((.0065, .0040, .0015), 1), '#f5a3a0', 'satin', at=(q * .0205, .175, .0365), turn=(0, q * 30, 0), crease=180, ao=0, edge=0)
        m.put(ball((.0045, .0028, .002), 1), '#cf3d42', 'satin', at=(0, .168, .0385), crease=180, ao=0, edge=0)
        if crown == 'man':
            m.put(lathe([[.024, 0], [.026, .008], [.020, .026], [.010, .030], [0, .030]], 12, flat=True), '#1f1b22', 'lacquer', at=(0, .222, -.004)); m.put(box(.011, .080, .006, .002), '#1f1b22', 'lacquer', at=(0, .275, -.022), turn=(-8, 0, 0))
            m.put(box(.012, .075, .006, .002), '#e9d3a4', 'satin', at=(0, .085, .080), turn=(14, 0, 0))
        elif crown:
            for i in range(7):
                a = (i - 3) * .36
                m.put(ball((.0035, .013 if i % 2 else .018, .0035), 1), GOLD, 'gold', at=(np.sin(a) * .034, .230 + (0 if i % 2 else .004), np.cos(a) * .026), crease=180)
            m.put(ring(.036, .003, 20, 5), GOLD, 'gold', at=(0, .220, .0), crease=180)
        if fan:
            for i in range(7):
                a = np.radians((i - 3) * 22)
                m.put(plate([[-.002, 0], [.002, 0], [.0115, .050], [-.0115, .050]], .003), (fan, '#fff3dc')[i % 2], 'satin', at=(0, .064, .078), turn=(10, 0, np.degrees(-a)), ao=0)
        m.group(at=(x, y, z), size=s, since=since)
    doll(-.135, .404, -.130, 1.12, '#3a4f8f', '#e8c56a', '#7fb7c9', 'man', None)
    doll(.135, .404, -.130, 1.12, '#d8455f', '#f2a7b5', '#8fc79a', 'crown', '#e85a6a', True)
    for i, (x, c, c2) in enumerate(((-.20, '#f3efe6', '#d8453b'), (0, '#f3efe6', '#d8453b'), (.20, '#f3efe6', '#d8453b'))):
        doll(x, .276, .010, .80, c, c2, '#f6c5cf', None, None, True)
        m.put(lathe([[.012, 0], [.006, .010], [.018, .020], [.016, .021], [0, .017]], 10, flat=True), GOLD, 'gold', at=(x, .330, .078), size=.9)
    # Front step: rice cakes, a tiny orange tree and a cherry tree, lamps, a cart of peach blossoms.
    for x in (-.255, .255):
        paper_lantern(m, (x, .605 - .0, -.105), .030, .085, '#ffe6b8', '#b8833f', ribs=4, tassel=None, sides=12); m.put(tube([[x, .405, -.105], [x, .56, -.105]], .005, 6, 2), lac, 'lacquer', crease=180); m.put(lathe([[.026, 0], [.024, .008], [.006, .014], [0, .014]], 10, flat=True), lac, 'lacquer', at=(x, .404, -.105))
    for i, (w, h, c) in enumerate(((.066, .020, '#8fc79a'), (.058, .018, '#fff8ee'), (.048, .018, '#f6a8b8'))):
        o = np.array([[-1, 0], [0, .62], [1, 0], [0, -.62]]) * w * .62
        m.put(plate(o, h, .003), c, 'satin', at=(0, .170 + i * .019, .125), turn=(-90, 0, 0), crease=30)
    m.put(box(.10, .014, .075, .003), lac, 'lacquer', at=(0, .160, .125))
    for s, c, k in ((-1, '#f3892f', 'fruit'), (1, '#ffd0de', 'flower')):
        x = s * .20
        m.put(box(.055, .030, .055, .006), lac, 'lacquer', at=(x, .170, .125)); m.put(tube([[x, .18, .125], [x + .003, .225, .125]], .006, 6, 3), b, 'wood', crease=180)
        foliage(m, [(x, .262, .125)], [(.042, .040, .038)], 90, .022, '#1f5140' if s < 0 else '#d46a8e', '#3f8f5a' if s < 0 else '#f7a9c0', '#8fcf72' if s < 0 else '#ffe9ef', 3, shape='leaf' if s < 0 else 'petal5')
        if s < 0:
            for i in range(9):
                a = i * 2.4
                m.put(ball(.0085, 1), c, 'glaze', at=(x + np.cos(a) * .040, .255 + .028 * np.sin(i * 1.7), .125 + np.sin(a) * .038), crease=180, ao=.2)
    for x in (-.105, .105):
        m.put(lathe([[.024, 0], [.026, .006], [.022, .020], [.028, .034], [0, .034]], 12, flat=True), GOLD, 'gold', at=(x, .154, .125))
        for i in range(4):
            a = i * TAU / 3
            m.put(ball(.011, 1), ('#fff8ee', '#f6a8b8', '#a9d69a')[i % 3], 'satin', at=(x + (np.cos(a) * .012 if i < 3 else 0), .195 if i < 3 else .211, .125 + (np.sin(a) * .012 if i < 3 else 0)), crease=180)
    return m


def setsubun(name):
    m = Model(name)
    # A cypress altar with the red mask, beans, a holly branch with its sardine, a rope above.
    c = lambda k, s=0: wood('#d3a269', k, grain=.18, seed=s)
    m.put(box(.70, .05, .40, .012, 1), stone('#a9aaa4', moss=.3), 'stone', at=(0, .025, 0))
    m.put(box(.62, .10, .32, .010, 1, (4, 1, 2)), c(0, 1), 'wood', at=(0, .10, 0))
    m.put(box(.66, .022, .36, .007), c(0, 2), 'wood', at=(0, .158, 0))
    m.put(box(.60, .018, .30, .005), '#b3372f', 'cloth', at=(0, .172, 0))
    for x in (-.27, .27):
        m.put(tube([[x, .16, -.10], [x, .74, -.10]], .021, 10, 2), c(1, x), 'wood', crease=60)
        m.put(lathe([[.026, 0], [.028, .006], [.028, .022], [.022, .026]], 12, flat=True), GOLD, 'gold', at=(x, .175, -.10))
        shide(m, (x * .74, .655, -.068), .075)
    m.put(box(.50, .42, .014, .004, 1, (4, 3, 1)), wood('#e3bd84', 1, grain=.14), 'wood', at=(0, .42, -.115))
    since = m.count
    gable(m, .355, .175, .735, .135, '#7a5a44', '#c79a62', .018, 13, 3, True, '#5b4031', .2)
    m.group(at=(0, 0, -.055), since=since)
    for x in (-.34, .34):
        for s in (-1, 1):
            m.put(box(.014, .11, .020, .003), GOLD, 'gold', at=(x, .895, -.055), turn=(s * 32, 0, 0))
    t = np.linspace(-1, 1, 7)
    twisted(m, np.stack([t * .255, .690 - .035 * (1 - t ** 2), np.full(7, -.072)], 1), .010 + .013 * (1 - t ** 2), 3, 7, '#e0ca8c', 34, 5)
    # The oni: sculpted soft, brows and cheeks that bulge.
    k = Clay()
    k.ball((0, 0, 0), (.128, .138, .075), .03, 'face')
    k.ball((0, -.075, .012), (.105, .070, .070), .03, 'face')
    for s in (-1, 1):
        k.ball((s * .062, -.030, .052), (.042, .036, .034), .020, 'face')
        k.cone((s * .018, .034, .072), (s * .092, .066, .050), .020, .014, .012, 'face')
        k.ball((s * .137, -.005, -.005), (.020, .034, .016), .012, 'face')
    k.ball((0, -.018, .078), (.026, .026, .026), .012, 'face')
    for s in (-1, 1):
        k.ball((s * .022, -.030, .072), (.016, .013, .014), .008, 'face')
    V, T = k.skin(.0065, 2600)
    def red(P, N):
        c = mix(np.broadcast_to(tone('#a51f22'), P.shape), np.broadcast_to(tone('#e04a38'), P.shape), smooth(-.02, .09, P[:, 2]))
        return c * (.95 + .1 * noise(P, 12))[:, None]
    since = m.count
    m.put((V, T), red, 'glaze', crease=180)
    for s in (-1, 1):
        m.put(tube([[s * .058, .108, .010], [s * .078, .165, .018], [s * .070, .225, .004]], [.030, .021, .003], 10, 12), lambda P, N: mix(np.broadcast_to(tone('#f6d98f'), P.shape), np.broadcast_to(tone('#9c6a34'), P.shape), .55 * (np.sin(P[:, 1] * 230) > .3) + .0), 'satin', crease=180)
        m.put(ball((.027, .021, .012), 2), '#fff3cf', 'glaze', at=(s * .048, .012, .078), turn=(0, s * 18, s * 14), crease=180, ao=.3); m.put(ball((.0105, .0125, .007), 1), INK, 'glaze', at=(s * .044, .010, .088), crease=180, ao=0); m.put(ball((.003, .003, .002), 0), '#ffffff', 'glaze', at=(s * .044 + .004, .015, .095), ao=0)
        m.put(tube([[s * .012, .040, .094], [s * .055, .066, .088], [s * .105, .082, .058]], [.012, .016, .004], 7, 9, squash=.7), '#2b1a1c', 'cloth', crease=180)
        m.put(lathe([[.011, 0], [.009, .018], [0, .042]], 8, 6), '#fff8e4', 'glaze', at=(s * .042, -.086, .080), turn=(-8, 0, s * -4), crease=180)
    t = np.linspace(-1, 1, 11)
    m.put(tube(np.stack([t * .070, -.082 + .016 * t ** 2, .084 - .018 * t ** 2], 1), .0105, 7, 14, squash=.8), '#4a1216', 'satin', crease=180)
    for i in range(6):
        m.put(box(.013, .012, .006, .002), '#fff8e4', 'glaze', at=(-.033 + i * .013, -.080, .091), ao=0)
    for i in range(11):
        a = -1.25 + i * .25
        m.put(tube([[np.sin(a) * .105, .085 + .05 * np.cos(a), -.02], [np.sin(a) * .130, .115 + .055 * np.cos(a), -.005], [np.sin(a) * .155, .100 + .055 * np.cos(a), -.02]], [.022, .017, .004], 6, 7), ('#2b1a1c', '#3a2426')[i % 2], 'cloth', crease=180)
    m.group(at=(0, .440, -.052), size=.98, since=since)
    # Offerings: a square measure of roasted beans, sake, a club, holly with the sardine.
    for s in (-1, 1):
        m.put(box(.11, .065, .010, .002), c(0, s), 'wood', at=(-.03, .215, .075 + s * .050)); m.put(box(.010, .065, .11, .002), c(2, s), 'wood', at=(-.03 + s * .050, .215, .075))
    rng = np.random.default_rng(2)
    for i in range(46):
        x, z = rng.uniform(-.043, .043, 2)
        m.put(ico(0), ('#e8c078', '#d9a558', '#f1d398')[i % 3], 'satin', at=(-.03 + x, .238 + .012 * (1 - (x * x + z * z) / .003) + rng.uniform(0, .005), .075 + z), size=.0095, crease=180, ao=.5)
    for i in range(9):
        m.put(ico(1), '#e8c078', 'satin', at=(-.12 + rng.uniform(-.05, .05) + (i % 2) * .16, .186, .12 + rng.uniform(-.02, .02)), size=.0095, crease=180)
    m.put(lathe([[.026, 0], [.034, .02], [.034, .055], [.012, .085], [.014, .100], [0, .100]], 14, 16), '#f7f1e2', 'glaze', at=(.135, .181, .06), crease=180); m.put(ring(.0345, .003, 16, 4), '#3a6f9a', 'glaze', at=(.135, .222, .06), crease=180)
    m.put(lathe([[.016, 0], [.024, .018], [.020, .018], [0, .008]], 12, flat=True), '#b3372f', 'lacquer', at=(.195, .181, .095))
    m.put(tube([[.255, .185, .11], [.215, .33, .05], [.190, .43, .005]], [.012, .020, .027], 8, 8), fade('#4b4650', '#2c2930'), 'iron', crease=60)
    for i in range(14):
        a = i * 2.4; u = .35 + .62 * i / 14
        p = np.array([.255, .185, .11]) * (1 - u) + np.array([.190, .43, .005]) * u
        m.put(ico(0), GOLD, 'gold', at=p + np.array([np.cos(a) * .022, 0, np.sin(a) * .022]), size=.0075)
    A, D = [], []
    p0 = np.array([-.235, .185, .06])
    for i, q in enumerate(((-.215, .44, .03), (-.285, .39, .06), (-.165, .37, .06))):
        q = np.array(q)
        m.put(tube([p0, (p0 + q) / 2 + [0, .01, 0], q], [.007, .006, .003], 5, 6), '#6a4a35', 'wood', crease=180)
        for u in (.45, .65, .85, 1):
            for b in range(3):
                g = b * TAU / 3 + u * 5
                A.append(p0 + (q - p0) * u); D.append([np.cos(g), .3, np.sin(g)])
    spray(m, A, D, .055, .016, '#3f8f5a', '#16432f', 4, .1)
    m.put(lathe([[.030, 0], [.034, .02], [.026, .06], [.018, .075], [.022, .085], [0, .08]], 12, 12), '#4f7f9a', 'glaze', at=(-.235, .181, .06), crease=180)
    m.put(ball((.034, .015, .012), 2), fade('#c9d3dc', '#6f8aa0', 1), 'glaze', at=(-.215, .405, .055), turn=(0, 10, 30), crease=180); m.put(ball((.003, .003, .002), 0), INK, 'matte', at=(-.196, .419, .066), ao=0)
    return m


def seed_chest(name):
    m = Model(name)
    W, D, H = .44, .27, .32
    k = lambda a, s=0: wood('#dcb980', a, grain=.16, seed=s)
    # Walls of paulownia with dovetailed corners.
    for i in range(3):
        y = .055 + (i + .5) * (H / 3)
        for z in (-1, 1):
            m.put(box(W * 2 - .004, H / 3 - .004, .026, .005, 1, (5, 1, 1)), k(0, i + z), 'wood', at=(0, y, z * (D - .013)))
        for x in (-1, 1):
            m.put(box(.026, H / 3 - .004, D * 2 - .054, .005, 1, (1, 1, 3)), k(2, i + x * 3), 'wood', at=(x * (W - .013), y, 0))
            for z in (-1, 1):
                m.put(box(.032, H / 6, .032, .004), wood('#b98d55', 1, seed=i), 'wood', at=(x * (W - .013), y + H / 12 * (-1) ** i, z * (D - .013)))
    m.put(box(W * 2 + .03, .04, D * 2 + .03, .010), wood('#b98d55', 0), 'wood', at=(0, .037, 0))
    for x in (-.36, .36):
        for z in (-.20, .20):
            m.put(box(.09, .022, .07, .007), OAK_DARK, 'wood', at=(x, .011, z))
    for z in (-1, 1):
        m.put(box(W * 2 + .012, .020, .036, .005), wood('#b98d55', 0, seed=4), 'wood', at=(0, .055 + H + .008, z * (D - .016)))
    for x in (-1, 1):
        m.put(box(.036, .020, D * 2 - .06, .005), wood('#b98d55', 2, seed=4), 'wood', at=(x * (W - .016), .055 + H + .008, 0))
    # Copper corners, lock and side handles.
    for x in (-1, 1):
        for z in (-1, 1):
            for y in (.085, .345):
                m.put(box(.058, .050, .058, .008), stone('#c78a4a', vary=.1), 'brass', at=(x * (W - .022), y, z * (D - .022)))
        m.put(tube([[x * (W + .006), .26, -.065], [x * (W + .036), .235, -.045], [x * (W + .036), .235, .045], [x * (W + .006), .26, .065]], .009, 7, 14), '#8a6238', 'brass', crease=180)
        for z in (-.065, .065):
            m.put(lathe([[.020, 0], [.018, .006], [0, .010]], 10, flat=True), '#c78a4a', 'brass', at=(x * W, .26, z), turn=(0, 0, -90 * x))
    m.put(plate([[-.075, -.055], [-.055, -.075], [.055, -.075], [.075, -.055], [.075, .05], [.0, .08], [-.075, .05]], .012, .004), '#c78a4a', 'brass', at=(0, .275, D + .004), crease=30)
    m.put(ring(.030, .007, 18, 6), '#8a6238', 'brass', at=(0, .235, D + .020), turn=(75, 0, 0), crease=180)
    m.put(ball((.016, .016, .010), 1), '#8a6238', 'brass', at=(0, .290, D + .012), crease=180)
    # Seed drawers painted on the front as little plaques.
    for i, x in enumerate((-.31, -.20, .20, .31)):
        m.put(box(.085, .10, .010, .003), k(0, i + 9), 'wood', at=(x, .19, D + .003)); m.put(ball((.010, .010, .010), 1), '#c78a4a', 'brass', at=(x, .165, D + .012), crease=180)
        m.put(box(.05, .032, .004, .001), IVORY, 'matte', at=(x, .212, D + .009)); m.put(ball((.008, .010, .003), 1), ('#c43d32', '#7a4fc0', '#e8a23a', '#3f8f5a')[i], 'matte', at=(x, .212, D + .011), ao=0)
    # The lid, open, with a sprig of paulownia painted inside.
    since = m.count
    m.put(box(W * 2 + .02, D * 2 - .03, .030, .010, 1, (5, 3, 1)), k(0, 7), 'wood', at=(0, D - .015, 0))
    for x in (-1, 1):
        m.put(box(.030, D * 2 - .03, .050, .006), wood('#b98d55', 1, seed=x), 'wood', at=(x * (W - .005), D - .015, .012)); 
    for y in (.012, D * 2 - .042):
        m.put(box(W * 2 + .02, .030, .050, .006), wood('#b98d55', 0, seed=y), 'wood', at=(0, y + .0, .012))
    z = .018
    for a in (-38, 0, 38):
        o = np.array([[0, 0], [.035, .03], [.055, .075], [.035, .12], [0, .150], [-.035, .12], [-.055, .075], [-.035, .03]])
        m.put(plate(o * .78, .005, .001), fade('#7fae62', '#4f8450'), 'satin', at=(0, .205, z), turn=(0, 0, 180 + a), crease=30, ao=0)
        m.put(tube([[0, .205, z + .003], [np.sin(np.radians(a)) * -.09, .205 - np.cos(np.radians(a)) * .09, z + .003]], .0022, 4, 2), '#cfe0a0', 'satin', crease=180, ao=0)
    for x, n in ((-.075, 4), (0, 6), (.075, 4)):
        m.put(tube([[x * .3, .21, z], [x, .23 + n * .024, z]], .0032, 4, 2), '#5b7f45', 'satin', crease=180, ao=0)
        for i in range(n):
            for s in (-1, 1):
                m.put(ball((.012, .015, .005), 1), ('#8a62c0', '#a884d8')[i % 2], 'satin', at=(x + s * (.013 - i * .001), .245 + i * .022, z + .002), turn=(0, 0, s * -25), crease=180, ao=0)
    m.group(at=(0, .055 + H + .018, -D + .02), turn=(-14, 0, 0), since=since)
    for x in (-.28, .28):
        m.put(tube([[x - .04, .055 + H + .015, -D + .008], [x + .04, .055 + H + .015, -D + .008]], .013, 8, 2), '#8a6238', 'brass', crease=60)
    # Inside: sachets of seeds with their flower, sacks, wooden tags.
    m.put(box(W * 2 - .06, .02, D * 2 - .06, .002), '#7a5a3a', 'wood', at=(0, .25, 0))
    flowers = [('#e8453f', '#a8202a'), ('#9a6fd0', '#6a3fa0'), ('#ffd34d', '#e08a2a'), ('#ff9fbb', '#d8557f'), ('#fff3ea', '#e8a0a8')]
    for i in range(5):
        x = -.32 + i * .160
        a, b = flowers[i]
        zz, t = (.10 if i % 2 else .13), -8 + 4 * (i % 3)
        since = m.count
        m.put(box(.128, .185, .022, .006, 1), plain('#f3e8cc', vary=.05), 'matte', at=(0, .0925, 0)); m.put(box(.130, .034, .024, .006), a, 'matte', at=(0, .176, 0))
        m.put(tube([[0, .035, .013], [.004, .095, .013]], .003, 4, 2), '#4f8450', 'leaf', crease=180, ao=0)
        for s in (-1, 1):
            m.put(ball((.017, .008, .003), 1), '#6fae58', 'leaf', at=(s * .016, .055, .013), turn=(0, 0, s * 28), crease=180, ao=0)
        blossom(m, (.004, .108, .014), (0, 0, 1), .030, a, b, cup=.15, seed=i, stamens=False)
        m.group(at=(x, .262, zz), turn=(t, (-1) ** i * 5, (-1) ** i * 2), since=since)
    for i in range(4):
        x, z, c = -.27 + i * .185, -.09 + (i % 2) * .03, ('#c9a877', '#b7906a', '#d8bc8a', '#a98a62')[i]
        m.put(lathe([[.062, 0], [.074, .03], [.070, .085], [.040, .125], [.026, .135], [.044, .165], [.030, .17], [0, .16]], 14, 20), wood(c, 1, grain=.3, seed=i), 'cloth', at=(x, .258, z), crease=180)
        m.put(ring(.030, .006, 14, 5), RED if i % 2 else '#3f6f9a', 'cloth', at=(x, .258 + .136, z), crease=180)
    rng = np.random.default_rng(3)
    for i in range(18):
        m.put(ico(0), ('#7a4f30', '#d9b064', '#4d3626')[i % 3], 'satin', at=(rng.uniform(-.36, .36), .265, rng.uniform(.17, .22)), size=(.009, .006, .006), crease=180)
    return m


def loom(name):
    m = Model(name)
    w = lambda k, s=0: wood('#a9713f', k, grain=.24, seed=s)
    dk = lambda k, s=0: wood('#74482c', k, grain=.24, seed=s)
    X, F, B = .385, .34, -.34
    for s in (-1, 1):
        m.put(box(.055, .055, .86, .014, 1, (1, 1, 6)), dk(2, s), 'wood', at=(s * X, .028, 0))
        m.put(box(.050, 1.00, .050, .010, 1, (1, 7, 1)), w(1, s), 'wood', at=(s * X, .54, B + .10)); m.put(box(.050, .60, .050, .010, 1, (1, 5, 1)), w(1, s + 3), 'wood', at=(s * X, .34, F - .02))
        m.put(box(.044, .050, .66, .009, 1, (1, 1, 5)), w(2, s + 5), 'wood', at=(s * X, .58, .02)); m.put(box(.038, .040, .62, .008), w(2, s + 7), 'wood', at=(s * X, .22, .02))
        m.put(box(.044, .046, .44, .009), w(2, s + 9), 'wood', at=(s * X, .985, -.06)); m.put(tube([[s * X, .59, .20], [s * X, .98, .13]], .018, 7, 2), w(1, s), 'wood', crease=60)
        for y, z in ((.58, B + .10), (.22, B + .10), (.985, B + .10), (.58, F - .02), (.22, F - .02)):
            m.put(box(.064, .064, .064, .010), dk(1, y + z), 'wood', at=(s * X, y, z)); nail(m, (s * (X + .032), y, z), .010, (0, 0, -90 * s))
    for y, z, r in ((1.02, B + .10, .022), (.30, F - .02, .020), (.30, B + .10, .020)):
        m.put(tube([[-X, y, z], [X, y, z]], r, 8, 6), w(0, y), 'wood', crease=60)
    # Rollers: warp behind, finished silk in front.
    m.put(tube([[-X - .07, .60, B + .02], [X + .07, .60, B + .02]], .048, 14, 6), w(0, 3), 'wood', crease=60); m.put(tube([[-.30, .60, B + .02], [.30, .60, B + .02]], .058, 18, 2), '#ece2cc', 'cloth', crease=60)
    m.put(tube([[-X - .07, .545, F + .01], [X + .07, .545, F + .01]], .040, 14, 6), w(0, 5), 'wood', crease=60)
    for s in (-1, 1):
        for q in range(4):
            a = q * TAU / 4 + .4
            m.put(tube([[s * (X + .055), .545, F + .01], [s * (X + .055), .545 + np.sin(a) * .085, F + .01 + np.cos(a) * .085]], .009, 6, 2), dk(1), 'wood', crease=60)
    # Threads: the warp rises to the heddles, through the reed, to the cloth.
    n = 44
    A = []
    for i in range(n):
        x = -.285 + .57 * i / (n - 1)
        up = .035 if i % 2 else -.028
        A.append(([x, .655, B + .02], [x, .628 + up, -.05])); A.append(([x, .628 + up, -.05], [x, .600, .105]))
    V, T = [], []
    for p, q in A:
        k = len(V); r = .0021
        for c in (p, q):
            V += [[c[0] - r, c[1], c[2]], [c[0], c[1] + r, c[2]], [c[0] + r, c[1], c[2]]]
        T += [[k, k + 1, k + 4], [k, k + 4, k + 3], [k + 1, k + 2, k + 5], [k + 1, k + 5, k + 4], [k + 2, k, k + 3], [k + 2, k + 3, k + 5]]
    m.put((np.array(V), np.array(T)), '#efe6d2', 'cloth', crease=180, ao=.3, edge=0)
    m.put((np.array(V), np.array(T)[:, ::-1]), '#efe6d2', 'cloth', crease=180, ao=.3, edge=0)
    for z, dy in ((-.07, .0), (-.03, .03)):
        for y in (.74 + dy, .52 + dy):
            m.put(box(.64, .020, .016, .004), w(0, z), 'wood', at=(0, y, z))
        for i in range(34):
            x = -.285 + .57 * i / 33
            m.put(box(.0035, .20, .003, 0), '#d9c79c', 'cloth', at=(x, .63 + dy, z), ao=.2, edge=0)
        for x in (-.2, .2):
            m.put(tube([[x, .75 + dy, z], [x, 1.0, -.06]], .004, 5, 2), '#c43d32', 'cloth', crease=180)
    m.put(tube([[-X, 1.0, -.06], [X, 1.0, -.06]], .017, 8, 4), dk(0), 'wood', crease=60)
    for x in (-.2, .2):
        m.put(lathe([[.030, -.010], [.022, 0], [.030, .010]], 14, flat=True), dk(1), 'wood', at=(x, 1.0, -.06), turn=(0, 0, 90))
    m.put(box(.66, .042, .026, .007), w(0, 8), 'wood', at=(0, .665, .075)); m.put(box(.66, .032, .026, .007), w(0, 9), 'wood', at=(0, .555, .075))
    for i in range(40):
        m.put(box(.0035, .08, .008, 0), '#c9a76a', 'wood', at=(-.285 + .57 * i / 39, .61, .075), ao=.2, edge=0)
    # The brocade: indigo with gold hexagons and red blossoms, rolling down in front.
    def silk(u, v):
        t = v * 1.0
        z = np.where(t < .32, .105 + (F + .01 - .105) * t / .32, F + .01 + .040 * np.sin(np.clip((t - .32) / .12, 0, 1) * PI / 2))
        y = np.where(t < .32, .600 - .01 * t, .592 - .040 * (1 - np.cos(np.clip((t - .32) / .12, 0, 1) * PI / 2)) - .37 * np.clip((t - .44) / .56, 0, 1))
        return -.285 + .57 * u, y, z + .006 * np.sin(u * 9) * np.clip(t - .5, 0, 1)
    V, T = sheet(silk, 58, 58, .008)
    def brocade(P, N):
        x = P[:, 0]
        s = np.where(P[:, 1] > .585, P[:, 2] - .105, .245 + (.590 - P[:, 1]))
        q = np.stack([x / .142, s / .123], 1)
        odd = np.floor(q[:, 1]) % 2
        c = np.stack([(q[:, 0] + odd * .5) % 1 - .5, q[:, 1] % 1 - .5], 1) * [.142, .123]
        d = np.maximum(np.abs(c[:, 1]), np.abs(c[:, 1]) * .5 + np.abs(c[:, 0]) * .866)
        a, r = np.arctan2(c[:, 0], c[:, 1]), np.hypot(c[:, 0], c[:, 1])
        petal = smooth(.004, -.003, r - .034 * (.72 + .28 * np.cos(a * 5)))
        base = np.broadcast_to(tone('#263a72'), P.shape) * (.92 + .16 * noise(P * [60, 60, 60], 1))[:, None]
        base = mix(base, np.broadcast_to(tone('#e9c469'), P.shape), smooth(.0075, .0035, np.abs(d - .054)))
        flower = np.where((np.floor(q[:, 0] + odd * .5) % 2 == 0)[:, None], tone('#e0544a'), tone('#f6e6c4'))
        base = mix(base, flower, petal)
        base = mix(base, np.broadcast_to(tone('#e9c469'), P.shape), smooth(.011, .006, r) + smooth(.268, .271, np.abs(x)))
        return base
    m.put((V, T), brocade, 'satin', crease=70, edge=.3)
    for i in range(34):
        x = -.28 + .56 * i / 33
        m.put(box(.0045, .035, .004, 0), '#e9c469', 'cloth', at=(x, .180 + .004 * (i % 3), F + .052), ao=.2, edge=0)
    # Shuttle, a basket with balls of silk, a bench for the weaver.
    m.put(ball((.085, .014, .020), 2), wood('#c98f5a', 0), 'lacquer', at=(.05, .622, .16), turn=(0, 12, 0), crease=180); m.put(box(.07, .006, .016, .003), '#d8453b', 'cloth', at=(.05, .634, .16), turn=(0, 12, 0))
    m.put(lathe([[.070, 0], [.085, .02], [.092, .075], [.096, .080], [.086, .082], [.078, .02], [0, .02]], 18, flat=True), lambda P, N: tone('#cda063') * (.80 + .35 * (np.sin(np.arctan2(P[:, 0], P[:, 2]) * 18) * np.sin(P[:, 1] * 190) > 0))[:, None], 'wood', at=(.20, .0, .10), crease=50)
    for i, c in enumerate(('#d8453b', '#3f6fb0', '#e9b84a', '#5fa57a', '#c98ac0')):
        a = i * TAU / 4
        r = .034 if i < 4 else 0
        m.put(ball(.033, 2), lambda P, N, c=c: tone(c) * (.90 + .18 * np.sin(P[:, 0] * 260 + P[:, 1] * 180))[:, None], 'cloth', at=(.20 + np.cos(a) * r, .075 + (.034 if i == 4 else 0), .10 + np.sin(a) * r), crease=180)
    return m


def onigiri(name):
    m = Model(name)
    # A lamp shaped like a rice ball on a lacquered stand: the rice glows from inside.
    m.put(box(.46, .032, .34, .012, 1), wood('#8a4a34', 0, grain=.16), 'lacquer', at=(0, .036, 0)); m.put(box(.48, .010, .36, .004), GOLD, 'gold', at=(0, .020, 0)); m.put(box(.42, .02, .30, .006), INK, 'lacquer', at=(0, .010, 0))
    V, T = ico(3)
    a, r = np.arctan2(V[:, 1], V[:, 0]), np.hypot(V[:, 0], V[:, 1])
    side = sum(np.maximum(np.cos(a - np.radians(q)), 0) ** 4.5 for q in (-90, 30, 150)) ** (-1 / 4.5)
    V = np.stack([np.cos(a) * r ** .72 * side * .148, .150 + np.sin(a) * r ** .72 * side * .148, np.sign(V[:, 2]) * np.abs(V[:, 2]) ** .8 * .118], 1)
    m.put((V, T), lambda P, N: mix(np.broadcast_to(tone('#f8d9a0'), P.shape), np.broadcast_to(tone('#fff8ea'), P.shape), smooth(.03, .30, P[:, 1])), 'matte', at=(0, .025, 0), crease=180, glow='#7a5528', ao=.35, edge=0)
    # Grains on the skin.
    rng = np.random.default_rng(5)
    V2, T2, N2, _ = facing(V, T, 180)
    tri = V2[T2]
    area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
    pick = rng.choice(len(T2), 520, p=area / area.sum())
    P = tri[pick].mean(1); N = unit(N2[T2[pick]].mean(1))
    keep = ~((np.abs(P[:, 0]) < .088) & (P[:, 1] < .195)) & (P[:, 1] > .03)
    P, N = P[keep], N[keep]
    G, F = ico(0)
    vs, ts, cs, ns = [], [], [], []
    for i, (p, n) in enumerate(zip(P, N)):
        a = unit(np.cross(n, rng.normal(size=3))); b = np.cross(n, a)
        vs.append(p + G[:, :1] * a * .0145 + G[:, 1:2] * b * .0065 + G[:, 2:] * n * .0062 + [0, .025, 0]); ts.append(F + i * len(G)); ns.append(unit(G * 1.0 @ np.stack([a, b, n]) * .5 + n)); cs.append(np.broadcast_to(mix(tone('#ffe7bd'), tone('#fffaf0'), smooth(.03, .28, p[1])) * rng.uniform(.95, 1.03), G.shape))
    T3 = np.concatenate(ts); V3 = np.concatenate(vs)
    m.bits.append(dict(V=V3, T=T3 if np.linalg.det(np.eye(3)) > 0 else T3, N=np.concatenate(ns), C=np.concatenate(cs), material='matte', glow=tone('#6a4a24'), ao=.3))
    # Nori, wrapped in front, with a bright edge; a pickled plum at the heart.
    def nori(u, v):
        x = (u - .5) * .175
        y = .046 + .165 * v
        z = .125 - .022 * (np.abs(u - .5) * 2) ** 3 - .010 * smooth(.6, 1, v) - .016 * smooth(.25, 0, v)
        return x, y, z
    for s in (1, -1):
        V, T = sheet(nori, 10, 9, .006)
        V[:, 2] *= s
        m.put((V, T if s > 0 else T[:, ::-1]), lambda P, N: tone('#1f4a3a') * (.80 + .5 * noise(P, 40))[:, None], 'satin', crease=70)
    m.put(ball((.030, .026, .018), 2), lambda P, N: mix(np.broadcast_to(tone('#a8202a'), P.shape), np.broadcast_to(tone('#e8504a'), P.shape), noise(P, 60)), 'glaze', at=(0, .275, .110), crease=180)
    # A sleepy smile.
    for s in (-1, 1):
        t = np.linspace(-1, 1, 7)
        m.put(tube(np.stack([s * .050 + t * .013, .240 - .007 * (1 - t ** 2), np.full(7, .127)], 1), .0035, 5, 9), INK, 'matte', crease=180, ao=0)
        m.put(ball((.012, .007, .003), 1), '#ff9f8f', 'matte', at=(s * .078, .222, .117), turn=(0, s * 22, 0), crease=180, ao=0)
    return m


def fishflag(m, at, length, r, colour, belly, seed=0, blow=.0):
    """A carp of cloth full of wind: mouth hoop, scales, eye, tail."""
    n, k = 18, 16
    t = np.linspace(0, 1, n)
    rad = r * np.interp(t, [0, .06, .3, .65, .84, .92, 1], [.92, 1.0, 1.02, .72, .40, .58, .92])
    flat = np.interp(t, [0, .7, .9, 1], [1, .85, .35, .16])
    x = t * length
    y = -.10 * length * t ** 1.4 * (1 - blow) + .045 * length * np.sin(t * 6 + seed)
    z = .06 * length * np.sin(t * 5 + seed * 2) * t
    a = np.arange(k + 1) * TAU / k
    V = np.stack([np.broadcast_to(x[:, None], (n, k + 1)), y[:, None] + rad[:, None] * np.sin(a) * (1 + .55 * smooth(.86, 1, t))[:, None], z[:, None] + (rad * flat)[:, None] * np.cos(a)], -1).reshape(-1, 3)
    # A notch in the tail.
    u = np.repeat(t, k + 1); h = np.tile(np.abs(np.sin(a)), n)
    V[:, 0] -= smooth(.9, 1, u) * (1 - h) * length * .11
    T = grid_faces(n, k + 1)
    side = np.tile(np.sin(a), n)
    c0, c1 = tone(colour), tone(belly)
    ang = np.tile(a, n)
    scale = np.abs(np.sin(u * 40 + np.where((np.floor(ang / TAU * 16) % 2) > 0, PI / 2, 0)))
    C = mix(np.broadcast_to(c1, V.shape), np.broadcast_to(c0, V.shape), smooth(-.75, -.25, side))
    C = mix(C, np.broadcast_to(np.clip(c0 * 1.45 + .08, 0, 1), V.shape), smooth(.82, .98, scale) * (u > .24) * (u < .86) * (side > -.5) * .8)
    C = mix(C, np.broadcast_to(c1, V.shape), smooth(.03, .0, np.abs(u - .22)) + smooth(.04, .0, u))
    C = mix(C, np.broadcast_to(np.clip(c0 * .72, 0, 1), V.shape), (smooth(.4, 1, np.sin(np.tile(a, n) * 8)) * smooth(.86, .92, u)))
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    mid = np.stack([np.repeat(x, k + 1), np.repeat(y, k + 1), np.repeat(z, k + 1)], 1)
    if (f * (V - mid)[T[:, 0]]).sum() < 0:
        T = T[:, ::-1]
    N = unit((V - mid) * [.2, 1, 1.0] / np.stack([np.ones(len(V)), np.repeat(rad, k + 1), np.repeat(rad * flat, k + 1)], 1))
    o = np.asarray(at, float)
    m.bits.append(dict(V=np.concatenate([V, V]) + o, T=np.concatenate([T, T[:, ::-1] + len(V)]), N=np.concatenate([N, -N]), C=np.concatenate([C, C * .55]), material='cloth', glow=None, ao=.5))
    m.put(ring(r * .93, r * .07, 18, 5), '#f6efdf', 'satin', at=o, turn=(0, 0, 90), crease=180)
    for s in (-1, 1):
        for q, c, d in ((.36, '#fff8ea', .0), (.24, '#27222b', .006), (.10, '#ffffff', .010)):
            i = 2
            e = np.array([length * .115 + (.02 * r if q < .2 else 0), r * .22 + y[i] + (.10 * r if q < .2 else 0), s * (r * .96 * flat[i] + d * .4)])
            m.put(ball((r * q, r * q, r * .06), 2 if q > .3 else 1), c, 'satin', at=o + e, turn=(-s * 14, 0, 0), crease=180, ao=0, edge=0)
        V, T = sheet(lambda uu, vv: (length * (.34 + .13 * uu + .03 * vv), y[6] - r * .15 - r * .75 * vv * (1 - .35 * uu), s * (r * .98 + r * .35 * vv)), 5, 4, .006)
        m.put((V, T), np.clip(c0 * 1.25, 0, 1), 'cloth', at=o, crease=70)


def koinobori(name):
    m = Model(name)
    m.put(lathe([[.105, 0], [.11, .02], [.10, .05], [.06, .065], [0, .065]], 8, flat=True), stone('#b0b1ab', moss=.35), 'stone', crease=30)
    m.put(tube([[0, .05, 0], [0, 1.0, 0], [0, 2.0, 0]], [.024, .021, .017], 10, 12), lambda P, N: mix(np.broadcast_to(tone('#3b2a2c'), P.shape), np.broadcast_to(tone('#b3372f'), P.shape), smooth(1.60, 1.62, P[:, 1])), 'lacquer', crease=60)
    for y in (.10, .70, 1.30, 1.62):
        m.put(lathe([[.024, 0], [.030, .006], [.030, .022], [.024, .028]], 12, flat=True), GOLD, 'gold', at=(0, y, 0), crease=40)
    # The wheel of arrows that whirs on top.
    m.put(ball(.036, 2), GOLD, 'gold', at=(0, 2.075, 0), crease=180)
    for i in range(8):
        a = i * TAU / 8
        m.put(tube([[0, 2.015, 0], [0, 2.015 + np.sin(a) * .085, np.cos(a) * .085]], .0045, 5, 2), GOLD, 'gold', crease=180)
        m.put(plate([[-.013, 0], [.013, 0], [.018, .028], [0, .042], [-.018, .028]], .005), (RED, '#fff3dc')[i % 2], 'satin', at=(0, 2.015 + np.sin(a) * .068, np.cos(a) * .068), turn=(0, 90, 0) if False else (0, 90, 90 - np.degrees(a) - 90 + 0), crease=30)
    m.put(tube([[0, 1.955, 0], [.07, 1.95, 0]], .009, 6, 2), INK, 'iron', crease=180)
    m.put(tube([[.055, 1.95, 0], [.052, .95, 0], [.025, .72, 0]], .0042, 5, 6), '#efe3c4', 'cloth', crease=180)
    # Streamers of five colours, then father, mother and child.
    for i, c in enumerate(('#e0483f', '#f6c14d', '#fff3e0', '#3f9a78', '#3a68b8')):
        y0 = 1.90 - i * .022
        m.put(sheet(lambda u, v, y0=y0, i=i: (.06 + .60 * v * (1 - i * .05), y0 - .035 * v + .035 * np.sin(v * 8 + i) * v - .017 * u, .03 * np.sin(v * 7 + i * .8) * v + .002 * i), 2, 16, .005), c, 'cloth', crease=70)
    fishflag(m, (.075, 1.605, 0), .62, .115, '#2b3350', '#f2ead8', 0, .3)
    fishflag(m, (.075, 1.315, 0), .54, .096, '#d8453b', '#fbe9d4', 1.2, .3)
    fishflag(m, (.075, 1.070, 0), .44, .078, '#3b86c8', '#f4efe0', 2.6, .3)
    for y in (1.605, 1.315, 1.070):
        m.put(tube([[.054, y, 0], [.078, y + .055, 0]], .0035, 4, 2), '#efe3c4', 'cloth', crease=180); m.put(tube([[.054, y, 0], [.078, y - .055, 0]], .0035, 4, 2), '#efe3c4', 'cloth', crease=180)
    return m


def dragon_kite(name):
    """A kite with a dragon's head and a long body of paper discs. The body swings: node `kite`."""
    m = Model(name)
    m.put(lathe([[.13, 0], [.135, .02], [.125, .055], [.08, .075], [0, .075]], 8, flat=True), stone('#b0b1ab', moss=.35), 'stone', crease=30)
    cane(m, 0, 0, 1.86, .027, 3, (0, 0), .27, '#c9a55a', '#8f6f3a', base=.05)
    m.put(tube([[0, 1.84, 0], [-.03, 1.93, 0], [-.10, 1.96, 0]], [.016, .012, .008], 7, 8), wood('#8f6f3a', 0), 'wood', crease=180); m.put(ball(.028, 1), GOLD, 'gold', at=(0, 1.885, 0), crease=180)
    m.joint('kite', (0, 1.55, 0))
    # The path of the body: an S that floats around the pole.
    t = np.linspace(0, 1, 22)
    P = spline(np.array([[-.30, 1.83, .10], [-.10, 1.72, .22], [.24, 1.62, .16], [.32, 1.45, -.06], [.08, 1.30, -.19], [-.24, 1.20, -.10], [-.36, 1.05, .06], [-.22, .92, .15], [-.02, .84, .12]]), 34)
    d = unit(np.gradient(P, axis=0))
    c = [tone('#e0483f'), tone('#f39a3a'), tone('#f7c94d')]
    for i in range(2, 34):
        r = .100 * (1 - .62 * (i / 33) ** 1.3)
        q = unit(d[i]); yaw, pitch = np.degrees(np.arctan2(q[0], q[2])), -np.degrees(np.arcsin(q[1]))
        since = m.count
        def disc(V, N, i=i, r=r):
            k = np.hypot(V[:, 0], V[:, 1]) / r
            a = np.arctan2(V[:, 1], V[:, 0])
            col = mix(np.broadcast_to(c[i % 3], V.shape), np.broadcast_to(tone('#fff0c8'), V.shape), smooth(.10, .04, np.abs(k - .72)))
            return mix(col, np.broadcast_to(tone('#8c1f22'), V.shape), smooth(.34, .28, k) * (np.cos(a * 5) > -.2))
        a = np.linspace(0, TAU, 20, endpoint=False)
        V, T = lathe([[r, -.004], [r, .004], [r * .72, .006], [r * .3, .006], [0, .006]], 16, flat=True)
        V = np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1)
        m.put((V, T), disc, 'cloth', crease=40, ao=.4)
        W = V * [1, 1, -1]
        m.put((W, T[:, ::-1]), disc, 'cloth', crease=40, ao=.4)
        # Spine crest and little whiskers with feathers.
        m.put(plate([[-.016, 0], [.016, 0], [.004, r * .55], [0, r * .62], [-.006, r * .5]], .006), '#3f9a78', 'cloth', at=(0, r * .95, 0), turn=(0, 90, 0), crease=30)
        for s in (-1, 1):
            m.put(tube([[s * r, 0, 0], [s * (r + .045), -.004, 0]], .0025, 4, 2), '#e9d3a0', 'wood', crease=180, ao=0)
            m.put(ball((.012, .006, .004), 0), '#fff3dc', 'cloth', at=(s * (r + .050), -.005, 0), crease=180, ao=0)
        m.group(at=P[i], turn=(pitch, yaw, 0), since=since)
    for z in (-.02, .02):
        m.put(tube(P[1:] + [0, z * .8, z], .0022, 3, 34), '#f7e7c4', 'cloth', crease=180, ao=0)
    # Tail ribbons.
    for i, cc in enumerate(('#e0483f', '#f7c94d', '#3f9a78')):
        m.put(sheet(lambda u, v, i=i: (P[-1][0] + .20 * v + .015 * np.sin(v * 9 + i), P[-1][1] - .10 * v - .012 * u + .02 * np.sin(v * 8 + i * 2), P[-1][2] + (i - 1) * .02 - .05 * v), 2, 12, .004), cc, 'cloth', crease=70)
    # The head, sculpted.
    k = Clay()
    k.ball((0, 0, 0), (.090, .080, .090), .03, 'a'); k.ball((0, -.012, .105), (.062, .046, .075), .03, 'a'); k.ball((0, .010, .165), (.045, .032, .025), .02, 'a')
    for s in (-1, 1):
        k.ball((s * .047, .062, .050), (.026, .020, .030), .015, 'a'); k.ball((s * .022, .030, .178), (.013, .012, .012), .008, 'a'); k.ball((s * .066, -.022, .035), (.028, .032, .040), .02, 'a')
    k.ball((0, -.056, .095), (.042, .017, .070), .012, 'a')
    V, T = k.skin(.0075, 1600)
    since = m.count
    m.put((V, T), lambda P, N: mix(np.broadcast_to(tone('#e0483f'), P.shape), np.broadcast_to(tone('#f7b04a'), P.shape), smooth(.03, .17, P[:, 2]) * .8 + smooth(-.03, -.07, P[:, 1]) * .6), 'satin', crease=180)
    for s in (-1, 1):
        m.put(ball((.021, .023, .014), 2), '#fff8e4', 'glaze', at=(s * .057, .050, .076), turn=(0, s * 42, 0), crease=180, ao=0); m.put(ball((.0095, .012, .006), 1), INK, 'glaze', at=(s * .065, .049, .090), turn=(0, s * 42, 0), crease=180, ao=0)
        m.put(tube([[s * .035, .080, -.01], [s * .060, .135, -.045], [s * .050, .180, -.10]], [.013, .010, .003], 7, 9), GOLD, 'gold', crease=180); m.put(tube([[s * .055, .125, -.040], [s * .085, .150, -.045]], [.007, .002], 6, 3), GOLD, 'gold', crease=180)
        m.put(tube([[s * .030, .005, .185], [s * .085, .020, .210], [s * .130, -.010, .180], [s * .165, .010, .145]], [.006, .005, .004, .002], 5, 14), '#f7c94d', 'satin', crease=180)
        for i in range(5):
            a = i * .5 - .7
            m.put(ball((.012, .042 - .004 * i, .020), 1), ('#3f9a78', '#57b88f')[i % 2], 'cloth', at=(s * (.082 + .010 * np.cos(a)), .035 - i * .026, -.045), turn=(35, 0, s * (-60 - i * 20)), crease=180)
        for z in (.10, .135):
            m.put(lathe([[.006, 0], [0, -.018]], 5, flat=True), '#fff8e4', 'glaze', at=(s * .035, -.030, z), ao=0)
            m.bits[-1]['T'] = m.bits[-1]['T'][:, ::-1]
    for i in range(6):
        m.put(ball((.012, .030 - .002 * i, .022), 1), ('#3f9a78', '#57b88f')[i % 2], 'cloth', at=(0, .082 - i * .020, -.030 - i * .012), turn=(-50 - i * 12, 0, 0), crease=180)
    m.put(tube([[0, -.075, .10], [0, -.115, .11], [.01, -.14, .09]], [.014, .009, .002], 6, 7), '#57b88f', 'cloth', crease=180)
    m.put(ball(.020, 2), '#8fe6f0', 'glaze', at=(0, -.030, .215), crease=180, glow='#2f7f8a')
    q = unit(np.array([-.55, .05, .80])); m.group(at=P[1] + q * .03, turn=(-np.degrees(np.arcsin(q[1])), np.degrees(np.arctan2(q[0], q[2])), 0), size=1.35, since=since)
    for e in (P[1], P[18]):
        m.put(tube([[0, 1.90 if e[1] > 1.5 else 1.45, 0], (np.array([0, 1.8 if e[1] > 1.5 else 1.4, 0]) + e) / 2, e], .003, 4, 6), '#efe3c4', 'cloth', crease=180, ao=0)
    m.swing = dict(node='kite', axis=1, angle=9, tilt=2.5, seconds=5)
    return m


C = 'catalogo/'
MODELS = {
    C + 'ramen_stall-v2': ramen_stall, C + 'arcade_cabinet-v2': arcade, C + 'firework_stand-v2': firework_stand, C + 'taiko_drum-v2': taiko,
    C + 'ltd_hina_dolls-v2': hina, C + 'ltd_setsubun_altar-v2': setsubun, C + 'ltd_kiri_seed_chest-v2': seed_chest, C + 'ltd_nishijin_loom-v2': loom,
    C + 'onigiri_lamp-v2': onigiri, C + 'koinobori-v2': koinobori, C + 'ltd_dragon_kite-v2': dragon_kite,
}

"""The treasure of the day: the chest and its lid (hinged at the back), the hole in the ground, the spade."""
from bits import *

WOOD, DARK = '#a8602f', '#6b3820'


def koban(m, at, turn, s=1.0, c='#ffd65a'):
    """An old oval gold coin with its hammered lines."""
    since = m.count
    a = np.linspace(0, TAU, 17)[:-1]
    o = np.column_stack([np.sin(a) * .050, np.cos(a) * .082])
    m.put(plate(o, .012, .004), fade(c, '#d8942a', 2, 0, 1), 'gold', crease=40, ao=.6)
    for i in range(4):
        for z in (-1, 1):
            m.put(tube([[-.027, -.036 + i * .024, 0], [.027, -.036 + i * .024, 0]], .002, 3, 2, caps=False), '#fff0a8', 'gold', at=(0, 0, z * .0062), ao=0)
    m.group(at=at, turn=turn, size=s, since=since)


def mon(m, at, turn, s=1.0, c='#ffd65a'):
    """A round coin with the square hole."""
    since = m.count
    m.put(lathe([[.052, -.006], [.056, -.003], [.056, .003], [.052, .006], [.046, .004], [0, .004]], 16, flat=True), c, 'gold', crease=40, ao=.6); m.put(lathe([[0, -.004], [.046, -.004], [.052, -.006]], 16, flat=True), c, 'gold', crease=40, ao=.6)
    m.put(box(.024, .0095, .024, .002), '#8a5a1c', 'gold', ao=.2)
    m.group(at=at, turn=turn, size=s, since=since)


def gem(m, at, r, c, glow, turn=(0, 0, 0)):
    m.put(lathe([[0, -r], [r, -r * .1], [r * .92, r * .22], [r * .55, r * .52], [0, r * .52]], 8, flat=True), c, 'glaze', at=at, turn=turn, crease=10, ao=.2, glow=glow)


def rivets(m, points, normal, r=.0095):
    n = np.asarray(normal, float)
    for p in points:
        m.put(ball((r, r, r), 1), '#fff0b4', 'gold', at=np.asarray(p) + n * r * .2, crease=180, ao=.3)


def chest(name):
    m = Model(name)
    w = lambda c, ax=0, s=0: wood(c, ax, seed=s, grain=.30)
    X, Z = .355, .235
    for y, h, i in ((.055, .085, 0), (.143, .086, 1), (.231, .086, 2), (.317, .082, 3)):  # planks, each its own colour
        for s in (-1, 1):
            m.put(box(X * 2, h, .032, .008, 1, (6, 1, 1)), w((WOOD, '#b56c38')[i % 2], 0, i * 3 + s), 'wood', at=(0, y, s * (Z - .012))); m.put(box(.032, h, Z * 2 - .02, .008, 1, (1, 1, 4)), w(('#b56c38', WOOD)[i % 2], 2, i * 5 + s), 'wood', at=(s * (X - .012), y, 0))
    m.put(box(X * 2 - .03, .03, Z * 2 - .03, .004), w(DARK), 'wood', at=(0, .03, 0))
    # Iron-gold straps, corners, a rim, feet.
    for x in (-.235, .235):
        m.put(box(.070, .375, .014, .005), fade(GOLD, '#b57a26', 1, 0, .4), 'gold', at=(x, .190, Z + .006)); m.put(box(.070, .375, .014, .005), GOLD, 'gold', at=(x, .190, -Z - .006)); m.put(box(.070, .014, Z * 2 + .02, .005), GOLD, 'gold', at=(x, .008, 0))
        for e in (-1, 1):
            m.put(box(.007, .372, .018, .002), '#fff0b4', 'gold', at=(x + e * .029, .190, Z + .006), ao=.2)
        rivets(m, [(x, y, Z + .013) for y in (.05, .14, .23, .32)], (0, 0, 1))
    for x in (-1, 1):
        for z in (-1, 1):
            m.put(box(.030, .372, .030, .007), fade(GOLD, '#a87022', 1, 0, .4), 'gold', at=(x * (X - .002), .190, z * (Z - .002)))
            m.put(box(.085, .080, .036, .008), GOLD, 'gold', at=(x * (X - .028), .045, z * (Z - .004))); m.put(box(.036, .080, .085, .008), GOLD, 'gold', at=(x * (X - .004), .045, z * (Z - .028)))
            rivets(m, [(x * (X - .044), .045, z * (Z + .014))], (0, 0, z)); m.put(ball((.030, .016, .030), 1), '#8a5a24', 'gold', at=(x * (X - .03), .006, z * (Z - .03)), crease=180)
        for z in (-1, 1):  # ring handles on the sides
            m.put(ball((.012, .024, .020), 1), GOLD, 'gold', at=(x * (X + .012), .245, z * .062), crease=180)
        t = np.linspace(0, PI, 13)
        m.put(tube(np.stack([x * (X + .022 + .020 * np.sin(t)), .240 - .072 * np.sin(t), -np.cos(t) * .062], 1), .0095, 7, 22), GOLD, 'gold', crease=180)
    for z in (-1, 1):
        m.put(box(X * 2 + .03, .034, .042, .008), fade('#ffe08a', '#c98a30', 1, .34, .38), 'gold', at=(0, .372, z * (Z - .012)))
    for x in (-1, 1):
        m.put(box(.042, .034, Z * 2 + .02, .008), '#f0c25c', 'gold', at=(x * (X - .012), .372, 0))
    # The lock: a plate with a flower, a keyhole, a small seal.
    m.put(ball((.074, .078, .012), 2), fade('#ffe08a', '#c98a30', 1, .15, .33), 'gold', at=(0, .262, Z + .006), crease=180)
    m.put(ring(.062, .0055, 26, 5), '#fff0b4', 'gold', at=(0, .262, Z + .014), turn=(90, 0, 0), crease=180); m.put(ball((.011, .011, .004), 1), INK, 'iron', at=(0, .272, Z + .019), crease=180, ao=0); m.put(plate([[-.006, 0], [.006, 0], [.010, -.028], [-.010, -.028]], .006), INK, 'iron', at=(0, .268, Z + .018), ao=0)
    # Red silk, a hill of coins, gems, pearls, a scroll.
    m.put(sheet(lambda v, u: ((u - .5) * X * 1.93, .330 + .030 * np.sin(u * 13) * np.sin(v * 9) + .030 * np.abs(u - .5) * 2, (v - .5) * Z * 1.93), 14, 22), fade('#d8323a', '#7d1626', 1, .30, .39), 'cloth', crease=180)
    for z in (-1, 1):  # folds over the rim
        m.put(tube(np.stack([np.linspace(-.29, .29, 30), .392 + .006 * np.sin(np.arange(30) * 1.3), np.full(30, z * (Z - .040))], 1), .017, 7, 60), '#d8323a', 'cloth', crease=180)
    H = lambda x, z: .345 + .115 * max(0, 1 - (x / .34) ** 2 - (z / .23) ** 2) ** .8
    m.put(sheet(lambda v, u: ((u - .5) * .62, .335 + .108 * np.maximum(0, 1 - ((u - .5) * 2.0) ** 2 - ((v - .5) * 2.0) ** 2) ** .8, (v - .5) * .40), 14, 18), fade('#e8ac3a', '#9c641c', 1, .34, .44), 'gold', crease=180)
    rng = np.random.default_rng(8)
    for i in range(46):
        q, r = i * 2.39996, np.sqrt((i + .4) / 46)
        x, z = np.sin(q) * r * .285, np.cos(q) * r * .170
        turn = (rng.uniform(-90, -40) if i % 3 == 0 else rng.uniform(-30, 30), rng.uniform(0, 360), rng.uniform(-32, 32))
        at = (x, H(x, z) + .008 + .010 * rng.random(), z)
        if i % 3 == 0:
            koban(m, at, turn, .92, ('#ffd65a', '#ffe48c')[i % 2])
        else:
            mon(m, at, turn, .95, ('#ffd65a', '#f5c044', '#ffe48c')[i % 3])
    for x, z, r, c, g in ((-.17, .10, .040, '#ff4f6e', '#5a0a1c'), (.10, .13, .034, '#45d6a8', '#0a4a38'), (.20, .02, .042, '#4f9cff', '#0a2a5a'), (-.05, -.06, .036, '#b77cff', '#2f0f5a'), (-.24, -.03, .030, '#45d6a8', '#0a4a38'), (.03, .03, .030, '#ff4f6e', '#5a0a1c')):
        gem(m, (x, H(x, z) + r * .85, z), r, c, g, (rng.uniform(-25, 25), rng.uniform(0, 90), rng.uniform(-25, 25)))
    line = spline(np.array([[-.10, .0, .175], [-.02, .0, .10], [.09, .0, .06], [.17, .0, .13], [.25, .0, .16], [.29, .0, .21]]), 26)
    for i, p in enumerate(line):  # pearls that spill over the edge
        y = max(H(p[0], p[2]) + .026, .400 if p[2] > .15 else 0)
        m.put(ball(.0135, 1), '#fff4ea', 'glaze', at=(p[0], y - (.0 if p[2] < .205 else .02), p[2]), crease=180, ao=.3)
    m.put(tube([[-.27, .42, -.12], [-.10, .47, -.15]], .030, 14, 4), '#fff1d2', 'matte', crease=60); m.put(tube([[-.20, .44, -.133], [-.175, .447, -.137]], .0325, 14, 3), '#3e63a8', 'cloth', crease=60)
    for p in ([-.285, .416, -.118], [-.085, .474, -.152]):
        m.put(ball(.020, 1), '#8f2f2a', 'lacquer', at=p, crease=180)
    return m


def lid(name):
    """Its hinge is the origin: closed, it covers z from 0 to .5."""
    m = Model(name)
    X, R = .368, .250
    n = 9
    a = np.linspace(0, PI, n + 1)
    for i in range(n):  # curved staves
        q = np.linspace(a[i] + .012, a[i + 1] - .012, 4)
        o = [[np.cos(t) * R, np.sin(t) * R] for t in q] + [[np.cos(t) * (R - .030), np.sin(t) * (R - .030)] for t in q[::-1]]
        m.put(dense(plate(o, X * 2 - .02, .004), .16), wood((WOOD, '#b56c38', '#9c562a')[i % 3], 2, seed=i, grain=.30), 'wood', at=(0, 0, .250), turn=(0, 90, 0), crease=35)
    t = np.linspace(0, PI, 25)
    def band(x, wide, r0, r1, c=GOLD):
        o = [[np.cos(q) * r1, np.sin(q) * r1] for q in t] + [[np.cos(q) * r0, np.sin(q) * r0] for q in t[::-1]]
        m.put(plate(o, wide, .004), c, 'gold', at=(x, 0, .250), turn=(0, 90, 0), crease=35)
    for x in (-.235, .235):
        band(x, .070, R - .01, R + .013); band(x - .029, .007, R, R + .018, '#fff0b4'); band(x + .029, .007, R, R + .018, '#fff0b4')
        for q in np.linspace(.25, PI - .25, 7):
            m.put(ball(.0095, 1), '#fff0b4', 'gold', at=(x, np.sin(q) * (R + .014), .250 + np.cos(q) * (R + .014)), crease=180, ao=.3)
    for s in (-1, 1):  # the ends: planks, a rim, a flower of gold
        o = [[np.cos(q) * (R - .012), np.sin(q) * (R - .012)] for q in t]
        m.put(dense(plate(o, .024, .004), .08), wood('#9c562a', 0, seed=s, grain=.30), 'wood', at=(s * (X - .022), 0, .250), turn=(0, 90, 0), crease=35); band(s * (X - .010), .026, R - .030, R + .010)
        for i in range(5):
            q = i * TAU / 5
            m.put(ball((.007, .027, .019), 1), GOLD, 'gold', at=(s * (X - .006), .108 + np.cos(q) * .030, .250 + np.sin(q) * .030), turn=(np.degrees(q), 0, 0), crease=180)
        m.put(ball((.011, .016, .016), 1), '#fff0b4', 'gold', at=(s * (X - .003), .108, .250), crease=180)
        m.put(box(X * 2, .026, .030, .007), '#f0c25c', 'gold', at=(0, .008, .250 + s * (R - .010)))
    # Padded silk inside, buttoned.
    def silk(u, v):
        q = PI * (.03 + .94 * v)
        r = R - .038 - .020 * np.abs(np.sin(u * PI * 6)) ** .7 * np.abs(np.sin(v * PI * 4)) ** .7
        return (u - .5) * (X * 2 - .09), np.sin(q) * r, .250 + np.cos(q) * r
    m.put(sheet(silk, 49, 33, .004), fade('#c62c36', '#7d1626', 1, 0, .22), 'cloth', crease=180)
    for i in range(7):
        for j in range(1, 4):
            q = PI * (.03 + .94 * j / 4)
            m.put(ball(.0085, 1), GOLD, 'gold', at=((i / 6 - .5) * (X * 2 - .11), np.sin(q) * (R - .040), .250 + np.cos(q) * (R - .040)), crease=180, ao=0)
    # Clasp in front and hinges behind.
    m.put(box(.085, .095, .022, .010, 2), fade('#ffe08a', '#c98a30', 1, -.05, .06), 'gold', at=(0, .016, .508)); m.put(box(.040, .070, .014, .006), '#f0c25c', 'gold', at=(0, -.050, .512)); m.put(ball((.022, .022, .009), 1), '#ff5a6e', 'glaze', at=(0, .026, .521), crease=180, glow='#5a0a1c', ao=0); m.put(ring(.024, .0045, 18, 5), '#fff0b4', 'gold', at=(0, .026, .519), turn=(90, 0, 0), crease=180)
    for x in (-.235, .235):
        m.put(tube([[x - .040, 0, -.004], [x + .040, 0, -.004]], .014, 10, 2), '#b57a26', 'gold', crease=60)
    return m


def hole(name):
    m = Model(name)
    n = 44
    a = np.linspace(0, TAU, n + 1)
    def fn(u, v):
        q = u * TAU
        r = np.interp(v, [0, .16, .34, .50, .68, .86, 1], [.002, .20, .245, .310, .375, .440, .485]) * (1 + .055 * np.sin(q * 3 + 1) * v + .035 * np.sin(q * 7) * v)
        y = np.interp(v, [0, .16, .34, .50, .68, .86, 1], [.004, .008, .075, .128, .098, .030, -.030])
        return np.sin(q) * r, y, np.cos(q) * r
    V, T = sheet(fn, n + 1, 17)
    V = V + np.stack([noise(V, 16) - .5, (noise(V + 3, 13) - .5) * 1.4, noise(V + 7, 16) - .5], 1) * .045 * smooth(.10, .3, np.hypot(V[:, 0], V[:, 2]))[:, None]
    V[n * 17:] = V[:17]
    earth = lambda P, N: mix(ramp3(np.hypot(P[:, 0], P[:, 2]), P[:, 1]), np.broadcast_to(tone('#c79868'), P.shape), smooth(.62, .85, noise(P, 34)) * smooth(.02, .1, P[:, 1]) * .55)
    m.put(weld(V, T[:, ::-1]), earth, 'matte', crease=65)
    rng = np.random.default_rng(6)
    for i in range(46):  # clods and pebbles
        q, r = rng.uniform(0, TAU), rng.uniform(.27, .47)
        s = rng.uniform(.012, .042) * (1.25 if r > .36 else .8)
        y = np.interp(r, [.24, .31, .375, .44, .485], [.07, .125, .095, .030, .0])
        if i % 6 == 0:
            m.put(rock((s * .8, s * .55, s * .7), i, 1), stone('#a9a69c', seed=i), 'stone', at=(np.sin(q) * r, y + s * .2, np.cos(q) * r), crease=35)
        else:
            m.put(rock((s, s * .75, s * .9), i, 1), fade(('#a87650', '#8f6040', '#b98a60')[i % 3], '#5f3f2b', 1, y - s, y + s), 'matte', at=(np.sin(q) * r, y + s * .2, np.cos(q) * r), turn=(0, rng.uniform(0, 90), 0), crease=40)
    for i in range(7):  # cut roots inside
        q = i * .9 + .3
        o = np.array([np.sin(q), 0, np.cos(q)]); p = o * .262 + [0, .070 + .012 * (i % 3), 0]
        m.put(tube([p, p - o * .045 + [0, .004, 0], p - o * .080 + [.01, -.022, 0]], [.0065, .0045, .0015], 5, 6), '#c9a27a', 'wood', crease=180, ao=.3)
    for i in range(9):  # turf that was lifted with the spade
        q = i * TAU / 9 + .25; r = .445
        spray(m, np.array([[np.sin(q) * r + rng.uniform(-.03, .03), .010, np.cos(q) * r + rng.uniform(-.03, .03)] for _ in range(7)]), np.array([[np.sin(q) * .7 + rng.uniform(-.5, .5), 1, np.cos(q) * .7 + rng.uniform(-.5, .5)] for _ in range(7)]), .085, .008, '#8fbf58', '#4f8440', i, .3)
    return m


def ramp3(r, y):
    d = smooth(.16, .30, r)
    c = mix(np.broadcast_to(tone('#2a1a12'), (len(r), 3)), np.broadcast_to(tone('#8a5c3d'), (len(r), 3)), d)
    return mix(c, np.broadcast_to(tone('#a87650'), (len(r), 3)), smooth(.06, .13, y) * d)


def spade(name):
    m = Model(name)
    def blade(u, v):
        s = u * 2 - 1
        w = .108 * np.interp(v, [0, .08, .55, .80, .93, 1], [.94, 1, 1, .80, .45, .02])
        return s * w, .012 - .305 * v, .020 * np.abs(s) ** 2 * (1 - v) - .018 * np.sin(v * PI * .5)
    def steel(P, N):
        edge = smooth(-.16, -.27, P[:, 1] - np.abs(P[:, 0]) * .5)
        c = mix(np.broadcast_to(tone('#7d8a94'), P.shape), np.broadcast_to(tone('#e9f1f5'), P.shape), np.clip(edge + .25 * noise(P * [1, .3, 1], 40), 0, 1))
        return mix(c, np.broadcast_to(tone('#8a5c3d'), P.shape), smooth(.52, .70, noise(P, 17)) * smooth(-.10, -.24, P[:, 1]) * .55)
    m.materials['steel'] = dict(rough=.32, metal=.35)
    m.put(sheet(blade, 17, 20, .010), steel, 'steel', crease=50)
    for s in (-1, 1):  # rolled shoulders where the foot pushes
        m.put(tube([[s * .020, .012, .004], [s * .103, .010, .020]], .0095, 8, 4), '#8f9ca6', 'steel', crease=180)
    m.put(tube([[0, .105, .003], [0, .02, .006], [0, -.085, -.002]], [.027, .029, .010], 12, 9, squash=.85), '#8f9ca6', 'steel', crease=180)
    for y in (.030, .078):
        m.put(ball((.0075, .0075, .005), 1), '#dfe8ee', 'steel', at=(0, y, .030), crease=180, ao=.2)
    m.put(tube([[0, .07, 0], [.003, .30, 0], [-.002, .52, 0], [0, .742, 0]], [.0215, .0225, .021, .021], 12, 14), wood('#c08a52', 1, grain=.34), 'wood', crease=180)
    for i in range(9):  # cord for the hand
        m.put(ring(.0235, .0052, 16, 5), ('#c8402f', '#a83428')[i % 2], 'cloth', at=(0, .375 + i * .0098, 0), turn=(6, 0, 0), crease=180)
    m.put(tube([[.022, .372, .010], [.034, .335, .018], [.030, .295, .016]], [.0045, .004, .006], 6, 7), '#c8402f', 'cloth', crease=180)
    m.put(tube([[-.105, .770, 0], [-.05, .776, 0], [.05, .776, 0], [.105, .770, 0]], [.019, .022, .022, .019], 12, 9), wood('#9c6336', 0, grain=.3), 'wood', crease=180); m.put(ring(.0245, .007, 16, 6), GOLD, 'gold', at=(0, .738, 0), crease=180)
    for s in (-1, 1):
        m.put(ball((.012, .021, .021), 1), GOLD, 'gold', at=(s * .107, .770, 0), crease=180)
    return m


T_ = 'tesoro/'
MODELS = {T_ + 'chest': chest, T_ + 'chest_lid': lid, T_ + 'hole': hole, T_ + 'spade': spade}

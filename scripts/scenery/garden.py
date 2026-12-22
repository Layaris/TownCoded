"""Decorations of the garden: plants, stones, lanterns, water, gates."""
from bits import *

STONE = '#b3b4ae'
BARK = '#6a4637'


def bamboo(name):
    m = Model(name)
    rng = np.random.default_rng(3)
    mound(m, .37, .36, .075, 2, stones=9, stone_size=.055)
    canes = [(-.12, .02, 2.60, .040, (1, 2)), (.09, -.10, 2.25, .036, (-3, -2)), (.14, .13, 1.85, .034, (3, -4)), (-.05, .20, 1.45, .030, (6, 3)), (-.20, -.14, 1.95, .033, (-4, 5)), (.02, .02, 1.05, .026, (2, -7))]
    A, D = [], []
    for i, (x, z, h, r, lean) in enumerate(canes):
        ys = cane(m, x, z, h, r, i, lean, .27, ('#9cbb55', '#8bb052', '#a9bd58')[i % 3], ('#5f8f41', '#4f8442', '#75973f')[i % 3], base=.03)
        R = turned_by((lean[0], i * 50, lean[1]))
        for y in ys[2:]:
            if y < h * .40:
                continue
            for k in range(2 if y < h * .85 else 3):
                a = rng.uniform(0, TAU)
                p = R @ np.array([0, y, 0]) + [x, 0, z]
                l = rng.uniform(.13, .22) * (1.15 - .4 * y / h)
                q = p + np.array([np.cos(a), .55, np.sin(a)]) * l
                q[[0, 2]] = np.clip(q[[0, 2]], -.33, .33)
                m.put(tube([p, (p + q) / 2 + [0, .02, 0], q], [.0075, .005, .003], 4, 4, caps=False), '#86a04b', 'leaf', crease=180)
                for t in (.55, .8, 1, 1, 1):
                    b = a + rng.uniform(-1.1, 1.1)
                    A.append(p + (q - p) * t); D.append([np.cos(b), rng.uniform(-.55, .15), np.sin(b)])
        t = R @ np.array([0, h, 0]) + [x, 0, z]
        for k in range(6):
            b = k * TAU / 6 + i
            A.append(t); D.append([np.cos(b) * .8, rng.uniform(-.1, .9), np.sin(b) * .8])
    spray(m, A, D, .165, .019, '#a5d05c', '#3c7d3f', 4, .22)
    # Two shoots coming out of the moss.
    for x, z, h in ((.24, .02, .20), (-.02, .29, .14)):
        for i in range(4):
            m.put(lathe([[.034, 0], [.033, .3 * h], [.021, .7 * h], [0, h]], 8, 6), fade('#a98a5c', '#6e5540', vary=.12), 'wood', at=(x, .05 + i * h * .13, z), size=1 - i * .17, turn=(3 * i, i * 100, 3), crease=60)
        spray(m, [[x, .05 + h * .9, z]] * 3, [[.4, 1, .1], [-.3, 1, .3], [0, 1, -.4]], .06, .010, '#9ccb58', '#5c9445', 1, -.1)
    tufts(m, [(.28, .02, -.2), (-.30, .02, .1), (-.24, .02, -.27)], 2, .11, 6)
    return m


def hexa(m, prof, paint, at=(0, 0, 0), sides=6, turn=30, material='stone', crease=30):
    m.put(lathe(prof, sides, flat=True), paint, material, at=at, turn=(0, turn, 0), crease=crease)


def lantern_body(m, s, light, glow, flame='stone-lantern-flame', roof=.29, snowy=False, tall=1.0):
    """The kasuga lantern: lotus base, ringed post, table, room of light, roof with curled corners, jewel."""
    hexa(m, [[.235, 0], [.245, .025], [.235, .075], [.215, .085], [.20, .085], [0, .085]], s(1))
    # Lotus petals.
    for i in range(12):
        a = i * TAU / 12
        V, T = ball((.055, .040, .042), 1)
        m.put((V, T), s(i + 3), 'stone', at=(np.sin(a) * .135, .100, np.cos(a) * .135), turn=(18, np.degrees(a), 0), crease=180)
    m.put(lathe([[.105, .10], [.082, .135], [.074, .20], [.072, .34], [.092, .355], [.095, .375], [.092, .395], [.072, .41], [.074, .53], [.088, .585], [.115, .605]], 16, flat=True), s(20), 'stone', crease=50)
    hexa(m, [[0, .60], [.095, .60], [.150, .63], [.195, .655], [.20, .700], [.175, .71], [0, .71]], s(5))
    for i in range(6):
        a = i * TAU / 6 + PI / 6
        m.put(ball((.030, .018, .022), 1), s(i), 'stone', at=(np.sin(a) * .165, .655, np.cos(a) * .165), turn=(0, np.degrees(a), 0), crease=180)
    # The room: six posts, lattice on two sides, a round moon and a deer window.
    y0, y1, r = .71, .905, .135
    m.materials[flame] = dict(rough=.75, metal=0)
    m.put(lathe([[r * .80, y0], [r * .80, y1]], 6, flat=True), lambda P, N: mix(np.broadcast_to(tone(light) * .82, P.shape), np.broadcast_to(np.clip(tone(light) * 1.12, 0, 1), P.shape), smooth(.10, .02, np.abs(P[:, 1] - .80))), flame, turn=(0, 30, 0), crease=30, glow=glow, ao=.2, edge=0)
    for i in range(6):
        a = i * TAU / 6 + PI / 6
        p = np.array([np.sin(a), 0, np.cos(a)]) * r
        m.put(box(.032, y1 - y0, .032, .008), s(i + 9), 'stone', at=p + [0, (y0 + y1) / 2, 0], turn=(0, np.degrees(a), 0))
        b = i * TAU / 6
        c, turn = np.array([np.sin(b), 0, np.cos(b)]) * r * .865, np.degrees(b)
        w = r * .86
        for y in (y0 + .014, y1 - .014):
            m.put(box(w, .028, .022, .005), s(i), 'stone', at=c + [0, y, 0], turn=(0, turn, 0))
        if i % 2:
            for x in (-.022, .022):
                m.put(box(.009, y1 - y0 - .05, .012, .002), s(2), 'stone', at=c + turned_by((0, turn, 0)) @ np.array([x, 0, 0]) + [0, (y0 + y1) / 2, 0], turn=(0, turn, 0))
            m.put(box(w, .009, .012, .002), s(2), 'stone', at=c + [0, (y0 + y1) / 2, 0], turn=(0, turn, 0))
        else:
            q = np.linspace(0, TAU, 20, endpoint=False)
            h = (y1 - y0) / 2 - .012
            m.put(plate([[-w / 2, -h], [w / 2, -h], [w / 2, h], [-w / 2, h]], .012, 0, np.stack([np.cos(q), np.sin(q)], 1) * .036), s(4), 'stone', at=c + [0, (y0 + y1) / 2, 0], turn=(0, turn, 0), crease=30)
    # The roof: six curved faces, corners that curl up.
    a = np.linspace(0, TAU, 37)
    corner = np.abs(((a / (TAU / 6)) % 1) - .5) * 2  # 1 on a corner
    rows = [(.10, .898), (roof * .92, .905), (roof, .918), (roof, .945), (roof * .72, .985), (roof * .45, 1.03), (roof * .22, 1.075), (.0, 1.085)]
    V = []
    for i, (q, y) in enumerate(rows):
        k = np.cos(PI / 6) / np.cos((((a - 0) % (TAU / 6)) - PI / 6))
        lift = corner ** 5 * .055 * (q / roof) ** 3
        V.append(np.stack([np.sin(a) * q * k * (1 + corner ** 6 * .05), y + lift, np.cos(a) * q * k * (1 + corner ** 6 * .05)], 1))
    V = np.concatenate(V)
    T = grid_faces(len(rows), 37)
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (f[:, 1] * (V[T].mean(1)[:, 1] - .92)).sum() < 0:
        T = T[:, ::-1]
    V, T = weld(V, T)
    m.put((V, T), s(11), 'stone', crease=32)
    m.put(lathe([[.060, 1.065], [.075, 1.085], [.050, 1.10], [.042, 1.115], [.066, 1.14], [.068, 1.165], [.040, 1.20], [0, 1.235]], 14, 18), s(12), 'stone', crease=180)
    if snowy:
        for i in range(6):
            b = i * TAU / 6 + .5
            snow(m, (np.sin(b) * roof * .56, .985, np.cos(b) * roof * .56), .125, .055, i, detail=1)
        snow(m, (0, 1.055, 0), .13, .055, 3, detail=1); snow(m, (0, 1.195, 0), .055, .055, 4, detail=1)
        for i in range(6):
            b = i * TAU / 6 + PI / 6
            snow(m, (np.sin(b) * .165, .70, np.cos(b) * .165), .045, .035, i, detail=1)


def stone_lantern(name):
    m = Model(name)
    lantern_body(m, lambda i: stone(STONE, moss=.42, seed=i, low='#8d918c'), '#ffd08a', '#c07a34')
    tufts(m, [(.22, 0, .12), (-.23, 0, .08), (.05, 0, -.25)], 2, .10, 5)
    return m


def snow_lantern(name):
    m = Model(name)
    lantern_body(m, lambda i: stone('#a9b4bf', seed=i, low='#7f8d9c'), '#ffe0a8', '#c98a48', 'matte', .30, True)
    for i in range(9):
        a = i * TAU / 9
        snow(m, (np.sin(a) * .235, .012, np.cos(a) * .235), .078, .058 + .02 * (i % 3), i, detail=1)
    # Icicles, and a sprig of nandina with its berries.
    for i in range(12):
        a = i * TAU / 12 + .2
        l = .03 + .03 * ((i * 7) % 5) / 4
        m.put(lathe([[.0, -l], [.006, -l * .3], [.009, 0]], 5), '#dff1ff', 'glaze', at=(np.sin(a) * .262, .925, np.cos(a) * .262), crease=180, ao=0)
    p = np.array([.13, .05, .22])
    A, D = [], []
    for i in range(3):
        q = p + [(.05, .16, .02), (-.03, .13, .05), (.09, .10, -.02)][i]
        m.put(tube([p, (p + q) / 2, q], .005, 5, 4), '#7a4b3a', 'wood', crease=180)
        for k in range(7):
            b = k * TAU / 7 + i
            A.append(q); D.append([np.cos(b), .25, np.sin(b)])
        for k in range(7):
            m.put(ball(.0125, 1), '#d8352f', 'glaze', at=q + np.array([np.cos(k * 2.4) * .024, -.012 - .006 * k, np.sin(k * 2.4) * .024]), crease=180, ao=.2, edge=0)
    spray(m, A, D, .075, .012, '#4f9a5c', '#2d6446', 3, .3)
    return m


def twist(points, r, sides=9, rows=26):
    return tube(points, r, sides, rows)


def bonsai(name):
    m = Model(name)
    # Glazed pot with four feet and a rim.
    glaze = lambda P, N: mix(np.broadcast_to(tone('#2f6d86'), P.shape), np.broadcast_to(tone('#5fb0bd'), P.shape), np.clip(noise(P * [1, 2.5, 1], 12) * .9 + (P[:, 1] - .05) * 2.5, 0, 1))
    def tray(prof):
        V, T = lathe(prof, 40, flat=True)
        a = np.arctan2(V[:, 2], V[:, 0])
        k = (np.abs(np.cos(a)) ** 5 + np.abs(np.sin(a)) ** 5) ** (-1 / 5)
        V[:, 0] *= k; V[:, 2] *= k * .60
        return V, T
    m.put(tray([[.255, .035], [.275, .05], [.298, .105], [.305, .135], [.325, .142], [.330, .155], [.325, .170], [.305, .173], [.295, .160], [.29, .145]]), glaze, 'glaze', crease=50)
    m.put(tray([[.297, .140], [.29, .150], [.20, .166], [.10, .176], [0, .18]]), lambda P, N: mix(np.broadcast_to(tone('#4d8040'), P.shape), np.broadcast_to(tone('#8dbb53'), P.shape), noise(P, 18)) * (.9 + .2 * noise(P, 60))[:, None], 'leaf', crease=180, edge=0)
    for x in (-.21, .21):
        for z in (-.115, .115):
            m.put(box(.075, .045, .05, .012), glaze, 'glaze', at=(x, .022, z))
    for x in (-.17, .0, .17):
        m.put(ring(.026, .004, 14, 5), '#bfe0dc', 'glaze', at=(x, .095, .183), turn=(82, 0, 0), crease=180)
    b = wood('#8a614a', 1, grain=.34, fine=1.4)
    timber(m, [([[.08, .12, .01], [.05, .23, .02], [-.045, .33, .035], [-.04, .44, .0], [.075, .55, -.01], [.10, .66, .0], [.04, .765, .01]], [.068, .056, .049, .042, .034, .024, .012])],
           [([[.08, .235, .01], [(x + .08) / 2 * 1.02, .198, z / 2], [x, .152, z]], [.030, .024, .010]) for x, z in ((.18, .06), (.13, -.08), (.0, .09), (-.03, -.05), (.17, -.01), (.07, .10))],
           '#9a6e52', '#4e3329', '#c99e7c', voxel=.0062, triangles=2600, seed=5, k=.022, width=.016, long=.15, deep=.010, floor=.15)
    pads = [((-.20, .50, .04), (.125, .052, .11), [-.045, .37, .02]), ((.245, .59, .0), (.125, .050, .10), [.06, .53, 0]), ((-.10, .69, -.02), (.115, .048, .10), [.08, .60, 0]), ((.09, .825, .01), (.145, .068, .12), [.06, .74, 0]), ((.20, .42, -.03), (.085, .038, .075), [-.03, .40, 0])]
    for c, r, f in pads:
        m.put(tube([f, [(f[0] + c[0]) / 2, (f[1] + c[1]) / 2 + .015, c[2] / 2], [c[0], c[1] - .02, c[2]]], [.018, .013, .008], 6, 6), b, 'wood', crease=180)
    sprays(m, [p[0] for p in pads], [np.array(p[1]) * [1, 1.15, 1] for p in pads], 230, .125, 'needles', '#1f5a45', '#43935f', '#b9e085', 5, lean=.5, bend=.3, core_detail=1)
    m.put(rock((.055, .06, .045), 4, 2), stone('#a9abac', moss=.3), 'stone', at=(-.20, .23, .03), crease=30)
    m.put(rock((.03, .028, .03), 7, 1), stone('#a9abac', moss=.3), 'stone', at=(-.145, .18, .06), crease=30)
    small_lantern(m, (-.235, .172, -.05), .20)
    return m


def wind_chime(name):
    m = Model(name)
    hexa(m, [[.10, 0], [.105, .02], [.095, .045], [.06, .055], [0, .055]], stone(STONE, moss=.35), sides=8, turn=0)
    w = wood('#5a352b', 1, grain=.22)
    m.put(tube([[0, .03, 0], [0, .55, 0], [.004, 1.02, 0]], [.026, .023, .021], 10, 12), w, 'lacquer', crease=60)
    m.put(tube([[-.045, .985, 0], [.10, 1.04, 0], [.27, 1.085, 0], [.36, 1.075, 0], [.395, 1.045, 0], [.375, 1.02, 0]], [.017, .019, .017, .014, .011, .007], 8, 22), w, 'lacquer', crease=60)
    m.put(tube([[.008, .80, 0], [.09, .93, 0], [.17, 1.055, 0]], .010, 7, 8), w, 'lacquer', crease=60)
    for y in (.10, .78, 1.0):
        m.put(lathe([[.024, 0], [.030, .006], [.030, .022], [.024, .028]], 12, flat=True), GOLD, 'gold', at=(0, y, 0), crease=40)
    m.put(ball(.022, 1), GOLD, 'gold', at=(.004, 1.035, 0), crease=180)
    x, y = .31, .80
    m.put(tube([[x, 1.075, 0], [x, .915, 0]], .0045, 5, 2), RED, 'cloth', crease=180)
    m.put(ball((.017, .014, .017), 1), RED, 'cloth', at=(x, .925, 0), crease=180)
    # The glass bell, painted from inside with goldfish and waves.
    def glass(P, N):
        h = P[:, 1]
        c = mix(np.broadcast_to(tone('#e4f7f6'), P.shape), np.broadcast_to(tone('#8fd3e2'), P.shape), smooth(.02, -.10, h))
        a = np.arctan2(P[:, 0], P[:, 2])
        wave = smooth(.010, .004, np.abs(h + .070 + .008 * np.sin(a * 9)))
        c = mix(c, np.broadcast_to(tone('#3f8fc2'), P.shape), wave)
        return mix(c, np.broadcast_to(tone('#ffffff'), P.shape), smooth(.11, .06, np.hypot(a - .5, (h - .055) * 14)) * .9)
    prof = [[.062, -.100], [.080, -.092], [.094, -.050], [.100, .0], [.094, .045], [.072, .085], [.036, .107], [.018, .112], [0, .113]]
    m.put(lathe(prof, 30, 26), glass, 'glaze', at=(x, y, 0), crease=180, edge=0, ao=.3)
    m.put(lathe([[.058, 0], [0, .003]], 24, flat=True), '#3a6f8a', 'matte', at=(x, y - .096, 0), turn=(180, 0, 0), crease=60, edge=0)
    m.put(ring(.0625, .005, 26, 5), '#cdeef2', 'glaze', at=(x, y - .100, 0), crease=180)
    for g, h, c in ((.05, .010, '#e8542f'), (1.75, -.012, '#d93d30'), (3.3, .012, '#f0843a'), (4.8, -.005, '#e8542f')):
        since = m.count
        m.put(ball((.026, .014, .006), 1), fade(c, '#ffd9a0', 1, 0, .5), 'glaze', crease=180, ao=0, edge=0)
        m.put(plate([[-.020, .002], [-.034, .017], [-.052, .014], [-.040, .002], [-.052, -.012], [-.033, -.012]], .004), c, 'glaze', crease=30, ao=0, edge=0)
        m.put(ball(.0032, 0), INK, 'matte', at=(.017, .004, .006), crease=180, ao=0)
        m.group(at=(0, 0, .0985), since=since)
        m.group(at=(x, y + h, 0), turn=(0, np.degrees(g), 0), since=since)
    # The clapper and its paper wish.
    m.put(tube([[x, .70, 0], [x + .004, .60, .003], [x, .54, 0]], .0035, 5, 5), RED, 'cloth', crease=180)
    m.put(ball(.014, 1), '#d7f1f3', 'glaze', at=(x, .685, 0), crease=180)
    def strip(P, N):
        c = mix(np.broadcast_to(tone('#f7efdc'), P.shape), np.broadcast_to(tone('#f2a7b5'), P.shape), smooth(.40, .30, P[:, 1]))
        return c
    m.put(sheet(lambda u, v: (x - .042 + .084 * u, .545 - .27 * v, .018 * np.sin(v * 5) + .004), 5, 14, .005), strip, 'matte', crease=60)
    for i in range(3):
        m.put(ball((.006, .013, .003), 1), INK, 'matte', at=(x + .004 * (i % 2), .505 - i * .036, .018 * np.sin((.04 + i * .036) / .27 * 5) + .009), turn=(0, 0, 20 - i * 25), crease=180, ao=0)
    blossom(m, (x, .335, .018 * np.sin(.78 * 5) + .012), (0, 0, 1), .024, '#fff3f0', '#e8829f', cup=.12)
    return m


def koi(m, at, heading, size, base, spots, seed=0, bend=.25, y=0.0):
    """A carp seen from above, swimming with a bend."""
    s = np.linspace(-1, 1, 17)
    w = .20 * np.interp(s, [-1, -.7, -.2, .35, .75, 1], [.12, .22, .62, 1.0, .85, .30])
    x = np.sin(s * 2.0 + .4) * bend * .35 * (1 - (s + 1) / 2.4)
    V = np.stack([x, np.zeros(17), s * .62], 1)
    V, T = tube(V, np.maximum(w, .02), 12, 17, squash=1.0)
    V[:, 1] *= .62
    c0, c1 = tone(base), tone(spots)
    def paint(P, N):
        k = smooth(.50, .56, noise(P * [1.2, .4, 1] + seed * 3.7, 3.4))
        c = mix(np.broadcast_to(c0, P.shape), np.broadcast_to(c1, P.shape), k * smooth(-.06, .02, P[:, 1]))
        scales = .5 + .5 * np.sin(P[:, 2] * 60) * np.sin(P[:, 0] * 60)
        return c * (.95 + .07 * scales)[:, None]
    since = m.count
    m.put((V, T), paint, 'glaze', crease=180, ao=.3, edge=0)
    fin = tone(base) * .96
    tx = V[:, 0][V[:, 2] < -.55].mean()
    m.put(plate([[0, .04], [.16, -.20], [.10, -.30], [0, -.18], [-.12, -.32], [-.17, -.20]], .02), fin, 'glaze', at=(tx, 0, -.62), turn=(90, 180, 0), crease=40, ao=0, edge=0)
    m.bits[-1]['V'][:, 2] = -.62 - np.abs(m.bits[-1]['V'][:, 2] + .62)
    for q in (-1, 1):
        m.put(ball((.10, .012, .055), 1), fin, 'glaze', at=(q * .24 + x[12], -.03, .22), turn=(0, q * 35, q * -12), crease=180, ao=0, edge=0)
        m.put(ball((.07, .012, .04), 1), fin, 'glaze', at=(q * .16 + x[7], -.03, -.18), turn=(0, q * 35, q * -12), crease=180, ao=0, edge=0)
        m.put(ball(.020, 1), INK, 'glaze', at=(q * .095 + x[15], .055, .53), crease=180, ao=0)
    m.put(ball((.02, .05, .16), 1), fin, 'glaze', at=(x[9], .10, .02), crease=180, ao=0, edge=0)
    m.group(at=(at[0], y, at[1]), turn=(0, heading, 0), size=size, since=since)


def lily(m, x, z, y, r, seed=0, flower=None):
    a = np.linspace(.22, TAU - .22, 20)
    o = np.concatenate([[[0, 0]], np.stack([np.cos(a), np.sin(a)], 1) * r])
    V, T = plate(o, .006, .002)
    def paint(P, N):
        g = np.arctan2(P[:, 1], P[:, 0])
        q = np.hypot(P[:, 0], P[:, 1]) / r
        c = mix(np.broadcast_to(tone('#6fae58'), P.shape), np.broadcast_to(tone('#3b7f4e'), P.shape), q * .8)
        return mix(c, np.broadcast_to(tone('#b4d77c'), P.shape), smooth(.55, .9, np.cos(g * 9)) * .5)
    m.put((V, T), paint, 'leaf', at=(x, y, z), turn=(-90, seed * 67, 0), crease=40, ao=.2)
    if flower:
        blossom(m, (x, y + .010, z), (.05, 1, .05), r * .75, flower[0], flower[1], count=8, cup=.75, layers=2, seed=seed)


def koi_pond(name):
    m = Model(name)
    X, Z = .66, .53
    n = 48
    a = np.arange(n) * TAU / n
    w = 1 + .05 * np.cos(a * 3 + 1) + .035 * np.cos(a * 5)
    at = lambda k, y: np.stack([np.cos(a) * X * w * k, np.full(n, y), np.sin(a) * Z * w * k], 1)
    # The clay outside, then the bed under the water.
    V = np.concatenate([at(1.10, 0), at(1.12, .05), at(1.02, .10)])
    T = grid_faces(3, n)
    T = np.concatenate([T, np.concatenate([[[i * n + n - 1, (i + 1) * n + n - 1, (i + 1) * n], [i * n + n - 1, (i + 1) * n, i * n]] for i in range(2)])])
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    T = T if (f * V[T[:, 0]]).sum() > 0 else T[:, ::-1]
    m.put((V, T), stone('#7c8f5c', moss=.5), 'leaf', crease=60)
    m.materials['koi-pond-water'] = dict(rough=.16, metal=0)
    k = np.linspace(0, 1, 9)
    V = np.concatenate([[[0, .098, 0]]] + [at(q, .098) for q in k[1:]])
    T = [[0, 1 + (j + 1) % n, 1 + j] for j in range(n)]
    for i in range(len(k) - 2):
        for j in range(n):
            p, q = 1 + i * n + j, 1 + i * n + (j + 1) % n
            T += [[p, q, q + n], [p, q + n, p + n]]
    q = np.concatenate([[0], np.repeat(k[1:], n)])
    g = noise(V + 2, 5)
    C = mix(np.broadcast_to(tone('#1c6f80'), V.shape), np.broadcast_to(tone('#5fc0b4'), V.shape), smooth(.45, 1.0, q + (g - .5) * .5))
    C = mix(C, np.broadcast_to(tone('#12505f'), V.shape), smooth(.55, .0, q) * .6)
    T = np.array(T)
    f = np.cross(V[T[0, 1]] - V[T[0, 0]], V[T[0, 2]] - V[T[0, 0]])
    m.bits.append(dict(V=V, T=T if f[1] > 0 else T[:, ::-1], N=np.broadcast_to([0, 1., 0], V.shape).copy(), C=C, material='koi-pond-water', glow=None, ao=.5))
    rng = np.random.default_rng(2)
    count = 25
    for i in range(count):
        b = i * TAU / count + rng.uniform(-.05, .05); s = rng.uniform(.062, .088)
        r = np.interp(b % TAU, a, w)
        m.put(rock((s * 1.25, s * .82, s), i + 3, 1), stone('#b7b7b0' if i % 3 else '#9da4a6', moss=.32, seed=i), 'stone', at=(np.cos(b) * X * r * 1.02, .095, np.sin(b) * Z * r * 1.02), turn=(0, -np.degrees(b) + 90, 0), crease=32)
        if i % 2:
            s *= .6
            m.put(rock((s * 1.2, s * .8, s), i + 40, 1), stone('#a6aaa6', moss=.45, seed=i + 5), 'stone', at=(np.cos(b + .1) * X * r * 1.12, .03, np.sin(b + .1) * Z * r * 1.12), turn=(0, i * 40, 0), crease=32)
    # Carps break the surface with their backs.
    koi(m, (-.24, -.10), 60, .29, '#fbf5ea', '#e5492c', 1, .5, .096)
    koi(m, (.15, .20), -115, .26, '#f28a34', '#fbe3b4', 2, -.5, .096)
    koi(m, (.26, -.19), 20, .23, '#fbf5ea', '#3a3a44', 5, .4, .095)
    koi(m, (-.12, .27), -70, .19, '#f6c04a', '#fff0c0', 7, .5, .096)
    lily(m, .42, .02, .103, .088, 1, ('#fff2f5', '#f39bb6')); lily(m, .36, .16, .103, .062, 3); lily(m, .50, .14, .102, .050, 5)
    lily(m, -.40, .18, .103, .078, 2); lily(m, -.47, .06, .103, .055, 4, ('#ffd9e4', '#e87a9d')); lily(m, -.02, -.36, .103, .066, 6)
    tufts(m, [(np.cos(b) * X * 1.10, .06, np.sin(b) * Z * 1.10) for b in (.5, 1.9, 2.6, 3.9, 5.1, 5.9)], 3, .085, 5)
    return m


def torii(name):
    m = Model(name)
    red = lambda s: wood('#cf4630', 1, grain=.10, seed=s)
    for x in (-1, 1):
        lean = x * .035
        m.put(lathe([[.104, 0], [.108, .02], [.104, .10], [.092, .115], [0, .115]], 16, flat=True), stone(STONE, moss=.3, seed=x + 2), 'stone', at=(x * .66, 0, 0), crease=40)
        m.put(tube([[x * .66, .10, 0], [x * (.66 - .018), .8, 0], [x * (.66 - .035), 1.40, 0]], [.076, .070, .064], 16, 12), red(x), 'lacquer', crease=60)
        m.put(lathe([[.080, 0], [.084, .01], [.084, .12], [.078, .13]], 16, flat=True), INK, 'lacquer', at=(x * .659, .112, 0), crease=40)
        m.put(lathe([[.081, 0], [.086, .008], [.081, .016]], 16, flat=True), GOLD, 'gold', at=(x * .658, .243, 0), crease=60)
        m.put(lathe([[.067, 0], [.080, .012], [.080, .030], [.067, .036]], 16, flat=True), INK, 'lacquer', at=(x * .627, 1.355, 0), crease=40)
    m.put(box(1.60, .105, .095, .014, 2, (8, 1, 1)), wood('#cf4630', 0, grain=.10), 'lacquer', at=(0, 1.115, 0))
    for x in (-1, 1):
        m.put(box(.028, .118, .108, .008), GOLD, 'gold', at=(x * .795, 1.115, 0))
        for z in (-1, 1):
            m.put(box(.07, .034, .012, .003), INK, 'lacquer', at=(x * .636, 1.182, z * .02))
        m.put(box(.05, .05, .13, .010), INK, 'lacquer', at=(x * .636, 1.176, 0))
    # Two lintels with a curve, the black one is the roof.
    s = np.linspace(-1, 1, 25)
    up = .080 * np.abs(s) ** 2.6
    def beam(w, y0, y1, d, paint, mat, slant=.0, bevel=.012):
        o = np.concatenate([np.stack([s * (w + slant), y1 + up], 1), np.stack([s[::-1] * w, y0 + up[::-1]], 1)])
        m.put(plate(o, d, bevel), paint, mat, crease=30)
    beam(.785, 1.385, 1.465, .130, wood('#cf4630', 0, grain=.10), 'lacquer', .012)
    beam(.830, 1.465, 1.520, .165, wood('#b23a28', 0, grain=.10), 'lacquer', .018)
    beam(.868, 1.518, 1.548, .205, fade('#4b4f58', '#2c2f36'), 'lacquer', .012)
    m.put(box(.085, .235, .075, .010), wood('#cf4630', 1, grain=.1), 'lacquer', at=(0, 1.275, 0))
    m.put(box(.20, .225, .030, .010, 1), INK, 'lacquer', at=(0, 1.285, .060), turn=(-6, 0, 0))
    m.put(box(.150, .175, .012, .004), '#2f5d53', 'lacquer', at=(0, 1.285, .076), turn=(-6, 0, 0))
    for y, w in ((1.335, .055), (1.300, .080), (1.262, .040), (1.238, .070)):
        m.put(box(w, .011, .006, .002), GOLD, 'gold', at=(0, y, .083 - (y - 1.285) * -.10), turn=(-6, 0, 0))
    for y in (1.35, 1.285, 1.23):
        pass
    m.put(box(.013, .125, .006, .002), GOLD, 'gold', at=(.0, 1.287, .083), turn=(-6, 0, 0))
    # The sacred rope, thick in the middle, with folded papers and straw tassels.
    t = np.linspace(-1, 1, 9)
    p = np.stack([t * .605, 1.045 - .115 * (1 - t ** 2), np.full(9, .055)], 1)
    twisted(m, p, .018 + .030 * (1 - t ** 2), 3, 9, '#dcc585', 54, 6)
    for i, x in enumerate((-.42, -.14, .14, .42)):
        y = 1.045 - .115 * (1 - (x / .605) ** 2) - .022
        shide(m, (x, y, .068), .125, 0)
    for x in (-.28, 0, .28):
        y = 1.045 - .115 * (1 - (x / .605) ** 2) - .045
        m.put(lathe([[.026, -.105], [.018, -.04], [.012, .0], [.014, .02]], 8, flat=True), wood('#d8c07e', 1, grain=.3), 'cloth', at=(x, y, .055), crease=70)
    tufts(m, [(-.76, 0, .06), (.57, 0, .08), (.75, 0, -.06), (-.58, 0, -.07)], 2, .09, 5)
    return m


def golden_lantern(name):
    m = Model(name)
    g = lambda s=0: lambda P, N: mix(np.broadcast_to(tone('#c98f35'), P.shape), np.broadcast_to(tone('#f6d57e'), P.shape), np.clip(noise(P + s, 9) * .8 + N[:, 1] * .3 + .1, 0, 1))
    o = 8
    q = lambda prof, paint, mat, crease=30: m.put(lathe(prof, o, flat=True), paint, mat, turn=(0, 22.5, 0), crease=crease)
    q([[.250, 0], [.260, .02], [.250, .075], [.225, .085], [0, .085]], stone('#8d9096', seed=2), 'stone')
    q([[.205, .085], [.21, .10], [.20, .135], [.175, .145], [0, .145]], '#33262b', 'lacquer')
    m.put(ring(.206, .008, 24, 5), g(), 'gold', at=(0, .098, 0), crease=180)
    for i in range(16):
        a = i * TAU / 16
        m.put(ball((.034, .040, .026), 1), g(i), 'gold', at=(np.sin(a) * .135, .162, np.cos(a) * .135), turn=(22, np.degrees(a), 0), crease=180)
    m.put(lathe([[.105, .150], [.075, .20], [.058, .25], [.055, .34], [.075, .36], [.082, .385], [.075, .41], [.055, .43], [.057, .53], [.080, .60], [.12, .635]], 14, 24), '#8e2c26', 'lacquer', crease=60)
    for y, r in ((.355, .078), (.415, .078), (.245, .062), (.535, .062)):
        m.put(ring(r, .010, 18, 5), g(), 'gold', at=(0, y, 0), crease=180)
    for i in range(8):
        a = i * TAU / 8
        m.put(ball(.013, 1), g(), 'gold', at=(np.sin(a) * .083, .385, np.cos(a) * .083), crease=180)
    q([[0, .63], [.115, .63], [.185, .66], [.215, .68], [.22, .715], [.20, .725], [0, .725]], '#33262b', 'lacquer')
    m.put(ring(.212, .010, 24, 5), g(), 'gold', at=(0, .700, 0), crease=180)
    # The room: light behind gold tracery.
    y0, y1, r = .725, 1.045, .165
    m.put(lathe([[r * .86, y0], [r * .86, y1]], o, flat=True), lambda P, N: mix(np.broadcast_to(tone('#ffc46a'), P.shape), np.broadcast_to(tone('#fff3cf'), P.shape), smooth(.17, .02, np.abs(P[:, 1] - .885))), 'matte', turn=(0, 22.5, 0), crease=30, glow='#d08a34', ao=.15, edge=0)
    for i in range(o):
        a = (i + .5) * TAU / o
        m.put(tube([[np.sin(a) * r, y0, np.cos(a) * r], [np.sin(a) * r, y1, np.cos(a) * r]], .015, 8, 2), '#8e2c26', 'lacquer', crease=60)
        m.put(ball((.019, .024, .019), 1), g(), 'gold', at=(np.sin(a) * r, y0 + .02, np.cos(a) * r), crease=180); m.put(ball((.019, .024, .019), 1), g(), 'gold', at=(np.sin(a) * r, y1 - .02, np.cos(a) * r), crease=180)
        b = i * TAU / o
        since = m.count
        w = r * .62
        for y in (y0 + .018, y1 - .018):
            m.put(box(w, .022, .012, .004), g(), 'gold', at=(0, y, 0))
        if i % 2 == 0:
            m.put(ring(.040, .0065, 16, 5), g(), 'gold', at=(0, .885, 0), turn=(90, 0, 0), crease=180)
            for k in range(5):
                h = k * TAU / 5
                m.put(ball((.010, .017, .004), 1), g(), 'gold', at=(np.sin(h) * .021, .885 + np.cos(h) * .021, 0), turn=(0, 0, -np.degrees(h)), crease=180, ao=0)
            for s in (-1, 1):
                m.put(box(.006, .085, .006, .002), g(), 'gold', at=(0, .885 + s * .083, 0))
        else:
            for x in (-.026, 0, .026):
                m.put(box(.006, y1 - y0 - .05, .006, .002), g(), 'gold', at=(x, .885, 0))
            for y in (.80, .885, .97):
                m.put(box(w, .006, .006, .002), g(), 'gold', at=(0, y, 0))
        m.group(at=(np.sin(b) * r * .905, 0, np.cos(b) * r * .905), turn=(0, np.degrees(b), 0), since=since)
    # The roof: eight ribs that curl up, a bell on every tip.
    a = np.linspace(0, TAU, 8 * 6 + 1)
    corner = np.abs(((a / (TAU / 8) + .5) % 1) - .5) * 2
    corner = 1 - corner
    R = .262
    rows = [(.12, 1.045), (R * .93, 1.060), (R, 1.072), (R * .99, 1.090), (R * .75, 1.135), (R * .5, 1.195), (R * .28, 1.265), (.055, 1.320)]
    V = np.concatenate([np.stack([np.sin(a + PI / 8) * k * (1 - .055 * (1 - corner)), y + corner ** 4 * .045 * (k / R) ** 3, np.cos(a + PI / 8) * k * (1 - .055 * (1 - corner))], 1) for k, y in rows])
    T = grid_faces(len(rows), len(a))
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    up = V[T].mean(1)[:, 1] > 1.09
    T = T if f[up, 1].sum() > 0 else T[:, ::-1]
    V, T = weld(V, T)
    m.put((V, T), fade('#7c2a26', '#4d1c1e'), 'lacquer', crease=32)
    for i in range(8):
        b = i * TAU / 8 + PI / 8
        d = np.array([np.sin(b), 0, np.cos(b)])
        pts = [d * k + [0, y + .008 + .045 * (k / R) ** 3, 0] for k, y in ((R * 1.02, 1.090), (R * .75, 1.135), (R * .5, 1.195), (R * .28, 1.265), (.05, 1.325))]
        m.put(tube(pts, [.013, .011, .010, .009, .008], 7, 12), g(), 'gold', crease=180)
        m.put(ball(.018, 1), g(), 'gold', at=pts[0], crease=180)
        m.put(lathe([[.017, 0], [.013, .012], [.010, .028], [0, .034]], 8, 6), g(), 'gold', at=d * R + [0, 1.055, 0], crease=180)
    m.put(lathe([[.065, 1.310], [.078, 1.325], [.060, 1.345], [.034, 1.360], [.034, 1.375], [.056, 1.395], [.064, 1.425], [.045, 1.465], [.014, 1.500], [0, 1.525]], 12, 20), g(), 'gold', crease=180)
    return m


def paired_lantern(name):
    m = Model(name)
    m.put(box(.62, .055, .42, .015, 1), stone(STONE, moss=.35), 'stone', at=(0, .028, 0))
    m.put(box(.50, .045, .31, .012, 1), stone('#a3a59f', moss=.2, seed=3), 'stone', at=(0, .075, 0))
    w = lambda k, s=0: wood('#8d4f36', k, grain=.18, seed=s)
    for x in (-.085, .085):
        m.put(box(.052, .74, .052, .010, 1, (1, 6, 1)), w(1, x), 'lacquer', at=(x, .46, 0))
        m.put(box(.064, .055, .064, .008), '#3a2a2a', 'lacquer', at=(x, .125, 0))
        m.put(box(.066, .010, .066, .003), GOLD, 'gold', at=(x, .158, 0))
    # Kumiko lattice between the posts.
    for i in range(5):
        y = .235 + i * .105
        for s in (-1, 1):
            m.put(box(.150, .010, .010, .002), wood('#d9a873', 0), 'wood', at=(0, y, 0), turn=(0, 0, s * 38), size=(1, 1, 1))
        m.put(box(.118, .010, .012, .002), wood('#d9a873', 0), 'wood', at=(0, y + .0525, 0))
    m.put(box(.88, .045, .050, .010, 1, (6, 1, 1)), w(0, 4), 'lacquer', at=(0, .80, 0))
    for x in (-.445, .445):
        m.put(box(.018, .055, .060, .005), GOLD, 'gold', at=(x, .80, 0))
    for s in (-1, 1):
        m.put(tube([[s * .10, .64, 0], [s * .15, .73, 0], [s * .24, .785, 0]], .012, 7, 8), w(0, s), 'lacquer', crease=60)
    # A small roof with a curve.
    s = np.linspace(-1, 1, 21)
    up = .045 * np.abs(s) ** 2.4
    for y0, y1, wd, d, c, mat in ((.845, .875, .43, .13, '#7c3a2a', 'lacquer'), (.875, .915, .455, .17, '#4f7f78', 'glaze')):
        m.put(plate(np.concatenate([np.stack([s * (wd + .01), y1 + up], 1), np.stack([s[::-1] * wd, y0 + up[::-1]], 1)]), d, .012), fade(c, tone(c) * .7), mat, crease=30)
    m.put(tube(np.stack([s[::2] * .46, .925 + up[::2], 0 * s[::2]], 1), .018, 8, 20), '#39615b', 'glaze', crease=60)
    m.put(box(.05, .06, .04, .008), GOLD, 'gold', at=(0, .945, 0)); m.put(ball(.024, 1), GOLD, 'gold', at=(0, .985, 0), crease=180)
    m.materials['twin-lantern-paper'] = dict(rough=.75, metal=0)
    for x, seal in ((-.315, '#b03a34'), (.315, '#b03a34')):
        m.put(tube([[x, .78, 0], [x, .735, 0]], .006, 5, 2), INK, 'cloth', crease=180)
        paper_lantern(m, (x, .545, 0), .135, .335, '#ffe6b8', '#a9743a', 'twin-lantern-paper', 8, seal=seal)
    # A red cord ties the two: they are a pair.
    m.put(tube([[-.315, .735, .02], [-.15, .690, .05], [0, .705, .052], [.15, .690, .05], [.315, .735, .02]], .006, 6, 24), RED, 'cloth', crease=180)
    for q in (-1, 1):
        m.put(tube([[0, .705, .055], [q * .035, .735, .06], [q * .05, .70, .06], [0, .700, .055]], .006, 6, 12), RED, 'cloth', crease=180)
        m.put(tube([[0, .70, .055], [q * .014, .66, .058], [q * .018, .62, .055]], .005, 5, 5), RED, 'cloth', crease=180)
    return m


def plum(name):
    m = Model(name)
    rng = np.random.default_rng(8)
    mound(m, .50, .47, .11, 5, stones=8, stone_size=.075)
    b = wood('#6f5148', 1, grain=.42, fine=1.5, seed=2)
    timber(m, [([[.10, -.02, .02], [.06, .22, .03], [-.09, .40, .06], [-.10, .56, .0], [.04, .72, -.03], [.07, .84, .0]], [.112, .090, .078, .066, .052, .036]), ([[-.10, .52, .0], [-.24, .64, .06], [-.40, .74, .10]], [.052, .042, .026]), ([[.02, .68, -.02], [.20, .80, -.08], [.36, .88, -.12]], [.048, .038, .024])],
           [([[.09, .17, .02], [(x + .09) / 2 * 1.05, .135, z / 2 + .01], [x * 1.15, .062, z * 1.15]], [.050, .038, .018]) for x, z in ((.27, .08), (.16, -.16), (-.06, .15), (-.05, -.11), (.22, .20))],
           '#7d5b52', '#3b2724', '#b08d80', voxel=.009, triangles=3600, seed=2, k=.03, width=.022, long=.20, deep=.016, floor=.02)
    m.put(ball((.045, .05, .03), 1), '#4b332e', 'wood', at=(-.02, .37, .115), crease=180)
    limbs = [((-.10, .55, 0), (-.40, .74, .10), .040), ((-.40, .74, .10), (-.52, 1.02, .05), .018), ((-.35, .71, .08), (-.50, .72, .28), .016), ((.05, .72, -.03), (.36, .88, -.12), .038), ((.36, .88, -.12), (.58, 1.10, -.05), .018), ((.30, .85, -.1), (.55, .82, -.26), .015), ((.07, .82, 0), (-.05, 1.12, .08), .034), ((-.05, 1.12, .08), (-.22, 1.36, .12), .018), ((-.05, 1.10, .08), (.05, 1.42, .02), .018), ((.07, .82, 0), (.24, 1.12, .20), .028), ((.24, 1.12, .20), (.38, 1.32, .26), .014), ((-.10, .58, 0), (-.18, .84, -.26), .028), ((-.18, .84, -.26), (-.30, 1.10, -.34), .014), ((.06, .84, 0), (.12, 1.16, -.24), .024), ((-.4, .74, .1), (-.30, .98, .22), .015), ((.36, .88, -.12), (.34, 1.14, -.20), .015)]
    twigs = []
    for p, q, r in limbs:
        p, q = np.array(p), np.array(q)
        k = (p + q) / 2 + rng.normal(size=3) * .035
        m.put(tube([p, k, q], [r, r * .75, r * .42], 6, 7), b, 'wood', crease=180)
        for t in (.45, .7, .95):
            e = unit(rng.normal(size=3) + [0, .9, 0] + (q - p) * 1.5)
            s = p + (q - p) * t
            l = rng.uniform(.10, .20)
            m.put(tube([s, s + e * l * .5 + [0, .01, 0], s + e * l], [r * .35 + .002, .005, .003], 4, 4, caps=False), b, 'wood', crease=180)
            twigs.append((s, s + e * l))
    # Buds and blossoms sit right on the wood.
    k = 0
    for s, e in twigs:
        for t in (.25, .6, 1.0):
            p = s + (e - s) * t
            n = unit(rng.normal(size=3) + [0, .3, 0] + p * [1, 0, 1] * 1.2)
            if rng.random() < .72:
                c = (('#ffe9ef', '#ef8fae'), ('#ffd0de', '#e2688f'), ('#ff9fbb', '#cf4674'))[k % 3]
                blossom(m, p + n * .014, n, rng.uniform(.046, .062), c[0], c[1], cup=.32, seed=k, stamens=k % 4 == 0)
            else:
                m.put(ball(.015, 1), '#dd5f86', 'leaf', at=p + n * .012, crease=180, ao=.2, edge=0)
            k += 1
    # Fallen petals on the moss.
    for i in range(16):
        a, q = rng.uniform(0, TAU), rng.uniform(.2, .44)
        m.put(ball((.017, .003, .012), 0), '#ffc6d6', 'leaf', at=(np.cos(a) * q, .108 - q * q * .22, np.sin(a) * q), turn=(rng.uniform(-15, 15), i * 40, 0), crease=180, ao=0, edge=0)
    return m


def camellia(name):
    m = Model(name)
    rng = np.random.default_rng(4)
    mound(m, .30, .185, .055, 3, '#eef4fb', '#c5d3e4', stones=7, stone_size=.045)
    b = wood('#7a5a4a', 1, grain=.3)
    m.put(tube([[.02, .03, 0], [.05, .16, .01], [-.01, .30, 0], [.03, .44, 0]], [.048, .036, .030, .024], 8, 14), b, 'wood', crease=70)
    balls = [(-.17, .40, .02), (.19, .43, .0), (.02, .56, .03), (-.12, .66, -.01), (.16, .69, .01), (.03, .80, .0)]
    sizes = [(.165, .125, .145), (.170, .125, .145), (.175, .13, .155), (.15, .115, .135), (.15, .115, .135), (.135, .10, .12)]
    branchy(m, (.0, .26, 0), [(-.16, .38, 0), (.17, .40, 0), (-.1, .6, 0), (.14, .62, 0)], .022, .012, b)
    sprays(m, balls, sizes, 250, .165, 'leaf', '#123f31', '#2a7a50', '#7dbd6c', 3, core_detail=1)
    for i, (c, s) in enumerate(zip(balls, sizes)):
        snow(m, (c[0], c[1] + s[1] * .74, c[2]), s[0] * .86, s[1] * .55, i, s[2] / s[0], 2)
    k = 0
    for i, (c, s) in enumerate(zip(balls, sizes)):
        for j in range(3):
            a = (j - 1) * .85 + rng.uniform(-.2, .2) + (PI if (i + j) % 4 == 3 else 0)
            d = np.array([np.sin(a), rng.uniform(-.25, .12), np.cos(a)])
            p = np.array(c) + d * np.array(s) * 1.05
            red = ('#e9413c', '#a81e2a') if k % 4 else ('#ffd6da', '#e88494')
            blossom(m, p, d + [0, .15, 0], .052, red[0], red[1], '#f7c948', 6, .45, k, layers=2, stamens=False)
            k += 1
    for i, (x, z) in enumerate(((-.17, .13), (.12, .14), (.22, .06))):
        blossom(m, (x, .055, z), (.1, 1, .2), .036, '#e9413c', '#a81e2a', '#f7c948', 6, .3, i, stamens=False)
    return m


def kadomatsu(name):
    m = Model(name)
    # Straw mat rolled around the foot, tied with rope.
    n = 34
    for i in range(n):
        a = i * TAU / n
        m.put(tube([[np.cos(a) * .235, 0, np.sin(a) * .235], [np.cos(a) * .222, .16, np.sin(a) * .222], [np.cos(a) * .236, .335 + .02 * np.sin(i * 2.4), np.sin(a) * .236]], .026, 5, 5), wood(('#d9bd7a', '#cdae68', '#e2c98c')[i % 3], 1, grain=.3, seed=i), 'cloth', crease=70)
    m.put(lathe([[.22, .30], [.12, .325], [0, .33]], 20, flat=True), '#5d7f3e', 'leaf', crease=180)
    for y in (.085, .20, .285):
        p = [[np.cos(a) * .262, y, np.sin(a) * .262] for a in np.linspace(0, TAU, 25)]
        twisted(m, p, .014, 2, 26, '#e8d49a', 60, 5)
    # The knot in front, with red and white cords.
    for s in (-1, 1):
        m.put(tube([[0, .20, .275], [s * .07, .245, .30], [s * .115, .205, .295], [s * .06, .175, .29], [0, .20, .28]], .011, 6, 20), RED if s < 0 else IVORY, 'cloth', crease=180)
        m.put(tube([[0, .20, .28], [s * .03, .12, .305], [s * .05, .06, .295]], .010, 6, 8), IVORY if s < 0 else RED, 'cloth', crease=180)
    m.put(ball((.026, .024, .02), 1), GOLD, 'gold', at=(0, .20, .292), crease=180)
    # Three bamboos cut at a slant.
    for i, (x, z, h) in enumerate(((0, -.045, 1.10), (-.092, .045, .90), (.092, .045, .76))):
        cane(m, x, z, h, .068, i, (0, 0), .26, '#7fb35a', '#4f8f4c', cut=0, base=.25)
        for b in m.bits[-2:]:
            top = b['V'][:, 1] > h - .12
            b['V'][top, 1] += (b['V'][top, 2] - z) * -1.15 + .05
    # Pine, plum blossoms, fern, berries.
    A, D = [], []
    rng = np.random.default_rng(2)
    for i in range(13):
        a = i * TAU / 13 + .2
        p = np.array([np.cos(a) * .165, .32, np.sin(a) * .165]); q = p + np.array([np.cos(a) * .12, .10 + .10 * (i % 3) / 2, np.sin(a) * .12])
        m.put(tube([p, (p + q) / 2 + [0, .015, 0], q], [.010, .008, .004], 5, 5), '#7a5a42', 'wood', crease=180)
        for t in np.linspace(.3, 1, 5):
            for k in range(7):
                b = k * TAU / 7 + t * 3
                A.append(p + (q - p) * t); D.append([np.cos(b) * .8 + np.cos(a) * .5, .45 + .4 * np.sin(b * 2), np.sin(b) * .8 + np.sin(a) * .5])
    spray(m, A, D, .085, .0065, '#5fae68', '#1f5d43', 1, .05)
    for i in range(9):
        a = i * TAU / 9 + .5
        d = np.array([np.cos(a), .45, np.sin(a)])
        blossom(m, np.array([0, .33, 0]) + d * [.235, .16, .235], d, .046, ('#ff8fa8', '#fff1f3')[i % 2], ('#c93f62', '#f0a0b4')[i % 2], cup=.35, seed=i)
    for i in range(16):
        a = i * 2.4
        m.put(ball(.0165, 1), '#d8352f', 'glaze', at=(np.cos(a) * .255, .35 + .012 * (i % 4), np.sin(a) * .255), crease=180, ao=.2, edge=0)
    # A folded fan of gold and red behind the knot.
    for i in range(9):
        a = (i - 4) * 14
        m.put(plate([[-.004, 0], [.004, 0], [.020, .13], [-.020, .13]], .004, 0), (RED if i % 2 else '#f4d58a'), 'satin', at=(0, .29, .262), turn=(14, 0, a), crease=30)
    return m


def sakura_gate(name):
    m = Model(name)
    # Two old cherries grown into a round gate: the moon door of lacquer in the middle.
    R, cy = .60, .765
    a = np.linspace(-PI * .5, PI * 1.5, 65)
    for r, th, c, mat in ((R, .052, '#c8402f', 'lacquer'), (R - .062, .012, GOLD, 'gold'), (R + .062, .012, GOLD, 'gold')):
        m.put(tube(np.stack([np.cos(a) * r, cy + np.sin(a) * r, 0 * a], 1), th, 10 if th > .02 else 5, 65, squash=.9 if th > .02 else 1), c if mat == 'gold' else (lambda P, N: np.broadcast_to(tone('#c8402f'), P.shape) * (.92 + .16 * noise(P * [1, 1, .4], 6))[:, None]), mat, crease=180)
    for i in range(12):
        g = -PI / 2 + .42 + i * (TAU - .84) / 11
        m.put(ring(.057, .013, 12, 5), GOLD, 'gold', at=(np.cos(g) * R, cy + np.sin(g) * R, 0), turn=(0, 0, np.degrees(g)), crease=180)
    # Steps through the door.
    for i, x in enumerate((-.36, -.12, .12, .36)):
        m.put(box(.225, .075, .20, .020, 1), stone('#bfbdb2', moss=.2, seed=i), 'stone', at=(x, .037, 0), turn=(0, (-1) ** i * 1.5, 0))
    m.put(box(.40, .06, .16, .018, 1), stone('#cbc8bb', moss=.1, seed=8), 'stone', at=(0, .10, 0))
    for s in (-1, 1):
        for i in range(5):
            m.put(rock((.085, .075, .075), i + (s > 0) * 7, 1), stone(STONE, moss=.5, seed=i), 'stone', at=(s * (.56 + .065 * i), .04, (-.045, .04, 0, -.04, .04)[i]), turn=(0, i * 70, 0), crease=32)
        b = wood('#6b4540', 1, grain=.36, fine=1.4, seed=s + 2)
        t = [[s * .80, .03, 0], [s * .76, .30, .02], [s * .81, .62, -.01], [s * .74, .95, .01], [s * .60, 1.22, 0], [s * .36, 1.42, .01], [s * .10, 1.50, 0]]
        timber(m, [(t, [.075, .060, .054, .048, .040, .028, .014])], '', '#7d5650', '#402826', '#b08a80', voxel=.0085, triangles=1900, seed=s + 2, k=.03, width=.020, long=.20, deep=.013)
        for q, e, r in (((s * .77, .45, 0), (s * .60, .62, .05), .018), ((s * .80, .70, 0), (s * .86, .98, .03), .024), ((s * .72, 1.0, 0), (s * .84, 1.28, -.02), .024), ((s * .58, 1.24, 0), (s * .66, 1.50, .02), .020)):
            m.put(tube([q, [(q[0] + e[0]) / 2, (q[1] + e[1]) / 2 + .02, .02], e], [r, r * .7, r * .4], 6, 7), b, 'wood', crease=180)
        c = [(s * .80, 1.02, 0), (s * .72, 1.30, 0), (s * .50, 1.44, 0), (s * .24, 1.52, 0), (s * .60, .66, .02), (s * .84, .78, 0)]
        r = [(.115, .10, .085), (.15, .12, .10), (.16, .11, .105), (.15, .085, .095), (.075, .06, .06), (.085, .08, .075)]
        sprays(m, c, r, 190, .150, 'blossom', '#cc6288', '#f7a6bf', '#ffecf0', 6 + s, core_detail=1)
    rng = np.random.default_rng(1)
    for i in range(26):
        g = rng.uniform(0, PI); s = np.sign(np.cos(g))
        x, y = np.cos(g) * rng.uniform(.68, .92), .72 + np.sin(g) * rng.uniform(.62, .84)
        blossom(m, (x, min(y, 1.55), .10 * (1 if i % 3 else -1)), (0, .1, 1 if i % 3 else -1), .040, '#fff0f3', '#ee86a6', cup=.3, seed=i, stamens=i % 2 == 0)
    # A bell and wishes hang from the top of the door.
    m.put(tube([[0, 1.36, 0], [0, 1.24, 0]], .007, 6, 2), RED, 'cloth', crease=180)
    m.put(lathe([[.040, 0], [.044, .010], [.036, .035], [.024, .062], [0, .072]], 14, 12), GOLD, 'gold', at=(0, 1.170, 0), crease=180)
    m.put(tube([[0, 1.18, 0], [0, 1.10, .0]], .004, 5, 2), RED, 'cloth', crease=180)
    m.put(box(.055, .095, .006, .002), '#fff3ea', 'matte', at=(0, 1.05, 0))
    m.put(ball((.012, .012, .005), 1), '#e8628a', 'matte', at=(0, 1.055, .003), crease=180)
    return m


C = 'catalogo/'
MODELS = {
    C + 'bamboo-v2': bamboo, C + 'stone_lantern-v3': stone_lantern, C + 'ltd_snow_lantern-v2': snow_lantern, C + 'bonsai-v3': bonsai,
    C + 'wind_chime-v2': wind_chime, C + 'koi_pond-v3': koi_pond, C + 'torii-v2': torii, C + 'golden_lantern-v2': golden_lantern,
    'decorazioni/paired_lantern-v2': paired_lantern, C + 'ltd_plum_tree-v3': plum, C + 'ltd_winter_camellia-v3': camellia,
    C + 'ltd_kadomatsu-v2': kadomatsu, C + 'ltd_sakura_gate-v3': sakura_gate,
}

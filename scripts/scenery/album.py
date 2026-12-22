"""The four decorations won by filling the albums: aquarium, scarecrow, cabinet, house of the pets."""
from bits import *
from garden import koi
from charms import daruma

DARK, WARM = '#6d2f22', '#8f4630'


def swimmer(m, at, length, turn, base, spots, seed=0, tall=1.0):
    """A carp seen from the side: whole body, scales, fins like veils."""
    since = m.count
    n, k = 20, 14
    t = np.linspace(0, 1, n)
    h = np.interp(t, [0, .05, .16, .34, .58, .80, .92, 1], [.02, .075, .125, .150, .125, .065, .040, .036]) * tall
    w = np.interp(t, [0, .05, .16, .34, .58, .80, 1], [.02, .055, .085, .092, .070, .030, .010])
    a = np.linspace(0, TAU, k + 1)
    V = np.stack([np.repeat(.5 - t, k + 1), (h[:, None] * np.sin(a)).ravel(), (w[:, None] * np.cos(a) + .03 * np.sin(t * 5)[:, None] * t[:, None]).ravel()], 1)
    T = grid_faces(n, k + 1)
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (f * (V[T].mean(1) * [0, 1, 1])).sum() < 0:
        T = T[:, ::-1]
    c0, c1 = tone(base), tone(spots)
    def skin(P, N):
        c = mix(np.broadcast_to(c0, P.shape), np.broadcast_to(c1, P.shape), smooth(.50, .56, noise(P * [1, 1.2, .3] + seed * 3.1, 4.2)) * smooth(-.06, .0, P[:, 1]))
        return c * (.93 + .10 * (.5 + .5 * np.sin(P[:, 0] * 85) * np.sin(P[:, 1] * 85)))[:, None]
    m.put(weld(V, T), skin, 'glaze', crease=180, ao=.3, edge=0)
    fin = np.clip(tone(spots) * .4 + tone(base) * .62, 0, 1)
    def veil(o, at_, turn_=(0, 0, 0)):
        m.put(plate(o, .008, .002), lambda P, N: mix(np.broadcast_to(fin, P.shape), np.broadcast_to(np.clip(fin * 1.25 + .05, 0, 1), P.shape), np.clip(np.hypot(P[:, 0], P[:, 1]) * 5, 0, 1)), 'satin', at=at_, turn=turn_, crease=40, ao=0, edge=0)
    z = .03 * np.sin(5)
    veil([[.02, .035], [-.09, .13], [-.21, .19], [-.16, .07], [-.13, 0], [-.17, -.08], [-.20, -.18], [-.08, -.12], [.02, -.035]], (-.49, 0, z))
    veil([[.14, 0], [.10, .085], [.0, .10], [-.14, .055], [-.16, 0]], (.06, .125 * tall, 0))
    veil([[.03, 0], [-.01, -.075], [-.09, -.085], [-.05, 0]], (-.20, -.075 * tall, .02))
    for s in (-1, 1):
        veil([[.02, .01], [-.04, .015], [-.13, -.05], [-.10, -.10], [-.02, -.06]], (.24, -.055, s * .085), (s * 30, s * 28, 0)); veil([[.02, 0], [-.07, -.03], [-.05, -.075], [0, -.05]], (.02, -.105 * tall, s * .05), (s * 25, 0, 0))
        m.put(ball((.019, .019, .008), 1), '#fff6e0', 'glaze', at=(.40, .028, s * .064), turn=(0, -s * 24, 0), crease=180, ao=0); m.put(ball((.011, .011, .006), 1), INK, 'glaze', at=(.402, .028, s * .070), turn=(0, -s * 24, 0), crease=180, ao=0)
        m.put(tube([[.485, -.012, s * .020], [.51, -.045, s * .042]], [.004, .002], 4, 3), base, 'satin', ao=0)
    m.group(at=at, turn=(0, turn, 0), size=length, since=since)


def aquarium(name):
    m = Model(name)
    W, Dp = .345, .185
    w = lambda c, ax=0, s=0: wood(c, ax, seed=s, grain=.20)
    for x in (-.29, .29):
        for z in (-.145, .145):
            m.put(box(.085, .040, .070, .010, 1), w(DARK), 'lacquer', at=(x, .020, z))
    m.put(box(.76, .022, .435, .008, 1, (5, 1, 3)), w('#c58a4e'), 'wood', at=(0, .050, 0)); m.put(box(.72, .072, .400, .008, 1, (5, 1, 3)), w(WARM, 0, 2), 'lacquer', at=(0, .096, 0)); m.put(box(.75, .020, .425, .007, 1, (5, 1, 3)), w('#c58a4e', 0, 3), 'wood', at=(0, .141, 0))
    for y in (.0635, .129):
        for z in (-1, 1):
            m.put(box(.725, .006, .006, .002), GOLD, 'gold', at=(0, y, z * .201))
    m.put(box(.12, .046, .012, .004), GOLD, 'gold', at=(0, .096, .203)); m.put(ball((.018, .012, .004), 1), '#fff0b4', 'gold', at=(-.004, .096, .211), ao=0, crease=180); m.put(plate([[0, .0], [-.016, .011], [-.016, -.011]], .006), '#fff0b4', 'gold', at=(-.016, .096, .210), ao=0)
    for s in (-1, 1):  # carved waves
        for i in range(4):
            for q in (.020, .012):
                t = np.linspace(.1, PI - .1, 8)
                m.put(tube(np.stack([s * (.115 + i * .046) + np.cos(t) * q, .080 + np.sin(t) * q, np.full(8, .2015)], 1), .0026, 4, 8), GOLD, 'gold', crease=180, ao=.2)
    # Back wall painted as deep water, sand, stones.
    m.put(dense(box(W * 2, .44, .012, .003), .06), lambda P, N: mix(mix(np.broadcast_to(tone('#1c5c74'), P.shape), np.broadcast_to(tone('#58b8c0'), P.shape), smooth(-.2, .2, P[:, 1])), np.broadcast_to(tone('#c4eeea'), P.shape), smooth(.03, .0, np.abs((P[:, 0] * 1.3 + P[:, 1] * .55) % .22 - .11)) * smooth(-.15, .2, P[:, 1]) * .35), 'satin', at=(0, .375, -Dp + .010), crease=30, edge=0)
    f = lambda u, v: ((u - .5) * W * 1.98, .172 + .020 * np.sin(u * 7 + 1) * np.sin(v * 4) + .018 * (1 - v), (v - .5) * Dp * 1.96)
    m.put(sheet(f, 22, 12, .03), lambda P, N: mix(np.broadcast_to(tone('#c9a468'), P.shape), np.broadcast_to(tone('#f6e2b4'), P.shape), noise(P, 60)), 'matte', crease=60, edge=0)
    for i in range(16):
        g = np.random.default_rng(i)
        r = g.uniform(.010, .024)
        m.put(rock((r * 1.2, r * .8, r), i, 1), stone(('#d9d4c8', '#8fa7a8', '#b8907a')[i % 3], seed=i), 'stone', at=(g.uniform(-.30, .30), .192, g.uniform(-.10, .15)), crease=35)
    # A red gate under water, rocks with moss, weeds that sway.
    s = m.count
    for x in (-.055, .055):
        m.put(tube([[x * 1.08, 0, 0], [x, .165, 0]], .009, 8, 3), '#d8402f', 'lacquer', crease=60)
    m.put(tube([[-.095, .180, 0], [0, .168, 0], [.095, .180, 0]], [.012, .010, .012], 6, 9), '#d8402f', 'lacquer', crease=60); m.put(box(.150, .012, .012, .003), '#d8402f', 'lacquer', at=(0, .130, 0)); m.put(box(.018, .035, .012, .003), '#2b2430', 'lacquer', at=(0, .150, 0))
    m.group(at=(-.17, .185, -.085), turn=(0, 14, 0), since=s)
    for x, z, r, i in ((.23, -.09, .070, 1), (.165, -.11, .045, 2), (.29, -.04, .045, 5), (-.29, -.10, .05, 7)):
        m.put(rock((r, r * 1.05, r * .8), i, 2), stone('#7e8f94', moss=.45, seed=i, green='#5f9f6a'), 'stone', at=(x, .20, z), crease=35)
    for i, (x, z, h, c) in enumerate(((.30, .02, .27, '#4fa35c'), (.26, .06, .21, '#7fc06a'), (.20, -.14, .31, '#3f8f5a'), (-.30, -.02, .25, '#4fa35c'), (-.26, -.13, .30, '#7fc06a'), (-.31, .07, .16, '#c0504a'), (.10, -.14, .20, '#c0504a'))):
        for j in range(4):
            q = np.linspace(0, 1, 8)
            f = lambda u, v, j=j, x=x, z=z, h=h, i=i: (x + (j - 1.5) * .014 + .022 * np.sin(v * 5 + i + j) * v + (u - .5) * .016 * np.sin(PI * (v * .85 + .12)), .19 + h * (.75 + .1 * j) * v, z + .010 * np.cos(v * 4 + j) + .01 * (j % 2))
            m.put(sheet(f, 3, 10, .003), fade(c, np.clip(tone(c) * .55, 0, 1), 1, .19, .19 + h), 'leaf', crease=60, ao=.3, edge=0)
    swimmer(m, (-.09, .400, .045), .36, 12, '#fff7ea', '#ee5a2c', 1, 1.1); swimmer(m, (.16, .475, .0), .25, 172, '#ffc04a', '#f28a2c', 3); swimmer(m, (.06, .275, .085), .16, 200, '#ff7a3a', '#fff1dc', 5); swimmer(m, (-.24, .29, -.02), .13, -20, '#39324a', '#5b5470', 4)
    for i in range(9):
        g = np.random.default_rng(i + 30)
        m.put(ball(g.uniform(.005, .010), 1), '#eafcff', 'glaze', at=(.115 + g.uniform(-.02, .02), .30 + i * .034, .06 + g.uniform(-.02, .02)), crease=180, glow='#3f6f7a', ao=0)
    # Water surface, glass on three sides, frame of brass.
    m.materials['album-vetro'] = dict(rough=.04, metal=0, alpha=.16)
    m.put(sheet(lambda u, v: ((u - .5) * W * 1.98, .565 + .003 * np.sin(u * 20 + v * 9), (v - .5) * Dp * 1.96), 12, 7, .004), '#bdf0f4', 'album-vetro', crease=180, ao=0, edge=0)
    for x, z, ww, dd in ((0, Dp, W * 2, .006), (-W, 0, .006, Dp * 2), (W, 0, .006, Dp * 2)):
        m.put(box(ww, .45, dd, .001), '#d8f6fa', 'album-vetro', at=(x, .375, z), ao=0, edge=0)
    for a, b in ((-.27, .035), (-.215, .012), (.20, .022)):
        m.put(plate([[-b, -.19], [b, -.19], [b + .09, .19], [-b + .09, .19]], .001), '#ffffff', 'album-vetro', at=(a, .375, Dp + .005), ao=0, edge=0)
    for x in (-1, 1):
        for z in (-1, 1):
            m.put(box(.024, .49, .024, .006), w('#c58a4e', 1), 'wood', at=(x * W, .390, z * Dp)); m.put(lathe([[.020, 0], [.022, .006], [.012, .012], [.018, .024], [.012, .036], [0, .040]], 12, 14), GOLD, 'gold', at=(x * W, .634, z * Dp), crease=180)
            for y in (.165, .615):
                m.put(box(.032, .026, .032, .005), GOLD, 'gold', at=(x * W, y, z * Dp))
    for z in (-1, 1):
        m.put(box(W * 2, .024, .026, .006, 1, (5, 1, 1)), w('#c58a4e'), 'wood', at=(0, .620, z * Dp))
    for x in (-1, 1):
        m.put(box(.026, .024, Dp * 2, .006, 1, (1, 1, 3)), w('#c58a4e', 2), 'wood', at=(x * W, .620, 0))
    return m


def scarecrow(name):
    m = Model(name)
    straw = lambda s=0: wood('#e0bd68', None, grain=.4, seed=s)
    # Pole, crossbar, a small field at its feet.
    mound(m, .27, .20, .055, 3, '#a8814e', '#6f4f33')
    m.put(tube([[0, .02, 0], [.004, .40, 0], [0, .92, 0]], [.030, .027, .022], 9, 8), wood('#7a4f35', 1, grain=.4, seed=2), 'wood', crease=60)
    m.put(tube([[-.33, .755, 0], [0, .735, 0], [.33, .745, 0]], [.016, .020, .016], 8, 8), wood('#7a4f35', 0, grain=.4), 'wood', crease=60)
    # The jacket: indigo cloth with folds, patches and stitches.
    indigo = lambda P, N: mix(np.broadcast_to(tone('#1f3a5a'), P.shape), np.broadcast_to(tone('#3f6b92'), P.shape), smooth(.35, .75, noise(P * [1, .5, 1], 14)) * .6 + .2) * (.95 + .08 * (np.sin(P[:, 0] * 420) * np.sin(P[:, 1] * 420)))[:, None]
    n = 49
    a = np.linspace(0, TAU, n)
    rows = []
    for y, rx, rz, fold in ((.815, .055, .045, 0), (.80, .100, .062, 0), (.76, .125, .078, .01), (.68, .118, .082, .02), (.60, .102, .078, .03), (.565, .096, .074, .02), (.54, .108, .082, .05), (.46, .138, .104, .09), (.385, .158, .120, .12)):
        q = 1 + fold * np.cos(a * 9 + 1.2 * np.sin(a * 2))
        rows.append(np.stack([np.sin(a) * rx * q, y + (0 if y > .39 else .010) * np.cos(a * 7), np.cos(a) * rz * q], 1))
    V, T = weld(np.concatenate(rows), grid_faces(len(rows), n))
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (f * V[T].mean(1))[:, [0, 2]].sum() < 0:
        T = T[:, ::-1]
    m.put((V, T), indigo, 'cloth', crease=180); m.put((V, T[:, ::-1]), '#152942', 'cloth', crease=180, edge=0)
    for s in (-1, 1):
        t = np.linspace(0, 1, 12)
        m.put(tube(np.stack([s * (.075 + .185 * t), .765 - .012 * t + .008 * np.sin(t * 9), np.zeros(12)], 1), .046 + .022 * t + .004 * np.sin(t * 22), 14, 12, squash=1.0), indigo, 'cloth', crease=180)
        m.put(ring(.069, .006, 20, 5), '#d8c9a4', 'cloth', at=(s * .262, .753, 0), turn=(0, 0, 90), crease=180)
        since = m.count
        rng = np.random.default_rng(3 + s)
        for i in range(22):  # straw that comes out of the sleeve
            g, r = i * 2.4, .045 * np.sqrt(i / 22)
            o = np.array([0, np.cos(g) * r, np.sin(g) * r]); d = np.array([.10 + rng.uniform(-.02, .02), np.cos(g) * r * 1.6 + rng.uniform(-.01, .01), np.sin(g) * r * 1.6])
            m.put(tube([o, o + d * .5 + [0, .004, 0], o + d], [.0060, .0050, .0025], 4, 3), straw(i), 'cloth', ao=.5)
        for b in m.bits[since:]:
            b['V'][:, 0] *= s; b['N'][:, 0] *= s
            if s < 0:
                b['T'] = b['T'][:, ::-1]
            b['V'] += np.array([s * .255, .753, 0])
        # Collar bands crossed on the chest, cream inside.
        m.put(sheet(lambda u, v, s=s: (s * (.050 - .10 * v) + (u - .5) * .030, .812 - .215 * v, .046 + .040 * np.sin(np.minimum(v * 1.5, 1) * PI / 2) + (.004 if s > 0 else 0)), 4, 12, .008), '#efe2c4', 'cloth', crease=60)
    m.put(tube([[np.sin(q) * .103, .562, np.cos(q) * .082] for q in np.linspace(0, TAU, 24)], .017, 8, 34, squash=.7), '#c8402f', 'cloth', crease=180)
    for s in (-1, 1):
        m.put(tube([[.03, .562, .085], [.03 + s * .035, .582, .098], [.03 + s * .058, .562, .095], [.03 + s * .03, .548, .092], [.03, .562, .085]], .009, 6, 16, squash=.7), '#c8402f', 'cloth', crease=180)
        m.put(sheet(lambda u, v, s=s: (.03 + s * (.012 + .025 * v) + (u - .5) * .022, .556 - .10 * v, .090 + .022 * v), 3, 6, .006), '#c8402f', 'cloth', crease=60)
    for x, y, z, t, c in ((-.075, .47, .092, -10, '#c98a4a'), (.085, .43, .108, 12, '#8f5a7a'), (.06, .67, .076, 6, '#c98a4a')):
        m.put(box(.050, .046, .008, .003), c, 'cloth', at=(x, y, z), turn=(-8, x * 260, t))
        for i in range(4):
            m.put(box(.0035, .012, .004, .001), '#fff3da', 'cloth', at=(x + (i - 1.5) * .014, y + .023, z + .006), turn=(0, x * 260, 0), ao=0)
    rng = np.random.default_rng(9)
    for i in range(34):
        g = i * 2.4; r = .75 + .2 * rng.random()
        p = np.array([np.sin(g) * .145 * r, .395, np.cos(g) * .108 * r])
        m.put(tube([p, p + [p[0] * .20, -.055 - .03 * rng.random(), p[2] * .20]], [.0062, .0026], 4, 2), straw(i), 'cloth', ao=.4)
    # The sack of the head, tied; a stitched face; hat.
    V, T = ico(3)
    sack = lambda P, N: mix(np.broadcast_to(tone('#c9a771'), P.shape), np.broadcast_to(tone('#f0d9a8'), P.shape), smooth(-.09, .05, P[:, 1])) * (.95 + .08 * np.sin(P[:, 0] * 330) * np.sin(P[:, 1] * 330))[:, None]
    m.put((V * np.array([.108, .102, .100]), T), sack, 'cloth', at=(0, .905, .004), crease=180); m.put(ring(.052, .014, 22, 6), '#c8402f', 'cloth', at=(0, .820, .002), crease=180); m.put(lathe([[.075, -.030], [.050, 0]], 16), '#d8b680', 'cloth', at=(0, .818, 0), crease=180)
    on = lambda x, y: np.array([x, .905 + y, .004 + np.sqrt(max(1 - (x / .108) ** 2 - (y / .102) ** 2, 0)) * .100])
    for s in (-1, 1):
        q = np.linspace(-1, 1, 7)
        m.put(tube([on(s * .040 + t * .017, .018 + .010 * (1 - t * t)) for t in q], .0048, 5, 9), INK, 'satin', crease=180, ao=0); m.put(ball((.018, .011, .004), 1), '#e8836a', 'cloth', at=on(s * .066, -.018), turn=(0, s * 40, 0), crease=180, ao=0, edge=0)
    q = np.linspace(-1, 1, 9)
    m.put(tube([on(t * .034, -.036 + .014 * t * t) for t in q], .0042, 5, 12), INK, 'satin', crease=180, ao=0)
    for t in (-.8, 0, .8):
        p = on(t * .034, -.036 + .014 * t * t); m.put(tube([p + [0, .008, .001], p + [0, -.008, .001]], .0028, 4, 2), INK, 'satin', ao=0)
    m.put(plate([[-.012, -.008], [.012, -.008], [0, .013]], .012, .003), '#d9772f', 'cloth', at=on(0, -.006), turn=(-10, 0, 0), ao=0)
    def weave(P, N):
        g, r = np.arctan2(P[:, 0], P[:, 2]), np.hypot(P[:, 0], P[:, 2])
        return mix(np.broadcast_to(tone('#a87c3c'), P.shape), np.broadcast_to(tone('#f0d28a'), P.shape), .5 + .35 * np.sin(g * 60) + .25 * np.sin(r * 200))
    s = m.count
    m.put(lathe([[.10, .008], [.16, -.012], [.235, -.045], [.242, -.040], [.238, -.032], [.15, .035], [.06, .098], [.02, .118], [0, .120]], 60, flat=True), weave, 'cloth', crease=60)
    for r, y in ((.239, -.038), (.175, .018), (.100, .070)):
        m.put(ring(r, .0055, 44, 5), '#a87c3c', 'cloth', at=(0, y, 0), crease=180)
    m.put(ball((.018, .014, .018), 1), '#a8402f', 'cloth', at=(0, .124, 0), crease=180)
    for i in range(12):
        g = i * TAU / 12
        m.put(tube([[np.sin(g) * .236, -.036, np.cos(g) * .236], [np.sin(g) * .266, -.052, np.cos(g) * .266]], [.004, .0015], 4, 2), straw(i), 'cloth', ao=0)
    m.group(at=(0, .985, -.022), turn=(-13, 0, -5), since=s)
    for q in (-1, 1):
        m.put(tube([[q * .105, .955, .02], [q * .085, .86, .04], [q * .02, .806, .062]], .004, 4, 9), '#c8402f', 'cloth', crease=180, ao=.3)
    # A crow that is not afraid.
    k = Clay()
    k.ball((-.30, .825, .0), (.036, .034, .050), .015); k.ball((-.30, .868, .034), (.026, .026, .028), .012); k.cone((-.30, .82, -.04), (-.30, .80, -.105), .020, .008, .01)
    m.put(k.skin(.0055, 1000), fade('#3f4a66', '#1d2233', a=-.0, b=1), 'satin', crease=180)
    m.put(lathe([[.0095, 0], [0, .032]], 7), '#e8a03a', 'satin', at=(-.30, .866, .056), turn=(95, 0, 0), crease=180)
    for q in (-1, 1):
        m.put(ball((.012, .026, .044), 1), '#2a3148', 'satin', at=(-.30 + q * .033, .826, -.012), turn=(-14, 0, 0), crease=180); m.put(ball(.0055, 1), '#fff3da', 'glaze', at=(-.30 + q * .021, .876, .048), ao=0); m.put(ball(.0032, 1), INK, 'glaze', at=(-.30 + q * .024, .877, .051), ao=0)
        m.put(tube([[-.30 + q * .012, .80, .008], [-.30 + q * .014, .772, .012]], .003, 4, 2), '#e8a03a', 'satin')
    # Pumpkins, ripe rice, leaves.
    def pumpkin(x, z, r, seed):
        for i in range(9):
            g = i * TAU / 9
            m.put(ball((r * .42, r * .62, r * .50), 2), fade('#f39a35', '#c45f1c', a=-r * .5, b=r * .5), 'satin', at=(x + np.sin(g) * r * .52, .035 + r * .52, z + np.cos(g) * r * .52), turn=(0, np.degrees(g), 0), crease=180)
        m.put(tube([[x, .035 + r * .95, z], [x + .006, .035 + r * 1.35, z], [x + .022, .035 + r * 1.5, z + .004]], [r * .17, r * .12, r * .10], 6, 6), '#6f8a45', 'wood', crease=60)
        leaf(m, (x, .035 + r * 1.0, z), (x - r * 1.1, .035 + r * 1.15, z + r * .5), r * .45, '#6fa24a', '#3f6f38', seed)
    pumpkin(-.17, .115, .070, 1); pumpkin(-.075, .160, .046, 2)
    for i, (x, z, h, lean) in enumerate(((.17, .09, .33, .05), (.21, .05, .38, .08), (.14, .03, .36, .02), (.235, .11, .28, .08), (.18, .14, .30, .06))):
        p = np.array([[x, .03, z], [x + lean * .2, .03 + h * .7, z], [x + lean * .8, .03 + h, z + .005], [x + lean * 1.5, h - .02, z + .012]])
        m.put(tube(p, [.0042, .0036, .003, .002], 4, 10), '#c9b04e', 'leaf', crease=180, ao=.4)
        q = spline(p, 30)[-13:]
        for j, c in enumerate(q):
            for g in (0, 2.1, 4.2):
                m.put(ico(0), ('#f3cf62', '#dba93c')[j % 2], 'leaf', at=c + [np.cos(g + j) * .008, -.004, np.sin(g + j) * .008], size=(.0062, .0095, .0062), ao=.3)
        spray(m, np.tile([[x, .035, z]], (3, 1)), [[-.4, 1, .3], [.5, 1, .1], [.1, 1, .6]], .17, .008, '#c8c060', '#8f8f3f', i, .35)
    return m


def cabinet(name):
    m = Model(name)
    w = lambda c, ax=0, s=0: wood(c, ax, seed=s, grain=.22)
    W, Dp = .315, .165
    for x in (-.255, .255):
        for z in (-.115, .115):
            m.put(box(.085, .050, .070, .012, 1), w(DARK), 'lacquer', at=(x, .025, z)); m.put(box(.090, .010, .075, .003), GOLD, 'gold', at=(x, .050, z))
    m.put(box(.66, .030, .355, .009, 1, (5, 1, 3)), w('#a85a38'), 'wood', at=(0, .068, 0)); m.put(box(.62, .140, .325, .006, 1, (5, 1, 3)), w(WARM, 0, 1), 'wood', at=(0, .152, 0)); m.put(box(.66, .024, .350, .008, 1, (5, 1, 3)), w('#a85a38', 0, 2), 'wood', at=(0, .232, 0))
    for s in (-1, 1):  # drawers
        m.put(box(.285, .108, .016, .006, 1, (3, 1, 1)), w('#a4552f', 0, 3 + s), 'wood', at=(s * .150, .152, .165)); m.put(box(.250, .078, .006, .004), w('#b9683c', 0, 6 + s), 'wood', at=(s * .150, .152, .173))
        m.put(ball((.022, .016, .006), 1), GOLD, 'gold', at=(s * .150, .162, .177), crease=180)
        t = np.linspace(PI, TAU, 9)
        m.put(tube(np.stack([s * .150 + np.cos(t) * .026, .160 + np.sin(t) * .022, np.full(9, .183)], 1), .0042, 6, 12), GOLD, 'gold', crease=180)
        for x in (-1, 1):
            for y in (-1, 1):
                m.put(box(.028, .022, .005, .002), GOLD, 'gold', at=(s * .150 + x * .125, .152 + y * .040, .1745))
    # The case: posts, sides with lattice, back in gold paper, shelf.
    m.put(dense(box(W * 2, .64, .012, .003), .09), lambda P, N: mix(np.broadcast_to(tone('#d8b15c'), P.shape), np.broadcast_to(tone('#f8e2a0'), P.shape), smooth(.35, .65, noise(P, 9))), 'satin', at=(0, .56, -Dp + .012), crease=30, edge=0)
    for x in (-1, 1):
        m.put(box(.016, .64, Dp * 2 - .03, .004), w(WARM, 1, x), 'wood', at=(x * (W - .012), .56, 0))
        for i in range(5):
            m.put(box(.012, .62, .010, .003), w('#a85a38', 1, i), 'wood', at=(x * (W + .001), .56, -.115 + i * .058))
        for i in range(4):
            m.put(box(.010, .010, .27, .003), w('#a85a38', 2, i), 'wood', at=(x * (W + .003), .34 + i * .146, 0))
        for z in (-1, 1):
            m.put(box(.036, .67, .036, .008, 1, (1, 5, 1)), w(DARK, 1, x + z), 'lacquer', at=(x * W, .565, z * (Dp - .012)))
            for y in (.262, .868):
                m.put(box(.041, .030, .041, .005), GOLD, 'gold', at=(x * W, y, z * (Dp - .012)))
    m.put(box(W * 2 - .02, .018, Dp * 2 - .03, .005, 1, (4, 1, 2)), w('#a85a38', 0, 8), 'wood', at=(0, .560, 0)); m.put(box(W * 2 - .02, .012, Dp * 2 - .03, .004), w('#a85a38', 0, 9), 'wood', at=(0, .250, 0))
    m.put(box(.66, .030, .350, .008, 1, (5, 1, 3)), w('#a85a38', 0, 4), 'wood', at=(0, .893, 0)); m.put(box(.71, .036, .390, .013, 2, (6, 1, 3)), w(WARM, 0, 5), 'lacquer', at=(0, .925, 0)); m.put(box(.665, .007, .355, .002), GOLD, 'gold', at=(0, .905, 0))
    # Two sliding doors: thin frames, one pushed over the other.
    for x, z, ww in ((-.150, .146, .30), (.150, .158, .30)):
        for q in (-1, 1):
            m.put(box(.016, .62, .012, .003), w(DARK, 1), 'lacquer', at=(x + q * (ww / 2 - .008), .562, z)); m.put(box(ww, .018, .012, .003), w(DARK, 0), 'lacquer', at=(x, .562 + q * .301, z))
        m.put(ball((.007, .020, .004), 1), GOLD, 'gold', at=(x - np.sign(x) * (ww / 2 - .008), .545, z + .007), crease=180)
    m.materials['album-vetro'] = dict(rough=.04, metal=0, alpha=.13)
    for x, z in ((-.150, .146), (.150, .158)):
        m.put(box(.27, .585, .003, .001), '#e6f7f8', 'album-vetro', at=(x, .562, z), ao=0, edge=0)
        for a, b in ((-.03, .020), (.015, .007)):
            m.put(plate([[-b, -.26], [b, -.26], [b + .07, .26], [-b + .07, .26]], .001), '#ffffff', 'album-vetro', at=(x + a, .562, z + .004), ao=0, edge=0)
    # Treasures: daruma, fan with a plum branch, tea bowl on books, celadon jar.
    d = daruma('x')
    s = m.count
    for b in d.bits:
        if b['material'] in m.materials:
            m.bits.append(b)
    m.group(at=(-.155, .568, -.005), size=.44, since=s)
    s = m.count
    n = 11
    for i in range(n):  # an open fan on its stand
        g = np.radians(-66 + 132 * i / (n - 1))
        d_ = np.array([np.sin(g), np.cos(g), 0])
        m.put(tube([[0, 0, .004], d_ * .165], [.0035, .0025], 4, 2), wood('#d9b06c'), 'wood', ao=.2)
    f = lambda u, v: (np.sin(np.radians(-70 + 140 * u)) * (.075 + .105 * v), np.cos(np.radians(-70 + 140 * u)) * (.075 + .105 * v), .005 * np.sign(np.sin(u * 70)))
    m.put(sheet(f, 34, 6, .004), lambda P, N: np.where((np.hypot(P[:, 0], P[:, 1]) > .166)[:, None], tone(GOLD), mix(np.broadcast_to(tone('#e8604a'), P.shape), np.broadcast_to(tone('#fff0dc'), P.shape), smooth(.10, .15, np.hypot(P[:, 0] - .02, P[:, 1] - .12)))), 'matte', crease=30, ao=.3)
    for i in range(3):
        g = np.radians(-30 + i * 32)
        blossom(m, (np.sin(g) * .130, np.cos(g) * .130, .010), (0, 0, 1), .017, '#ffffff', '#f2a0b4', cup=.1, stamens=False)
    m.group(at=(.135, .592, -.055), turn=(-10, -8, 0), since=s)
    m.put(box(.15, .020, .07, .006), w(DARK), 'lacquer', at=(.135, .580, -.03))
    p = np.array([[.27, .58, -.10], [.24, .70, -.10], [.255, .80, -.09], [.20, .85, -.08]])
    m.put(tube(p, [.008, .007, .005, .003], 6, 12), '#6b463b', 'wood', crease=180); m.put(tube([p[1], [.18, .77, -.085]], [.005, .002], 5, 4), '#6b463b', 'wood')
    for i, c in enumerate(((.24, .73, -.09), (.255, .80, -.08), (.20, .85, -.07), (.18, .77, -.075), (.23, .83, -.075), (.25, .67, -.09))):
        blossom(m, c, (.1 * (-1) ** i, .1, 1), .020, '#ffb0c4', '#d8456a', cup=.3, seed=i, stamens=False)
    for i, (c, ww, t) in enumerate((('#2f5f7a', .20, 4), ('#c8553c', .185, -6), ('#e2c98c', .19, 8))):
        y = .268 + i * .026
        m.put(box(ww, .024, .135, .004), c, 'cloth', at=(-.15, y, .0), turn=(0, t, 0)); m.put(box(ww - .012, .016, .137, .002), '#fff6e2', 'matte', at=(-.145, y, .003), turn=(0, t, 0))
    m.put(lathe([[.028, 0], [.031, .008], [.062, .040], [.070, .082], [.064, .083], [.056, .045], [0, .030]], 28, flat=True), lambda P, N: mix(np.broadcast_to(tone('#3c4a4c'), P.shape), np.broadcast_to(tone('#a9cfc4'), P.shape), smooth(.35, .65, noise(P * [1, .4, 1], 22) + (P[:, 1] - .04) * 4)), 'glaze', at=(-.15, .334, 0), crease=60)
    m.put(lathe([[.040, 0], [.044, .006], [.085, .060], [.092, .105], [.070, .155], [.036, .178], [.040, .200], [.046, .206], [.034, .206], [.028, .178], [0, .17]], 34, 34), lambda P, N: mix(mix(np.broadcast_to(tone('#4d9f98'), P.shape), np.broadcast_to(tone('#a6ddd0'), P.shape), smooth(.02, .2, P[:, 1])), np.broadcast_to(tone('#fff4d8'), P.shape), smooth(.0060, .002, np.abs(P[:, 1] - .150)) + smooth(.0060, .002, np.abs(P[:, 1] - .045))), 'glaze', at=(.13, .256, .0), crease=180)
    for i in range(5):
        g = -.8 + i * .4
        r = .0925
        blossom(m, (.13 + np.sin(g) * r, .256 + .098 + .014 * np.sin(i * 2), np.cos(g) * r), (np.sin(g), 0, np.cos(g)), .020, '#ffffff', '#8fcfc4', cup=.05, stamens=False)
    return m


def curved_roof(m, y, half, top, rise, tile, low, flare=.05, ribs=9, ridge='#2f5a50'):
    """A square roof whose corners look up, with rows of tiles down each side."""
    n, k = 65, 8
    a = np.linspace(0, TAU, n)
    sq = 1 / np.maximum(np.abs(np.cos(a)), np.abs(np.sin(a)))
    corner = (sq - 1) / (2 ** .5 - 1)
    q = np.linspace(0, 1, k)
    hx, hz = half
    shape = lambda v: y + rise * (1 - v) ** 1.55
    rows = [np.stack([np.cos(a) * sq * (top + (hx - top) * v), shape(v) + corner ** 4 * flare * v ** 3, np.sin(a) * sq * (top + (hz - top) * v)], 1) for v in q]
    for lift, back in ((0, False), (-.020, True)):
        V, T = np.concatenate(rows) + [0, lift, 0], grid_faces(k, n)
        f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        T = T if (f[:, 1].sum() > 0) != back else T[:, ::-1]
        m.put(weld(V, T), wood('#a8553a', 0) if back else fade(low, np.clip(tone(low) * .8, 0, 1), 1, y, y + rise), 'wood' if back else 'glaze', crease=50)
    edge = rows[-1]
    m.put(tube(edge + [0, -.010, 0], .012, 5, n), ridge, 'glaze', crease=180)
    for side in range(4):
        g = side * TAU / 4
        R = np.array([[np.cos(g), 0, np.sin(g)], [0, 1, 0], [-np.sin(g), 0, np.cos(g)]])
        for i in range(ribs):
            u = (i + .5) / ribs * 2 - 1
            v0 = max(0, (abs(u) * 1.0 * hx - top) / (hx - top)) + .04
            v = np.linspace(min(v0, .95), 1.02, 7)
            half_w = top + (hx - top) * v
            x = np.full(7, u * hx)
            c = np.abs(x) / half_w
            co = (np.sqrt(1 + np.clip(c, 0, 1) ** 2) - 1) / (2 ** .5 - 1)
            P = np.stack([x, shape(np.minimum(v, 1)) + co ** 4 * flare * v ** 3 + .008, half_w], 1) @ R.T
            P[:, 0] *= 1; P[:, 2] *= hz / hx
            cc = tone(tile) * (1 + .10 * np.sin(i * 2.1 + side))
            m.put(tube(P, hx / ribs * .52, 5, 7), fade(np.clip(cc, 0, 1), np.clip(cc * .72, 0, 1), 1, y, y + rise), 'glaze', crease=60, ao=.7)
            m.put(ball((.011, .011, .011), 1), ridge, 'glaze', at=P[-1], crease=180)
        b = g + PI / 4
        line = np.stack([np.cos(b) * 2 ** .5 * (top + (hx - top) * q), shape(q) + flare * q ** 3 + .012, np.sin(b) * 2 ** .5 * (top + (hz - top) * q)], 1)
        tip = line[-1]; o = np.array([np.cos(b), 0, np.sin(b)])
        m.put(tube(np.concatenate([line, [tip + o * .025 + [0, .022, 0]]]), .015, 7, 14), ridge, 'glaze', crease=180); m.put(ball(.014, 1), GOLD, 'gold', at=tip + o * .028 + [0, .030, 0], crease=180)


def kennel(name):
    m = Model(name)
    w = lambda c, ax=0, s=0: wood(c, ax, seed=s, grain=.22)
    m.put(box(.73, .035, .60, .010, 1, (5, 1, 4)), stone('#b9b8ae', moss=.3), 'stone', at=(0, .018, 0)); m.put(box(.67, .040, .54, .010, 1, (5, 1, 4)), w('#c98f5a'), 'wood', at=(0, .054, 0))
    for i in range(7):
        m.put(box(.090, .012, .53, .004), w('#d9a56c', 2, i), 'wood', at=(-.285 + i * .095, .078, 0))
    m.put(box(.26, .030, .09, .008, 1), w('#c98f5a', 0, 9), 'wood', at=(0, .035, .305))
    red, dark = '#b8402f', '#7a2a24'
    H, X, Z = .28, .225, .175
    y0 = .084
    # Walls: planks, a doorway with a round top at the front.
    t = np.linspace(0, PI, 15)
    door = np.concatenate([[[.095, .0]], np.stack([np.cos(t) * .095, .125 + np.sin(t) * .085], 1), [[-.095, .0]]])
    front = np.array([[-X, 0], [-.0951, 0]] + [list(p) for p in door[::-1][1:-1]] + [[.0951, 0], [X, 0], [X, H], [-X, H]])
    front = np.concatenate([[[-X, 0], [-.095, 0]], door[::-1][1:-1], [[.095, 0], [X, 0], [X, H], [-X, H]]])
    m.put(dense(plate(front, .024, .003), .06), w(red, 1, 1), 'lacquer', at=(0, y0, Z), crease=40)
    for x in (-1, 1):
        m.put(box(.022, H, Z * 2, .004, 1, (1, 3, 4)), w(red, 1, x), 'lacquer', at=(x * X, y0 + H / 2, 0))
        m.put(box(.012, .13, .15, .003), '#ffe9b8', 'satin', at=(x * (X + .008), y0 + .165, 0), glow='#7a5626')
        for i in range(4):
            m.put(box(.016, .135, .008, .002), w('#e0b070', 1), 'wood', at=(x * (X + .013), y0 + .165, -.057 + i * .038))
        for i in range(4):
            m.put(box(.016, .008, .155, .002), w('#e0b070', 2), 'wood', at=(x * (X + .014), y0 + .115 + i * .034, 0))
        for z in (-1, 1):
            m.put(tube([[x * X, y0, z * Z], [x * X, y0 + H + .02, z * Z]], .022, 10, 3), w(dark, 1), 'lacquer', crease=60); m.put(ring(.023, .006, 14, 5), GOLD, 'gold', at=(x * X, y0 + .025, z * Z), crease=180); m.put(ring(.023, .006, 14, 5), GOLD, 'gold', at=(x * X, y0 + H - .02, z * Z), crease=180)
    m.put(box(X * 2, H, .020, .004), w(red, 1, 5), 'lacquer', at=(0, y0 + H / 2, -Z))
    arch = np.column_stack([door, np.full(len(door), Z + .016)]) + [0, y0, 0]
    m.put(tube(arch, .013, 8, 34), GOLD, 'gold', crease=180); m.put(tube(arch * [1.17, 1, 1] + [0, .004, -.004], .007, 6, 34), w('#e0b070'), 'wood', crease=180)
    m.put(box(X * 2 + .05, .030, Z * 2 + .05, .006), w(dark, 0), 'lacquer', at=(0, y0 + H + .005, 0))
    for s in (-1, 1):
        for i in range(6):
            m.put(box(.028, .022, .045, .004), GOLD if i % 2 else '#e8c48c', 'satin', at=(-.20 + i * .08, y0 + H - .012, s * (Z + .022)))
    # Inside: cushion and a cat asleep.
    m.put(lathe([[.125, .0], [.140, .018], [.128, .040], [.09, .032], [0, .030]], 28, 18), '#e07f8c', 'cloth', at=(0, y0, .06), crease=180); m.put(box(X * 1.9, .004, Z * 1.9, .001), '#4a2a26', 'matte', at=(0, y0 + .001, 0))
    k = Clay()
    g = np.linspace(.3, 4.7, 8)
    for i in range(7):
        a, b = [(np.cos(q) * .052, y0 + .075, .065 + np.sin(q) * .045) for q in (g[i], g[i + 1])]
        r = (.036, .044, .048, .048, .044, .036, .026)[i]
        k.cone(a, b, r, r, .02)
    k.ball((.040, y0 + .075, .125), (.042, .036, .036), .014)
    for s in (-1, 1):
        k.cone((.040 + s * .024, y0 + .100, .120), (.040 + s * .034, y0 + .130, .116), .014, .004, .008)
    V, T = k.skin(.0048, 2200)
    m.put((V, T), lambda P, N: mix(np.broadcast_to(tone('#fff2dc'), P.shape), np.broadcast_to(tone('#ee9f4a'), P.shape), smooth(.50, .56, noise(P, 13)) + smooth(.6, .9, np.sin(P[:, 0] * 160)) * (P[:, 1] > y0 + .085) * .5), 'satin', crease=180, edge=.2)
    for s in (-1, 1):
        q = np.linspace(-1, 1, 5)
        m.put(tube(np.stack([.040 + s * .018 + q * .009, y0 + .080 - .004 * (1 - q * q), np.full(5, .1595) - abs(s) * .004], 1), .0024, 4, 7), INK, 'satin', ao=0)
    m.put(ball((.005, .004, .004), 1), '#e8716c', 'satin', at=(.040, y0 + .070, .163), ao=0)
    # Two roofs, a small upper floor with the sign of a paw, bells, golden finial.
    curved_roof(m, y0 + H + .018, (.375, .305), .11, .165, '#3f9a82', '#2f7462', .055, 11)
    y1 = y0 + H + .165
    m.put(box(.215, .125, .185, .005, 1, (2, 2, 2)), w(red, 1, 7), 'lacquer', at=(0, y1 + .055, 0))
    for x in (-1, 1):
        for z in (-1, 1):
            m.put(tube([[x * .108, y1 - .01, z * .093], [x * .108, y1 + .12, z * .093]], .012, 8, 2), w(dark, 1), 'lacquer', crease=60)
        m.put(box(.006, .070, .10, .002), '#ffe9b8', 'satin', at=(x * .110, y1 + .055, 0), glow='#7a5626')
        for i in range(3):
            m.put(box(.010, .074, .006, .002), w('#e0b070', 1), 'wood', at=(x * .112, y1 + .055, -.030 + i * .030))
    m.put(box(.105, .085, .014, .004, 1), '#2f6a5a', 'lacquer', at=(0, y1 + .056, .098)); m.put(box(.118, .098, .008, .003), GOLD, 'gold', at=(0, y1 + .056, .094))
    m.put(ball((.020, .016, .004), 1), '#ffe6a4', 'gold', at=(0, y1 + .044, .106), crease=180, ao=0)
    for i in range(4):
        q = np.radians(-54 + i * 36)
        m.put(ball((.0075, .0095, .004), 1), '#ffe6a4', 'gold', at=(np.sin(q) * .031, y1 + .046 + np.cos(q) * .029, .106), turn=(0, 0, -np.degrees(q)), crease=180, ao=0)
    curved_roof(m, y1 + .118, (.215, .195), .028, .125, '#3f9a82', '#2f7462', .035, 7)
    top = y1 + .118 + .125
    m.put(lathe([[.036, 0], [.040, .010], [.022, .020], [.030, .034], [.030, .046], [.014, .062], [.018, .076], [.006, .105], [0, .110]], 16, 22), GOLD, 'gold', at=(0, top - .006, 0), crease=180)
    for x in (-1, 1):
        for z in (-1, 1):
            p = np.array([x * .378, y0 + H + .030, z * .308])
            m.put(tube([p, p - [0, .030, 0]], .003, 4, 2), INK, 'iron'); m.put(lathe([[.019, -.036], [.016, -.014], [.006, 0], [0, .001]], 10), GOLD, 'gold', at=p - [0, .028, 0], crease=180); m.put(box(.012, .026, .002, .001), '#fff3da', 'matte', at=p - [0, .078, 0], ao=0)
    # A bowl, a bone, a ball of wool on the porch.
    m.put(lathe([[.040, 0], [.046, .006], [.040, .030], [.034, .030], [.028, .014], [0, .014]], 22, flat=True), '#4f8fb8', 'glaze', at=(.235, y0, .225), crease=50); m.put(lathe([[.032, .022], [0, .030]], 14), '#a8683c', 'matte', at=(.235, y0, .225), crease=180)
    V, T = ball(.030, 2)
    m.put((V, T), lambda P, N: mix(np.broadcast_to(tone('#d8453b'), P.shape), np.broadcast_to(tone('#ff8a78'), P.shape), .5 + .5 * np.sin((P[:, 0] + P[:, 1] * .6) * 420)), 'cloth', at=(-.235, y0 + .030, .225), crease=180); m.put(tube([[-.215, y0 + .012, .245], [-.18, y0 + .003, .262], [-.15, y0 + .003, .245], [-.13, y0 + .003, .262]], .0028, 4, 12), '#d8453b', 'cloth', ao=0)
    return m


D = 'decorazioni/'
MODELS = {D + 'album_aquarium-v2': aquarium, D + 'album_scarecrow-v2': scarecrow, D + 'album_cabinet-v2': cabinet, D + 'album_kennel-v2': kennel}

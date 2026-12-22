"""Pieces of land that float: the islet of a home and its stepping stones, the far islet, the two rings, the crystal of the ascension."""
from kit import *

EARTH = [tone(c) for c in ('#b98d62', '#a27750', '#c79b6c')]
ROCK = [tone(c) for c in ('#a4a5ab', '#8f97a6', '#b0a9a0', '#838da2')]
DEEP, MOSS = tone('#5a6891'), tone('#86a55c')
GRASS, GRASS_LIGHT, GRASS_DARK = tone('#86b558'), tone('#a9cf6c'), tone('#4f8445')
PROFILE = [(0, 1), (.08, .97), (.17, .945), (.29, .90), (.42, .80), (.56, .66), (.70, .49), (.85, .28), (1, .10)]


def facets(m, V, T, C, material='stone', ao=.8):
    """Every triangle flat, with its own colours at the corners."""
    P = V[T].reshape(-1, 3)
    n = unit(np.cross(P[1::3] - P[::3], P[2::3] - P[::3]))
    m.bits.append(dict(V=P, T=np.arange(len(P)).reshape(-1, 3), N=np.repeat(n, 3, 0), C=np.asarray(C)[T].reshape(-1, 3), material=material, glow=None, ao=ao))


def cliff(m, edge, depth, seed=0, relief=.10, block=(2, 5), profile=PROFILE, inward=False, grass=GRASS, lip=.05, hang=.16, bottom=True, earth=2, lean=0.0, flat=None):
    """Rock under a closed edge (points x, z): hanging grass, layers of blocks, darker and bluer below. `inward`: the inner side of a ring."""
    rng = np.random.default_rng(seed)
    n = len(edge)
    d = np.linalg.norm(edge, axis=1)
    out = unit(np.column_stack([edge[:, 0], np.zeros(n), edge[:, 1]]))
    s = -1 if inward else 1
    at = lambda r, y, k=0.0: out * np.asarray(r)[..., None] + np.stack([np.full(n, k * 1.0), np.broadcast_to(y, n), np.full(n, k * .15)], 1)
    rows, cols, kinds = [], [], []
    drops = hang * (.35 + rng.random(n) ** 2 * .9 + (np.arange(n) % 2) * .35)
    lit = np.broadcast_to(grass, (n, 3))
    grow = lambda f, r: r * f if flat is None else r - s * (1 - f) * flat  # a ring narrows by a width, an islet by a share
    fringe = [at(d, 0), at(d + s * lip * .8, -lip * .55), at(d + s * lip * .75, -lip - drops * .5), at(d + s * lip * .3, -lip - drops)]
    tint = [lit * 1.04, lit * .98, mix(lit, GRASS_DARK, .55), mix(lit, GRASS_DARK, .95) * .85]
    V, T = np.concatenate(fringe), grid_faces(4, n)
    wrap = lambda k: np.concatenate([[[i * n + n - 1, (i + 1) * n + n - 1, (i + 1) * n], [i * n + n - 1, (i + 1) * n, i * n]] for i in range(k - 1)])
    T = np.concatenate([T, wrap(4)])
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if ((f * out[T[:, 0] % n]).sum(1) * s).sum() < 0:
        T = T[:, ::-1]
    N = np.zeros_like(V)
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for i in range(3):
        np.add.at(N, T[:, i], f)
    N[:n] = N[:n] * .2 + [0, np.abs(f).max(), 0]
    m.bits.append(dict(V=V, T=T, N=unit(N), C=np.concatenate(tint), material='leaf', glow=None, ao=.5))
    up, upc = at(d - s * lip * .8, -lip * .6), np.broadcast_to(EARTH[1] * .6, (n, 3))
    P, C, F, k0 = [up], [upc], [], 0
    for k in range(len(profile) - 1):
        (t0, f0), (t1, f1) = profile[k], profile[k + 1]
        o, sl, dr, c = np.zeros(n), np.zeros(n), np.zeros(n), np.zeros((n, 3))
        i = 0
        while i < n:
            j = min(n, i + rng.integers(*block))
            amp = relief * (.5 if k < earth else 1) * (.5 + .5 * f1)
            o[i:j], sl[i:j], dr[i:j] = (rng.random() - .42) * 2 * amp, (rng.random() - .5) * amp * .6, (rng.random() - .5) * depth * .05
            if k < earth:  # earth stays behind the grass that hangs over it
                o[i:j], sl[i:j] = -rng.random() * amp * 1.4 - relief * .12, 0
            base = EARTH[rng.integers(3)] if k < earth else ROCK[rng.integers(4)]
            c[i:j] = mix(base, DEEP, max(0, t0 - .1) * .9) * rng.uniform(.88, 1.10)
            i = j
        j1, j2 = (rng.random((2, n)) * relief * (0 if k < earth else .25))
        top = at(grow(f0, d) + s * (o + sl + j1), -depth * t0 - lip * .6 + dr, lean * t0 ** 2)
        low = at(grow(f1, d) + s * (o * .8 + j2 + relief * .1), -depth * t1 + dr + depth * .015, lean * t1 ** 2)
        moss = ((rng.random(n) < .25) * .6 * (0 < k < 5))[:, None]
        P += [top, low]
        C += [np.clip(c * 1.14, 0, 1) * (1 - moss) + MOSS * moss, c * [.72, .73, .80]]
    if bottom:
        P.append(np.broadcast_to([[lean, -depth * 1.05, 0]], (n, 3)) + out * d[:, None] * .02)
        C.append(np.broadcast_to(DEEP * .6, (n, 3)))
    rows = len(P)
    V, C = np.concatenate(P), np.concatenate(C)
    T = np.concatenate([grid_faces(rows, n), wrap(rows)])
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if ((f * out[T[:, 0] % n]).sum(1) * s).sum() < 0:
        T = T[:, ::-1]
    facets(m, V, T, C)


def spikes(m, spots, seed=0):
    """Stones that hang below: (x, y, z, length)."""
    rng = np.random.default_rng(seed)
    for x, y, z, l in spots:
        V, T = lathe([[.0, -1], [.10, -.62], [.20, -.25], [.26, 0], [.2, .22]], 6, flat=True)
        V = V * [l, l, l] * (1 + (noise(V * 3 + x * 7, 1.7) - .5)[:, None] * .5)
        c = mix(ROCK[rng.integers(4)], DEEP, .5)
        m.put((V, T), fade(c, DEEP * .7), 'stone', at=(x, y, z), turn=(rng.uniform(-8, 8), rng.uniform(0, 360), rng.uniform(-8, 8)), crease=20)


def lawn(m, edge, seed=0, rings=7, light=.5):
    """A soft green top, brighter in the middle."""
    n = len(edge)
    t = np.linspace(0, 1, rings) ** .8
    V = np.stack([edge[None, :, 0] * t[:, None], np.zeros((rings, n)), edge[None, :, 1] * t[:, None]], -1).reshape(-1, 3)
    T = np.concatenate([grid_faces(rings, n), np.concatenate([[[i * n + n - 1, (i + 1) * n + n - 1, (i + 1) * n], [i * n + n - 1, (i + 1) * n, i * n]] for i in range(rings - 1)])])
    V, T = weld(V, T)
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    T = T[:, ::-1] if f[:, 1].sum() < 0 else T
    g = noise(V + seed, 2.2) * .6 + noise(V + seed, 6) * .4
    C = mix(mix(np.broadcast_to(GRASS, V.shape), np.broadcast_to(GRASS_LIGHT, V.shape), smooth(.35, .75, g) * light * 1.6), np.broadcast_to(GRASS_DARK, V.shape), smooth(.45, .1, g) * .35)
    m.bits.append(dict(V=V, T=T, N=np.broadcast_to([0, 1., 0], V.shape).copy(), C=C, material='leaf', glow=None, ao=.8))


def tufts(m, spots, seed=0, tall=.13, blades=7, light='#b5d873', dark='#4f8a45'):
    """Clumps of grass: curved blades, lit like the lawn they stand on."""
    rng = np.random.default_rng(seed)
    V, T, C, N = [], [], [], []
    for x, y, z in spots:
        for _ in range(blades):
            a, h, b = rng.uniform(0, TAU), tall * rng.uniform(.6, 1.2), rng.uniform(.25, .75)
            d, w = np.array([np.cos(a), 0, np.sin(a)]), np.array([-np.sin(a), 0, np.cos(a)]) * tall * .09
            p = np.array([x, y - .01, z]) + d * tall * .12
            k = len(V)
            for q, s, c in ((p, 1, 0), (p + d * h * b * .35 + [0, h * .6, 0], .75, .6), (p + d * h * b + [0, h, 0], 0, 1)):
                V += [q - w * s, q + w * s] if s else [q]
                C += [mix(tone(dark), tone(light), c)] * (2 if s else 1)
            N += [unit(d * .5 + [0, 1, 0])] * 5
            T += [[k, k + 1, k + 3], [k, k + 3, k + 2], [k + 2, k + 3, k + 4], [k + 1, k, k + 3], [k + 3, k, k + 2], [k + 3, k + 2, k + 4]]
    m.bits.append(dict(V=np.array(V), T=np.array(T), N=np.array(N), C=np.array(C), material='leaf', glow=None, ao=.25))


def flower(m, at, r=.045, tall=.12, petals='#ffd3e0', heart='#f3b63f', seed=0, count=5):
    rng = np.random.default_rng(seed)
    x, y, z = at
    top = np.array([x + rng.uniform(-.02, .02), y + tall, z + rng.uniform(-.02, .02)])
    m.put(tube([[x, y - .01, z], [(x + top[0]) / 2 + .01, y + tall * .5, z], top], tall * .035, 4, 4, caps=False), '#6fa04e', 'leaf', ao=.3)
    turn = (rng.uniform(-22, 22) + 12, rng.uniform(0, 360), rng.uniform(-22, 22))
    k = np.arange(count) * TAU / count
    V, T = [[0, .1 * r, 0]], []
    for i, a in enumerate(k):
        for da, rr, h in ((-.42, .62, .10), (0, 1.08, .28), (.42, .62, .10)):
            V.append([np.cos(a + da) * rr * r, h * r, np.sin(a + da) * rr * r])
        T += [[0, 3 * i + 2, 3 * i + 1], [0, 3 * i + 3, 3 * i + 2]]
    V = np.array(V)
    c = np.where((np.arange(len(V)) == 0)[:, None], tone(petals) * .72, tone(petals))
    since = m.count
    m.put((V, np.array(T)), lambda P, N: np.where((np.linalg.norm(P, axis=1) < r * .3)[:, None], tone(petals) * .75, tone(petals)), 'leaf', crease=180, ao=.2, edge=0)
    m.put(ball((r * .26, r * .18, r * .26), 1), heart, 'leaf', at=(0, r * .16, 0), crease=180, ao=0, edge=0)
    m.group(at=top, turn=turn, since=since)


def wavy(n, r, seed, amount=.06, squash=1.0):
    rng = np.random.default_rng(seed)
    a = np.arange(n) * TAU / n
    w = sum(np.cos(a * k + rng.uniform(0, TAU)) * amount / k for k in (2, 3, 5))
    return np.stack([np.cos(a) * r * (1 + w), np.sin(a) * r * (1 + w) * squash], 1)


def small_lantern(m, at, size=1.0, light='#ffd98f'):
    x, y, z = at
    since = m.count
    s = stone('#b9b8ab', moss=.35)
    m.put(box(.26, .06, .26, .02), s, 'stone', at=(0, .03, 0))
    m.put(lathe([[.075, .05], [.055, .10], [.05, .18], [.075, .22]], 10, 7), s, 'stone', crease=180)
    m.put(box(.20, .035, .20, .012), s, 'stone', at=(0, .235, 0))
    m.put(box(.115, .11, .115, .02), light, 'matte', at=(0, .305, 0), glow='#e8a24a', ao=.2, edge=0)
    for i in (-1, 1):
        for j in (-1, 1):
            m.put(box(.028, .115, .028, .006), s, 'stone', at=(i * .066, .305, j * .066))
    m.put(lathe([[.175, .355], [.185, .375], [.12, .42], [.04, .455], [0, .46]], 4, flat=True), s, 'stone', turn=(0, 45, 0), crease=30)
    m.put(lathe([[.028, .45], [.036, .48], [.02, .51], [0, .53]], 8, 7), s, 'stone', crease=180)
    m.group(at=at, size=size, since=since)


def home_islet(name):
    m = Model(name, reach=.16, ground=False)
    edge = wavy(72, 1.62, 4, .07)
    lawn(m, edge, 4, 8)
    cliff(m, edge, 1.36, 4, relief=.11, lip=.05, hang=.20, lean=.10)
    rng = np.random.default_rng(8)
    spikes(m, [(rng.uniform(-.75, .75), -rng.uniform(.55, .85), rng.uniform(-.75, .75), rng.uniform(.28, .5)) for _ in range(9)], 3)
    a = np.sort(rng.uniform(0, TAU, 40))
    r = np.array([np.interp(x, np.arange(73) * TAU / 72, np.append(np.linalg.norm(edge, axis=1), np.linalg.norm(edge[0]))) for x in a]) - rng.uniform(.07, .24, 40)
    spots = np.stack([np.cos(a) * r, 0 * a, np.sin(a) * r], 1)
    tufts(m, [p for i, p in enumerate(spots) if i % 4 != 3], 2, .15)
    for i, p in enumerate(spots[3::4]):
        for j in range(2):
            flower(m, p + [rng.uniform(-.06, .06), 0, rng.uniform(-.06, .06)], rng.uniform(.040, .055), rng.uniform(.10, .17), ('#ffc2d6', '#fff3ea', '#f9d267')[i % 3], ('#e9a834', '#f0b93e', '#c97b2b')[i % 3], i * 3 + j)
    for i in range(12):
        a = rng.uniform(0, TAU); s = rng.uniform(.05, .11)
        m.put(rock((s * 1.2, s * .75, s), i, 1), stone('#b7b5aa', moss=.3, seed=i), 'stone', at=(np.cos(a) * 1.42, .015, np.sin(a) * 1.42), turn=(0, i * 50, 0), crease=35)
    # Round beds of raked sand under the decorations.
    for x, z in ((-.6, -.45), (.6, -.45), (-.7, .55), (.7, .55)):
        m.put(lathe([[.375, .004], [.36, .014], [.30, .012], [.24, .016], [.18, .012], [.12, .016], [0, .013]], 26, flat=True), plain('#dccfa6', vary=.05), 'stone', at=(x, 0, z), crease=180, ao=.6)
        for i in range(17):
            b = i * TAU / 17 + rng.uniform(-.05, .05); s = rng.uniform(.036, .055)
            m.put(rock((s * 1.25, s * .7, s * .85), i, 0, cuts=4), stone('#c4c0b3', seed=i), 'stone', at=(x + np.cos(b) * .385, .012, z + np.sin(b) * .385), turn=(0, -np.degrees(b) + 90, 0), crease=35)
    small_lantern(m, (0, 0, 1.27), .80)
    return m


def islet_stone(name):
    m = Model(name, reach=.2, ground=False)
    edge = wavy(26, .37, 2, .10, .92)
    n = len(edge)
    V, T = lathe([[.385, -.02], [.37, .012], [.30, .030], [.22, .033], [.14, .034], [.07, .035], [0, .036]], 26, flat=True)
    a = np.arctan2(V[:, 2], V[:, 0])
    V[:, [0, 2]] *= np.interp(a % TAU, np.arange(n + 1) * TAU / n, np.append(np.linalg.norm(edge, axis=1), np.linalg.norm(edge[0])))[:, None] / .37
    m.put(dense((V, T), .06), stone('#cfc6ae', seed=3, moss=.14), 'stone', crease=60)
    cliff(m, edge, .24, 5, relief=.028, lip=.016, hang=.05, block=(1, 4), earth=1)
    spikes(m, [(.06, -.13, .03, .15), (-.1, -.12, -.05, .12)], 1)
    tufts(m, [(.31, .0, .10), (-.27, .0, .16), (-.12, .0, -.29), (.22, .0, -.22)], 1, .075, 6)
    flower(m, (-.28, .01, .10), .028, .06, '#ffc2d6', seed=2)
    return m


def sky_islet(name):
    m = Model(name, reach=.2, ground=False)
    edge = wavy(48, .76, 9, .09, .9)
    lawn(m, edge, 9, 6)
    cliff(m, edge, .74, 9, relief=.075, lip=.035, hang=.13)
    rng = np.random.default_rng(3)
    spikes(m, [(rng.uniform(-.35, .35), -rng.uniform(.3, .45), rng.uniform(-.3, .3), rng.uniform(.18, .34)) for _ in range(6)], 3)
    # A bent pine, a stone, some grass: somebody could live there.
    b = fade('#a87a5e', '#6f4c3d')
    m.put(tube([[-.22, -.02, -.05], [-.17, .16, -.05], [-.25, .32, -.02], [-.16, .46, 0]], [.055, .04, .032, .018], 7, 10), b, 'wood', crease=180)
    m.put(tube([[-.22, .26, -.03], [-.36, .32, .03], [-.42, .33, .05]], [.024, .016, .01], 5), b, 'wood', crease=180)
    foliage(m, [(-.14, .50, 0), (-.42, .37, .05), (.0, .40, .06)], [(.21, .095, .19), (.13, .06, .12), (.12, .055, .11)], 420, .062, '#1f5a49', '#3f8a5f', '#a6cf78', 4, shape='needle', tilt=.7)
    m.put(rock((.15, .13, .12), 2, 2), stone('#aeb0ae', moss=.5), 'stone', at=(.32, .03, .12), crease=30)
    m.put(rock((.08, .06, .07), 5, 1), stone('#aeb0ae', moss=.4), 'stone', at=(.44, .01, .22), crease=30)
    e = [(np.cos(a) * .62, 0, np.sin(a) * .54) for a in rng.uniform(0, TAU, 12)]
    tufts(m, e, 5, .085, 6)
    for i in range(5):
        flower(m, (rng.uniform(-.1, .5), 0, rng.uniform(-.45, .4)), .030, .06, ('#ffc2d6', '#fff3ea')[i % 2], seed=i)
    return m


RINGS = {2: (25, 20.8, 22.5, 16, 17.13, 30.42, -.045), 3: (37.45, 33.2, 15, 24, 29.35, 43.3, -.09)}


def land_ring(name, k):
    radius, lane, step, spots, inner, outer, y = RINGS[k]
    m = Model(name, reach=.012, ground=False)
    rng = np.random.default_rng(k)
    n = 256
    a = np.arange(n) * TAU / n
    wob = sum(np.cos(a * w + rng.uniform(0, TAU)) * s for w, s in ((5, .16), (9, .12), (17, .10), (31, .06)))
    R1 = outer + .10 + wob * .8
    # The lawn, with the lane pressed in it. Rows sit where the colour changes.
    lines = [inner, lane - 1.6, lane - .78, lane - .58, lane, lane + .58, lane + .78, lane + 1.7, radius, radius + 2.8, None]
    rows = [np.full(n, r) if r is not None else R1 for r in lines]
    V = np.concatenate([np.stack([np.cos(a) * r, np.full(n, y), np.sin(a) * r], 1) for r in rows])
    T = np.concatenate([grid_faces(len(rows), n), np.concatenate([[[i * n + n - 1, (i + 1) * n + n - 1, (i + 1) * n], [i * n + n - 1, (i + 1) * n, i * n]] for i in range(len(rows) - 1)])])
    T = T[:, ::-1] if np.cross(V[T[0, 1]] - V[T[0, 0]], V[T[0, 2]] - V[T[0, 0]])[1] < 0 else T
    g = noise(V + 3, .42) * .6 + noise(V + 7, 1.6) * .4
    C = mix(np.broadcast_to(tone('#93b57c'), V.shape), np.broadcast_to(tone('#a9c68c'), V.shape), smooth(.3, .7, g))
    away = np.abs(np.linalg.norm(V[:, [0, 2]], axis=1) - lane)
    C = mix(C, np.broadcast_to(tone('#d2bd96'), V.shape) * (.93 + g * .14)[:, None], smooth(.80, .57, away))
    m.bits.append(dict(V=V, T=T, N=np.broadcast_to([0, 1., 0], V.shape).copy(), C=C, material='leaf', glow=None, ao=0))
    since = m.count
    edge = np.stack([np.cos(a) * R1, np.sin(a) * R1], 1)
    cliff(m, edge, 7.6, k, relief=.55, lip=.17, hang=.75, block=(2, 5), flat=5.6, bottom=False, grass=tone('#9dbd84'), profile=[(0, 1), (.09, .97), (.18, .95), (.31, .90), (.46, .76), (.62, .55), (.80, .28), (1, .02)])
    b = np.arange(128) * TAU / 128
    cliff(m, np.stack([np.cos(b), np.sin(b)], 1) * inner, 6.4, k + 9, relief=.45, lip=.10, hang=.3, block=(2, 4), inward=True, flat=4.6, bottom=False, grass=tone('#9dbd84'), profile=[(0, 1), (.2, .95), (.5, .75), (1, .02)])
    for bit in m.bits[since:]:
        bit['V'] = bit['V'] + [0, y, 0]
    # Slabs from the lane to each lot, and old stones at the corners of the lots.
    s = lambda i: stone('#cfc8b8', seed=i, vary=.12)
    for i in range(spots):
        t = np.radians(15 + i * step)
        d, e = np.array([np.cos(t), 0, np.sin(t)]), np.array([-np.sin(t), 0, np.cos(t)])
        for j, r in enumerate(np.arange(lane + .95, radius - 2.35, .52)):
            m.put(box(.78 * rng.uniform(.88, 1.1), .06, .42, .022), s(i + j), 'stone', at=d * r + e * rng.uniform(-.06, .06) + [0, y + .025, 0], turn=(0, 90 - np.degrees(t) + rng.uniform(-5, 5), 0), ao=0)
        for u in (-1, 1):
            for v in (-1, 1):
                p = d * (radius + v * 2.72) + e * u * 2.72
                m.put(rock((.21, .10, .17), i * 4 + u + v + 4, 1), s(i), 'stone', at=p + [0, y + .03, 0], turn=(0, rng.uniform(0, 360), 0), crease=35, ao=0)
    return m


def ascension(name, heart, body, tip, glow):
    """Tall quartz points on a floating rock. Inside, the light is caught in veins."""
    m = Model(name, reach=.25, ground=False, edge=.35)
    heart, body, tip = tone(heart), tone(body), tone(tip)
    rng = np.random.default_rng(6)
    V, T = rock((.80, .46, .74), 4, 3, cuts=16)
    V[:, 1] -= .32
    low = V[:, 1] < -.3
    V[low, 1] = -.3 + (V[low, 1] + .3) * 1.7
    m.put((V, T), stone('#8d88ab', low='#4d4a72', vary=.2), 'stone', crease=28)
    m.materials['crystal'] = dict(rough=.10, metal=.0)
    points = [(0, 0, 1.85, .34, 3, -3), (.40, .10, 1.15, .22, 7, -24), (-.38, .15, 1.32, .25, 11, 22), (.05, -.40, 1.0, .21, -26, -3), (.17, .43, .86, .18, 28, -9), (-.30, -.31, .70, .16, -23, 24), (.55, -.25, .52, .13, -14, -38), (-.60, -.02, .48, .12, 4, 42), (-.12, .56, .45, .11, 40, 8)]
    for i, (x, z, tall, wide, lx, lz) in enumerate(points):
        a = np.arange(6) * TAU / 6 + rng.uniform(-.12, .12, 6)
        w = wide * rng.uniform(.80, 1.16, 6)
        cut = rng.uniform(.66, .80, 6) * tall
        apex = np.array([wide * rng.uniform(-.2, .2), tall, wide * rng.uniform(-.2, .2)])
        level = [0, .30, .62, 1.0]
        P = [np.stack([np.cos(a) * w * (.80 + .20 * h), np.full(6, 0) + cut * h, np.sin(a) * w * (.80 + .20 * h)], 1) for h in level]
        shoulder = P[-1] * [.52, 1, .52] + np.array([apex[0] * .5, 0, apex[2] * .5])
        shoulder[:, 1] = cut + (tall - cut) * .56
        P = np.concatenate([*P, shoulder, [apex]])
        F = []
        for r in range(4):
            for j in range(6):
                k = (j + 1) % 6
                F += [[r * 6 + j, (r + 1) * 6 + j, (r + 1) * 6 + k], [r * 6 + j, (r + 1) * 6 + k, r * 6 + k]]
        F += [[24 + j, 30, 24 + (j + 1) % 6] for j in range(6)]
        P[:, 1] -= .16
        def light(P, N, tall=tall):
            h = P[:, 1] / tall
            c = mix(mix(np.broadcast_to(heart, P.shape), np.broadcast_to(body, P.shape), smooth(-.05, .42, h)), np.broadcast_to(tip, P.shape), smooth(.45, .95, h))
            return c * (.80 + .34 * noise(P * [1, .35, 1] + i * 5, 6) + .16 * (N[:, 0] * .6 + N[:, 1] * .5))[:, None]
        m.put(dense((P, np.array(F)), .30), light, 'crystal', at=(x, 0, z), turn=(lx, i * 40, lz), crease=8, glow=mix(np.zeros(3), tone(glow), .42), ao=.55)
    for i in range(9):
        a = i * 2.4; r = rng.uniform(.42, .68)
        m.put(lathe([[.05, 0], [.055, .12], [0, .20]], 5, flat=True), mix(body, tip, rng.random()), 'crystal', at=(np.cos(a) * r, -.10, np.sin(a) * r), turn=(np.sin(a) * 30, i * 30, -np.cos(a) * 30), size=rng.uniform(.6, 1.2), crease=8, glow=mix(np.zeros(3), tone(glow), .42))
    return m


MODELS = {
    'ambiente/home_islet-v3': home_islet,
    'ambiente/home_islet_stone-v3': islet_stone,
    'ambiente/sky_islet-v2': sky_islet,
    'ambiente/island_ring_2-v2': lambda n: land_ring(n, 2),
    'ambiente/island_ring_3-v2': lambda n: land_ring(n, 3),
    'ambiente/ascension_crystal-v2': lambda n: ascension(n, '#3f9ad0', '#8fdcf5', '#eefcff', '#39b7f0'),
    'ambiente/ascension_crystal_rose': lambda n: ascension(n, '#d95f88', '#ffb3c8', '#fff3f6', '#ff7fa6'),
}

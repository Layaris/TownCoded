"""Pieces of land that float: the islet of a home and its stepping stones, the far islet, the two rings, the crystal of the ascension."""
from kit import *

EARTH = [tone(c) for c in ('#b98d62', '#a27750', '#c79b6c')]
ROCK = [tone(c) for c in ('#b0aaa3', '#9da0a9', '#bdb2a3', '#949baa', '#a9a096')]
DEEP, MOSS, CRACK = tone('#5a6891'), tone('#86a55c'), tone('#5a5048')
GRASS, GRASS_LIGHT, GRASS_DARK = tone('#86b558'), tone('#a9cf6c'), tone('#4f8445')
PROFILE = [(0, 1), (.08, .97), (.17, .945), (.29, .90), (.42, .80), (.56, .66), (.70, .49), (.85, .28), (1, .10)]


def globe(parts):
    """A ball of 20 * parts² triangles."""
    V, T = ico(0)
    P, F = [], []
    for a, b, c in V[T]:
        at = {}
        for i in range(parts + 1):
            for j in range(parts + 1 - i):
                at[i, j] = len(P)
                P.append(a + (b - a) * i / parts + (c - a) * j / parts)
        for i in range(parts):
            for j in range(parts - i):
                F.append([at[i, j], at[i + 1, j], at[i, j + 1]])
                if i + j < parts - 1:
                    F.append([at[i + 1, j], at[i + 1, j + 1], at[i, j + 1]])
    return weld(unit(np.array(P)), np.array(F))


def boulder(rng, planes=11, fine=2):
    """A ball cut by a few planes, the edges between them worn round (three/cliffs.ts). Gives (points, normals, triangles), half a unit each way."""
    box = np.repeat(np.eye(3), 2, 0) * np.tile([-1, 1], 3)[:, None]
    knocked = rng.choice([-1, 1], (planes - 6, 3)) * rng.uniform(.35, 1, (planes - 6, 3))
    n = unit(np.concatenate([box, knocked]) + (rng.random((planes, 3)) - .5) * [.5, .42, .5])
    n /= np.concatenate([rng.uniform(.41, .49, 6), rng.uniform(.43, .52, planes - 6)])[:, None]
    V, T = globe(fine)
    k = np.maximum(V @ n.T, 0)
    return V * (k ** 22).sum(1)[:, None] ** (-1 / 22), unit(k ** 21 @ n), T


def lay(m, shape, at, size, turn, tint, moss=0.0, slim=.12, ao=.55, top=0.0, whole=False, alone=False):
    """One boulder in its place: dark where it goes in among the others, light and mossy where it looks up. `turn` = (tip, yaw, roll) in radians."""
    V, N, T = shape
    low = .5 - V[:, 1]
    front, high = V[:, 2] + .5, V[:, 1] + .5
    V = V * np.column_stack([1 - slim * low ** 2, np.ones(len(V)), 1 - slim * low ** 2])
    tip, yaw, roll = turn
    cx, sx, cy, sy, cz, sz = np.cos(tip), np.sin(tip), np.cos(yaw), np.sin(yaw), np.cos(roll), np.sin(roll)
    M = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    W = V * np.asarray(size, float) @ M.T + np.asarray(at, float)
    W[:, 1] = np.minimum(W[:, 1], top)  # never through the lawn
    N = unit(N / np.asarray(size, float) @ M.T)
    if not whole:  # the back of a stone is inside the island
        T = T[front[T].max(1) > .34]
    if alone:  # a stone on the grass has no dark side
        front = np.ones(len(V))
    C = np.asarray(tint)[None] * ((.42 + .58 * smooth(.30, .78, front)) * (.70 + .30 * high) * (.94 + .14 * N[:, 1] if alone else .90 + .28 * N[:, 1]))[:, None]
    C = mix(np.clip(C, 0, 1), np.broadcast_to(MOSS, C.shape), smooth(.38, .8, N[:, 1]) * moss * .85)
    m.bits.append(dict(V=W, T=T, N=N, C=C, material='stone', glow=None, ao=ao))


def cliff(m, edge, depth, seed=0, size=None, profile=PROFILE, inward=False, grass=GRASS, lip=.05, hang=.16, bottom=True, lean=0.0, flat=None, crags=0, round_=2, blades=2, light=1.0):
    """
    Rock under a closed edge (points x, z), the same as the island's (three/cliffs.ts): grass that folds over and hangs, boulders packed around a
    dark core, brown under the lawn, bluer below, and `crags` that hang. `inward`: the inner side of a ring. `size`: of a boulder.
    """
    rng = np.random.default_rng(seed)
    s = -1 if inward else 1
    size = size or depth * .34
    # The fringe has three points for each of the lawn, on the same straight lines.
    fine = 3
    E = np.concatenate([edge + (np.roll(edge, -1, 0) - edge) * (q / fine) for q in range(fine)]).reshape(fine, len(edge), 2).transpose(1, 0, 2).reshape(-1, 2)
    n = len(E)
    d = np.linalg.norm(E, axis=1)
    out = np.column_stack([E[:, 0] / d, np.zeros(n), E[:, 1] / d])
    a = np.arange(n) * TAU / n
    long = d.mean() * TAU
    wave = lambda counts: sum(np.sin(a * max(2, round(c)) + rng.uniform(0, TAU)) for c in counts) / len(counts)
    tongues = np.maximum(0, wave((long / hang / 5, long / hang / 3.1, long / hang / 2.2)) * 1.5 + .5)
    drops = hang * (.35 + .85 * tongues + rng.uniform(0, .15, n))
    at = lambda r, y: out * np.asarray(r)[..., None] + np.stack([np.zeros(n), np.broadcast_to(y, n), np.zeros(n)], 1)
    lit = np.broadcast_to(grass, (n, 3))
    fringe = [at(d, 0), at(d + s * lip * .55, -lip * .18), at(d + s * lip * .95, -lip * .7), at(d + s * lip * .95, -lip - drops * .5), at(d + s * lip * .45, -lip - drops)]
    ups = [1, .86, .48, .14, .02]
    tint = [lit, lit * .98, mix(lit, GRASS_DARK, .25), mix(lit, GRASS_DARK, .6), mix(lit, GRASS_DARK, 1.) * .85]
    V, rows = np.concatenate(fringe), len(fringe)
    wrap = np.concatenate([[[i * n + n - 1, (i + 1) * n + n - 1, (i + 1) * n], [i * n + n - 1, (i + 1) * n, i * n]] for i in range(rows - 1)])
    T = np.concatenate([grid_faces(rows, n), wrap])
    N = np.concatenate([out * s * np.sqrt(1 - u * u) + np.array([0, u, 0]) for u in ups])
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (f * N[T[:, 0]]).sum() < 0:
        T = T[:, ::-1]
    m.bits.append(dict(V=V, T=T, N=unit(N), C=np.concatenate(tint), material='leaf', glow=None, ao=.3))
    # Blades hang from the fold, each of its own length.
    if blades:
        i = np.repeat(np.arange(n), blades); j = (i + 1) % n; k = np.tile(np.arange(blades), n)
        row = lambda q, w: fringe[q][i] * (1 - w)[:, None] + fringe[q][j] * w[:, None]
        l, r = row(3, k / blades - .06), row(3, (k + 1) / blades + .06)
        w = (k + .5 + rng.uniform(-.45, .45, len(i))) / blades
        p = row(3, w) + (row(4, w) - row(3, w)) * [.55, 1, .55] * rng.uniform(.8, 1.7, len(i))[:, None]
        B = np.stack([l, r, p], 1).reshape(-1, 3) + np.repeat(out[i] * s * lip * .06, 3, 0)
        base = mix(lit, GRASS_DARK, .5)[i] * rng.uniform(.95, 1.06, len(i))[:, None]
        Q = np.arange(len(B)).reshape(-1, 3)
        F = np.cross(B[Q[:, 1]] - B[Q[:, 0]], B[Q[:, 2]] - B[Q[:, 0]])
        Q = np.where(((F * out[i]).sum(1) * s < 0)[:, None], Q[:, ::-1], Q)
        m.bits.append(dict(V=B, T=Q, N=unit(np.repeat(out[i] * s, 3, 0) + [0, .15, 0]), C=np.stack([base, base, base * .72], 1).reshape(-1, 3), material='leaf', glow=None, ao=.3))
    grow = lambda t, r: r * np.interp(t, *zip(*profile)) if flat is None else r - s * (1 - np.interp(t, *zip(*profile))) * flat
    def skin(turn, t, o=0.0):
        r = np.interp(turn % TAU, np.append(a, TAU), np.append(d, d[0]))
        g = max(0., grow(t, r) + s * o)
        # The edge may start at any angle: go where its own points go.
        k = (turn % TAU) / TAU * n
        i = int(k) % n
        way = unit(out[i] * (1 - k % 1) + out[(i + 1) % n] * (k % 1))
        return way * g + [lean * t * t, -depth * t - lip * .3, lean * t * t * .1]
    # The core, seen only as darkness between the stones.
    cols, levels = min(72, max(16, int(long / size * 1.2))), [0, .12, .3, .5, .7, .88, 1] if bottom else [0, .15, .5, 1]
    K = np.array([[skin(i * TAU / cols, t, -size * (.16 if bottom else .24)) for i in range(cols)] for t in levels]).reshape(-1, 3)
    T = np.concatenate([grid_faces(len(levels), cols), np.concatenate([[[i * cols + cols - 1, (i + 1) * cols + cols - 1, (i + 1) * cols], [i * cols + cols - 1, (i + 1) * cols, i * cols]] for i in range(len(levels) - 1)])])
    f = np.cross(K[T[:, 1]] - K[T[:, 0]], K[T[:, 2]] - K[T[:, 0]])
    if (f * K[T[:, 0]] * [1, 0, 1]).sum() * s < 0:
        T = T[:, ::-1]
    m.put((K, T), CRACK * light if bottom else '#6f675f', 'stone', crease=40, ao=.3, edge=0)
    shapes, hung = [boulder(rng, 11, round_) for _ in range(9)], [boulder(rng, 9, 2) for _ in range(4)]
    def tone_at(t):
        earth = 1 - smooth(.06, .17, t + rng.uniform(-.025, .025))
        c = mix(ROCK[rng.integers(len(ROCK))], EARTH[rng.integers(3)], float(earth) * .9) * rng.uniform(.92, 1.28) * light
        return mix(c, DEEP, float(smooth(.18, 1, t)) * .68)
    t = .06
    while t < (.72 if inward else .95):
        big = size * (1 - .30 * t)
        around = max(4, round(TAU * abs(grow(t, d.mean())) / (big * .82)))
        shift = rng.random()
        for i in range(around):
            turn = (i + shift + rng.uniform(-.25, .25)) / around * TAU
            deep, k = float(np.clip(t + rng.uniform(-.27, .27) * big / depth, .03, .97)), big * rng.uniform(.74, 1.26)
            p = skin(turn, deep, -k * (rng.uniform(.10, .30) + .34 * (1 - float(smooth(.12, .30, deep)))))
            yaw = np.arctan2(p[0], p[2]) + (PI if inward else 0)
            lay(m, shapes[rng.integers(9)], p, (k * rng.uniform(1.02, 1.42), k * rng.uniform(.82, 1.24), k * .95), (.12 + deep * .75 + rng.uniform(-.15, .15), yaw, rng.uniform(-.21, .21)), tone_at(deep), (1 - float(smooth(.22, .55, deep))) * rng.uniform(.35, 1), top=-lip * 1.6)
        t += big * .72 / depth
    for i in range(crags):
        deep, turn, l = rng.uniform(.5, .95), rng.uniform(0, TAU), depth * (.14 + rng.random() ** 2 * .3)
        w = l * rng.uniform(.40, .62)
        lay(m, hung[i % 4], skin(turn, deep, -w * .4) - [0, l * .22, 0], (w, l, w), (rng.uniform(-.08, .08), rng.uniform(0, 6), rng.uniform(-.08, .08)), tone_at(deep), 0, slim=.72, whole=True)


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
    cliff(m, edge, 1.40, 4, size=.46, lip=.05, hang=.13, lean=.10, crags=8, round_=3, light=1.5)
    rng = np.random.default_rng(8)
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
    V, T = lathe([[.352, -.02], [.345, .012], [.30, .030], [.22, .033], [.14, .034], [.07, .035], [0, .036]], 26, flat=True)
    a = np.arctan2(V[:, 2], V[:, 0])
    V[:, [0, 2]] *= np.interp(a % TAU, np.arange(n + 1) * TAU / n, np.append(np.linalg.norm(edge, axis=1), np.linalg.norm(edge[0])))[:, None] / .37
    m.put(dense((V, T), .06), stone('#cfc6ae', seed=3, moss=.14), 'stone', crease=60)
    cliff(m, edge, .26, 5, size=.17, lip=.016, hang=.035)
    tufts(m, [(.31, .0, .10), (-.27, .0, .16), (-.12, .0, -.29), (.22, .0, -.22)], 1, .075, 6)
    flower(m, (-.28, .01, .10), .028, .06, '#ffc2d6', seed=2)
    return m


def sky_islet(name):
    m = Model(name, reach=.2, ground=False)
    edge = wavy(48, .76, 9, .09, .9)
    lawn(m, edge, 9, 6)
    cliff(m, edge, .78, 9, size=.29, lip=.035, hang=.085, crags=6, light=1.4)
    rng = np.random.default_rng(3)
    # A bent pine, a stone, some grass: somebody could live there.
    b = fade('#a87a5e', '#6f4c3d')
    m.put(tube([[-.22, -.02, -.05], [-.17, .16, -.05], [-.25, .32, -.02], [-.16, .46, 0]], [.055, .04, .032, .018], 7, 10), b, 'wood', crease=180)
    m.put(tube([[-.22, .26, -.03], [-.36, .32, .03], [-.42, .33, .05]], [.024, .016, .01], 5), b, 'wood', crease=180)
    sprays(m, [(-.14, .50, 0), (-.42, .37, .05), (.0, .40, .06)], [(.21, .095, .19), (.13, .06, .12), (.12, .055, .11)], 90, .15, 'needles', '#1f5a49', '#3f8a5f', '#a6cf78', 4, core_detail=1)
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
    cliff(m, edge, 7.6, k, size=3.3, lip=.20, hang=.55, flat=5.6, round_=3, bottom=False, grass=tone('#9dbd84'), profile=[(0, 1), (.09, .97), (.18, .95), (.31, .90), (.46, .76), (.62, .55), (.80, .28), (1, .02)])
    b = np.arange(128) * TAU / 128
    cliff(m, np.stack([np.cos(b), np.sin(b)], 1) * inner, 6.4, k + 9, size=2.7, lip=.12, hang=.3, inward=True, flat=4.6, bottom=False, grass=tone('#9dbd84'), profile=[(0, 1), (.2, .95), (.5, .75), (1, .02)])
    for bit in m.bits[since:]:
        bit['V'] = bit['V'] + [0, y, 0]
    # Flagstones from the lane to each lot, worn like those of the first island, and old stones with moss at the corners of the lots.
    warm = [tone(c) for c in ('#cfc6b2', '#c2b9a6', '#d8cfbd', '#b8b2a4')]
    for i in range(spots):
        t = np.radians(15 + i * step)
        d, e = np.array([np.cos(t), 0, np.sin(t)]), np.array([-np.sin(t), 0, np.cos(t)])
        for j, r in enumerate(np.arange(lane + .95, radius - 2.35, .52)):
            lay(m, boulder(rng, 12, 3), d * r + e * rng.uniform(-.07, .07) + [0, y + .012, 0], (.80 * rng.uniform(.88, 1.12), .13, .50 * rng.uniform(.92, 1.08)), (0, PI / 2 - t + rng.uniform(-.14, .14), 0), warm[(i + j) % 4], .12, whole=True, alone=True, top=1e3, ao=0)
        for u in (-1, 1):
            for v in (-1, 1):
                p, q = d * (radius + v * 2.72) + e * u * 2.72, rng.uniform(.34, .48)
                lay(m, boulder(rng, 11, 3), p + [0, y + q * .04, 0], (q * 1.15, q * .80, q), (rng.uniform(-.15, .15), rng.uniform(0, TAU), rng.uniform(-.15, .15)), warm[(i + u + v) % 4] * .92, .5, whole=True, alone=True, top=1e3, ao=0)
                b, q = rng.uniform(0, TAU), q * rng.uniform(.4, .6)
                lay(m, boulder(rng, 11, 2), p + [np.cos(b) * .34, y + q * .04, np.sin(b) * .34], (q * 1.15, q * .72, q), (0, b, 0), warm[(i + u - v) % 4] * .86, .4, whole=True, alone=True, top=1e3, ao=0)
    return m


def ascension(name, heart, body, tip, glow):
    """Tall quartz points on a floating rock. Inside, the light is caught in veins."""
    m = Model(name, reach=.25, ground=False, edge=.35)
    heart, body, tip = tone(heart), tone(body), tone(tip)
    rng = np.random.default_rng(6)
    # The rock it grows on: boulders like those of every cliff, packed in rows that get narrower.
    up, down = tone('#b4aed2'), tone('#7470a2')
    for r, (y, many, size) in enumerate(((-.13, 9, .46), (-.36, 8, .44), (-.60, 6, .38), (-.82, 4, .30), (-1.0, 1, .30))):
        wide = (.60, .50, .34, .17, 0)[r]
        for i in range(many):
            b = i * TAU / many + r * .5 + rng.uniform(-.12, .12); s = size * rng.uniform(.85, 1.15)
            tint = mix(up, down, r / 4) * rng.uniform(.88, 1.12)
            lay(m, boulder(rng, 11, 3), (np.sin(b) * wide, y + rng.uniform(-.03, .03), np.cos(b) * wide), (s * 1.15, s * rng.uniform(.7, .95), s), (rng.uniform(-.2, .2), b, rng.uniform(-.2, .2)), tint, 0, whole=True, top=.12)
    lay(m, boulder(rng, 11, 3), (0, -.16, 0), (1.15, .44, 1.1), (0, 0, 0), up, 0, whole=True, top=.05)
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
    'ambiente/home_islet-v5': home_islet,
    'ambiente/home_islet_stone-v5': islet_stone,
    'ambiente/sky_islet-v4': sky_islet,
    'ambiente/island_ring_2-v5': lambda n: land_ring(n, 2),
    'ambiente/island_ring_3-v5': lambda n: land_ring(n, 3),
    'ambiente/ascension_crystal-v3': lambda n: ascension(n, '#3f9ad0', '#8fdcf5', '#eefcff', '#39b7f0'),
    'ambiente/ascension_crystal_rose-v2': lambda n: ascension(n, '#d95f88', '#ffb3c8', '#fff3f6', '#ff7fa6'),
}

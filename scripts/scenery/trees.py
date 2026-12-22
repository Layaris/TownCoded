"""The trees of the island: ambiente/pine, round_tree, maple_autumn, snow_pine, snow_rowan, the sakura and the great tree of the square."""
from kit import *

BARK, BARK_DARK = '#b98667', '#7d5444'


def bark(c=BARK, dark=BARK_DARK, seed=0):
    """Long furrows along the trunk."""
    c, dark = tone(c), tone(dark)
    def paint(P, N):
        a = np.arctan2(N[:, 0], N[:, 2])
        size = np.ptp(P[:, 1]) + 1e-9
        g = noise(np.stack([np.cos(a) * 2.2, P[:, 1] / size * 2.2, np.sin(a) * 2.2], 1) + seed, 2.1)
        h = smooth(0, .8, (P[:, 1] - P[:, 1].min()) / size)
        return mix(np.broadcast_to(dark, P.shape), np.broadcast_to(c, P.shape), np.clip(g * .85 + h * .28, 0, 1))
    return paint


def furrowed(shape, seed=0, deep=.10):
    """Presses the furrows in, stronger near the ground."""
    V, T = shape
    _, _, N, _ = facing(V, T, 180)
    from kit import weld as w
    V, T = w(V, T)
    c = np.zeros_like(V)
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for i in range(3):
        np.add.at(c, T[:, i], f)
    n = unit(c)
    a = np.arctan2(n[:, 0], n[:, 2])
    size = np.ptp(V, 0).max()
    g = noise(np.stack([np.cos(a) * 2.2, V[:, 1] / size * 2.2, np.sin(a) * 2.2], 1) + seed, 2.1) - .5
    return V + n * (g * deep)[:, None], T


def roots(model, radius, count, seed, paint, reach=1.9, thick=.42, material='wood'):
    rng = np.random.default_rng(seed)
    for i in range(count):
        a = TAU * (i + rng.uniform(-.25, .25)) / count
        d = np.array([np.sin(a), 0, np.cos(a)])
        bend = np.array([np.cos(a), 0, -np.sin(a)]) * rng.uniform(-.35, .35)
        l = radius * reach * rng.uniform(.8, 1.15)
        model.put(tube([d * radius * .25 + [0, radius * 1.25, 0], d * radius * .85 + [0, radius * .42, 0], d * l * .8 + bend * l * .4 + [0, radius * .10, 0], d * l * 1.15 + bend * l + [0, -radius * .12, 0]],
                       [radius * thick, radius * thick * .95, radius * thick * .6, radius * .06], 6, 7), paint, material, crease=180, ao=.6)


def leafy(name, dark, mid, light, shape='leaf', spots=None, count=1800, size=.155, seed=3, berries=None, snow=False, trunk=BARK, trunk_dark=BARK_DARK, core_glow=None, droop=.25):
    """A broad crown in clouds on a bent trunk with three arms."""
    m = Model(name, fold=(.50, .52, .46), reach=.26)
    b = bark(trunk, trunk_dark, seed)
    m.put(furrowed(tube([[0, -.03, 0], [.02, .22, 0], [-.05, .52, .02], [.02, .86, .0], [.06, 1.2, -.02]], [.20, .135, .112, .10, .06], 10, 13), seed, .035), b, 'wood', crease=180, ao=.6)
    roots(m, .15, 5, seed, b)
    for p, r in [(([-.04, .55, .02], [-.26, .80, .10], [-.40, 1.02, .12]), (.07, .052, .03)), (([.02, .78, 0], [.27, .95, -.05], [.42, 1.12, -.10]), (.065, .05, .03)), (([.0, .70, .02], [.10, .92, .26], [.12, 1.08, .36]), (.055, .04, .025)), (([.02, .85, 0], [-.06, 1.10, -.22], [-.10, 1.25, -.30]), (.05, .04, .025))]:
        m.put(tube(p, r, 6, 7), b, 'wood', crease=180)
    puffs = [((.04, 1.60, .0), (.50, .36, .47)), ((-.42, 1.17, .14), (.37, .27, .36)), ((.44, 1.24, -.10), (.38, .29, .37)), ((.12, 1.16, .40), (.38, .26, .33)), ((-.08, 1.30, -.40), (.40, .29, .33)), ((-.30, 1.52, -.10), (.34, .27, .33)), ((.32, 1.55, .20), (.31, .24, .31))]
    c, r = zip(*puffs)
    foliage(m, c, r, count, size, dark, mid, light, seed, spots=spots, shape=shape, droop=droop, core_detail=1)
    rng = np.random.default_rng(seed)
    if berries:
        for i in range(26):
            k = rng.integers(len(c)); d = unit(rng.normal(size=3) * [1, .6, 1] + [0, -.15, 0])
            p = np.array(c[k]) + d * r[k] * 1.03
            for j in range(3):
                m.put(ball(.028, 0), fade(berries, '#8e1f22'), 'glaze', crease=180, at=p + rng.normal(size=3) * .028, ao=.4)
    if snow:
        blanket(m, c, r, seed)
    return m


def blanket(m, centers, radii, seed, amount=.62, thick=.045, detail=2):
    """Snow lying on the upper half of soft balls, with a wavy hem."""
    for i, (c, r) in enumerate(zip(centers, radii)):
        V, T = ico(detail)
        cut = (noise(V * [1, 0, 1] + i * 3.7 + seed, 2.6) - .5) * .5 + .28
        up = V[:, 1] - cut
        r = np.broadcast_to(np.asarray(r, float), 3)
        P = V * r * (1 + smooth(-.05, .3, up)[:, None] * thick / r.mean() * 2.4 + .04)
        keep = (up[T] > -.12).all(1)
        P[:, 1] -= np.where(up < 0, .02, 0)
        m.put((P, T[keep]), fade('#fbfdff', '#c9d9ea', a=.0, b=.55, vary=.03), 'cloth', at=c, crease=180, ao=.8, edge=0)


def conifer(name, tiers, snow=False, seed=5):
    """A fir: skirts of needles one above the other, each with its hanging tips."""
    m = Model(name, fold=(.52, .50, .42), reach=.24)
    b = bark('#ad7c60', '#74503f', seed)
    m.put(furrowed(tube([[0, -.02, 0], [0, .25, 0], [0, .7, 0]], [.16, .115, .09], 9, 7), seed, .03), b, 'wood', crease=180, ao=.6)
    roots(m, .13, 5, seed, b, reach=1.8)
    rng = np.random.default_rng(seed)
    dark, mid, light = tone('#1d4a42'), tone('#34755a'), tone('#86b274')
    n = len(tiers)
    for i, (y, rad, tall) in enumerate(tiers):
        arms = max(7, int(round(9 + rad * 9)))
        k = 4  # points across one bough
        turn = rng.uniform(0, TAU)
        # A bough is a leaf-shaped fan that falls outwards; together they close the skirt.
        lines = []
        cols = arms * 2
        a = turn + np.arange(cols) * TAU / cols
        tip = np.arange(cols) % 2 == 0
        long = np.where(tip, rng.uniform(.93, 1.10, cols), .74)
        drop = np.where(tip, rng.uniform(.9, 1.12, cols), .72)
        t = np.array([0, .16, .42, .70, 1.0])
        R = rad * long[:, None] * (t[None] ** .92) + .012
        # Steep at the trunk, almost level at the tips.
        Y = y + tall * (1 - t[None]) ** 1.55 - drop[:, None] * tall * .10 * t[None] ** 3
        # The middle of a bough is higher than its sides.
        Y += np.where(tip, .045, -.035)[:, None] * rad * np.sin(t * PI * .85)[None]
        V = np.stack([np.sin(a)[:, None] * R, Y, np.cos(a)[:, None] * R], -1).reshape(-1, 3)
        T = grid_faces(cols, len(t), True)
        f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        if f[:, 1].sum() < 0:
            T = T[:, ::-1]
        level = i / (n - 1)
        out = np.tile(t, cols)
        lift = np.repeat(tip, len(t)) * 1.0
        def green(P, N, out=out, lift=lift, level=level):
            # Points were not joined: the order is the one of the grid.
            q = np.clip(out ** 1.6 * .66 + lift * .20 + level * .10 - .08, 0, 1)
            C = mix(mix(np.broadcast_to(dark, (len(q), 3)), np.broadcast_to(mid, (len(q), 3)), smooth(0, .55, q)), np.broadcast_to(light, (len(q), 3)), smooth(.55, 1.05, q))
            return C
        raw(m, V, T, green(V, None), 'leaf', ao=.75)
        # Below, a dark lining closes it.
        W = V * [.93, 1, .93] - [0, .05 * tall + .012, 0]
        raw(m, W, T[:, ::-1], np.broadcast_to(dark * .72, W.shape), 'leaf', ao=.3)
        # Loose tufts on the edge and on the back of the boughs.
        tufts = int(24 + rad * 90)
        j = rng.integers(cols, size=tufts); s = rng.uniform(.75 if snow else .30, 1.0, tufts) ** .7
        ang = a[j] + rng.uniform(-.5, .5, tufts) * TAU / cols
        rr = rad * s * np.where(tip[j], 1.0, .84)
        yy = y + tall * (1 - s) ** 1.55 - tall * .08 * s ** 3 + .010
        base = np.stack([np.sin(ang) * rr, yy, np.cos(ang) * rr], 1)
        d = unit(np.stack([np.sin(ang), np.full(tufts, -.75) + s * .45, np.cos(ang)], 1) + rng.normal(size=(tufts, 3)) * .16)
        side = unit(np.cross(d, [0, 1, 0])); up = unit(np.cross(side, d))
        L = rng.uniform(.08, .14, (tufts, 1)) * (.7 + rad * .5)
        V2 = np.stack([base - side * L * .34 + up * .004, base + d * L + up * L * .10, base + side * L * .34 + up * .004, base - d * L * .4 + up * L * .16], 1).reshape(-1, 3)
        T2 = (np.array([[3, 0, 1], [3, 1, 2]])[None] + (np.arange(tufts) * 4)[:, None, None]).reshape(-1, 3)
        f = np.cross(V2[T2[:, 1]] - V2[T2[:, 0]], V2[T2[:, 2]] - V2[T2[:, 0]])
        if f[:, 1].sum() < 0:
            T2 = T2[:, ::-1]
        q = np.clip(s ** 3 * .62 + level * .12 + rng.uniform(-.2, .16, tufts), 0, 1)
        C2 = np.repeat(mix(np.broadcast_to(mid, (tufts, 3)), np.broadcast_to(light, (tufts, 3)), q), 4, 0) * np.tile([.9, 1.14, .9, .86], tufts)[:, None]
        N2 = np.repeat(unit(np.stack([np.sin(ang), np.full(tufts, 1.1), np.cos(ang)], 1)), 4, 0)
        m.bits.append(dict(V=V2, T=T2, N=N2, C=C2, material='leaf', glow=None, ao=.4))
        if snow:
            tips = np.repeat(tip, len(t))
            keep = (out[T] <= .71).all(1) | (tips[T].sum(1) >= 1) & (out[T].min(1) >= .4)
            # A soft quilt over the boughs: it stops before the tips and hangs a little over them.
            to = np.where(tips, np.minimum(out, .90), np.minimum(out, .74))
            S = np.stack([V[:, 0] * to / np.maximum(out, 1e-6), np.interp(to, t, np.zeros(5)) + V[:, 1], V[:, 2] * to / np.maximum(out, 1e-6)], 1)
            S[:, 1] += np.where(out > .95, .012, .052 * (.7 + rad * .5)) + np.where(tips, 0, .03) * (out > .1)
            raw(m, S, T[keep], mix(np.broadcast_to(tone('#fafdff'), S.shape), np.broadcast_to(tone('#bcd0e6'), S.shape), smooth(.55, 1.0, out)), 'cloth', ao=.6)
    if not snow:
        m.put(tube([[0, tiers[-1][0] + tiers[-1][2] * .7, 0], [.01, tiers[-1][0] + tiers[-1][2] * 1.18, 0]], [.03, .006], 5), light, 'leaf')
    return m


def raw(m, V, T, C, material, ao=1.0):
    """A sheet whose points already have their colours, soft all over."""
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    N = np.zeros_like(V)
    for i in range(3):
        np.add.at(N, T[:, i], f)
    m.bits.append(dict(V=V, T=T, N=unit(N), C=np.array(C, float), material=material, glow=None, ao=ao))


FIR = [(.30, .78, .52), (.63, .67, .50), (.95, .56, .48), (1.25, .45, .46), (1.52, .33, .44), (1.77, .21, .42)]


def sakura(name, seed=11):
    """The cherry of the plots and of the woods: `leaf` lights up at dusk, `bark` never does."""
    m = Model(name, fold=(.30, .46, .34), reach=.24)
    m.materials['bark'] = dict(rough=.8, metal=0)
    b = bark('#a87682', '#6f4a5c', seed)
    m.put(furrowed(tube([[0, -.03, 0], [-.05, .28, .02], [.05, .62, 0], [.0, .98, -.02], [-.04, 1.3, 0]], [.21, .145, .12, .095, .05], 10, 13), seed, .035), b, 'bark', crease=180, ao=.6)
    roots(m, .155, 5, seed, b, material='bark')
    for p, r in [(([.03, .58, 0], [-.30, .88, .08], [-.62, 1.06, .10]), (.085, .06, .03)), (([.04, .66, 0], [.36, .90, -.06], [.70, 1.10, -.08]), (.085, .06, .03)), (([.02, .75, .02], [.12, 1.0, .34], [.16, 1.15, .52]), (.065, .045, .025)), (([.0, .85, 0], [-.12, 1.12, -.30], [-.16, 1.28, -.48]), (.06, .045, .025))]:
        m.put(tube(p, r, 7, 8), b, 'bark', crease=180)
    puffs = [((-.02, 1.60, 0), (.56, .34, .50)), ((-.62, 1.22, .10), (.42, .27, .39)), ((.68, 1.27, -.08), (.44, .28, .40)), ((.16, 1.24, .52), (.44, .26, .36)), ((-.18, 1.36, -.48), (.46, .28, .36)), ((-.40, 1.50, .12), (.36, .25, .36)), ((.40, 1.54, .16), (.36, .25, .34)), ((-.34, 1.12, .44), (.28, .18, .25)), ((.50, 1.18, -.44), (.29, .19, .26))]
    c, r = zip(*puffs)
    foliage(m, c, r, 2100, .105, '#b4567c', '#f09cb7', '#ffe6e8', seed, spots=[('#fff4f0', .14), ('#e67ba0', .10)], tilt=.8, droop=.1)
    V, T, N, d = leaves(c, r, 190, .13, seed + 5, shape='flower', shell=(1.0, 1.07), tilt=.5)
    C = np.where(d['middle'][:, None], tone('#d9567f'), mix(np.broadcast_to(tone('#ffc4d2'), V.shape), np.broadcast_to(tone('#fff4f2'), V.shape), d['chance']))
    m.bits.append(dict(V=V, T=T, N=N, C=C, material='leaf', glow=None, ao=.3))
    return m


def plaza(name, seed=21, season='spring'):
    """The great tree of the square, one file for each crown (spring flowers, leaves that the game dyes, snow): see PlazaTree.tsx."""
    m = Model(name, fold=(.42, .52, .44), reach=.20)
    for k in ('plaza-crown', 'plaza-blossom', 'plaza-frost'):
        m.materials[k] = dict(rough=.9, metal=0)
    rng = np.random.default_rng(seed)
    b = bark('#bd8a72', '#7a5349', seed)
    trunk = [[.05, -.1, 0], [-.10, .7, .05], [.16, 1.6, .0], [.02, 2.5, -.12], [.18, 3.4, -.05], [.1, 4.4, 0]]
    m.put(furrowed(dense(tube(trunk, [1.02, .66, .56, .50, .36, .20], 22, 34), .5), seed, .24), b, 'wood', crease=180)
    for i in range(9):
        a = TAU * (i + rng.uniform(-.25, .25)) / 9
        d, e = np.array([np.sin(a), 0, np.cos(a)]), np.array([np.cos(a), 0, -np.sin(a)]) * rng.uniform(-.5, .5)
        l = rng.uniform(1.35, 2.0)
        m.put(tube([d * .30 + [0, .95, 0], d * .72 + [0, .46, 0], d * (l * .72) + e * .5 + [0, .16, 0], d * l + e * 1.1 + [0, -.10, 0]], [.30, .27, .17, .04], 8, 11), b, 'wood', crease=180)
    arms = [([-.0, 1.7, 0], [-1.1, 2.5, .3], [-2.3, 2.95, .5], [-3.3, 3.5, .5]), ([.1, 1.9, 0], [1.3, 2.7, -.1], [2.5, 3.2, -.3], [3.6, 3.75, -.2]), ([.1, 2.3, .1], [.5, 3.0, 1.1], [.9, 3.5, 2.1], [1.0, 3.9, 2.8]),
            ([0, 2.5, -.1], [-.5, 3.2, -1.1], [-.9, 3.8, -2.0], [-1.1, 4.2, -2.8]), ([.1, 3.0, 0], [-.8, 3.9, .5], [-1.6, 4.7, .9], [-1.9, 5.3, 1.1]), ([.1, 3.2, 0], [1.0, 4.1, -.5], [1.7, 4.9, -1.0], [2.0, 5.5, -1.2]), ([.1, 4.0, 0], [.15, 4.9, .1], [.1, 5.9, 0])]
    for k, p in enumerate(arms):
        m.put(furrowed(tube(p, np.linspace(.36 if k < 4 else .26, .08, len(p)), 12, 18), seed + k, .13), b, 'wood', crease=180)
        q = np.array(p)
        for s in (-1, 1):  # smaller boughs
            i = len(p) // 2
            d = unit(q[i] - q[i - 1]); side = unit(np.cross(d, [0, 1, 0])) * s
            m.put(tube([q[i], q[i] + d * .45 + side * .5 + [0, .3, 0], q[i] + d * .8 + side * 1.0 + [0, .75, 0]], [.13, .09, .04], 6, 7), b, 'wood', crease=180)
    # The kerb of old stones, the moss inside it, and the sacred rope with its paper.
    m.put(place(lathe([[2.02, -.12], [1.9, .04], [1.2, .09], [0, .10]], 34, 9)), stone('#7f9a55', seed=4, vary=.22), 'leaf', crease=180)
    for i in range(24):
        a = TAU * i / 24 + rng.uniform(-.03, .03); s = rng.uniform(.9, 1.12)
        m.put(rock((.30 * s, .17 * s, .22), seed + i, 1, cuts=6), stone('#c2beb0', moss=.30, seed=i), 'stone', at=(np.sin(a) * 2.12, .03, np.cos(a) * 2.12), turn=(0, np.degrees(a), 0))
    k = np.arange(29) * TAU / 28
    hang = lambda a: np.stack([np.sin(a) * .70 + .02, 1.18 - .07 * np.abs(np.sin(a * 2.5)), np.cos(a) * .69], -1)
    for turn in (0, PI):
        w = k * 14 + turn
        m.put(tube(hang(k) + np.stack([np.sin(k) * np.cos(w), np.sin(w), np.cos(k) * np.cos(w)], -1) * .045, .055, 6, 85), fade('#f0d9a4', '#c9a566'), 'cloth', crease=180)
    for i in range(5):
        a = TAU * (i + .5) / 5
        p = hang(np.array(a)) + [np.sin(a) * .08, -.04, np.cos(a) * .08]
        zig = [[-.05, 0], [.05, 0], [.05, -.10], [.12, -.10], [.12, -.22], [.04, -.22], [.04, -.34], [-.05, -.34], [-.05, -.16], [.02, -.16], [.02, -.07], [-.05, -.07]]
        m.put(plate(zig, .012), '#fffaf0', 'cloth', at=p, turn=(0, np.degrees(a), 0))
    puffs = [((-3.35, 3.75, .5), (1.45, .80, 1.25)), ((3.65, 4.0, -.2), (1.45, .82, 1.25)), ((1.0, 4.15, 2.75), (1.55, .82, 1.15)), ((-1.1, 4.45, -2.85), (1.6, .85, 1.2)), ((-2.0, 5.5, 1.1), (1.55, .92, 1.35)), ((2.1, 5.7, -1.2), (1.6, .95, 1.4)),
             ((.1, 6.55, .0), (1.9, 1.15, 1.75)), ((-1.0, 4.9, 2.2), (1.15, .68, 1.0)), ((2.3, 4.75, 1.6), (1.25, .72, 1.05)), ((-2.7, 4.65, -1.3), (1.3, .75, 1.1)), ((1.4, 4.7, -2.7), (1.3, .72, 1.05)), ((-4.0, 3.2, 1.3), (.75, .42, .65)), ((4.35, 3.4, .7), (.72, .42, .65))]
    c, r = zip(*puffs)
    # Leaves of summer and autumn: painted in pink, the game dyes them.
    if season == 'leaves':
        foliage(m, c, r, 6000, .33, '#b75f83', '#ee9fb8', '#ffe4e6', seed, material='plaza-crown', shape='oval', core_detail=2, spots=[('#fff3ee', .15)], tilt=.65, skip_below=-.97)
    # Spring: a cloud of small flowers, and in front of it those that one can count.
    if season == 'spring':
        foliage(m, c, r, 5000, .30, '#c9688e', '#f4a3bd', '#ffe3e8', seed + 3, material='plaza-blossom', shape='petal5', core_detail=2, spots=[('#fff6f3', .2), ('#e8799f', .1)], tilt=.8, skip_below=-.97)
        V, T, N, d = leaves(c, r, 1050, .33, seed + 5, shape='cherry', shell=(1.01, 1.10), tilt=.6, skip_below=-.9)
        heart = d['middle'][:, None]
        C = np.where(heart, tone('#d2466f'), mix(np.broadcast_to(tone('#ffc3d2'), V.shape), np.broadcast_to(tone('#fffaf7'), V.shape), d['chance']))
        m.bits.append(dict(V=V, T=T, N=N, C=C, material='plaza-blossom', glow=None, ao=.3))
    # Winter: silver leaves under the snow.
    if season == 'winter':
        foliage(m, c, r, 3200, .34, '#5d7d84', '#8fb0b2', '#dfeef2', seed + 8, material='plaza-frost', shape='oval', core_detail=2, tilt=.6, skip_below=-.97)
        since = m.count
        blanket(m, c, r, seed, thick=.16, detail=3)
        for bit in m.bits[since:]:
            bit['material'] = 'plaza-frost'
    return m


MODELS = {
    'ambiente/pine-v3': lambda n: conifer(n, FIR),
    'ambiente/snow_pine-v3': lambda n: conifer(n, FIR, snow=True),
    'ambiente/round_tree-v3': lambda n: leafy(n, '#2f6234', '#639a3f', '#bcd769', seed=3),
    'ambiente/maple_autumn-v3': lambda n: leafy(n, '#9c2c1c', '#e0661f', '#ffc04d', shape='maple', spots=[('#f7a531', .22), ('#c23a22', .18)], count=640, size=.26, seed=3),
    'ambiente/snow_rowan-v2': lambda n: leafy(n, '#1f4a40', '#3d7a5e', '#8dbb92', seed=3, count=900, berries='#e0403a', snow=True),
    'catalogo/sakura_tree-v2': sakura,
    'ambiente/plaza_sakura-v3': plaza,
    'ambiente/plaza_leaves': lambda n: plaza(n, season='leaves'),
    'ambiente/plaza_winter': lambda n: plaza(n, season='winter'),
}

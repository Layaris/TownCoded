"""
The vegetables of the garden, only for the pictures of the album, the kitchen and the harvest: nothing here enters the game as a model,
so they can be as rich as they like. How to take the pictures: README.
"""
from bits import *


def body(fn, around=48, along=60):
    """A closed skin: fn(angle, t) -> points, t from one end to the other."""
    a, t = np.meshgrid(np.linspace(0, TAU, around + 1), np.linspace(0, 1, along), indexing='ij')
    P = np.stack(np.broadcast_arrays(*fn(a, t)), -1).astype(float)
    V, T = weld(P.reshape(-1, 3), grid_faces(around + 1, along))
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    if (np.cross(a, b) * c).sum() < 0:
        T = T[:, ::-1]
    return V, T


def ramp(t, *stops):
    """A colour along t: pairs of place and colour."""
    x = [s[0] for s in stops]
    c = np.array([tone(s[1]) for s in stops])
    return np.stack([np.interp(t, x, c[:, i]) for i in range(3)], -1)


def keyed(V, c):
    """Colours known point by point: `put` splits and reorders the points, so they are found again by where they are."""
    at = {tuple(k): i for i, k in enumerate(np.round(V, 5) + 0.0)}
    return lambda P, N: c[[at[tuple(k)] for k in np.round(P, 5) + 0.0]]


def blade(m, base, tip, wide, colour, dark, seed=0, curl=.2, ruffle=.06, waves=5, vein='#dfeeb4', lobes=0, fold=.35, face=None):
    """A big living leaf: a pale rib, veins, a wavy rim."""
    base, tip = np.asarray(base, float), np.asarray(tip, float)
    d = tip - base
    l = np.linalg.norm(d); d = d / l
    side = unit(np.cross(d, [0, 0, 1] if face is None else face) + 1e-6)
    up = np.cross(side, d)
    ph = seed * 1.7
    def fn(u, v):
        s = u * 2 - 1
        w = wide * np.sin(PI * np.clip(v * .93 + .05, 0, 1)) ** .65
        if lobes:
            w = w * (.72 + .28 * np.abs(np.sin(v * PI * lobes)))
        x = s * w
        z = fold * np.abs(s) ** 1.4 * w - curl * l * v ** 2 + ruffle * wide * np.sin(v * waves * TAU + ph + np.sign(s)) * np.abs(s) ** 2 + .035 * wide * np.cos((v * 9 - np.abs(s) * 2.2) * TAU / 2)
        return tuple(base[i] + d[i] * l * v + side[i] * x + up[i] * z for i in range(3))
    V, T = sheet(fn, 33, 36, .006)
    u, v = np.meshgrid(np.linspace(0, 1, 33), np.linspace(0, 1, 36), indexing='ij')
    s, v = np.tile(np.abs(u * 2 - 1).ravel(), 2), np.tile(v.ravel(), 2)
    rib = np.clip(smooth(.10, .03, s - .06 * (1 - v)) + smooth(.12, .02, np.abs((v * 9 - s * 2.2) % 1 - .5)) * .45 * (1 - s), 0, 1)
    c = mix(mix(np.broadcast_to(tone(dark), V.shape), np.broadcast_to(tone(colour), V.shape), np.clip(.35 + .5 * v + .25 * (noise(V, 9 / wide * .1) - .5), 0, 1)), np.broadcast_to(tone(vein), V.shape), rib * .8)
    m.put((V, T), keyed(V, c), 'foil', crease=180, edge=0, ao=.5)


def start(name):
    m = Model(name)
    m.materials['foil'] = dict(rough=.45, metal=0)
    return m


def daikon(name):
    m = start(name)
    def root(at, turn, s, seed, bend=.10):
        since = m.count
        r = lambda t: np.interp(t, [0, .03, .10, .30, .60, .80, .92, 1], [.02, .16, .225, .245, .215, .145, .065, .004])
        fn = lambda a, t: (np.sin(a) * r(t) * (1 + .010 * np.sin(t * 46 + a)) + bend * t ** 2, .5 - 1.35 * t, np.cos(a) * r(t) * (1 + .010 * np.sin(t * 46 + a)))
        def skin(P, N):
            t = np.clip((.5 - P[:, 1]) / 1.35, 0, 1)
            c = ramp(t, (0, '#a9c76a'), (.10, '#c9dc92'), (.26, '#f4f3dc'), (.6, '#fffdf4'), (1, '#efe3c8'))
            rings = smooth(.80, 1, np.sin(P[:, 1] * 62 + 3 * noise(P, 6))) * smooth(.45, .7, noise(P * [1, 3, 1], 7))
            return c * (1 - .10 * rings - .05 * noise(P, 18))[:, None]
        m.put(body(fn, 56, 90), skin, 'satin', crease=180, edge=0)
        rng = np.random.default_rng(seed)
        for i in range(26):  # fine hairs in two rows, as on the real one
            t = .25 + .72 * i / 26
            q = (PI / 2 if i % 2 else -PI / 2) + rng.uniform(-.25, .25)
            p = np.array([np.sin(q) * r(t) + bend * t ** 2, .5 - 1.35 * t, np.cos(q) * r(t)]); d = np.array([np.sin(q), -.55, np.cos(q)])
            m.put(tube([p, p + d * .03, p + d * .055 + [0, -.03, 0]], [.0045, .003, .001], 4, 5), '#e6d8b8', 'satin', ao=0)
        tail = np.array([bend, -.85, 0]); m.put(tube([tail + [-.01, .02, 0], tail + [.02, -.08, 0], tail + [-.01, -.17, 0]], [.008, .005, .001], 6, 8), '#efe3c8', 'satin')
        for i in range(13):  # leaves: a stalk with leaflets that grow towards the tip
            q = i * 2.4; lean = .10 + .30 * (i / 13)
            top = np.array([np.sin(q) * lean * 1.5, .62 + .45 * (1 - .45 * i / 13), np.cos(q) * lean])
            p0 = np.array([np.sin(q) * .05, .49, np.cos(q) * .05]); line = np.array([p0, p0 + [np.sin(q) * .05, .16, np.cos(q) * .05], top * [.8, .92, .8], top + [np.sin(q) * .10, .02, np.cos(q) * .08]])
            m.put(tube(line, [.026, .020, .012, .005], 8, 14, squash=.7), fade('#a6cf62', '#e3efb6', 1, .48, .70), 'satin', crease=180)
            pts = spline(line, 14)
            for j in range(4, 13, 2):
                for k in (-1, 1):
                    side = unit(np.cross(pts[j] - pts[j - 1], [0, 0, 1])); w = .05 + .012 * j
                    blade(m, pts[j], pts[j] + side * k * w * 1.25 + [0, w * .55, .02], w * .42, ('#6fb04a', '#82bf57')[i % 2], '#2f6e35', i + j, .10, .12, 3, '#cfe6a0', 2)
            blade(m, pts[-2], pts[-1] + (pts[-1] - pts[-4]) * .8, .105, '#7cbb52', '#2f6e35', i, .15, .12, 4, '#d6eaa8', 3)
        m.group(at=at, turn=turn, size=s, since=since)
    root((.20, .02, -.20), (0, 40, -20), .88, 4, .06); root((-.12, 0, .10), (0, 0, 14), 1, 2)
    return m


def cabbage(name):
    m = start(name)
    # A Chinese cabbage: long leaves, wide white ribs, crinkled green tops that open outwards.
    m.put(body(lambda a, t: (np.sin(a) * .25 * np.sin(PI * np.clip(t * .93 + .05, 0, 1)) ** .5, -.62 + 1.22 * t, np.cos(a) * .25 * np.sin(PI * np.clip(t * .93 + .05, 0, 1)) ** .5), 40, 30), '#eef0c0', 'satin', crease=180)
    n = 13
    for i in range(n):
        k = i / (n - 1)  # inside to outside
        q = i * 2.39996 + .35
        R, H, W = .12 + .22 * k, 1.36 - .16 * k, .95 + .15 * k
        def fn(u, v, q=q, R=R, H=H, W=W, k=k, i=i):
            s = u * 2 - 1
            half = W * np.interp(v, [0, .15, .5, .8, .93, 1], [.55, .62, .82, 1.0, .85, .45])
            a = q + s * half
            r = R * np.interp(v, [0, .12, .4, .7, .88, 1], [.55, .92, 1.10, 1.02, 1.0, 1.0]) + (.0 + .16 * k ** 2) * smooth(.60, 1.0, v) ** 1.5
            crinkle = smooth(.40, .75, v + np.abs(s) * .25)
            r = r + crinkle * (.0055 * np.sin(v * 44 + i) * np.cos(s * 13 + i * 2) + (.006 + .03 * smooth(.75, 1, v)) * np.abs(s) ** 3 * np.sin(v * 26 + i)) + .007 * s + .010 * np.cos(np.clip(s * 4, -PI, PI)) * (1 - crinkle)
            y = -.70 + H * v - .07 * np.abs(s) ** 2.5 * v + .020 * np.sin(s * 14 + i) * smooth(.8, 1, v) + .05 * k * (1 - v)
            return np.sin(a) * r, y, np.cos(a) * r
        V, T = sheet(fn, 45, 56, .008)
        u, v = np.meshgrid(np.linspace(0, 1, 45), np.linspace(0, 1, 56), indexing='ij')
        s, v = np.tile(np.abs(u * 2 - 1).ravel(), 2), np.tile(v.ravel(), 2)
        rib = smooth(.0, .10, .62 * (1 - v) ** .9 + .05 - s)
        veins = smooth(.16, .02, np.abs((v * 11 - s * 4.5) % 1 - .5)) * smooth(.9, .3, s)
        green = ramp(np.clip(v * .9 + s * .30 + .05 * (noise(V, 9) - .5), 0, 1.2), (.25, '#e4ebae'), (.55, '#a9ce62'), (.85, ('#6fae45', '#7cb94e')[i % 2]), (1.15, '#4b9038'))
        green = mix(green, np.broadcast_to(tone('#f1f3bd'), V.shape), (1 - k) * .75)
        c = mix(mix(green, np.broadcast_to(tone('#e9f2bd'), V.shape), veins * .55), ramp(v, (0, '#fffdf0'), (.5, '#fbfbe4'), (1, '#e6f0b8')), rib)
        c = c * (1 - .05 * rib * (np.sin(s * 90) > .4))[:, None]
        a, b, d = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
        m.put((V, T), keyed(V, c), 'foil', crease=180, edge=0, ao=.8)
    m.put(body(lambda a, t: (np.sin(a) * .15 * (1 - t ** 4), -.665 - .05 * t, np.cos(a) * .15 * (1 - t ** 4)), 30, 8), '#efe6c4', 'satin', crease=60)
    m.group(turn=(8, 0, -8), since=0)
    return m


def tomato_one(m, at, r, turn, seed, ripe=1.0):
    since = m.count
    lobes = 5 + seed % 2
    def fn(a, t):
        p = PI * t
        k = 1 + .035 * np.cos(a * lobes + seed) * np.sin(p) ** .6 * (.4 + .6 * (t < .5))
        x = np.sin(p) ** .90 * k
        return np.sin(a) * x, .86 * np.cos(p) - .20 * np.exp(-(x / .24) ** 2) * (t < .5) + .05 * np.exp(-(x / .15) ** 2) * (t > .5), np.cos(a) * x
    def skin(P, N):
        top = smooth(.35, .95, P[:, 1] + .22 * np.exp(-(np.hypot(P[:, 0], P[:, 2]) / .4) ** 2))
        c = mix(ramp(P[:, 1], (-.9, '#c9201c'), (.0, '#e8352a'), (.7, '#f0513a')), np.broadcast_to(tone('#e8a03c'), P.shape), top * (.18 + .5 * (1 - ripe)))
        streak = smooth(.6, .9, noise(np.stack([np.arctan2(P[:, 0], P[:, 2]) * 3, P[:, 1] * .4, P[:, 0] * 0], 1), 5)) * smooth(.1, .8, P[:, 1])
        c = mix(c, np.broadcast_to(tone('#f4b45a'), P.shape), streak * .25)
        return mix(c, np.broadcast_to(tone('#ffd98a'), P.shape), smooth(.79, .84, noise(P, 34)) * .30)
    m.put(body(fn, 72, 48), skin, 'glaze', crease=180, edge=0, ao=.8)
    for i in range(5):  # sepals that curl back
        q = i * TAU / 5 + seed
        o = np.array([np.sin(q), 0, np.cos(q)])
        side = np.array([o[2], 0, -o[0]])
        f = lambda u, v, o=o, side=side: tuple(o[j] * .60 * v + side[j] * (u - .5) * .20 * np.sin(PI * np.clip(v * .8 + .2, 0, 1)) + [0, 1, 0][j] * (.70 + .13 * np.sin(v * 2.6) - .05 * v + .20 * smooth(.6, 1, v) + .05 * np.abs(u - .5)) for j in range(3))
        m.put(sheet(f, 9, 16, .022), fade('#7fb54a', '#3f7a35', 1, .6, .95), 'foil', crease=180)
    m.put(tube([[0, .66, 0], [.01, .84, 0], [.05, 1.02, .02]], [.075, .050, .055], 10, 8), '#5f9a40', 'satin', crease=180)
    m.group(at=at, turn=turn, size=r, since=since)


def tomato(name):
    m = start(name)
    tomato_one(m, (-.34, -.02, .02), .44, (14, 0, 12), 1); tomato_one(m, (.34, .06, -.26), .39, (4, 0, -16), 2, .75); tomato_one(m, (.24, -.13, .30), .335, (24, 20, -6), 3)
    m.put(tube([[-.62, .56, -.20], [-.30, .53, -.02], [.05, .58, -.10], [.38, .54, -.22], [.66, .64, -.30]], [.024, .026, .026, .024, .014], 10, 26), '#5f9a40', 'satin', crease=180)
    for a, b in (([-.25, .41, .07], [-.18, .55, -.05]), ([.42, .44, -.24], [.36, .54, -.22]), ([.27, .17, .40], [.10, .58, -.12])):
        a, b = np.array(a), np.array(b); m.put(tube([a, (a + b) / 2 + [.02, .02, .04], b], [.018, .015, .018], 8, 10), '#6ba347', 'satin', crease=180)
    for i, (b, t) in enumerate((([-.55, .55, -.16], [-.82, .74, .02]), ([-.45, .55, -.1], [-.62, .84, -.18]), ([-.40, .54, -.1], [-.30, .80, .04]), ([.60, .62, -.28], [.86, .74, -.12]), ([.55, .60, -.26], [.62, .86, -.30]))):
        blade(m, b, t, .095, '#6aa844', '#2f6a35', i, .25, .10, 4, '#b9da85', 3)
    return m


def cucumber_skin(P, N, a, t):
    stripe = smooth(.35, .95, np.cos(a * 9 + .6 * np.sin(t * 9))) * smooth(.30, .75, t + .15 * np.cos(a * 9))
    c = ramp(t, (0, '#2f6a34'), (.5, '#3d8340'), (.85, '#5fa04a'), (1, '#a6c964'))
    return mix(c, np.broadcast_to(tone('#b7d673'), P.shape), stripe * .55) * (.92 + .16 * noise(P, 26))[:, None]


def cucumber(name):
    m = start(name)
    def whole(at, turn, s, seed, bend):
        since = m.count
        L = 1.7
        r = lambda t: np.interp(t, [0, .015, .05, .14, .5, .88, .96, .99, 1], [.03, .06, .115, .155, .175, .165, .12, .06, .004])
        mid = lambda t: bend * np.sin(PI * t)
        a, t = np.meshgrid(np.linspace(0, TAU, 73), np.linspace(0, 1, 110), indexing='ij')
        k = 1 + .022 * np.cos(a * 9)
        P = np.stack([(t - .5) * L, np.sin(a) * r(t) * k + mid(t), np.cos(a) * r(t) * k], -1).reshape(-1, 3)
        T = grid_faces(73, 110)
        f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); g = P[T].mean(1); g[:, 1] -= mid(g[:, 0] / L + .5)
        if (f * g).sum() < 0: T = T[:, ::-1]
        V, T = weld(P, T)
        def skin(P, N):
            tt = np.clip(P[:, 0] / L + .5, 0, 1)
            return cucumber_skin(P, N, np.arctan2(P[:, 1] - mid(tt), P[:, 2]), tt)
        m.put((V, T), skin, 'glaze', crease=180, edge=0)
        rng = np.random.default_rng(seed)
        for i in range(110):  # warts with a tiny white spine
            q = (rng.integers(0, 9) + .5) * TAU / 9 + rng.uniform(-.1, .1); tt = rng.uniform(.06, .95); rr = r(tt) * .985
            n = np.array([0, np.sin(q), np.cos(q)]); p = np.array([(tt - .5) * L, mid(tt), 0]) + n * rr
            m.put(ball((.014, .014, .014), 1), '#5b9a4a', 'glaze', at=p, crease=180, ao=0); m.put(tube([p + n * .008, p + n * .026], [.0036, .0012], 4, 2), '#eaf3cf', 'satin', ao=0)
        m.put(tube([[-L / 2 + .02, mid(.01), 0], [-L / 2 - .08, .02, .01], [-L / 2 - .17, .07, .03]], [.040, .026, .034], 10, 10), '#6fa24a', 'satin', crease=180)
        end = np.array([L / 2, mid(1), 0])
        blossom(m, end + [.012, 0, 0], (1, .15, .3), .12, '#ffd84a', '#f0a52a', '#e88a1c', cup=.5, seed=seed, material='foil')
        m.group(at=at, turn=turn, size=s, since=since)
    whole((.02, .10, -.10), (0, 8, 10), 1, 1, .13)
    for i, (x, y, z, tx, ty) in enumerate(((-.42, -.24, .30, -62, -16), (-.10, -.27, .42, -66, 6), (.22, -.24, .36, -52, 24))):  # slices
        since = m.count
        R = .175
        m.put(lathe([[0, -.022], [R * .97, -.022], [R, -.012], [R, .012], [R * .97, .022]], 54, flat=True), '#3d8340', 'glaze', crease=50)
        def face(P, N):
            rr, a = np.hypot(P[:, 0], P[:, 1]) / R, np.arctan2(P[:, 0], P[:, 1])
            c = ramp(rr, (0, '#eef6cc'), (.30, '#d6ebaa'), (.55, '#e6f3c2'), (.80, '#cde59a'), (.93, '#8fc05c'), (1, '#4f9443'))
            return mix(c, np.broadcast_to(tone('#f8fbe6'), P.shape), smooth(.94, 1, np.abs(np.cos(a * 1.5))) * smooth(.62, .3, rr) * .8)
        a = np.linspace(0, TAU, 55); rr = np.linspace(0, 1, 16)
        V = np.stack([np.outer(np.sin(a), rr) * R * .965, np.outer(np.cos(a), rr) * R * .965, np.full((55, 16), .0245)], -1).reshape(-1, 3); T = grid_faces(55, 16)
        f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        if f[:, 2].sum() < 0: T = T[:, ::-1]
        b = m.count - 1
        m.bits[b]['V'] = m.bits[b]['V'][:, [0, 2, 1]] * [1, -1, 1]; m.bits[b]['N'] = m.bits[b]['N'][:, [0, 2, 1]] * [1, -1, 1]
        m.put(weld(V, T), face, 'glaze', crease=180, edge=0, ao=.2)
        for j in range(18):
            q = j * TAU / 18 + .12 * np.sin(j * 5); d = R * (.44 + .07 * (j % 2))
            m.put(ball((.0065, .016, .004), 1), '#fffbe0', 'glaze', at=(np.sin(q) * d, np.cos(q) * d, .0255), turn=(0, 0, -np.degrees(q)), crease=180, ao=0)
        m.group(at=(x, y, z), turn=(tx + 25, ty, 0), since=since)
    blade(m, [-.62, .02, -.12], [-1.02, .36, .06], .24, '#69a845', '#2f6a35', 3, .15, .10, 5, '#c5e08e', 3)
    m.put(tube([[-.80, -.04, -.05], [-.98, .02, .06], [-1.05, -.10, .12], [-.96, -.17, .10], [-.93, -.09, .10], [-1.0, -.06, .12]], [.010, .008, .007, .006, .005, .003], 7, 40), '#7fb552', 'satin', crease=180)
    return m


def eggplant(name):
    m = start(name)
    def one(at, turn, s, seed, bend):
        since = m.count
        r = lambda t: np.interp(t, [0, .02, .08, .22, .42, .64, .82, .93, .98, 1], [.02, .09, .150, .190, .245, .315, .325, .255, .145, .004])
        mid = lambda t: bend * np.sin(t * PI * .9)
        t0 = np.linspace(0, 1, 200); soft = spline(np.column_stack([t0[::4], r(t0[::4])]), 200); rs = lambda t: np.interp(t, soft[:, 0], np.maximum(soft[:, 1], .003))
        fn = lambda a, t: (np.sin(a) * rs(t) + mid(t), .72 - 1.42 * t, np.cos(a) * rs(t))
        def skin(P, N):
            t = np.clip((.72 - P[:, 1]) / 1.42, 0, 1)
            c = ramp(t, (0, '#8a4a94'), (.14, '#6b2f86'), (.45, '#4b1f6d'), (1, '#341552'))
            c = mix(c, np.broadcast_to(tone('#a35ab8'), P.shape), np.clip(N[:, 0] * -.35 + N[:, 1] * .35, 0, 1) * .5)
            return mix(c, np.broadcast_to(tone('#8f56a8'), P.shape), smooth(.62, .8, noise(P * [3, .35, 3], 7)) * .22)
        m.put(body(fn, 64, 90), skin, 'shell', crease=180, edge=0)
        for i in range(6):  # the cap: pointed sepals lying on the shoulder
            q0 = i * TAU / 6 + seed
            def f(u, v, q0=q0, i=i):
                q = q0 + (u - .5) * 1.25 * (1 - v ** 1.6 * .97)
                t = .012 + (.22 + .05 * (i % 2)) * v
                rr = rs(t) + .014 + .035 * smooth(.75, 1, v) + .012 * np.cos((u - .5) * PI)
                return np.sin(q) * rr + mid(t), .725 - 1.42 * t, np.cos(q) * rr
            m.put(sheet(f, 13, 18, .016), lambda P, N: mix(fade('#86b551', '#4f8440', 1, .40, .74)(P, N), np.broadcast_to(tone('#6b3f7a'), P.shape), smooth(.50, .38, P[:, 1]) * .5), 'foil', crease=180)
            q = q0; m.put(tube([[np.sin(q) * .165 + mid(.1), .56, np.cos(q) * .165], [np.sin(q) * .195 + mid(.1), .575, np.cos(q) * .195]], [.008, .001], 5, 2), '#d9e3a8', 'satin', ao=0)
        m.put(tube([[mid(0), .70, 0], [-.01, .84, .01], [-.07, .97, .02]], [.075, .050, .062], 12, 12), fade('#7aa84a', '#5a8a3f', 1, .7, .97), 'satin', crease=180); m.put(ball((.056, .018, .056), 2), '#c9d29a', 'matte', at=(-.075, .985, .021), turn=(0, 0, 28), crease=180)
        m.group(at=at, turn=turn, size=s, since=since)
    m.materials['shell'] = dict(rough=.12, metal=0)
    one((.30, -.02, -.22), (0, 30, -30), .86, 2, .05); one((-.16, 0, .12), (4, 0, 22), 1, 1, .08)
    # A flower of the plant, violet with a yellow heart.
    blossom(m, (.46, -.44, .34), (.1, .5, 1), .16, '#c9a2ea', '#8a56c0', '#ffd23f', cup=.25, seed=3, material='foil')
    return m


def sweet_potato(name):
    m = start(name)
    def tuber(seed, L, R, cut=None):
        r = lambda t: R * np.interp(t, [0, .03, .12, .30, .52, .75, .90, .97, 1], [.05, .20, .52, .88, 1, .82, .45, .18, .04])
        t0 = np.linspace(0, 1, 24); soft = spline(np.column_stack([t0, r(t0)]), 200); rs = lambda t: np.interp(t, soft[:, 0], np.maximum(soft[:, 1], .004))
        end = 1 if cut is None else cut
        def fn(a, t):
            t = t * end
            w = 1 + .05 * np.sin(a * 3 + t * 7 + seed) + .025 * np.sin(a * 5 - t * 13)
            return (t - .5) * L, np.sin(a) * rs(t) * w + .05 * np.sin(t * 5 + seed), np.cos(a) * rs(t) * w
        def skin(P, N):
            c = mix(np.broadcast_to(tone('#8c2f4c'), P.shape), np.broadcast_to(tone('#c2566a'), P.shape), smooth(.25, .75, noise(P * [.5, 1, 1], 6)))
            c = mix(c, np.broadcast_to(tone('#e0958f'), P.shape), smooth(.70, .80, noise(P * [.6, 2, 2], 16)) * .45)
            return mix(c, np.broadcast_to(tone('#6b2038'), P.shape), smooth(.80, .95, np.sin(P[:, 0] * 34 + 5 * noise(P, 5))) * smooth(.5, .7, noise(P * 1.7, 5)) * .55)
        m.put(body(fn, 60, 90), skin, 'satin', crease=180, edge=0)
        rng = np.random.default_rng(seed)
        for i in range(12):
            t = rng.uniform(.1, .9) * end; q = rng.uniform(-.4, 2.6); n = np.array([0, np.sin(q), np.cos(q)]); p = np.array([(t - .5) * L, .05 * np.sin(t * 5 + seed), 0]) + n * rs(t) * .98
            m.put(tube([p, p + n * .03 + [.01, 0, 0], p + n * .045 + [.05 * rng.choice([-1, 1]), -.01, 0]], [.0050, .003, .001], 4, 6), '#a8556a', 'satin', ao=0)
        for e, d in ((0, -1), (1, 1)):
            if e and cut: continue
            p = np.array([(e - .5) * L, .05 * np.sin(e * 5 + seed), 0]); m.put(tube([p - [d * .04, 0, 0], p + [d * .08, .01, .01], p + [d * .17, .05 * d, .03]], [.022, .012, .002], 7, 9), '#9a3f58', 'satin', crease=180)
        if cut:  # golden inside
            a = np.linspace(0, TAU, 61); q = np.linspace(0, 1, 14)
            w = 1 + .05 * np.sin(a * 3 + cut * 7 + seed) + .025 * np.sin(a * 5 - cut * 13)
            V = np.stack([np.outer(np.ones(61), (cut - .5) * L + .018 * (1 - q ** 4)), np.outer(np.sin(a) * w, q) * rs(cut) + .05 * np.sin(cut * 5 + seed), np.outer(np.cos(a) * w, q) * rs(cut)], -1).reshape(-1, 3); T = grid_faces(61, 14)
            f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
            if f[:, 0].sum() < 0: T = T[:, ::-1]
            def flesh(P, N):
                d = np.hypot(P[:, 1] - .05 * np.sin(cut * 5 + seed), P[:, 2]) / rs(cut)
                c = ramp(d, (0, '#ffe27a'), (.6, '#ffcf4a'), (.86, '#f6b93a'), (.93, '#e8a05a'), (1, '#a8405a'))
                g = np.arctan2(P[:, 1], P[:, 2])
                return mix(c, np.broadcast_to(tone('#fff3b8'), P.shape), smooth(.55, .8, noise(np.stack([np.cos(g) * 2, np.sin(g) * 2, d], 1), 5)) * smooth(.9, .4, d) * .6)
            m.put(weld(V, T), flesh, 'satin', crease=180, edge=0, ao=.2)
    since = m.count
    tuber(1, 1.65, .30); m.group(at=(.05, .16, -.22), turn=(0, 14, 10), since=since)
    since = m.count
    tuber(4, 1.35, .27, .58); m.group(at=(-.32, -.18, .32), turn=(0, -52, -4), since=since)
    since = m.count
    tuber(4, 1.35, .27, .60); m.group(at=(.52, -.20, .30), turn=(0, -122, 0), since=since)
    for i, (b, t) in enumerate((([.62, .36, -.30], [.98, .66, -.12]), ([.64, .36, -.32], [.66, .80, -.34]), ([.60, .36, -.30], [.36, .70, -.16]))):
        blade(m, b, t, .15, '#73ad4c', '#336c38', i, .18, .05, 2, '#e4c0c8')
    return m


def corn(name):
    m = start(name)
    R = lambda t: .215 * np.interp(t, [0, .06, .2, .55, .8, .93, 1], [.78, .95, 1.0, .97, .80, .50, .16])
    m.put(body(lambda a, t: (np.sin(a) * R(t) * .92, -.62 + 1.32 * t, np.cos(a) * R(t) * .92), 40, 40), '#e8bd52', 'satin', crease=180)
    rng = np.random.default_rng(5)
    n, rows = 16, 34
    for i in range(n):
        for j in range(rows):
            t = (j + .5 + .06 * np.sin(i * 3)) / rows
            a = i * TAU / n + .02 * np.sin(j * .7)
            r = R(t); k = r / .215
            c = ('#ffcf3a', '#ffdb5c', '#f9bf2c', '#ffe48a')[int(rng.choice(4, p=[.42, .30, .20, .08]))]
            h = 1.32 / rows
            o = (np.sin(a) * r, -.62 + 1.32 * t, np.cos(a) * r)
            slope = np.degrees(np.arctan2(R(min(t + .03, 1)) - R(max(t - .03, 0)), 1.32 * .06))
            # A kernel is a fat tooth with a dimple.
            V, T = ico(2)
            V = np.sign(V) * np.abs(V) ** .72 * [.0445 * k + .001, h * .535, .046]
            V[:, 2] -= .012 * np.exp(-((V[:, 0] / .016) ** 2 + (V[:, 1] / .009) ** 2)) * (V[:, 2] > 0)
            m.put((V, T), fade(c, '#eda527', 2, -.03, .02), 'glaze', at=o, turn=(slope, np.degrees(a), 0), crease=180, ao=.45, edge=0)
    # Husk peeled back: ribbed leaves, some long; silk on the top.
    for i in range(9):
        q = i * TAU / 9 + .3
        back = np.cos(q) < .25
        open_ = .20 + .16 * (i % 3) if back else .52 + .10 * (i % 2)
        H = (1.12 + .16 * (i % 3)) if back else .80 - .12 * (i % 2)
        def f(u, v, q=q, open_=open_, H=H, i=i):
            s = u * 2 - 1
            w = .60 * np.sin(PI * np.clip(v * .72 + .25, 0, 1)) ** .8
            a = q + s * w * (1 - .35 * v)
            r = .16 + .10 * smooth(0, .25, v) + open_ * v ** 2.1 + .010 * np.cos(s * 26) + .02 * np.sin(v * 9 + i) * np.abs(s)
            return np.sin(a) * r, -.76 + H * v - .30 * open_ * v ** 4, np.cos(a) * r
        V, T = sheet(f, 41, 34, .008)
        u, v = np.meshgrid(np.linspace(0, 1, 41), np.linspace(0, 1, 34), indexing='ij'); s, v = np.tile((u * 2 - 1).ravel(), 2), np.tile(v.ravel(), 2)
        c = ramp(v, (0, '#dfe9a8'), (.3, '#a9cc66'), (.75, '#6aa345'), (1, '#a9a04e')) * (.90 + .14 * np.cos(s * 52))[:, None]
        m.put((V, T), keyed(V, c), 'foil', crease=180, edge=0, ao=1)
    m.put(tube([[0, -.72, 0], [.01, -.86, .01], [.05, -.98, .02]], [.10, .062, .068], 14, 10), fade('#9cc05c', '#6f9a42', 1, -1, -.7), 'satin', crease=180)
    for i in range(70):
        q = rng.uniform(0, TAU); s = rng.uniform(.4, 1)
        p = np.array([np.sin(q) * .03, .66, np.cos(q) * .03]); d = np.array([np.sin(q) * .14 * s, 0, np.cos(q) * .14 * s])
        m.put(tube([p, p + d * .35 + [0, .09, 0], p + d + [.03, .14 + .05 * s, 0], p + d * 1.8 + [.05 * np.sin(i), .10, 0]], [.0048, .0042, .0034, .0012], 4, 12), ('#e8c25a', '#c9803a', '#a8562e')[i % 3], 'satin', ao=.4)
    m.group(turn=(-4, 0, -12), since=0)
    return m


def strawberry(name):
    m = start(name)
    m.materials['berry'] = dict(rough=.20, metal=.15)
    def one(at, turn, s, seed):
        since = m.count
        r = lambda t: np.interp(t, [0, .02, .07, .18, .34, .58, .80, .93, .985, 1], [.02, .16, .34, .475, .515, .430, .265, .130, .045, .003])
        t0 = np.linspace(0, 1, 30); soft = spline(np.column_stack([t0, r(t0)]), 240); rs = lambda t: np.interp(t, soft[:, 0], np.maximum(soft[:, 1], .003))
        Y = lambda t: .50 - 1.12 * t
        seeds = []
        for j in range(13):
            t = .10 + .82 * (j / 12) ** .93
            k = max(3, int(round(rs(t) * TAU / .185)))
            seeds += [(i * TAU / k + (j % 2) * PI / k, t) for i in range(k)]
        S = np.array([[np.sin(a) * rs(t), Y(t), np.cos(a) * rs(t)] for a, t in seeds])
        V, T = body(lambda a, t: (np.sin(a) * rs(t), Y(t), np.cos(a) * rs(t)), 150, 130)
        d = np.sqrt(((V[:, None] - S[None]) ** 2).sum(-1)).min(1)
        out = unit(V * [1, .55, 1]); V = V - out * (.030 * np.exp(-(d / .034) ** 2))[:, None] + out * (.010 * smooth(.05, .09, d))[:, None]
        near = keyed(V, d)
        def skin(P, N):
            t, d = np.clip((.5 - P[:, 1]) / 1.12, 0, 1), near(P, N)
            c = ramp(t, (0, '#fff0b0'), (.18, '#ffd858'), (.55, '#f7b62c'), (1, '#e08a1c'))
            return mix(c, np.broadcast_to(tone('#e0831f'), P.shape), np.exp(-(d / .030) ** 2) * .6)
        m.put((V, T), skin, 'berry', crease=180, edge=0, ao=.25, glow='#4a2c04')
        for (a, t), p in zip(seeds, S):
            n = unit(np.array([np.sin(a), .45 - t, np.cos(a)]))
            m.put(ball((.0135, .024, .010), 1), '#fff2c0', 'glaze', at=p - n * .016, turn=(-np.degrees(np.arcsin(n[1])), np.degrees(a), 0), crease=180, ao=.3, glow='#4a3208')
        for i in range(11):
            q = i * TAU / 11 + seed; long = .46 + .10 * (i % 2)
            b = np.array([np.sin(q) * .05, .505, np.cos(q) * .05]); e = np.array([np.sin(q) * long, .47 + .05 * (i % 3), np.cos(q) * long])
            blade(m, b, e, .105, '#79b84d', '#34743a', i, .30 if i % 2 else .12, .10, 2, '#cfe79c', 0, .3, (0, -1, 0) if False else None)
        m.put(tube([[0, .49, 0], [.02, .66, 0], [.10, .80, .02]], [.045, .034, .038], 10, 10), '#86b854', 'satin', crease=180)
        m.group(at=at, turn=turn, size=s, since=since)
    one((.42, -.10, -.28), (0, 40, -26), .66, 3); one((-.12, 0, .10), (12, 0, 10), 1, 1)
    blossom(m, (-.62, -.34, .30), (-.2, .4, 1), .17, '#ffffff', '#fbe9b0', '#ffc93a', cup=.2, seed=5, material='foil')
    return m


O = 'ortaggi/'
MODELS = {O + f.__name__: f for f in (daikon, cabbage, tomato, cucumber, eggplant, sweet_potato, corn, strawberry)}

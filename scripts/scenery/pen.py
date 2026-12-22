"""The pen of the familiars, next to the home: bamboo tied with cord on a small lawn. 1.38 by 1.12, .43 high."""
import numpy as np

from kit import *

X, Z = .625, .50
CORD = '#4a3a39'


def cane(m, a, b, r, seed, joints=5):
    """A cane of bamboo from a to b, with its joints."""
    a, b = np.array(a, float), np.array(b, float)
    t, w = [0], [r * .97]
    for k in (np.arange(joints) + .5) / joints:
        t += [k - .012, k, k + .012]
        w += [r * .95, r * 1.16, r * .95]
    p = a + (b - a) * np.array(t + [1])[:, None]
    along = int(np.argmax(np.abs(b - a)))
    lo, hi = sorted((a[along], b[along]))
    m.put(tube(p, np.array(w + [r * .97]), 7, len(p)), fade('#d8cc7c', '#a9b061' if seed % 2 else '#b9a552', along, lo, hi, vary=.14), 'satin', crease=50)
    for e, d in ((a, a - b), (b, b - a)):  # the hollow of the cut
        d = d / np.linalg.norm(d)
        m.put(ball((r * .62,) * 3, 0), '#6e5a34', 'matte', at=e + d * -r * .42, crease=180)


def tie(m, at, turn, r):
    for i in (-1, 0, 1):
        m.put(ring(r, .0055, 9, 3), CORD, 'cloth', at=np.array(at) + np.array([0, i * .009, 0]), turn=turn, crease=180)


def tuft(m, x, z, rng, n=7, tall=.07):
    for i in range(n):
        a, h = rng.uniform(0, 2 * np.pi), tall * rng.uniform(.6, 1.1)
        d = np.array([np.cos(a), 0, np.sin(a)])
        p = np.array([x, .034, z]) + d * .012
        m.put(tube([p, p + d * .010 + [0, h * .6, 0], p + d * .034 + [0, h, 0]], [.0065, .0050, .0008], 3, 3, caps=False), fade('#a9d566', '#4f8a3a', 1, .03, .03 + tall), 'matte', crease=180, edge=0)


def pen(name):
    m = Model(name)
    rng = np.random.default_rng(5)
    # The lawn: a soft mat of moss and grass on a rim of earth.
    s = np.linspace(0, 2 * np.pi, 64, endpoint=False)
    c, q = np.cos(s), np.sin(s)
    edge = np.stack([np.sign(c) * np.abs(c) ** .28 * .672, np.sign(q) * np.abs(q) ** .28 * .546], 1)
    edge *= (1 + .014 * np.sin(s * 9) + .008 * np.sin(s * 17))[:, None]
    rows, heights = (0, .4, .75, .92, .985, 1.0, .985), (.041, .040, .039, .037, .030, .014, 0)
    V = np.concatenate([np.stack([edge[:, 0] * k, np.full(64, y), edge[:, 1] * k], 1) for k, y in zip(rows, heights)])
    T = np.array([t for i in range(6) for j in range(64) for t in ((i * 64 + j, (i + 1) * 64 + (j + 1) % 64, (i + 1) * 64 + j), (i * 64 + j, i * 64 + (j + 1) % 64, (i + 1) * 64 + (j + 1) % 64))])
    V[:, 1] += (noise(V, 9) - .5) * .008 * (V[:, 1] > .02)

    def lawn(P, N):
        g = mix(np.broadcast_to(tone('#6fae48'), P.shape), np.broadcast_to(tone('#a8d468'), P.shape), smooth(.3, .7, noise(P, 7) * .6 + noise(P, 30) * .4))
        path = smooth(.40, .25, np.hypot(P[:, 0] * .8, P[:, 2])) * smooth(.45, .62, noise(P + 3, 8))  # where they walk most
        g = mix(g, np.broadcast_to(tone('#cbb878'), P.shape), path * .55)
        return mix(np.broadcast_to(tone('#7a5539'), P.shape), g, smooth(.012, .026, P[:, 1]))
    m.put(dense((V, T), .11), lawn, 'stone', crease=80, edge=.4)
    # Posts, with a stone at the foot of each and a knot at each rail.
    posts = [(-X, -Z), (0, -Z), (X, -Z), (-X, Z), (0, Z), (X, Z), (-X, 0), (X, 0)]
    for i, (x, z) in enumerate(posts):
        h = .425 if x and z else .405
        cane(m, (x, .0, z), (x, h, z), .029, i, 3)
        for k in range(3):
            a = i + k * 2.1
            m.put(rock((.034, .022, .030), i * 3 + k, 1), stone(('#aeb0ac', '#bdb6aa', '#9ea6a8')[k], moss=.4), 'stone', at=(x + np.cos(a) * .040, .040, z + np.sin(a) * .036), turn=(0, i * 50 + k * 90, 0), crease=35)
        tuft(m, x + .05 * (-1 if x > 0 else 1), z + .04 * (-1 if z > 0 else 1), rng)
    for j, y in enumerate((.17, .335)):
        for s in (-1, 1):
            cane(m, (-X - .05, y + .004 * s, s * (Z + .030)), (X + .05, y, s * (Z + .030)), .019, j + (s > 0), 7)
            cane(m, (s * (X + .028), y + .026, -Z - .05), (s * (X + .028), y + .026, Z + .05), .019, j + (s < 0), 6)
        for x, z in posts:
            if z:
                tie(m, (x, y, z + np.sign(z) * .012), (62, 0, 35), .046)
            if x:
                tie(m, (x + np.sign(x) * .012, y + .026, z), (62, 90, 35), .046)
    # Thin canes between the rails, crossed like in the fences of the temples.
    for s in (-1, 1):
        for i in range(8):
            x = -.547 + i * .156 + (.0 if i < 4 else .002)
            for d in (-1, 1):
                p = np.array([[x - d * .055, .10, s * (Z + .006 + .008 * d)], [x + d * .055, .375, s * (Z + .006 + .008 * d)]])
                m.put(tube(p, .0085, 5, 2), fade('#d3c878', '#a8a558', 1, .1, .37, vary=.12), 'satin', crease=60)
        for i in range(6):
            z = -.40 + i * .160
            for d in (-1, 1):
                p = np.array([[s * (X + .006 + .008 * d), .11, z - d * .055], [s * (X + .006 + .008 * d), .395, z + d * .055]])
                m.put(tube(p, .0085, 5, 2), fade('#d3c878', '#a8a558', 1, .1, .37, vary=.12), 'satin', crease=60)
    # In the corners: a bowl of water, a straw bed, a ball of thread; a little lantern of paper on a post.
    m.put(lathe([[0, 0], [.050, 0], [.066, .012], [.070, .034], [.062, .036], [.055, .018], [0, .014]], 20), fade('#6f8fa8', '#46617c', 1, .04, .08), 'satin', at=(-.49, .036, -.365), crease=50)
    m.put(lathe([[0, .001], [.058, .001], [.058, 0]], 20), '#a6e2ee', 'satin', at=(-.49, .064, -.365), crease=180)
    for i, (r, y) in enumerate(((.105, .046), (.110, .066), (.098, .084))):
        m.put(ring(r, .017, 20, 6), fade(('#d9bb6c', '#e6cc82', '#cfae5e')[i], '#a98742', 1, y - .02, y + .02, vary=.2), 'cloth', at=(.455, y, -.335), crease=180)
    m.put(lathe([[.10, 0], [.07, .010], [0, .012]], 20), plain('#c74a4e', vary=.05), 'cloth', at=(.455, .052, -.335), crease=180)
    m.put(ball((.034,) * 3, 2), lambda P, N: mix(np.broadcast_to(tone('#e8557a'), P.shape), np.broadcast_to(tone('#ffe0ea'), P.shape), smooth(.2, .7, np.sin(P[:, 1] * 260 + P[:, 0] * 120))), 'cloth', at=(.50, .070, .385), crease=180)
    for x, z in ((-.52, .40), (-.45, .43), (.30, .44), (-.20, -.43)):
        m.put(tube([(x, .035, z), (x + .006, .085, z)], .004, 5, 2), '#5d9a44', 'matte', crease=180, edge=0)
        for k in range(5):
            a = k * 2 * np.pi / 5
            m.put(ball((.012, .005, .012), 0), '#fff4fb' if x < 0 else '#ffc7dc', 'matte', at=(x + .006 + np.cos(a) * .014, .088, z + np.sin(a) * .014), crease=180, ao=.3)
        m.put(ball((.008, .007, .008), 0), '#ffc94a', 'matte', at=(x + .006, .092, z), crease=180)
    return m


MODELS = {'ambiente/familiar_pen-v2': pen}

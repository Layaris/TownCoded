"""The grave of a familiar: carved stone, its colour on the roof, incense and flowers. 1.13 by .88, 1.38 high."""
import numpy as np

from kit import *
from land import tufts

DYE = '#9fb4c7'  # takes the colour of the familiar: see `accentMaterials`


def slab(m, w, h, d, at, colour, seed, moss=.2, r=.022):
    V, T = box(w, h, d, r, 2, (max(2, int(w * 9)), max(1, int(h * 9)), max(2, int(d * 9))))
    V = V * (1 + (noise(V * 5 + seed, 1) - .5)[:, None] * .035)
    m.put((V, T), stone(colour, moss=moss, seed=seed, vary=.2), 'stone', at=at, crease=32)


def tomb(name):
    m = Model(name)
    m.materials[DYE] = dict(rough=.7, metal=0, color=DYE)
    rng = np.random.default_rng(6)
    # Three steps of stone; the first is made of four pieces.
    for i, (x, z, w, d) in enumerate(((-.283, .22, .556, .43), (.283, .22, .556, .43), (-.283, -.22, .556, .43), (.283, -.22, .556, .43))):
        slab(m, w, .16, d, (x, .080 + (i % 2) * .003, z), ('#8d9099', '#959494')[i % 2], i, .34)
    slab(m, .86, .15, .60, (0, .245, -.075), '#a3a6ad', 5, .22)
    slab(m, .66, .06, .43, (0, .345, -.120), '#b3b5ba', 6, .12)
    # The pillar: four sides, a little narrower at the top, with a carved frame and a paw in it.
    s = .275
    V, T = box(2 * s, .83, .33, .020, 2, (6, 10, 4))
    V[:, [0, 2]] *= (1 - .10 * (V[:, 1:2] / .83 + .5))
    m.put((V, T), stone('#c2c3c6', moss=.10, seed=9, vary=.14), 'stone', at=(0, .790, -.125), crease=32)
    front = -.125 + .165 * .955
    for x in (-.178, .178):
        m.put(box(.018, .60, .014, .005), stone('#8f929a'), 'stone', at=(x, .80, front), turn=(-1.2, 0, 0))
    for y in (.50, 1.10):
        m.put(box(.374, .018, .014, .005), stone('#8f929a'), 'stone', at=(0, y, front + (.80 - y) * .02), turn=(-1.2, 0, 0))
    m.put(ball((.062, .052, .012), 2), DYE, DYE, at=(0, .875, front), crease=180)
    for x, y in ((-.080, .925), (-.030, .962), (.030, .962), (.080, .925)):
        m.put(ball((.023, .030, .010), 1), DYE, DYE, at=(x, y, front - .002), crease=180)
    for i, (w, y) in enumerate(((.17, .72), (.11, .67), (.14, .62))):  # lines of a name nobody can read any more
        m.put(box(w, .014, .008, .003), stone('#868992'), 'stone', at=((i - 1) * .012, y, front + .002), turn=(0, 0, (1, -2, 1)[i]))
    # The roof, curved like those of the temples, in the colour of the familiar, with a jewel.
    n = 15
    u = np.linspace(-1, 1, n)
    X, Z = np.meshgrid(u, u)
    e = np.maximum(np.abs(X), np.abs(Z))
    lift = .020 * (np.abs(X) * np.abs(Z)) ** 3
    top = np.stack([X * .335, .115 * (1 - e) ** 1.35 + lift + .045, Z * .235], -1).reshape(-1, 3)
    low = np.stack([X * .325, lift * 1.0 - .002 * (1 - e), Z * .225], -1).reshape(-1, 3)
    q = grid_faces(n, n)
    V = np.concatenate([top, low])
    F = np.cross(top[q[0, 1]] - top[q[0, 0]], top[q[0, 2]] - top[q[0, 0]])[1]
    q = q if F > 0 else q[:, ::-1]
    rim = [i for i in range(n)] + [i * n + n - 1 for i in range(1, n)] + [n * n - 1 - i for i in range(1, n)] + [n * (n - 1) - i * n for i in range(1, n - 1)]
    k = n * n
    wall = [t for a, b in zip(rim, rim[1:] + rim[:1]) for t in ((a, b, k + a), (b, k + b, k + a))]
    a, b, c = V[list(wall[0])]
    if np.dot(np.cross(b - a, c - a), a * [1, 0, 1]) < 0:
        wall = [t[::-1] for t in wall]
    m.put((V, np.concatenate([q, q[:, ::-1] + k, np.array(wall)])), DYE, DYE, at=(0, 1.200, -.125), crease=40)
    m.put(lathe([[0, 0], [.050, 0], [.056, .012], [.034, .022], [.046, .044], [.030, .070], [0, .092]], 14), stone('#c2c3c6', vary=.1), 'stone', at=(0, 1.305, -.125), crease=50)
    # Incense in its bowl of sand, with embers.
    m.put(lathe([[0, 0], [.075, 0], [.070, .014], [.108, .044], [.118, .084], [.106, .088], [.098, .070], [0, .072]], 22), fade('#5e6572', '#3c414c', 1, 0, .09), 'satin', at=(0, .160, .315), crease=50)
    m.put(lathe([[.097, 0], [.05, .006], [0, .008]], 18), '#d9cbb0', 'matte', at=(0, .230, .315), crease=180)
    for x, h, t in ((-.035, .20, 5), (.012, .235, -2), (.045, .17, -8)):
        p = np.array([x, .232, .315])
        d = np.array([-np.sin(np.radians(t)), np.cos(np.radians(t)), 0])
        m.put(tube([p, p + d * h], .0065, 6, 2), '#a9854c', 'matte', crease=60)
        m.put(ball((.0085, .012, .0085), 1), '#ff7a3a', 'matte', at=p + d * h, crease=180)
    # Two vases with chrysanthemums, and rice cakes on a tray of paper.
    for s, dye, dark in ((-1, '#e5484d', '#9c2430'), (1, '#ffd166', '#cf9434')):
        o = np.array([s * .39, .160, .30])
        m.put(lathe([[0, 0], [.046, 0], [.058, .020], [.054, .085], [.036, .125], [.046, .150], [.038, .152], [.030, .125], [0, .12]], 16), fade('#6c7482', '#474c58', 1, 0, .15), 'satin', at=o, crease=50)
        for j, (dx, dz, h, r) in enumerate(((0, .01, .235, .058), (-.045, -.015, .195, .046), (.048, -.010, .200, .044))):
            f = o + [dx, h, dz]
            m.put(tube([o + [0, .13, 0], o + [dx * .5, .13 + (h - .13) * .6, dz * .5], f], .006, 5, 4), '#4f8a3f', 'matte', crease=180, edge=0)
            for ringed, (rad, count, up) in enumerate(((1, 11, .0), (.68, 8, .012), (.36, 5, .020))):
                for i in range(count):
                    a = i * 2 * np.pi / count + ringed * .3
                    V, T = ball((r * .17, r * .11, r * .36 * (.6 + rad * .4)), 0)
                    m.put((V, T), fade(dye, dark, 1, f[1] - .02, f[1] + .02), 'matte', at=f + [np.sin(a) * r * rad * .66, up, np.cos(a) * r * rad * .66], turn=(-18 - ringed * 22, np.degrees(a), 0), crease=180, ao=.4)
            for i in range(2):
                a = rng.uniform(0, 6)
                m.put(ball((.012, .005, .030), 0), '#5f9d48', 'matte', at=o + [dx * .6 + np.sin(a) * .022, .165, np.cos(a) * .024], turn=(-25, np.degrees(a), 0), crease=180)
    tufts(m, [(-.52, .150, -.36), (.54, .150, -.30), (-.545, .02, .40), (.545, .02, .10), (.30, .155, -.40)], 3, .09, 6)
    return m


MODELS = {'ambiente/familiar_tomb-v2': tomb}

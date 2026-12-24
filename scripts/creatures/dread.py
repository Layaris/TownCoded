"""What the monsters of the next dungeons have in common: closed hands, twisted ropes, folded paper, things tied on. No monster in here."""
from beast import *

DOWN = np.array([0., -1, 0])
_eye = Beast.eye


def one_eye(c, *a, **k):
    """An eye on one side only."""
    hit = _eye(c, *a, **k)
    c.parts.pop()
    return hit


def fist(c, hold, along, back, bone, size=1., tag='hand', mirror=False, claw=None):
    """A hand closed around a handle: `hold` the middle of the handle in it, `along` where the handle goes (the side of the thumb), `back` where the back of the hand is."""
    hold, along = np.asarray(hold, float), unit(np.asarray(along, float))
    back = unit(np.asarray(back, float) - along * (np.asarray(back, float) @ along))
    side = np.cross(along, back)
    # Fingers go around from the back, over `side`, to the front.
    at = lambda o, t, r: hold + (along * o + (back * np.cos(t) + side * np.sin(t)) * r) * size
    c.ball(at(-.005, 0, .052), np.array([.056, .056, .056]) * size, bone, .03 * size, tag, mirror=mirror)
    c.chain([at(-.052, 0, .055), at(.052, 0, .055)], [.044 * size, .046 * size], [bone], .03 * size, tag, mirror=mirror)
    for i in range(4):
        o = (i - 1.5) * .036
        c.chain([at(o, .35, .068), at(o * 1.04, 1.35, .072), at(o, 2.35, .066), at(o * .96, 3.1, .052)], [.0255 * size, .0245 * size, .0225 * size, .018 * size], [bone], .008 * size, tag, mirror=mirror)
        if claw:
            a, b = at(o, 3.0, .064), at(o, 3.75, .058)
            c.pipe([a, (a + b) / 2 - back * .012 * size, b], [.015 * size, .011 * size, .001], rgb(claw), bone, 6, 5, rough=.3, mirror=mirror)
    c.chain([at(.052, -.5, .050), at(.078, -1.2, .066), at(.070, -2.1, .066)], [.028 * size, .025 * size, .019 * size], [bone], .010 * size, tag, mirror=mirror)


class OneSide:
    """Makes a helper that works on both sides work on one: open_hand(OneSide(c), ...)."""

    def __init__(self, c):
        self.c = c

    def chain(self, *a, mirror=False, **k):
        self.c.chain(*a, **k)

    def pipe(self, *a, mirror=False, **k):
        return self.c.pipe(*a, **k)


def lathe(c, at, up, profile, color, bone, n=18, front=None, wob=None, **k):
    """Turned on a wheel: `profile` = (radius, height) one after the other, closed if it starts and ends at radius 0. `color` one or one for each ring."""
    at, up = np.asarray(at, float), unit(np.asarray(up, float))
    x = unit(np.cross(up, [.13, .2, 1.] if front is None else front))
    y = np.cross(up, x)
    a = np.linspace(0, 2 * np.pi, n + 1)[:-1]
    R = np.array([at + up * h_ + (np.cos(a)[:, None] * x + np.sin(a)[:, None] * y) * (r * (1 if wob is None else wob(a, i)))[:, None] if wob is not None else at + up * h_ + (np.cos(a)[:, None] * x + np.sin(a)[:, None] * y) * r for i, (r, h_) in enumerate(profile)])
    V, T = grid(R, True)
    col = np.asarray(color, float)
    if col.ndim == 2 and len(col) == len(profile):
        col = np.repeat(col, n, 0)
    elif col.ndim == 3:
        col = col.reshape(-1, 3)
    c.plain(V, T, col, bone, **k)
    return x, y


def cord(c, points, r, color, bone, turns=6., n=40, dark=None, sides=9, lobes=3, mirror=False, skin=None, **k):
    """A rope of three strands twisted together."""
    p = curve(points, n)
    d = unit(np.gradient(p, axis=0))
    up = unit(np.cross(d[0], [.31, .9, .3]))
    a = np.linspace(0, 2 * np.pi, sides + 1)[:-1]
    rr = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(np.atleast_1d(r))), np.atleast_1d(r))
    rows, deep = [], []
    for i in range(n):
        up = unit(up - d[i] * (up @ d[i]))
        s = np.cross(d[i], up)
        w = np.cos(lobes * a - turns * 2 * np.pi * i / n)
        rows.append(p[i] + (np.cos(a)[:, None] * up + np.sin(a)[:, None] * s) * (rr[i] * (1 + .24 * w))[:, None])
        deep.append(w)
    rows = [np.repeat(p[:1], sides, 0), *rows, np.repeat(p[-1:], sides, 0)]
    V, T = grid(np.array(rows), True)
    w = np.concatenate([np.zeros(sides), np.array(deep).ravel(), np.zeros(sides)])
    base = rgb(color) if isinstance(color, str) else color
    col = mix(np.tile(base, (len(V), 1)), base * .42 if dark is None else rgb(dark), smooth(.1, -.95, w))
    c.plain(V, T, col, bone, rough=k.pop('rough', .92), mirror=mirror, skin=skin, **k)
    return p


def shide(c, at, bone, long=.20, wide=.05, face=(0, 0, 1), color='#fbf6ea', lean=0., steps=4, mirror=False):
    """Paper folded in zigzag that hangs from a sacred rope."""
    at, f = np.asarray(at, float), unit(face)
    s = unit(np.cross(DOWN, f))
    h = long / steps
    for i in range(steps):
        off = (wide * .62 * (1 if i % 2 else -1)) * (i > 0) + 0.
        a = at + DOWN * h * i * .92 + s * off + f * (.006 * (i % 2) + lean * i * h)
        b = a + DOWN * h * 1.12 + s * wide * .10 + f * lean * h
        w = s * wide * .5
        V = np.array([a - w, a + w, b + w, b - w, a - w - f * .006, a + w - f * .006, b + w - f * .006, b - w - f * .006])
        T = [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 4, 5], [0, 5, 1], [1, 5, 6], [1, 6, 2], [2, 6, 7], [2, 7, 3], [3, 7, 4], [3, 4, 0]]
        c.plain(V, T, rgb(color) * (.90 if i % 2 else 1.), bone, rough=.95, mirror=mirror)


def blade(c, points, up, wide, thick, color, edge, bone, sharp=1., back=.45, rough=.2, metal=.7, mirror=False, glow=0., rust=None, tip=5., **k):
    """A blade along `points`: `up` where its edge is, `wide` how far (one value or one each)."""
    p = np.asarray(points, float)
    n = len(p)
    up = np.asarray(up, float)
    w = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(np.atleast_1d(wide))), np.atleast_1d(wide)) * (1 - np.linspace(0, 1, n) ** tip * .97)
    rows = []
    for i in range(n):
        d = unit(p[min(i + 1, n - 1)] - p[max(i - 1, 0)])
        u = unit(up - d * (up @ d))
        s = np.cross(d, u)
        t = thick * min(1, w[i] / max(1e-6, w.max()) * 1.6)
        rows.append([p[i] + u * w[i], p[i] + s * t, p[i] - u * w[i] * back, p[i] - s * t])
    rows = [[p[0]] * 4, *rows, [p[-1]] * 4]
    V, T = grid(np.array(rows), True)
    T = facing(V, T, lambda m: m - p[np.argmin(np.linalg.norm(m[:, None] - p[None], axis=2), 1)])
    e = np.tile([1, .25, .0, .25], n + 2) * sharp
    col = mix(np.tile(rgb(color), (len(V), 1)), rgb(edge), e)
    if rust:
        col = mix(col, rgb(rust), smooth(.45, .75, noise(V, 9)) * .8)
    c.plain(V, T, col, bone, rough=rough, metal=metal, glow=e * glow, mirror=mirror, **k)


def horn(c, points, r, bone, base='#4a2a22', tip='#ffe6b0', n=12, sides=9, rings=.05, mirror=False, rough=.34, **k):
    p = curve(points, n)
    t = np.linspace(0, 1, n)
    V, T = tube(p, r * (1 - t ** 1.4 * .97) * (1 + rings * np.sin(np.arange(n) * 2.6)), sides)
    j = np.argmin(np.linalg.norm(V[:, None] - p[None], axis=2), 1)
    c.plain(V, facing(V, T, lambda m: m - p[np.argmin(np.linalg.norm(m[:, None] - p[None], axis=2), 1)]), mix(np.tile(rgb(base), (len(V), 1)), rgb(tip), t[j] ** .8), bone, rough=rough, mirror=mirror, **k)


def chainlinks(c, points, r, wire, color, bone, n=8, rough=.4, metal=.6):
    """Links of iron one in the other."""
    p = curve(points, n + 1)
    a = np.linspace(0, 2 * np.pi, 11)
    for i in range(n):
        d = p[i + 1] - p[i]
        long = np.linalg.norm(d)
        d = d / long
        u = unit(np.cross(d, [.2, 1, .3]))
        if i % 2:
            u = np.cross(d, u)
        m = (p[i] + p[i + 1]) / 2
        c.pipe(m + np.cos(a)[:, None] * d * long * .72 + np.sin(a)[:, None] * u * r, wire, color, bone, 5, rough=rough, metal=metal)


def body_ring(c, y, lift, n, away=(), tilt=(0, 0), at=(0, 0)):
    """Points all around the body at one height, a little off the skin: where a belt or a rope lies."""
    a = np.linspace(0, 2 * np.pi, n + 1)
    d = np.stack([np.sin(a), a * 0, np.cos(a)], 1)
    o = np.tile([at[0], y, at[1]], (n + 1, 1)) + np.stack([a * 0, d[:, 0] * tilt[0] + d[:, 2] * tilt[1], a * 0], 1)
    return c.on_body(o, d, lift, 1.4, away)


def nearest(P, points):
    return np.min(np.linalg.norm(P[:, None] - np.asarray(points)[None], axis=2), 1)


def cracks(P, freq=6., width=.05, seed=0.):
    """1 along thin winding lines."""
    a, b = noise(P + seed, freq) - .5, noise(P * 1.3 + seed + 9, freq * 1.9) - .5
    return smooth(width, .0, np.abs(a + b * .35))


def run(all_, name):
    import sky
    args = [a for a in sys.argv[1:] if a != 'fast']
    for n in args[1:] or all_:
        sky._NETS.clear()
        all_[n](args[0])


def joint(c, name, up, at):
    """One more bone, and its twin on the other side if its name ends in L."""
    import beast
    c.bone(name, up, at)
    if name[-1] == 'L':
        twin = name[:-1] + 'R'
        c.bone(twin, beast.other(up), np.array(at, float) * [-1, 1, 1])
        beast.TWINS[name] = twin


def flat(c, V, bone, color, thick, normal, edge=None, inner=None, **k):
    """A cut-out: the outline `V` (points in order, seen from `normal`) with a middle, as thick as `thick`. For crests and blades."""
    V = np.asarray(V, float)
    o = unit(np.asarray(normal, float))
    m = V.mean(0) if inner is None else np.asarray(inner, float)
    n = len(V)
    P = np.concatenate([V + o * thick * .2, V - o * thick * .2, [m + o * thick], [m - o * thick]])
    T = []
    for i in range(n):
        j = (i + 1) % n
        T += [[2 * n, i, j], [2 * n + 1, n + j, n + i], [i, n + i, n + j], [i, n + j, j]]
    col = np.tile(rgb(color), (len(P), 1))
    if edge is not None:
        col[:2 * n] = rgb(edge)
    c.plain(P, np.array(T), col, bone, **k)


def roll(deg):
    """Turned like the hand of a clock, for `blob`."""
    a = np.radians(deg)
    return np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])

"""
Tools to build homes, rooms and furniture out of real pieces: boards with soft edges and their own grain, roof tiles, straw, paper,
turned wood, pots, stones, leaves, cloth. Everything is numbers: run a script again and it comes out the same.

Axes: +z is the front, +y up, sizes in tiles. A model is one or few meshes with no pictures of its own. Each vertex has a colour (with the
shade of the corners already in it) and a place in the shared picture of the materials (`matter.py`): that is where grain and weave come from.
"""
import json
import os
import struct
import sys
import zlib
from contextlib import contextmanager

import numpy as np
from numba import njit, prange

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mounts'))
from sculpt import right_way  # noqa: E402

# Layers of the shared picture, and how many tiles of the world one repeat covers.
LAYERS = ['plain', 'wood', 'straw', 'tatami', 'plaster', 'cloth', 'stone', 'glaze', 'washi']
SPAN = dict(plain=1, wood=.62, straw=.42, tatami=.34, plaster=.9, cloth=.2, stone=.8, glaze=.5, washi=.6)
UV = 1000  # steps of one repeat in the file

# How light falls on each material: roughness, metal, own light. The game knows some by name: `dye` takes the colour of the owner,
# `roof` gets the snow, `window-N` lights up at dusk (N: which one first).
LOOKS = dict(
    matte=dict(rough=.86), satin=dict(rough=.55), lacquer=dict(rough=.3), glaze=dict(rough=.22), metal=dict(rough=.3, metal=.35), iron=dict(rough=.42, metal=.2),
    roof=dict(rough=.62), thatch=dict(rough=.95), dye=dict(rough=.85), glow=dict(rough=.8, glow='#ff9d42', power=.55), flame=dict(rough=.8, glow='#ffb35c', power=1),
    water=dict(rough=.08, metal=.1), window=dict(rough=.9, glow='#ffb45e', power=1), pane=dict(rough=.9, glow='#fff1d6', power=.16), glass=dict(rough=.06, alpha=.13), day=dict(rough=.95), night=dict(rough=.95), moon=dict(rough=.95), picture=dict(rough=.85))


def rgb(h):
    if not isinstance(h, str):
        return np.asarray(h, float)
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def linear(c):
    c = np.clip(np.asarray(c, float), 0, 1)
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def mix(a, b, t):
    return np.asarray(a, float) + (np.asarray(b, float) - np.asarray(a, float)) * t


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def turn(x=0, y=0, z=0):
    """Degrees around x, then z, then y."""
    a, b, c = np.radians([x, y, z])
    X = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    Y = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    Z = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    return Y @ Z @ X


def aim(d, up=(0, 1, 0)):
    """A turn that takes +y to the direction d."""
    y = unit(d)
    u = np.asarray(up, float)
    if abs(y @ u) > .96:
        u = np.array([0, 0, 1.])
    x = unit(np.cross(u, y)) if abs(y @ np.array([0, 1, 0])) < .96 else np.array([1., 0, 0])
    x = unit(x - y * (x @ y))
    return np.stack([x, y, np.cross(x, y)], 1)


def normals(V, T):
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    n = np.zeros_like(V)
    for i in range(3):
        np.add.at(n, T[:, i], f)
    return unit(n)


class Model:
    def __init__(self, name):
        self.name, self.bits, self.stack = name, [], [(np.eye(3), np.zeros(3))]
        self.rng = np.random.default_rng(zlib.crc32(name.encode()))

    # --- where things go
    @contextmanager
    def at(self, x=0, y=0, z=0, ry=0, rx=0, rz=0, R=None, scale=1):
        A, b = self.stack[-1]
        M = (turn(rx, ry, rz) if R is None else R) * scale
        self.stack.append((A @ M, A @ np.array([x, y, z], float) + b))
        yield self
        self.stack.pop()

    def add(self, V, T, color, tex='plain', look='matte', uv=None, N=None, ao=1.0, vary=0.0, solid=True):
        """`color`: one, or one per vertex. `vary`: how different this piece may be from its sisters. `ao`: how much shade it takes."""
        V, T = np.asarray(V, float), right_way(V, T)
        n = len(V)
        A, b = self.stack[-1]
        N = normals(V, T) if N is None else np.asarray(N, float)
        c = np.broadcast_to(rgb(color), (n, 3)).copy()
        if vary:
            c = c * (1 + self.rng.normal(0, vary)) * (1 + self.rng.normal(0, vary * .22, 3))
        k = np.linalg.det(A) ** (1 / 3)
        uv = np.zeros((n, 2)) if uv is None else np.asarray(uv, float) * k / SPAN[tex]
        self.bits.append(dict(V=V @ A.T + b, T=T, N=unit(N @ A.T), color=c, tex=LAYERS.index(tex), look=look, uv=uv, ao=ao, solid=solid))

    # --- boards
    def box(self, size, at=(0, 0, 0), color='#ffffff', tex='wood', look='matte', bevel=.012, R=None, grain=None, seg=.22, vary=.05, hide='', end=.82, ao=1.0):
        """A block around `at` with soft edges. `grain`: axis of the grain (the longest by default). `hide`: faces never seen, like 'y-z+'. `end`: how dark its cut ends are."""
        s = np.asarray(size, float)
        h = s / 2
        b = min(bevel, h.min() * .8)
        g = int(np.argmax(s)) if grain is None else 'xyz'.index(grain) if isinstance(grain, str) else grain
        cuts = [np.linspace(-(h[i] - b), h[i] - b, max(1, int(round(s[i] / seg)) if seg else 1) + 1) for i in range(3)]
        V, N, U, C, T, start = [], [], [], [], [], {}
        shift = self.rng.random(2) * 7
        flip = self.rng.random() < .5
        at_ = 0
        faces = [(a, sg) for a in range(3) for sg in (-1, 1) if ('xyz'[a] + ('+' if sg > 0 else '-')) not in hide]
        for a, sg in faces:
            u, v = (a + 1) % 3, (a + 2) % 3
            cu, cv = cuts[u], cuts[v]
            P = np.zeros((len(cu), len(cv), 3))
            P[..., a] = sg * h[a]
            P[..., u] = cu[:, None]
            P[..., v] = cv[None]
            n = np.zeros(3)
            n[a] = sg
            # The grain runs along g; a cut end shows across.
            along = g if g != a else u
            across = ({0, 1, 2} - {a, along}).pop()
            uv = np.stack([P[..., along], P[..., across] + (a * .37 + sg * .19)], -1) + shift
            V.append(P.reshape(-1, 3)); N.append(np.broadcast_to(n, (P.shape[0] * P.shape[1], 3)))
            U.append(uv.reshape(-1, 2) * ([1, -1] if flip else [1, 1])); C.append(np.full(P.shape[0] * P.shape[1], end if a == g and tex == 'wood' else 1.0))
            i = np.arange(P.shape[0] * P.shape[1]).reshape(P.shape[:2]) + at_
            start[a, sg] = i
            q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
            if sg < 0:
                q = q[:, ::-1]
            T += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
            at_ += i.size
        if b > 0:
            # Edges: a strip between two faces that meet, on the rows of vertices they already have.
            line = lambda a, sg, o, so: (start[a, sg][-1 if so > 0 else 0] if o == (a + 1) % 3 else start[a, sg][:, -1 if so > 0 else 0])
            for (a, sa) in faces:
                for (o, so) in faces:
                    if o <= a:
                        continue
                    p, q = line(a, sa, o, so), line(o, so, a, sa)
                    quad = np.stack([p[:-1], p[1:], q[1:], q[:-1]], 1)
                    T += [quad[:, [0, 1, 2]], quad[:, [0, 2, 3]]]
            for sx in (-1, 1):
                for sy in (-1, 1):
                    for sz in (-1, 1):
                        if all(k in start for k in ((0, sx), (1, sy), (2, sz))):
                            e = lambda s_: -1 if s_ > 0 else 0
                            T.append(np.array([[start[0, sx][e(sy), e(sz)], start[1, sy][e(sz), e(sx)], start[2, sz][e(sx), e(sy)]]]))
        V, N, U, C, T = np.concatenate(V), np.concatenate(N), np.concatenate(U), np.concatenate(C), np.concatenate(T)
        # Every triangle looks the way its corners do.
        f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        bad = (f * N[T].sum(1)).sum(1) < 0
        T[bad] = T[bad][:, ::-1]
        if R is not None:
            V, N = V @ R.T, N @ R.T
        self.add(V + np.asarray(at, float), T, rgb(color) * C[:, None], tex, look, U, N, vary=vary, ao=ao)

    def beam(self, a, b, w, h=None, **k):
        """A squared beam from a to b."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        d = b - a
        R = aim(d)
        self.box((w, np.linalg.norm(d), h or w), (a + b) / 2, R=R, grain='y', **k)

    def picture(self, P, name, look='picture', st=None, ao=0.0, flip=False):
        """A piece of the sheet of pictures (`views.py`) on rows and columns of points. `st`: where, from 0,0 (bottom left) to 1,1. Looks `day` and `night` are seen one at a time."""
        from views import corner
        P = np.asarray(P, float)
        u0, v0, u1, v1 = corner(name)
        if st is None:
            st = np.stack(np.meshgrid(np.linspace(0, 1, P.shape[0]), np.linspace(0, 1, P.shape[1]), indexing='ij'), -1)
        self.sheet(P, '#ffffff', look=look, ao=ao, solid=False, flip=flip)
        b = self.bits[-1]
        uv = np.stack([u0 + (u1 - u0) * st[..., 0], v1 + (v0 - v1) * st[..., 1]], -1).reshape(-1, 2)
        b.update(uv=uv * 16, raw=True)  # finer steps than the grain: 1/16000 of the sheet

    # --- turned and bent things
    def sheet(self, P, color='#ffffff', tex='plain', look='matte', uv=None, close=False, double=False, flip=False, ao=1.0, vary=0.0, N=None, solid=True):
        """A surface of rows and columns of points (rows, columns, 3)."""
        P = np.asarray(P, float)
        r, c = P.shape[:2]
        if uv is None:
            du = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P[:, c // 2], axis=0), axis=1))])
            dv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P[r // 2], axis=0), axis=1))])
            uv = np.stack(np.meshgrid(du, dv, indexing='ij'), -1)
        i = np.arange(r * c).reshape(r, c)
        q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
        if flip:
            q = q[:, ::-1]
        T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
        V = P.reshape(-1, 3)
        area = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1)
        T = T[area > 1e-10]
        if N is None:
            N = normals(V, T).reshape(r, c, 3)
            if close:  # the last column is the first one
                m = unit(N[:, 0] + N[:, -1])
                N[:, 0] = N[:, -1] = m
        col = rgb(color)
        if col.ndim == 3:
            col = col.reshape(-1, 3)
        N = np.asarray(N).reshape(-1, 3)
        self.add(V, T, col, tex, look, np.asarray(uv).reshape(-1, 2), N, ao, vary, solid)
        if double:
            self.add(V - N * .002, T[:, ::-1], col, tex, look, np.asarray(uv).reshape(-1, 2), -N, ao, 0, False)

    def lathe(self, profile, at=(0, 0, 0), sides=20, color='#ffffff', tex='plain', look='matte', squash=(1, 1), ao=1.0, vary=0.0, wave=None, R=None, colors=None):
        """Turned around y: [(radius, height), ...] from the bottom. `wave(angle, height)` changes the radius. `colors`: one per step of the profile."""
        p = np.asarray(profile, float)
        a = np.linspace(0, 2 * np.pi, sides + 1)
        r = np.repeat(p[:, :1], sides + 1, 1)
        if wave:
            r = r * wave(a[None], p[:, 1:])
        P = np.stack([np.sin(a) * r * squash[0], np.repeat(p[:, 1:], sides + 1, 1), np.cos(a) * r * squash[1]], -1)
        du = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        big = p[:, 0].max()
        uv = np.stack(np.broadcast_arrays(a[None] * big, du[:, None]), -1)
        if R is not None:
            P = P @ R.T
        c = np.repeat(np.array([rgb(x) for x in colors])[:, None], sides + 1, 1) if colors is not None else color
        self.sheet(P + np.asarray(at, float), c, tex, look, uv, close=True, flip=True, ao=ao, vary=vary)

    def tube(self, points, r, sides=8, color='#ffffff', tex='wood', look='matte', n=None, caps=True, ao=1.0, vary=0.0, bend=True, twist=0, wave=None):
        """A bent rod through the points; `r` a number or one per point (or a function of 0..1)."""
        p = np.asarray(points, float)
        n = n or (len(p) - 1) * (4 if bend and len(p) > 2 else 1) + 1
        t = np.linspace(0, 1, n)
        C = spline(p, t) if bend and len(p) > 2 else np.stack([np.interp(t, np.linspace(0, 1, len(p)), p[:, i]) for i in range(3)], 1)
        rad = np.array([r(x) for x in t]) if callable(r) else np.interp(t, np.linspace(0, 1, len(np.atleast_1d(r))), np.atleast_1d(r).astype(float)) if np.ndim(r) else np.full(n, float(r))
        D = unit(np.gradient(C, axis=0))
        X = np.zeros_like(D)
        x = aim(D[0])[:, 0]
        for i in range(n):
            x = unit(x - D[i] * (x @ D[i]))
            X[i] = x
        Y = np.cross(D, X)
        a = np.linspace(0, 2 * np.pi, sides + 1)
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))])
        ang = a[None] + twist * s[:, None]
        w = wave(ang, t[:, None]) if wave else 1
        P = C[:, None] + (np.cos(ang)[..., None] * X[:, None] + np.sin(ang)[..., None] * Y[:, None]) * (rad[:, None] * w)[..., None]
        uv = np.stack(np.broadcast_arrays(s[:, None], a[None] * rad.max()), -1) + self.rng.random(2) * 5
        self.sheet(P, color, tex, look, uv, close=True, flip=True, ao=ao, vary=vary)
        if caps:
            for i, sg in ((0, -1), (-1, 1)):
                if rad[i] < 1e-4:
                    continue
                V = np.concatenate([P[i, :-1], C[i:i + 1] if i == 0 else C[-1:]])
                k = np.arange(sides)
                T = np.stack([k, (k + 1) % sides, np.full(sides, sides)], 1)
                self.add(V, T if sg > 0 else T[:, ::-1], rgb(color) * .9, 'plain', look, None, np.broadcast_to(D[i] * sg, V.shape), ao)

    def rope(self, points, r, color='#cfae6c', twists=9, sides=5, n=None, strands=2, **k):
        """Strands twisted together."""
        p = np.asarray(points, float)
        n = n or max(12, int(twists * 6))
        t = np.linspace(0, 1, n)
        C = spline(p, t) if len(p) > 2 else p[0] + (p[1] - p[0]) * t[:, None]
        D = unit(np.gradient(C, axis=0))
        X = unit(np.cross(D, np.where(np.abs(D[:, 1:2]) > .9, [[1., 0, 0]], [[0, 1., 0]])))
        Y = np.cross(D, X)
        for i in range(strands):
            a = 2 * np.pi * (twists * t + i / strands)
            self.tube(C + (X * np.cos(a)[:, None] + Y * np.sin(a)[:, None]) * r * .52, r * .58, sides, color, 'straw', n=n, bend=False, vary=.05, **k)

    def stone(self, r, at=(0, 0, 0), color='#8b8c88', detail=2, rough=.16, squash=(1, .6, 1), tex='stone', look='matte', ry=None, vary=.06, flat=None, ao=1.0, moss=None):
        """A stone. `flat`: height (in radii) where its top is worn flat."""
        V, T = ball(detail)
        o = self.rng.random(3) * 40
        k = 1 + rough * (noise3(V * 1.15 + o) - .5) * 2 + rough * .5 * (noise3(V * 2.6 + o) - .5) * 2
        P = V * k[:, None]
        if flat is not None:
            P[:, 1] = np.where(P[:, 1] > flat, flat + (P[:, 1] - flat) * .14, P[:, 1])
        P = P * np.asarray(squash) * r
        P = P @ turn(0, self.rng.random() * 360 if ry is None else ry).T
        N = normals(P, T)
        c = rgb(color) * (.9 + .2 * noise3(V * 2.2 + o))[:, None]
        if moss is not None:
            c = mix(c, rgb(moss), (smooth(.45, .95, N[:, 1]) * smooth(.4, .62, noise3(V * 1.7 + o + 9)))[:, None])
        self.add(P + np.asarray(at, float), T, c, tex, look, np.stack([P[:, 0] + P[:, 1] * .7, P[:, 2] - P[:, 1] * .7], 1), N, ao, vary)

    # --- plants
    def leaf(self, at, d, long, wide, color='#5f8f58', bend=.35, up=(0, 1, 0), fold=.22, rows=5, vary=.1, tip='#8fb870', look='satin', ao=.7, shape=.62):
        """One leaf starting at `at` towards `d`: folded on its rib, bowing down."""
        d, u = unit(d), np.asarray(up, float)
        s = np.cross(d, u)
        s = unit(s) if np.linalg.norm(s) > .05 else np.array([1., 0, 0])
        n = np.cross(s, d)
        t = np.linspace(0, 1, rows)[:, None]
        k = np.array([-1, 0, 1.])[None]
        w = wide * np.sin(np.pi * np.clip(t ** shape, 0, 1)) ** .9
        w[-1] = 0
        P = np.asarray(at, float) + d * (t * long)[..., None] + s * (k * w)[..., None] + n * (np.abs(k) * w * fold - bend * long * t ** 2)[..., None]
        c = mix(rgb(color)[None, None] * (1 - .12 * (np.abs(k) < .5))[..., None], rgb(tip), (t * .55)[..., None]) * (1 + self.rng.normal(0, vary))
        self.sheet(P, np.broadcast_to(c, P.shape), 'plain', look, double=True, ao=ao, solid=False)

    def flower(self, at, d, r, color, core='#f0c24d', petals=5, cup=.35, rows=4, notch=0.0, tip=None, turns=0):
        """Petals around a heart, looking towards d."""
        R = aim(d)
        for i in range(petals):
            a = 2 * np.pi * i / petals + turns
            t = np.linspace(0, 1, rows)[:, None]
            k = np.linspace(-1, 1, 5)[None]
            w = np.sin(np.pi * np.clip(t * .82 + .06, 0, 1)) ** .7 * r * 1.05 * np.sin(np.pi / petals) * 1.12
            rad = r * (t + notch * (np.abs(k) - .5) * (t > .9))
            y = r * cup * t ** 1.6 + np.abs(k) ** 2 * w * .25
            P = np.stack(np.broadcast_arrays(np.sin(a) * rad + np.cos(a) * k * w, y, np.cos(a) * rad - np.sin(a) * k * w), -1) @ R.T
            c = mix(mix(rgb(color), [1, 1, 1], .1), rgb(color) if tip is None else rgb(tip), (t ** .8)[..., None] * np.ones((1, 5, 1)))
            self.sheet(P + np.asarray(at, float), c, 'plain', 'satin', double=True, vary=.05, ao=.5, solid=False)
        self.add(*blob(r * .19, np.asarray(at) + R[:, 1] * r * .08), core, vary=.04, ao=.4)

    # --- cloth
    def cushion(self, size, at=(0, 0, 0), color='#8a5a7a', puff=.5, n=14, R=None, tex='cloth', look='matte', edge=.13, colors=None, vary=.03, dent=0.0, pinch=.06):
        """A stuffed square: full in the middle, thin and a little drawn in at the sides."""
        w, h, d = size
        t = np.linspace(-1, 1, n)
        t = np.sign(t) * np.abs(t) ** .8  # more points at the edges
        x, z = np.meshgrid(t, t, indexing='ij')
        f = (1 - np.abs(x) ** 5) * (1 - np.abs(z) ** 5)
        y = np.clip(f, 0, 1) ** puff
        if dent:
            y = y - dent * np.exp(-(x ** 2 + z ** 2) / .03)
        px = x * (1 - pinch * (1 - z ** 2) * np.abs(x) ** 3)
        pz = z * (1 - pinch * (1 - x ** 2) * np.abs(z) ** 3)
        for s in (1, -1):
            P = np.stack([px * w / 2, s * h / 2 * (edge + (1 - edge) * y), pz * d / 2], -1)
            P[..., 1] = np.where((np.abs(x) == 1) | (np.abs(z) == 1), 0, P[..., 1])
            if R is not None:
                P = P @ R.T
            c = color if colors is None else colors(x, z)
            self.sheet(P + np.asarray(at, float), c, tex, look, np.stack([x * w / 2, z * d / 2], -1), flip=s > 0)

    # --- the end: shade, size, file
    def bounds(self):
        V = np.concatenate([b['V'] for b in self.bits])
        return V.min(0), V.max(0)

    def fit(self, lo, hi, tolerance=.06):
        """Stretched the little that is missing to fill the box the game knows."""
        a, b = self.bounds()
        k = (np.asarray(hi, float) - lo) / (b - a)
        print(f'{self.name}: box {np.round(a, 3)} {np.round(b, 3)}, stretched {np.round(k, 3)}')
        if np.abs(k - 1).max() > tolerance:
            raise SystemExit(f'{self.name} does not fit its box')
        for q in self.bits:
            q['V'] = (q['V'] - a) * k + lo

    def shade(self, vox=.02, reach=.5, ground=None, dark=(.42, .34, .36), power=1.0):
        """Darker where little sky is seen, and warm: never grey. `ground`: height of a floor under everything."""
        S = [b for b in self.bits if b['solid']]
        lo = np.min([b['V'].min(0) for b in self.bits], 0) - .08
        hi = np.max([b['V'].max(0) for b in self.bits], 0) + .08
        grid = np.zeros(np.ceil((hi - lo) / vox).astype(int) + 1, np.uint8)
        for b in S:
            _fill(grid, lo, b['V'], b['T'], vox)
        if ground is not None:
            grid[:, :max(1, int((ground - lo[1]) / vox))] = 1
        k = np.arange(80) + .5
        phi, th = np.arccos(1 - 2 * k / 80), np.pi * (1 + 5 ** .5) * k
        dirs = np.stack([np.cos(th) * np.sin(phi), np.cos(phi), np.sin(th) * np.sin(phi)], 1)
        for b in self.bits:
            if b['look'].startswith(('window', 'glow', 'flame', 'moon', 'day', 'night', 'glass')):
                continue
            o = _march(b['V'], b['N'], grid, lo, dirs, reach, vox) ** power
            o = 1 - (1 - o) * b['ao']
            b['color'] = b['color'] * mix(np.array(dark), np.ones(3), o[:, None])

    def save(self, out, groups=None):
        """One mesh per material and per group (`bit['group']`), for pack.mjs."""
        os.makedirs(out, exist_ok=True)
        bin_, js = bytearray(), dict(asset=dict(version='2.0', generator='TownCoded scripts/homes'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[])

        def data(a, kind, target, norm=False):
            while len(bin_) % 4:
                bin_.append(0)
            js['bufferViews'].append(dict(buffer=0, byteOffset=len(bin_), byteLength=a.nbytes, target=target))
            acc = dict(bufferView=len(js['bufferViews']) - 1, componentType={'f': 5126, 'H': 5123, 'h': 5122, 'I': 5125}[a.dtype.char], count=len(a) if kind != 'SCALAR' else a.size, type=kind)
            if norm:
                acc['normalized'] = True
            if kind == 'VEC3' and a.dtype.char == 'f':
                acc.update(min=a.min(0).tolist(), max=a.max(0).tolist())
            js['accessors'].append(acc)
            bin_.extend(a.tobytes())
            return len(js['accessors']) - 1

        by = {}
        for b in self.bits:
            by.setdefault((b['look'], b.get('group')), []).append(b)
        total = 0
        for (look, group), bs in by.items():
            m = LOOKS[look.split('-')[0]] if look.split('-')[0] in LOOKS else {}
            mat = dict(name=look, pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=m.get('metal', 0), roughnessFactor=m.get('rough', .8)))
            if m.get('alpha'):
                mat['alphaMode'] = 'BLEND'
                mat['pbrMetallicRoughness']['baseColorFactor'][3] = m['alpha']
            if m.get('glow'):
                mat['emissiveFactor'] = (linear(rgb(m['glow'])) * m['power']).tolist()
            js['materials'].append(mat)
            at, T = 0, []
            for b in bs:
                T.append(b['T'] + at)
                at += len(b['V'])
            j = {k: np.concatenate([b[k] for b in bs]) for k in ('V', 'N', 'color')}
            uv = []
            for b in bs:  # near zero, so it fits the small numbers of the file
                u = b['uv'] if b.get('raw') or not len(b['uv']) else b['uv'] - np.floor(b['uv'].min(0))
                uv.append(np.concatenate([np.clip(u * UV, -32000, 32000), np.full((len(u), 1), b['tex']), np.zeros((len(u), 1))], 1))
            uv = np.round(np.concatenate(uv)).astype(np.int16)
            T = np.concatenate(T)
            total += len(T)
            attr = dict(POSITION=data(j['V'].astype(np.float32), 'VEC3', 34962), NORMAL=data(j['N'].astype(np.float32), 'VEC3', 34962),
                        COLOR_0=data((np.concatenate([linear(j['color']), np.ones((at, 1))], 1) * 65535).round().astype(np.uint16), 'VEC4', 34962, True), _GRAIN=data(uv, 'VEC4', 34962))
            i = data(T.astype(np.uint32).ravel(), 'SCALAR', 34963)
            name = f'{group} {look}' if group else look
            js['meshes'].append(dict(name=name, primitives=[dict(attributes=attr, indices=i, material=len(js['materials']) - 1)]))
            js['nodes'].append(dict(name=name, mesh=len(js['meshes']) - 1))
            js['scenes'][0]['nodes'].append(len(js['nodes']) - 1)
        while len(bin_) % 4:
            bin_.append(0)
        js['buffers'] = [dict(byteLength=len(bin_))]
        head = json.dumps(js).encode()
        head += b' ' * (-len(head) % 4)
        path = os.path.join(out, self.name + '.glb')
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546c67, 2, 28 + len(head) + len(bin_)) + struct.pack('<II', len(head), 0x4e4f534a) + head + struct.pack('<II', len(bin_), 0x004e4942) + bytes(bin_))
        print(f'{self.name}: {total} triangles, {len(by)} materials')


# --- numbers ------------------------------------------------------------------------------------------------------------

def spline(p, t):
    """Through all the points, evenly along the curve."""
    n = len(p)
    q = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])

    def curve(t):
        x = np.clip(t, 0, 1) * (n - 1)
        i = np.minimum(x.astype(int), n - 2)
        f = (x - i)[:, None]
        a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
        return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)
    fine = np.linspace(0, 1, 24 * n)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(curve(fine), axis=0), axis=1))])
    return curve(np.interp(np.asarray(t) * s[-1], s, fine))


_balls = {}


def ball(detail):
    """An even ball of triangles."""
    if detail not in _balls:
        f = (1 + 5 ** .5) / 2
        V = [(-1, f, 0), (1, f, 0), (-1, -f, 0), (1, -f, 0), (0, -1, f), (0, 1, f), (0, -1, -f), (0, 1, -f), (f, 0, -1), (f, 0, 1), (-f, 0, -1), (-f, 0, 1)]
        T = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
        V = [tuple(unit(v)) for v in V]
        for _ in range(detail):
            mid, new = {}, []

            def half(a, b):
                k = (min(a, b), max(a, b))
                if k not in mid:
                    mid[k] = len(V)
                    V.append(tuple(unit((np.array(V[a]) + V[b]) / 2)))
                return mid[k]
            for a, b, c in T:
                x, y, z = half(a, b), half(b, c), half(c, a)
                new += [(a, x, z), (x, b, y), (z, y, c), (x, y, z)]
            T = new
        _balls[detail] = np.array(V), np.array(T)
    return _balls[detail]


def blob(r, at=(0, 0, 0), detail=1, squash=(1, 1, 1)):
    V, T = ball(detail)
    return V * r * np.asarray(squash) + np.asarray(at, float), T


@njit(parallel=True, fastmath=True)
def _noise(P):
    out = np.empty(len(P))
    for i in prange(len(P)):
        x, y, z = P[i]
        a, b, c = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
        u, v, w = x - a, y - b, z - c
        u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w)
        s = 0.0
        for d in range(8):
            p, q, r = d & 1, (d >> 1) & 1, d >> 2
            h = ((a + p) * 374761393 + (b + q) * 668265263 + (c + r) * 2147483647) & 0xffffffff
            h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
            s += (((h ^ (h >> 16)) & 0xffff) / 65535.0) * (u if p else 1 - u) * (v if q else 1 - v) * (w if r else 1 - w)
        out[i] = s
    return out


def noise3(P):
    return _noise(np.asarray(P, float).reshape(-1, 3)).reshape(np.shape(P)[:-1])


@njit(fastmath=True)
def _fill(grid, lo, V, T, vox):
    for t in range(len(T)):
        a, b, c = V[T[t, 0]], V[T[t, 1]], V[T[t, 2]]
        e = max(np.abs(b - a).max(), np.abs(c - a).max(), np.abs(c - b).max())
        n = max(1, int(np.ceil(e / (vox * .8))))
        for i in range(n + 1):
            for j in range(n + 1 - i):
                x = a[0] + (b[0] - a[0]) * i / n + (c[0] - a[0]) * j / n
                y = a[1] + (b[1] - a[1]) * i / n + (c[1] - a[1]) * j / n
                z = a[2] + (b[2] - a[2]) * i / n + (c[2] - a[2]) * j / n
                grid[int((x - lo[0]) / vox), int((y - lo[1]) / vox), int((z - lo[2]) / vox)] = 1


@njit(parallel=True, fastmath=True)
def _march(P, N, grid, lo, dirs, reach, vox):
    out = np.ones(len(P))
    nx, ny, nz = grid.shape
    for i in prange(len(P)):
        hit = 0.0
        all_ = 0.0
        for j in range(len(dirs)):
            d = dirs[j]
            c = d[0] * N[i, 0] + d[1] * N[i, 1] + d[2] * N[i, 2]
            if c < .1:
                continue
            # The sky counts more than what is below.
            c *= .65 + .35 * d[1]
            all_ += c
            t = vox * 1.2
            while t < reach:
                a = int((P[i, 0] + N[i, 0] * vox * 1.35 + d[0] * t - lo[0]) / vox)
                b = int((P[i, 1] + N[i, 1] * vox * 1.35 + d[1] * t - lo[1]) / vox)
                e = int((P[i, 2] + N[i, 2] * vox * 1.35 + d[2] * t - lo[2]) / vox)
                if a < 0 or b < 0 or e < 0 or a >= nx or b >= ny or e >= nz:
                    break
                if grid[a, b, e]:
                    hit += c * (1 - t / reach) ** .8
                    break
                t += vox * .8
        out[i] = 1 - hit / max(all_, 1e-6)
    return out

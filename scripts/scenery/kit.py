"""
The scenery, sculpted in code: rounded planks, chiselled stone, turned wood, cloth, leaves. No pictures: colour, grain and
shade live in the vertices, so a whole model stays one mesh and one draw call in the game (see docs/OGGETTI-LEGGERI.md).
Axes: +y up, +z towards who looks. Colours are written as the eye sees them (sRGB). See README.md in this folder.
"""
import os
import sys

import mapbox_earcut
import numpy as np
from numba import njit, prange
from scipy import sparse

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mounts'))
from sculpt import CUT, Creature, Glb, mix, noise, rgb, right_way, smooth, strands, unit  # noqa: E402,F401

TAU, PI = 2 * np.pi, np.pi


def grid_faces(nu, nv, wrap=False):
    """Triangles of a sheet of nu x nv points (v runs faster)."""
    a = np.arange(nu * nv).reshape(nu, nv)
    if wrap:
        a = np.concatenate([a, a[:1]])
    p, q, r, s = a[:-1, :-1].ravel(), a[1:, :-1].ravel(), a[1:, 1:].ravel(), a[:-1, 1:].ravel()
    return np.concatenate([np.stack([p, q, r], 1), np.stack([p, r, s], 1)])


def weld(V, T, e=1e-5):
    _, first, inv = np.unique(np.round(V / e).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    T = inv.ravel()[T]
    return V[first], T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]


def join(*shapes):
    V, T, at = [], [], 0
    for v, t in shapes:
        V.append(v); T.append(np.asarray(t) + at); at += len(v)
    return np.concatenate(V), np.concatenate(T)


def turned_by(deg):
    x, y, z = np.radians(deg)
    X = np.array([[1, 0, 0], [0, np.cos(x), -np.sin(x)], [0, np.sin(x), np.cos(x)]])
    Y = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
    Z = np.array([[np.cos(z), -np.sin(z), 0], [np.sin(z), np.cos(z), 0], [0, 0, 1]])
    return Y @ X @ Z


def place(shape, at=(0, 0, 0), turn=(0, 0, 0), size=1):
    V, T = shape
    s = np.broadcast_to(np.asarray(size, float), 3)
    return V * s @ turned_by(turn).T + np.asarray(at, float), (T[:, ::-1] if np.prod(s) < 0 else T)


def spline(points, rows):
    """A soft line through the points (any number of columns)."""
    p = np.asarray(points, float)
    if len(p) < 3:
        t = np.linspace(0, 1, rows)[:, None]
        return p[0] + (p[-1] - p[0]) * t
    q = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    s = np.linspace(0, len(p) - 1, rows)
    i = np.minimum(s.astype(int), len(p) - 2)
    t = (s - i)[:, None]
    a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
    return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)


# --- shapes: each gives (points, triangles) ----------------------------------------------------------------------------

def box(w, h, d, r=.02, seg=1, cut=(1, 1, 1)):
    """A block with round edges. `cut`: pieces along each side, for the grain and the shade."""
    half = np.array([w, h, d]) / 2
    r = min(r, half.min() * .98)
    inner = half - r
    lines = []
    for k in range(3):
        o = r * np.tan(np.linspace(PI / 4, 0, seg + 1))[:-1]
        lines.append(np.concatenate([-inner[k] - o, np.linspace(-inner[k], inner[k], cut[k] + 1), inner[k] + o[::-1]]))
    V, T, at = [], [], 0
    for k in range(3):
        u, v = (k + 1) % 3, (k + 2) % 3
        for s in (-1, 1):
            q = np.zeros((len(lines[u]), len(lines[v]), 3))
            q[..., k] = s * half[k]
            q[..., u] = lines[u][:, None]
            q[..., v] = lines[v][None]
            t = grid_faces(len(lines[u]), len(lines[v]))
            V.append(q.reshape(-1, 3)); T.append((t if s > 0 else t[:, ::-1]) + at); at += len(V[-1])
    V, T = np.concatenate(V), np.concatenate(T)
    c = np.clip(V, -inner, inner)
    return weld(c + unit(V - c) * r, T)


def lathe(profile, sides=20, rows=None, arc=TAU, flat=False):
    """A turned shape: pairs of radius and height from the bottom. `rows` softens the line; `flat` keeps it as drawn."""
    p = np.asarray(profile, float) if flat or rows is None else spline(profile, rows)
    p[:, 0] = np.maximum(p[:, 0], 0)
    whole = arc >= TAU - 1e-6
    a = np.linspace(0, arc, sides + 1)[: sides if whole else None]
    V = np.stack([p[None, :, 0] * np.sin(a)[:, None], np.broadcast_to(p[:, 1], (len(a), len(p))), p[None, :, 0] * np.cos(a)[:, None]], -1)
    return weld(V.reshape(-1, 3), grid_faces(len(a), len(p), whole))


def tube(points, radius, sides=8, rows=None, caps=True, squash=1.0):
    """A round branch, rope or bar. `radius`: one number or one for each point."""
    p = np.asarray(points, float)
    r = np.broadcast_to(np.asarray(radius, float), len(p))
    line = spline(np.column_stack([p, r]), rows or (len(p) if len(p) < 3 else len(p) * 3 - 2))
    p, r = line[:, :3], np.maximum(line[:, 3], 1e-4)
    t = unit(np.gradient(p, axis=0))
    n = np.zeros_like(p)
    n[0] = unit(np.cross(t[0], [0, 0, 1] if abs(t[0, 2]) < .8 else [1, 0, 0]))
    for i in range(1, len(p)):
        n[i] = unit(n[i - 1] - t[i] * (n[i - 1] @ t[i]))
    b = np.cross(t, n)
    a = np.arange(sides) * TAU / sides + PI / sides
    V = p[None] + (n[None] * np.cos(a)[:, None, None] + b[None] * np.sin(a)[:, None, None] * squash) * r[None, :, None]
    T = grid_faces(sides, len(p), True)
    V = V.reshape(-1, 3)
    if caps:
        k = len(p)
        i = np.arange(sides) * k
        j = np.roll(i, -1)
        T = np.concatenate([T, np.stack([j, i, np.full(sides, len(V))], 1), np.stack([i + k - 1, j + k - 1, np.full(sides, len(V) + 1)], 1)])
        V = np.concatenate([V, [p[0] - t[0] * r[0] * .25, p[-1] + t[-1] * r[-1] * .25]])
    return V, T


def ring(radius, thick, sides=24, around=6, arc=TAU, squash=1.0):
    """A hoop lying on the ground plane."""
    a = np.linspace(0, arc, sides + 1)[: sides if arc >= TAU - 1e-6 else None]
    b = np.arange(around) * TAU / around
    R = radius + thick * np.cos(b)
    V = np.stack([R[None] * np.sin(a)[:, None], np.broadcast_to(thick * squash * np.sin(b), (len(a), around)), R[None] * np.cos(a)[:, None]], -1).reshape(-1, 3)
    i = np.arange(len(a) * around).reshape(len(a), around)
    i = np.concatenate([i, i[:, :1]], 1)
    if arc >= TAU - 1e-6:
        i = np.concatenate([i, i[:1]])
    p, q, r, s = i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel()
    return V, np.concatenate([np.stack([p, q, r], 1), np.stack([p, r, s], 1)])


def sheet(fn, nu, nv, thick=.0):
    """Cloth, paper, petals: fn(u, v) -> points, u and v in 0..1. With a thickness it has two faces and a rim."""
    u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv), indexing='ij')
    P = np.stack(np.broadcast_arrays(*fn(u, v)), -1).astype(float)
    T = grid_faces(nu, nv)
    if not thick:
        return P.reshape(-1, 3), T
    n = unit(np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)))
    a, b = (P + n * thick / 2).reshape(-1, 3), (P - n * thick / 2).reshape(-1, 3)
    i = np.arange(nu * nv).reshape(nu, nv)
    rim = np.concatenate([i[:, 0], i[-1, 1:], i[-2::-1, -1], i[0, -2:0:-1]])
    j, k, m = rim, np.roll(rim, -1), nu * nv
    return np.concatenate([a, b]), np.concatenate([T, T[:, ::-1] + m, np.stack([j, j + m, k], 1), np.stack([k, j + m, k + m], 1)])


def plate(outline, depth, bevel=.0, hole=None):
    """A flat shape cut out with a saw, facing +z."""
    p = np.asarray(outline, float)
    if ((np.roll(p, -1, 0)[:, 0] - p[:, 0]) * (np.roll(p, -1, 0)[:, 1] + p[:, 1])).sum() > 0:
        p = p[::-1]
    loops = [p] + ([np.asarray(hole, float)] if hole is not None else [])
    if hole is not None:
        h = loops[1]
        if ((np.roll(h, -1, 0)[:, 0] - h[:, 0]) * (np.roll(h, -1, 0)[:, 1] + h[:, 1])).sum() < 0:
            loops[1] = h[::-1]
    def inset(q):
        e = unit(np.roll(q, -1, 0) - q)
        n = np.stack([-e[:, 1], e[:, 0]], 1)
        m = unit(n + np.roll(n, 1, 0))
        return q + m * (bevel / np.maximum((m * n).sum(1), .5))[:, None]
    face = np.concatenate([inset(q) if bevel else q for q in loops])
    edge = np.concatenate(loops)
    tri = mapbox_earcut.triangulate_float64(face, np.cumsum([len(q) for q in loops]).astype(np.uint32)).reshape(-1, 3).astype(int)
    a, b, c = face[tri[:, 0]], face[tri[:, 1]], face[tri[:, 2]]
    back = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]) < 0
    tri[back] = tri[back][:, ::-1]
    n, z = len(face), depth / 2
    levels = [(face, z), (edge, z - bevel), (edge, -z + bevel), (face, -z)] if bevel else [(face, z), (face, -z)]
    V = np.concatenate([np.column_stack([q, np.full(n, h)]) for q, h in levels])
    T, at = [tri, tri[:, ::-1] + n * (len(levels) - 1)], 0
    for q in loops:
        i = np.arange(len(q)) + at
        j = np.roll(i, -1)
        for k in range(len(levels) - 1):
            T += [np.stack([i + k * n, i + k * n + n, j + k * n], 1), np.stack([j + k * n, i + k * n + n, j + k * n + n], 1)]
        at += len(q)
    return V, np.concatenate(T)


_ICO = {}


def ico(detail=2):
    if detail not in _ICO:
        g = (1 + 5 ** .5) / 2
        V = unit(np.array([[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]], float))
        T = np.array([[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]])
        for _ in range(detail):
            m = lambda i, j: unit(V[T[:, i]] + V[T[:, j]])
            n, k = len(V), len(T)
            V2 = np.concatenate([V, m(0, 1), m(1, 2), m(2, 0)])
            a, b, c = np.arange(k) + n, np.arange(k) + n + k, np.arange(k) + n + 2 * k
            V, T = weld(V2, np.concatenate([np.stack([T[:, 0], a, c], 1), np.stack([T[:, 1], b, a], 1), np.stack([T[:, 2], c, b], 1), np.stack([a, b, c], 1)]))
        _ICO[detail] = V, T
    V, T = _ICO[detail]
    return V.copy(), T.copy()


def ball(r=1, detail=2):
    V, T = ico(detail)
    return V * np.asarray(r, float), T


def rock(size, seed=0, detail=2, cuts=9, rough=.10):
    """Chiselled stone: a lump whose sides are cut flat."""
    rng = np.random.default_rng(seed)
    V, T = ico(detail)
    V = V * (1 + (noise(V + seed * 3.1, 1.3) - .5)[:, None] * .5)
    for n in unit(rng.normal(size=(cuts, 3)) * [1, .8, 1]):
        d = rng.uniform(.62, .86)
        over = np.maximum(V @ n - d, 0)
        V -= n * over[:, None] * .94
    V *= 1 + (noise(V + seed, 4.0) - .5)[:, None] * rough
    return V * np.asarray(size, float), T


def dense(shape, edge):
    """Splits every side longer than `edge`, so that shade and grain have room."""
    V, T = weld(*shape)
    for _ in range(8):
        E = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1)
        U, inv = np.unique(E, axis=0, return_inverse=True)
        inv = inv.ravel()
        long = np.linalg.norm(V[U[:, 0]] - V[U[:, 1]], axis=1) > edge
        if not long.any():
            break
        mid = np.full(len(U), -1)
        mid[long] = len(V) + np.arange(long.sum())
        V = np.concatenate([V, (V[U[long, 0]] + V[U[long, 1]]) / 2])
        m = mid[inv].reshape(3, -1).T
        out = []
        for k in range(3):  # turn each triangle so that its cut sides come first
            only = (m[:, k] >= 0) & (m[:, (k + 1) % 3] < 0) & (m[:, (k + 2) % 3] < 0)
            a, b, c, x = T[only, k], T[only, (k + 1) % 3], T[only, (k + 2) % 3], m[only, k]
            out += [np.stack([a, x, c], 1), np.stack([x, b, c], 1)]
            two = (m[:, k] >= 0) & (m[:, (k + 1) % 3] >= 0) & (m[:, (k + 2) % 3] < 0)
            a, b, c, x, y = T[two, k], T[two, (k + 1) % 3], T[two, (k + 2) % 3], m[two, k], m[two, (k + 1) % 3]
            out += [np.stack([a, x, y], 1), np.stack([x, b, y], 1), np.stack([a, y, c], 1)]
        all_ = (m >= 0).all(1)
        a, b, c = T[all_].T; x, y, z = m[all_].T
        out += [np.stack([a, x, z], 1), np.stack([b, y, x], 1), np.stack([c, z, y], 1), np.stack([x, y, z], 1), T[(m < 0).all(1)]]
        T = np.concatenate(out)
    return V, T


class Clay(Creature):
    """Soft bodies: balls and cones that melt into one skin. `tag` names a part for the paint: clay.near(P, tag)."""

    def __init__(self):
        super().__init__('clay')

    def ball(self, c, r, k=.05, tag='', turn=(0, 0, 0), mirror=False, op=0):
        super().ball(c, r, None, k, tag, op, turn)
        if mirror:
            self.ball(np.asarray(c, float) * [-1, 1, 1], r, k, tag, (turn[0], -turn[1], -turn[2]), False, op)

    def cone(self, a, b, r1, r2, k=.05, tag='', mirror=False, op=0, squash=None):
        super().cone(a, b, r1, r2, None, k, tag, op, squash)
        if mirror:
            m = np.array([-1, 1, 1])
            self.cone(np.asarray(a, float) * m, np.asarray(b, float) * m, r1, r2, k, tag, False, op, squash and (np.asarray(squash[0]) * m, squash[1]))

    def limb(self, points, radii, k=.05, tag='', mirror=False):
        for i in range(len(points) - 1):
            self.cone(points[i], points[i + 1], radii[i], radii[i + 1], k, tag, mirror)

    def skin(self, voxel, triangles):
        """As a shape, ready to be painted."""
        self.bones = ['x']
        import contextlib, io
        with contextlib.redirect_stdout(io.StringIO()):
            self.mesh(voxel, triangles, pad=voxel * 4, smooth_weights=0)
        return self.V, self.T


# --- paint: each gives a function of (points, facing) -> colours --------------------------------------------------------

def tone(c):
    return rgb(c) if isinstance(c, str) else np.asarray(c, float)


def plain(c, low=None, vary=.05, seed=0):
    """One colour, a little alive. `low`: the colour at the foot."""
    c = tone(c)
    def paint(P, N):
        h = P[:, 1]
        base = mix(tone(low), c, smooth(h.min(), h.max() + 1e-9, h)) if low is not None else np.broadcast_to(c, P.shape)
        size = np.ptp(P, 0).max() + 1e-9
        return base * (1 + (noise(P + seed, 5 / size) - .5)[:, None] * 2 * vary)
    return paint


def wood(c, along=None, grain=.20, seed=0, fine=1.0, ends=.16):
    """Grain that runs along the longest side; the cut ends are darker."""
    c = tone(c)
    def paint(P, N):
        size = np.ptp(P, 0)
        k = int(np.argmax(size)) if along is None else along
        q = P.copy() + seed * 1.7
        wide = np.sort(size)[-2] + 1e-9
        q[:, k] *= .10
        g = noise(q, fine * 9 / wide) * .6 + noise(q + 9, fine * 23 / wide) * .4
        warm = noise(q + 31, fine * 4 / wide)
        out = c * (1 + (g - .5)[:, None] * 2 * grain) * (1 + (warm - .5)[:, None] * [.10, .02, -.12])
        return out * (1 - ends * smooth(.7, .95, np.abs(N[:, k])))[:, None]
    return paint


def stone(c, moss=0.0, seed=0, vary=.16, green='#7f9a4c', low=None):
    """Weathered: spots of light and shade, moss where the rain stays."""
    c = tone(c)
    def paint(P, N):
        size = np.ptp(P, 0).max() + 1e-9
        g = noise(P + seed, 5 / size) * .6 + noise(P + seed + 5, 14 / size) * .4
        out = np.broadcast_to(c, P.shape) * (1 + (g - .5)[:, None] * 2 * vary) * (1 + (noise(P + seed + 9, 3 / size) - .5)[:, None] * [.10, .0, -.10])
        if low is not None:
            out = mix(np.broadcast_to(tone(low), P.shape) * (1 + (g - .5)[:, None] * 2 * vary), out, smooth(P[:, 1].min(), P[:, 1].min() + np.ptp(P[:, 1]) * .5, P[:, 1]))
        if moss:
            m = smooth(1.05 - moss, 1.3 - moss, N[:, 1] * .55 + noise(P + seed + 3, 7 / size) * .75)
            out = mix(out, tone(green) * (1 + (g - .5)[:, None] * .7), m)
        return out
    return paint


def fade(c, low, axis=1, a=0.0, b=1.0, vary=.05):
    """From `low` to `c` along an axis, between two fractions of the size."""
    c, low = tone(c), tone(low)
    def paint(P, N):
        x = (P[:, axis] - P[:, axis].min()) / (np.ptp(P[:, axis]) + 1e-9)
        return mix(np.broadcast_to(low, P.shape), np.broadcast_to(c, P.shape), smooth(a, b, x)) * (1 + (noise(P, 6 / (np.ptp(P, 0).max() + 1e-9)) - .5)[:, None] * 2 * vary)
    return paint


# --- the model ----------------------------------------------------------------------------------------------------------

MATTE = dict(rough=.86, metal=0)
MATERIALS = {
    'matte': MATTE, 'wood': dict(rough=.78, metal=0), 'stone': dict(rough=.93, metal=0), 'cloth': dict(rough=.95, metal=0), 'leaf': dict(rough=.82, metal=0), 'fronds': dict(rough=.86, metal=0),
    'lacquer': dict(rough=.34, metal=0), 'glaze': dict(rough=.20, metal=0), 'satin': dict(rough=.52, metal=0),
    'gold': dict(rough=.30, metal=.62), 'brass': dict(rough=.38, metal=.55), 'iron': dict(rough=.50, metal=.45),
}


class Model:
    def __init__(self, name, fold=(.52, .60, .62), edge=.16, reach=.30, ground=True):
        """`fold`: how much of each colour the deepest shade takes away. `edge`: light on the worn corners."""
        self.name, self.bits = name, []
        self.fold, self.edge, self.reach, self.ground = np.array(fold), edge, reach, ground
        self.materials = dict(MATERIALS)
        self.joints, self.swing = {}, None

    def put(self, shape, paint, material='matte', at=(0, 0, 0), turn=(0, 0, 0), size=1, crease=48, glow=None, ao=1.0, edge=1.0, normals=None):
        """Paints a shape where it was born, then puts it in its place. `glow`: a colour of light, or paint of it."""
        V, T = shape
        if normals is None:
            V, T = weld(V, T, 1e-6)
            T = right_way(V, T)
        V, T, N, bump = facing(V, T, crease)
        if normals is not None:
            N = normals
        if isinstance(paint, str) or isinstance(paint, np.ndarray) and paint.ndim == 1:
            paint = plain(paint)
        C = np.array(np.broadcast_to(paint(V, N) if callable(paint) else paint, V.shape), float)
        C *= 1 + (np.clip(bump, -.5, 1) * self.edge * edge)[:, None]
        s = np.broadcast_to(np.asarray(size, float), 3)
        R = turned_by(turn)
        N = unit(N / s @ R.T)
        V = V * s @ R.T + np.asarray(at, float)
        if np.prod(s) < 0:
            T = T[:, ::-1]
        self.bits.append(dict(V=V, T=T, N=N, C=C, material=material, glow=None if glow is None else tone(glow), ao=ao))
        return self

    def group(self, at=(0, 0, 0), turn=(0, 0, 0), size=1, since=0):
        """Moves everything put after the first `since` pieces."""
        s = np.broadcast_to(np.asarray(size, float), 3)
        R = turned_by(turn)
        for b in self.bits[since:]:
            b['V'] = b['V'] * s @ R.T + np.asarray(at, float)
            b['N'] = unit(b['N'] / s @ R.T)
            if np.prod(s) < 0:
                b['T'] = b['T'][:, ::-1]

    def joint(self, name, pivot):
        """Everything put from now on hangs from a node of its own, that `swing` can move: dict(node, axis, angle, tilt, seconds)."""
        self.joints[name] = (np.array(pivot, float), len(self.bits))

    @property
    def count(self):
        return len(self.bits)

    def box_of(self):
        V = np.concatenate([b['V'] for b in self.bits])
        return V.min(0), V.max(0)

    def save(self, out):
        shade(self.bits, self.reach, self.ground)
        g = Glb()
        kinds, nodes = {}, {}
        for i, b in enumerate(self.bits):
            joint = next((n for n, (_, since) in reversed(self.joints.items()) if i >= since), None)
            kinds.setdefault((b['material'], None if b['glow'] is None else tuple(b['glow']), joint), []).append(b)
        for n, (pivot, _) in self.joints.items():
            nodes[n] = g.node(name=n, translation=[float(v) for v in pivot], children=[])
            g.json['scenes'][0]['nodes'].append(nodes[n])
        total = 0
        for (name, glow, joint), bs in kinds.items():
            look = self.materials[name]
            m = dict(name=look.get('name', name), pbrMetallicRoughness=dict(baseColorFactor=[*(float(v) for v in linear(tone(look.get('color', '#ffffff')))), look.get('alpha', 1)], roughnessFactor=look['rough'], metallicFactor=look['metal']))
            if glow is not None:
                m['emissiveFactor'] = [float(v) for v in linear(np.array(glow))]
            if look.get('alpha', 1) < 1:
                m['alphaMode'] = 'BLEND'
            if look.get('both'):
                m['doubleSided'] = True
            g.json['materials'].append(m)
            at, T = 0, []
            for b in bs:
                T.append(b['T'] + at); at += len(b['V'])
            V, N = (np.concatenate([b[k] for b in bs]).astype(np.float32) for k in ('V', 'N'))
            if joint:
                V = (V - self.joints[joint][0]).astype(np.float32)
            C = np.concatenate([np.clip(b['C'], 0, 1) * (1 - (1 - b['shade'])[:, None] * self.fold * b['ao']) for b in bs])
            C = np.concatenate([linear(np.clip(C, 0, 1)), np.ones((len(C), 1))], 1)
            T = np.concatenate(T)
            total += len(T)
            uv = None
            if name.startswith('fronds'):  # sprays of leaves cut out of the picture of the game (three/leafAtlas.ts)
                uv = np.concatenate([b['UV'] if b.get('UV') is not None else np.broadcast_to(SOLID, (len(b['V']), 2)) for b in bs]).astype(np.float32)
            a = dict(POSITION=g.data(V, 'VEC3', 34962), NORMAL=g.data(N, 'VEC3', 34962), COLOR_0=g.data(np.round(C * 65535).astype(np.uint16), 'VEC4', 34962, True))
            if uv is not None:
                a['TEXCOORD_0'] = g.data(uv, 'VEC2', 34962)
            i = g.data(T.astype(np.uint32 if len(V) > 65535 else np.uint16).ravel(), 'SCALAR', 34963)
            g.json['meshes'].append(dict(name=m['name'], primitives=[dict(attributes=a, indices=i, material=len(g.json['materials']) - 1)]))
            (g.json['nodes'][nodes[joint]]['children'] if joint else g.json['scenes'][0]['nodes']).append(g.node(name=m['name'], mesh=len(g.json['meshes']) - 1))
        if self.swing:
            w = self.swing
            t = np.linspace(0, w['seconds'], 25)
            a, b = np.radians(w['angle']) * np.sin(t * TAU / w['seconds']) / 2, np.radians(w['tilt']) * np.sin(t * TAU * 2 / w['seconds']) / 2
            q = np.zeros((25, 4)); q[:, w['axis']], q[:, 2], q[:, 3] = np.sin(a) * np.cos(b), np.cos(a) * np.sin(b), np.cos(a) * np.cos(b)
            q /= np.linalg.norm(q, axis=1)[:, None]
            g.json['animations'] = [dict(name='Idle', samplers=[dict(input=g.data(t.astype(np.float32), 'SCALAR'), output=g.data(q.astype(np.float32), 'VEC4'), interpolation='LINEAR')],
                                         channels=[dict(sampler=0, target=dict(node=nodes[w['node']], path='rotation'))])]
        g.json['asset']['generator'] = 'TownCoded scripts/scenery'
        path = os.path.join(out, self.name + '.glb')
        os.makedirs(os.path.dirname(path), exist_ok=True)
        g.write(path)
        lo, hi = self.box_of()
        print(f'{self.name}: {total} triangles, {len(kinds)} materials, box {np.round(lo, 2)} {np.round(hi, 2)}')


def linear(c):
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def facing(V, T, crease):
    """Normals: soft where the surface bends gently, sharp at the corners. Also how much each point sticks out."""
    c = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    area = np.linalg.norm(c, axis=1)
    T, c, area = T[area > 1e-14], c[area > 1e-14], area[area > 1e-14]
    n = c / area[:, None]
    n_v = len(V)
    f = np.tile(np.arange(len(T)), 3)
    v = T.T.ravel()
    A = sparse.csr_matrix((np.ones(len(f)), (np.arange(len(f)), v)), (len(f), n_v))
    pairs = (A @ A.T).tocoo()  # corners that share a point
    i, j = pairs.row, pairs.col
    ok = (n[f[i]] * n[f[j]]).sum(1) > np.cos(np.radians(crease)) - 1e-9
    i, j = i[ok], j[ok]
    N = np.zeros((len(f), 3))
    np.add.at(N, i, c[f[j]])
    N = unit(N)
    soft = unit(sparse.csr_matrix((np.ones(len(f)), (v, np.arange(len(f)))), (n_v, len(f))) @ c[f])
    # Sticking out: the neighbours are below.
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]], T[:, [1, 0]], T[:, [2, 1]], T[:, [0, 2]]])
    d = -(soft[e[:, 0]] * unit(V[e[:, 1]] - V[e[:, 0]])).sum(1)
    bump = np.bincount(e[:, 0], d, n_v) / np.maximum(np.bincount(e[:, 0], minlength=n_v), 1)
    key = np.column_stack([v, np.round(N * 400).astype(int)])
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return V[v[first]], inv.ravel().reshape(3, -1).T, N[first], bump[v[first]]


# --- shade in the folds -------------------------------------------------------------------------------------------------

@njit(parallel=True, fastmath=True)
def _march(P, N, grid, lo, vox, dirs, reach):
    out = np.ones(len(P))
    nx, ny, nz = grid.shape
    for i in prange(len(P)):
        hit = 0.0; all_ = 0.0
        for j in range(len(dirs)):
            d = dirs[j]
            c = d[0] * N[i, 0] + d[1] * N[i, 1] + d[2] * N[i, 2]
            if c < .10:
                continue
            all_ += c
            t = 2.0 * vox
            while t < reach:
                a = int((P[i, 0] + N[i, 0] * vox * 1.4 + d[0] * t - lo[0]) / vox)
                b = int((P[i, 1] + N[i, 1] * vox * 1.4 + d[1] * t - lo[1]) / vox)
                e = int((P[i, 2] + N[i, 2] * vox * 1.4 + d[2] * t - lo[2]) / vox)
                if a < 0 or b < 0 or e < 0 or a >= nx or b >= ny or e >= nz:
                    break
                if grid[a, b, e]:
                    hit += c * (1 - t / reach) ** .7
                    break
                t += vox * .85
        out[i] = 1 - hit / max(all_, 1e-6)
    return out


@njit
def _fill(grid, lo, vox, V, T):
    for t in range(len(T)):
        a, b, c = V[T[t, 0]], V[T[t, 1]], V[T[t, 2]]
        e = max(np.abs(b - a).max(), np.abs(c - a).max(), np.abs(c - b).max())
        n = max(1, int(np.ceil(e / (vox * .7))))
        for i in range(n + 1):
            for j in range(n + 1 - i):
                p = a + (b - a) * (i / n) + (c - a) * (j / n)
                k = ((p - lo) / vox).astype(np.int64)
                grid[k[0], k[1], k[2]] = 1


def shade(bits, reach, ground):
    V = np.concatenate([b['V'] for b in bits])
    lo, hi = V.min(0), V.max(0)
    size = (hi - lo).max()
    vox = size / 110
    lo, hi = lo - vox * 4, hi + vox * 4
    grid = np.zeros(np.ceil((hi - lo) / vox).astype(int) + 1, np.uint8)
    for b in bits:
        if b['ao'] > 0:
            _fill(grid, lo, vox, b['V'], b['T'])
    if ground:
        grid[:, :4, :] = 1
    k = np.arange(80) + .5
    phi, th = np.arccos(1 - 2 * k / 80), PI * (1 + 5 ** .5) * k
    dirs = np.stack([np.cos(th) * np.sin(phi), np.cos(phi), np.sin(th) * np.sin(phi)], 1)
    for b in bits:
        b['shade'] = _march(b['V'], b['N'], grid, lo, vox, dirs, reach * size)


# --- leaves --------------------------------------------------------------------------------------------------------------

def leaves(centers, radii, count, size, seed=0, shape='leaf', droop=.25, tilt=.55, shell=(.86, 1.06), up=.12, skip_below=-.55, round_=.55):
    """
    Leaves lying on the skin of soft balls. Gives (points, triangles, facing, paint data): the facing is the one of the ball,
    so the crown takes the light as a cloud and not as a thousand mirrors. Data: height in the crown, height in the ball, a chance.
    """
    rng = np.random.default_rng(seed)
    centers, radii = np.atleast_2d(np.asarray(centers, float)), np.asarray(radii, float)
    radii = np.broadcast_to(radii[:, None] if radii.ndim == 1 and len(radii) == len(centers) else radii, (len(centers), 3))
    weight = (radii[:, 0] * radii[:, 2] + radii[:, 0] * radii[:, 1]) / 2
    share = np.round(count * weight / weight.sum()).astype(int)
    P, D, B = [], [], []
    for i, n in enumerate(share):
        k = np.arange(int(n * 1.7)) + .5
        d = np.stack([np.cos(PI * (1 + 5 ** .5) * k) * np.sqrt(1 - (1 - 2 * k / len(k)) ** 2), 1 - 2 * k / len(k), np.sin(PI * (1 + 5 ** .5) * k) * np.sqrt(1 - (1 - 2 * k / len(k)) ** 2)], 1)
        d = unit(d + rng.normal(size=d.shape) * .10)
        d = d[d[:, 1] > skip_below]
        p = centers[i] + d * radii[i] * rng.uniform(*shell, (len(d), 1))
        # Not inside another ball.
        inside = np.zeros(len(p), bool)
        for j in range(len(centers)):
            if j != i:
                inside |= (((p - centers[j]) / (radii[j] * .90)) ** 2).sum(1) < 1
        P.append(p[~inside]); D.append(d[~inside]); B.append(np.full((~inside).sum(), i))
    P, D, B = np.concatenate(P), np.concatenate(D), np.concatenate(B)
    if len(P) > count:
        pick = np.sort(rng.permutation(len(P))[:count])
        P, D, B = P[pick], D[pick], B[pick]
    n = len(P)
    out = unit(D / radii[B])
    face = unit(out + rng.normal(size=(n, 3)) * tilt * .5 + [0, up, 0])
    # The tip hangs down and outwards.
    side = unit(np.cross(face, rng.normal(size=(n, 3)) + np.array([0, .001, 0])))
    down = np.array([0, -1, 0]) + out * .6
    tip = unit(down - face * (down * face).sum(1, keepdims=True) + side * rng.uniform(-.9, .9, (n, 1)))
    wide = np.cross(face, tip)
    s = size * rng.uniform(.75, 1.25, (n, 1))
    forms = {
        # along the leaf, across, away from the ball
        'leaf': ([[-.5, 0, 0], [.02, .36, .10], [.62, 0, -droop], [.02, -.36, .10]], [[0, 3, 2], [0, 2, 1]]),
        # The same with a round belly, for crowns seen from near.
        'oval': ([[-.5, 0, 0], [-.12, .27, .09], [.28, .23, .06], [.62, 0, -droop], [.28, -.23, .06], [-.12, -.27, .09]], [[0, 5, 1], [5, 4, 1], [4, 2, 1], [4, 3, 2]]),
        'needle': ([[-.4, .16, 0], [.75, 0, -droop], [-.4, -.16, 0]], [[0, 2, 1]]),
        'flower': ([[0, 0, .05]] + [[np.cos(a) * r, np.sin(a) * r, .14 if r > .3 else .05] for a, r in ((i * TAU / 10, .52 if i % 2 == 0 else .22) for i in range(10))], [[0, i + 1, (i + 1) % 10 + 1] for i in range(10)]),
        # A cherry flower: five round petals, the heart in point 0.
        'cherry': ([[0, 0, .02]] + [[np.cos(a) * r, np.sin(a) * r, h] for a, r, h in (((i // 3 + (0, .24, .76)[i % 3]) * TAU / 5, (.30, .52, .52)[i % 3], (.05, .13, .13)[i % 3]) for i in range(15))], [[0, i + 1, (i + 1) % 15 + 1] for i in range(15)]),
        'maple': ([[-.18, 0, 0]] + [[np.cos(a) * r, np.sin(a) * r, -r * droop * .6] for a, r in ((-2.5, .34), (-1.75, .20), (-1.15, .52), (-.6, .24), (0, .66), (.6, .24), (1.15, .52), (1.75, .20), (2.5, .34))], [[0, i + 1, i + 2] for i in range(8)]),
        'petal5': ([[0, 0, .03]] + [[np.cos(a) * .5, np.sin(a) * .5, .12] for a in (i * TAU / 5 for i in range(5))], [[0, i + 1, (i + 1) % 5 + 1] for i in range(5)]),
    }
    pts, tri = np.array(forms[shape][0], float), np.array(forms[shape][1])
    V = P[:, None] + (tip[:, None] * pts[None, :, :1] + wide[:, None] * pts[None, :, 1:2] + face[:, None] * pts[None, :, 2:]) * s[:, None]
    T = (tri[None] + (np.arange(n) * len(pts))[:, None, None]).reshape(-1, 3)
    m = len(pts)
    V = V.reshape(-1, 3)
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    if (np.cross(b - a, c - a) * np.repeat(face, len(tri), 0)).sum() < 0:
        T = T[:, ::-1]
    whole = unit(P - centers.mean(0) - [0, -np.ptp(P[:, 1]) * .15, 0])
    N = unit(out * round_ + whole * (.75 - round_ * .5) + face * .35)
    crown = (P[:, 1] - P[:, 1].min()) / (np.ptp(P[:, 1]) + 1e-9)
    along = np.tile(pts[:, 0], n)
    rep = lambda x: np.repeat(x, m, 0)
    data = dict(crown=rep(crown), ball=rep(D[:, 1] * .5 + .5), chance=rep(rng.random(n)), along=along, middle=np.tile(np.arange(m) == 0, n), index=rep(B))
    return V, T, rep(N), data


def foliage(model, centers, radii, count, size, dark, mid, light, seed=0, material='leaf', core=.90, core_detail=1, spots=None, glow=None, **more):
    """A whole crown: a dark heart that hides the sky and the leaves on it, darker below and inside, lit above."""
    centers, radii = np.atleast_2d(np.asarray(centers, float)), np.asarray(radii, float)
    R = np.broadcast_to(radii[:, None] if radii.ndim == 1 and len(radii) == len(centers) else radii, (len(centers), 3))
    dark, mid, light = tone(dark), tone(mid), tone(light)
    for i, (c, r) in enumerate(zip(centers, R)):
        V, T = ico(core_detail)
        V = V * (1 + (noise(V + i * 2.3 + seed, 1.7) - .5)[:, None] * .3)
        model.put((V, T), fade(mix(dark, mid, .55), dark * .82, a=.1, b=.95), material, at=c, size=r * core, crease=180, ao=.5, edge=0, glow=glow)
    V, T, N, d = leaves(centers, R, count, size, seed, **more)
    k = np.clip(d['crown'] * .30 + d['ball'] * .82 + (d['chance'] - .5) * .26 - .08, 0, 1)
    C = mix(mix(np.broadcast_to(dark, V.shape), np.broadcast_to(mid, V.shape), smooth(0, .5, k)), np.broadcast_to(light, V.shape), smooth(.48, 1.0, k))
    C = C * (1 + (d['along'] * .16)[:, None])
    if spots:  # some leaves of another colour: (colour, share)
        for c, share in spots:
            C = np.where((np.modf(d['chance'] * 7.31)[0] < share)[:, None], mix(np.broadcast_to(tone(c), V.shape), C, .25), C)
    bit = dict(V=V, T=T, N=N, C=C, material=material, glow=None if glow is None else tone(glow), ao=.55)
    model.bits.append(bit)
    return d


# --- sprays: many leaves painted on one square --------------------------------------------------------------------------

# The squares of three/leafAtlas.ts, 4 by 2. The last one is full.
TILES = dict(blossom=0, cherry=1, leaf=2, maple=3, fir=4, small=5, needles=6)
SOLID = (3.5 / 4, 1.5 / 2)


def corner(tile, u, v):
    """Place on the picture: u from left to right, v from the top (the tip) to the bottom (the stalk)."""
    k = TILES[tile]
    return np.stack([(k % 4 + .01 + np.asarray(u, float) * .98) / 4, (k // 4 + .01 + np.asarray(v, float) * .98) / 2], -1)


def cloud_points(centers, radii, count, seed, shell=(.86, 1.0), skip_below=-.85, buried=.86):
    """Places on the skin of a heap of balls, none inside another ball: (points, outwards, ball)."""
    rng = np.random.default_rng(seed)
    centers, radii = np.asarray(centers, float), np.asarray(radii, float)
    weight = (radii[:, 0] * radii[:, 2] + radii[:, 0] * radii[:, 1]) / 2
    P, D, B = [], [], []
    for i, n in enumerate(np.maximum(1, np.round(count * 1.6 * weight / weight.sum())).astype(int)):
        k = np.arange(n) + .5
        y = 1 - 2 * k / n
        d = np.stack([np.cos(PI * (1 + 5 ** .5) * k) * np.sqrt(1 - y * y), y, np.sin(PI * (1 + 5 ** .5) * k) * np.sqrt(1 - y * y)], 1)
        d = unit(d + rng.normal(size=d.shape) * .12)
        d = d[d[:, 1] > skip_below]
        p = centers[i] + d * radii[i] * rng.uniform(*shell, (len(d), 1))
        inside = np.zeros(len(p), bool)
        for j in range(len(centers)):
            if j != i:
                inside |= (((p - centers[j]) / (radii[j] * buried)) ** 2).sum(1) < 1
        P.append(p[~inside]); D.append(d[~inside]); B.append(np.full((~inside).sum(), i))
    P, D, B = np.concatenate(P), np.concatenate(D), np.concatenate(B)
    if len(P) > count:
        pick = np.sort(rng.permutation(len(P))[:count])
        P, D, B = P[pick], D[pick], B[pick]
    return P, unit(D / radii[B]), B


def sprays(model, centers, radii, count, size, tile, dark, mid, light, seed=0, lean=.55, bend=.26, core=.80, core_detail=2, skip_below=-.85, shell=(.80, .98), material='fronds', glow=None, top=1.0, spots=None, heap=None, hang=0.0, ao=.55, inside=None):
    """
    A crown made of clouds. Each spray is a square bent around its cloud and leaning at random, so the edge of the crown is made of leaves.
    The light is the one of the clouds and of the whole crown together: soft, darker below and inside.
    """
    rng = np.random.default_rng(seed + 77)
    centers, radii = np.atleast_2d(np.asarray(centers, float)), np.asarray(radii, float)
    radii = np.broadcast_to(radii[:, None] if radii.ndim == 1 and len(radii) == len(centers) else radii, (len(centers), 3))
    dark, mid, light = tone(dark), tone(mid), tone(light)
    for i, (c, r) in enumerate(zip(centers, radii)):
        V, T = ico(core_detail)
        V = V * (1 + (noise(V + i * 2.3 + seed, 1.9) - .5)[:, None] * .35)
        model.put((V, T), fade(*((mix(dark, mid, .50), dark * .80) if inside is None else (tone(inside), tone(inside) * .7)), a=.15, b=.95), material, at=c, size=r * core, crease=180, ao=.6, edge=0, glow=glow)
    P, out, B = cloud_points(centers, radii, count, seed, shell, skip_below)
    n = len(P)
    face = unit(out + rng.normal(size=(n, 3)) * lean * .6)
    a = rng.normal(size=(n, 3)) if not hang else np.array([0, 1, 0]) + rng.normal(size=(n, 3)) * (1 - hang)
    up = unit(a - face * (a * face).sum(1, keepdims=True))
    side = np.cross(up, face)
    s = size * rng.uniform(.80, 1.22, (n, 1))
    # Three by two corners: the middle stands out, the sides fold back around the cloud.
    U, W = np.array([0, .5, 1, 0, .5, 1]), np.array([0, 0, 0, 1, 1, 1])
    X, Y, Z = (U - .5) * 2, (.5 - W) * 2, np.where(U == .5, 0, -bend)
    V = (P[:, None] + (side[:, None] * X[None, :, None] + up[:, None] * Y[None, :, None] + face[:, None] * Z[None, :, None]) * s[:, None] * .5).reshape(-1, 3)
    T = (np.array([[0, 3, 1], [1, 3, 4], [1, 4, 2], [2, 4, 5]])[None] + (np.arange(n) * 6)[:, None, None]).reshape(-1, 3)
    mirror = rng.random(n) < .5
    uv = corner(tile, np.where(mirror[:, None], 1 - U[None], U[None]).ravel(), np.tile(W, n))
    heap = centers.mean(0) - [0, np.ptp(P[:, 1]) * .12, 0] if heap is None else np.asarray(heap, float)
    rep = lambda x: np.repeat(x, 6, 0)
    # The facing goes with the place of each corner, not with the square: a crown and not a thousand mirrors.
    own = unit((V - rep(centers[B])) / rep(radii[B]))
    N = unit(own * .62 + unit(V - heap) * .42 + [0, .10, 0])
    lo, hi = (centers - radii)[:, 1].min(), (centers + radii)[:, 1].max()
    ball = own[:, 1] * .5 + .5
    crown = (V[:, 1] - lo) / (hi - lo)
    k = np.clip(crown * .26 + ball * .80 + rep(rng.random(n) - .5) * .13 + (noise(V + seed, 2.6 / size * .3) - .5) * .30 - .05, 0, 1) * top
    C = mix(mix(np.broadcast_to(dark, V.shape), np.broadcast_to(mid, V.shape), smooth(0, .50, k)), np.broadcast_to(light, V.shape), smooth(.46, 1.0, k))
    for c, share in spots or []:
        C = np.where(rep(rng.random(n) < share)[:, None], mix(np.broadcast_to(tone(c), V.shape), C, .35), C)
    model.bits.append(dict(V=V, T=T, N=N, C=C, UV=uv, material=material, glow=None if glow is None else tone(glow), ao=ao))


def timber(model, limbs, roots=(), c='#a97f68', dark='#5f4038', light='#d3ab8b', voxel=.02, triangles=5000, seed=0, k=.05, width=.05, long=.45, deep=.02, moss=0.0, material='wood', floor=-.03):
    """
    A trunk and its boughs melted into one skin, with bark that runs along each of them. `limbs`: pairs (points, radii).
    `width`, `long`: size of the furrows; `deep`: how much they are cut in. Nothing goes under `floor`.
    """
    clay = Clay()
    for points, radii in [*limbs, *(roots or ())]:
        q = spline(np.column_stack([np.asarray(points, float), radii]), max(4, len(points) * 3 - 2))
        clay.limb(q[:, :3], q[:, 3], k)
    rng = np.random.default_rng(seed)
    V, T = clay.skin(voxel, 10 ** 9)

    def bark(V, N):
        F = clay.flow(V, N, k * .8)
        line, fine = strands(V + seed * 3.1, F, width, long), strands(V + seed * 5.3 + 7, F, width * .42, long * .5)
        return np.clip((line - .5) * 1.7 + (fine - .5) * .7 + .5, 0, 1), noise(V + seed, .2 / width)

    # Cut first, made lighter after: the triangles go where the furrows are.
    N = clay.normals(V, voxel * .5)
    furrow, lump = bark(V, N)
    V = V + N * ((furrow - .55) * deep + (lump - .5) * deep * 1.2)[:, None]
    if len(T) > triangles:
        import fast_simplification
        V, T = fast_simplification.simplify(V.astype(np.float32), T.astype(np.int32), target_reduction=1 - triangles / len(T), agg=6)
        V, T = V.astype(float), T.reshape(-1, 3)
        used, T = np.unique(T, return_inverse=True)
        V, T = V[used], T.reshape(-1, 3)
    N = clay.normals(V, voxel * .5)
    furrow, lump = bark(V, N)
    V[:, 1] = np.maximum(V[:, 1], floor)
    c, dark, light = tone(c), tone(dark), tone(light)
    q = np.clip(furrow * .95 + (lump - .5) * .4 + .02, 0, 1)
    C = mix(mix(np.broadcast_to(dark, V.shape), np.broadcast_to(c, V.shape), smooth(.12, .58, q)), np.broadcast_to(light, V.shape), smooth(.62, 1.05, q) * .75)
    if moss:
        g = smooth(1.0 - moss, 1.35 - moss, N[:, 1] * .42 + noise(V + seed + 3, 3.1) * .62 + smooth(1.0, 0, V[:, 1] / (np.ptp(V[:, 1]) * .3)) * .32)
        C = mix(C, mix(np.broadcast_to(tone('#5d7a35'), V.shape), np.broadcast_to(tone('#a3b85a'), V.shape), furrow), g * .9)
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    n = np.zeros_like(V)
    for i in range(3):
        np.add.at(n, T[:, i], f)
    model.bits.append(dict(V=V, T=T, N=unit(n), C=C, material=material, glow=None, ao=.75))
    return clay


def root_limbs(radius, count, seed, reach=2.0, thick=.40, spread=.35):
    """Roots that leave the foot of a trunk and dive into the grass."""
    rng = np.random.default_rng(seed)
    out = []
    for i in range(count):
        a = TAU * (i + rng.uniform(-.28, .28)) / count
        d, e = np.array([np.sin(a), 0, np.cos(a)]), np.array([np.cos(a), 0, -np.sin(a)]) * rng.uniform(-spread, spread)
        l, t = radius * reach * rng.uniform(.75, 1.2), radius * thick * rng.uniform(.8, 1.2)
        out.append(([d * radius * .35 + [0, radius * 1.15, 0], d * radius * .95 + [0, radius * .34, 0], d * l * .85 + e * l * .5 + [0, radius * .05, 0], d * l * 1.2 + e * l * 1.1 - [0, radius * .22, 0]], [t * 1.1, t, t * .72, t * .35]))
    return out

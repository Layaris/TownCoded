"""
Sculpts the mounts: a creature is a list of soft shapes (signed distances) joined smoothly, so the skin is one
continuous surface with no seams. From it come the mesh, its bones and weights, and the painted textures (colour,
relief of fur or scales, faint glow). Everything is numbers: run the script of a mount again and it comes out the same.

  python -m venv v && v/bin/pip install numpy scipy scikit-image xatlas fast-simplification pillow numba
  v/bin/python scripts/mounts/fox.py out/

Axes: +z is forward, +y up, sizes in tiles. See README.md in this folder.
"""
import io, json, struct
import numpy as np
from numba import njit, prange
from skimage import measure
from scipy import sparse
from PIL import Image
import fast_simplification, xatlas

CONE, BALL, GON = 0, 1, 2
JOIN, CUT = 0, 1
W = 32  # numbers per shape


# --- shapes -----------------------------------------------------------------------------------------------------------

@njit(fastmath=True, inline='always')
def _one(q, x, y, z):
    """Distance from a point to one shape, and how far along its axis it is (0..1)."""
    if q[0] == CONE:
        ax, ay, az, bx, by, bz, r1, r2 = q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8]
        s = q[14]
        if s != 1.0:  # squashed along a direction: leaves, ears, fins
            d = ((x - ax) * q[11] + (y - ay) * q[12] + (z - az) * q[13]) * (1.0 / s - 1.0)
            x += d * q[11]; y += d * q[12]; z += d * q[13]
        dx, dy, dz = bx - ax, by - ay, bz - az
        px, py, pz = x - ax, y - ay, z - az
        l2 = dx * dx + dy * dy + dz * dz
        t = (px * dx + py * dy + pz * dz) / l2
        # A round cone: the closest point slides along the axis with the slope of the radii.
        l = np.sqrt(l2)
        gx, gy, gz = px - t * dx, py - t * dy, pz - t * dz
        g = np.sqrt(gx * gx + gy * gy + gz * gz)
        k = (r1 - r2) / l
        if abs(k) < 0.999:
            t = t - g * k / (np.sqrt(1 - k * k) * l)
        t = min(1.0, max(0.0, t))
        ex, ey, ez = px - t * dx, py - t * dy, pz - t * dz
        return (np.sqrt(ex * ex + ey * ey + ez * ez) - (r1 + (r2 - r1) * t)) * min(1.0, s), t
    x -= q[1]; y -= q[2]; z -= q[3]
    u = (q[15] * x + q[16] * y + q[17] * z)
    v = (q[18] * x + q[19] * y + q[20] * z)
    w = (q[21] * x + q[22] * y + q[23] * z)
    a, b, c = q[4], q[5], q[6]
    if q[0] == GON:
        # A block with flat sides, straight or narrower above: cut stone, roofs, pedestals.
        n, r = q[8], q[7]
        t = min(1.0, max(0.0, (v + b) / (2 * b)))
        turn_ = 2 * np.pi / n
        ang = np.arctan2(u, w)
        ang = ang - turn_ * np.floor(ang / turn_ + .5)
        side = np.sqrt(u * u + w * w) * np.cos(ang)
        lean = (a - c) / (2 * b)
        d1 = (side - (a + (c - a) * (v + b) / (2 * b))) / np.sqrt(1 + lean * lean) + r
        d2 = abs(v) - b + r
        return min(max(d1, d2), 0.0) + np.sqrt(max(d1, 0.0) ** 2 + max(d2, 0.0) ** 2) - r, t
    k0 = np.sqrt((u / a) ** 2 + (v / b) ** 2 + (w / c) ** 2)
    k1 = np.sqrt((u / (a * a)) ** 2 + (v / (b * b)) ** 2 + (w / (c * c)) ** 2)
    if k1 < 1e-9:
        return -min(a, b, c), 0.5
    return k0 * (k0 - 1.0) / k1, 0.5


@njit(fastmath=True, inline='always')
def _smin(a, b, k):
    if k <= 0:
        return min(a, b)
    h = max(k - abs(a - b), 0.0) / k
    return min(a, b) - h * h * h * k / 6.0


@njit(parallel=True, fastmath=True)
def field(P, Q):
    out = np.empty(len(P))
    for i in prange(len(P)):
        x, y, z = P[i]
        d = 1e3
        for j in range(len(Q)):
            q = Q[j]
            # Far shapes cannot change anything here.
            if q[10] == JOIN:
                e = _one(q, x, y, z)[0]
                d = _smin(d, e, q[9])
            else:
                e = _one(q, x, y, z)[0]
                d = -_smin(-d, e, q[9])
        out[i] = d
    return out


@njit(parallel=True, fastmath=True)
def _flow(P, Q, sigma):
    out = np.zeros((len(P), 3))
    for i in prange(len(P)):
        x, y, z = P[i]
        for j in range(len(Q)):
            q = Q[j]
            if q[10] != JOIN:
                continue
            w = np.exp(-max(_one(q, x, y, z)[0], -0.02) / sigma) * q[27]
            out[i, 0] += w * q[24]; out[i, 1] += w * q[25]; out[i, 2] += w * q[26]
    return out


@njit(parallel=True, fastmath=True)
def _weights(P, Q, bones, sigma):
    """How much each bone moves each point: by closeness to the shapes the bone carries."""
    out = np.zeros((len(P), bones))
    for i in prange(len(P)):
        x, y, z = P[i]
        for j in range(len(Q)):
            q = Q[j]
            if q[10] != JOIN or q[28] < 0:
                continue
            d, t = _one(q, x, y, z)
            w = np.exp(-max(d, -0.03) / sigma)
            t = t * t * (3 - 2 * t)
            out[i, int(q[28])] += w * (1 - t)
            out[i, int(q[29])] += w * t
        s = out[i].sum()
        out[i] /= s if s > 0 else 1
    return out


# --- noise ------------------------------------------------------------------------------------------------------------

@njit(fastmath=True, inline='always')
def _hash(x, y, z):
    h = (x * 374761393 + y * 668265263 + z * 2147483647) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffff) / 65535.0


@njit(fastmath=True, inline='always')
def _noise(x, y, z):
    i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
    u, v, w = x - i, y - j, z - k
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w)
    a = _hash(i, j, k) * (1 - u) + _hash(i + 1, j, k) * u
    b = _hash(i, j + 1, k) * (1 - u) + _hash(i + 1, j + 1, k) * u
    c = _hash(i, j, k + 1) * (1 - u) + _hash(i + 1, j, k + 1) * u
    d = _hash(i, j + 1, k + 1) * (1 - u) + _hash(i + 1, j + 1, k + 1) * u
    return (a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w


@njit(parallel=True, fastmath=True)
def noise(P, f):
    out = np.empty(len(P))
    for i in prange(len(P)):
        out[i] = _noise(P[i, 0] * f + 31.7, P[i, 1] * f + 11.3, P[i, 2] * f + 57.1)
    return out


@njit(parallel=True, fastmath=True)
def _strands(P, F, width, length, steps):
    """Hair: noise smeared along the direction the fur lies in."""
    out = np.empty(len(P))
    f = 1.0 / width
    for i in prange(len(P)):
        s = 0.0
        for n in range(steps):
            t = (n / (steps - 1) - 0.5) * length
            x, y, z = (P[i, 0] + F[i, 0] * t) * f, (P[i, 1] + F[i, 1] * t) * f, (P[i, 2] + F[i, 2] * t) * f
            # Turned, so the grid of the noise never lines up with the body.
            s += _noise(.53 * x + .62 * y - .58 * z + 71.3, -.76 * x + .65 * y + .02 * z + 23.9, .39 * x + .43 * y + .81 * z + 5.5)
        out[i] = s / steps
    return out


def strands(P, F, width, length):
    steps = max(6, int(length / width * 1.8))
    # More steps, less contrast: brought back to the same spread.
    return np.clip((_strands(P, F, width, length, steps) - .5) * .62 * np.sqrt(length / width) + .5, 0, 1)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t)
    return a + (b - a) * (t[..., None] if np.ndim(a) and np.ndim(t) else t)


def rgb(h):
    """A colour as the eye sees it (sRGB, 0..1)."""
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# --- the creature -----------------------------------------------------------------------------------------------------

class Creature:
    def __init__(self, name):
        self.name = name
        self.rows, self.tags = [], []
        self.bones, self.parents, self.heads = [], [], []
        self.extra = []
        self.fold = (.34, .50, .56)

    # bones: rest pose without rotations, so in the game every bone turns around the axes of the world.
    def bone(self, name, parent, at):
        self.bones.append(name)
        self.parents.append(self.bones.index(parent) if parent else -1)
        self.heads.append(np.asarray(at, float))
        return name

    def at(self, bone):
        return self.heads[self.bones.index(bone)]

    def _add(self, kind, body, k, op, tag, bones, flow, hair, squash=None):
        q = np.zeros(W)
        q[0] = kind
        q[1:1 + len(body)] = body
        q[9], q[10] = k, op
        q[11:14] = unit(squash[0]) if squash else (1, 0, 0)
        q[14] = squash[1] if squash else 1.0
        q[24:27] = unit(flow)
        q[27] = hair
        i = [self.bones.index(b) for b in (bones if isinstance(bones, (tuple, list)) else (bones, bones))] if bones else (-1, -1)
        q[28], q[29] = i
        self.rows.append(q)
        self.tags.append(tag)

    def cone(self, a, b, r1, r2, bones, k=.08, tag='', op=JOIN, squash=None, flow=None, hair=1.0, mirror=False):
        """From a (radius r1) to b (radius r2). `mirror` makes the twin on the other side (bones ending in L become R)."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        self._add(CONE, (*a, *b, r1, r2), k, op, tag, bones, b - a if flow is None else flow, hair, squash)
        if mirror:
            m = np.array([-1, 1, 1])
            self.cone(a * m, b * m, r1, r2, _twin(bones), k, tag, op, (np.asarray(squash[0]) * m, squash[1]) if squash else None,
                      None if flow is None else np.asarray(flow) * m, hair)

    def ball(self, c, r, bones, k=.08, tag='', op=JOIN, turn=(0, 0, 0), flow=(0, 0, -1), hair=1.0, mirror=False):
        """An ellipsoid with radii r (x, y, z), turned by degrees around x, y, z."""
        c = np.asarray(c, float)
        r = np.broadcast_to(np.asarray(r, float), 3)
        x, y, z = np.radians(turn)
        X = np.array([[1, 0, 0], [0, np.cos(x), -np.sin(x)], [0, np.sin(x), np.cos(x)]])
        Y = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
        Z = np.array([[np.cos(z), -np.sin(z), 0], [np.sin(z), np.cos(z), 0], [0, 0, 1]])
        self._add(BALL, (*c, *r), k, op, tag, bones, flow, hair)
        self.rows[-1][15:24] = (Y @ X @ Z).T.ravel()
        if mirror:
            m = np.array([-1, 1, 1])
            self.ball(c * m, r, _twin(bones), k, tag, op, (turn[0], -turn[1], -turn[2]), np.asarray(flow) * m, hair)

    def gon(self, c, low, half, high, sides, bones, k=.02, tag='', op=JOIN, turn=(0, 0, 0), round=.02, hair=1.0, mirror=False):
        """A block with `sides` flat sides: as wide as `low` at its foot and `high` on top (from the middle to the middle of a side), `half` its height. Its corners are `round`."""
        self.ball(c, (low, half, high), bones, k, tag, op, turn, (0, -1, 0), hair)
        self.rows[-1][0], self.rows[-1][7], self.rows[-1][8] = GON, round, sides
        if mirror:
            m = np.array([-1, 1, 1])
            self.gon(np.asarray(c, float) * m, low, half, high, sides, _twin(bones), k, tag, op, (turn[0], -turn[1], -turn[2]), round, hair)

    def chain(self, points, radii, bones, k=.08, tag='', squash=None, flow=None, hair=1.0, mirror=False):
        """A bent limb: one cone between each pair of points; bones[i] sits at points[i]."""
        for i in range(len(points) - 1):
            b = (bones[min(i, len(bones) - 1)], bones[min(i + 1, len(bones) - 1)])
            self.cone(points[i], points[i + 1], radii[i], radii[i + 1], b, k, tag, JOIN, squash, flow, hair, mirror)

    def grow(self, tags, bones, pivot, by):
        """Makes a finished part (the head) bigger around a point. Its paint can keep the old measures: see `shrunk`."""
        self.grown = (tags, np.asarray(pivot, float), by)
        for q, t in zip(self.rows, self.tags):
            if t not in tags:
                continue
            q[1:4] = pivot + (q[1:4] - pivot) * by
            q[4:7] = pivot + (q[4:7] - pivot) * by if q[0] == CONE else q[4:7] * by
            q[7:10] *= by
        for i, b in enumerate(self.bones):
            if b in bones:
                self.heads[i] = pivot + (self.heads[i] - pivot) * by

    def shrunk(self, P):
        """The points as they were before `grow`, near the grown part."""
        tags, pivot, by = self.grown
        near = smooth(.10, .03, self.near(P, *tags))[:, None]
        return P + (pivot + (P - pivot) / by - P) * near

    @property
    def Q(self):
        return np.array(self.rows)

    def near(self, P, *tags):
        """Distance to the shapes with these tags alone: what the paint uses to know where it is."""
        return field(P, np.array([r * np.where(np.arange(W) == 9, 0, 1) for r, t in zip(self.rows, self.tags) if t in tags and r[10] == JOIN]))

    def normals(self, P, e=.004):
        n = np.stack([field(P + d, self.Q) - field(P - d, self.Q) for d in np.eye(3) * e], 1)
        return unit(n)

    def flow(self, P, N, sigma=.05):
        f = _flow(P, self.Q, sigma)
        f -= N * (f * N).sum(1, keepdims=True)
        return unit(f)

    # -- mesh

    def mesh(self, voxel=.016, triangles=16000, clump=None, pad=.08, smooth_weights=14, sigma=.05, keep=None):
        Q = self.Q
        lo, hi = np.full(3, 1e9), np.full(3, -1e9)
        for q in Q:
            if q[10] != JOIN:
                continue
            pts = [(q[1:4], q[7]), (q[4:7], q[8])] if q[0] == CONE else [(q[1:4], max(q[4:7]) * (1.45 if q[0] == GON else 1))]
            for c, r in pts:
                lo, hi = np.minimum(lo, c - r), np.maximum(hi, c + r)
        lo, hi = lo - pad, hi + pad
        n = np.ceil((hi - lo) / voxel).astype(int) + 1
        axes = [lo[i] + np.arange(n[i]) * voxel for i in range(3)]
        grid = np.stack(np.meshgrid(*axes, indexing='ij'), -1).reshape(-1, 3)
        F = field(grid, Q).reshape(n)
        V, T, _, _ = measure.marching_cubes(F, 0, spacing=(voxel,) * 3)
        V, T = V + lo, T[:, ::-1].copy()
        # Only the pieces that belong to the body: no crumbs.
        g = sparse.csr_matrix((np.ones(len(T) * 3), (T.ravel(), np.roll(T, 1, 1).ravel())), (len(V),) * 2)
        count, label = sparse.csgraph.connected_components(g, False)
        big = np.bincount(label) > 400
        T = T[big[label[T[:, 0]]]]
        if clump:
            N = self.normals(V)
            V = V + N * (clump(self, V, N))[:, None]
        V, T = V.astype(np.float32), T.astype(np.int32)
        if len(T) > triangles:
            V, T = fast_simplification.simplify(V, T, target_reduction=1 - triangles / len(T), agg=4)
        used, T = np.unique(T, return_inverse=True)
        V, T = V[used].astype(float), T.reshape(-1, 3)
        N = _vertex_normals(V, T)
        if (N * self.normals(V)).sum() < 0:
            T, N = T[:, ::-1].copy(), -N
        skin = _weights(V, Q, len(self.bones), sigma)
        A = sparse.csr_matrix((np.ones(len(T) * 6), (np.concatenate([T, np.roll(T, 1, 1)]).ravel(), np.concatenate([np.roll(T, 1, 1), T]).ravel())), (len(V),) * 2)
        A.data[:] = 1
        A = sparse.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
        for _ in range(smooth_weights):
            skin = .5 * skin + .5 * (A @ skin)
        if keep is not None:
            skin = keep(V, skin)
        self.V, self.T, self.N, self.skin = V, T, N, skin
        print(f'{self.name}: {len(V)} vertices, {len(T)} triangles, {len(self.bones)} bones, box {np.round(V.min(0), 2)} {np.round(V.max(0), 2)}')
        return self

    # -- textures

    def bake(self, paint, relief=None, size=1024, glow=None, glow_size=512, looks=None):
        """
        paint(c, P, N, F) -> colours; relief(c, P, N, F) -> height in tiles; glow(...) -> 0..1 colours or None.
        `looks`: more paints on the same shape (the last stage of growth), each saved as its own picture.
        """
        at = xatlas.Atlas()
        at.add_mesh(self.V.astype(np.float32), self.T.astype(np.uint32), self.N.astype(np.float32))
        co, po = xatlas.ChartOptions(), xatlas.PackOptions()
        co.max_iterations, co.normal_seam_weight, co.max_cost = 2, .5, 4.0
        po.resolution, po.padding, po.bruteForce = size, 3, False
        at.generate(co, po)
        remap, tris, uv = at[0]
        self.V, self.N, self.skin, self.T, self.uv = self.V[remap], self.N[remap], self.skin[remap], tris.astype(np.int64), uv.astype(float)
        pos, nor, tan, bit, mask = _raster(self.V, self.N, self.uv, self.T, size)
        idx = np.flatnonzero(mask)
        P, N0, T0, B0 = pos.reshape(-1, 3)[idx], unit(nor.reshape(-1, 3)[idx]), tan.reshape(-1, 3)[idx], bit.reshape(-1, 3)[idx]
        for _ in range(2):  # onto the true surface
            P = P - N0 * np.clip(field(P, self.Q), -.03, .03)[:, None]
        N = self.normals(P)
        N = unit(np.where((N * N0).sum(1, keepdims=True) < .2, N0, N))
        F = self.flow(P, N)
        ao = self.shade(P, N)
        self.images = {}
        for key, fn in {'': paint, **(looks or {})}.items():
            # Shade in the folds is warm, never grey.
            col = np.clip(fn(self, P, N, F), 0, 1) * (1 - (1 - ao)[:, None] * np.array(self.fold))
            self.images['color' + ('-' + key if key else '')] = _spread(col, idx, size)
        if relief:
            B = unit(np.cross(N, F))
            e = .0035
            h = relief(self, P, N, F)
            dF = (relief(self, P + F * e, N, F) - h) / e
            dB = (relief(self, P + B * e, N, F) - h) / e
            fine = unit(N - F * dF[:, None] - B * dB[:, None])
        else:
            fine = N
        # The same frame the game finds from the picture's own directions; in glTF green goes up, against v.
        T0 = unit(T0 - N0 * (T0 * N0).sum(1, keepdims=True))
        B0 = unit(B0 - N0 * (B0 * N0).sum(1, keepdims=True))
        t = np.stack([(fine * T0).sum(1), -(fine * B0).sum(1), np.maximum((fine * N0).sum(1), .05)], 1)
        self.images['normal'] = _spread(unit(t) * .5 + .5, idx, size, fill=(.5, .5, 1))
        if glow:
            g = np.clip(glow(self, P, N, F), 0, 1)
            im = Image.fromarray((_spread(g, idx, size, fill=(0, 0, 0)) * 255).astype(np.uint8)).resize((glow_size,) * 2, Image.LANCZOS)
            self.images['glow'] = np.asarray(im) / 255
        return self

    def shade(self, P, N):
        """Darker where the surface is hidden from the sky."""
        o = np.zeros(len(P))
        for i, h in enumerate((.04, .09, .18, .3)):
            o += np.clip(h - field(P + N * h, self.Q), 0, h) / h * .5 ** i
        return 1 - np.clip(o / 1.875, 0, 1) ** 1.2

    # -- things worn or stuck on: eyes, teeth, saddle

    def add(self, name, V, T, material, bones=None, skin=None, color=None, uv=None, N=None):
        """bones: one name for all, or skin: weights per vertex. color: per vertex (sRGB)."""
        V, T = np.asarray(V, float), np.asarray(T, int)
        if skin is None:
            skin = np.zeros((len(V), len(self.bones)))
            skin[:, self.bones.index(bones)] = 1
        N = _vertex_normals(V, T) if N is None else np.asarray(N, float)
        self.extra.append(dict(name=name, V=V, T=T, N=N, material=material, skin=skin, color=color, uv=uv))

    def on_body(self, origin, direction, lift=0.0, far=1.2, outside=None):
        """Where rays from inside the body come out, a little above the skin: cloth and straps lie there."""
        O, D = np.asarray(origin, float), unit(direction)
        Q = self.Q if outside is None else np.array([r for r, t in zip(self.rows, self.tags) if t not in outside])
        t = np.full(len(O), .02)
        for _ in range(80):
            d = field(O + D * t[:, None], Q)
            t = np.where(d < 0, np.minimum(t - np.minimum(d, -.002) * .9, far), t)
        return O + D * (t + lift)[:, None]

    def weights_at(self, P, tags=None):
        Q = self.Q if tags is None else np.array([r for r, t in zip(self.rows, self.tags) if t in tags])
        return _weights(np.asarray(P, float), Q, len(self.bones), .06)

    # -- file

    def save(self, path, materials, looks_dir=None, quality=86):
        """One GLB with the skin, its pictures and what is worn. Other looks are saved next to it as pictures."""
        g = Glb()
        img = {k: g.image(_webp(v, quality if k != 'normal' else 82)) for k, v in self.images.items() if k in ('color', 'normal', 'glow')}
        base = dict(name='body', pbrMetallicRoughness=dict(baseColorTexture=dict(index=img['color']), metallicFactor=0, roughnessFactor=materials.get('body', {}).get('roughness', .82)),
                    normalTexture=dict(index=img['normal'], scale=1))
        if 'glow' in img:
            base.update(emissiveTexture=dict(index=img['glow']), emissiveFactor=[1, 1, 1])
        g.json['materials'].append(base)
        names = ['body']
        for k, m in materials.items():
            if k == 'body':
                continue
            names.append(k)
            r = dict(name=k, pbrMetallicRoughness=dict(baseColorFactor=[*_linear(rgb(m.get('color', '#ffffff'))), m.get('alpha', 1)], metallicFactor=m.get('metal', 0), roughnessFactor=m.get('roughness', .5)))
            if m.get('glow'):
                r['emissiveFactor'] = list(_linear(rgb(m['glow'])))
            if m.get('double'):
                r['doubleSided'] = True
            if k in self.images:
                r['pbrMetallicRoughness'].update(baseColorTexture=dict(index=g.image(_webp(self.images[k], 92))))
            g.json['materials'].append(r)
        joints = []
        for i, b in enumerate(self.bones):
            p = self.parents[i]
            joints.append(g.node(name=b, translation=[float(x) for x in self.heads[i] - (self.heads[p] if p >= 0 else 0)]))
        for i, p in enumerate(self.parents):
            if p >= 0:
                g.json['nodes'][joints[p]].setdefault('children', []).append(joints[i])
        inv = np.tile(np.eye(4), (len(self.bones), 1, 1))
        inv[:, :3, 3] = -np.array(self.heads)
        g.json['skins'] = [dict(joints=joints, inverseBindMatrices=g.data(inv.transpose(0, 2, 1).reshape(-1, 16).astype(np.float32), 'MAT4'), skeleton=joints[0])]
        root = [joints[i] for i, p in enumerate(self.parents) if p < 0]
        for part in [dict(name='body', V=self.V, T=self.T, N=self.N, material='body', skin=self.skin, color=None, uv=self.uv), *_grouped(self.extra)]:
            root.append(g.node(name=part['name'], skin=0, mesh=g.mesh(part, names.index(part['material']))))
        g.json['scenes'][0]['nodes'] = root
        if getattr(self, 'seat', None) is not None:
            g.json['asset']['extras'] = dict(seat=[round(float(x), 3) for x in self.seat])
        n = g.write(path)
        for k, v in self.images.items():
            if k.startswith('color-'):
                with open(str(path).replace('.glb', k[5:] + '.webp'), 'wb') as f:
                    f.write(_webp(v, quality))
        print(f'{path}: {n // 1024} KB, {len(self.T) + sum(len(e["T"]) for e in self.extra)} triangles')


def _grouped(parts):
    """Eyes, lids, teeth: one mesh for each material, to draw less. What is worn stays apart: the game shows it or not."""
    out, by = [], {}
    for p in parts:
        if p['name'] in ('saddle', 'bells', 'banner', 'flag', 'fringe'):
            out.append(p)
        else:
            by.setdefault(p['material'], []).append(p)
    for material, ps in by.items():
        m = dict(name=material, material=material)
        m['V'], m['T'] = merge(*[(p['V'], p['T']) for p in ps])
        for k in ('N', 'skin', 'color', 'uv'):
            if all(p[k] is None for p in ps):
                m[k] = None
            else:
                wide = 2 if k == 'uv' else 3
                m[k] = np.concatenate([np.full((len(p['V']), wide), 1.0 if k == 'color' else .5) if p[k] is None else np.asarray(p[k]) for p in ps])
        out.append(m)
    return out


def _twin(b):
    one = lambda n: n[:-1] + 'R' if n and n.endswith('L') else n
    return tuple(one(n) for n in b) if isinstance(b, (tuple, list)) else one(b)


def _vertex_normals(V, T):
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    n = np.zeros_like(V)
    for i in range(3):
        np.add.at(n, T[:, i], f)
    return unit(n)


@njit
def _raster_into(V, N, uv, T, size, pos, nor, tan, bit, mask):
    for t in range(len(T)):
        a, b, c = T[t]
        ax, ay = uv[a, 0] * size, uv[a, 1] * size
        bx, by = uv[b, 0] * size, uv[b, 1] * size
        cx, cy = uv[c, 0] * size, uv[c, 1] * size
        det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if abs(det) < 1e-12:
            continue
        # Where the surface goes when the picture goes right, and when it goes down.
        tx = ((V[b] - V[a]) * (cy - ay) - (V[c] - V[a]) * (by - ay)) / det
        ty = ((V[c] - V[a]) * (bx - ax) - (V[b] - V[a]) * (cx - ax)) / det
        longest = np.sqrt(max((bx - ax) ** 2 + (by - ay) ** 2, (cx - ax) ** 2 + (cy - ay) ** 2, (cx - bx) ** 2 + (cy - by) ** 2))
        high = abs(det) / longest
        for y in range(max(0, int(min(ay, by, cy)) - 2), min(size, int(max(ay, by, cy)) + 3)):
            for x in range(max(0, int(min(ax, bx, cx)) - 2), min(size, int(max(ax, bx, cx)) + 3)):
                px, py = x + .5, y + .5
                v = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / det
                w = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / det
                u = 1 - v - w
                m = min(u, v, w)
                # Two texels of margin around every triangle, so no seam shows; the inside always wins.
                if m >= -1e-6:
                    if mask[y, x] == 2:
                        continue
                    mask[y, x] = 2
                elif mask[y, x] == 0 and m * high > -2.2:
                    mask[y, x] = 1
                else:
                    continue
                pos[y, x] = V[a] * u + V[b] * v + V[c] * w
                nor[y, x] = N[a] * u + N[b] * v + N[c] * w
                tan[y, x] = tx
                bit[y, x] = ty


def _raster(V, N, uv, T, size):
    pos, nor, tan, bit = (np.zeros((size, size, 3)) for _ in range(4))
    mask = np.zeros((size, size), np.int8)
    _raster_into(V, N, uv, T.astype(np.int64), size, pos, nor, tan, bit, mask)
    return pos, nor, tan, bit, mask


def _spread(values, idx, size, fill=None):
    im = np.empty((size * size, 3))
    im[:] = np.median(values, 0) if fill is None else fill
    im[idx] = values
    return im.reshape(size, size, 3)


def _webp(im, quality):
    b = io.BytesIO()
    Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)).save(b, 'WEBP', quality=quality, method=6)
    return b.getvalue()


def _linear(c):
    c = np.asarray(c, float)
    return [float(x) for x in np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)]


class Glb:
    def __init__(self):
        self.json = dict(asset=dict(version='2.0', generator='TownCoded scripts/mounts'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[],
                         accessors=[], bufferViews=[], images=[], textures=[], samplers=[dict(magFilter=9729, minFilter=9987)])
        self.bin = b''

    def _view(self, b, target=None):
        self.bin += b'\0' * (-len(self.bin) % 4)
        v = dict(buffer=0, byteOffset=len(self.bin), byteLength=len(b))
        if target:
            v['target'] = target
        self.bin += b
        self.json['bufferViews'].append(v)
        return len(self.json['bufferViews']) - 1

    def data(self, a, kind, target=None, normalized=False):
        code = {'f4': 5126, 'u4': 5125, 'u2': 5123, 'u1': 5121}[a.dtype.str[1:]]
        r = dict(bufferView=self._view(a.tobytes(), target), componentType=code, count=len(a), type=kind)
        if normalized:
            r['normalized'] = True
        if kind == 'VEC3' and code == 5126:
            r['min'], r['max'] = [float(x) for x in a.min(0)], [float(x) for x in a.max(0)]
        self.json['accessors'].append(r)
        return len(self.json['accessors']) - 1

    def image(self, b):
        self.json['images'].append(dict(bufferView=self._view(b), mimeType='image/webp'))
        self.json['textures'].append(dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=len(self.json['images']) - 1))))
        self.json['extensionsUsed'] = self.json['extensionsRequired'] = ['EXT_texture_webp']
        return len(self.json['textures']) - 1

    def node(self, **k):
        self.json['nodes'].append(k)
        return len(self.json['nodes']) - 1

    def mesh(self, p, material):
        top = np.argsort(-p['skin'], 1)[:, :4]
        w = np.take_along_axis(p['skin'], top, 1)
        w = np.round(w / w.sum(1, keepdims=True) * 255).astype(int)
        w[:, 0] += 255 - w.sum(1)
        a = dict(POSITION=self.data(p['V'].astype(np.float32), 'VEC3', 34962), NORMAL=self.data(p['N'].astype(np.float32), 'VEC3', 34962),
                 JOINTS_0=self.data(top.astype(np.uint8), 'VEC4', 34962), WEIGHTS_0=self.data(w.astype(np.uint8), 'VEC4', 34962, True))
        if p['uv'] is not None:
            a['TEXCOORD_0'] = self.data(np.asarray(p['uv']).astype(np.float32), 'VEC2', 34962)
        if p['color'] is not None:
            c = np.concatenate([np.asarray(p['color'], float), np.ones((len(p['V']), 1))], 1)
            c[:, :3] = np.where(c[:, :3] <= .04045, c[:, :3] / 12.92, ((c[:, :3] + .055) / 1.055) ** 2.4)
            a['COLOR_0'] = self.data((c * 65535).astype(np.uint16), 'VEC4', 34962, True)
        i = self.data(p['T'].astype(np.uint32 if len(p['V']) > 65535 else np.uint16).ravel(), 'SCALAR', 34963)
        self.json['meshes'].append(dict(name=p['name'], primitives=[dict(attributes=a, indices=i, material=material)]))
        return len(self.json['meshes']) - 1

    def write(self, path):
        self.bin += b'\0' * (-len(self.bin) % 4)
        self.json['buffers'] = [dict(byteLength=len(self.bin))]
        j = json.dumps(self.json, separators=(',', ':')).encode()
        j += b' ' * (-len(j) % 4)
        out = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(j) + 8 + len(self.bin)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(self.bin), b'BIN\0') + self.bin
        with open(path, 'wb') as f:
            f.write(out)
        return len(out)


# --- small ready-made meshes ------------------------------------------------------------------------------------------

def grid(P, closed=False):
    """Triangles of a (rows, columns, 3) sheet of points."""
    r, c = P.shape[:2]
    i = np.arange(r * c).reshape(r, c)
    if closed:
        i = np.concatenate([i, i[:, :1]], 1)
    a, b, d, e = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel()
    return P.reshape(-1, 3), np.concatenate([np.stack([a, d, b], 1), np.stack([b, d, e], 1)])


def right_way(V, T):
    """Outside is outside, whoever made the shape: in every closed piece the triangles are turned like their neighbours, then all of them
    out. A triangle turned in is a hole in the game. Open pieces (a leaf, a sheet) stay as they are."""
    V, T = np.asarray(V, float), np.asarray(T, int)
    at = np.unique(np.round(V, 6), axis=0, return_inverse=True)[1].ravel()[T]
    sound = (at[:, 0] != at[:, 1]) & (at[:, 1] != at[:, 2]) & (at[:, 2] != at[:, 0])
    beside = {}
    for t in np.flatnonzero(sound):
        for i in range(3):
            a, b = at[t, i], at[t, (i + 1) % 3]
            beside.setdefault((min(a, b), max(a, b)), []).append((t, a < b))
    near = {}
    open_ = set()
    for who in beside.values():
        if len(who) != 2:
            open_.update(t for t, _ in who)
            continue
        (s, x), (t, y) = who
        near.setdefault(s, []).append((t, x == y)); near.setdefault(t, []).append((s, x == y))
    turn, T = {}, T.copy()
    for first in np.flatnonzero(sound):
        if first in turn:
            continue
        turn[first], piece = False, [first]
        for t in piece:
            for o, against in near.get(t, ()):
                if o not in turn:
                    turn[o] = turn[t] != against
                    piece.append(o)
        if not open_.isdisjoint(piece):
            continue
        piece = np.array(piece)
        flip = np.array([turn[t] for t in piece])
        P = V[T[piece]] - V[T[piece]].mean((0, 1))
        volume = np.einsum('ij,ij->i', P[:, 0], np.cross(P[:, 1], P[:, 2])) * np.where(flip, -1, 1)
        if volume.sum() < 0:
            flip = ~flip
        T[piece[flip]] = T[piece[flip]][:, ::-1]
    return T


def sphere(c, r, rows=14, cols=20, turn=None):
    a = np.linspace(0, np.pi, rows)[:, None]
    b = np.linspace(0, 2 * np.pi, cols + 1)[None, :-1]
    p = np.stack([np.sin(a) * np.cos(b), np.cos(a) * np.ones_like(b), np.sin(a) * np.sin(b)], -1) * np.broadcast_to(r, 3)
    V, T = grid(p, True)
    if turn is not None:
        V = V @ np.asarray(turn).T
    return V + np.asarray(c, float), T[:, ::-1]


def tube(points, radii, sides=10, cap=True):
    """A pipe along points: cords, whiskers, handles."""
    p = np.asarray(points, float)
    r = np.broadcast_to(radii, len(p))
    d = unit(np.gradient(p, axis=0))
    up = unit(np.cross(d[0], [.31, .9, .3]))
    rings = []
    for i in range(len(p)):
        up = unit(up - d[i] * (up @ d[i]))
        side = np.cross(d[i], up)
        a = np.linspace(0, 2 * np.pi, sides + 1)[:-1, None]
        rings.append(p[i] + (np.cos(a) * up + np.sin(a) * side) * r[i])
    if cap:
        rings = [np.repeat(p[:1], sides, 0), *rings, np.repeat(p[-1:], sides, 0)]
    return grid(np.array(rings), True)


def curve(points, n=16):
    """A smooth line through the points (Catmull-Rom)."""
    p = np.asarray(points, float)
    p = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    t = np.linspace(0, len(p) - 3 - 1e-6, n)
    i = t.astype(int)
    u = (t - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3)


def merge(*parts):
    V, T, n = [], [], 0
    for v, t in parts:
        V.append(v); T.append(np.asarray(t) + n)
        n += len(v)
    return np.concatenate(V), np.concatenate(T)

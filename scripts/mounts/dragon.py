"""
The eastern sky dragon, the highest prize of the game: jade and deep blue, pearl belly, a mane of coral flames, gold antlers.

Sculpted in two ways. Head and legs are soft shapes, as for the other mounts. The body is a swept skin made of rings, so it
bends in clean S curves, and mane, crest, horns, claws and whiskers are drawn one by one as blades and tubes. Only the half
with x >= 0 is made and painted; the other is its mirror and shares the same picture, which so has twice the detail.
"""
import re
import sys
import numpy as np
import fast_simplification, xatlas
from scipy.interpolate import PchipInterpolator
from skimage import measure
from sculpt import *
from sculpt import _raster, _spread, _vertex_normals
import tack

AXIS = 1.0
STEP = .235  # between the bones of the body
B0 = .50
BZ = np.array([B0 - STEP * i for i in range(18)])
HEAD_Z = .64
END = -3.60

# The body: how thick it is along its length.
_R = np.array([(.80, .13), (.66, .150), (.48, .172), (.26, .212), (0, .248), (-.32, .268), (-.75, .268), (-1.25, .250), (-1.75, .226), (-2.2, .185),
               (-2.65, .140), (-3.05, .100), (-3.35, .068), (END, .046)])[::-1]
radius = PchipInterpolator(_R[:, 0], _R[:, 1])
# Rows of scales, counted from the neck: they grow and shrink with the body.
_z = np.linspace(.80, END, 3000)
_u = np.concatenate([[0], np.cumsum(-np.diff(_z) / (.25 * np.maximum(radius(_z[1:]), .062)))])
row_of = lambda z: np.interp(-np.asarray(z), -_z, _u)
z_of = lambda u: np.interp(u, _u, _z)
BELLY = np.radians(126)  # from the top of the back, where the plates begin
AROUND = 12  # scales from the spine to the middle of the belly


def section(z, v):
    """Distance of the skin from the axis: rounder back, flatter belly, muscle where the legs start."""
    r = radius(z)
    k = 1 + .035 * np.exp(-(v / .35) ** 2) - .05 * smooth(2.1, np.pi, v)
    bump = sum(a * np.exp(-((z - z0) / w) ** 2 - ((v - 1.85) / .62) ** 2) for a, z0, w in ((.034, -.45, .17), (.034, -1.86, .20)))
    return r * k + bump


def swept(z, v):
    r = section(z, v)
    return np.stack([np.sin(v) * r, AXIS + np.cos(v) * r, z], -1)


class Dragon(Creature):
    def __init__(self, name):
        super().__init__(name)
        self.fold = (.42, .50, .40)
        self.pieces, self.veil = [], []

    # -- weights

    def along(self, P, soft=.5):
        """Body weights: each point follows the bones at its own z, so whatever lies on the back bends with it."""
        z = np.asarray(P)[:, 2]
        names = ['head'] + [f'b{i}' for i in range(18)]
        # Where each bone begins, going to the tail: the head turns around its own joint, b0 around its own.
        knots = np.concatenate([[HEAD_Z], BZ[1:]])
        w = np.zeros((len(z), len(self.bones)))
        s = [1 - 0 * z] + [smooth(k + STEP * soft, k - STEP * soft, z) for k in knots]
        for i, n in enumerate(names):
            w[:, self.bones.index(n)] = s[i] - (s[i + 1] if i + 1 < len(names) else 0)
        return w

    def chain_of(self, names, at):
        """Weights along a chain of bones: `at` goes from 0 (first bone) to len - 1 (last)."""
        w = np.zeros((len(at), len(self.bones)))
        s = [np.ones(len(at))] + [smooth(i - .45, i + .45, at) for i in range(1, len(names))]
        for i, n in enumerate(names):
            w[:, self.bones.index(n)] += s[i] - (s[i + 1] if i + 1 < len(names) else 0)
        return w

    def only(self, *names):
        return lambda P, t: self.chain_of(names[:1], np.zeros(len(P)))

    # -- pieces

    def piece(self, kind, V, T, N, skin, att, rect=None, uv=None, **k):
        """rect: size in the picture (at 1536); uv: 0..1 inside it. Without: unwrapped with the head and the legs."""
        self.pieces.append(dict(kind=kind, V=np.asarray(V, float), T=np.asarray(T, int), N=np.asarray(N, float), skin=skin, att=np.asarray(att, float), rect=rect, uv=uv, **k))

    def veil_line(self, p, r):
        for i in range(len(p) - 1):
            q = np.zeros(W)
            q[0] = CONE; q[1:4] = p[i]; q[4:7] = p[i + 1]; q[7:9] = np.maximum((r[i], r[i + 1]), .003); q[14] = 1; q[11] = 1; q[28:30] = -1
            self.veil.append(q)
            if max(abs(p[i][0]), abs(p[i + 1][0])) > .01:
                m = q.copy(); m[1] *= -1; m[4] *= -1
                self.veil.append(m)

    def lock(self, kind, root, dirs, L, wide, side, skin, thick=.42, n=8, m=4, half=False, flat=False, cup=0., px=(20, 96), swell=.32, base=.55, tip=.8, hue=0.):
        """
        A flame: a blade with a sharp edge on both sides that leaves `root`, turns through `dirs` and ends in a point.
        side: where its width lies. half: it stands on the middle line, only the face on +x is made; flat: it lies across it.
        """
        d = unit(np.asarray(dirs, float))
        fine = np.linspace(0, 1, 61)
        D = [np.tile(q, (61, 1)) for q in d]
        while len(D) > 1:  # Bezier, of as many directions as given: three make an arc, four an S
            D = [a + (b - a) * fine[:, None] for a, b in zip(D, D[1:])]
        D = unit(D[0])
        C = np.concatenate([[np.zeros(3)], np.cumsum((D[1:] + D[:-1]) / 2 * L / 60, 0)]) + root
        t = np.linspace(0, 1, n + 1) ** .92
        p = np.stack([np.interp(t, fine, C[:, i]) for i in range(3)], 1)
        tan = unit(np.stack([np.interp(t, fine, D[:, i]) for i in range(3)], 1))
        S, s = [], np.asarray(side, float)
        for q in tan:
            s = unit(s - q * (s @ q))
            S.append(s)
        S = np.array(S)
        O = np.cross(S, tan)
        if half:
            O = O * np.sign(O[:, :1] + 1e-9)
        w = wide * .5 * (base + (1 - base) * smooth(0, swell, t)) * np.where(t < swell, 1, np.maximum(1 - np.maximum((t - swell) / (1 - swell), 0) ** 1.35, 0) ** tip)
        w[-1] = .0004
        a = np.cos(np.linspace(0, np.pi / 2 if flat else np.pi, m + 1))
        if flat:
            a[-1] = 0
        lens = (1 - np.abs(a) ** 1.7) * thick
        self.veil_line(p[::2], w[::2] * .55)
        for sign in ((1,) if half else (1, -1)):
            P = p[:, None] + S[:, None] * (a[None, :, None] * w[:, None, None]) + O[:, None] * ((sign * lens + cup * a ** 2) * w[:, None])[..., None]
            V, T = grid(P)
            N = _vertex_normals(V, T)
            face = np.repeat(O * sign, m + 1, 0)
            if (N * face).sum() < 0:
                T, N = T[:, ::-1], -N
            N = unit(N + 1e-6 * face)
            tt, ss = np.repeat(t, m + 1), np.tile(a, n + 1)
            self.piece(kind, V, T, N, skin(V, tt), np.stack([tt, ss, np.full(len(tt), hue)], 1), rect=px, uv=np.stack([(ss + 1) / 2, tt], 1), share=sign < 0 and kind != 'ear')

    def pipe(self, kind, points, radii, skin, sides=8, px=(40, 120), hue=0., squash=None):
        p = np.asarray(points, float)
        r = np.broadcast_to(radii, len(p))
        d = unit(np.gradient(p, axis=0))
        up = unit(np.cross(d[0], [.31, .9, .3]))
        a = np.linspace(0, 2 * np.pi, sides + 1)
        rings, norms = [], []
        for i in range(len(p)):
            up = unit(up - d[i] * (up @ d[i]))
            n = np.cos(a)[:, None] * up + np.sin(a)[:, None] * np.cross(d[i], up)
            rings.append(p[i] + n * r[i]); norms.append(n)
        V, T = grid(np.array(rings))
        N = np.array(norms).reshape(-1, 3)
        if (np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]) * N[T[:, 0]]).sum() < 0:
            T = T[:, ::-1]
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        t = np.repeat(s / s[-1], sides + 1)
        self.veil_line(p[::2], r[::2])
        self.piece(kind, V, T, N, skin(V, t), np.stack([t, np.tile(a / np.pi - 1, len(p)), np.full(len(t), hue)], 1), rect=px, uv=np.stack([np.tile(a / (2 * np.pi), len(p)), t], 1))

    def soft(self, kind, tags, voxel, triangles, box, skin, cut=None, half=False, dense=1.):
        """A part made of soft shapes, marched on its own."""
        Q = np.array([r for r, t in zip(self.rows, self.tags) if t in tags])
        lo, hi = np.array(box, float)
        n = np.ceil((hi - lo) / voxel).astype(int) + 1
        axes = [lo[i] + np.arange(n[i]) * voxel for i in range(3)]
        F = field(np.stack(np.meshgrid(*axes, indexing='ij'), -1).reshape(-1, 3), Q).reshape(n)
        V, T, _, _ = measure.marching_cubes(F, 0, spacing=(voxel,) * 3)
        V, T = V + lo, T[:, ::-1].copy()
        if cut:
            T = T[~cut(V[T].mean(1))]
        if len(T) > triangles:
            V, T = fast_simplification.simplify(V.astype(np.float32), T.astype(np.int32), target_reduction=1 - triangles / len(T), agg=3)
        used, T = np.unique(T, return_inverse=True)
        V, T = V[used].astype(float), T.reshape(-1, 3)
        N = _vertex_normals(V, T)
        G = unit(np.stack([field(V + d, Q) - field(V - d, Q) for d in np.eye(3) * .004], 1))
        if (N * G).sum() < 0:
            T = T[:, ::-1]
        if half:
            G[np.abs(V[:, 0]) < 1e-5, 0] = 0
        self.piece(kind, V, T, unit(G), skin(V), np.zeros((len(V), 3)), dense=dense, Q=Q)

    # -- one skin

    def finish(self, paints, relief, glow, size):
        """Unwraps, paints and mirrors all pieces, and leaves them as the one body the writer of the file expects."""
        k = size / 1536
        self._layout(size, k)
        ps = self.pieces
        V, N, uv, att, skin = (np.concatenate([p[f] for p in ps]) for f in ('V', 'N', 'UV', 'att', 'skin'))
        n = np.cumsum([0] + [len(p['V']) for p in ps])
        T = np.concatenate([p['T'] + a for p, a in zip(ps, n)]).astype(np.int64)
        tri_piece = np.repeat(np.arange(len(ps)), [len(p['T']) for p in ps])
        N1 = N
        pos, nor, tan, bit, mask = _raster(V, N, uv, T, size)
        A, _, _, _, _ = _raster(att, N, uv, T, size)
        who = np.repeat(np.arange(len(ps), dtype=float), [len(p['V']) for p in ps])
        I, _, _, _, _ = _raster(np.stack([who] * 3, 1), N, uv, T, size)
        idx = np.flatnonzero(mask)
        P, N0, TX, TY, A = (a.reshape(-1, 3)[idx] for a in (pos, nor, tan, bit, A))
        N0 = unit(N0)
        who = np.round(I.reshape(-1, 3)[idx, 0]).astype(int)
        kinds = np.array([p['kind'] for p in ps])[who]
        N = N0.copy()
        for i, p in enumerate(ps):
            if 'Q' in p:
                m = who == i
                q = P[m]
                for _ in range(2):
                    q = q - N0[m] * np.clip(field(q, p['Q']), -.02, .02)[:, None]
                g = unit(np.stack([field(q + d, p['Q']) - field(q - d, p['Q']) for d in np.eye(3) * .003], 1))
                P[m], N[m] = q, unit(np.where((g * N0[m]).sum(1, keepdims=True) < .2, N0[m], g))
        # Where a leg leaves the body its shading melts into that of the body.
        m = kinds == 'leg'
        q = P[m] - [0, AXIS, 0]
        v = np.arctan2(q[:, 0], q[:, 1])
        out = np.hypot(q[:, 0], q[:, 1]) - section(q[:, 2], v)
        round_ = np.stack([np.sin(v), np.cos(v), np.zeros(len(v))], 1)
        N[m] = unit(mix(N[m], round_, smooth(.05, .0, out) * .9))
        ao = self._hollow(P, N)
        X = Texels(self, P, N, A, kinds)
        self.images = {}
        for key, fn in paints.items():
            col = np.clip(fn(X), 0, 1) * (1 - ((1 - ao) * np.where(kinds == 'leg', .6, np.where(np.isin(kinds, ('horn', 'whisk', 'claw')), .25, 1)))[:, None] * np.array(self.fold))
            self.images['color' + ('-' + key if key else '')] = _spread(col, idx, size)
        h = np.full(size * size, np.nan)
        h[idx] = relief(X)
        h = h.reshape(size, size)
        def slope(axis):
            a, b = np.roll(h, 1, axis), np.roll(h, -1, axis)
            d = np.where(np.isnan(a), b - h, np.where(np.isnan(b), h - a, (b - a) / 2))
            return np.nan_to_num(d).ravel()[idx]
        dx, dy = slope(1), slope(0)
        a, b, c_ = (TX * TX).sum(1), (TX * TY).sum(1), (TY * TY).sum(1)
        det = np.maximum(a * c_ - b * b, 1e-16)
        g = TX * ((c_ * dx - b * dy) / det)[:, None] + TY * ((a * dy - b * dx) / det)[:, None]
        g *= np.minimum(1, 1.6 / np.maximum(np.linalg.norm(g, axis=1), 1e-9))[:, None]
        fine = unit(N - g)
        T0 = unit(TX - N0 * (TX * N0).sum(1, keepdims=True))
        B0 = unit(TY - N0 * (TY * N0).sum(1, keepdims=True))
        t = np.stack([(fine * T0).sum(1), -(fine * B0).sum(1), np.maximum((fine * N0).sum(1), .05)], 1)
        self.images['normal'] = _spread(unit(t) * .5 + .5, idx, size, (.5, .5, 1))
        im = Image.fromarray((np.clip(_spread(np.clip(glow(X), 0, 1), idx, size, (0, 0, 0)), 0, 1) * 255).astype(np.uint8)).resize((size // 2,) * 2, Image.LANCZOS)
        self.images['glow'] = np.asarray(im) / 255
        # The other half.
        twin = [self.bones.index(_other(b)) for b in self.bones]
        self.V = np.concatenate([V, V * [-1, 1, 1]])
        self.N = np.concatenate([unit(N1), unit(N1) * [-1, 1, 1]])
        self.uv = np.concatenate([uv, uv])
        self.T = np.concatenate([T, T[:, ::-1] + len(V)])
        s = skin / skin.sum(1, keepdims=True)
        self.skin = np.concatenate([s, s[:, twin]])
        count = {}
        for i in tri_piece:
            count[ps[i]['kind']] = count.get(ps[i]['kind'], 0) + 2
        print(f'{self.name}: {len(self.V)} vertices, {len(self.T)} triangles, {len(self.bones)} bones, box {np.round(self.V.min(0), 2)} {np.round(self.V.max(0), 2)}')
        print('  ' + ', '.join(f'{k} {v}' for k, v in count.items()))

    def _layout(self, size, k):
        full = 1536
        body = [p for p in self.pieces if p['kind'] == 'torso']
        y = 0
        for p in body:
            w, h = p['rect']
            p['UV'] = (np.stack([3 + p['uv'][:, 0] * (w - 6), y + 3 + p['uv'][:, 1] * (h - 6)], 1)) / full
            y += h
        # Head and legs, unwrapped together in the square that is left.
        side = full - y
        loose = [p for p in self.pieces if p['rect'] is None]
        at = xatlas.Atlas()
        for p in loose:
            at.add_mesh((p['V'] * p['dense']).astype(np.float32), p['T'].astype(np.uint32), p['N'].astype(np.float32))
        co, po = xatlas.ChartOptions(), xatlas.PackOptions()
        co.max_iterations, co.normal_seam_weight, co.max_cost = 3, .5, 4.0
        po.resolution, po.padding, po.bruteForce = int(side * k), max(2, int(4 * k)), True
        at.generate(co, po)
        big = max(at.width, at.height)
        for i, p in enumerate(loose):
            remap, tris, uv = at[i]
            for f in ('V', 'N', 'skin', 'att'):
                p[f] = p[f][remap]
            p['T'] = tris.astype(np.int64)
            p['UV'] = (uv * [at.width / big, at.height / big] * side + [0, y]) / full
        used_w = int(np.ceil(side * at.width / big)) + 4
        print(f'  picture: body {y}, head and legs {side} ({at.width}x{at.height}), locks {full - used_w} wide')
        # Everything else in shelves on the right. The back face of a blade reads the same picture as its front.
        rects, last = [], None
        for p in self.pieces:
            if p['rect'] is None or p['kind'] == 'torso':
                continue
            if p.get('share'):
                p['like'] = last
            else:
                last = p
                rects.append(p)
        rects.sort(key=lambda p: -p['rect'][1])
        f = 1.4
        while True:
            x0, x, yy, shelf, ok = used_w, used_w, y, 0, True
            for p in rects:
                w, h = np.ceil(np.array(p['rect']) * f)
                if x + w > full:
                    x, yy, shelf = x0, yy + shelf, 0
                shelf = max(shelf, h)
                if yy + h > full:
                    ok = False
                    break
                p['place'] = (x, yy, w, h)
                x += w
            if ok:
                break
            f *= .97
        print(f'  locks at {f:.2f}')
        g = 1.6 / k ** .5
        for p in rects:
            x, yy, w, h = p['place']
            p['UV'] = np.stack([x + g + p['uv'][:, 0] * (w - 2 * g), yy + g + p['uv'][:, 1] * (h - 2 * g)], 1) / full
        for p in self.pieces:
            if 'like' in p:
                p['UV'] = p['like']['UV']

    def _hollow(self, P, N):
        """Darker where the skin is hidden from the sky, by the body or by the locks above it."""
        Q = np.array([r for r, t in zip(self.rows, self.tags)] + self.veil)
        o = np.zeros(len(P))
        for i, h in enumerate((.03, .07, .15)):
            o += np.clip(h - field(P + N * h, Q), 0, h) / h * .6 ** i
        return 1 - np.clip(o / 1.96, 0, 1) ** 1.15

    def on_body(self, origin, direction, lift=0.0, far=1.2, outside=None):
        O, D = np.asarray(origin, float), unit(direction)
        a, b = np.zeros(len(O)), np.full(len(O), .6)
        for _ in range(40):
            t = (a + b) / 2
            p = O + D * t[:, None] - [0, AXIS, 0]
            out = np.hypot(p[:, 0], p[:, 1]) > section(p[:, 2], np.abs(np.arctan2(p[:, 0], p[:, 1])))
            a, b = np.where(out, a, t), np.where(out, t, b)
        return O + D * (a + lift)[:, None]

    def weights_at(self, P, tags=None):
        return self.along(np.asarray(P, float), .6)


def _other(b):
    """The bone on the other side: faL, whiskL0."""
    return re.sub(r'L(\d?)$', r'R\1', b) if re.search(r'L\d?$', b) else re.sub(r'R(\d?)$', r'L\1', b)


class Texels:
    """All that the paint needs to know of every dot of the picture."""
    def __init__(self, c, P, N, A, kinds):
        self.c, self.P, self.N, self.A = c, P, N, A
        self.is_ = lambda *k: np.isin(kinds, k)


# --- shape ------------------------------------------------------------------------------------------------------------

def build():
    c = Dragon('dragon_sky')
    c.bone('root', None, (0, AXIS, 0))
    for i in range(18):
        c.bone(f'b{i}', 'root' if i == 0 else f'b{i - 1}', (0, AXIS, BZ[i]))
    c.bone('head', 'b0', (0, AXIS + .01, HEAD_Z))
    c.bone('jaw', 'head', (0, .955, .885))
    whisk = np.array([(.062, 1.055, 1.235), (.15, 1.050, 1.295), (.29, 1.095, 1.30), (.43, 1.10, 1.12), (.54, 1.00, .86), (.68, .98, .58), (.90, 1.13, .34)])
    line = curve(whisk, 31)
    for s, k in ((1, 'L'), (-1, 'R')):
        m = np.array([s, 1, 1])
        for i in range(4):
            c.bone(f'whisk{k}{i}', 'head' if i == 0 else f'whisk{k}{i - 1}', line[i * 7] * m)
        c.bone('ear' + k, 'head', np.array([.135, 1.13, .735]) * m)
        for i, p in enumerate(((.13, 1.10, .62), (.25, 1.13, .44), (.35, 1.17, .25))):
            c.bone(f'mane{k}{i}', 'head' if i == 0 else f'mane{k}{i - 1}', np.array(p) * m)
        for n, root in (('f', 'b4'), ('h', 'b10')):
            pts = LEGS[n]
            for j, q in enumerate(('a', 'b', 'c')):
                c.bone(f'{n}{q}{k}', root if j == 0 else f'{n}{"ab"[j - 1]}{k}', np.array(pts[j]) * m)
    for i, p in enumerate(((0, 1.17, .66), (0, 1.30, .54), (0, 1.41, .40))):
        c.bone(f'maneM{i}', 'head' if i == 0 else f'maneM{i - 1}', p)
    c.bone('beard0', 'jaw', (0, .87, 1.25))
    c.bone('beard1', 'beard0', (0, .75, 1.19))

    torso(c)
    head(c)
    legs(c)
    c.pipe('whisk', line, .0165 * (1 - np.linspace(0, 1, 31) ** 1.3) + .0022, lambda V, t: c.chain_of(['whiskL0', 'whiskL1', 'whiskL2', 'whiskL3'], t * 4 - .3), 5, (16, 190))
    mane(c)
    return c


def torso(c):
    n = int(row_of(END) // 2)
    first = int(row_of(.70) // 2)
    U = np.concatenate([2 * i + np.array([.04, 1.0, 1.96] if z_of(2 * i) > -2.5 else [.04, 1.96]) for i in range(first, n)])
    v = np.concatenate([np.linspace(0, BELLY, 7), np.linspace(BELLY, np.pi, 4)[1:]])
    uu, vv = np.meshgrid(U, v, indexing='ij')
    inside = smooth(BELLY - .04, BELLY + .25, vv)
    zz = z_of(uu)
    r = radius(zz)
    P = swept(zz, vv)
    f = np.mod(uu, 2) / 2
    # Plates: each one covers the next, and bows towards the tail in the middle.
    P[..., 0] *= 1 + (.055 * (f - .5) * inside)
    P[..., 1] = AXIS + (P[..., 1] - AXIS) * (1 + .13 * (f - .5) * inside)
    P[..., 2] -= inside * r * .16
    e = 1e-3
    N = np.cross(swept(zz, vv + e) - swept(zz, vv - e), swept(zz + e, vv) - swept(zz - e, vv))
    N = unit(N) * np.sign((N[..., :1] * np.sin(vv)[..., None] + N[..., 1:2] * np.cos(vv)[..., None]).sum())
    N[:, 0, 0] = N[:, -1, 0] = 0
    P[:, 0, 0] = P[:, -1, 0] = 0
    half = int(np.argmin(np.abs(U - (U[0] + U[-1]) / 2)))
    for a, b in ((0, half + 1), (half, len(U))):
        V, T = grid(P[a:b])
        n_ = unit(N[a:b].reshape(-1, 3))
        if (np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]) * n_[T[:, 0]]).sum() < 0:
            T = T[:, ::-1]
        x = (uu[a:b] - U[a]) / (U[b - 1] - U[a])
        c.piece('torso', V, T, n_, c.along(V), np.stack([uu[a:b], vv[a:b], zz[a:b]], -1).reshape(-1, 3), rect=(1536, 340),
                uv=np.stack([x, vv[a:b] / np.pi], -1).reshape(-1, 2))
    z = np.linspace(.62, END + .03, 24)
    c.chain([(0, AXIS, a) for a in z], [float(radius(a)) * .98 for a in z], ['root'] * 24, .0, 'torso')


def head(c):
    H = 'head'
    c.cone((0, 1.0, .50), (0, 1.03, .74), .165, .155, 'b0', .06, 'neck')
    c.ball((0, 1.085, .79), (.160, .158, .20), H, .07, 'head')
    c.ball((0, 1.165, .895), (.095, .062, .10), H, .06, 'head')
    c.ball((.095, .985, .80), (.085, .095, .13), H, .06, 'head', mirror=True)
    # Muzzle: long, a little boxy, with full lips; it dips behind the nose.
    c.cone((0, 1.058, .95), (0, 1.040, 1.23), .110, .074, H, .07, 'muzzle')
    c.cone((.064, 1.012, .96), (.054, 1.012, 1.27), .054, .046, H, .035, 'muzzle', mirror=True)
    c.cone((0, 1.140, .98), (0, 1.092, 1.15), .042, .032, H, .05, 'muzzle')
    # Nose: swollen, nostrils turned up.
    c.ball((0, 1.092, 1.270), (.074, .054, .072), H, .04, 'nose')
    c.cone((0, 1.118, 1.300), (0, 1.078, 1.350), .030, .018, H, .025, 'nose')
    c.ball((.066, 1.094, 1.272), (.040, .040, .056), H, .022, 'nose', mirror=True, turn=(-18, 30, 0))
    c.cone((.078, 1.108, 1.235), (.112, 1.150, 1.150), .028, .006, H, .025, 'nose', mirror=True)
    c.ball((0, 1.016, 1.300), (.066, .036, .042), H, .035, 'nose')
    c.cone((0, 1.020, 1.335), (0, .972, 1.338), .020, .007, H, .022, 'nose')
    # Brows, rising to the back.
    c.cone((.044, 1.186, 1.040), (.135, 1.225, .885), .030, .036, H, .025, 'brow', mirror=True)
    c.cone((.135, 1.225, .885), (.190, 1.275, .765), .036, .010, H, .03, 'brow', mirror=True)
    # Cheekbone, under the eye.
    c.cone((.105, 1.048, 1.03), (.168, 1.050, .84), .034, .044, H, .045, 'head', mirror=True)
    # Lower jaw, a little open.
    c.cone((.070, .915, .84), (.038, .893, 1.225), .062, .037, 'jaw', .03, 'jaw', mirror=True)
    c.cone((0, .895, .88), (0, .880, 1.23), .070, .042, 'jaw', .04, 'jaw')
    c.ball((0, .884, 1.255), (.052, .042, .044), 'jaw', .03, 'jaw')
    # A fold runs from the wing of the nose to the corner of the mouth, and lifts the lip over the fangs.
    c.cone((.094, 1.068, 1.225), (.104, 1.030, 1.08), .014, .017, H, .022, 'muzzle', mirror=True)
    c.cone((.104, 1.030, 1.08), (.138, 1.022, .945), .017, .010, H, .022, 'muzzle', mirror=True)
    # Cuts: eyes, nostrils, mouth. The lips wave: up at the corner, down under the nose.
    c.ball((.122, 1.118, .975), (.058, .056, .066), H, .025, 'head', op=CUT, mirror=True)
    c.cone((.092, 1.092, 1.330), (.062, 1.088, 1.262), .018, .010, H, .012, 'nose', op=CUT, mirror=True)
    lips = np.array([(0, 1.000, .935), (0, .963, 1.03), (0, .944, 1.13), (0, .950, 1.23), (0, .968, 1.42)])
    for p, q, r in zip(lips, lips[1:], (.085, .11, .11, .12)):
        c.cone(p, p + (q - p) * [1, 1 / .19, 1], r, r, H, .012, 'slot', op=CUT, squash=((0, 1, 0), .19))
    c.ball((0, .952, 1.10), (.056, .040, .16), H, .02, 'slot', op=CUT)

    top = ('neck', 'head', 'muzzle', 'nose', 'brow')
    Q = lambda *t: np.array([r * np.where(np.arange(W) == 9, 0, 1) for r, g in zip(c.rows, c.tags) if g in t and r[10] == JOIN])
    qt, qj = Q(*top), Q('jaw')
    def skin(V):
        w = np.zeros((len(V), len(c.bones)))
        j = smooth(-.012, .012, field(V, qt) - field(V, qj)) * smooth(.80, .92, V[:, 2])
        base = c.along(V)
        w += base * (1 - j)[:, None]
        w[:, c.bones.index('jaw')] += j
        return w
    c.soft('head', top + ('jaw', 'slot'), .0085, TRI['head'], ((0, .78, .52), (.32, 1.36, 1.50)), skin, cut=lambda P: P[:, 2] < .60, half=True, dense=1.35)

    on = c.only('head')
    jaw = c.only('jaw')
    # Teeth: two pairs of fangs and small ones between.
    for x, y, z, L, r in ((.068, .985, 1.262, .098, .0135), (.088, .975, 1.055, .058, .0105), (.080, .966, 1.135, .040, .009), (.075, .966, 1.20, .036, .008), (.030, .988, 1.325, .034, .0085)):
        c.pipe('tooth', curve([(x, y + .02, z), (x + .003, y - L * .5, z + .004), (x - .002, y - L, z - .012)], 4), [r, r * .92, r * .55, .001], on, 5, (12, 18))
    for x, y, z, L, r in ((.050, .915, 1.232, .068, .0115), (.062, .918, 1.10, .036, .009), (.056, .915, 1.165, .034, .008), (.020, .905, 1.28, .028, .0075)):
        c.pipe('tooth', curve([(x, y - .02, z), (x + .003, y + L * .5, z + .003), (x, y + L, z - .008)], 4), [r, r * .92, r * .55, .001], jaw, 5, (12, 18))
    c.lock('tongue', (0, .938, .95), [(0, .06, 1), (0, .0, 1), (0, -.1, 1), (0, .45, 1)], .30, .088, (1, 0, 0), jaw, .42, 6, 2, flat=True, px=(16, 40), tip=.5, base=.8)
    # Antlers: gold, swept back, three points each.
    beam = curve([(.070, 1.17, .835), (.105, 1.29, .77), (.175, 1.41, .62), (.235, 1.51, .43), (.245, 1.64, .25), (.215, 1.76, .16)], 17)
    c.pipe('horn', beam, .036 * (1 - np.linspace(0, 1, 17) ** 1.25) ** .8 + .003, on, 8, (52, 210))
    a = beam[5]
    c.pipe('horn', curve([a, a + [.035, .085, .055], a + [.055, .185, .055], a + [.05, .255, .02]], 7), [.024, .024, .022, .018, .013, .008, .0015], on, 6, (34, 80), hue=.4)
    a = beam[9]
    c.pipe('horn', curve([a, a + [.07, .02, -.045], a + [.135, .07, -.10], a + [.165, .14, -.13]], 7), [.020, .020, .018, .015, .011, .007, .0015], on, 6, (30, 70), hue=.4)
    a = beam[12]
    c.pipe('horn', curve([a, a + [.0, .06, .04], a + [.01, .13, .05]], 5), [.015, .015, .012, .007, .0015], on, 6, (24, 44), hue=.4)
    # The pearl on the brow, in a gold cup.
    V, T, N, uv = sphere_half((0, 1.224, .967), .034, 9, 6)
    c.piece('gem', V, T, N, on(V, None), np.zeros((len(V), 3)), rect=(56, 56), uv=uv)
    a = np.linspace(0, np.pi, 7)
    around = np.stack([np.sin(a), np.cos(a) * .92, np.cos(a) * -.45], 1)
    c.pipe('setting', np.array([0, 1.216, .966]) + around * .036, .0085, on, 4, (14, 40))


def sphere_half(center, r, rows, cols):
    a = np.linspace(0, np.pi, rows)[:, None]
    b = np.linspace(-np.pi / 2, np.pi / 2, cols)[None]
    p = np.stack([np.sin(a) * np.cos(b), np.cos(a) * np.ones_like(b), np.sin(a) * np.sin(b)], -1)
    p[..., 0] = np.where(np.abs(p[..., 0]) < 1e-9, 0, p[..., 0])
    V, T = grid(p)
    if (np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]) * V[T].mean(1)).sum() < 0:
        T = T[:, ::-1]
    uv = np.stack(np.broadcast_arrays((b / np.pi + .5), a / np.pi), -1).reshape(-1, 2)
    return V * r + np.asarray(center), T, V, uv


# Shoulder, elbow, wrist, middle of the palm.
LEGS = {'f': [(.195, .885, -.42), (.300, .690, -.600), (.325, .535, -.455), (.335, .465, -.430)],
        'h': [(.185, .895, -1.82), (.290, .705, -1.70), (.315, .560, -1.93), (.325, .485, -1.965)]}
TRI = dict(head=1640, leg=520)


def legs(c):
    for n, tag in (('f', 'legF'), ('h', 'legH')):
        a, b, w, p = (np.array(q) for q in LEGS[n])
        names = [f'{n}aL', f'{n}bL', f'{n}cL']
        big = 1.0 if n == 'f' else 1.08
        c.cone(a, mix(a, b, .55), .098 * big, .078 * big, (names[0], names[0]), .05, tag, squash=((1, 0, 0), .82))
        c.cone(mix(a, b, .5), b, .080 * big, .054 * big, (names[0], names[1]), .04, tag)
        c.cone(b, w, .055 * big, .036 * big, (names[1], names[2]), .03, tag)
        c.ball(mix(b, w, .32) + [0, 0, -.012 if n == 'f' else .012], (.050, .062, .050), names[1], .04, tag)
        c.ball(p, (.050, .036, .052), names[2], .03, tag)
        # Four toes, open like the claw of an eagle.
        for i, (turn, L) in enumerate(((-38, .105), (0, .12), (36, .105), (180, .085))):
            t = np.radians(turn + (4 if n == 'f' else 8))
            d = np.array([np.sin(t), 0, np.cos(t)])
            k0 = p + d * .035 + [0, -.004, 0]
            k1 = k0 + d * L * .62 + [0, .020, 0]
            k2 = k1 + d * L * .52 + [0, -.045, 0]
            c.cone(k0, k1, .026, .021, names[2], .018, tag)
            c.cone(k1, k2, .022, .018, names[2], .008, tag)
            c.pipe('claw', curve([k2 - d * .008 + [0, .006, 0], k2 + d * .044 + [0, -.012, 0], k2 + d * .062 + [0, -.058, 0], k2 + d * .042 + [0, -.100, 0]], 6),
                   [.0195, .0185, .0155, .0115, .0065, .001], c.only(names[2]), 5, (22, 44))
        Q = [r for r, t in zip(c.rows, c.tags) if t == tag]
        lo = np.min([np.minimum(q[1:4], q[4:7]) if q[0] == CONE else q[1:4] for q in Q], 0) - .12
        hi = np.max([np.maximum(q[1:4], q[4:7]) if q[0] == CONE else q[1:4] for q in Q], 0) + .12
        def skin(V, names=names, a=a, b=b, w=w):
            at = lambda p, q: np.clip(((V - p) @ (q - p)) / ((q - p) @ (q - p)), -1, 2)
            s1, s2 = at(a, b), at(b, w)
            k1, k2 = smooth(.72, 1.15, s1), smooth(.70, 1.05, s2) * smooth(.6, 1.1, s1)
            m = np.zeros((len(V), len(c.bones)))
            r = smooth(.20, -.10, s1)  # the root stays with the body
            m += c.along(V) * r[:, None]
            m[:, c.bones.index(names[0])] += (1 - r) * (1 - k1)
            m[:, c.bones.index(names[1])] += (1 - r) * k1 * (1 - k2)
            m[:, c.bones.index(names[2])] += (1 - r) * k1 * k2
            return m
        c.soft('leg', (tag,), .0085, TRI['leg'], (lo, hi), skin, dense=1.0)
        # Flames along the back of the limb.
        k = 1.0 if n == 'f' else 1.12
        for i, (at_, d0, d1, L, w) in enumerate(((.62, (.55, .5, -.8), (.35, 1.0, -.7), .25, .070), (.86, (.4, .15, -1), (.3, .85, -.9), .34, .082), (1.05, (.3, -.35, -1), (.25, .5, -1), .28, .070))):
            r0 = a + (b - a) * at_ + [.010, 0, -.012]
            d0 = np.array(d0)
            c.lock('flame', r0, [d0, d0, d0 * [.3, .2, 1] + [0, -.25, 0], d1], L * k, w * k, (0, 1, .3), lambda V, t, q=names: c.chain_of([q[1]], t * 0), .5, 8, 2, px=(16, 70), hue=.1 * i, tip=.95)


def mane(c):
    rng = np.random.default_rng(11)  # always the same mane
    some = lambda a, b: rng.uniform(a, b)
    # Down the middle of the head and neck.
    M = lambda V, t: c.chain_of(['head', 'maneM0', 'maneM1', 'maneM2'], np.clip((.72 - V[:, 2]) / .13, 0, 1) * .8 + t * 2.0)
    for y, z, L, w, up in ((1.20, .87, .26, .09, .9), (1.215, .80, .42, .12, .85), (1.18, .71, .52, .13, .8), (1.12, .61, .46, .13, .9)):
        c.lock('mane', (0, y, z), [(0, up, -.45), (0, .75, -.8), (0, .0, -1), (0, 1.1, -.9)], L, w, (0, .6, 1), M, .5, 9, 2, half=True, px=(18, 110), hue=some(0, 1))
    for z, L in ((.51, .33), (.41, .24)):
        c.lock('mane', (0, AXIS + radius(z) * .9, z), [(0, 1.1, -.4), (0, .9, -.8), (0, .2, -1), (0, 1.2, -.6)], L, .115, (0, .6, 1), lambda V, t: c.along(V), .5, 8, 2, half=True, px=(18, 90), hue=some(0, 1))
    # The sides: three rings of locks, long behind the cheeks. Each waves its own way.
    S = lambda V, t: c.chain_of(['head', 'maneL0', 'maneL1', 'maneL2'], .25 + t * 3.0)
    for z, r, rows in ((.75, .150, ((20, .44, .11), (42, .58, .13), (66, .70, .14), (90, .74, .14), (112, .62, .13), (134, .46, .115), (154, .32, .09))),
                       (.65, .150, ((31, .46, .11), (55, .58, .125), (79, .64, .13), (102, .58, .12), (124, .44, .11), (146, .30, .09))),
                       (.54, .160, ((24, .30, .10), (48, .36, .11), (74, .40, .11), (100, .36, .11), (126, .28, .10), (152, .20, .08)))):
        for deg, L, w in rows:
            v = np.radians(deg + some(-4, 4))
            o = np.array([np.sin(v), np.cos(v), 0])
            root = np.array([0, 1.035 if z > .6 else AXIS, z]) + o * r
            wave = some(.45, .95) * (1 if deg < 118 else .55)
            c.lock('mane', root, [o * 1.1 + [0, .1, -.55], o * .75 + [0, .1, -1], o * .05 + [0, -.38, -1], o * .5 + [0, wave, -.75]], L * some(.92, 1.12), w * some(.85, 1.05), np.cross(o, [0, 0, 1]),
                   S if z > .6 else (lambda V, t: c.along(V)), .40, 9 if L > .45 else 7, 2, px=(18, 120), hue=some(0, 1), tip=.95)
    # Fins on the cheeks.
    for i, (y, z, d, L) in enumerate(((1.085, .79, (.9, .62, -.7), .21), (1.03, .80, (1, .18, -.75), .28), (.97, .80, (.95, -.22, -.75), .27), (.915, .82, (.7, -.6, -.7), .21))):
        d = np.array(d)
        c.lock('fin', (.112, y, z), [d + [0, 0, .1], d, d + [0, -.1, -.5], d + [0, .35, -.6]], L, .105, np.cross(d, [1, 0, .6]), c.only('head'), .34, 7, 2, px=(18, 64), hue=.2 * i, base=.5)
    # Brows and beard.
    for i, (p, d0, d1, d2, L, w) in enumerate((((.170, 1.25, .83), (.55, .45, -.7), (.6, .1, -1), (.5, 1.3, -.6), .32, .062), ((.150, 1.245, .88), (.4, .8, -.4), (.5, .4, -1), (.3, 1.4, -.4), .22, .05), ((.180, 1.225, .80), (.9, .1, -.6), (.6, -.1, -1), (.7, .8, -.7), .24, .052))):
        c.lock('brow', p, [d0, d1, d1, d2], L, w, (0, .5, 1), c.only('head'), .5, 8, 2, px=(14, 70), hue=.2 * i)
    B = lambda V, t: c.chain_of(['jaw', 'beard0', 'beard1'], .3 + t * 2.2)
    c.lock('beard', (0, .865, 1.225), [(0, -1, .1), (0, -1, -.2), (0, -.6, -1), (0, -.5, -.2)], .36, .085, (0, 0, 1), B, .5, 9, 2, half=True, px=(16, 90))
    for x, z, L in ((.028, 1.20, .30), (.042, 1.135, .23), (.058, 1.05, .19), (.074, .96, .17)):
        c.lock('beard', (x, .868, z), [(.3, -1, .0), (.2, -1, -.4), (.05, -.3, -1.1), (.2, -.5, -.7)], L, .058, (0, 0, 1), B if z > 1.1 else c.only('jaw'), .5, 7, 2, px=(14, 60), hue=x * 4)
    # Ears: leaves, open to the front.
    E = c.only('earL')
    c.lock('ear', (.140, 1.15, .745), [(1, .50, -.15), (1, .35, -.5), (.6, .55, -1)], .27, .125, (-.25, 1, .15), E, .22, 7, 4, px=(26, 70), cup=.45, base=.45, swell=.42)
    # The crest: tall behind the saddle, small at the tail, in waves of three.
    z, i = -.47, 0
    A = lambda V, t: c.along(V)
    while z > END + .10:
        r = float(radius(z))
        k = r / .27
        L = .41 * k ** .8 * (1.0, .60, .78)[i % 3] * min(1, .62 + .13 * i)
        c.lock('crest', (0, AXIS + r * .94, z), [(0, 1, -.25), (0, .9, -.9), (0, .1, -1), (0, 1.0, -.9)], L, .150 * k ** .75, (0, .5, 1), A, .42, 7 if z > -1.9 else 6, 2, half=True, px=(16, 64), hue=some(0, 1), base=.9)
        z -= .098 * max(k, .42) ** .7
        i += 1
    # The end of the tail: a flame.
    for y, d, L, w in ((.045, .95, .42, .11), (.025, .42, .64, .125), (.0, .05, .74, .13), (-.02, -.35, .56, .115), (-.035, -.85, .36, .10)):
        c.lock('tuft', (0, AXIS + y, END + .11 + abs(d) * .06), [(0, d * 1.5, -1), (0, d * 1.1, -1), (0, d * .2 - .35, -1), (0, d * .5 + .8, -1)], L, w, (0, 1, 0), A, .5, 9, 2, half=True, px=(18, 110), hue=some(0, 1), tip=.95)
    for x, d, L in ((.60, .55, .50), (.85, .05, .54), (.60, -.5, .42)):
        c.lock('tuft', (.022, AXIS + d * .05, END + .13), [(x, d, -1), (x * 1.1, d, -1), (x * .1, d * .3 - .3, -1), (x * .5, d * .5 + .7, -1)], L, .10, (0, 1, 0), A, .5, 8, 2, px=(18, 100), hue=some(0, 1), tip=.95)


# --- paint ------------------------------------------------------------------------------------------------------------

LOOKS = {
    '': dict(shade=(1, 1, 1), back='#1b2f86', blue='#1766ab', side='#17a19a', low='#7fdcb4', hint='#6b4fd0', rim='#d6f7cf', plate='#fff1d2', fold='#ee9f56', line='#f3c14e',
             mane=('#8e1030', '#e2332f', '#ff6c33', '#ffd566'), fin=('#12718f', '#1fb3a0', '#ff8a4a', '#ffd35e'), horn=('#b0521a', '#f7a823', '#ffe9a4'), hair=('#c92a2c', '#ff6e35', '#ffb347', '#ffe493'),
             sign='#d9fff0', face='#c8283a', glow='#7dffe0', gem='#ff6a4a'),
    'last': dict(shade=(.30, .85, 1.45), back='#f0a21c', blue='#ffc854', side='#fff0c4', low='#ffffff', hint='#ffb0a0', rim='#ffffff', plate='#ffffff', fold='#cdb4f6', line='#f0ac28',
                 mane=('#2b1d86', '#5a3fd6', '#3f8dff', '#b7f0ff'), fin=('#e8ab36', '#fff0c0', '#7a6bf0', '#8fd4ff'), horn=('#b26a17', '#f2b330', '#fff0ae'), hair=('#6b58d8', '#8fa8ff', '#e4ecff', '#ffffff'),
                 sign='#5a52e0', face='#5a46d8', glow='#8fb4ff', gem='#6fc4ff'),
}


def ramp(colors, t):
    c = np.array([rgb(q) for q in colors])
    x = np.clip(t, 0, 1) * (len(c) - 1)
    i = np.minimum(x.astype(int), len(c) - 2)
    f = x - i
    f = (f * f * (3 - 2 * f))[:, None]
    return c[i] * (1 - f) + c[i + 1] * f


def tiles(u, v):
    """
    Overlapping scales. u: rows towards the tail; v: columns. Gives for each point: place along the scale (0 root, 1 free
    edge), across (-1..1), distance from the free edge, and a number of its own.
    """
    along, across, edge, own = (np.zeros(len(u)) for _ in range(4))
    left = np.ones(len(u), bool)
    for back in (1, 0):
        i = np.floor(u) - back
        a = u - i
        w = v + .5 * np.mod(i, 2)
        j = np.floor(w)
        b = (w - j - .5) * 2
        round_ = 1 - np.sqrt(np.maximum(((np.maximum(a, .75) - .75) / 1.2) ** 2 + np.abs(b) ** 2.2, 0)) if back else np.ones(len(u)) * .6
        m = left & (round_ > 0)
        along[m], across[m], edge[m] = a[m] / 1.95, b[m], round_[m]
        own[m] = np.mod(np.sin(i[m] * 12.9898 + (j[m]) * 78.233) * 43758.5453, 1)
        left &= ~m
    return along, across, edge, own


def coords(X):
    """Rows and columns of scales on body, head and legs, and how low on the body each point is (0 back, 1 belly)."""
    if hasattr(X, 'map'):
        return X.map
    P, A = X.P, X.A
    n = len(P)
    u, v, low = np.zeros(n), np.zeros(n), np.zeros(n)
    m = X.is_('torso')
    u[m], v[m], low[m] = A[m, 0], A[m, 1] / np.pi * AROUND, A[m, 1] / BELLY
    m = X.is_('head')
    q = P[m]
    ang = np.arctan2(q[:, 0], q[:, 1] - 1.0)
    u[m] = row_of(.70) + (.70 - q[:, 2]) / .030
    v[m] = ang / np.pi * 15
    low[m] = np.clip(ang / 2.0, 0, 1) * .8 + .12
    m = X.is_('leg')
    q = P[m]
    leg = np.where(q[:, 2] > -1.2, 0, 1)
    uu, vv = np.zeros(len(q)), np.zeros(len(q))
    for k, name in enumerate('fh'):
        g = leg == k
        a, b, w, p = (np.array(s) for s in LEGS[name])
        best, run = np.full(g.sum(), 9.), 0
        for s, e in ((a, b), (b, w), (w, p)):
            d = e - s
            t = np.clip(((q[g] - s) @ d) / (d @ d), 0, 1)
            off = q[g] - s - t[:, None] * d
            dist = np.linalg.norm(off, axis=1)
            near = dist < best
            L = np.linalg.norm(d)
            y = unit(np.cross(d, [1, 0, 0]))
            x = unit(np.cross(y, d))
            uu[np.flatnonzero(g)[near]] = (run + t[near] * L) / .036
            vv[np.flatnonzero(g)[near]] = (np.arctan2(off[near] @ x, off[near] @ y) / (2 * np.pi)) * 9
            best = np.minimum(best, dist)
            run += L
    foot = P[m, 1] - np.where(leg == 0, LEGS['f'][3][1], LEGS['h'][3][1])
    u[m], v[m], low[m] = uu, vv, .60 + .30 * smooth(.20, .0, foot)
    X.map = (u, v, low) + tiles(u, v)
    return X.map


def scaly(P):
    """How much the scales of the face show: whole on the cheeks, thin on the sides of the muzzle, none on lips and nose."""
    x, y, z = P.T
    return np.maximum(smooth(1.06, .92, z), .62 * smooth(1.25, 1.17, z) * smooth(1.008, 1.03, y) * smooth(.030, .060, np.abs(x)))


def swirl(turns=1.35, n=26, r0=1.0):
    a = np.linspace(0, turns * 2 * np.pi, n)
    r = r0 * (1 - a / a[-1]) ** .8 * .92 + .08
    return np.stack([np.cos(a) * r, np.sin(a) * r], 1)


def strokes(x, y, line, r):
    best = np.full(len(x), 9.)
    q = np.stack([x, y], 1)
    for i in range(len(line) - 1):
        a, b = line[i], line[i + 1]
        d = b - a
        t = np.clip(((q - a) @ d) / (d @ d), 0, 1)
        w = r * np.sin(np.pi * (i + t + .8) / (len(line) + .3)) ** .6
        best = np.minimum(best, np.linalg.norm(q - a - t[:, None] * d, axis=1) - w)
    return best


CLOUDS = ((-.98, 1.0), (-1.42, .92), (-2.32, .78), (-2.74, .6))


def signs(X):
    """Clouds painted on the flanks: they shine a little."""
    if hasattr(X, 'signs'):
        return X.signs
    cloud = np.zeros(len(X.P))
    m = np.flatnonzero(X.is_('torso'))
    z, v = X.A[m, 2], X.A[m, 1]
    y = v * radius(z)
    s = np.zeros(len(m))
    for z0, k in CLOUDS:
        r = float(radius(z0))
        dx, dy = (z0 - z) / k, (y - 1.12 * r) / k
        near = (np.abs(dx) < .3) & (np.abs(dy) < .2)
        if not near.any():
            continue
        a, b = dx[near], dy[near]
        big = swirl() * .072 + [-.045, .0]
        small = swirl(1.2) * [-.050, .050] + [.062, .012]
        tail = curve([(.022, .058), (.10, .066), (.17, .040), (.25, .052)], 10)
        tail2 = curve([(-.110, .050), (-.03, .088), (.06, .092), (.13, .082)], 10)
        d = np.minimum.reduce([strokes(a, b, l, w) for l, w in ((big, .0125), (small, .010), (tail, .011), (tail2, .009))])
        s[near] = np.maximum(s[near], smooth(.004, -.004, d * k))
    cloud[m] = s
    X.signs = cloud
    return X.signs


def tone(p, low, u, own):
    """The colour of the skin from the spine (0) to where the belly begins (1)."""
    c = ramp((p['back'], p['back'], p['blue'], p['side'], p['side'], p['low']), low + (own - .5) * .20)
    shimmer = .5 + .5 * np.sin(u * .23 + low * 5.0)
    c = mix(c, rgb(p['hint']), (.10 + .42 * smooth(.55, 1, own)) * shimmer * smooth(1.0, .45, low) * .75)
    return mix(c, rgb(p['low']), smooth(.25, .0, own) * .25)


def paint(p):
    def fn(X):
        P, N, A = X.P, X.N, X.A
        u, v, low, along, across, edge, own = coords(X)
        out = np.zeros((len(P), 3))
        cloud = signs(X)
        skin = X.is_('torso', 'head', 'leg')
        # Scales: dark at the root, bright near the free edge, a thin pale rim.
        soft = np.ones(len(P))
        h = X.is_('head')
        soft[h] = scaly(P[h]) * .8
        c = tone(p, low, u, .5 + (own - .5) * soft)
        lit = .66 + .50 * smooth(.35, 1.0, along) - .10 * np.abs(across)
        c = c * (1 + ((lit - 1) * soft)[:, None] * p['shade'])
        rim = smooth(.16, .05, edge) * smooth(.30, .55, along)
        c = mix(c, rgb(p['rim']), rim * soft * .50)
        # Belly plates.
        m = X.is_('torso')
        f = np.mod(u, 2) / 2
        plate = ramp((p['fold'], p['plate'], p['plate'], p['plate']), smooth(.0, .5, f)) * (.86 + .16 * f)[:, None]
        plate = mix(plate, rgb(p['fold']), smooth(.93, 1.0, f) * .5)
        side = A[:, 1]
        b = m * smooth(BELLY - .02, BELLY + .02, side)
        c = mix(c, plate, b)
        c = mix(c, rgb(p['line']), m * smooth(.055, .03, np.abs(side - BELLY)))
        c = mix(c, mix(rgb(p['sign']), rgb(p['low']), .35 * smooth(.6, .1, edge)), cloud * .78)
        out[skin] = c[skin]
        face(p, X, out)
        legs_paint(p, X, out)
        # Blades and hair.
        t, s, hue = A[:, 0], A[:, 1], A[:, 2]
        strand = .5 + .5 * np.cos(s * 7.5 + hue * 20 + 1.5 * np.sin(t * 5 + hue * 9)) * smooth(1.0, .7, np.abs(s))
        for kinds, pal, k0, k1 in ((('mane', 'crest', 'tuft', 'flame'), 'mane', .05, 1.02), (('fin',), 'fin', 0, 1.0), (('brow', 'beard', 'whisk'), 'hair', 0, 1.0)):
            m = X.is_(*kinds)
            if not m.any():
                continue
            tt = k0 + (k1 - k0) * t[m] + (strand[m] - .5) * .14 + (hue[m] - .5) * .10
            col = ramp(p[pal], tt) * (.88 + .20 * strand[m])[:, None]
            out[m] = mix(col, ramp(p[pal], np.minimum(tt + .38, 1)), smooth(.62, .98, np.abs(s[m])) * .75)
        m = X.is_('ear')
        front = smooth(-.1, .25, N[m, 2])
        out[m] = mix(ramp((p['side'], p['blue'], p['fin'][3]), t[m]), rgb(p['mane'][1]), front * smooth(.85, .55, np.abs(s[m])) * smooth(.95, .7, t[m]) * .85)
        m = X.is_('horn')
        rings = smooth(.2, 1, np.cos(t[m] * 95))
        out[m] = ramp(p['horn'], hue[m] * .5 + t[m] * (1 - hue[m] * .5)) * (1 - .30 * rings * smooth(.55, .1, t[m]) * (hue[m] == 0))[:, None]
        m = X.is_('claw', 'setting')
        out[m] = ramp((p['horn'][0], p['horn'][1], p['horn'][2]), t[m])
        m = X.is_('tooth')
        out[m] = mix(rgb('#e8c98f'), rgb('#fffaf0'), smooth(.1, .6, t[m]))
        m = X.is_('gem')
        out[m] = mix(mix(rgb(p['gem']), rgb(p['gem']) * .6, smooth(.2, -.6, N[m, 1])), rgb('#ffffff'), smooth(.80, .95, N[m] @ unit([0, .8, .6])))
        m = X.is_('tongue')
        out[m] = mix(rgb('#a5202f'), rgb('#ff7d78'), smooth(0, .8, t[m])) * (1 - .25 * smooth(.25, .0, np.abs(s[m])))[:, None]
        return out
    return fn


def _slot(X):
    return np.array([r * np.where(np.arange(W) == 10, 0, 1) for r, t in zip(X.c.rows, X.c.tags) if t == 'slot'])


def face(p, X, out):
    m = X.is_('head')
    P, N = X.P[m], X.N[m]
    x, y, z = P.T
    c = out[m]
    near = lambda *t: X.c.near(P, *t)
    # Muzzle: jade, paler on the lips; the jaw is of the colour of the belly.
    c = mix(c, rgb(p['low']), smooth(1.045, .985, y) * smooth(.80, .95, z) * .55)
    jaw = smooth(.012, -.004, near('jaw') - near('muzzle', 'head', 'nose'))
    c = mix(c, mix(rgb(p['plate']), rgb(p['fold']), .15), jaw * smooth(.70, .85, z))
    lip = smooth(.016, .006, np.abs(field(P, _slot(X)))) * smooth(.90, .96, z)
    c = mix(c, rgb(p['line']), lip)
    mouth = smooth(.011, .005, field(P, _slot(X))) * smooth(.93, .96, z) * smooth(1.300, 1.288, z) * smooth(.082, .070, x + .16 * np.maximum(z - 1.05, 0))
    gum = jaw * smooth(.15, .55, N[:, 1]) * smooth(.895, .905, y) * smooth(.90, .95, z)
    c = mix(c, rgb('#8a1a2a'), np.maximum(mouth, gum))
    c = mix(c, rgb(p['back']), smooth(.018, .004, near('brow')) * .55)
    # The nose is lighter at the tip, its wings edged with gold.
    c = mix(c, rgb(p['side']), smooth(.02, .0, near('nose')) * smooth(1.18, 1.28, z) * .75)
    c = mix(c, rgb(p['low']), smooth(.02, .0, near('nose')) * smooth(1.27, 1.33, z) * smooth(.055, .02, x) * .6)
    folds = (.5 - .5 * np.cos((z + 1.2 * x ** 2) * 2 * np.pi / .036)) ** 2 * smooth(1.02, 1.08, z) * smooth(1.24, 1.18, z) * smooth(1.05, 1.10, y)
    c = mix(c, rgb(p['back']) * .7, folds * .45)
    # Nostrils.
    hole = np.linalg.norm(P - [.088, 1.092, 1.318], axis=1)
    c = mix(c, rgb(p['line']), smooth(.036, .028, hole) * .8)
    cut = np.array([q * np.where(np.arange(W) == 10, 0, 1) for q, t in zip(X.c.rows, X.c.tags) if t == 'nose' and q[10] == CUT])
    c = mix(c, rgb('#2c0c1e'), np.maximum(smooth(.004, .001, field(P, cut)), smooth(.024, .018, hole)))
    # Red shadow behind and under the eyes, as on masks.
    e = np.linalg.norm((P - [.122, 1.118, .975]) / [.09, .072, .10], axis=1)
    c = mix(c, rgb(p['face']), smooth(1.12, .92, e) * .85)
    out[m] = c


def legs_paint(p, X, out):
    m = X.is_('leg')
    P = X.P[m]
    q = np.where((P[:, 2] > -1.2)[:, None], np.array(LEGS['f'][3]), np.array(LEGS['h'][3]))
    out[m] = mix(out[m], rgb(p['plate']), smooth(-.02, -.045, P[:, 1] - q[:, 1]) * smooth(.3, -.4, X.N[m, 1]) * .8)


def relief(X):
    A = X.A
    u, v, low, along, across, edge, own = coords(X)
    size = np.zeros(len(u))
    m = X.is_('torso')
    size[m] = np.maximum(radius(A[m, 2]), .06) / .27
    h = X.is_('head')
    size[h] = .42 * scaly(X.P[h])
    size[X.is_('leg')] = .42
    scale = (.017 * along + .007 * (1 - across ** 2) - .010 * smooth(.14, 0, edge) * (along > .4)) * size
    f = np.mod(u, 2) / 2
    plate = .030 * f - .02 * smooth(.95, 1, f)
    b = m * smooth(BELLY - .03, BELLY + .03, A[:, 1])
    out = scale + (plate * size - scale) * b
    out -= m * .006 * smooth(.07, .0, np.abs(A[:, 1] - BELLY)) * size
    if h.any():
        P = X.P[h]
        # Folds across the nose.
        fold = .5 + .5 * np.cos((P[:, 2] + 1.2 * P[:, 0] ** 2) * 2 * np.pi / .036)
        out[h] += .008 * fold * smooth(1.02, 1.08, P[:, 2]) * smooth(1.28, 1.20, P[:, 2]) * smooth(1.05, 1.10, P[:, 1])
        jaw = X.c.near(P, 'jaw') < X.c.near(P, 'muzzle', 'head', 'nose')
        out[h] += .004 * np.abs(np.cos(P[:, 2] * np.pi / .05)) * jaw
    t, s, hue = A[:, 0], A[:, 1], A[:, 2]
    m = X.is_('mane', 'crest', 'tuft', 'flame', 'fin', 'brow', 'beard')
    out[m] = .0045 * np.cos(s[m] * 7.5 + hue[m] * 20 + 1.5 * np.sin(t[m] * 5 + hue[m] * 9)) * smooth(1, .75, t[m])
    m = X.is_('horn')
    out[m] = .004 * np.cos(t[m] * 95) * smooth(.6, .1, t[m]) * (hue[m] == 0)
    return out


def glow(p):
    def fn(X):
        cloud = signs(X)
        g = (cloud * .38)[:, None] * rgb(p['glow'])
        m = X.is_('gem')
        g[m] = rgb(p['gem']) * .8
        m = X.is_('mane', 'crest', 'tuft', 'flame')
        g[m] = rgb('#ff7a2a') * (.10 * smooth(.45, 1, X.A[m, 0]))[:, None]
        return g
    return fn


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'out'
    fast = 'fast' in sys.argv
    c = build()
    looks = {'': paint(LOOKS[''])} if fast and 'last' not in sys.argv else {k: paint(q) for k, q in LOOKS.items()}
    c.finish(looks, relief, glow(LOOKS['']), 768 if fast else 1344)
    for s, k in ((1, 'L'), (-1, 'R')):
        tack.eye(c, k, np.array([s * .114, 1.118, .972]), .060, (s * .66, .06, .74), 'eye' + k, 'lid' + k, iris='#ffb41e', low='#fff08a', slit=True, lid='#e8a93a', roll=9, droop=37, under=20)
    c.skin = np.pad(c.skin, ((0, 0), (0, len(c.bones) - c.skin.shape[1])))
    info = tack.saddle(c, .27, -.37, AXIS, drop=108, seat_z=-.04, bones=None)
    tack.bells(c, (0, 1.0, .42), (0, .25, 1), None, radius=.042, width=.045)
    tack.banner(c, (0, 1.22, -.33), 'b3', tall=1.1)
    print('seat', info)
    c.save(f'{out}/dragon_sky.glb', {
        'body': dict(roughness=.62), 'eye': dict(roughness=.12), 'lid': dict(roughness=.6), 'tack': dict(roughness=.55), 'flag': dict(roughness=.8, double=True)}, quality=74)

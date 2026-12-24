"""
The animals of the town, sculpted in code with the tools of the mounts (../mounts/sculpt.py): one skin, one picture, one mesh each.

`Beast` adds to `Creature` what small animals need: eyes that lie on the skin and are drawn by the game (sharp at any distance,
they blink), small parts in plain colours (collars, bells, whiskers, horns, petals), and one file with everything in one draw call.

Vertices: `COLOR_0` = colour of the plain parts + how much of it takes the owner's colour; `_FX` = kind (0 skin with the picture,
128 plain, 255 eye), then for skin and plain parts roughness, light, metal; for eyes the place in the eye (x, y) and how thin the pupil is.
The picture: colour, and in the alpha what is special: over .7 it takes the owner's colour, under .7 it shines.
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mounts'))
import io  # noqa: E402
from sculpt import *  # noqa: E402,F401,F403
from sculpt import Creature, Glb, CUT, _raster, _spread, _vertex_normals, curve, field, grid, merge, mix, noise, rgb, right_way, smooth, sphere, strands, tube, unit, _webp, _linear  # noqa: E402,F401

FAST = 'fast' in sys.argv
PARENT = dict(root=None, body='root', head='body', tail='body', tip='tail', end='tip', frontL='root', frontLb='frontL', backL='root', backLb='backL', earL='head', earLb='earL', wingL='body', wingLb='wingL')
GOLD, INK = rgb('#e8b04a'), rgb('#241620')


class Beast(Creature):
    """`build`: how it moves (petMotion.ts). `size`: tiles for each unit it is sculpted in."""

    def __init__(self, name, build, size=.48):
        super().__init__(name)
        self.build, self.size = build, size
        self.fold = (.30, .42, .46)
        self.parts = []
        self.info = {}

    def skeleton(self, **at):
        """Bones by name; those ending in L are given for the side of +x and get their twin."""
        for name in PARENT:
            if name in at:
                p, up = at[name], PARENT[name]
                self.bone(name, up, p)
                if name[-1] == 'L' or name[-2:] == 'Lb':
                    twin = name.replace('L', 'R')
                    self.bone(twin, up.replace('L', 'R') if up else None, np.array(p) * [-1, 1, 1])
                    TWINS[name] = twin
        # More tails: `tail2`, `tip2`, `end2`...
        for name in at:
            if name[-1].isdigit():
                self.bone(name, {'tail': 'body', 'tip': 'tail' + name[-1], 'end': 'tip' + name[-1]}[name[:-1]], at[name])
        self.bone('eyes', 'head', at.get('eyes', at.get('head', at['body'])))

    def near(self, P, *tags):
        """Distance to the shapes with these tags, the carved ones too (the inside of an ear)."""
        q = [r * np.where(np.arange(32) == 9, 0, 1) for r, t in zip(self.rows, self.tags) if t in tags]
        for r in q:
            r[10] = 0
        return field(P, np.array(q)) if q else np.full(len(P), 9.)

    # -- small parts

    def plain(self, V, T, color, bone, rough=.6, glow=0., metal=0., own=0., N=None, mirror=False, skin=None):
        """A part in plain colours. `color`: one or one for each point; `own`: how much it takes the owner's colour; `bone`: one, or None with `skin`."""
        V, T = np.asarray(V, float), np.asarray(T, int)
        n = len(V)
        T = right_way(V, T)
        N = _vertex_normals(V, T) if N is None else N
        full = lambda a, w: np.broadcast_to(np.asarray(a, float), (n, w) if w > 1 else (n,)).copy()
        w = np.zeros((n, len(self.bones)))
        if skin is not None:
            w[:] = skin(V) if callable(skin) else skin
        else:
            w[:, self.bones.index(bone)] = 1
        fx = np.stack([np.full(n, 128 / 255), full(rough, 1), full(glow, 1), full(metal, 1) * .55], 1)  # more metal than this and it only mirrors the dark
        c = np.concatenate([full(color, 3), full(own, 1)[:, None]], 1)
        self.parts.append(dict(V=V, T=T, N=N, skin=w, color=c, fx=fx, uv=np.full((n, 2), .5)))
        if mirror:
            m = np.array([-1, 1, 1])
            wm = np.zeros_like(w)
            for i, b in enumerate(self.bones):
                wm[:, self.bones.index(other(b))] = w[:, i]
            self.parts.append(dict(V=V * m, T=T[:, ::-1], N=N * m, skin=wm, color=c, fx=fx, uv=np.full((n, 2), .5)))

    def blob(self, c, r, color, bone, rows=9, cols=14, turn=None, **k):
        V, T = sphere(c, r, rows, cols, turn)
        self.plain(V, outward(V, T, c), color, bone, **k)

    def pipe(self, points, radii, color, bone, sides=7, n=None, **k):
        p = curve(points, n) if n else np.asarray(points, float)
        r = np.interp(np.linspace(0, 1, len(p)), np.linspace(0, 1, len(np.atleast_1d(radii))), np.atleast_1d(radii)) if np.ndim(radii) else np.full(len(p), radii)
        V, T = tube(p, r, sides)
        T = facing(V, T, lambda m: m - p[np.argmin(np.linalg.norm(m[:, None] - p[None], axis=2), 1)])
        self.plain(V, T, color, bone, **k)

    def fire(self, points, radii, colors, bone=None, sides=7, n=9, skin=None):
        """A tongue of living fire: the game makes it flicker, whitens its heart and frays its tip (`FIRE` in creature.ts knows it by
        rough = 1 with the way from root to tip kept where the metal is). `colors`: root, middle, tip. `bone`: one, or many from root to tip."""
        p = curve(points, n)
        r = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(radii)), radii)
        V, T = tube(p, r, sides)
        k = np.argmin(np.linalg.norm(V[:, None] - p[None], axis=2), 1)
        T = facing(V, T, lambda m: m - p[np.argmin(np.linalg.norm(m[:, None] - p[None], axis=2), 1)])
        t = k / (n - 1)
        if isinstance(bone, (list, tuple)):
            skin = np.zeros((len(V), len(self.bones)))
            for i, name in enumerate(bone):
                skin[:, self.bones.index(name)] += np.clip(1 - np.abs(t * (len(bone) - 1) - i), 0, 1)
        a, b, d = (np.tile(rgb(x) if isinstance(x, str) else x, (len(V), 1)) for x in colors)
        self.plain(V, T, mix(mix(a, b, smooth(.05, .5, t)), d, smooth(.5, 1., t)), bone, rough=1., glow=.92, metal=.06 + .94 * t, skin=skin)

    def leaf(self, base, tip, wide, up, color, bone, n=7, bend=0., fold=.25, thick=.012, shape=None, edge=None, across=(-1, -.5, 0, .5, 1), **k):
        """A leaf, a petal, a feather: a thin closed blade from base to tip, `up` is the way it faces."""
        base, tip = np.asarray(base, float), np.asarray(tip, float)
        d = tip - base
        long = np.linalg.norm(d)
        d = d / long
        s = unit(np.cross(d, up))
        u = np.cross(s, d)
        t = np.linspace(0, 1, n)
        prof = (shape or (lambda t: np.sin(np.pi * np.clip(t * .94 + .06, 0, 1)) ** .8))(t) * wide
        sheets = []
        for off in (thick, -thick):
            rows = []
            for i in range(n):
                mid = base + d * long * t[i] + u * bend * np.sin(np.pi * t[i] / 1.6) * long
                rows.append([mid + s * prof[i] * v + u * (abs(v) * prof[i] * fold + off * (1 - abs(v)) * np.sin(np.pi * min(.97, t[i] + .06))) for v in across])
            sheets.append(np.array(rows))
        A, TA = grid(sheets[0])
        B, TB = grid(sheets[1])
        V = np.concatenate([A, B])
        nA = np.cross(A[TA[:, 1]] - A[TA[:, 0]], A[TA[:, 2]] - A[TA[:, 0]]).sum(0)
        if nA @ u < 0:
            TA = TA[:, ::-1]
        else:
            TB = TB[:, ::-1]
        T = np.concatenate([TA, TB + len(A)])
        c = np.broadcast_to(np.asarray(color, float), (len(V), 3)).copy()
        if edge is not None:
            v = np.tile(np.repeat(t, len(across)), 2)
            c = mix(c, rgb(edge) if isinstance(edge, str) else np.asarray(edge), smooth(.35, 1, v))
        self.plain(V, T, c, bone, **k)

    def collar(self, center, normal, bone, color, radius=.034, bell=True, outside=('ruff', 'cheek'), lift=.012, bell_color=GOLD, n=30):
        """A cord around the neck, laid on the fur, with a bell in front. Returns the lowest front point."""
        nrm = unit(normal)
        a = unit(np.cross([1, 0, 0], nrm))
        th = np.linspace(0, 2 * np.pi, n + 1)[:-1]
        d = np.sin(th)[:, None] * np.array([1., 0, 0]) + np.cos(th)[:, None] * a
        p = self.on_body(np.tile(np.asarray(center, float), (n, 1)), d, lift, .8, outside)
        # Smoothed, so the cord does not follow every lock.
        for _ in range(3):
            p = .5 * p + .25 * (np.roll(p, 1, 0) + np.roll(p, -1, 0))
        rings = []
        dd = unit(np.roll(p, -1, 0) - np.roll(p, 1, 0))
        out = unit(p - np.asarray(center))
        out = unit(out - dd * (out * dd).sum(1, keepdims=True))
        s = np.cross(dd, out)
        for b in np.linspace(0, 2 * np.pi, 9)[:-1]:
            rings.append(p + (np.cos(b) * out * .8 + np.sin(b) * s * 1.15) * radius)
        R = np.array(rings).transpose(1, 0, 2)
        V, T = grid(np.concatenate([R, R[:1]]), True)
        T = facing(V, T, lambda m: m - p[np.argmin(np.linalg.norm(m[:, None] - p[None], axis=2), 1)])
        twist = np.tile(.86 + .14 * np.cos(np.arange(8) * np.pi / 2), len(V) // 8)
        self.plain(V, T, rgb(color)[None] * twist[:, None], bone, rough=.62)
        front = p[np.argmin(np.where(p[:, 2] > np.median(p[:, 2]), p[:, 1] - p[:, 2] * .7, 9))]
        if bell:
            self.bell(front + np.array([0, -.062, .03]), .072, bone, bell_color)
        return front

    def bell(self, at, r, bone, color=GOLD):
        at = np.asarray(at, float)
        V, T = sphere(at, r, 12, 16)
        y = (V[:, 1] - at[1]) / r
        dark = smooth(.10, .02, np.abs(y + .05)) * .45
        slot = smooth(.13, .08, np.abs(V[:, 0] - at[0]) / r) * (y < -.05) * (V[:, 2] > at[2])
        self.plain(V, outward(V, T, at), mix(np.tile(np.asarray(color), (len(V), 1)), INK, np.maximum(dark, slot * .9)), bone, rough=.28, metal=.75)
        self.blob(at + [0, r * 1.05, 0], (r * .3, r * .28, r * .3), color, bone, 6, 8, rough=.3, metal=.75)

    def whiskers(self, at, bone='head', color='#fff8ee', long=.36, n=3, thick=.0065, spread=.34, back=.25):
        at = np.asarray(at, float)
        for i in range(n):
            k = (i - (n - 1) / 2) * spread
            a = at + [0, -k * .10, 0]
            tip = a + np.array([1, -k * .7 - .08, -back]) * long
            mid = (a + tip) / 2 + [0, .03, .02]
            self.pipe([a, mid, tip], [thick, thick * .8, thick * .15], rgb(color), bone, 4, 5, rough=.5, mirror=True)

    def smile(self, y, z, wide, glum=False):
        """The nose and the line of the mouth, down from it and up at the corners, laid on a muzzle `wide` with its tip at height y and depth z. `glum`: corners down, for yokai."""
        ny, nz = y + .055, z + .085
        self.nose = np.array([0, ny, nz])
        if glum:
            self.mouth = [(0, ny - .03, nz + .02), (.004, ny - .082, nz + .008), (.045, ny - .104, nz - .015), (.108, ny - .066, nz - .065)]
        else:
            # Wider than the muzzle and it would go around it: from the front the corners would hang.
            q = np.array([(0, ny - .03), (.004, ny - .080), (.045, ny - .106), (.092, ny - .092), (.124, ny - .050)]) * [min(1, wide / .15), 1]
            o = np.stack([q[:, 0], q[:, 1], q[:, 0] * 0 + z - .12], 1)
            self.mouth = [tuple(m) for m in self.on_body(o, np.tile([0, 0, 1.], (len(q), 1)), -.004, .6)]
        for a, b in zip(self.mouth, self.mouth[1:]):
            self.cone(a, b, .009, .009, 'head', .012, op=CUT, mirror=True)

    # -- eyes

    def eye(self, look, rx, ry, iris, lid, origin=None, slit=0., roll=0., bulge=.20, bone='head', only=('head', 'muzzle', 'cheek', 'jaw')):
        """
        Laid on the skin where a line from inside the head comes out. `look`: direction (+x side), `roll`: degrees the outer corner goes up.
        """
        o = np.asarray(self.at('eyes') if origin is None else origin, float)
        n = unit(look)
        away = [t for t in set(self.tags) if t not in only]
        hit = self.on_body(o[None], n[None], 0, 1.4, away)[0]
        face = unit(n + self.normals(hit[None], .02)[0] * 1.2)
        r = unit(np.cross([0, 1, 0], face))
        u = np.cross(face, r)
        t = np.radians(roll)
        r, u = r * np.cos(t) + u * np.sin(t), u * np.cos(t) - r * np.sin(t)
        rings, cols = (7, 20) if FAST else (9, 26)
        a = np.linspace(0, 2 * np.pi, cols + 1)[:-1]
        q = [np.zeros((1, 2))] + [np.stack([np.cos(a), np.sin(a)], 1) * k for k in np.linspace(0, 1, rings)[1:]]
        q = np.concatenate(q)
        flat = hit + r * q[:, :1] * rx + u * q[:, 1:] * ry
        deep = .35 * max(rx, ry) + .10
        P = self.on_body(flat - face * deep, np.tile(face, (len(q), 1)), 0, 1.4, away)
        # A gentle dome: the skin below is smoothed by its own best curve, then lifted in the middle.
        h = (P - flat) @ face
        k = np.stack([np.ones(len(q)), q[:, 0], q[:, 1], q[:, 0] ** 2, q[:, 1] ** 2, q[:, 0] * q[:, 1]], 1)
        fit = k @ np.linalg.lstsq(k, h, rcond=None)[0]
        rr = (q ** 2).sum(1)
        h = np.where(rr > .98, h - .004, np.maximum(fit + bulge * min(rx, ry) * (1 - rr) + .004, h + .004 * (1 - rr)))
        V = flat + face * h[:, None]
        T = [[0, 1 + i, 1 + (i + 1) % cols] for i in range(cols)]
        for j in range(rings - 2):
            b = 1 + j * cols
            for i in range(cols):
                i2 = (i + 1) % cols
                T += [[b + i, b + cols + i, b + cols + i2], [b + i, b + cols + i2, b + i2]]
        T = np.array(T)
        if np.cross(V[T[0, 1]] - V[T[0, 0]], V[T[0, 2]] - V[T[0, 0]]) @ face < 0:
            T = T[:, ::-1]
        N = unit(_vertex_normals(V, T) * .5 + unit(face + r * q[:, :1] * .75 + u * q[:, 1:] * .75) * .5)
        # The second bone has no weight: from it the game reads how closed the eye is. The colour of the lid is in `uv2`: the picture there.
        m = np.array([-1, 1, 1])
        self.info.setdefault('eyes', []).append(hit.tolist())
        for s in (1, -1):
            w = np.zeros((len(V), len(self.bones)))
            w[:, self.bones.index(bone)] = 1
            fx = np.stack([np.ones(len(q)), q[:, 0] * s * .5 + .5, q[:, 1] * .5 + .5, np.full(len(q), slit)], 1)
            c = np.concatenate([np.tile(rgb(iris), (len(q), 1)), np.zeros((len(q), 1))], 1)
            self.parts.append(dict(V=V if s > 0 else V * m, T=T if s > 0 else T[:, ::-1], N=N if s > 0 else N * m, skin=w, color=c, fx=fx,
                                   uv=None, lid=hit + face * 0 + u * ry * 1.25 if s > 0 else (hit + u * ry * 1.25) * m, blink=True))
        return hit

    # -- paint

    def dress(self, paint, relief=None, special=None, size=1024, voxel=None, triangles=6000, clump=None, sigma=.05, smooth_weights=10, small=512, quality=84):
        """
        special(c, P, N, F) -> (own, shine), 0..1 each: where the owner's colour goes, where it has light of its own.
        """
        self.mesh(voxel or (.022 if FAST else .0135), triangles // 2 if FAST else triangles, clump, smooth_weights=smooth_weights, sigma=sigma)
        size = size // 2 if FAST else size
        import xatlas
        at = xatlas.Atlas()
        at.add_mesh(self.V.astype(np.float32), self.T.astype(np.uint32), self.N.astype(np.float32))
        co, po = xatlas.ChartOptions(), xatlas.PackOptions()
        co.max_iterations, co.normal_seam_weight, co.max_cost = 2, .5, 4.0
        po.resolution, po.padding, po.bruteForce = size, 3, not FAST
        at.generate(co, po)
        remap, tris, uv = at[0]
        self.V, self.N, self.skin, self.T, self.uv = self.V[remap], self.N[remap], self.skin[remap], tris.astype(np.int64), uv.astype(float)
        pos, nor, tan, bit, mask = _raster(self.V, self.N, self.uv, self.T, size)
        idx = np.flatnonzero(mask)
        P, N0, T0, B0 = pos.reshape(-1, 3)[idx], unit(nor.reshape(-1, 3)[idx]), tan.reshape(-1, 3)[idx], bit.reshape(-1, 3)[idx]
        if clump is None:
            for _ in range(2):
                P = P - N0 * np.clip(field(P, self.Q), -.03, .03)[:, None]
        N = self.normals(P)
        N = unit(np.where((N * N0).sum(1, keepdims=True) < .2, N0, N))
        F = self.flow(P, N)
        ao = self.shade(P, N)
        col = np.clip(paint(self, P, N, F), 0, 1) * (1 - (1 - ao)[:, None] * np.array(self.fold))
        own, shine = special(self, P, N, F) if special else (np.zeros(len(P)), np.zeros(len(P)))
        alpha = .7 + .3 * np.clip(own, 0, 1) * (shine < .02) - .2 * np.clip(shine, 0, 1)
        rgbmap = _spread(col, idx, size)
        a = np.full(size * size, float(np.median(alpha)))
        a[idx] = alpha
        self.color = np.concatenate([rgbmap, a.reshape(size, size, 1)], 2)
        self.quality = quality
        if relief:
            B = unit(np.cross(N, F))
            e = .0035
            h = relief(self, P, N, F)
            dF = (relief(self, P + F * e, N, F) - h) / e
            dB = (relief(self, P + B * e, N, F) - h) / e
            fine = unit(N - F * dF[:, None] - B * dB[:, None])
        else:
            fine = N
        T0 = unit(T0 - N0 * (T0 * N0).sum(1, keepdims=True))
        B0 = unit(B0 - N0 * (B0 * N0).sum(1, keepdims=True))
        t = np.stack([(fine * T0).sum(1), -(fine * B0).sum(1), np.maximum((fine * N0).sum(1), .05)], 1)
        nm = _spread(unit(t) * .5 + .5, idx, size, fill=(.5, .5, 1))
        if size > small:
            k = size // small
            nm = nm.reshape(small, k, small, k, 3).mean((1, 3))
        self.bump = nm
        return self

    def save(self, out, rough=.88, fuzz=1., glow=0.):
        """One mesh, two pictures. The bones on +x are its left when sculpted, R in the game (which counts from its face)."""
        from scipy.spatial import cKDTree
        n = len(self.V)
        fx = np.tile([0., rough, 0, fuzz], (n, 1))
        fx[:, 2] = glow(self.V) if callable(glow) else glow
        parts = [dict(V=self.V, T=self.T, N=self.N, skin=self.skin, color=np.ones((n, 4)) * [1, 1, 1, 0], fx=fx, uv=self.uv), *self.parts]
        tree = cKDTree(self.V)
        eyes = self.bones.index('eyes')
        joints, weights = [], []
        for p in parts:
            if p['uv'] is None:
                p['uv'] = np.tile(self.uv[tree.query(p['lid'])[1]], (len(p['V']), 1))
            s = np.pad(p['skin'], ((0, 0), (0, len(self.bones) - p['skin'].shape[1])))
            top = np.argsort(-s, 1)[:, :4]
            w = np.take_along_axis(s, top, 1)
            w = np.round(w / w.sum(1, keepdims=True) * 255).astype(int)
            w[:, 0] += 255 - w.sum(1)
            top[w == 0] = 0
            if p.get('blink'):
                top[:, 1] = eyes
            joints.append(top); weights.append(w)
        V, T = merge(*[(p['V'], p['T']) for p in parts])
        cat = lambda k: np.concatenate([p[k] for p in parts])
        g = Glb()
        g.json['asset']['generator'] = 'TownCoded scripts/creatures'
        im = Image.fromarray((np.clip(self.color, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA')
        b = io.BytesIO()
        im.save(b, 'WEBP', quality=self.quality, method=6, alpha_quality=60, exact=True)
        color, bump = g.image(b.getvalue()), g.image(_webp(self.bump, 80))
        g.json['materials'].append(dict(name='creature', pbrMetallicRoughness=dict(baseColorTexture=dict(index=color), metallicFactor=0, roughnessFactor=1), normalTexture=dict(index=bump)))
        s = self.size
        V = V * s
        side = lambda b: b.replace('L', '#').replace('R', 'L').replace('#', 'R') if b[-1] in 'LR' or b[-2:] in ('Lb', 'Rb') else b
        heads = [h * s for h in self.heads]
        nodes = [g.node(name=side(b), translation=[float(x) for x in heads[i] - (heads[self.parents[i]] if self.parents[i] >= 0 else 0)]) for i, b in enumerate(self.bones)]
        for i, p in enumerate(self.parents):
            if p >= 0:
                g.json['nodes'][nodes[p]].setdefault('children', []).append(nodes[i])
        inv = np.tile(np.eye(4), (len(self.bones), 1, 1))
        inv[:, :3, 3] = -np.array(heads)
        g.json['skins'] = [dict(joints=nodes, inverseBindMatrices=g.data(inv.transpose(0, 2, 1).reshape(-1, 16).astype(np.float32), 'MAT4'), skeleton=nodes[0])]
        c = np.clip(cat('color'), 0, 1)
        c[:, :3] = np.where(c[:, :3] <= .04045, c[:, :3] / 12.92, ((c[:, :3] + .055) / 1.055) ** 2.4)
        a = dict(POSITION=g.data(V.astype(np.float32), 'VEC3', 34962), NORMAL=g.data(cat('N').astype(np.float32), 'VEC3', 34962), TEXCOORD_0=g.data(np.clip(cat('uv'), 0, 1).astype(np.float32), 'VEC2', 34962),
                 JOINTS_0=g.data(np.concatenate(joints).astype(np.uint8), 'VEC4', 34962), WEIGHTS_0=g.data(np.concatenate(weights).astype(np.uint8), 'VEC4', 34962, True),
                 COLOR_0=g.data((c * 65535 + .5).astype(np.uint16), 'VEC4', 34962, True), _FX=g.data((np.clip(cat('fx'), 0, 1) * 255 + .5).astype(np.uint8), 'VEC4', 34962, True))
        i = g.data(T.astype(np.uint32).ravel(), 'SCALAR', 34963)
        g.json['meshes'].append(dict(name='skin', primitives=[dict(attributes=a, indices=i, material=0)]))
        g.json['scenes'][0]['nodes'] = [*[nodes[i] for i, p in enumerate(self.parents) if p < 0], g.node(name='skin', skin=0, mesh=0)]
        g.json['asset']['extras'] = dict(build=self.build)
        os.makedirs(out, exist_ok=True)
        path = os.path.join(out, self.name + '.glb')
        n = g.write(path)
        print(f'{path}: {n // 1024} KB, {len(T)} triangles, height {V[:, 1].max():.2f}, {np.round(V.min(0), 2)} {np.round(V.max(0), 2)}')


TWINS = {}


def other(b):
    """The same bone on the other side."""
    if b[-1] in 'LR':
        return b[:-1] + ('R' if b[-1] == 'L' else 'L')
    if b[-2:] in ('Lb', 'Rb'):
        return b[:-2] + ('Rb' if b[-2] == 'L' else 'Lb')
    return b


def _twin(b):
    one = lambda n: (n[:-1] + 'R' if n[-1] == 'L' else n[:-2] + 'Rb' if n[-2:] == 'Lb' else n) if n else n
    return tuple(one(n) for n in b) if isinstance(b, (tuple, list)) else one(b)


import sculpt as _sculpt  # noqa: E402
_sculpt._twin = _twin


def facing(V, T, away):
    """Every triangle looks the way `away(middle)` points."""
    m = V[T].mean(1)
    n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    bad = (n * away(m)).sum(1) < 0
    T = T.copy()
    T[bad] = T[bad][:, ::-1]
    return T


def outward(V, T, c):
    return facing(V, T, lambda m: m - np.asarray(c, float))


class Coat:
    """What most furs share: where a point is, and the noise that makes hair."""

    def __init__(self, c, P, N, F, lock=.05, hair=.013):
        self.c, self.P, self.N, self.F = c, P, N, F
        self.x, self.y, self.z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
        self.lock = strands(P, F, lock, lock * 7)
        self.hair = strands(P, F, hair, hair * 11)
        self.wob = (self.lock - .5) * .14 + (self.hair - .5) * .05
        self.memo = {}

    def near(self, *tags):
        if tags not in self.memo:
            self.memo[tags] = self.c.near(self.P, *tags)
        return self.memo[tags]

    def on(self, *tags, soft=.03, rough=.25):
        """1 on the parts with these tags, with a ragged edge."""
        return smooth(soft, -soft * .3, self.near(*tags) + self.wob * rough)

    def spot(self, at, r, soft=.25, rough=1.):
        """An oval mark on both sides."""
        d = np.sqrt((((np.stack([self.x, self.y, self.z], 1) - at) / r) ** 2).sum(1))
        return smooth(1 + soft, 1 - soft, d + self.wob * rough)

    def grain(self, col, much=1.):
        return col * (1 + much * (.13 * (self.hair - .5) + .12 * (self.lock - .5)))[:, None]


def stroke(P, pts, r, soft=.004, both=True):
    """A brush stroke on both sides: thick in the middle, thin at the ends."""
    q = np.stack([np.abs(P[:, 0]) if both else P[:, 0], P[:, 1], P[:, 2]], 1)
    line = curve(pts, 14)
    best = np.full(len(P), 9.0)
    for i in range(len(line) - 1):
        a, b = line[i], line[i + 1]
        t = np.clip(((q - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
        w = r * np.sin(np.pi * (i + t + .35) / (len(line) - .3)) ** .6
        best = np.minimum(best, np.linalg.norm(q - a - t[:, None] * (b - a), axis=1) - w)
    return smooth(soft, -soft, best)


def fur_relief(fine=.006, thick=.014, bare=('nose',), short=('muzzle', 'paw', 'jaw')):
    def fn(c, P, N, F):
        k = np.ones(len(P))
        have = set(c.tags)
        if have & set(bare):
            k = smooth(.0, .04, c.near(P, *[t for t in bare if t in have]))
        if have & set(short):
            k = k * (.4 + .6 * smooth(.02, .09, c.near(P, *[t for t in short if t in have])))
        return ((strands(P, F, .015, .18) - .5) * fine + (strands(P, F, .045, .32) - .5) * thick) * k
    return fn


def fur_clump(much=.022, bare=('muzzle', 'nose', 'jaw', 'paw'), width=.07):
    def fn(c, V, N):
        F = c.flow(V, N)
        tags = [t for t in bare if t in set(c.tags)]
        k = smooth(.02, .10, c.near(V, *tags)) if tags else 1
        return (strands(V, F, width, width * 4.5) - .5) * much * k
    return fn

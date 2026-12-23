"""Hair and beards of the spirits: full locks, few and clean, laid by hand over the head like the carved hair of a good doll.

    python scripts/spirits/hair.py out/ [hair-bob beard-full ...]     then     node scripts/spirits/pack.mjs out/hair-*.glb out/beard-*.glb

What a vertex carries: red = tone, green = how far along the lock (0 root, 1 end), blue = place across it (0..1), alpha = shade ·
_FLOW = direction of the lock, and across it counted in furrows.
"""
import os
import sys

import numpy as np

import spirit as sp
from spirit import CENTER, HEAD, SKULL, STRONG, Part, back_skin, curve, flower, on_skull, pipe, rgb, ribbon, rot, sheet, smooth, unit


# The points written as lists and the rings in the air were drawn around a rounder head: this brings them to the oval one.
FIT, WIDE = np.array([.80, 1, .92]), .86
# The head under the style being made: squarer for short hair and beards (fineFace in spiritParts.ts).
ON = [SKULL]
FINE = ('bob', 'long', 'twintails', 'bun', 'curly_long')


def way(phi, th):
    """phi: 0 forward, 90 to +x, 180 behind; th: 90 straight up."""
    phi, th = np.radians(phi), np.radians(th)
    return np.stack(np.broadcast_arrays(np.sin(phi) * np.cos(th), np.sin(th), np.cos(phi) * np.cos(th)), -1)


def at(phi, th, lift=.05):
    """A point this much above the skull; at the top hair stands a little higher, or the head would look flat."""
    return on_skull(way(phi, th), lift + (.045 * smooth(40, 88, th) if lift > .012 else 0), ON[0])[0]


def face_at(x, y, lift=.0):
    """The skin of the face straight behind (x, y)."""
    z = np.linspace(.66, -.1, 300)
    P = np.stack([np.full(300, x), np.full(300, y), z], 1)
    k = np.argmax(ON[0].field(P, False) < 0)
    return np.array([x, y, z[k] + lift])


def around(phi, y, r):
    """A point in the air, around the neck and the shoulders: r = half width and half depth of the ring."""
    p = np.radians(phi)
    return np.array([np.sin(p) * r[0] * FIT[0], y, np.cos(p) * r[1] * FIT[2] - .04])


class Hair:
    def __init__(self, name, seed=3, kind='hair-'):
        self.part = Part(kind + name + '-5')
        self.r = np.random.default_rng(seed)
        self.bits, self.n = [], 0

    def _add(self, V, T, N, tone, along, across, flow, furrow):
        m = len(V)
        col = np.stack(np.broadcast_arrays(np.full(m, tone), along, across), 1)
        self.bits.append((V, T + self.n, N, col, np.concatenate([flow, np.reshape(furrow, (-1, 1))], 1)))
        self.n += m

    def lock(self, pts, w, high=.55, root=.55, full=.38, point=1.9, rows=18, sides=10, tone=1.0, out=None, lean=0.0, tip=.03, twist=0.0):
        """One lock, a closed body: `root` how wide it is born, `full` where it is widest, `point` high = a rounder end."""
        w = w * WIDE
        p = curve([np.asarray(q, float) * (FIT if isinstance(q, list) else 1) for q in pts], 60 if rows <= 20 else rows * 4)
        high = high * self.r.uniform(.86, 1.16)  # never two the same: where they meet the line stays clean
        d = np.linalg.norm(np.diff(p, axis=0), axis=1)
        s = np.concatenate([[0], np.cumsum(d)]) / d.sum()
        t = np.linspace(0, 1, rows)
        t = t + .10 * np.sin(2 * np.pi * t) / (2 * np.pi) * -1  # a little closer at both ends
        q = np.stack([np.interp(t, s, p[:, k]) for k in range(3)], 1)
        D = unit(np.gradient(q, axis=0))
        c = CENTER + [0, -.05, 0]
        o = q - np.where((q[:, 1] < c[1])[:, None], np.stack([q[:, 0] * 0 + c[0], c[1] + (q[:, 1] - c[1]) * .75, q[:, 0] * 0 + c[2]], 1), c)
        o = unit(o) if out is None else unit(np.broadcast_to(np.asarray(out, float), q.shape))
        o = unit(o - D * (o * D).sum(1)[:, None])
        side = np.cross(D, o)
        a_ = np.radians(lean + twist * t)[:, None]
        o, side = o * np.cos(a_) + side * np.sin(a_), side * np.cos(a_) - o * np.sin(a_)
        k = np.where(t < full, root + (1 - root) * np.sin(np.pi / 2 * t / full), np.maximum(1 - np.maximum((t - full) / (1 - full), 0) ** point, 0) ** .9)
        k = np.maximum(k, tip)
        a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
        ca, sa = np.cos(a), np.sin(a)
        # Flat below, round above with a gentle ridge.
        x = np.sign(ca) * np.abs(ca) ** .9
        y = np.where(sa > 0, np.abs(sa) ** .85, -.45 * np.abs(sa))
        ring = q[:, None] + side[:, None] * (x[None, :, None] * (w * k)[:, None, None]) + o[:, None] * (y[None, :, None] * (w * high * np.maximum(k, .05) ** .8)[:, None, None])
        V = np.concatenate([q[:1], ring.reshape(-1, 3), q[-1:] + D[-1:] * w * tip])
        T = sheet(ring) + 1
        i = np.arange(sides)
        j = (i + 1) % sides
        e = 1 + (rows - 1) * sides
        T = np.concatenate([T, np.stack([np.zeros(sides, int), j + 1, i + 1], 1), np.stack([np.full(sides, len(V) - 1), e + i, e + j], 1)])
        N = sp._vertex_normals(V, T)
        mid = np.concatenate([q[:1], np.repeat(q, sides, 0), q[-1:]])
        if (N[1:-1] * (V[1:-1] - mid[1:-1])).sum() < 0:
            T, N = T[:, ::-1], -N
        along = np.concatenate([[0], np.repeat(t, sides), [1]])
        across = np.concatenate([[.5], np.tile(ca * .5 + .5, rows), [.5]])
        shift = self.r.uniform(-34, 34)
        self._add(V, T, N, tone * self.r.uniform(.94, 1.06), along, across, np.concatenate([D[:1], np.repeat(D, sides, 0), D[-1:]]), shift + across * w * 46)

    def both(self, pts, w, **k):
        self.lock(pts, w, **k)
        self.lock([np.asarray(p, float) * (FIT if isinstance(p, list) else 1) * [-1, 1, 1] for p in pts], w, **k)

    def cap(self, line, lift=.030, tone=.82, rows=16, n=64, room=lambda phi, th: 0 * phi):
        """The hair right on the skull, under the locks, down to line(|phi|); its edge goes into the skin."""
        phi = np.linspace(-180, 180, n, endpoint=False)
        lo = line(np.abs(phi))
        G = []
        for k in np.linspace(0, 1, rows):
            th = 90 + (lo - 90) * k ** .9
            G.append(on_skull(way(phi, th), (lift + .035 * smooth(40, 88, th)) * np.clip((1 - k) * 7, -.0, 1) - .006 + room(phi, th) * min(1, (1 - k) * 4), ON[0]))
        G = np.array(G)
        F = unit(np.gradient(G, axis=0) + 1e-9).reshape(-1, 3)
        V, T = G.reshape(-1, 3), sheet(G)
        N = sp._vertex_normals(V, T)
        if (N * (V - CENTER)).sum() < 0:
            T, N = T[:, ::-1], -N
        N[:n] = [0, 1, 0]
        self._add(V, T, N, tone, np.repeat(np.linspace(.45, .75, rows), n), np.full(len(V), .5), F, np.tile(np.abs(np.linspace(-60, 60, n)) - 30, rows))

    def ball(self, c, r, tone=1.0, turn=None, rows=10, cols=16, swirl=2.2):
        """A round puff, its furrows turning around it."""
        a = np.linspace(0, np.pi, rows)[:, None]
        b = np.linspace(0, 2 * np.pi, cols, endpoint=False)[None]
        P = np.stack([np.sin(a) * np.cos(b + a * swirl), np.cos(a) * np.ones_like(b), np.sin(a) * np.sin(b + a * swirl)], -1) * np.broadcast_to(r, 3)
        R = np.eye(3) if turn is None else np.asarray(turn)
        G = P @ R.T + np.asarray(c, float)
        F = unit(np.gradient(G, axis=0) + 1e-9).reshape(-1, 3)
        V, T = G.reshape(-1, 3), sheet(G)
        N = unit((P / np.broadcast_to(r, 3) ** 2 + 1e-9) @ R.T).reshape(-1, 3)
        if (np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]) * N[T[:, 0]]).sum() < 0:
            T = T[:, ::-1]
        t = np.repeat(np.linspace(.35, .85, rows), cols)
        x = np.tile(np.abs(np.linspace(-1, 1, cols, endpoint=False)), rows)
        self._add(V, T, N, tone * self.r.uniform(.93, 1.05), t, .5 + (x - .5) * .6, F, x * 9 + self.r.uniform(-30, 30))

    def finish(self, skin):
        V, T, N, C, F = (np.concatenate(k) for k in zip(*self.bits))
        self.part.add('hair', V, T, C, skin, N, F)
        return self.part


# --- pieces shared by the styles --------------------------------------------------------------------------------------
NATURAL = lambda f: np.interp(f, [0, 30, 50, 66, 80, 92, 104, 125, 180], [40, 37, 27, 9, -6, 2, -14, -34, -42])


def crown(h, places, end, w, top=74, lift=(.045, .075, .070, .040), out=.0, turn=0.0, **k):
    """Locks from the top of the head down its sides. end(phi) = height where each stops, in degrees."""
    for i, phi in enumerate(places):
        e = end(phi) if callable(end) else end
        f = phi + turn
        h.lock([at(f * .92 + phi * .08, top, lift[0]), at(phi + turn * .5, top * .62 + e * .38, lift[1]), at(phi, top * .28 + e * .72, lift[2]), at(phi - turn * .3, e, lift[3] + out)], w(phi) if callable(w) else w, **k)


def fringe(h, locks, root=82, lift=.055, puff=.092, **k):
    """locks: (degrees at the root, x of the end, y of the end, width[, more lift]). They widen early and then run out in a long point."""
    for phi, x, y, w, *more in locks:
        up, x = more[0] if more else 0, x * FIT[0]
        e = face_at(x, y, lift * .72 + up)
        f = np.degrees(np.arctan2(x, e[2] - CENTER[2]))
        h.lock([at(phi, root, .040), at(phi * .75 + f * .25, 52, puff + up), at(phi * .35 + f * .65, 29, puff * .95 + up), e], w, **{'root': .55, 'full': .44, 'point': 1.35, 'high': .46, 'rows': 20, **k})


# --- the styles -------------------------------------------------------------------------------------------------------
def hair_bob():
    h = Hair('bob', 5)
    h.cap(NATURAL, .040)
    # Two layers behind and at the sides, their ends turned in under the jaw.
    ring = lambda phi, y, r: around(phi, y, (r, r * .93))
    for i, phi in enumerate(np.linspace(68, 292, 15)):
        p = phi if phi < 180 else phi - 360
        h.lock([at(p, 82, .045), at(p, 40, .085), at(p, 4, .088), ring(p, 1.56, .605), ring(p, 1.42, .575), ring(p, 1.345, .475)], .098, root=.5, full=.62, point=2.6, high=.52)
    for i, phi in enumerate(np.linspace(80, 280, 12)):
        p = phi if phi < 180 else phi - 360
        h.lock([at(p, 72, .055), at(p, 28, .105), ring(p, 1.66, .640), ring(p, 1.47, .625), ring(p, 1.385, .545)], .072, root=.4, full=.6, point=2.4, high=.55, tone=1.04)
    # Two long ones frame the face.
    h.both([at(38, 66, .05), at(58, 38, .095), at(66, 12, .090), [.530, 1.60, .245], [.500, 1.42, .275], [.415, 1.350, .285]], .084, root=.5, full=.6, point=2.3, high=.55, tone=1.03)
    fringe(h, [(-60, -.400, 1.760, .080), (-42, -.300, 1.800, .092), (-20, -.175, 1.812, .100), (0, -.040, 1.826, .098, .010), (18, .095, 1.812, .100), (40, .235, 1.806, .098, .008), (58, .385, 1.762, .084)], point=2.1, full=.55)
    return h.finish(HEAD)


def hair_messy():
    h = Hair('messy', 7)
    h.cap(NATURAL, .045)
    crown(h, np.linspace(98, 262, 10), lambda f: -30, .100, out=.045, point=1.7, high=.6)
    crown(h, np.linspace(84, 276, 9), lambda f: -6, .094, top=78, lift=(.06, .115, .115, .150), point=1.6, high=.6, turn=8)
    crown(h, np.linspace(108, 252, 6), lambda f: 24, .090, top=82, lift=(.07, .135, .140, .195), point=1.6, high=.6, turn=-10)
    # In front of the ears.
    h.both([at(52, 62, .05), at(66, 32, .095), at(70, 8, .080), [.500, 1.66, .175], [.470, 1.555, .215]], .070, point=1.7, high=.55)
    h.both([at(66, 64, .06), at(80, 34, .115), at(84, 10, .125), at(82, -8, .125)], .080, point=1.6, high=.6)
    # The fringe leans to one side.
    fringe(h, [(-30, -.420, 1.730, .080), (-10, -.330, 1.800, .104, .012), (12, -.170, 1.775, .112), (6, -.090, 1.880, .080, .020), (40, .060, 1.845, .110, .008), (58, .250, 1.790, .112), (52, .175, 1.895, .070, .022), (72, .410, 1.740, .084)], puff=.108)
    # A few that never lie down.
    for a, b, l, w in ((150, 40, .20, .052), (-165, -120, .24, .056), (30, 80, .15, .046)):
        r = at(a, 80, .06)
        d = way(b, 38)
        h.lock([r, r + np.array([0, .085, 0]) + d * .03, r + np.array([0, .13, 0]) + d * l * .6, r + np.array([0, .12, 0]) + d * l], w, root=.8, full=.3, point=1.5, high=.6)
    return h.finish(HEAD)


def hair_spiky():
    h = Hair('spiky', 9)
    h.cap(NATURAL, .045)

    def spike(phi, th, long, w, up=.55, back=.25, bend=.0):
        """Born lying on the head, it turns away from it like a flame."""
        n = way(phi, min(th + 14, 88))
        d = unit(n * .85 + np.array([0, up, -back]))
        m = at(phi, min(th + 15, 86), .085)
        h.lock([at(phi, th - 6, .020), at(phi, th + 5, .070), m, m + d * long * .45 + np.array([0, -.02, 0]), m + d * long + np.array([0, .10 * long, 0])], w, root=.55, full=.36, point=1.45, high=.62, rows=14)
    # Behind, layers that lie down and flick out at their ends; on top, large flames.
    crown(h, np.linspace(104, 256, 8), lambda f: -36, .104, out=.040, point=1.7, high=.55)
    crown(h, np.linspace(94, 266, 8), lambda f: -14, .108, top=76, lift=(.05, .105, .110, .185), point=1.55, high=.60)
    crown(h, np.linspace(104, 256, 6), lambda f: 8, .112, top=80, lift=(.06, .125, .135, .255), point=1.5, high=.62)
    for phi, th, long, w in ((78, 12, .22, .104), (-78, 12, .22, .104), (70, 34, .31, .122), (-70, 34, .31, .122), (112, 36, .34, .126), (-112, 36, .34, .126), (152, 38, .36, .128), (-152, 38, .36, .128),
                             (34, 50, .36, .120), (-34, 50, .36, .120), (0, 58, .40, .124), (88, 62, .40, .128), (-88, 62, .40, .128), (180, 58, .42, .134)):
        spike(phi, th, long, w, .75, .22)
    h.both([at(56, 58, .05), at(68, 28, .090), at(72, 6, .075), [.492, 1.62, .185]], .066, point=1.6)
    fringe(h, [(-44, -.400, 1.790, .088), (-24, -.255, 1.850, .108), (-6, -.060, 1.800, .116, .014), (18, .110, 1.880, .096), (34, .275, 1.835, .108, .010), (50, .405, 1.790, .084)], root=66, puff=.112, point=1.25)
    return h.finish(HEAD)


def long_back(h, low, count=11, layer=True):
    """The curtain behind: it leaves the head at the neck and rests on the back."""
    for i, phi in enumerate(np.linspace(104, 256, count)):
        p = phi if phi < 180 else phi - 360
        e = low + .05 * (i % 2) + .05 * abs(phi - 180) / 76
        r = .50 - .02 * (i % 2)
        h.lock([at(p, 82, .045), at(p, 36, .088), at(p, 0, .085), around(p, 1.52, (.56, .53)), around(p, 1.28, (.47, .44)), around(p, e + .18, (.45, .40)), around(p, e, (.40, .345))], .108, root=.45, full=.66, point=2.0, high=.46, rows=20)
    if layer:
        for i, phi in enumerate(np.linspace(112, 248, count - 3)):
            p = phi if phi < 180 else phi - 360
            h.lock([at(p, 74, .055), at(p, 26, .110), around(p, 1.62, (.605, .585)), around(p, 1.40, (.55, .53)), around(p, 1.20 + .05 * (i % 2), (.49, .47))], .080, root=.4, full=.6, point=1.8, high=.5, rows=18, tone=1.05)


def hair_long():
    h = Hair('long', 11)
    h.cap(NATURAL, .040)
    long_back(h, .80)
    h.both([at(66, 68, .05), at(80, 34, .090), at(84, 4, .088), [.560, 1.56, .08], [.500, 1.33, .12], [.440, 1.12, .175], [.385, .97, .205]], .086, root=.5, full=.6, point=1.9, high=.52, rows=20)
    h.both([at(38, 66, .05), at(58, 36, .098), at(65, 10, .092), [.505, 1.56, .260], [.462, 1.38, .290], [.395, 1.24, .290]], .070, root=.5, full=.55, point=1.8, high=.55, rows=18, tone=1.04)
    fringe(h, [(-58, -.410, 1.735, .080), (-40, -.310, 1.800, .092), (-22, -.190, 1.835, .096, .008), (-6, -.070, 1.815, .094), (10, .050, 1.850, .092, .010), (26, .165, 1.815, .094), (42, .290, 1.830, .094, .006), (58, .405, 1.740, .080)], point=1.6)
    return h.finish(back_skin)


def hair_twintails():
    h = Hair('twintails', 13)
    h.cap(NATURAL, .040)
    # Combed from the middle of the head, and from the nape, to the two ties: none crosses another.
    for s in (-1, 1):
        tie = np.array([s * .415, 2.0, -.12])
        for phi, th in ((7, 48), (9, 72), (172, 80), (175, 60), (176, 40), (177, 20), (177, 0), (176, -18), (172, -32), (146, -38), (120, -30), (98, -14)):
            a = at(s * phi, th, -.030)
            m = (a * .5 + tie * .5)
            d = unit(m - CENTER)
            near = .5 * a + .5 * tie
            f, e = np.degrees(np.arctan2(d[0], d[2])), np.degrees(np.arcsin(d[1]))
            h.lock([a, at(s * (phi * .9 + 104 * .1), th * .9 + 2, .066 if th > -8 else .030), at(f, e, .090), tie + unit(near - tie) * .05 + [s * .012, 0, 0]], .100, root=.75, full=.45, point=3.2, high=.42, tone=.98)
    for s in (-1, 1):
        c = np.array([s * .470, 2.0, -.12])
        for i in range(7):
            a = 2 * np.pi * i / 7
            u = np.array([0, np.cos(a), np.sin(a)])
            o = np.array([s * .16 * np.cos(a), 0, .15 * np.sin(a)])
            e = .98 + .06 * (i % 3)
            h.lock([c + u * .025 - [s * .03, 0, 0], c + [s * .11, .035, 0] + u * .055, c + [s * .185, -.16, 0] + o * .85, c + [s * .185, -.45, .01] + o, c + [s * .130, -.75, .03] + o * .72, [c[0] + s * .055, e, c[2] + .06 + o[2] * .15]],
                   .098, root=.4, full=.48, point=1.8, high=.62, rows=20, out=[u[1] * s + .01, .0, u[2]])
        ribbon(h.part, c, s)
    h.both([at(44, 64, .05), at(62, 34, .090), at(68, 8, .075), [.490, 1.57, .245], [.450, 1.40, .290]], .058, root=.5, full=.5, point=1.7, high=.55)
    fringe(h, [(-56, -.400, 1.745, .080), (-36, -.275, 1.812, .100), (-16, -.120, 1.850, .100, .010), (4, .000, 1.790, .080), (18, .130, 1.850, .100, .010), (38, .280, 1.812, .100), (56, .402, 1.745, .080)], point=1.5)

    def skin(P):
        x = np.abs(P[:, 0])
        k = smooth(.445, .51, x) * smooth(2.12, 2.0, P[:, 1]) * (P[:, 2] < .16)
        return {'head': 1 - k, 'tailL': k * (P[:, 0] < 0), 'tailR': k * (P[:, 0] > 0)}
    return h.finish(skin)


def hair_bun():
    h = Hair('bun', 15)
    h.cap(NATURAL, .035)
    top = np.array([0, 2.335, -.14])
    # Everything goes up to the knot.
    for phi in np.linspace(-180, 180, 20, endpoint=False):
        low = float(NATURAL(abs(phi))) - 3
        side = .055 if abs(phi) < 100 else .065
        h.lock([at(phi, low - 2, -.038), at(phi, low + 7, .022), at(phi, low * .6 + 32, side), at(phi, 66 + low * .1, side * 1.05), top + [np.sin(np.radians(phi)) * .05, -.075, np.cos(np.radians(phi)) * .05]], .108, root=.72, full=.40, point=3.0, high=.40, tone=.98)
    # The knot: three turns wound one over the other.
    h.ball(top + [0, .085, 0], (.185, .150, .185), swirl=1.4)
    for k in range(3):
        a = np.linspace(0, 2 * np.pi * .92, 9) + k * 2.1
        r, y = (.185, .165, .115)[k], (.020, .095, .170)[k]
        pts = [top + [np.cos(b) * r, y + .030 * i / 8, np.sin(b) * r] for i, b in enumerate(a)]
        h.lock(pts, .072, root=.5, full=.4, point=3, high=.75, rows=20, out=np.array([0, .35, 0]) + unit(np.array([np.interp(np.linspace(0, 1, 20), np.linspace(0, 1, 9), [(p - top)[j] for p in pts]) for j in range(3)]).T * [1, 0, 1]))
    a = np.linspace(0, 2 * np.pi, 25)
    V, T = pipe(top + np.stack([np.cos(a) * .112, np.full(25, -.040), np.sin(a) * .112], 1), .026, 9, cap=False, up=(0, 1, 0))
    h.part.add('cloth', V, T, rgb('#d8433f'), 'head')
    # A pin with a small flower.
    V, T = pipe([top + [-.290, .150, .07], top + [.270, .050, .02]], [.012, .015], 9)
    h.part.add('gold', V, T, rgb('#f0bb45'), 'head')
    flower(h.part, top + [-.302, .154, .078], .078, rgb('#f7b6c4'), rgb('#f2c04e'), rot(0, -60, 0), 'head')
    # Loose locks at the temples and a light fringe.
    h.both([at(46, 52, .035), at(62, 28, .080), at(68, 6, .070), [.485, 1.60, .230], [.450, 1.47, .275]], .048, root=.4, full=.5, point=1.6, high=.55)
    fringe(h, [(-26, -.385, 1.790, .080), (-20, -.250, 1.880, .092, .008), (4, -.330, 1.850, .060, .018), (28, .070, 1.905, .100), (34, .235, 1.880, .100, .010), (46, .385, 1.800, .086)], root=70, puff=.085)
    return h.finish(HEAD)


def snail(h, c, n, r, w, phase=0.0, hand=1, turns=1.45, tone=1.0, rise=.5, sides=9):
    """A curl: a lock that winds around itself, its middle standing out of the head."""
    n = unit(np.asarray(n, float))
    e = unit(np.cross(n, [.13, 1, .21])); f = np.cross(n, e)
    t = np.linspace(0, 1, 18)
    a = phase + hand * t * turns * 2 * np.pi
    k = r * (1 - .80 * t ** .9)
    pts = np.asarray(c) + (np.cos(a) * k)[:, None] * e + (np.sin(a) * k)[:, None] * f + (r * rise * t ** 1.3)[:, None] * n
    h.lock(list(pts), w, root=.35, full=.45, point=3.4, high=.85, rows=26, sides=sides, out=n, tone=tone)


def curls(h, line, r, count, lift, spread=1.62, sides=9):
    """Curls all over the scalp, above line(|phi|)."""
    k = np.arange(count) + .5
    th = np.degrees(np.arcsin(1 - spread * k / count))
    phi = (k * 137.50776) % 360 - 180
    for i, (p, t) in enumerate(zip(phi, th)):
        if t < line(abs(p)):
            continue
        s = r * h.r.uniform(.90, 1.15)
        snail(h, at(p, t, lift + h.r.uniform(-.008, .012)), way(p, t + 10), s, s * .56, h.r.uniform(0, 6.28), 1 if i % 2 else -1, tone=h.r.uniform(.94, 1.06), sides=sides)


FOREHEAD = ((-.390, 1.900, .092), (-.255, 1.965, .112), (-.300, 1.862, .066), (-.085, 1.940, .120), (.030, 2.010, .100), (.105, 1.915, .092), (.235, 1.972, .116), (.300, 1.880, .074), (.395, 1.905, .092))


def hair_curly():
    h = Hair('curly', 17)
    h.cap(lambda f: np.minimum(NATURAL(f), 26), .060, tone=.78)
    curls(h, lambda f: float(np.interp(f, [0, 35, 52, 64, 72, 84, 100, 125, 180], [36, 33, 24, 4, -8, -4, -8, -28, -38])), .138, 70, .072)
    for i, (x, y, r) in enumerate(FOREHEAD):
        snail(h, face_at(x, y, .040), [x * 1.4, .25, 1], r, r * .56, i * 2.1, 1 if i % 2 else -1)
    return h.finish(HEAD)


def ringlet(h, start, end, r, w, turns, tone=1.0, phase=0.0, sway=(0, 0, 0)):
    """A lock wound like a spring."""
    n = int(turns * 12) + 4
    t = np.linspace(0, 1, n)
    a, b = np.asarray(start, float), np.asarray(end, float)
    mid = a + (b - a) * t[:, None] + np.sin(np.pi * t)[:, None] * np.asarray(sway, float)
    k = r * smooth(0, .12, t) * (1 - .35 * smooth(.6, 1, t))
    an = t * turns * 2 * np.pi + phase
    pts = mid + np.stack([np.cos(an) * k, 0 * k, np.sin(an) * k], 1)
    m = int(turns * 14.5) + 6
    out = np.stack([np.interp(np.linspace(0, 1, m), t, v) for v in (np.cos(an), .25 + 0 * an, np.sin(an))], 1)
    h.lock(list(pts), w, root=.7, full=.4, point=3.2, high=.8, rows=m, sides=8, out=out, tone=tone)


def hair_curly_long():
    h = Hair('curly_long', 19)
    h.cap(lambda f: np.minimum(NATURAL(f), 27), .060, tone=.78)
    curls(h, lambda f: float(np.interp(f, [0, 30, 50, 70, 180], [36, 33, 26, 12, 4])), .136, 64, .068, sides=8)
    # A darker curtain under the curls, so nothing shows through.
    for phi in np.linspace(112, 248, 8):
        p = phi if phi < 180 else phi - 360
        h.lock([at(p, 20, .05), at(p, -14, .05), around(p, 1.42, (.46, .43)), around(p, 1.16, (.42, .39))], .110, root=.8, full=.5, point=3, high=.4, tone=.62)
    for i, phi in enumerate(np.linspace(72, 288, 14)):
        p = phi if phi < 180 else phi - 360
        behind = smooth(95, 130, abs(p))
        e = 1.12 - .16 * behind + .05 * (i % 2)
        wide = (.575, .53) if i % 2 else (.535, .49)
        ringlet(h, at(p, 14, .075), around(p, e, wide), .046, .070, 3.4 - .3 * (i % 2), phase=i * 1.7, sway=np.array([np.sin(np.radians(p)), 0, np.cos(np.radians(p))]) * .06)
    for i, phi in enumerate(np.linspace(100, 260, 8)):
        p = phi if phi < 180 else phi - 360
        ringlet(h, at(p, 20, .110), around(p, 1.27 + .04 * (i % 2), (.625, .60)), .042, .066, 2.5, phase=i * 2.3, tone=1.05, sway=np.array([np.sin(np.radians(p)), 0, np.cos(np.radians(p))]) * .05)
    for s in (-1, 1):
        ringlet(h, at(s * 56, 22, .070), [s * .475, 1.30, .275], .036, .054, 3.0, phase=1 + s, sway=[s * .055, 0, .02], tone=1.03)
    for i, (x, y, r) in enumerate(FOREHEAD):
        snail(h, face_at(x, y + .015, .040), [x * 1.4, .25, 1], r, r * .56, i * 2.6, -1 if i % 2 else 1)
    return h.finish(back_skin)


# --- beards -----------------------------------------------------------------------------------------------------------
def moustache(h, reach, w, up=.012, high=.55):
    for s in (-1, 1):
        h.lock([face_at(s * .004, 1.535, .006), face_at(s * reach * .35, 1.539, .020), face_at(s * reach * .75, 1.524, .018), face_at(s * reach, 1.522 + up, .010)], w, root=.72, full=.34, point=1.7, high=high, out=(s * .2, .15, 1), tone=.98)


def jaw(h, top, low, lift, tone=.95, wide=86, rows=12, n=46):
    """A short beard: one clean shape from ear to ear, that goes into the skin at its edges. top, low (|phi|): its edges in degrees."""
    phi = np.linspace(-wide, wide, n)
    a, b = top(np.abs(phi)), low(np.abs(phi))
    G = []
    for k in np.linspace(0, 1, rows):
        side = np.clip((wide - np.abs(phi)) / 10, 0, 1)
        G.append(on_skull(way(phi, a + (b - a) * k), lift * np.sin(np.pi * np.clip(k * .98 + .01, 0, 1)) ** .45 * side ** .6 - .005, ON[0]))
    G = np.array(G)
    V, T = G.reshape(-1, 3), sheet(G, False)
    N = sp._vertex_normals(V, T)
    if (N * (V - CENTER)).sum() < 0:
        T, N = T[:, ::-1], -N
    F = unit(np.gradient(G, axis=0) + 1e-9).reshape(-1, 3)
    h._add(V, T, N, tone, np.repeat(np.linspace(.35, .8, rows), n), np.full(len(V), .5), F, np.tile(np.linspace(-40, 40, n), rows))


# From the ears along the cheeks, under the mouth.
TOP = lambda f: np.interp(f, [0, 9, 16, 26, 40, 60, 86], [-45, -44, -38, -32, -28, -19, 0])
LOW = lambda f: np.interp(f, [0, 30, 60, 86], [-68, -64, -48, -16])


def beard_mustache():
    h = Hair('mustache', 1, 'beard-')
    moustache(h, .150, .030, .030)
    return h.finish(HEAD)


def beard_goatee():
    h = Hair('goatee', 2, 'beard-')
    for x, w, e in ((-.045, .034, 1.345), (.045, .034, 1.345), (0, .046, 1.300)):
        h.lock([face_at(x * .7, 1.445, .000), face_at(x, 1.410, .026), [x * .8, 1.365, .405], [x * .3, e, .395]], w, root=.75, full=.35, point=1.8, high=.6, out=(x * 3, -.1, 1))
    moustache(h, .098, .022, -.010)
    return h.finish(HEAD)


def beard_short():
    h = Hair('short', 3, 'beard-')
    jaw(h, TOP, LOW, .020)
    moustache(h, .112, .024, -.022)
    return h.finish(HEAD)


def beard_full():
    h = Hair('full', 4, 'beard-')
    jaw(h, TOP, LOW, .036)
    for phi, long, w in ((-60, .09, .070), (-45, .13, .078), (-30, .17, .082), (-15, .205, .084), (15, .205, .084), (30, .17, .082), (45, .13, .078), (60, .09, .070), (0, .235, .092)):
        t = float(TOP(abs(phi))) - 6
        a, m = at(phi, t, .012), at(phi, t - 14, .050)
        h.lock([a, m, m * [.86, 1, .96] + [0, -long * .55, .0], m * [.62, 1, .88] + [0, -long, .0]], w, root=.6, full=.4, point=2.1, high=.5)
    moustache(h, .135, .036, -.018, .65)
    return h.finish(HEAD)


STYLES = {k.replace('_', '-', 1): f for k, f in list(globals().items()) if k.startswith(('hair_', 'beard_'))}

if __name__ == '__main__':
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    ground = {}
    for w in sys.argv[2:] or list(STYLES):
        strong = w.replace('hair-', '') not in FINE
        ON[0] = STRONG if strong else SKULL
        if strong not in ground:
            ground[strong] = sp.base(strong)
        STYLES[w]().save(out, [ground[strong]])

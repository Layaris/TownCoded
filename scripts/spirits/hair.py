"""Hair and beards of the spirits. Locks are born on the scalp and fall by themselves: each one is traced step by step, combed by its
style, pulled down by its weight, held away by the head, the shoulders and the locks below. The game draws the single hairs on them.

    python scripts/spirits/hair.py out/ [hair-bob beard-full ...]     then     node scripts/spirits/pack.mjs out/hair-*.glb out/beard-*.glb

What a vertex carries: red = tone, green = how far along the lock (0 root, 1 end), blue = place across it (0..1), alpha = shade ·
_FLOW = direction of the lock, and across it counted in single hairs.
"""
import os
import sys

import numpy as np

import spirit as sp
from spirit import CENTER, HEAD, SKULL, Part, back_skin, blob, curve, field, flower, on_skull, pipe, rgb, ribbon, rot, sheet, smooth, spin, unit

# Shoulders, chest and upper arms: long hair rests on them.
BODY = [((0, 1.02, -.01), (.34, .27, .235)), ((-.30, 1.10, -.01), (.115, .13, .125)), ((.30, 1.10, -.01), (.115, .13, .125)), ((0, 1.22, -.03), (.16, .14, .15))]
HAIRS = .0080  # how wide one drawn hair is


def way(phi, th):
    """phi: 0 forward, 90 to +x, 180 behind; th: 90 straight up."""
    phi, th = np.radians(phi), np.radians(th)
    return np.stack(np.broadcast_arrays(np.sin(phi) * np.cos(th), np.sin(th), np.cos(phi) * np.cos(th)), -1)


def angles(P):
    d = unit(P - CENTER)
    return np.degrees(np.arctan2(d[:, 0], d[:, 2])), np.degrees(np.arcsin(np.clip(d[:, 1], -1, 1)))


def slope(P, Q):
    e = .004
    g = np.stack([field(P + e * np.eye(3)[k], Q) - field(P - e * np.eye(3)[k], Q) for k in range(3)], 1)
    return unit(g + 1e-9)


def volume(P, crown=.075, side=.055, back=.03):
    """Hair makes a head rounder: this much above the skull."""
    d = unit(P - CENTER)
    return crown * np.clip(d[:, 1], 0, 1) ** 1.8 + side * np.abs(d[:, 0]) ** 2 * smooth(-.75, .1, d[:, 1]) + back * np.clip(-d[:, 2], 0, 1) ** 2 * smooth(-.8, -.1, d[:, 1])


def there_and_back(n, times):
    """Hairs counted across a wide sheet: the file holds only -64 to 64, so they are counted up and down."""
    k = np.arange(n) / (n - 1) * times
    return 120 * np.abs((k + 1) % 2 - 1) - 60


class Hair:
    def __init__(self, name, seed=3, kind='hair-'):
        self.part = Part(kind + name + ('-3' if kind == 'hair-' else '-2'))
        self.r = np.random.default_rng(seed)
        self.V, self.T, self.C, self.F, self.N, self.n = [], [], [], [], [], 0
        self.far = [], []

    # -- where locks are born
    def roots(self, n, line, top=90, whorl=None, jitter=.35):
        """About n places spread evenly over the scalp, above `line(|phi|)`."""
        k = np.arange(4 * n) + .5
        th = np.degrees(np.arcsin(1 - 2 * k / (4 * n)))
        phi = (k * 137.50776) % 360 - 180
        th, phi = th + self.r.normal(0, 1, len(k)) * jitter * 6, phi + self.r.normal(0, 1, len(k)) * jitter * 6
        ok = (th > line(np.abs(phi))) & (th < top)
        return phi[ok], np.minimum(th[ok], 89)

    # -- how they fall
    def trace(self, phi, th, long, comb, lift=.05, weight=.0, inertia=5.0, comb_w=1.0, hold=.6, start=None, steps=44, rise=.22, room=volume, hang=None, fade=None):
        """Paths of locks (locks, steps, 3). comb(P, s) says where the style wants them to go; weight(s) how much they hang; hold how long they stay on the head."""
        n = len(phi)
        long, lift, hold = (np.broadcast_to(np.asarray(x, float), n) for x in (long, lift, hold))
        p = on_skull(way(phi, th), .004)
        N = slope(p, SKULL.Q)
        v = unit(comb(p, 0.0) + N * .35) if start is None else unit(start)
        out, nor = [p.copy()], [N]
        down = np.array([0, -1.0, 0])
        for i in range(1, steps):
            s = i / (steps - 1)
            g = weight(s) if callable(weight) else weight
            c = comb_w(s) if callable(comb_w) else comb_w
            v = unit(v * inertia + comb(p, s) * np.reshape(c, (-1, 1)) + down * np.reshape(g, (-1, 1)))
            p = p + v * (long / (steps - 1))[:, None]
            N = slope(p, SKULL.Q)
            ramp = smooth(0, rise, np.full(n, s))
            d = field(p, SKULL.Q) - (room(p) + lift) * ramp * (fade(s) if fade else 1) - .003
            inside = np.minimum(d, 0)
            stay = np.where(s < hold, 1.0, np.maximum(1 - (s - hold) / .18, 0)) * .55
            p = p - N * (inside + np.maximum(d, 0) * stay)[:, None]
            hit = (d < .002)[:, None]
            if hang:
                q = (p - CENTER) * [1, 0, 1]
                r = np.linalg.norm(q, axis=1)
                p = p + q * ((hang(p) + lift - r) / np.maximum(r, .05) * smooth(1.88, 1.68, p[:, 1]) * .40)[:, None]
            v = np.where(hit, unit(v - N * np.minimum((v * N).sum(1), 0)[:, None]), v)
            for at, r in BODY:
                r = np.asarray(r) + .012 + lift[:, None] * .35
                q = (p - at) / r
                l = np.linalg.norm(q, axis=1)
                p = np.where((l < 1)[:, None], at + q / np.maximum(l, 1e-6)[:, None] * r, p)
            out.append(p.copy()); nor.append(N)
        return np.stack(out, 1), np.stack(nor, 1)

    def cut(self, P, N, end, front=False):
        """Each path ends where it first comes down to its height `end`."""
        n, m = P.shape[:2]
        low = P[:, :, 1] < np.reshape(np.broadcast_to(end, n), (-1, 1))
        low &= np.arange(m) > m * .15
        at = np.where(low.any(1), low.argmax(1), m - 1)
        out, nor = np.empty_like(P), np.empty_like(N)
        for i in range(n):
            t = np.linspace(0, at[i], m)
            for k in range(3):
                out[i, :, k], nor[i, :, k] = np.interp(t, np.arange(m), P[i, :, k]), np.interp(t, np.arange(m), N[i, :, k])
        return out, unit(nor)

    def clear(self, P, N, x=.39, top=1.90, wide=9):
        """Without the locks that would cross the face; from `wide` on they are pressed towards the head, still in their order."""
        bad = ((np.abs(P[:, :, 0]) < x) & (P[:, :, 2] > .15) & (P[:, :, 1] < top)).any(1)
        x = np.abs(P[:, :, 0])
        over = np.maximum(x - wide, 0)
        P = P.copy()
        P[:, :, 0] = np.sign(P[:, :, 0]) * (x - over * .4 - np.maximum(over - .06, 0) * .45)
        return P[~bad], N[~bad]

    def whorl(self, n, near=(5, 26), skip=50, jitter=.4):
        """Places around the whorl; `skip`: none within this angle of straight ahead. Also gives that angle."""
        a = np.linspace(skip, 360 - skip, n, endpoint=False) + self.r.uniform(-jitter, jitter, n) * 360 / n
        r = np.radians(near[0] + (near[1] - near[0]) * ((np.arange(n) * .618) % 1))
        e1 = unit(np.array([0, 0, 1.0]) - WHORL * WHORL[2])
        e2 = np.cross(WHORL, e1)
        a_ = np.radians(a)
        d = np.cos(r)[:, None] * WHORL + np.sin(r)[:, None] * (np.cos(a_)[:, None] * e1 + np.sin(a_)[:, None] * e2)
        return *angles(CENTER + d), a

    def part_line(self, n, a0=46, a1=128, fan=.35, x=0.0):
        """Places along a parting: from the forehead over the top, and fanning out where it ends behind. x: how far from the middle, degrees."""
        m = int(n * (1 - fan)); m -= m % 2
        a = np.radians(np.repeat(np.linspace(a0, a1, m // 2), 2) + self.r.uniform(-2, 2, m))
        side = np.tile([1.0, -1.0], m // 2) * np.radians(self.r.uniform(1.0, 5.0, m)) + np.radians(x)
        d = np.stack([np.sin(side), np.cos(side) * np.sin(a), np.cos(side) * np.cos(a)], 1)
        k = n - m
        b = np.radians(np.linspace(-80, 80, k) + self.r.uniform(-4, 4, k)); r = np.radians(self.r.uniform(3, 14, k))
        c = np.array([np.sin(np.radians(x)), np.sin(np.radians(a1)), np.cos(np.radians(a1))])
        down = unit(np.array([0, -1.0, 0]) + c * c[1]); right = np.cross(down, c)
        f = np.cos(r)[:, None] * c + np.sin(r)[:, None] * (np.cos(b)[:, None] * down + np.sin(b)[:, None] * right)
        return angles(CENTER + np.concatenate([d, f]))

    def clump(self, P, every=3.5, amount=.6, power=1.6, key=None):
        """Neighbours lean on each other: their ends come together in points."""
        n = len(P)
        key = P[:, 6] if key is None else key
        lead = [int(self.r.integers(n))]
        d = np.linalg.norm(key - key[lead[0]], axis=1)
        for _ in range(max(1, int(n / every)) - 1):
            lead.append(int(np.argmax(d)))
            d = np.minimum(d, np.linalg.norm(key - key[lead[-1]], axis=1))
        who = np.array(lead)[np.argmin(np.linalg.norm(key[:, None] - key[lead][None], axis=2), 1)]
        s = np.linspace(0, 1, P.shape[1])[None, :, None] ** power
        a = amount * self.r.uniform(.6, 1.15, n)[:, None, None]
        return P + (P[who] - P) * s * np.clip(a, 0, 1)

    # -- what is drawn
    def _add(self, V, T, N, tone, along, across, flow, hairs, far=None):
        """far: the triangles of the two lighter copies."""
        for k in (0, 1):
            self.far[k].append(np.asarray(T if far is None else far[k]) + self.n)
        self.V.append(V); self.T.append(np.asarray(T) + self.n); self.N.append(N)
        self.C.append(np.stack([tone, along * 1.0, across], 1)); self.F.append(np.concatenate([flow, np.reshape(hairs, (-1, 1))], 1))
        self.n += len(V)

    def lock(self, pts, w, out=None, n=12, high=.30, root=.45, fat=.45, sharp=1.5, tone=1.0, tip=.0, waves=None, twist=0.0, even=1.35, from_=0.0, lean=.62):
        """One lock: thin where it is born, full in the middle, a point at the end. `out`: which way is outside along it."""
        p = np.asarray(pts, float)
        fine = curve(p, 90) if len(p) < 60 else p
        o = unit(fine - CENTER) if out is None else np.broadcast_to(np.asarray(out, float), fine.shape) if np.ndim(out) == 1 else np.asarray(out, float)
        if len(o) != len(fine):
            o = np.stack([np.interp(np.linspace(0, 1, len(fine)), np.linspace(0, 1, len(o)), o[:, k]) for k in range(3)], 1)
        if waves:
            size, turns, at, flat = waves
            t = np.linspace(0, 1, len(fine))
            d = unit(np.gradient(fine, axis=0)); oo = unit(o - d * (o * d).sum(1)[:, None]); s = np.cross(d, oo)
            k = (size * smooth(.02, .30, t))[:, None]
            a = (turns * 2 * np.pi * t + at)[:, None]
            fine = fine + (np.cos(a) * s + np.sin(a) * oo * flat) * k
            o = unit(oo + (np.sin(a) * oo * flat + np.cos(a) * s * .8) * .9 * smooth(.02, .3, t)[:, None])
        t = np.linspace(0, 1, n)
        t = t if waves else 1 - (1 - t) ** even
        i = t * (len(fine) - 1)
        j = np.minimum(i.astype(int), len(fine) - 2); f = (i - j)[:, None]
        q, o = fine[j] * (1 - f) + fine[j + 1] * f, o[j] * (1 - f) + o[j + 1] * f
        d = unit(np.gradient(q, axis=0))
        o = unit(o - d * (o * d).sum(1)[:, None])
        if twist:
            a = (np.radians(twist) * t)[:, None]
            o = o * np.cos(a) + np.cross(d, o) * np.sin(a)
        s = np.cross(d, o)
        prof = (root + (1 - root) * smooth(0, .35, t)) * np.maximum(1 - np.maximum((t - fat) / (1 - fat), 0) ** sharp, 0)
        prof = np.maximum(prof, max(tip, .02))[:, None]
        H = high * w
        # Left, middle, right: the underside is the flat face between the first and the last.
        rows = np.stack([q - s * w * prof, q + o * H * prof, q + s * w * prof], 1)
        nor = np.stack([unit(o * (1.4 - lean) - s * lean), o, unit(o * (1.4 - lean) + s * lean)], 1)
        T = sheet(rows)
        m = n * 3
        hairs = max(3, round(2 * w / HAIRS))
        shift = float(self.r.integers(-34, 34))
        x = np.tile(np.array([0, .5, 1]), n)
        lum = tone * self.r.uniform(.90, 1.10)
        self._add(rows.reshape(-1, 3), T, nor.reshape(-1, 3), np.full(m, lum), np.repeat(from_ + (1 - from_) * t, 3), x, np.repeat(d, 3, 0), shift + x * min(hairs, 28), [self._skip(n, 3, max(4, round(n * a)), 1, True, flat) for a, flat in ((.42, False), (.27, True))])

    @staticmethod
    def _skip(rows, cols, keep, step, closed, flat=False):
        """The triangles of a sheet with only `keep` of its rows and a column every `step`. flat: a ribbon seen from both sides."""
        r = np.unique(np.round(np.linspace(0, rows - 1, keep)).astype(int))
        c = np.array([0, 2]) if flat else np.unique(np.append(np.arange(0, cols, step), cols - 1))
        G = (r[:, None] * cols + c[None]).astype(int)
        T = sheet(np.zeros((len(r), len(c), 3)), closed or flat)
        return G.ravel()[T]

    def locks(self, P, N, w, tone=1.0, n=12, waves=None, **k):
        """Every path of a trace. w, tone: numbers or one for each."""
        w, tone = np.broadcast_to(w, len(P)), np.broadcast_to(tone, len(P))
        for i in range(len(P)):
            self.lock(P[i], w[i] * self.r.uniform(.72, 1.28), out=N[i], tone=tone[i], n=n, waves=waves(i) if waves else None, **k)

    def scalp(self, line, lift=.010, tone=.55, comb=None, rows=18, n=61, soft=8, room=None):
        """The hair right on the skull, under the locks: at the hairline it thins out hair by hair."""
        phi = np.linspace(-180, 180, n)
        lo = line(np.abs(phi)) - soft
        G, N, S = [], [], np.linspace(0, 1, rows)
        for k in S:
            d = way(phi, 90 + (lo - 90) * k)
            g = on_skull(d, lift * min(1, (1.0 - k) * 5) + .007)
            if room:
                g = g + unit(d) * (room(g) * min(1, (1 - k) * 4))[:, None]
            G.append(g)
        G = np.array(G)
        F = unit(np.gradient(G, axis=0)).reshape(-1, 3)
        V = G.reshape(-1, 3)
        if comb is not None:
            F = unit(comb(V, .5))
        N = slope(V, SKULL.Q)
        span = np.repeat((90 - (90 + (lo - 90) * S[:, None])).reshape(-1), 1)
        full = np.repeat((90 - lo)[None], rows, 0).reshape(-1)
        along = np.clip(1 - (full - span) / 26, .30, 1)
        ring = np.repeat(np.sin(np.radians(90 - (90 + (lo.mean() - 90) * S)))[:, None], n, 1).reshape(-1)
        x = np.tile(there_and_back(n, 3), rows)
        self._add(V, sheet(G, False)[:, ::-1], N, np.full(len(V), tone), along, np.full(len(V), .5), F, x, [self._skip(rows, n, k, s, False)[:, ::-1] for k, s in ((9, 2), (6, 4))])

    def finish(self, skin):
        V, T = np.concatenate(self.V), np.concatenate(self.T)
        self.part.add('hair', V, T, np.concatenate(self.C), skin, np.concatenate(self.N), np.concatenate(self.F))
        self.part.bits[-1]['far'] = [np.concatenate(f) for f in self.far]
        return self.part


# --- ways to comb -----------------------------------------------------------------------------------------------------
WHORL = way(170, 66)


def from_whorl(P, turn=.35):
    """Away from the whorl on the crown, turning a little, as hair grows."""
    d = unit(P - CENTER)
    a = d - WHORL * (d @ WHORL)[:, None]
    a = unit(a + 1e-6)
    return unit(a + np.cross(WHORL, a) * turn * np.exp(-((1 - d @ WHORL) / .5) ** 2)[:, None])


def tangent(P, D):
    n = unit(P - CENTER)
    return unit(D - n * (D * n).sum(1)[:, None] + 1e-9)


def toward(P, c):
    return tangent(P, unit(np.asarray(c, float) - P))


def face_at(x, y, lift=.0):
    """The skin of the face straight behind (x, y)."""
    z = np.linspace(.66, -.1, 300)
    P = np.stack([np.full(300, x), np.full(300, y), z], 1)
    k = np.argmax(field(P, SKULL.Q) < 0)
    return np.array([x, y, z[k] + lift])


NATURAL = lambda f: np.interp(f, [0, 25, 45, 60, 74, 92, 104, 125, 180], [36, 35, 31, 20, -2, 4, -8, -22, -29])


def from_line(P, a0=46, a1=128, x=0.0, back=.22):
    """Away from the nearest point of a parting, a little backwards."""
    d = unit(P - CENTER)
    a = np.clip(np.degrees(np.arctan2(d[:, 1], d[:, 2])), a0, a1)
    a = np.where(d[:, 1] < 0, np.where(d[:, 2] > 0, a0, a1), a)
    a, k = np.radians(a), np.sin(np.radians(x))
    c = np.stack([np.full(len(a), k), np.sin(a), np.cos(a)], 1)
    return tangent(P, unit(d - c + 1e-5) + np.array([0, 0, -back]) * np.clip(d[:, 1:2], 0, 1))


def hanging(table, front=.94, back=.98, wide=1.0):
    """How far from the middle the hair hangs, by height; an oval seen from above."""
    y, r = zip(*sorted(table))

    def at(P):
        q = unit((P - CENTER) * [1, 0, 1])
        return np.interp(P[:, 1], y, r) * (1 - (1 - front) * np.clip(q[:, 2], 0, 1) - (1 - back) * np.clip(-q[:, 2], 0, 1)) * (1 + (wide - 1) * np.abs(q[:, 0]))
    return at


def fringe(h, ends, root=(0, 72), spread=26, w=.050, lift=.050, puff=.030, swoop=0.0, tone=1.0, n=13, clump=.45, high=.24, **k):
    """Hair over the forehead: every lock leaves the top of the head, swells over the hairline and comes down to its place (x, y) on the face."""
    e = np.array(sorted(ends, key=lambda q: h.r.random()))
    m = len(e)
    phi = root[0] + np.sign(e[:, 0] + 1e-6) * spread * np.abs(e[:, 0] / .36) ** .8 + h.r.uniform(-4, 4, m)
    th = root[1] + h.r.uniform(-7, 7, m)
    T = np.stack([face_at(x, y, .03) for x, y in e])
    aside = np.array([1.0, 0, 0]) * swoop

    def comb(P, s):
        far = np.linalg.norm(T - P, axis=1)[:, None]
        return toward(P, T - aside * np.clip(far / .5, 0, 1)) + np.array([0, -.10, 0])
    room = lambda P: volume(P) + puff * np.exp(-((unit(P - CENTER)[:, 1] - .62) / .28) ** 2)
    P, N = h.trace(phi, th, np.full(m, 1.15), comb, lift=lift * h.r.uniform(.75, 1.25, m), inertia=2.4, hold=1.2, room=room, rise=.12, fade=lambda s: 1 - .35 * smooth(.45, .9, s))
    P, N = h.cut(P, N, e[:, 1])
    P = h.clump(P, 2.6, clump, 2.2)
    # None that turns sideways at its end.
    ok = unit(P[:, -1] - P[:, -9])[:, 1] < -.72
    P, N = P[ok], N[ok]
    h.locks(P, N, w, tone=tone, n=n, high=high, **{**dict(root=.35, fat=.50, sharp=1.35, even=1.0, lean=.45), **k})


def row(h, y, count=(15, 13), wide=.385, wild=.022):
    """Ends of a fringe: two layers from temple to temple, along the line y(x)."""
    out = []
    for k, c in enumerate(count):
        for x in np.linspace(-wide, wide, c) + h.r.uniform(-.010, .010, c):
            out.append((float(x), float(y(x) + h.r.uniform(-wild, wild) + .012 * k)))
    return out


# --- hairstyles -------------------------------------------------------------------------------------------------------
STRAIGHT = dict(root=.30, fat=.70, sharp=2.0, high=.17, lean=.42, even=.90)


def hair_spiky():
    """Short sides, the top thrown up and back in strong points, some falling on the forehead."""
    h = Hair('spiky', 5)
    room = lambda P: volume(P, .035, .040, .030)
    h.scalp(NATURAL, comb=from_whorl)
    # Sides and nape: combed down and back from the temples, close to the head.
    for count, near, lift, tone, up_ in ((56, (52, 66), .014, .84, 0), (44, (36, 54), .032, .95, .10)):
        phi, th, a = h.whorl(count, near, skip=74)
        end = np.interp(np.abs(((a + 180) % 360) - 180), [70, 84, 100, 125, 180], [1.70, 1.72, 1.62, 1.50, 1.44]) + up_ + h.r.uniform(-.035, .035, count)
        P, N = h.trace(phi, th, np.full(count, .75), lambda P, s: unit(from_whorl(P, .1) + np.array([0, -.35, -.40])), lift=lift, weight=.25, hold=1.2, room=room)
        P, N = h.cut(P, N, end)
        h.locks(h.clump(P, 3.0, .55, 1.6), N, .046, tone=tone, n=9, root=.45, fat=.45, sharp=1.3, high=.24, lean=.5)
    # The top: strong points, the higher the steeper.
    phi, th = h.roots(105, lambda f: np.interp(f, [0, 45, 70, 110, 180], [44, 40, 30, 22, 18]))
    r = h.r.uniform(-1, 1, (len(phi), 3))

    def up(P, s):
        d = unit(P - CENTER)
        return unit(d * .85 + np.array([0, .70, -.42]) + r * .22)
    base = on_skull(way(phi, th))
    long = np.interp(th, [14, 40, 65, 90], [.26, .37, .42, .38]) * h.r.uniform(.80, 1.14, len(phi))
    P, N = h.trace(phi, th, long, up, lift=.0, weight=lambda s: .1 * s, inertia=3.0, hold=0, start=up(base, 0) + unit(base - CENTER) * .3, room=lambda P: np.zeros(len(P)))
    # A bend near the end gives each point its own swing.
    s = np.linspace(0, 1, P.shape[1])[None, :, None] ** 2
    P = P + s * (r[:, None] * .05 + np.array([0, .0, -.05]))
    P = h.clump(P, 4.4, .88, 1.1)
    h.locks(P, N, .064, tone=h.r.uniform(.92, 1.08, len(P)), n=11, root=.80, fat=.22, sharp=1.05, high=.38, lean=.55)
    fringe(h, row(h, lambda x: 1.90 - .10 * abs(x) / .36 + .03 * np.sin(x * 21), (11, 9), .36, .03), root=(8, 62), spread=30, w=.050, lift=.055, puff=.065, swoop=.10, clump=.75, fat=.38, sharp=1.2, high=.32)
    sideburns(h, 1.66, .10)
    nape(h, NATURAL)
    return h.finish(HEAD)


def nape(h, line, long=.10, tone=.86, w=.024, a0=100):
    """Short hair along the hairline behind the ears: it thins out on the neck instead of ending in a line."""
    for r, (n, over, l) in enumerate(((44, -5, .9), (36, 2, 1.1), (26, 10, 1.3))):
        for f in np.linspace(a0, 360 - a0, n) + h.r.uniform(-2, 2, n):
            side = 180 - f
            th = line(180 - abs(side)) + over + h.r.uniform(-2, 2)
            drop = np.degrees(long * l * h.r.uniform(.7, 1.25) / .5)
            turn = np.sign(side) * -h.r.uniform(0, 5)  # towards the middle of the neck
            a, b, c = (on_skull(way(f - turn * k, th - drop * k), u)[0] for k, u in ((0, .004), (.5, .018), (1, .008)))
            h.lock([a, b, c], w * h.r.uniform(.8, 1.2), n=6, root=.5, fat=.35, sharp=1.2, high=.2, tone=tone + .04 * r + h.r.uniform(-.05, .05))


def sideburns(h, y, long, w=.026):
    """Short hair in front of the ears."""
    for s in (-1, 1):
        for phi, th in ((70, 10), (74, 6), (78, 10), (67, 16), (82, 14)):
            a = on_skull(way(s * phi, th + 8), .004)[0]
            b = on_skull(way(s * (phi + h.r.uniform(-2, 2)), th - 4), .028)[0]
            c = b + np.array([s * .004, -long * h.r.uniform(.7, 1.2), .012 * h.r.uniform(-1, 1)])
            h.lock([a, spin(a, b, .5) + [s * .012, 0, 0], b, c], w, n=8, tone=.92, fat=.3, sharp=1.2)


def hair_messy():
    """Medium length, layered, the fringe thrown to one side."""
    h = Hair('messy', 11)
    h.scalp(NATURAL, comb=from_whorl, room=lambda P: volume(P) * .5)
    for count, near, lift, tone, w, ends, out in (
            (54, (20, 46), .020, .80, .054, [1.66, 1.62, 1.50, 1.44, 1.42], .35),
            (50, (8, 30), .048, .95, .054, [1.76, 1.72, 1.62, 1.60, 1.58], .75),
            (44, (4, 22), .070, 1.05, .052, [1.90, 1.88, 1.84, 1.80, 1.80], .95)):
        phi, th, a = h.whorl(count, near, skip=66 if out < .5 else 52)
        end = np.interp(np.abs(((a + 180) % 360) - 180), [50, 80, 105, 140, 180], ends) + h.r.uniform(-.06, .06, count)
        r, r2 = h.r.normal(0, 1, (count, 3)), h.r.normal(0, 1, (count, 3))

        def comb(P, s):
            bend = np.sin(s * 7 + r[:, :1] * 3) * .22
            c = from_whorl(P, .55)
            return unit(c + np.cross(unit(P - CENTER), c) * bend + np.array([0, -.35, 0]) + r * .10)
        P, N = h.trace(phi, th, np.full(count, 1.35), comb, lift=lift * h.r.uniform(.8, 1.3, count), weight=.25, inertia=3.2, hold=1.2)
        P, N = h.cut(P, N, end)
        ok = (np.abs(P[:, -1, 0]) > .40) | (P[:, -1, 2] < .15)
        P, N, r2 = P[ok], N[ok], r2[ok]
        count = len(P)
        P = h.clump(P, 3.0, .72, 1.5)
        # The ends turn away from the head, each its own way.
        s = np.linspace(0, 1, P.shape[1])[None, :, None]
        o = unit((P - CENTER) * [1, .25, 1])
        P = P + smooth(.62, 1.05, s) * (o * .080 * out * h.r.uniform(.3, 1.3, (count, 1, 1)) + np.array([0, .030 * out, 0]) + r2[:, None] * .012)
        h.locks(P, N, w, tone=tone, n=13, root=.35, fat=.46, sharp=1.25, high=.26, lean=.50, even=1.0)
    fringe(h, row(h, lambda x: 1.885 - .22 * np.clip(-x + .05, 0, 1) ** 1.2 - .30 * np.clip(x - .15, 0, 1) + .02 * np.sin(x * 25), (14, 12), .44, .028), root=(24, 70), spread=20, w=.052, lift=.056, puff=.045, swoop=.16, clump=.70, fat=.42, sharp=1.25, high=.28)
    sideburns(h, 1.66, .13, .028)
    nape(h, NATURAL, .12)
    return h.finish(HEAD)


def fall(P, s):
    """From the whorl down; below the widest point of the head it hangs, and closes a little on the neck."""
    low = smooth(1.86, 1.60, P[:, 1])[:, None]
    d = (P - CENTER) * [1, 0, 1]
    far = smooth(.40, .56, np.linalg.norm(d, axis=1))[:, None]
    return unit(from_whorl(P, .15) * (1 - low) + np.array([0, -.5, 0]) - low * (unit(d) * .30 * far - [0, -1, 0]))


def under(h, line, count, lift, w, tone, end, hang, comb, top=60):
    """What one sees between the long locks: hair born lower, darker, simpler."""
    phi, th = h.roots(count, line, top=top)
    P, N = h.trace(phi, th, np.full(len(phi), 1.6), comb, lift=lift, weight=.8, inertia=4.0, hold=.45, hang=hang)
    P, N = h.clear(*h.cut(P, N, end + h.r.uniform(-.02, .04, len(phi))))
    h.locks(P, N, w, tone=tone, n=9, **{**STRAIGHT, 'even': 1.0})


def hair_bob():
    """A smooth bob to the jaw that turns in at the ends, with a light fringe."""
    h = Hair('bob', 2)
    line = lambda f: np.interp(f, [0, 35, 56, 72, 90, 120, 180], [36, 33, 22, -4, -14, -30, -38])
    h.scalp(line, lift=.010, tone=.70, comb=fall, room=lambda P: volume(P) * .85)
    hang = hanging([(1.30, .395), (1.38, .445), (1.46, .490), (1.58, .520), (1.72, .530), (1.80, .53)], front=1.0)
    aside = lambda P: np.sign(P[:, 0:1]) * np.array([1.0, 0, -.35]) * ((P[:, 2:3] > .10) & (np.abs(P[:, 0:1]) < .43) & (P[:, 1:2] < 2.0)) * .5
    comb = lambda P, s: unit(fall(P, s) + aside(P))
    under(h, lambda f: np.interp(f, [0, 52, 64, 90, 120, 180], [80, 60, 6, 0, -8, -18]), 60, .012, .056, .78, 1.41, hang, comb)
    for count, near, lift, tone in ((62, (6, 24), .034, .96), (46, (3, 16), .052, 1.05)):
        phi, th, a = h.whorl(count, near, skip=42)
        r = h.r.normal(0, 1, (count, 3))
        end = np.interp(np.abs(((a + 180) % 360) - 180), [42, 90, 180], [1.385, 1.40, 1.42]) + h.r.normal(0, .010, count)
        P, N = h.trace(phi, th, np.full(count, 1.75), lambda P, s: unit(comb(P, s) + r * .03), lift=lift * h.r.uniform(.85, 1.15, count), weight=.6, inertia=4.0, hold=.42, hang=hang, rise=.08)
        P, N = h.clear(*h.cut(P, N, end), x=.42, wide=.53)
        h.locks(h.clump(P, 3.2, .35, 2.4), N, .062, tone=tone, n=16, **{**STRAIGHT, 'fat': .78, 'sharp': 2.6, 'tip': .10})
    fringe(h, row(h, lambda x: 1.850 - .55 * max(abs(x) - .27, 0), (17, 14), .435, .010), root=(0, 74), spread=40, w=.054, lift=.044, puff=.014, clump=.40, high=.20)
    return h.finish(HEAD)


def cheek(h, s, locks, inn=.0, out=.0, lift=.055, start=26, **k):
    """Locks that frame the face: from the parting, past the temple, down to y."""
    for phi, y, w in locks:
        a = on_skull(way(s * start * h.r.uniform(.7, 1.2), 66), .004)[0]
        b = on_skull(way(s * phi * .72, 50), .085)[0]
        c = on_skull(way(s * phi * .97, 24), lift + .035)[0]
        d = on_skull(way(s * phi, 2), lift)[0]
        long = d[1] - y
        e = d + [s * (.012 + out * .6), -long * .5, .005]
        f = d + [s * (out - inn), -long, .012]
        h.lock([a, b, c, d, e, f], w, **{**dict(n=14, fat=.55, sharp=1.5, high=.30, tone=1.02), **k})


def hair_long():
    """Straight and long, parted in the middle, over the shoulders in front."""
    h = Hair('long', 8)
    line = lambda f: np.interp(f, [0, 14, 35, 56, 72, 90, 120, 180], [42, 39, 33, 20, -4, -14, -30, -38])
    h.scalp(line, lift=.010, tone=.70, comb=lambda P, s: from_line(P), room=lambda P: volume(P) * .85)
    hang = hanging([(.80, .33), (1.05, .385), (1.25, .435), (1.42, .475), (1.58, .505), (1.74, .525)], front=1.0)

    def comb(P, s):
        low = smooth(1.86, 1.60, P[:, 1])[:, None]
        # Beside the face, never on it.
        aside = np.sign(P[:, 0:1]) * np.array([1.0, 0, -.30]) * ((P[:, 2:3] > .12) & (np.abs(P[:, 0:1]) < .44) & (P[:, 1:2] < 1.98))
        return unit(from_line(P) * (1 - low) + np.array([0, -.35, 0]) - low * [0, 1, 0] + aside * .7)
    under(h, lambda f: np.interp(f, [0, 52, 64, 90, 120, 180], [80, 60, 6, 0, -8, -18]), 56, .012, .060, .76, 1.02, hang, comb)
    for count, lift, tone in ((76, .034, .95), (56, .054, 1.05)):
        phi, th = h.part_line(count)
        r = h.r.normal(0, 1, (len(phi), 3))
        p = on_skull(way(phi, th))
        end = np.where(p[:, 2] > .10, .99, .93) + h.r.uniform(-.05, .07, len(phi))
        P, N = h.trace(phi, th, np.full(len(phi), 2.1), lambda P, s: unit(comb(P, s) + r * .03), lift=lift * h.r.uniform(.85, 1.15, len(phi)), weight=.7, inertia=4.5, hold=.34, hang=hang, rise=.06)
        P, N = h.clear(*h.cut(P, N, end))
        t = np.linspace(0, 1, P.shape[1])
        P = P + (np.sin(t * 2.3 * np.pi + P[:, 0, :1] * 6 + P[:, 3, 2:3] * 9) * t)[:, :, None] * np.array([.016, 0, .012])
        h.locks(h.clump(P, 3.2, .50, 2.2), N, .064, tone=tone, n=19, **{**STRAIGHT, 'sharp': 1.7})
    return h.finish(back_skin)


def drawn(h, knots, starts, w=.050, tone=(.86, 1.0), n=12, room=(.055, .040, .03)):
    """Hair combed up to a tie: every lock runs from the edge of the hair over the head to its knot. starts: (phi, th, which knot)."""
    for layer in range(2):
        for phi, th, which in starts:
            p = on_skull(way(phi + h.r.uniform(-3, 3) * (abs(phi) < 178.5 and abs(phi) > 2), th + h.r.uniform(-1.5, 1.5) + layer * 5), .003)[0]
            K = np.asarray(knots[which], float)
            a, b = unit(p - CENTER), unit(K - CENTER)
            up = .010 + .016 * layer + h.r.uniform(-.003, .005)
            mid = [on_skull(unit(a * (1 - t) + b * t), up)[0] for t in (.08, .2, .35, .5, .65, .8, .92)]
            pts = [p] + [q + unit(q - CENTER) * float(volume(q[None], *room)[0]) * min(1, .45 + k * .3) for k, q in enumerate(mid)] + [K + unit(p - K) * .015]
            h.lock(pts, w * h.r.uniform(.80, 1.25), n=n, root=.62 if abs(phi) > 178.5 else .30, fat=.60, sharp=2.2, tip=.35, high=.16, lean=.42, tone=tone[layer] * h.r.uniform(.94, 1.06), even=1.0)


def wisps(h, spots, w=.012, long=.12):
    """Fine hairs that escape: at the nape and the temples."""
    for phi, th, dx in spots:
        for _ in range(2):
            a = on_skull(way(phi + h.r.uniform(-3, 3) * (abs(phi) < 178.5 and abs(phi) > 2), th), .006)[0]
            b = on_skull(way(phi + h.r.uniform(-4, 4), th - 7), .022)[0]
            L = long * h.r.uniform(.7, 1.3)
            o = unit((b - CENTER) * [1, 0, 1])
            h.lock([a, b, b + [dx * .4, -L * .6, 0] + o * .015, b + [dx, -L, 0] + o * .03 * h.r.uniform(0, 1.5)], w * h.r.uniform(.7, 1.4), n=8, tone=.95, fat=.4)


def hair_twintails():
    """Two high tails from a parting down the middle, tied with a ribbon."""
    h = Hair('twintails', 21)
    ties = [np.array([s * .515, 2.03, -.13]) for s in (-1, 1)]
    line = lambda f: np.interp(f, [0, 35, 56, 72, 90, 104, 125, 180], [36, 33, 24, 6, 10, -5, -22, -30])
    h.scalp(line, comb=lambda P, s: np.where(P[:, 0:1] > 0, toward(P, ties[1]), toward(P, ties[0])), tone=.62)
    edge = [(s * f, line(f) + 2, int(s > 0)) for s in (-1, 1) for f in (8, 18, 28, 38, 47, 55, 62, 68, 74, 84, 94, 104, 112, 120, 128, 136, 144, 152, 160, 167, 174)]
    # And from the parting, over the top and down behind.
    edge += [(s * 179.3, th, int(s > 0)) for s in (-1, 1) for th in (-28, -19, -10, -1, 8, 17, 26, 35, 44, 53, 62, 71, 80)] + [(s * 1.5, th, int(s > 0)) for s in (-1, 1) for th in (84, 72, 60, 50, 42)]
    drawn(h, ties, edge, .052)
    for k, s in enumerate((-1, 1)):
        t = ties[k] + [s * .045, .0, 0]
        for ring, (count, rad, low, tone, w) in enumerate(((14, .045, 1.02, .80, .050), (18, .085, .98, .95, .050), (14, .115, 1.10, 1.06, .046))):
            for i in range(count):
                a = (i + h.r.uniform(-.3, .3)) / count * 2 * np.pi + ring
                o = np.array([np.cos(a) * .85, 0, np.sin(a)])
                y = low + h.r.uniform(-.07, .16)
                f = o * rad
                pts = [t + o * .02, t + [s * .10, .05 + .02 * np.cos(a) * s, 0] + f * .75, t + [s * .165, -.12, .0] + f * 1.25, t + [s * .175, -.42, -.005] + f * 1.25]
                pts += [np.array([t[0] + s * .150, y + .17, t[2] + .0]) + f * .85, np.array([t[0] + s * (.140 + .02 * np.sin(a * 3)), y, t[2] + .03]) + f * .45]
                h.lock(pts, w * h.r.uniform(.7, 1.25), out=o + [s * .3, .15, 0], n=15, root=.35, fat=.55, sharp=1.5, high=.30, tone=tone, even=1.05)
        cheek(h, s, ((60, 1.50, .024), (66, 1.40, .028), (70, 1.46, .022)), start=30, lift=.040, fat=.45)
    wisps(h, [(160, -34, .02), (176, -36, 0), (196, -35, -.02), (212, -30, -.02), (146, -28, .02)])
    fringe(h, row(h, lambda x: 1.865 - .55 * max(abs(x) - .27, 0) + .012 * np.sin(x * 23), (14, 12), .42, .016), root=(0, 70), spread=40, w=.054, lift=.050, puff=.018, clump=.55, high=.22)

    def skin(P):
        far = smooth(.58, .66, np.abs(P[:, 0]))
        return {'head': 1 - far, 'tailL': far * (P[:, 0] < 0), 'tailR': far * (P[:, 0] > 0)}
    p = h.finish(skin)
    for k, s in enumerate((-1, 1)):
        ribbon(p, ties[k] + [s * .055, .005, 0], s)
    return p


def hair_bun():
    """Gathered on top in a wound knot with a pin; some locks loose around the face."""
    h = Hair('bun', 31)
    k = np.array([0, 2.44, -.17])
    line = lambda f: np.interp(f, [0, 35, 56, 72, 90, 104, 125, 180], [36, 33, 24, 6, 10, -5, -22, -30])
    h.scalp(line, comb=lambda P, s: toward(P, k), tone=.62)
    drawn(h, [k + [0, -.10, 0]], [(f, line(abs(f)) + 2, 0) for f in np.linspace(-180, 180, 62, endpoint=False)], .056)
    for i, (tilt, r0, y, w, at) in enumerate(((6, .135, -.085, .062, 0), (-16, .160, -.045, .066, 2.0), (20, .165, .005, .066, 4.2), (-10, .145, .055, .062, 1.0), (14, .105, .100, .058, 3.1), (-4, .055, .125, .050, 5.0))):
        for j in range(4):
            a = np.linspace(0, 2 * np.pi * .98, 40) + at + j * .10
            rr = r0 + (j - 1.5) * .006
            ring = np.stack([np.cos(a) * rr, (j - 1.5) * .024 + .008 * np.sin(a * 2 + i), np.sin(a) * rr], 1) @ rot(tilt, 0, tilt * .7).T + k + [0, y, 0]
            h.lock(ring, w * .55, n=17, root=.55, fat=.75, sharp=2.0, high=.50, tone=.90 + .035 * i + h.r.uniform(-.04, .04), out=ring - (k + [0, y * .25 - .02, 0]), even=1.0)
    V, T = blob(k, (.140, .13, .140), 9, 14)
    h._add(V, T, unit(V - k), np.full(len(V), .45), np.full(len(V), .4), np.full(len(V), .5), np.tile([1.0, 0, 0], (len(V), 1)), V[:, 0] * 60)
    for dx, dz, L in ((.10, -.03, .11), (-.07, -.06, .09), (.03, -.10, .10)):
        b = k + [dx * .5, .13, dz]
        h.lock([b, b + [dx * .4, .05, dz * .3], b + [dx, .06, dz * .8], b + [dx * 1.7, .06 - L * .4, dz * 1.4]], .018, n=9, fat=.35)
    nape(h, line, .07, tone=.80, w=.018)
    for s in (-1, 1):
        cheek(h, s, ((58, 1.46, .022), (64, 1.36, .026), (68, 1.43, .018)), start=34, lift=.040, fat=.42)
    wisps(h, [(160, -34, .02), (172, -37, .01), (186, -37, -.01), (200, -34, -.02), (214, -29, -.02), (146, -29, .02)], long=.15)
    fringe(h, row(h, lambda x: 1.905 - .28 * np.clip(-x - .02, 0, 1) - .45 * np.clip(x - .17, 0, 1), (13, 11), .42, .018), root=(16, 68), spread=32, w=.054, lift=.050, puff=.018, swoop=.12, clump=.60, high=.22)
    p = h.finish(HEAD)
    a, b = k + [-.29, .07, .06], k + [.29, -.05, .10]
    V, T = pipe([a, spin(a, b, .5), b], (.013, .012, .009), 8)
    p.add('cloth', V, T, rgb('#8e2a2e'), 'head')
    flower(p, b + [.01, 0, .01], .060, rgb('#ffd977'), rgb('#e8574f'), rot(0, 55, 0), 'head')
    return p


def hair_curly():
    """Short and full: soft corkscrews in every direction."""
    h = Hair('curly', 44)
    room = lambda P: volume(P, .070, .060, .050)
    line = lambda f: np.interp(f, [0, 25, 45, 60, 74, 92, 104, 125, 180], [34, 33, 29, 18, 0, 6, -8, -29, -37])
    h.scalp(line, comb=from_whorl, tone=.62, room=lambda P: room(P) * .5)
    for count, lift, tone, long in ((40, .020, .78, .30), (66, .070, .95, .36), (40, .105, 1.08, .34)):
        phi, th = h.roots(count, lambda f: line(f) + 4)
        r = h.r.normal(0, 1, (len(phi), 3))

        def comb(P, s):
            d = unit(P - CENTER)
            return unit(from_whorl(P, .6) + d * .25 + r * .60 + np.array([0, -.15, .0]))
        P, N = h.trace(phi, th, long * h.r.uniform(.75, 1.2, len(phi)), comb, lift=lift, inertia=2.2, hold=.9, room=room, rise=.4)
        front = (P[:, -1, 2] > .25) & (P[:, -1, 1] < 1.93) & (np.abs(P[:, -1, 0]) < .44)
        P, N, r = P[~front], N[~front], r[~front]
        turn = h.r.uniform(0, 6.28, len(P))
        spins = h.r.uniform(2.0, 2.9, len(P)) * np.where(h.r.random(len(P)) > .5, 1, -1)
        h.locks(P, N, .035, tone=tone, n=21, root=.6, fat=.70, sharp=1.8, high=.62, even=1.0, waves=lambda i: (.040 * h.r.uniform(.85, 1.2), spins[i], turn[i], .9))
    # Small curls above and before the ears, where the hairline shows.
    for s in (-1, 1):
        for f, up_ in ((58, 6), (64, 10), (70, 5), (76, 11), (82, 5), (88, 10), (94, 5), (100, 9), (61, 17), (72, 18), (84, 18), (96, 17)):
            d = on_skull(way(s * f, line(f) + up_), .01)[0]
            e = on_skull(way(s * (f + 2), line(f) + up_ + 6), .10)[0]
            g = on_skull(way(s * (f + 4), line(f) + up_ - 4), .085)[0]
            h.lock([d, spin(d, e, .5), e, spin(e, g, .5), g], .032, n=19, high=.62, root=.6, fat=.7, sharp=1.8, tone=.98, even=1.0, waves=(.032, h.r.choice([-1, 1]) * h.r.uniform(1.8, 2.5), h.r.uniform(0, 6), .8))
    for x, y in ((-.33, 1.90), (-.24, 1.93), (-.16, 1.90), (-.08, 1.94), (0, 1.90), (.08, 1.93), (.16, 1.91), (.25, 1.94), (.33, 1.89), (-.38, 1.80), (.38, 1.80)):
        a = on_skull(way(np.degrees(np.arctan2(x, .46)), h.r.uniform(46, 58)), .02)[0]
        b = on_skull(way(np.degrees(np.arctan2(x, .46)), 40), .115)[0]
        h.lock([a, spin(a, b, .5) + [0, .03, .02], b, face_at(x, y + .07, .085), face_at(x * 1.02, y + .02, .070)], .032, n=21, high=.62, root=.6, fat=.7, sharp=1.8, tone=1.03, even=1.0, waves=(.030, h.r.choice([-1, 1]) * h.r.uniform(1.8, 2.5), h.r.uniform(0, 6), .8))
    return h.finish(HEAD)


def hair_curly_long():
    """Long loose curls from a parting in the middle."""
    h = Hair('curly_long', 52)
    line = lambda f: np.interp(f, [0, 14, 35, 56, 72, 90, 120, 180], [42, 39, 33, 20, -4, -14, -30, -38])
    room = lambda P: volume(P, .070, .070, .050)
    h.scalp(line, lift=.010, comb=lambda P, s: from_line(P), room=lambda P: room(P) * .8)
    hang = hanging([(.80, .36), (1.05, .44), (1.25, .49), (1.42, .52), (1.58, .535), (1.74, .535)], front=1.0)

    def comb(P, s):
        low = smooth(1.86, 1.60, P[:, 1])[:, None]
        aside = np.sign(P[:, 0:1]) * np.array([1.0, 0, -.30]) * ((P[:, 2:3] > .12) & (np.abs(P[:, 0:1]) < .46) & (P[:, 1:2] < 1.98))
        return unit(from_line(P) * (1 - low) + np.array([0, -.35, 0]) - low * [0, 1, 0] + aside * .7)
    for count, lift, tone, w in ((54, .012, .76, .046), (58, .045, .94, .044), (44, .075, 1.06, .042)):
        phi, th = h.part_line(count, fan=.40) if lift > .02 else h.roots(count, lambda f: np.interp(f, [0, 52, 64, 90, 120, 180], [80, 60, 6, 0, -8, -18]), top=62)
        m = len(phi)
        r = h.r.normal(0, 1, (m, 3))
        end = 1.05 + h.r.uniform(-.08, .12, m)
        P, N = h.trace(phi, th, np.full(m, 2.1), lambda P, s: unit(comb(P, s) + r * .06), lift=lift * h.r.uniform(.8, 1.3, m), weight=.7, inertia=4.0, hold=.34, hang=hang, room=room, rise=.06)
        P, N = h.clear(*h.cut(P, N, end))
        m = len(P)
        P = h.clump(P, 2.4, .35, 1.5)
        turn, long = h.r.uniform(0, 6.28, m), np.linalg.norm(np.diff(P, axis=1), axis=2).sum(1)
        spins = long * h.r.uniform(2.3, 3.0, m) * np.where(h.r.random(m) > .5, 1, -1)
        h.locks(P, N, w, tone=tone, n=25, root=.40, fat=.72, sharp=1.7, high=.42, even=1.0, waves=lambda i: (.046 * h.r.uniform(.8, 1.2), spins[i], turn[i], .75))
    return h.finish(back_skin)


# --- beards -----------------------------------------------------------------------------------------------------------
EDGE = lambda f: np.interp(f, [0, 8, 13, 22, 40, 60, 74, 86], [-40, -40.5, -37, -36, -31, -20, -8, 2])  # where a beard begins, under the mouth and up to the ears


def moustache(h, w=.020, reach=.120, curl=.0, count=11, drop=.012):
    """Combed from under the nose to the sides."""
    for s in (-1, 1):
        for i in range(count):
            k = i / (count - 1)
            x0, x1 = .006 + .052 * k, reach * (.55 + .45 * h.r.uniform(.6, 1)) if k < .8 else reach
            y0 = 1.532 - .012 * abs(k - .4) + h.r.uniform(-.005, .005)
            y1 = 1.500 - drop + curl + .010 * (k - .5) + h.r.uniform(-.004, .004)
            mid = (x0 + x1) / 2
            pts = [face_at(s * x0, y0, .004), face_at(s * (x0 * .6 + mid * .4), y0 - .004, .020), face_at(s * mid, (y0 + y1) / 2 - (.006 if curl else 0) - curl * .3, .022), face_at(s * x1, y1, .013)]
            h.lock(pts, w * h.r.uniform(.7, 1.2), n=9, root=.45, fat=.45, sharp=1.3, high=.35, out=(s * .15, .25, 1), tone=h.r.uniform(.92, 1.08))


def jaw(h, lift, tone=.72, edge=EDGE, wide=84, low=-76, rows=9, n=45):
    """The hair right on the skin, from ear to ear: it thins out hair by hair where it begins."""
    phi = np.linspace(-wide, wide, n)
    top = edge(np.abs(phi)) + 3
    end = np.interp(np.abs(phi), [0, 40, 70, 86], [low, low + 8, -44, -20])
    S = np.linspace(0, 1, rows) ** 1.4
    G = np.array([on_skull(way(phi, top + (end - top) * k), .002 + lift * min(1, k * 5) * (1 - k ** 4)) for k in S])
    F = unit(np.gradient(G, axis=0)).reshape(-1, 3)
    V = G.reshape(-1, 3)
    h._add(V, sheet(G, False)[:, ::-1], slope(V, SKULL.Q), np.full(len(V), tone), np.repeat(np.interp(S, [0, .12, .3, 1], [1, .78, .45, .45]), n), np.full(len(V), .5), F, np.tile(there_and_back(n, 2), rows))


def beard(h, count, long, w, lift, edge=EDGE, wide=84, low=-66, n=8, clump=.5, inn=.35):
    """Locks from the jaw down. long(|phi|)."""
    phi, th = h.roots(count * 3, lambda f: np.full(np.shape(f), low), top=0)
    ok = (np.abs(phi) < wide) & (th < edge(np.abs(phi))) & (th > np.interp(np.abs(phi), [0, 40, 70, 86], [low, low + 4, -38, -18]))
    phi, th = phi[ok], th[ok]
    r = h.r.normal(0, 1, (len(phi), 3))
    comb = lambda P, s: unit(np.array([0, -1.0, 0]) + unit((P - CENTER) * [1, 0, 1]) * .25 * (1 - s) - P * [inn * 2 * s, 0, 0] + r * .10)
    P, N = h.trace(phi, th, long(np.abs(phi)) * h.r.uniform(.75, 1.25, len(phi)), comb, lift=lift, inertia=2.5, weight=.4, hold=.35, room=lambda P: np.zeros(len(P)), rise=.35)
    h.locks(h.clump(P, 3.2, clump, 1.4), N, w * np.interp(np.abs(phi), [0, 30, 60, 84], [1, .85, .60, .50]), tone=h.r.uniform(.88, 1.08, len(P)), n=n, root=.45, fat=.38, sharp=1.25, high=.30, lean=.5)


def beard_mustache():
    h = Hair('mustache', 1, 'beard-')
    moustache(h, .024, .165, .034, 13, .0)
    return h.finish(HEAD)


def beard_goatee():
    h = Hair('goatee', 2, 'beard-')
    edge = lambda f: np.interp(f, [0, 9, 14, 40], [-39.5, -41, -46, -60])
    beard(h, 210, lambda f: .135 - f * .004, .026, .020, edge, 15, -62, 10, .65, 1.2)
    moustache(h, .016, .085, .0, 9, .004)
    return h.finish(HEAD)


def beard_short():
    h = Hair('short', 3, 'beard-')
    jaw(h, .010)
    beard(h, 330, lambda f: np.interp(f, [0, 60, 84], [.078, .066, .056]), .013, .007, n=6, clump=.30)
    moustache(h, .016, .100, .0, 11, .014)
    return h.finish(HEAD)


def beard_full():
    h = Hair('full', 4, 'beard-')
    jaw(h, .022)
    beard(h, 270, lambda f: np.interp(f, [0, 20, 45, 84], [.250, .215, .150, .095]), .031, .022, n=10, clump=.62, inn=.8)
    moustache(h, .024, .128, .0, 12, .020)
    return h.finish(HEAD)


STYLES = {k.replace('_', '-', 1): f for k, f in list(globals().items()) if k.startswith(('hair_', 'beard_'))}

if __name__ == '__main__':
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    ground = sp.base()
    for w in sys.argv[2:] or list(STYLES):
        STYLES[w]().save(out, [ground])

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
from spirit import CENTER, HEAD, NAMES, SKULL, Part, back_skin, blob, curve, field, flower, on_skull, pipe, rgb, ribbon, rot, sheet, smooth, spin, unit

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


class Hair:
    def __init__(self, name, seed=3, kind='hair-'):
        self.part = Part(kind + name)
        self.r = np.random.default_rng(seed)
        self.V, self.T, self.C, self.F, self.N, self.n = [], [], [], [], [], 0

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
    def trace(self, phi, th, long, comb, lift=.05, weight=.0, inertia=5.0, comb_w=1.0, hold=.6, start=None, steps=44, rise=.22, room=volume, side=None):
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
            d = field(p, SKULL.Q) - (room(p) + lift) * ramp - .003
            inside = np.minimum(d, 0)
            stay = np.where(s < hold, 1.0, np.maximum(1 - (s - hold) / .18, 0)) * .55
            p = p - N * (inside + np.maximum(d, 0) * stay)[:, None]
            hit = (d < .002)[:, None]
            v = np.where(hit, unit(v - N * np.minimum((v * N).sum(1), 0)[:, None]), v)
            for at, r in BODY:
                r = np.asarray(r) + .012 + lift[:, None] * .35
                q = (p - at) / r
                l = np.linalg.norm(q, axis=1)
                p = np.where((l < 1)[:, None], at + q / np.maximum(l, 1e-6)[:, None] * r, p)
            out.append(p.copy()); nor.append(N)
        return np.stack(out, 1), np.stack(nor, 1)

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
    def _add(self, V, T, N, tone, along, across, flow, hairs):
        self.V.append(V); self.T.append(np.asarray(T) + self.n); self.N.append(N)
        self.C.append(np.stack([tone, along * 1.0, across], 1)); self.F.append(np.concatenate([flow, np.reshape(hairs, (-1, 1))], 1))
        self.n += len(V)

    def lock(self, pts, w, out=None, n=12, high=.30, root=.45, fat=.45, sharp=1.5, tone=1.0, tip=.0, waves=None, twist=0.0, even=1.35, from_=0.0):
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
        #  left, middle, right, below
        rows = np.stack([q - s * w * prof, q + o * H * prof, q + s * w * prof, q - o * H * .35 * prof], 1)
        nor = np.stack([unit(o * .62 - s * .78), o, unit(o * .62 + s * .78), -o], 1)
        T = sheet(rows)
        m = n * 4
        hairs = max(3, round(2 * w / HAIRS))
        shift = float(self.r.integers(-34, 34))
        x = np.tile(np.array([0, .5, 1, .5]), n)
        lum = tone * self.r.uniform(.90, 1.10)
        self._add(rows.reshape(-1, 3), T, nor.reshape(-1, 3), np.full(m, lum), np.repeat(from_ + (1 - from_) * t, 4), x, np.repeat(d, 4, 0), shift + x * min(hairs, 28))

    def locks(self, P, N, w, tone=1.0, n=12, waves=None, **k):
        """Every path of a trace. w, tone: numbers or one for each."""
        w, tone = np.broadcast_to(w, len(P)), np.broadcast_to(tone, len(P))
        for i in range(len(P)):
            self.lock(P[i], w[i] * self.r.uniform(.72, 1.28), out=N[i], tone=tone[i], n=n, waves=waves(i) if waves else None, **k)

    def scalp(self, line, lift=.010, tone=.55, comb=None, rows=18, n=60, soft=8, room=None):
        """The hair right on the skull, under the locks: at the hairline it thins out hair by hair."""
        phi = np.linspace(-180, 180, n, endpoint=False)
        lo = line(np.abs(phi)) - soft
        G, N, S = [], [], np.linspace(0, 1, rows)
        for k in S:
            d = way(phi, 90 + (lo - 90) * k)
            g = on_skull(d, lift * min(1, (1.0 - k) * 5) + .002)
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
        x = np.tile(np.linspace(0, 60, n), rows)
        self._add(V, sheet(G)[:, ::-1], N, np.full(len(V), tone), along, np.full(len(V), .5), F, x - 30)

    def finish(self, skin):
        V, T = np.concatenate(self.V), np.concatenate(self.T)
        self.part.add('hair', V, T, np.concatenate(self.C), skin, np.concatenate(self.N), np.concatenate(self.F))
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


NATURAL = lambda f: np.interp(f, [0, 25, 45, 60, 74, 92, 104, 125, 180], [36, 35, 31, 20, -2, 4, -10, -30, -38])


def bangs(h, ends, part=0.0, w=.042, lift=.055, top=(58, 70), tone=1.0, puff=.07, n=12, curve_=.0, **k):
    """Locks over the forehead. ends: (x, y) of each tip on the face; they leave the parting at `part` degrees and swell before they fall."""
    ends = sorted(ends, key=lambda e: abs(e[0]))
    for i, (x, y) in enumerate(ends):
        s = np.sign(x - part * .004) or 1
        a = part + (np.degrees(np.arctan2(x, .46)) - part) * h.r.uniform(.42, .62)
        root = on_skull(way(a, h.r.uniform(*top)), .005)[0]
        high = on_skull(way(part + (np.degrees(np.arctan2(x, .46)) - part) * .80, 47), puff * h.r.uniform(.85, 1.2) + .02)[0]
        q = on_skull(way(np.degrees(np.arctan2(x, .46)) * .97, 30), lift + .022)[0]
        e = face_at(x * .97, y + .06, lift * .80)
        t = face_at(x + s * curve_, y, lift * .45)
        h.lock([root, spin(root, high, .5) + unit(high - CENTER) * .016, high, q, e, t], w * h.r.uniform(.65, 1.3), n=n, tone=tone, fat=.40, sharp=1.25, **k)


# --- hairstyles -------------------------------------------------------------------------------------------------------
def hair_spiky():
    """Short sides, the top thrown up and back in strong points, some falling on the forehead."""
    h = Hair('spiky', 5)
    room = lambda P: volume(P, .035, .035, .025)
    h.scalp(NATURAL, comb=from_whorl)
    # Sides and nape, close to the head.
    phi, th = h.roots(120, lambda f: np.interp(f, [0, 60, 74, 92, 104, 125, 180], [80, 40, 6, 12, 0, -20, -30]), top=44)
    P, N = h.trace(phi, th, h.r.uniform(.17, .27, len(phi)), lambda P, s: unit(tangent(P, np.array([0, -1, -.75]) + np.zeros_like(P)) + unit(P - CENTER) * .22 * s), lift=.02 + .025 * smooth(0, 40, th), weight=.2, hold=.55, room=room)
    h.locks(h.clump(P, 2.6, .5), N, .040, tone=.86, n=9, fat=.35)
    # The top: the higher, the steeper.
    phi, th = h.roots(150, lambda f: np.interp(f, [0, 45, 70, 110, 180], [40, 38, 32, 26, 14]))
    r = h.r.uniform(-1, 1, (len(phi), 3))

    def up(P, s):
        d = unit(P - CENTER)
        return unit(d * .9 + np.array([0, .75, -.38]) + r * .30)
    base = up(on_skull(way(phi, th)), 0)
    long = np.interp(th, [14, 40, 65, 90], [.27, .36, .40, .37]) * h.r.uniform(.78, 1.16, len(phi))
    P, N = h.trace(phi, th, long, up, lift=.0, weight=lambda s: .1 * s, inertia=3.0, hold=0, start=base + unit(on_skull(way(phi, th)) - CENTER) * .4, room=lambda P: np.zeros(len(P)))
    # A bend near the end gives each point its own swing.
    s = np.linspace(0, 1, P.shape[1])[None, :, None] ** 2
    P = P + s * (r[:, None] * .05 + np.array([0, .0, -.04]))
    P = h.clump(P, 4.2, .80, 1.2)
    h.locks(P, N, .052, tone=h.r.uniform(.92, 1.08, len(P)), n=11, root=.75, fat=.22, sharp=1.05, high=.42)
    ends = [(-.33, 1.90), (-.27, 1.95), (-.21, 1.88), (-.15, 1.93), (-.08, 1.84), (-.04, 1.90), (.03, 1.95), (.10, 1.91), (.17, 1.96), (.23, 1.90), (.29, 1.95), (.35, 1.89), (-.12, 1.87), (.06, 1.97), (-.38, 1.84), (.39, 1.83)]
    bangs(h, ends, part=16, w=.044, lift=.075, puff=.13, curve_=-.03, high=.40)
    sideburns(h, 1.66, .10)
    return h.finish(HEAD)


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
    h.scalp(NATURAL, comb=from_whorl)
    for layer, (count, lo, lift, long, w, tone) in enumerate((
            (105, [80, 60, 24, 10, 14, 0, -24, -34], .018, .30, .046, .80), (105, [80, 66, 40, 30, 26, 14, 0, -6], .045, .44, .048, .95), (80, [70, 62, 56, 52, 50, 46, 40, 36], .070, .52, .050, 1.05))):
        phi, th = h.roots(count, lambda f: np.interp(f, [0, 45, 60, 74, 92, 104, 125, 180], lo))
        r = h.r.normal(0, 1, (len(phi), 3))
        r2 = h.r.normal(0, 1, (len(phi), 3))

        def comb(P, s):
            d = unit(P - CENTER)
            return unit(from_whorl(P, .5) + np.array([0, -.35, 0]) + r * .16 + (d * .75 + np.array([0, .25, 0]) + r2 * .30) * smooth(.66, 1, s))
        P, N = h.trace(phi, th, long * h.r.uniform(.8, 1.2, len(phi)), comb, lift=lift, weight=lambda s: .25 * (1 - s), inertia=3.2, hold=.62)
        h.locks(h.clump(P, 3.0, .62), N, w, tone=tone, n=11, fat=.36, sharp=1.2, high=.36)
    ends = [(-.36, 1.80), (-.30, 1.86), (-.25, 1.80), (-.19, 1.87), (-.13, 1.82), (-.07, 1.86), (-.01, 1.90), (.05, 1.94), (.12, 1.97), (.20, 1.96), (.27, 1.92), (.33, 1.86), (.38, 1.79), (-.40, 1.74), (-.22, 1.90), (-.10, 1.91), (.16, 2.0)]
    bangs(h, ends, part=26, w=.044, lift=.072, puff=.115, curve_=-.045, high=.36)
    sideburns(h, 1.66, .13, .028)
    return h.finish(HEAD)


def fall(P, s):
    """From the whorl down; below the widest point of the head it hangs, and closes a little on the neck."""
    low = smooth(1.86, 1.60, P[:, 1])[:, None]
    d = (P - CENTER) * [1, 0, 1]
    far = smooth(.40, .56, np.linalg.norm(d, axis=1))[:, None]
    return unit(from_whorl(P, .15) * (1 - low) + np.array([0, -.5, 0]) - low * (unit(d) * .30 * far - [0, -1, 0]))


def parting(P, s, x=0.0):
    """From a line down the middle of the head, to both sides and down."""
    d = unit(P - CENTER)
    side = np.where(P[:, 0] >= x, 1.0, -1.0) * smooth(1.55, 1.85, P[:, 1])
    out = np.stack([side, -.15 - .9 * (1 - np.clip(d[:, 1], 0, 1)), -.20 * np.clip(d[:, 1], 0, 1)], 1)
    return tangent(P, out)


def hair_bob():
    """A smooth bob to the jaw that turns in at the ends, with a light fringe."""
    h = Hair('bob', 2)
    line = lambda f: np.interp(f, [0, 35, 56, 72, 90, 120, 180], [36, 33, 22, -4, -14, -30, -38])
    h.scalp(line, comb=fall)
    for count, lo, lift, w, tone, end in ((90, [80, 52, 8, 0, -8, -20], .020, .056, .82, 1.40), (90, [80, 60, 30, 26, 22, 14], .046, .056, .96, 1.375), (70, [84, 66, 58, 54, 52, 50], .068, .056, 1.04, 1.40)):
        phi, th = h.roots(count, lambda f: np.interp(f, [0, 48, 64, 90, 120, 180], lo))
        r = h.r.normal(0, 1, (len(phi), 3))
        p = on_skull(way(phi, th))
        far = np.linalg.norm(unit(p - CENTER) - WHORL, axis=1)
        # As long as it takes to end at the jaw, a little higher behind.
        long = (p[:, 1] - end) + .55 * np.clip(p[:, 1] - 1.80, 0, 1) + h.r.normal(0, .014, len(phi)) - .03 * np.clip(-p[:, 2], 0, 1)

        def comb(P, s):
            d = unit((P - CENTER) * [1, 0, 1])
            # The front stays beside the face.
            back = np.where(P[:, 2] > .16, -1.1, 0)[:, None] * np.array([0, 0, 1.0])
            side = np.sign(P[:, 0])[:, None] * np.array([1.0, 0, 0]) * (P[:, 2:3] > .16)
            return unit(fall(P, s) + r * .035 + (back + side) * .8 * (P[:, 1:2] > 1.62) - d * 2.4 * smooth(.76, .98, s))
        P, N = h.trace(phi, th, long, comb, lift=lift, weight=lambda s: .9 * smooth(.2, .6, s), inertia=4.0, hold=.5)
        h.locks(h.clump(P, 3.0, .30, 2.2), N, w, tone=tone, n=14, fat=.72, sharp=2.4, high=.26, tip=.12, even=1.0)
    ends = [(-.35, 1.80), (-.30, 1.84), (-.25, 1.865), (-.20, 1.87), (-.15, 1.88), (-.10, 1.88), (-.05, 1.89), (0, 1.885), (.05, 1.89), (.10, 1.875), (.15, 1.885), (.20, 1.865), (.25, 1.87), (.30, 1.84), (.35, 1.79), (-.385, 1.70), (.385, 1.70), (-.12, 1.90), (.13, 1.90)]
    bangs(h, ends, part=0, w=.042, lift=.060, puff=.085, high=.28)
    for s in (-1, 1):
        cheek(h, s, ((58, 1.50, .036), (62, 1.44, .040), (66, 1.42, .044)), inn=.05)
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
    h.scalp(line, comb=lambda P, s: parting(P, s))
    for count, lo, lift, w, tone, end in ((80, [80, 50, 4, -4, -14, -24], .018, .058, .78, .97), (80, [80, 56, 26, 22, 18, 10], .044, .058, .95, .94), (74, [80, 58, 54, 50, 48, 44], .068, .058, 1.05, .98)):
        phi, th = h.roots(count, lambda f: np.interp(f, [0, 40, 66, 90, 120, 180], lo))
        r = h.r.normal(0, 1, (len(phi), 3))
        p = on_skull(way(phi, th))
        long = (p[:, 1] - end) + .55 * np.clip(p[:, 1] - 1.80, 0, 1) + h.r.uniform(-.06, .05, len(phi))

        def comb(P, s):
            mid = np.exp(-(P[:, 0] / .22) ** 2) * (P[:, 1] > 1.75)
            c = unit(parting(P, s) * (.25 + mid)[:, None] + fall(P, s))
            back = np.where((P[:, 2] > .10) & (P[:, 1] > 1.55), -.9, 0)[:, None] * np.array([0, 0, 1.0])
            return unit(c + back + r * .04)
        P, N = h.trace(phi, th, long, comb, lift=lift, weight=lambda s: 1.2 * smooth(.15, .5, s), inertia=4.5, hold=.36)
        wave = np.sin(np.linspace(0, 2.2 * np.pi, P.shape[1])[None] + P[:, 0, 0:1] * 5)[:, :, None]
        P = P + wave * np.linspace(0, 1, P.shape[1])[None, :, None] * np.array([.016, 0, .012])
        h.locks(h.clump(P, 3.2, .55, 2.0), N, w, tone=tone, n=15, fat=.62, sharp=1.5, high=.26, even=1.05)
    for s in (-1, 1):
        # The front is combed to the sides and falls before the shoulders.
        cheek(h, s, ((40, 1.60, .034), (47, 1.50, .036), (53, 1.36, .038)), out=.055, start=6, lift=.060)
        cheek(h, s, ((58, 1.14, .046), (63, 1.04, .050), (68, 1.00, .050), (74, 1.06, .050), (60, 1.20, .040)), out=.030, start=9, lift=.058)
        for x, y, e in ((.07, 2.02, .20), (.12, 1.97, .27), (.17, 1.92, .32), (.23, 1.87, .37)):
            a = on_skull(way(s * 3, h.r.uniform(60, 70)), .004)[0]
            b = on_skull(way(s * (4 + x * 60), 50), .080)[0]
            c = on_skull(way(s * (8 + x * 150), 36), .075)[0]
            h.lock([a, b, c, face_at(s * e, y, .062), face_at(s * (e + .035), y - .10, .055)], .036, n=12, fat=.45, sharp=1.3, high=.3, tone=1.05)
    return h.finish(back_skin)


def drawn(h, knots, line, count, w=.046, tone=(.84, 1.0), split=None):
    """Hair combed up to a tie: every lock runs over the head to the nearest knot."""
    for layer in range(2):
        phi, th = h.roots(count, line, jitter=.45)
        p = on_skull(way(phi, th), .004)
        which = np.argmin([np.linalg.norm(p - k, axis=1) for k in knots], 0) if split is None else split(p)
        K = np.asarray(knots)[which]
        for i in range(len(p)):
            a, b = unit(p[i] - CENTER), unit(K[i] - CENTER)
            m = [unit(a * (1 - t) + b * t) for t in (.25, .5, .75)]
            rise = .016 + .020 * layer
            pts = [p[i]] + [q + unit(q - CENTER) * float(volume(q[None], .055, .040, .03)[0]) for q in (on_skull(x, rise)[0] for x in m)] + [K[i] + unit(p[i] - K[i]) * .02]
            h.lock(pts, w * h.r.uniform(.8, 1.2), n=11, root=.25, fat=.55, sharp=2.6, tip=.35, high=.26, tone=tone[layer] * h.r.uniform(.95, 1.05), even=1.0)


def wisps(h, spots, w=.012, long=.12):
    """Fine hairs that escape: at the nape and the temples."""
    for phi, th, dx in spots:
        for _ in range(2):
            a = on_skull(way(phi + h.r.uniform(-3, 3), th), .006)[0]
            b = on_skull(way(phi + h.r.uniform(-4, 4), th - 7), .022)[0]
            L = long * h.r.uniform(.7, 1.3)
            o = unit((b - CENTER) * [1, 0, 1])
            h.lock([a, b, b + [dx * .4, -L * .6, 0] + o * .015, b + [dx, -L, 0] + o * .03 * h.r.uniform(0, 1.5)], w * h.r.uniform(.7, 1.4), n=8, tone=.95, fat=.4)


def hair_twintails():
    """Two high tails from a parting down the middle, tied with a ribbon."""
    h = Hair('twintails', 21)
    ties = [np.array([s * .515, 2.03, -.13]) for s in (-1, 1)]
    line = lambda f: np.interp(f, [0, 35, 56, 72, 90, 104, 125, 180], [36, 33, 24, 6, 10, -6, -30, -39])
    h.scalp(line, comb=lambda P, s: np.where(P[:, 0:1] > 0, toward(P, ties[1]), toward(P, ties[0])), tone=.62)
    drawn(h, ties, line, 120, .046, split=lambda p: (p[:, 0] > 0).astype(int))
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
    ends = [(-.35, 1.80), (-.30, 1.85), (-.25, 1.88), (-.20, 1.86), (-.15, 1.89), (-.10, 1.86), (-.055, 1.82), (-.01, 1.85), (.04, 1.89), (.09, 1.88), (.14, 1.90), (.19, 1.87), (.24, 1.88), (.29, 1.85), (.34, 1.80), (.0, 1.90), (-.12, 1.91)]
    bangs(h, ends, part=-5, w=.040, lift=.060, puff=.090, high=.30)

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
    line = lambda f: np.interp(f, [0, 35, 56, 72, 90, 104, 125, 180], [36, 33, 24, 6, 10, -6, -30, -39])
    h.scalp(line, comb=lambda P, s: toward(P, k), tone=.62)
    drawn(h, [k + [0, -.10, 0]], line, 125, .048)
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
    for s in (-1, 1):
        cheek(h, s, ((58, 1.46, .022), (64, 1.36, .026), (68, 1.43, .018)), start=34, lift=.040, fat=.42)
    wisps(h, [(160, -34, .02), (172, -37, .01), (186, -37, -.01), (200, -34, -.02), (214, -29, -.02), (146, -29, .02)], long=.15)
    ends = [(-.35, 1.80), (-.30, 1.86), (-.25, 1.89), (-.20, 1.90), (-.14, 1.88), (-.08, 1.86), (-.03, 1.87), (.03, 1.91), (.09, 1.94), (.15, 1.95), (.21, 1.93), (.27, 1.90), (.32, 1.85), (.36, 1.78), (-.11, 1.92), (.12, 1.97)]
    bangs(h, ends, part=22, w=.041, lift=.060, puff=.095, curve_=-.03, high=.30)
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
    h.scalp(line, comb=from_whorl, tone=.50, room=lambda P: room(P) * .5)
    for count, lift, tone, long in ((120, .020, .74, .30), (120, .070, .95, .34), (60, .105, 1.08, .32)):
        phi, th = h.roots(count, lambda f: line(f) + 4)
        r = h.r.normal(0, 1, (len(phi), 3))

        def comb(P, s):
            d = unit(P - CENTER)
            return unit(from_whorl(P, .6) + d * .25 + r * .60 + np.array([0, -.15, .0]))
        P, N = h.trace(phi, th, long * h.r.uniform(.75, 1.2, len(phi)), comb, lift=lift, inertia=2.2, hold=.9, room=room, rise=.4)
        front = (P[:, -1, 2] > .25) & (P[:, -1, 1] < 1.93)
        P, N, r = P[~front], N[~front], r[~front]
        turn = h.r.uniform(0, 6.28, len(P))
        spins = h.r.uniform(2.0, 2.9, len(P)) * np.where(h.r.random(len(P)) > .5, 1, -1)
        h.locks(P, N, .027, tone=tone, n=19, root=.6, fat=.70, sharp=1.8, high=.62, even=1.0, waves=lambda i: (.034 * h.r.uniform(.85, 1.2), spins[i], turn[i], .9))
    for x, y in ((-.33, 1.90), (-.24, 1.93), (-.16, 1.90), (-.08, 1.94), (0, 1.90), (.08, 1.93), (.16, 1.91), (.25, 1.94), (.33, 1.89), (-.38, 1.80), (.38, 1.80)):
        a = on_skull(way(np.degrees(np.arctan2(x, .46)), h.r.uniform(46, 58)), .02)[0]
        b = on_skull(way(np.degrees(np.arctan2(x, .46)), 40), .13)[0]
        h.lock([a, spin(a, b, .5) + [0, .03, .02], b, face_at(x, y + .05, .085), face_at(x * 1.02, y, .060)], .026, n=19, high=.62, root=.6, fat=.7, sharp=1.8, tone=1.03, even=1.0, waves=(.030, h.r.choice([-1, 1]) * h.r.uniform(1.8, 2.5), h.r.uniform(0, 6), .8))
    return h.finish(HEAD)


def hair_curly_long():
    """Long loose curls from a parting in the middle."""
    h = Hair('curly_long', 52)
    line = lambda f: np.interp(f, [0, 14, 35, 56, 72, 90, 120, 180], [42, 39, 33, 20, -4, -14, -30, -38])
    room = lambda P: volume(P, .070, .070, .050)
    h.scalp(line, comb=lambda P, s: parting(P, s))
    for count, lo, lift, w, tone, end in ((70, [80, 50, 4, -4, -14, -24], .030, .040, .74, 1.02), (72, [80, 56, 26, 22, 18, 10], .080, .040, .93, 1.0), (60, [80, 58, 54, 50, 48, 44], .115, .038, 1.06, 1.08)):
        phi, th = h.roots(count, lambda f: np.interp(f, [0, 40, 66, 90, 120, 180], lo))
        r = h.r.normal(0, 1, (len(phi), 3))
        p = on_skull(way(phi, th))
        long = (p[:, 1] - end) + .55 * np.clip(p[:, 1] - 1.80, 0, 1) + h.r.uniform(-.08, .09, len(phi))

        def comb(P, s):
            mid = np.exp(-(P[:, 0] / .22) ** 2) * (P[:, 1] > 1.75)
            d = unit((P - CENTER) * [1, 0, 1])
            back = np.where((P[:, 2] > .10) & (P[:, 1] > 1.55), -.9, 0)[:, None] * np.array([0, 0, 1.0])
            return unit(parting(P, s) * (.25 + mid)[:, None] + fall(P, s) + back + r * .08 + d * .30 * smooth(.35, .6, s))
        P, N = h.trace(phi, th, long, comb, lift=lift, weight=lambda s: 1.0 * smooth(.2, .55, s), inertia=4.0, hold=.36, room=room)
        P = h.clump(P, 2.4, .35, 1.5)
        turn = h.r.uniform(0, 6.28, len(P))
        spins = long * h.r.uniform(2.9, 3.8, len(P)) * np.where(h.r.random(len(P)) > .5, 1, -1)
        h.locks(P, N, w, tone=tone, n=22, root=.45, fat=.68, sharp=1.7, high=.45, even=1.0, waves=lambda i: (.040 * h.r.uniform(.8, 1.2), spins[i], turn[i], .75))
    for s in (-1, 1):
        for start, locks in ((6, ((38, 1.66, .030), (45, 1.52, .032), (52, 1.36, .034))), (9, ((58, 1.16, .038), (63, 1.06, .040), (68, 1.03, .040), (74, 1.08, .040), (60, 1.24, .036)))):
            for one in locks:
                cheek(h, s, (one,), out=.05, start=start, lift=.070, n=22, high=.45, even=1.0, waves=(.030, h.r.choice([-1, 1]) * (2.2 - one[1]) * h.r.uniform(3.0, 3.8), h.r.uniform(0, 6), .7))
        for x, y, e in ((.10, 1.98, .24), (.18, 1.91, .32), (.24, 1.85, .37)):
            a, b, c = on_skull(way(s * 3, h.r.uniform(60, 70)), .004)[0], on_skull(way(s * (4 + x * 60), 50), .090)[0], on_skull(way(s * (8 + x * 150), 36), .085)[0]
            h.lock([a, b, c, face_at(s * e, y, .070), face_at(s * (e + .035), y - .12, .060)], .032, n=18, fat=.55, sharp=1.5, high=.42, tone=1.05, even=1.0, waves=(.022, s * 1.8, x * 20, .7))
    return h.finish(back_skin)


def _made(job):
    w, out, ground = job
    STYLES[w]().save(out, [ground])


STYLES = {k.replace('hair_', 'hair-', 1): f for k, f in list(globals().items()) if k.startswith('hair_')}

if __name__ == '__main__':
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    ground = sp.base()
    for w in sys.argv[2:] or list(STYLES):
        STYLES[w]().save(out, [ground])

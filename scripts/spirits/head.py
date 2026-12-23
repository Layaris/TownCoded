"""The head of the spirits: lofted from three drawn lines (width, profile, nape), then modelled with a few soft touches.

An oval face: wide at the temples, cheekbones, a jaw that narrows to a small chin; sockets, a nose with its bridge, lips, real
ears. `strong` = 1 is the squarer one (short hair and beards), 0 the finer one. The eyes, brows and the line of the mouth are painted
by the game (spiritPaint.ts) over this relief, in the same measures: EYE, NOSE, MOUTH.
"""
import os
import sys

import fast_simplification
import numpy as np
from numba import njit, prange
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d, map_coordinates
from skimage import measure

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mounts'))
from sculpt import CUT, Creature, field as shapes, smooth, unit  # noqa: E402

CENTER = np.array([0, 1.84, -.03])
TOP, LOW, ROWS = 2.285, 1.352, 700
EYE, NOSE, MOUTH = (.166, 1.690), 1.572, 1.487


def table(rows):
    """Half width and depths are read as squares: at both ends they close like a ball, not like a cone."""
    t = np.array(sorted(rows), float)
    y, w, f, b, c, nf, nb = t.T
    return PchipInterpolator(y, np.stack([w * w, (f - c) ** 2, (c - b) ** 2, c, nf, nb], 1), extrapolate=True)


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * h * k / 6


@njit(parallel=True, fastmath=True)
def _loft(P, rows, touches):
    """How far outside the lofted head, more or less a distance close to the skin."""
    out = np.empty(len(P))
    for i in prange(len(P)):
        x, y, z = abs(P[i, 0]), P[i, 1], P[i, 2]
        t = min(max((y - LOW) / (TOP - LOW), 0.0), .99999) * (ROWS - 1)
        j = int(t); t -= j
        w, f, b, c, nf, nb = [rows[j, k] * (1 - t) + rows[j + 1, k] * t for k in range(6)]
        d, n = (f, nf) if z > c else (b, nb)
        u, v = x / w, abs(z - c) / d
        k = max(u ** n + v ** n, 1e-9) ** (1 / n)
        g = u * u + v * v + 1e-9
        size = np.sqrt((w * w * u * u + d * d * v * v) / g)
        e = (k - 1) * size + max(y - TOP, LOW - y, 0.0)
        for q in touches:
            e -= q[6] * np.exp(-((x - q[0]) / q[3]) ** 2 - ((y - q[1]) / q[4]) ** 2 - ((z - q[2]) / q[5]) ** 2)
        out[i] = e
    return out


class Head:
    def __init__(self, strong=0.0, ears=True):
        s, self.map = strong, None
        #        height  half width      front   back   widest at   how square ahead, behind
        lines = table([
            (2.285, .000, -.060, -.060, -.060, 2.0, 2.0),
            (2.272, .118, .070, -.190, -.060, 2.0, 2.0),
            (2.235, .212, .172, -.300, -.060, 2.05, 2.0),
            (2.170, .294, .256, -.390, -.062, 2.1, 2.05),
            (2.080, .356, .320, -.452, -.065, 2.2, 2.1),
            (1.970, .393, .358, -.484, -.070, 2.3, 2.1),
            (1.860, .402, .374, -.480, -.070, 2.35, 2.1),
            (1.770, .394, .376, -.448, -.060, 2.35, 2.1),
            (1.690, .380 + .003 * s, .376, -.415, -.045, 2.28, 2.1),
            (1.620, .361 + .006 * s, .378, -.376, -.030, 2.18, 2.1),
            (1.550, .322 + .014 * s, .376, -.318, -.010, 2.06, 2.2),
            (1.490, .268 + .024 * s, .370, -.236, .015, 1.96, 2.3),
            (1.440, .204 + .031 * s, .362 + .005 * s, -.120, .060, 1.92 + .1 * s, 2.3),
            (1.400, .140 + .030 * s, .350 + .008 * s, .020, .120, 1.95 + .1 * s, 2.2),
            (1.368, .076 + .022 * s, .320 + .009 * s, .145, .195, 2.0, 2.0),
            (1.352, .000, .245, .245, .245, 2.0, 2.0),
        ])
        # (centre), (size), how much it comes out (+) or goes in (-); all but the middle ones have a twin
        self.touches = [
            ((.166, 1.700, .330), (.110, .072, .16), -.015),   # sockets
            ((.072, 1.715, .375), (.040, .050, .12), -.009),   # beside the bridge
            ((.166, 1.690, .335), (.066, .056, .12), .008),    # the ball of the eye
            ((.170, 1.815, .330), (.130, .040, .16), .004 + .005 * s),  # brow bone
            ((.255, 1.618, .235), (.085, .055, .12), .012),    # cheekbones
            ((.150, 1.560, .320), (.080, .060, .12), .006 - .006 * s),   # cheeks
            ((.000, 1.532, .380), (.030, .020, .10), -.003),   # over the lip
            ((.066, 1.487, .345), (.018, .016, .10), -.0035),   # corners of the mouth
            ((.000, 1.446, .365), (.055, .015, .10), -.006),   # under the lip
            ((.000, 1.400, .350), (.052 + .02 * s, .028, .10), .006 + .003 * s),   # chin
            ((.330, 1.800, .120), (.060, .080, .14), -.004),   # temples
        ]
        self.T = np.array([[*c, *r, k] for c, r, k in self.touches])
        # Read along many small steps, and made smooth as squares: so both ends close with a round cap and no ring is seen.
        y = np.linspace(LOW, TOP, ROWS)
        w, f, b, c, nf, nb = lines(y).T
        soft = lambda v, k=.022: gaussian_filter1d(v, k / (y[1] - y[0]), mode='nearest')
        end = np.minimum(np.clip((y - LOW) / .05, 0, 1), np.clip((TOP - y) / .05, 0, 1))
        w, f, b = (np.sqrt(np.maximum(soft(v) * end + v * (1 - end), 1e-7)) for v in (w, f, b))
        self.rows = np.stack([w, f, b, soft(c), soft(nf), soft(nb)], 1)
        c = Creature('nose')
        c.bone('root', None, (0, 0, 0))
        c.cone((0, 1.735, .352 + .004 * s), (0, 1.598, .408 + .004 * s), .010 + .004 * s, .015 + .003 * s, 'root', .06)
        c.ball((0, NOSE + .012, .418 + .004 * s), (.0205 + .003 * s, .0175, .021), 'root', .035)
        c.ball((.017 + .002 * s, NOSE + .006, .398), (.0135 + .002 * s, .012, .018), 'root', .026, mirror=True)
        self.nose = c.Q
        c = Creature('ears')
        c.bone('root', None, (0, 0, 0))
        turn = (6, 26, -9)
        c.ball((.386, 1.655, -.050), (.022, .086, .056), 'root', .026, turn=turn, mirror=True)
        c.ball((.381, 1.590, -.030), (.018, .030, .026), 'root', .03, turn=turn, mirror=True)
        c.ball((.409, 1.668, -.036), (.015, .058, .034), 'root', .018, op=CUT, turn=turn, mirror=True)
        c.ball((.396, 1.650, -.052), (.010, .034, .014), 'root', .014, turn=(6, 26, -20), mirror=True)
        c.ball((.393, 1.640, .002), (.012, .020, .013), 'root', .02, turn=turn, mirror=True)
        self.ear = c.Q if ears else None

    def _raw(self, P):
        return _loft(np.asarray(P, float), self.rows, self.T)

    def field(self, P, ears=True):
        """Distance to the skin, good close to it."""
        P = np.asarray(P, float)
        e = 2e-3
        g = np.sqrt(sum(((self._raw(P + v) - self._raw(P - v)) / (2 * e)) ** 2 for v in np.eye(3) * e))
        d = self._raw(P) / np.clip(g, .6, 6)
        d = smin(d, shapes(P, self.nose), .055)
        if ears and self.ear is not None:
            d = smin(d, shapes(P, self.ear), .03)
        return d

    def normals(self, P, e=.004, ears=True):
        return unit(np.stack([self.field(P + v, ears) - self.field(P - v, ears) for v in np.eye(3) * e], 1))

    def _cast(self, O, D, far=1.0):
        """Where rays that leave the middle of the head come out of it (ears left out)."""
        t = np.linspace(0, far, 40)
        F = np.stack([self.field(O + D * k, False) for k in t], 1)
        i = np.argmax(F > 0, 1)
        a, b = t[np.maximum(i - 1, 0)], t[i]
        for _ in range(18):
            m = (a + b) / 2
            out = self.field(O + D * m[:, None], False) > 0
            a, b = np.where(out, a, m), np.where(out, m, b)
        return (a + b) / 2

    def on_body(self, D):
        """The skin in these directions from the middle of the head: cast once for all of them, then read."""
        if self.map is None:
            th, phi = np.meshgrid(np.radians(np.linspace(-90, 90, 181)), np.radians(np.linspace(-180, 180, 361)), indexing='ij')
            R = np.stack([np.sin(phi) * np.cos(th), np.sin(th), np.cos(phi) * np.cos(th)], -1).reshape(-1, 3)
            self.map = self._cast(np.tile(CENTER, (len(R), 1)), R).reshape(th.shape)
        D = unit(np.asarray(D, float))
        at = np.stack([np.degrees(np.arcsin(np.clip(D[:, 1], -1, 1))) + 90, np.degrees(np.arctan2(D[:, 0], D[:, 2])) + 180])
        return CENTER + D * map_coordinates(self.map, at, order=1, mode='nearest')[:, None]

    def mesh(self, voxel, triangles):
        lo, hi = np.array([-.47, LOW - .03, -.54]), np.array([.47, TOP + .03, .50])
        n = np.ceil((hi - lo) / voxel).astype(int) + 1
        grid = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * voxel for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
        rough = _loft(grid, self.rows, self.T)
        F = np.where(rough > 0, .05, -.05)
        near = (np.abs(rough) < .05) | (shapes(grid, np.concatenate([self.nose, self.ear])) < .05)
        F[near] = self.field(grid[near])
        V, T, _, _ = measure.marching_cubes(F.reshape(n), 0, spacing=(voxel,) * 3)
        V, T = V + lo, T[:, ::-1].astype(np.int32)
        V, T = fast_simplification.simplify(V.astype(np.float32), T, target_reduction=1 - triangles / len(T), agg=3)
        used, T = np.unique(T, return_inverse=True)
        V, T = V[used].astype(float), T.reshape(-1, 3)
        for _ in range(3):
            V = V - self.normals(V, .003) * np.clip(self.field(V), -.01, .01)[:, None]
        N = self.normals(V, .005)
        F = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        return V, T if (F * N[T[:, 0]]).sum() > 0 else T[:, ::-1], N

"""
The shared picture of the materials: grain, straw, weave, plaster, stone... one square per layer, one below the other, each repeating
without a seam. Red is how light the colour is there (half: as painted), green and blue how the surface leans.

    python scripts/homes/matter.py        writes apps/web/public/assets/towncoded-3d-v1/interni/materie-v1.webp
"""
import os
import sys

import numpy as np
from PIL import Image

from kit import LAYERS

S = 512
rng = np.random.default_rng(7)
y, x = np.mgrid[0:S, 0:S] / S
fx = np.fft.fftfreq(S)[None] * S
fy = np.fft.fftfreq(S)[:, None] * S


def cloud(u, v, power=1.0):
    """Noise that repeats, with details about 1/u wide across and 1/v wide down; between about 0 and 1."""
    f = np.sqrt((fx / u) ** 2 + (fy / v) ** 2)
    n = np.fft.ifft2(np.fft.fft2(rng.normal(size=(S, S))) * np.exp(-f ** 2 * .5) * (1 + f) ** -power).real
    return np.clip((n - n.mean()) / n.std() * .2 + .5, 0, 1)


def wave(t):
    return .5 + .5 * np.sin(2 * np.pi * t)


def look(name):
    """(lightness around 0, height)."""
    if name == 'wood':
        # Year rings met at a slant: bands that wander along the board, fine pores along them.
        wander = cloud(.8, 2.6) * 1.5 + cloud(2.5, 9) * .16
        ring = wave(4 * y + wander)
        ring = ring ** 2.2
        pores = cloud(9, 150, .2)
        fine = cloud(5, 60, .3)
        dark = np.clip((pores - .62) * 4, 0, 1)
        return -.20 * ring - .20 * dark + .22 * (fine - .5) + .16 * (cloud(2, 5) - .5), -.35 * ring - .5 * dark + .35 * fine
    if name == 'straw':
        a, b = cloud(110, 4, .1), cloud(46, 2.5, .2)
        stalk = np.abs(np.sin(np.pi * (40 * x + 2.2 * cloud(3, 2)))) ** .7
        gap = np.clip((a - .60) * 5, 0, 1)
        return .30 * (a - .5) + .30 * (b - .5) + .16 * (stalk - .6) - .26 * gap, .8 * stalk + 1.1 * a - .7 * gap
    if name == 'tatami':
        # Rush laid across, tied by threads: ribs with a dip at every warp, turned at every second row.
        rows = 24
        r = y * rows
        i = np.floor(r).astype(int)
        rib = np.sin(np.pi * (r % 1)) ** .6
        dip = np.cos(2 * np.pi * (x * 6 + (i % 2) * .5)) ** 2
        tone = np.repeat(rng.normal(size=(rows, 1)), S // rows + 1, 0)[:S] * .035
        blade = cloud(4, 120, .2)
        return .16 * (rib - .75) - .07 * (1 - dip) + tone + .14 * (blade - .5), .9 * rib + .45 * dip * rib + .2 * blade
    if name == 'plaster':
        a = cloud(5, 5, 1) * .5 + cloud(24, 24, .8) * .3 + cloud(120, 120, .1) * .2
        chaff = np.zeros((S, S))
        for _ in range(70):  # bits of straw in the clay
            p, q, t, n = rng.integers(S), rng.integers(S), rng.random() * np.pi, rng.integers(8, 24)
            for k in np.linspace(0, n, n * 2):
                chaff[int(q + np.sin(t) * k) % S, int(p + np.cos(t) * k) % S] = 1
        return .34 * (a - .5) - .06 * chaff, 1.2 * a - .15 * chaff
    if name == 'cloth':
        n = 32
        over = (np.floor(x * n) + np.floor(y * n)) % 2
        u, v = np.sin(np.pi * ((x * n) % 1)), np.sin(np.pi * ((y * n) % 1))
        h = np.where(over > 0, u ** .5 * (.6 + .4 * v), v ** .5 * (.6 + .4 * u))
        return .20 * (h - .7) + .18 * (cloud(8, 60) - .5) + .12 * (cloud(60, 8) - .5), h
    if name == 'stone':
        a, b, c = cloud(4, 4, 1.1), cloud(20, 20, .8), cloud(150, 150, 0)
        vein = np.exp(-((cloud(3, 3) - .5) / .012) ** 2)
        pit = np.clip((c - .66) * 5, 0, 1)
        return .30 * (a - .5) + .28 * (b - .5) + .22 * (c - .5) - .10 * vein - .10 * pit, 1.0 * a + 1.1 * b + .5 * c - .8 * pit - .3 * vein
    if name == 'glaze':
        a, b = cloud(3, 4, 1), cloud(26, 26, .5)
        return .22 * (a - .5) + .10 * (b - .5), .30 * a + .22 * b
    if name == 'washi':
        f = np.zeros((S, S))
        for _ in range(420):
            p, q, t, n, turn = rng.random() * S, rng.random() * S, rng.random() * 6.3, rng.integers(20, 90), rng.normal() * .02
            for k in range(n * 2):
                p, q, t = p + np.cos(t) * .5, q + np.sin(t) * .5, t + turn
                f[int(q) % S, int(p) % S] = min(1, f[int(q) % S, int(p) % S] + .5)
        k = np.fft.ifft2(np.fft.fft2(f) * np.exp(-(fx ** 2 + fy ** 2) / 170 ** 2)).real
        return .16 * (cloud(7, 7) - .5) - .10 * k, .5 * k + .3 * cloud(40, 40)
    return np.zeros((S, S)), np.zeros((S, S))


SLOPE = dict(wood=5, straw=9, tatami=8, plaster=4, cloth=5, stone=6, glaze=9, washi=5)
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../apps/web/public/assets/towncoded-3d-v1/interni/materie-v1.webp')
squares = []
for name in LAYERS:
    light, h = look(name)
    light = light - light.mean()
    # A gentle blur, or the small bumps sparkle.
    h = np.fft.ifft2(np.fft.fft2(h) * np.exp(-(fx ** 2 + fy ** 2) / 150 ** 2)).real
    k = SLOPE.get(name, 0)
    dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k * .5, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k * .5
    n = np.sqrt(dx ** 2 + dy ** 2 + 1)
    squares.append(np.stack([.5 * (1 + light * 1.25), .5 - dx / n * .5, .5 - dy / n * .5], -1))
im = Image.fromarray((np.clip(np.concatenate(squares), 0, 1) * 255 + .5).astype(np.uint8))
im.save(out, 'WEBP', quality=84, method=6)
print(out, os.path.getsize(out) // 1024, 'KB', im.size)

"""
The painted pictures of the homes, on one sheet: views from the windows by day and by night, the wall of the bath, the scroll.

    python scripts/homes/views.py            writes interni/viste-v1.webp

A model takes a piece of it with `Model.picture(..., name)`.
"""
import os
import sys

import numpy as np
from PIL import Image

from kit import mix, noise3, rgb, smooth

SIDE = 1536
# name: left, top, width, height in pixels
PLACE = dict(mural=(0, 0, 1024, 368), fuji0=(0, 368, 1024, 292), fuji1=(0, 660, 1024, 292), moon=(1024, 0, 512, 512),
             garden0=(0, 952, 768, 512), garden1=(768, 952, 768, 512), scroll=(1024, 512, 214, 430), screen=(1240, 512, 296, 430))
FILE = 'viste-v1'


def corner(name, inset=1.5):
    """u0, v0, u1, v1: v goes down, as in the file."""
    x, y, w, h = PLACE[name]
    return (x + inset) / SIDE, (y + inset) / SIDE, (x + w - inset) / SIDE, (y + h - inset) / SIDE


def grain(X, Y, o=0.0):
    return noise3(np.stack([X, Y, np.zeros_like(X) + o], -1))


def waves(X, Y, s, o=0.0, turns=4):
    """Rough noise, finer and finer."""
    return sum(grain(X * s * 2 ** i, Y * s * 2 ** i, o + i * 7) * .5 ** i for i in range(turns)) / sum(.5 ** i for i in range(turns))


class Sheet:
    def __init__(self, name, wide):
        _, _, w, h = PLACE[name]
        self.e = 1.6 / h
        x, y = np.meshgrid((np.arange(w) + .5) / w - .5, 1 - (np.arange(h) + .5) / h)
        self.X, self.Y = x * wide, y
        self.c = np.ones((h, w, 3))

    def put(self, k, color, s=1.0):
        col = rgb(color) if isinstance(color, str) else color
        self.c = mix(self.c, col, (np.clip(k, 0, 1) * s)[..., None])

    def sky(self, *stops):
        t = np.linspace(0, 1, len(stops))
        for i in range(3):
            self.c[..., i] = np.interp(self.Y, t, [rgb(s)[i] for s in stops])

    def below(self, line, soft=1.0):
        return smooth(self.e * soft, -self.e * soft, self.Y - line)

    def disc(self, x, y, r, soft=1.0):
        return smooth(r + self.e * soft, r - self.e * soft, np.hypot(self.X - x, self.Y - y))

    def line(self, x0, y0, x1, y1, w0, w1=None):
        w1 = w0 if w1 is None else w1
        d = np.array([x1 - x0, y1 - y0])
        t = np.clip(((self.X - x0) * d[0] + (self.Y - y0) * d[1]) / (d @ d), 0, 1)
        w = w0 + (w1 - w0) * t
        return smooth(w + self.e, w - self.e, np.hypot(self.X - x0 - t * d[0], self.Y - y0 - t * d[1]))

    def bands(self, y, color, o, s=1.0, high=.02, long=1.3):
        """Mist in long bands with round ends."""
        for i in range(3):
            q = y + i * high * 2.1
            k = smooth(high, high * .55, np.abs(self.Y - q - .006 * np.sin(self.X * 5 + i))) * smooth(.47, .53, waves(self.X, self.X * 0, long, o + i * 5, 2))
            self.put(k, color, s)

    def stars(self, n, low, color='#fff6dc', seed=1):
        r = np.random.default_rng(seed)
        wide = np.ptp(self.X)
        for _ in range(n):
            x, y, s = (r.random() - .5) * wide, low + (1 - low) * r.random(), .0012 + .0045 * r.random() ** 4
            self.put(smooth(s + self.e * .8, s * .3, np.hypot(self.X - x, self.Y - y)), color, .45 + .55 * r.random())

    def pine(self, x, y, r, dark, light, o=0):
        """A cloud of needles: dark below, light on top, comb strokes."""
        X, Y = (self.X - x) / r, (self.Y - y) / (r * .42)
        n = waves(self.X, self.Y, 26, o, 3)
        k = smooth(1.04, .96, np.hypot(X, Y - .15 * np.abs(X)) + .5 * (n - .5))
        strokes = .5 + .5 * np.sin(np.arctan2(Y + 1.4, X) * 46)
        self.put(k, mix(rgb(dark), rgb(light), np.clip(.42 + Y * .5 + .3 * (n - .5) + .16 * strokes * (Y > -.3), 0, 1)[..., None]))


def fuji(name, wide, night, shift=-.16):
    p = Sheet(name, wide)
    X, Y = p.X, p.Y
    if night:
        p.sky('#6f7fa8', '#51669a', '#2c4377', '#182a55')
        p.stars(150, .45)
        p.put(np.exp(-(np.hypot(X - .40, Y - .76) / .16) ** 2), '#b9c6ec', .5)
        p.put(p.disc(.40, .76, .080), '#fff3cc')
        p.put(p.disc(.40, .76, .080) * smooth(.5, .7, waves(X, Y, 9)), '#e2cf9e', .6)
    else:
        p.sky('#fbdcae', '#f7e3bd', '#b7dcd6', '#6fb6cc', '#3f92b8')
        p.put(p.disc(.40, .74, .095), '#e8553f')
    p.bands(.70, '#93a5cf' if night else '#fffaf0', 3, .55 if night else .9, .014)
    d = np.abs(X - shift)
    peak = np.minimum(.90, .985 - .80 * d ** .66) + .012 * (waves(X, X * 0, 9, 2) - .5) * 2
    ridge = waves((X - shift) / (1.12 - Y).clip(.15), Y * .6, 5.5, 5)
    k = p.below(peak)
    p.put(k, mix(rgb('#33466f' if night else '#54809c'), rgb('#51679a' if night else '#86aebb'), np.clip((ridge - .35) * 2.4, 0, 1)[..., None]))
    snow = .60 + .22 * (ridge - .5) * 2.2 + .05 * np.sin((X - shift) * 40)
    lit = np.clip(.5 + (ridge - .5) * 3 + np.sign(X - shift) * .22, 0, 1)[..., None]
    p.put(k * smooth(-.010, .010, Y - snow), mix(rgb('#8d9fcb' if night else '#c4d8e2'), rgb('#dbe4f8' if night else '#ffffff'), lit))
    p.put(k * smooth(.55, .28, Y), '#6177a5' if night else '#d9e3cf', .75)
    p.bands(.40, '#8193c0' if night else '#fffaf0', 14, .6 if night else .95, .013, 1.0)
    for b, a, s, o, dark, light in ((.30, .20, 2.0, 21, ('#5f9189', '#33486f'), ('#8fb9a3', '#42598a')), (.235, .13, 3.6, 33, ('#3b755f', '#22365a'), ('#6fa577', '#314a72'))):
        r = b + a * (waves(X, X * 0, s, o, 4) - .42)
        tuft = grain(X * 48, Y * 60, o)
        p.put(p.below(r + .012 * tuft), mix(rgb(dark[night]), rgb(light[night]), np.clip(smooth(.10, 0, r - Y) * .8 + (tuft - .5) * .8, 0, 1)[..., None]))
    lake = .20
    m = p.below(np.full_like(X, lake))
    flip = np.clip((2 * lake - Y) * (p.c.shape[0]), 0, p.c.shape[0] - 1).astype(int)
    mirror = p.c[(p.c.shape[0] - 1 - flip), np.arange(p.c.shape[1])[None].repeat(p.c.shape[0], 0)]
    p.put(m, mix(rgb('#27406f' if night else '#5fb0b8'), mirror, .32))
    rip = np.sin(Y * 420 / (1 + 3 * (lake - Y).clip(0)) + 5 * waves(X, Y, 5, 40))
    p.put(m * smooth(.72, .95, rip) * smooth(.40, .62, waves(X, Y * 6, 3, 44)), '#9db3e0' if night else '#effaf0', .75)
    if night:
        p.put(m * smooth(.05, .0, np.abs(X - .40)) * smooth(.2, .9, rip), '#fff0c4', .8)
    # A sail far away, and a shore with pines near.
    for x, s in ((.24, 1), (.95, .7)):
        p.put(p.below(lake - .035 + .10 * s - np.abs(X - x) * 2.6) * (Y > lake - .035) * (X > x - .032 * s), '#8f9cc4' if night else '#fdf6e6')
        p.put(p.line(x - .045 * s, lake - .038, x + .045 * s, lake - .038, .007), '#1a2747' if night else '#5c4638')
    return p


def garden(name, wide, night):
    p = Sheet(name, wide)
    X, Y = p.X, p.Y
    p.sky(*(('#33507a', '#3b5a8a', '#22396b') if night else ('#f4f0cf', '#d8ebcf', '#a5d3cf')))
    if night:
        p.stars(70, .55)
    far = [('#b3d0a8', '#34557a'), ('#8dbb8c', '#2b4a6c'), ('#5f9d6c', '#213d58')]
    for i, (b, col) in enumerate(zip((.66, .52, .38), far)):
        r = b + .22 * (waves(X, X * 0, 2.6, i * 9) - .5)
        n = waves(X, Y, 22, i * 5, 3)
        p.put(p.below(r + .06 * (n - .5), 2), mix(rgb(col[night]) * .82, np.minimum(rgb(col[night]) * 1.18, 1), np.clip(.5 + (n - .5) * 3, 0, 1)[..., None]))
        p.bands(b - .13, '#6d86b5' if night else '#f7f7e3', i * 17 + 2, .35 if night else .55, .02, 1.6)
    for i in range(11):  # bamboo, near and far
        x = -.72 + i * .146 + .05 * np.sin(i * 5)
        w = (.007, .012, .018)[i % 3]
        yy = X - x - .05 * np.sin(Y * 2.2 + i)
        k = smooth(w + p.e, w - p.e, np.abs(yy))
        seg = (Y * (4.4 - w * 60) + i * .37) % 1
        base = rgb((('#9cc57f', '#86b566', '#6da04c'), ('#3c6377', '#33596a', '#2b5060'))[night][i % 3])
        p.put(k, np.clip(base * (1.18 - .45 * smooth(-w, w, yy))[..., None], 0, 1))
        p.put(k * smooth(.03, .015, np.abs(seg - .5)), '#f0efc2' if not night else '#7f9db0', .7)
        p.put(k * smooth(.016, .006, np.abs(seg - .465)), '#3f6a35' if not night else '#1a3446', .8)
    rr = np.random.default_rng(8)
    for i in range(150):  # leaves of bamboo
        x, y, a = -.8 + rr.random() * 1.6, .48 + rr.random() * .55, -.5 - rr.random() * 1.3
        u, v = (X - x) * np.cos(a) + (Y - y) * np.sin(a), -(X - x) * np.sin(a) + (Y - y) * np.cos(a)
        L = .05 + .04 * rr.random()
        col = (['#4e8a43', '#76ac55', '#a3c86c', '#3b7440'], ['#28505a', '#356572', '#48798a', '#1f4250'])[night][i % 4]
        p.put(smooth(p.e, -p.e, np.abs(v) - .011 * np.sin(np.pi * np.clip(u / L, 0, 1)) ** .8) * (u > 0) * (u < L), col)
    # The ground: moss, a stream, a lantern of stone, azaleas.
    r = .20 + .05 * np.sin(X * 4 + 1) + .02 * grain(X * 30, Y * 30)
    n = waves(X, Y, 30, 3, 3)
    p.put(p.below(r), mix(rgb('#5f8f3f' if not night else '#23485a'), rgb('#a9c963' if not night else '#3b6a6c'), np.clip(.5 + (n - .5) * 2.6, 0, 1)[..., None]))
    s = smooth(.055, .045, np.abs(X - .12 - .55 * (Y - .1) - .05 * np.sin(Y * 30))) * p.below(r - .01)
    p.put(s, '#8fd0d2' if not night else '#5f86b8')
    p.put(s * smooth(.4, .8, np.sin(Y * 190 + X * 30)), '#f3fbf2' if not night else '#b7c9ec', .7)
    st = ('#a9aba0', '#5a6d86')[night]
    lx = -.38
    for a, b, h0, h1 in ((.040, .034, .15, .18), (.016, .016, .18, .32), (.036, .040, .32, .345), (.028, .028, .345, .41), (.062, .020, .41, .455), (.012, .004, .455, .49)):
        t = np.clip((Y - h0) / (h1 - h0), 0, 1)
        w = a + (b - a) * t
        p.put(smooth(p.e, -p.e, np.abs(X - lx) - w) * (Y >= h0) * (Y < h1), np.clip(rgb(st) * (1.12 - 5 * (X - lx))[..., None] * (.9 + .2 * n)[..., None], 0, 1))
    p.put(smooth(p.e, -p.e, np.maximum(np.abs(X - lx) - .016, np.abs(Y - .377) - .02)), '#ffd98a' if night else '#5f5a4c')
    if night:
        p.put(np.exp(-(np.hypot(X - lx, Y - .377) / .09) ** 2), '#ffcf7f', .55)
    for x, y, q in ((.42, .19, .13), (.60, .15, .11), (-.62, .17, .13)):
        n2 = grain(X * 70, Y * 70, x)
        k = smooth(1.02, .98, np.hypot((X - x) / q, (Y - y) / (q * np.where(Y > y, .75, .42))) + .10 * (n2 - .5))
        p.put(k, mix(rgb(('#3f7a45', '#1e4452')[night]), rgb(('#86b85f', '#386672')[night]), np.clip((Y - y) / q * 1.2, 0, 1)[..., None]))
        p.put(k * smooth(.66, .74, n2), ('#ee7fa0', '#8f7fb5')[night])
    return p


def moon(name):
    p = Sheet(name, 1.0)
    X, Y = p.X, p.Y
    p.sky('#5b74ad', '#3b5796', '#1f3a78', '#122658', '#0c1b46')
    n = waves(X, Y, 3, 60, 4)
    p.put(np.exp(-((Y - .55 - .5 * X) / .16) ** 2) * smooth(.40, .75, n), '#6f86cc', .55)
    p.stars(170, .3, '#e9efff')
    rr = np.random.default_rng(4)
    for _ in range(26):
        x, y, s = rr.random() - .5, .3 + .7 * rr.random(), .006 + .012 * rr.random() ** 3
        a, b = np.abs(X - x), np.abs(Y - y)
        p.put(np.exp(-(a * b) / (s * s * .05) - (a + b) / s), '#fff7dd')
    mx, my, r = .11, .66, .155
    p.put(np.exp(-((np.hypot(X - mx, Y - my) - r).clip(0) / .07)), '#aebdec', .55)
    disc = p.disc(mx, my, r)
    p.put(disc, mix(rgb('#fffbe6'), rgb('#f3dfa6'), np.clip(np.hypot(X - mx + .04, Y - my - .04) / r * .9 - .1, 0, 1)[..., None]))
    u, v = (X - mx) / r, (Y - my) / r
    p.put(disc * smooth(.50, .66, waves(X, Y, 11, 5)), '#e3c98c', .5)
    # The rabbit pounding rice.
    q = np.zeros_like(X)
    for a, b, w, h, t in ((-.20, -.12, .22, .26, .2), (-.06, .22, .14, .13, 0), (-.13, .50, .045, .20, .25), (-.02, .52, .045, .20, -.1), (-.40, -.26, .08, .08, 0), (-.05, -.36, .17, .07, 0), (.06, .02, .16, .04, .35), (.36, -.32, .15, .10, 0), (.36, -.18, .19, .05, 0), (.27, .10, .03, .30, .15)):
        x, y = (u - a) * np.cos(t) + (v - b) * np.sin(t), -(u - a) * np.sin(t) + (v - b) * np.cos(t)
        q = np.maximum(q, smooth(1.06, .94, np.hypot(x / w, y / h)))
    p.put(disc * q, '#c9a263', .8)
    p.bands(.47, '#c2cdf2', 71, .75, .012, 2.6)
    p.bands(.76, '#93a6dc', 83, .45, .010, 2.6)
    for b, a, s, o, dark, light in ((.34, .34, 2.2, 5, '#4a64a0', '#6a83bd'), (.24, .24, 3.4, 15, '#2c4680', '#46639f'), (.12, .16, 5, 25, '#152a57', '#29457c')):
        rr_ = b + a * (waves(X, X * 0, s, o, 5) - .45)
        p.put(p.below(rr_), mix(rgb(dark), rgb(light), smooth(.09, 0, rr_ - Y)[..., None]))
        p.bands(b - .10, '#93a6dc', o + 50, .35, .010, 2.2)
    for i in range(26):  # susuki grass in front
        x = -.5 + i * .04
        h = .15 + .12 * abs(np.sin(i * 2.7))
        bend = .10 * np.sin(i * 1.3 + 1)
        c = x + bend * (Y / h).clip(0, 1) ** 2
        p.put(smooth(.0022 + p.e, .0, np.abs(X - c)) * (Y < h), '#0d1c40')
        for j in range(5):
            y = h - j * .014
            p.put(p.line(x + bend * (y / h) ** 2, y, x + bend + (.018 + .012 * j) * np.sign(bend), y + .02 - j * .006, .003, .0015), '#d9dcf0' if i % 3 else '#a5b2dc', .9)
    return p


def mural(name):
    """The wall of the old bath houses: the mountain, a lake, pines leaning over it."""
    p = fuji(name, 2.79, 0, -.05)
    X, Y = p.X, p.Y
    trunk = '#5a3f33'
    for a in ((-1.42, .0, -1.20, .42, .050, .034), (-1.20, .42, -1.26, .74, .034, .018), (-1.22, .38, -.80, .56, .026, .012), (-1.24, .60, -1.0, .80, .018, .008), (1.36, -.02, 1.22, .30, .044, .028), (1.22, .30, .96, .46, .024, .010), (1.24, .26, 1.34, .58, .024, .010)):
        k = p.line(*a)
        p.put(k, mix(rgb(trunk), rgb('#94705a'), np.clip((waves(X, Y, 30, 2) - .35) * 2, 0, 1)[..., None]))
    for i, (x, y, r) in enumerate([(-1.30, .80, .24), (-.98, .84, .17), (-.76, .60, .20), (-1.02, .64, .15), (-1.36, .56, .16), (.92, .50, .18), (1.12, .42, .15), (1.32, .64, .19), (1.36, .38, .13)]):
        p.pine(x, y, r, '#1f5a46', '#7fb26a', i)
    for x, y, s in ((.30, .60, 1), (.40, .65, .8), (.50, .62, .7)):  # cranes flying
        for q in (-1, 1):
            p.put(p.line(x, y, x + q * .035 * s, y + .035 * s, .006 * s, .002), '#ffffff')
            p.put(p.line(x + q * .026 * s, y + .027 * s, x + q * .038 * s, y + .038 * s, .004 * s, .002), '#2c3440')
        p.put(p.line(x - .02 * s, y - .006, x + .035 * s, y + .006, .005 * s, .002), '#ffffff')
        p.put(p.disc(x + .035 * s, y + .006, .005 * s), '#d8402f')
    # Foam at the foot.
    for i in range(2):
        q = .05 + i * .035 + .014 * np.abs(np.sin(X * (9 + i * 3) + i))
        p.put(smooth(.010, .004, np.abs(Y - q)), '#ffffff', .8)
    # Tiles: thin joints, and each square a hair different.
    tx, ty = (X / .1395) % 1, (Y * 7) % 1
    shade = np.random.default_rng(1).normal(1, .022, (9, 24))[np.clip((Y * 7).astype(int), 0, 8), np.clip(((X + 1.4) / .1395).astype(int), 0, 23)]
    p.c = p.c * shade[..., None]
    p.put(np.maximum(smooth(.030, .012, np.minimum(tx, 1 - tx)), smooth(.036, .016, np.minimum(ty, 1 - ty))), '#dfe8e2', .75)
    return p


def scroll(name):
    """Bamboo, mountains in the mist and a crane, in ink on old paper."""
    p = Sheet(name, .5)
    X, Y = p.X, p.Y
    paper = waves(X, Y, 16, 3, 4)
    p.c[:] = mix(rgb('#f6ecd4'), rgb('#e2cfa6'), np.clip(np.abs(Y - .5) ** 2 * 1.6 + (paper - .5) * .5, 0, 1)[..., None])
    p.put(p.disc(.09, .80, .062), '#d2503d')
    for b, a, s, o, col in ((.40, .34, 5, 3, '#a7b8b0'), (.27, .26, 7, 13, '#6f8c87')):
        r = b + a * (waves(X, X * 0, s, o, 5) - .4)
        p.put(p.below(r) * smooth(r - .16, r, Y), col, .85)
    for x, w in ((-.185, .0135), (-.140, .008)):
        for j in range(7):
            y0 = j * .15 - .02
            yy = np.clip((Y - y0) / .145, 0, 1)
            k = smooth(p.e, -p.e, np.abs(X - x - .03 * Y) - w * (.86 + .3 * np.abs(yy - .5) ** 1.5)) * (Y > y0) * (Y < y0 + .143)
            p.put(k * (.55 + .45 * smooth(-w, w, X - x - .03 * Y)), '#33513f', .95)
    rr = np.random.default_rng(3)
    for i in range(34):
        x, y, a = -.20 + rr.random() * .12, .30 + rr.random() * .66, -.35 - rr.random() * 1.2
        if i % 5 == 0:
            a = np.pi - a
        u, v = (X - x) * np.cos(a) + (Y - y) * np.sin(a), -(X - x) * np.sin(a) + (Y - y) * np.cos(a)
        L = .06 + .04 * rr.random()
        p.put(smooth(p.e, -p.e, np.abs(v) - .0085 * np.sin(np.pi * np.clip(u / L, 0, 1) ** .7)) * (u > 0) * (u < L), '#29463a' if i % 3 else '#6f8b72', .92)
    # The crane: a long neck, wings lifted, feet trailing.
    cx, cy = .055, .50
    for s, k in ((-1, .85), (1, 1)):
        for i in range(9):
            t = i / 8
            a = np.pi / 2 - s * (.25 + 1.0 * t)
            L = (.20 - .07 * t) * k
            q = p.line(cx + s * .012, cy, cx + np.cos(a) * L, cy + np.sin(a) * L * .72, .011, .006)
            p.put(q, '#fffdf7')
            p.put(q * smooth(.60, .72, np.hypot(X - cx, (Y - cy) / .72) / L) * (i > 3), '#2f3640')
        for i in range(9):
            t = i / 8
            a = np.pi / 2 - s * (.25 + 1.0 * t)
            L = (.20 - .07 * t) * k
            p.put(p.line(cx + s * .012, cy, cx + np.cos(a) * L, cy + np.sin(a) * L * .72, .0012), '#a9b0ae', .7)
    p.put(p.line(cx - .02, cy - .06, cx + .012, cy + .03, .012, .022), '#fffdf7')
    p.put(p.line(cx + .012, cy + .03, cx + .045, cy + .10, .011, .007), '#fffdf7')
    p.put(p.line(cx + .045, cy + .10, cx + .040, cy + .165, .007, .007), '#fffdf7')
    p.put(p.line(cx + .040, cy + .115, cx + .038, cy + .150, .0045, .003), '#2f3640')
    p.put(p.disc(cx + .042, cy + .172, .0095), '#fffdf7')
    p.put(p.disc(cx + .041, cy + .180, .0062), '#d2402f')
    p.put(p.line(cx + .050, cy + .170, cx + .078, cy + .163, .003, .001), '#6a6658')
    for q in (-.008, .006):
        p.put(p.line(cx - .02 + q, cy - .06, cx - .045 + q, cy - .15, .0024, .0016), '#4a4a46')
    p.put(smooth(p.e, -p.e, np.maximum(np.abs(X - .185) - .014, np.abs(Y - .085) - .020)), '#b8372f')
    for q in (-.007, .003, .012):
        p.put(smooth(p.e, -p.e, np.maximum(np.abs(X - .185) - .009, np.abs(Y - .083 - q) - .0016)), '#f3e6cc')
    for j in range(3):
        for i in range(5 - j):
            p.put(p.line(.200 - j * .022, .95 - i * .030, .194 - j * .022 + .006 * np.sin(i * 3), .934 - i * .030, .0030, .0012), '#2d2c2a', .85)
    return p


def screen(name):
    """Across three leaves of a folding screen: mountains in mist, pines, geese."""
    p = Sheet(name, 1.34)
    X, Y = p.X, p.Y
    paper = waves(X, Y, 9, 3, 4)
    p.c[:] = mix(rgb('#f7eedb'), rgb('#e6d6b2'), np.clip(np.abs(Y - .55) ** 2 * 1.2 + (paper - .5) * .4, 0, 1)[..., None])
    p.put(p.disc(.45, .80, .058), '#d2503d', .95)
    peak = .80 - 1.05 * np.abs(X + .16) ** .8 + .02 * (waves(X, X * 0, 14, 2) - .5)
    k = p.below(peak) * smooth(.30, .55, Y)
    p.put(k, '#8fa6b3', .85)
    p.put(k * smooth(-.012, .012, Y - .66 - .035 * np.sin(X * 38) - .02 * np.sin(X * 83)), '#fdf9ee')
    for b, a, f, o, col in ((.44, .30, 2.6, 3, '#8ea5ab'), (.30, .26, 3.6, 13, '#5f7c88'), (.16, .22, 4.6, 23, '#36525f')):
        r = b + a * (waves(X, X * 0, f, o, 5) - .4)
        p.put(p.below(r, 1.5) * smooth(r - .20, r, Y), col, .88)
        for i in range(16):  # firs on the ridge
            x = -.66 + i * .088 + .03 * np.sin(i * 7 + o)
            y = np.interp(x, X[0], r[0]) if np.ndim(r) > 1 else r
            h = .05 + .03 * np.sin(i * 3 + o)
            w = (h - (Y - y)).clip(0) * .22 * (.75 + .25 * np.sin((Y - y) * 420))
            p.put(smooth(p.e, -p.e, np.abs(X - x) - w) * (Y > y - .01) * (Y < y + h), col, .8)
    for i in range(7):
        x, y = .02 + abs(i - 3) * .035 * (1 if i > 3 else -1) + .12, .90 - abs(i - 3) * .018
        for q in (-1, 1):
            p.put(p.line(x, y, x + q * .015, y + .010, .0026, .001), '#3a464c')
    return p


if __name__ == '__main__':
    sheet = np.ones((SIDE, SIDE, 3)) * .8
    for name, p in dict(mural=mural('mural'), fuji0=fuji('fuji0', 2.7, 0), fuji1=fuji('fuji1', 2.7, 1), moon=moon('moon'), garden0=garden('garden0', 1.5, 0), garden1=garden('garden1', 1.5, 1), scroll=scroll('scroll'), screen=screen('screen')).items():
        x, y, w, h = PLACE[name]
        sheet[y:y + h, x:x + w] = np.clip(p.c, 0, 1)
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), f'../../apps/web/public/assets/towncoded-3d-v1/interni/{FILE}.webp')
    Image.fromarray((sheet * 255 + .5).astype(np.uint8)).save(out, 'WEBP', quality=88, method=6)
    print(out, os.path.getsize(out) // 1024, 'KB')

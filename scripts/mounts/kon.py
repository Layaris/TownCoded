"""Kon, the fox that shows the island to who is new: a small fox with one big tail, a red scarf and a paper lantern held in its mouth.
   python3 kon.py out [fast] && OUT=../../apps/web/public/assets/towncoded-3d-v1/catalogo node pack.mjs out/kon_guide.glb"""
import sys
import numpy as np
from sculpt import *
import tack
import fox

RED, RIM = rgb('#d3202c'), rgb('#ffd9a0')


def scarf(c):
    """Two turns of cloth around the neck, a knot on its left and two ends that fall on the chest."""
    o, w = np.array([0, 1.36, .57]), unit((0, .78, .62))
    x = np.array([1.0, 0, 0])
    f = unit(np.cross(x, w))
    f = f if f[2] > 0 else -f
    parts, colors = [], []

    def keep(v, t, shade):
        parts.append((v, t))
        colors.append(shade)
    a = np.radians(np.linspace(-180, 180, 73))
    for turn, (lift, wide, slide) in enumerate(((.045, .060, -.045), (.060, .052, .045))):
        D = np.cos(a)[:, None] * f + np.sin(a)[:, None] * x
        base = c.on_body(np.tile(o + w * slide, (len(a), 1)), D, lift, outside=('ruff', 'back', 'cheek'))
        # Eased all around: cloth does not follow every lock of fur.
        far = np.linalg.norm(base - (o + w * slide), axis=1)
        k = np.ones(13) / 13
        far = np.convolve(np.concatenate([far[-7:-1], far, far[1:7]]), k, 'valid')
        rows = []
        for h in np.linspace(0, 2 * np.pi, 15)[:-1]:
            fold = 1 + .10 * np.sin(h * 3 + a * 5 + turn)
            rows.append(o + w * (slide + np.sin(h) * wide * fold)[:, None] + D * (far + np.cos(h) * .036 * fold)[:, None])
        rows.append(rows[0])
        v, t = grid(np.array(rows))
        keep(v, _out(v, t, np.repeat(o[None], len(v), 0)), np.tile(RED, (len(v), 1)) * (.82 + .22 * np.sin(np.repeat(np.linspace(0, 2 * np.pi, 15), len(a)) * 3 + np.tile(a, 15) * 5 + turn))[:, None])
    # The knot, off to a side.
    at = c.on_body([o], [unit(f * .9 + x * .44)], .10, outside=('ruff', 'back', 'cheek'))[0]
    v, t = sphere(at, (.075, .062, .055), 12, 18)
    keep(v, t, np.tile(RED, (len(v), 1)) * (.9 + .12 * np.sin((v - at)[:, :1] * 120)))
    for s, long in ((-1, .36), (1, .46)):
        u, h = np.linspace(-1, 1, 9), np.linspace(0, 1, 17)
        rows = []
        for q in h:
            mid = at + np.array([.05 + s * (.03 + .075 * q), -long * q, .035 + .05 * np.sin(q * 3) - .02 * q])
            half = .038 + .042 * smooth(0, .5, q)
            rows.append(mid + np.stack([u * half, -.012 * np.abs(u) * q, .018 * np.sin(u * 5 + s + q * 4)], 1))
        P = np.array(rows)
        v, t = grid(P)
        back = v - [0, 0, .014]
        shade = np.tile(RED, (len(v), 1)) * (.88 + .14 * np.sin(np.tile(u, 17) * 5 + s + np.repeat(h, 9) * 4))[:, None]
        hem = np.repeat(smooth(.86, .87, h) * smooth(.95, .94, h), 9)
        shade = mix(shade, RIM, hem)
        n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        t = t if n[:, 2].sum() > 0 else t[:, ::-1]
        keep(v, t, shade)
        keep(back, t[:, ::-1], shade * .8)
    V, T = merge(*parts)
    c.add('scarf', V, T, 'cloth', skin=tack._only(c, V, ('neck1', 'neck2')), color=np.clip(np.concatenate(colors), 0, 1))


def _out(v, t, o):
    n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    return t if ((v[t].mean(1) - o[0]) * n).sum() > 0 else t[:, ::-1]


def lantern(c, mouth, size):
    """A stick across the mouth with a round paper lantern hanging from its end, on the fox's left."""
    wood, gold, ink = rgb('#6b4027'), rgb('#eab543'), rgb('#4a2418')
    a, b = mouth + np.array([-.20, -.005, .01]) * size, mouth + np.array([.66, .10, .16]) * size
    line = curve([a, mouth, (mouth + b) / 2 + [0, .025, 0], b], 14)
    parts, colors = [], []

    def keep(v, t, color):
        parts.append((v, t))
        colors.append(np.tile(color, (len(v), 1)) if np.ndim(color) == 1 else color)
    keep(*tube(line, np.linspace(.020, .013, 14) * size, 9), wood)
    keep(*sphere(b, .024 * size, 8, 12), gold)
    top = b + [0, -.10 * size, 0]
    keep(*tube([b, top], .0055 * size, 6), ink)
    # Ribs of bamboo under the paper: the outline goes in and out.
    r, high = .165 * size, .34 * size
    mid = top - [0, high / 2 + .03 * size, 0]
    h, g = np.linspace(-1, 1, 33), np.linspace(0, 2 * np.pi, 29)[:-1]
    body = r * np.sqrt(np.maximum(.06, 1 - (np.abs(h) ** 2.6) * .80)) * (1 + .022 * np.cos(h * np.pi * 7))
    P = np.stack([mid[0] + body[:, None] * np.sin(g), mid[1] + h[:, None] * high / 2 * np.ones_like(g), mid[2] + body[:, None] * np.cos(g)], -1)
    v, t = grid(P, True)
    n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    t = t if ((v[t].mean(1) - mid) * n).sum() > 0 else t[:, ::-1]
    lit = 1 - np.abs(np.repeat(h, 28)) * .45
    paper = mix(np.tile(rgb('#ff9a3c'), (len(v), 1)), rgb('#fff0b8'), lit ** 1.6) * (.86 + .14 * np.cos(np.repeat(h, 28) * np.pi * 7))[:, None]
    c.add('lantern', v, t, 'paper', bones='head', color=np.clip(paper, 0, 1))
    # A flame of red paper glued on the front and on the back: three tongues.
    fh = np.linspace(-.62, .62, 25)
    fr = np.interp(fh, h, body) + .005 * size
    q = (fh + .62) / 1.24
    wide = .52 * np.sqrt(np.clip(q * 5, 0.02, 1)) * (1 - q ** 1.5)
    lean = .10 * np.sin(q * 5.5)
    u = np.linspace(-1, 1, 7)
    for turn in (0, np.pi):
        g2 = turn + lean[:, None] + u * wide[:, None]
        rise = .16 * (np.abs(np.sin(u * np.pi)) * q[:, None] * (1 - q[:, None])) * high
        F = np.stack([mid[0] + fr[:, None] * np.sin(g2), mid[1] + fh[:, None] * high / 2 + rise, mid[2] + fr[:, None] * np.cos(g2)], -1)
        v2, t2 = grid(F)
        keep(v2, _out(v2, t2, mid[None]), rgb('#c8281e'))
    for s in (1, -1):
        keep(*tube([mid + [0, s * high * .5, 0], mid + [0, s * high * .60, 0]], .078 * size, 18), ink)
        keep(*tube([mid + [0, s * high * .485, 0], mid + [0, s * high * .51, 0]], .088 * size, 18), gold)
    low = mid - [0, high * .60, 0]
    keep(*sphere(low - [0, .02 * size, 0], .024 * size, 8, 12), gold)
    for k in range(6):
        q = k / 6 * 2 * np.pi
        d = np.array([np.sin(q), 0, np.cos(q)])
        keep(*tube([low - [0, .035 * size, 0], low - [0, .09 * size, 0] + d * .016 * size, low - [0, .17 * size, 0] + d * .024 * size], .009 * size, 5), RED)
    V, T = merge(*parts)
    c.add('stick', V, T, 'wood', bones='head', color=np.concatenate(colors))


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'out'
    fast = 'fast' in sys.argv
    c, c.roots = fox.build('kon_guide', only=('tailM',), head=1.5, snout=.085)
    c.mesh(.018 if fast else .015, 7000 if fast else 9000, fox.clump)
    c.bake(lambda c, P, N, F: fox.tones(c, P, N, F, rgb('#f7842c'), rgb('#cf4f16'), fox.CREAM, rgb('#4a2820'), rgb('#f7842c'), rgb('#fff6e6')), fox.relief, 512)
    at, by = c.grown[1:]
    for s, k in ((1, 'L'), (-1, 'R')):
        tack.eye(c, k, at + (np.array([s * .114, 1.706, .985]) - at) * by, .104 * by / 1.22, (s * .44, .04, .88), 'eye' + k, 'lid' + k, iris='#8a4a18', low='#e09a3e', slit=False, lid='#f79a50', roll=8, droop=22, under=12)
    c.skin = np.pad(c.skin, ((0, 0), (0, len(c.bones) - c.skin.shape[1])))
    scarf(c)
    lantern(c, at + (np.array([0, 1.560, 1.165]) - at) * by, 1.05)
    c.extra = [e if e['skin'].shape[1] == len(c.bones) else {**e, 'skin': np.pad(e['skin'], ((0, 0), (0, len(c.bones) - e['skin'].shape[1])))} for e in c.extra]
    c.seat = [0, 1.3, -.1]
    c.save(f'{out}/kon_guide.glb', {
        'body': dict(roughness=.86), 'eye': dict(roughness=.12), 'lid': dict(roughness=.8), 'cloth': dict(roughness=.85), 'wood': dict(roughness=.5), 'paper': dict(roughness=.7)})

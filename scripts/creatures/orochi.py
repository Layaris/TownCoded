"""
The lord of the thunder peak, for a dungeon still to come: Yamata no Orochi, eight heads and eight valleys long, with pines on its back and a sword
in its tail.

    python scripts/creatures/orochi.py out/ [orochi] [fast]
"""
from scipy.spatial import cKDTree

from dread import *
from pit import fang
from yokai import limbs

GOLD_ = '#e8b04a'
# Where each head is, and how much it looks to its side. The first four are on the right.
HEADS = [((.20, 1.86, .34), .10, 1.12), ((.70, 1.52, .52), .32, 1.0), ((1.10, 1.10, .46), .55, .96), ((.40, .98, 1.02), .18, 1.0),
         ((-.30, 1.56, .66), -.12, 1.0), ((-.78, 1.78, .20), -.36, 1.0), ((-1.16, 1.24, .30), -.60, .96), ((-.50, .92, 1.00), -.24, 1.0)]


def orochi(out):
    c = Beast('peak-orochi', 'sitter', 1.0)
    necks = []
    for (x, y, z), turn, s in HEADS:
        f = np.array([np.sin(turn), 0, np.cos(turn)])
        head = np.array([x, y, z])
        b = np.array([x * .42, .30, -.20 + .14 * (z > .8)])
        low = y < 1.05
        line = curve([b, b * [1.25, 1, 1] + np.array([0, .26, -.10 if not low else .06]), np.array([x * .82, y * .62 + .05, z - (.52 if not low else .46)]), head - f * .27 + [0, .02 if not low else .07, 0], head - f * .06 + [0, .045, 0], head], 40)
        necks.append((line, f, s))
    c.head = np.array([0, 1.0, 0])
    bones = limbs([(n[0][3], n[0][17], n[0][33]) for n in necks])
    c.skeleton(root=(0, 0, 0), body=(0, .20, -.15), head=(0, .55, -.10), eyes=(0, .6, 0), tail=(.10, .24, -.72), tip=(.42, .30, -1.10), end=(.30, .62, -1.38), **bones)
    for i, (line, f, s) in enumerate(necks):
        c.bone(f'jaw{i + 2}', f'end{i + 2}', line[-1] + [0, -.05 * s, 0] - f * .05 * s)
    curves = []  # (points, side, starts at, kind)
    # Coils on the ground.
    a = np.linspace(.6, 3.55 * np.pi, 60)
    r = np.interp(a, [a[0], a[-1]], [.80, .22])
    coil = np.stack([np.sin(a) * r, np.interp(a, [a[0], 2.2 * np.pi, a[-1]], [.17, .26, .52]), np.cos(a) * r * .86 - .16], 1)
    rad = np.interp(a, [a[0], 2 * np.pi, a[-1]], [.185, .225, .25])
    c.chain(coil[::3], rad[::3], ['body'], .020, 'coil')
    c.ball((0, .34, -.16), (.42, .30, .40), 'body', .06, 'coil')
    curves.append((coil, None, rad))
    tail = curve([coil[0], coil[0] + [.20, -.02, -.30], (.55, .16, -.80), (.22, .17, -1.02), (.34, .32, -1.26), (.52, .66, -1.28), (.42, .92, -1.12)], 40)
    tr = np.interp(np.linspace(0, 1, 40), [0, .5, .85, 1], [.185, .130, .070, .012])
    names = ['body'] * 6 + ['tail'] * 3 + ['tip'] * 2 + ['end'] * 3
    c.chain(tail[::3], tr[::3], names, .02, 'coil')
    curves.append((tail, None, tr))
    for s_, q in ((1, [(-.45, .16, -.62), (-.70, .14, -.98), (-.46, .24, -1.20), (-.30, .52, -1.22)]), (2, [(-.62, .16, -.40), (-1.02, .13, -.62), (-1.18, .22, -.88), (-1.02, .46, -1.00)])):
        p = curve(q, 24)
        t_ = np.linspace(.145, .010, 24)
        c.chain(p[::3], t_[::3], ['body'], .02, 'coil')
        curves.append((p, None, t_))
    # Necks, heads.
    for i, (line, f, s) in enumerate(necks):
        n = i + 2
        side = unit(np.cross([0, 1, 0], f))
        g = lambda x, y, z, o=line[-1], f=f, side=side, s=s: o + (side * x + np.array([0, 1., 0]) * y + f * z) * s
        w = np.interp(np.linspace(0, 1, 40), [0, .35, .80, 1], [.165, .140, .112, .105]) * (.5 + .5 * s)
        bn = lambda k: 'body' if k < 3 else f'tail{n}' if k < 17 else f'tip{n}' if k < 33 else f'end{n}'
        ks = list(range(0, 40, 3)) + [39]
        for k0, k1 in zip(ks, ks[1:]):
            c.cone(line[k0], line[k1], w[k0], w[k1], (bn(k0), bn(k1)), .018, 'neck')
        curves.append((line, side, w))
        e = f'end{n}'
        c.ball(g(0, .010, .020), np.array([.128, .100, .150]) * s, e, .04, 'head', turn=(0, np.degrees(np.arctan2(f[0], f[2])), 0))
        c.chain([g(0, .010, .10), g(0, -.004, .24), g(0, -.002, .335)], np.array([.100, .078, .056]) * s, [e], .03, 'head', squash=((0, 1, 0), .70))
        c.ball(g(.030, .030, .340), np.array([.026, .022, .028]) * s, e, .015, 'head')
        c.ball(g(-.030, .030, .340), np.array([.026, .022, .028]) * s, e, .015, 'head')
        j = f'jaw{n}'
        c.chain([g(0, -.070, -.01), g(0, -.125, .15), g(0, -.150, .27)], np.array([.075, .060, .040]) * s, [j], .012, 'jaw', squash=((0, 1, 0), .62))
        c.ball(g(0, -.058, .20), np.array([.075, .030, .155]) * s, e, .012, 'mouth', op=CUT, turn=(8, np.degrees(np.arctan2(f[0], f[2])), 0))
        for q in (1, -1):
            c.chain([g(.050 * q, .070, .150), g(.105 * q, .092, .060), g(.135 * q, .125, -.06)], np.array([.030, .036, .012]) * s, [e], .02, 'brow')
            for y0, l in ((-.02, .16), (.035, .13)):
                c.cone(g(.105 * q, y0, -.02), g((.105 + l * .75) * q, y0 + .03, -.02 - l), .040 * s, .004, e, .02, 'frill')
        # A crest of flames down the back.
        d = unit(np.gradient(line, axis=0))
        for k_ in range(4, 39, 3):
            o = unit(np.cross(d[k_], side))
            l = (.10 + .05 * (k_ > 24) + .02 * ((k_ // 3) % 2)) * s
            c.cone(line[k_] + o * w[k_] * .80, line[k_] + o * (w[k_] + l) - d[k_] * l * .75, .036, .004, bn(k_), .02, 'crest', squash=(side, .5))
    fine, frames, arc, wide, neckish = [], [], [], [], []
    at0 = 0.
    for p, side, w in curves:
        q = np.stack([np.interp(np.linspace(0, 1, 300), np.linspace(0, 1, len(p)), p[:, i]) for i in range(3)], 1)
        d = unit(np.gradient(q, axis=0))
        sd = np.tile(side, (300, 1)) if side is not None else unit(np.cross(np.tile([0, 1., 0], (300, 1)), d))
        up = unit(np.cross(d, sd))
        if side is None:
            up = up * np.sign(up[:, 1:2] + 1e-9)
        fine.append(q); frames.append(np.stack([sd, up], 1)); wide.append(np.interp(np.linspace(0, 1, 300), np.linspace(0, 1, len(w)), w))
        arc.append(np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]) + at0)
        neckish.append(np.full(300, side is not None))
        at0 += 7.3
    fine, frames, arc, wide, neckish = map(np.concatenate, (fine, frames, arc, wide, neckish))
    tree = cKDTree(fine)

    def scales(P):
        """Around the body and along it: -> angle from the back, how far along, the place in one scale."""
        d, i = tree.query(P, 24)
        i = np.take_along_axis(i, (d - wide[i]).argmin(1)[:, None], 1)[:, 0]
        r = P - fine[i]
        u = np.arctan2((r * frames[i, 0]).sum(1), (r * frames[i, 1]).sum(1))
        t = np.gradient(fine, axis=0)[i]
        v = arc[i] + (r * unit(t)).sum(1)
        size = .055
        n = np.maximum(8, np.round(2 * np.pi * wide[i] / size))
        row = np.floor(v / (size * .62))
        x = u / (2 * np.pi) * n + .5 * (row % 2)
        fx, fy = x - np.floor(x) - .5, v / (size * .62) - row
        return u, v, np.hypot(fx * 1.25, (fy - .0) * .78), neckish[i], row + np.floor(x) * 7.

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = P.T
        u, v, e, isneck, cell = scales(P)
        n = noise(P, 4) * .55 + noise(P, 12) * .45
        rnd = np.abs(np.sin(cell * 12.9898) * 43758.5453) % 1
        col = mix(np.tile(rgb('#1f8a6a'), (len(P), 1)), rgb('#0d3f4a'), smooth(.35, .75, n) * .6 + smooth(1.2, .1, np.abs(u)) * .45)
        col = mix(col, rgb('#58c98a'), smooth(.55, .95, rnd) * .30)
        # Every scale has a dark edge and a light on it.
        col = mix(col, rgb('#06222c'), smooth(.52, .72, e) * .85)
        col = mix(col, rgb('#a8f0b0'), smooth(.40, .10, e) * smooth(.1, .8, N[:, 1]) * .30)
        belly = smooth(1.95, 2.15, np.abs(u)) * np.where(isneck, 1, 0)
        plates = np.abs((v / .055) % 1 - .5) * 2
        bc = mix(np.tile(rgb('#f2c56a'), (len(P), 1)), rgb('#b0562a'), smooth(.70, .98, plates) * .9 + smooth(.45, .8, n) * .30)
        col = mix(col, bc, belly)
        head = k.on('head', 'brow', soft=.012, rough=0)
        hc = mix(np.tile(rgb('#1f8a6a'), (len(P), 1)), rgb('#0b3640'), smooth(.45, .75, noise(P, 16)) * .6)
        hc = mix(hc, rgb('#8fe0a0'), smooth(.4, 1, N[:, 1]) * .25)
        col = mix(col, hc, head * .75)
        col = mix(col, rgb('#f2c56a'), k.on('jaw', soft=.010, rough=0) * smooth(.4, -.2, N[:, 1]) * .85)
        col = mix(col, rgb('#07202a'), k.on('brow', soft=.008, rough=0) * .55)
        crest = k.on('crest', 'frill', soft=.012, rough=0)
        far = smooth(.010, .10, np.minimum(c.near(P, 'neck'), c.near(P, 'head')))
        col = mix(col, mix(mix(np.tile(rgb('#8f1430'), (len(P), 1)), rgb('#ff4a2a'), smooth(.0, .55, far)), rgb('#ffd35a'), smooth(.55, 1, far)), crest)
        m = smooth(.010, -.003, c.near(P, 'mouth'))
        col = mix(col, rgb('#a3142e'), m)
        # Forests have grown on its back while it slept.
        coil = k.on('coil', soft=.012, rough=0) * (1 - np.where(isneck, 1, 0))
        moss = smooth(.42, .56, noise(P + 4, 5) * .6 + noise(P, 14) * .4) * smooth(.35, .80, N[:, 1]) * coil
        col = mix(col, mix(np.tile(rgb('#4f8a34'), (len(P), 1)), rgb('#9cc64a'), smooth(.4, .8, noise(P, 34))), moss)
        col = mix(col, rgb('#f2c56a'), coil * smooth(-.35, -.75, N[:, 1]) * .8)
        c.memo_tones = np.zeros(len(P)), np.clip(crest * smooth(.45, 1, far) * .55, 0, 1)
        return col

    def relief(c, P, N, F):
        u, v, e, isneck, _ = scales(P)
        on = smooth(.012, -.002, c.near(P, 'neck', 'coil'))
        belly = smooth(1.95, 2.15, np.abs(u)) * np.where(isneck, 1, 0)
        return on * (1 - belly) * smooth(.75, .15, e) * .010 + belly * on * (np.abs((v / .055) % 1 - .5)) * -.014 + (noise(P, 50) - .5) * .004
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=11200, voxel=.0165, sigma=.018)
    for i, (line, f, s) in enumerate(necks):
        e, j = f'end{i + 2}', f'jaw{i + 2}'
        side = unit(np.cross([0, 1, 0], f))
        g = lambda x, y, z, o=line[-1], f=f, side=side, s=s: o + (side * x + np.array([0, 1., 0]) * y + f * z) * s
        for q in (1, -1):
            o = g(.098 * q, .052, .105)
            c.blob(o, np.array([.026, .026, .030]) * s, rgb('#ff2f1a'), e, 6, 9, glow=1.)
            c.blob(g(.112 * q, .052, .120), np.array([.012, .024, .010]) * s, rgb('#ffe9a0'), e, 5, 6, glow=1.)
            horn(c, [g(.065 * q, .085, -.03), g(.105 * q, .185, -.10), g(.125 * q, .27, -.24), g(.10 * q, .33, -.34)], .027 * s, e, '#7a4a2a', '#fff0c0', 7, 6, .04)
            c.pipe([g(.052 * q, -.045, .285), g(.053 * q, -.085, .297), g(.050 * q, -.125, .285)], np.array([.015, .012, .001]) * s, rgb('#fff6e0'), e, 5, rough=.25)
            c.pipe([g(.035 * q, -.135, .245), g(.037 * q, -.085, .258)], np.array([.012, .001]) * s, rgb('#fff6e0'), j, 5, rough=.25)
            for z in (.13, .20):
                c.pipe([g(.070 * q, -.045, z), g(.070 * q, -.072, z + .004)], np.array([.011, .001]) * s, rgb('#fff6e0'), e, 4, rough=.25)
            c.pipe(curve([g(.040 * q, .010, .345), g(.10 * q, .035, .42), g(.17 * q, .0, .42), g(.22 * q, -.07, .36)], 7), np.array([.009, .008, .001]) * s, rgb('#ffd35a'), e, 4, rough=.4)
        c.pipe(curve([g(0, -.105, .12), g(0, -.100, .28), g(.01, -.115, .40), g(.045, -.090, .48)], 6), np.array([.016, .013, .010, .002]) * s, rgb('#e0405a'), j, 5, rough=.3)
        c.pipe([g(.008, -.114, .39), g(-.030, -.085, .47)], np.array([.010, .002]) * s, rgb('#e0405a'), j, 5, rough=.3)
    # Pines on its back.
    for (x, y, z), k_ in (((.52, .42, -.38), 1.), ((-.42, .42, -.52), 1.15), ((-.68, .38, -.02), .85), ((.12, .62, -.42), .9)):
        b = np.array([x, y, z])
        o = unit(np.array([x * .25, 1, (z + .16) * .25]))
        c.pipe([b - o * .06, b + o * .14 * k_], [.022 * k_, .016 * k_], rgb('#6b4028'), 'body', 6, rough=.9)
        for t, r in ((.10, .135), (.18, .110), (.26, .080)):
            lathe(c, b + o * t * k_, o, [(0, -.01), (r * k_, -.022), (r * .55 * k_, .040 * k_), (0, .105 * k_)], np.array([rgb('#174a30'), rgb('#2f7a40'), rgb('#4fa04a'), rgb('#8fd060')]), 'body', 9, wob=lambda a, i: 1 + .16 * np.cos(a * 9 / 2 * 2) * (i == 1), rough=.9)
    # The sword of the emperor, still in its tail: it shines through.
    b = tail[27]
    o = unit(np.array([.50, .62, -.42]))
    x1 = unit(np.cross(o, [0, 0, 1.]))
    blade(c, [b - o * .05, b + o * .16, b + o * .20], x1, .040, .014, '#bfe9ff', '#ffffff', 'end', tip=30, glow=.6)
    lathe(c, b + o * .20, o, [(0, -.016), (.070, -.016), (.070, .016), (0, .016)], rgb(GOLD_), 'end', 12, rough=.25, metal=.8)
    cord(c, [b + o * .21, b + o * .42], .026, '#f3ead2', 'end', 4, 14, '#3a5a9a', 8, 2)
    c.blob(b + o * .44, .036, rgb(GOLD_), 'end', 7, 10, rough=.25, metal=.8)
    c.save(out, rough=.38, fuzz=.06)


ALL = dict(orochi=orochi)
if __name__ == '__main__':
    run(ALL, __name__)

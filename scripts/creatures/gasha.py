"""
The lord of the field of bones, for a dungeon still to come: Gashadokuro, put together at night by the bones of all who were left unburied. It
comes out of the ground from the waist up.

    python scripts/creatures/gasha.py out/ [gasha] [fast]
"""
from dread import *
from bones import DARK, IVORY, OLD, old_bone, skull, teeth
from pit import fang

GOLD_ = '#e0a83a'


def gasha(out):
    c = Beast('bone-gasha', 'sitter', 1.0)
    h = c.head = np.array([0, 1.34, .36])
    s = 1.72
    c.skeleton(root=(0, 0, 0), body=(0, .10, -.05), head=(0, 1.08, .06), eyes=h, tail=(0, .74, .08), frontL=(.50, 1.02, -.02), frontLb=(.92, .66, .02))
    joint(c, 'jaw', 'head', h + [0, -.10, -.02])
    joint(c, 'handL', 'frontLb', (.88, .24, .50))
    joint(c, 'gripL', 'handL', (.86, .20, .74))
    gap = .085
    skull(c, h, s, 'head', 'jaw', open_=gap)
    # Spine: every bone of it has a thorn.
    for i in range(12):
        t = i / 11
        y, z = .02 + 1.06 * t, -.10 - .17 * np.sin(t * np.pi * .85)
        c.ball((0, y, z), (.075, .050, .072), 'body', .02, 'bone')
        c.cone((0, y, z - .04), (0, y + .035, z - .185), .034, .008, 'body', .02, 'bone')
        c.cone((.03, y, z - .02), (.125, y + .012, z - .05), .026, .012, 'body', .018, 'bone', mirror=True)
    c.chain([(0, 1.08, -.14), (0, 1.18, .0), (0, 1.24, .12)], [.072, .070, .070], ['body', 'head', 'head'], .02, 'bone')
    # A cage of ribs you could stand in.
    for i in range(7):
        y = 1.00 - i * .108
        w = (.30, .375, .41, .415, .395, .35, .28)[i]
        zf = .34 + .035 * np.sin(i / 6 * np.pi)
        q = [(.03, y, -.235), (w * .62, y + .035, -.245), (w, y - .015, -.07), (w * .97, y - .075, .13), (w * .58, y - .100, zf - .05), (.045, y - .075 - .012 * i, zf)]
        if i > 4:
            q = q[:5 if i == 5 else 4]
        p = curve(q, 11)
        c.chain(p, np.interp(np.linspace(0, 1, 11), [0, .5, 1], [.034, .040, .030]), ['body'], .012, 'bone', mirror=True)
    c.chain([(0, .97, .315), (0, .75, .36), (0, .50, .335), (0, .42, .31)], [.050, .054, .040, .018], ['body'], .018, 'bone')
    c.chain([(.02, 1.035, .28), (.24, 1.09, .20), (.50, 1.04, .0)], [.040, .036, .044], ['body', 'body', 'frontL'], .02, 'bone', mirror=True)
    c.ball((.315, .90, -.265), (.165, .185, .036), 'body', .03, 'bone', turn=(0, -18, 12), mirror=True)
    # Arms that end on the ground.
    def long(a, b, r, bone, knob=1.7):
        a, b = np.array(a, float), np.array(b, float)
        c.chain([a, a + (b - a) * .16, a + (b - a) * .84, b], [r * knob, r, r, r * knob * .95], [bone], .025, 'bone', mirror=True)
    c.ball((.525, 1.02, -.02), (.095, .095, .090), 'frontL', .02, 'bone', mirror=True)
    long((.54, 1.01, -.02), (.92, .68, .0), .054, 'frontL')
    long((.935, .655, .03), (.90, .27, .475), .044, 'frontLb')
    long((.880, .625, .075), (.835, .265, .47), .032, 'frontLb')
    c.cone((.93, .69, -.02), (.955, .73, -.11), .040, .020, 'frontLb', .02, 'bone', mirror=True)
    # Hands: every little bone.
    for dx, dz in ((-.055, 0), (0, .01), (.055, 0), (-.03, .05), (.03, .05)):
        c.ball((.875 + dx, .225, .53 + dz), (.040, .036, .036), 'handL', .012, 'bone', mirror=True)
    for i in range(4):
        x = (i - 1.5) * .080
        a, b = np.array([.875 + x * .75, .215, .60]), np.array([.870 + x * 1.35, .190, .765])
        k1, k2 = np.array([.868 + x * 1.75, .215, .91 - abs(i - 1.4) * .02]), np.array([.866 + x * 1.95, .125, 1.035 - abs(i - 1.4) * .035])
        c.chain([a, (a + b) / 2, b], [.034, .025, .036], ['handL'], .012, 'bone', mirror=True)
        c.chain([b, (b + k1) / 2, k1], [.034, .023, .031], ['gripL'], .010, 'bone', mirror=True)
        c.chain([k1, (k1 + k2) / 2, k2], [.030, .021, .026], ['gripL'], .010, 'bone', mirror=True)
        c.cone(k2, k2 + [0, -.095, .045], .025, .004, 'gripL', .010, 'nail', mirror=True)
    a, b, e = np.array([.795, .215, .545]), np.array([.700, .185, .640]), np.array([.655, .135, .760])
    c.chain([a, b], [.036, .034], ['handL'], .012, 'bone', mirror=True)
    c.chain([b, e], [.031, .027], ['gripL'], .010, 'bone', mirror=True)
    c.cone(e, e + [-.01, -.10, .055], .026, .004, 'gripL', .010, 'nail', mirror=True)
    # The ground it breaks.
    rng = np.random.default_rng(3)
    c.ball((0, -.05, -.02), (.52, .15, .47), 'root', .05, 'earth')
    c.ball((.20, -.02, .22), (.26, .12, .22), 'root', .08, 'earth')
    c.ball((-.24, -.02, -.20), (.28, .13, .24), 'root', .08, 'earth')
    # Slabs lifted by what came up between them: big and small, never in a row.
    for i in range(15):
        a = i * 2.399 + .3 * rng.random()
        big = .6 + .8 * rng.random() ** 1.5
        r = .40 + .22 * rng.random()
        d = np.array([np.sin(a), 0, np.cos(a) * .9])
        o = unit(d + [0, .55 + .7 * rng.random(), 0])
        b = d * r
        c.cone(b + DOWN * .06, b + o * .19 * big, .085 * big, .028 * big, 'root', .014, 'earth', squash=(unit(np.cross(o, d) + rng.normal(size=3) * .35 + d * .5), .55))
        if i % 3 == 0:
            c.ball(d * (r + .15) + [.05 * np.sin(i * 5), -.01, .04], np.array([.055, .038, .048]) * big, 'root', .01, 'earth', turn=(0, 60 * i, 20))

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = P.T
        n = noise(P, 3.2) * .6 + noise(P, 9) * .4
        col = old_bone(c, P * .55, N, F, k)
        col = mix(col, rgb('#8b6fae'), smooth(.1, -.9, N[:, 1]) * .28)
        col = mix(col, rgb('#8f6a3a'), smooth(.50, .10, y) * smooth(.35, .65, n) * .55)
        hole = smooth(.030, -.004, c.near(P, 'hole'))
        col = mix(col, rgb('#150a22'), hole * .95)
        # Seen from inside the bones are dark, and lit by the fire that is there.
        mid = np.stack([x * 0, y, x * 0 + .05], 1)
        ins = smooth(.05, -.5, (N * unit(P - mid)).sum(1)) * (y > .1) * (y < 1.05) * (np.abs(x) < .43) * (z < .40)
        col = mix(col, rgb('#2b7f8f'), ins * .55)
        moss = smooth(.57, .70, noise(P + 2, 5)) * smooth(.45, .95, N[:, 1])
        col = mix(col, rgb('#5f8a45'), moss * .55 * (y < 1.5))
        crack = np.zeros(len(P))
        for pts, r in (([(.05, .235, .06), (.09, .19, .13), (.06, .14, .18), (.11, .10, .20), (.10, .065, .215)], .011), ([(.09, .19, .13), (.15, .17, .10), (.18, .12, .10)], .007), ([(-.10, .20, .11), (-.13, .15, .13), (-.115, .10, .17)], .008)):
            crack = np.maximum(crack, stroke(P, [h + np.array(q) * s for q in pts], r * s, .008, both=False))
        col = mix(col, rgb('#241226'), crack)
        # A sign painted on the brow by who tried to stop it.
        q = (P - h) / s
        f = (q[:, 2] > .08) * (q[:, 1] > .08)
        sign = np.maximum.reduce([stroke(q * [1, 1, 0], [np.array([*a, 0]), np.array([*b, 0])], .012, .005, both=False) for a, b in (((-.055, .205), (.055, .205)), ((0, .235), (0, .115)), ((-.04, .165), (.04, .165)), ((-.06, .118), (.06, .118)))])
        col = mix(col, rgb('#c21f2c'), sign * f * .85)
        nail = k.on('nail', soft=.012, rough=0)
        col = mix(col, rgb('#4a2c22'), nail * .85)
        e = smooth(.018, -.002, k.near('earth') - k.near('bone', 'nail') * .8)
        soil = mix(np.tile(rgb('#5a4038'), (len(P), 1)), rgb('#2a1c24'), smooth(.4, .7, noise(P, 8)))
        soil = mix(soil, rgb('#96785a'), smooth(.55, .8, noise(P + 3, 16)) * .6)
        soil = mix(soil, rgb('#5d8a3a'), smooth(.52, .66, noise(P + 7, 4)) * smooth(.5, .9, N[:, 1]) * .85)
        col = mix(col, soil, e)
        c.memo_tones = np.zeros(len(P)), np.clip(ins * .30 * (1 - e), 0, 1)
        return col

    def relief(c, P, N, F):
        e = smooth(.02, 0, c.near(P, 'earth'))
        return (noise(P, 20) - .5) * (.012 + .03 * e) + (noise(P, 55) - .5) * .005 - cracks(P * .55, 9, .022, 5.) * .006
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=10200, voxel=.0165, sigma=.03)
    teeth(c, h, s, 'head', 'jaw', gap, 9, gap=((1, 6), (-1, 1), (-1, 5)))
    # Fires: two in the eyes, one where the heart was.
    def fire(at, r, bone, seed=0):
        for j in range(6):
            turn = lambda k, wide, up: np.asarray(at) + [np.sin(j * 1.9 + seed + k) * r * wide, r * up, np.cos(j * 1.9 + seed + k) * r * wide]
            c.fire([turn(0, .35, -.3), turn(0, .75, .7), turn(.8, .55, 1.7 + .35 * (j % 2)), turn(1.2, .75, 2.6 + .6 * (j % 3))],
                   [r * .42, r * .62, r * .42, .002], ('#c8fff4', '#36d6dc', '#1a7fd0'), bone, 8)
    for e in (1, -1):
        o = h + np.array([.090 * e, -.002, .165]) * s
        c.blob(o, (.072, .076, .050), rgb('#25c0d6'), 'head', 9, 12, glow=.9)
        c.blob(o + [0, 0, .040], (.032, .038, .024), rgb('#f0ffff'), 'head', 7, 9, glow=1.)
        for dx, l, r_ in ((.0, 1.15, .072), (.040, .80, .050), (-.038, .68, .044)):
            c.fire([o + [dx, .0, .020], o + [dx * 1.3 + .035 * e, .15 * l, .062], o + [dx + .095 * e, .27 * l, .0], o + [dx + .085 * e, .44 * l, -.07]],
                   [r_ * .8, r_ * 1.1, r_ * .7, .003], ('#c8fff4', '#36d6dc', '#1a7fd0'), 'head', 8)
    heart = np.array([0, .66, .06])
    c.blob(heart, (.115, .125, .105), rgb('#1fb6cc'), 'tail', 10, 14, glow=.85)
    c.blob(heart + [0, -.01, .05], (.058, .066, .060), rgb('#eaffff'), 'tail', 8, 10, glow=1.)
    fire(heart + [0, .03, 0], .115, 'tail')
    # Hair that is still there, and the cord that held it.
    for i in range(17):
        a = np.pi + (i - 8) * .165
        d = np.array([np.sin(a), 0, np.cos(a)])
        b = h + (np.array([0, .175, -.05]) + d * [.15, 0, .16]) * s
        l, w = .52 + .24 * np.sin(i * 2.7), .035 * np.sin(i * 4.1)
        c.pipe(curve([b, b + d * .13 + [0, .02, 0], b + d * (.21 + .02 * (i % 3)) + DOWN * l * .45 + [w, 0, 0], b + d * .20 + DOWN * l * .8 - [w, 0, 0], b + d * .15 + DOWN * l + [w * 2, 0, 0]], 13),
               [.020, .030, .026, .015, .001], rgb('#2a1f30') * (1 + .45 * (i % 3) / 2), 'head', 6, rough=.5)
    top = h + np.array([0, .245, -.06]) * s
    cord(c, [top + [0, -.02, 0], top + [0, .06, -.02]], [.062, .050], '#c8303a', 'head', 1.5, 8, '#6a1020')
    for i in range(13):
        a, l = i * 2.4, .85 + .3 * ((i * 5) % 7) / 7
        x_, z_ = np.sin(a), np.cos(a)
        c.pipe(curve([top + [0, .04, -.02], top + [x_ * .045, .17 * l, z_ * .045 - .03], top + [x_ * .13, .225 * l, z_ * .12 - .07], top + [x_ * .20, .15 * l, z_ * .19 - .11], top + [x_ * .235, .04, z_ * .22 - .13]], 12),
               [.020, .028, .024, .014, .001], rgb('#2a1f30') * (1 + .45 * (i % 3) / 2), 'head', 6, rough=.5)
    # Broken irons on its wrists.
    for e in (1, -1):
        w = np.array([.880 * e, .335, .405])
        ax = unit(np.array([-.05 * e, -.62, .72]))
        x1 = unit(np.cross(ax, [0, 1, 0])); x2 = np.cross(ax, x1)
        prof = [(.112, -.055), (.128, -.055), (.128, .055), (.112, .055), (.112, -.055)]
        lathe(c, w, ax, prof, np.array([rgb('#4d4650'), rgb('#6d6470'), rgb('#6d6470'), rgb('#4d4650'), rgb('#4d4650')]), 'frontLb' if e > 0 else 'frontRb', 18, rough=.38, metal=.55)
        for j in range(8):
            d = x1 * np.cos(j * .785) + x2 * np.sin(j * .785)
            c.blob(w + d * .130, .015, rgb('#a49aa6'), 'frontLb' if e > 0 else 'frontRb', 5, 6, rough=.35, metal=.6)
        b = w + x1 * .13 * -e
        chainlinks(c, [b, b + [-.06 * e, -.10, -.05], b + [-.09 * e, -.23, -.12], b + [-.02 * e, -.285, -.24]], .046, .015, rgb('#6d6470'), 'frontLb' if e > 0 else 'frontRb', 6)
    # Flags and arrows of an army that is part of it now.
    def flag(b, d, long, color, wide=.23, high=.52, bone='body', seed=0):
        d = unit(np.array(d, float))
        b = np.array(b, float)
        t = b + d * long
        c.pipe([b, (b + t) / 2, t], [.018, .017, .013], rgb('#3a221c'), bone, 7, rough=.5)
        c.blob(t, .026, rgb(GOLD_), bone, 6, 8, rough=.3, metal=.7)
        sd = unit(np.cross(d, [0, 0, 1.]))
        o = np.cross(sd, d)
        rows = []
        for v in np.linspace(0, 1, 10):
            tear = 1 - .45 * smooth(.45, 1, v) * (.5 + .5 * np.sin(v * 21 + seed))
            rows.append([t - d * (.03 + high * v) + sd * wide * u * (tear if u > .5 else 1) + o * .035 * np.sin(u * 4 + v * 6 + seed) for u in np.linspace(0, 1, 6)])
        A, TA = grid(np.array(rows)); B, TB = grid(np.array(rows) - o * .009)
        V = np.concatenate([A, B]); T = np.concatenate([facing(A, TA, lambda m: m * 0 + o), facing(B, TB, lambda m: m * 0 - o) + len(A)])
        c.plain(V, T, mix(np.tile(rgb(color), (len(V), 1)), rgb('#1c1018'), smooth(.35, 1, np.tile(np.repeat(np.linspace(0, 1, 10), 6), 2)) * .8), bone, rough=.92)
        c.pipe([t - d * .025, t - d * .025 + sd * (wide + .01)], .009, rgb('#3a221c'), bone, 5, rough=.5)
    flag((.24, .86, -.24), (.38, .92, -.34), .98, '#b8262e', seed=1)
    flag((-.30, .72, -.22), (-.50, .80, -.42), .86, '#2f4f8f', .20, .44, seed=4)
    def arrow(b, d, bone, long=.40):
        b, d = np.array(b, float), unit(np.array(d, float))
        c.pipe([b, b + d * long], .010, rgb('#c9a56a'), bone, 5, rough=.7)
        for i in range(3):
            o = unit(np.cross(d, [np.cos(i * 2.09), np.sin(i * 2.09), .2]))
            c.leaf(b + d * long * .66 + o * .004, b + d * long + o * .012, .036, np.cross(d, o), rgb('#f4f0e2'), bone, 4, thick=.003, fold=0, edge='#c23a3a', across=(-1, 0, 1), rough=.9)
    arrow(h + np.array([.155, .155, .02]) * s, (.55, .75, .15), 'head')
    arrow(h + np.array([-.165, .11, .06]) * s, (-.80, .45, .40), 'head', .36)
    arrow((.50, 1.05, .02), (.35, .72, .60), 'frontL', .36)
    arrow((-.36, .84, .10), (-.62, .30, .72), 'body', .38)
    # Little skulls in the earth.
    def small(at, k, face_):
        at, f = np.asarray(at, float), unit(np.asarray(face_, float))
        r = unit(np.cross([0, 1, 0], f)); u = np.cross(f, r)
        M = np.stack([r, u, f], 1)
        g = lambda *q: at + M @ (np.array(q) * k)
        c.blob(g(0, .02, 0), np.array([.10, .10, .115]) * k, rgb(IVORY), 'root', 8, 11, turn=M, rough=.6)
        c.blob(g(0, -.065, .055), np.array([.062, .050, .055]) * k, rgb('#dcc9a0'), 'root', 6, 8, turn=M, rough=.6)
        for e in (1, -1):
            c.blob(g(.040 * e, .005, .095), np.array([.030, .030, .020]) * k, rgb('#1c1018'), 'root', 6, 7, turn=M, rough=.8)
    small((.40, .14, .46), .95, (.4, .3, .9))
    small((-.50, .12, .34), .85, (-.6, .2, .7))
    small((.06, .11, .60), .80, (-.2, .25, 1))
    small((-.18, .10, .56), .72, (-.5, .1, .8))
    small((.58, .10, -.20), .85, (1, .2, -.1))
    c.save(out, rough=.60, fuzz=0.)


ALL = dict(gasha=gasha)
if __name__ == '__main__':
    run(ALL, __name__)

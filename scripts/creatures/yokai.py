"""
The big yokai of the week, floating over the island, and the ghost of the island games.

    python scripts/creatures/yokai.py out/ [name ...] [fast]        then        node scripts/creatures/pack.mjs out/*.glb
"""
import sys

from beast import *
import folk
import sky
from folk import HEAD, Round, upright
from paws import Pointed, along_tail, blossom, blush, flame, jewel, lips, nose, smooth, tail_part, tail_shape
from sky import cloud, fin, plume, wing

NONE = type('NoEars', (), dict(at=np.array([.3, .3, 0]), __call__=lambda self, c, head: None))()


def ring_of(c, center, r, n, make):
    for i in range(n):
        a = i / n * 2 * np.pi
        make(np.asarray(center) + [np.sin(a) * r, 0, np.cos(a) * r], a, i)


def bakeneko():
    """An old cat that learned to stand up and dance, with a towel on its head."""
    a = ([(0, .24, -.24), (.08, .22, -.50), (.26, .34, -.74), (.42, .62, -.84), (.44, .92, -.74), (.40, 1.10, -.62)], [.085, .095, .10, .105, .10, .04], 8)
    b = np.array(a[0]) * [-1, 1, 1] + [0, .04, -.03]
    c = upright('yokai-bakeneko', 'sitter', glum=True, ears=Pointed(.27, (.44, .60), .170), tail=a, size=1.72, muzzle=(.895, .42, .13), belly=.35, cheeks=3, fluff=1.15,
                arms=((.245, .66, .05), (.46, .60, .16), (.60, .80, .27)), more_bones=dict(tail2=b[0], tip2=b[2], end2=b[4]))
    c.tails.append(tail_shape(c, 'b', b, a[1], tuple(f'{x}2' for x in ('tail', 'tip', 'end')), 8, 1.4))
    h = c.head

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        col = np.tile(rgb('#7a58ad'), (len(P), 1))
        col = mix(col, rgb('#4a3078'), smooth(.1, 1, N[:, 1] + k.wob) * .55)
        band = smooth(.15, .7, np.sin((k.y + k.wob * .5 + np.abs(P[:, 0]) * .3) * 26)) * smooth(.15, -.35, N[:, 2])
        col = mix(col, rgb('#3a2362'), band * (k.on('body', 'arm', soft=.05)) * .85)
        t = tail_part(c, P) * k.on('tail', soft=.05) * (P[:, 2] < -.2)
        col = mix(col, rgb('#3a2362'), smooth(.1, .7, np.sin(t * 30 + k.wob * 5)) * (t > .02) * .85)
        col = mix(col, rgb('#ff9a4a'), smooth(.80, .95, t + k.wob))
        belly = smooth(1.1, .92, np.sqrt((k.x / .22) ** 2 + ((k.y - .40) / .30) ** 2) + k.wob * 1.2) * (N[:, 2] > .05) * k.on('body', soft=.05)
        col = mix(col, rgb('#e9d8f2'), np.clip(belly + k.on('ruff', soft=.04) * smooth(.3, .12, k.x), 0, 1))
        col = mix(col, rgb('#e9d8f2'), np.clip(k.on('muzzle', 'jaw', soft=.04) + k.on('hand', 'foot', soft=.03) * .9, 0, 1))
        for x, w in ((0, .022), (.075, .018), (.14, .015)):
            col = mix(col, rgb('#3a2362'), stroke(P * [1, 1, 0], [(x, h[1] + .15, 0), (x * 1.15, h[1] + .25, 0), (x, h[1] + .34, 0)], w) * (P[:, 2] > h[2]) * k.on('head', soft=.05))
        col = mix(col, rgb('#f08aa8'), k.on('inner', soft=.02, rough=.05) * (N[:, 2] > .05) * smooth(-.005, .012, k.near('tuft')))
        s = smooth(.88, .98, t)
        c.memo_tones = np.zeros(len(P)), s
        return k.grain(lips(k, blush(k, col, c), c))
    c.dress(paint, fur_relief(short=('muzzle', 'foot', 'hand', 'jaw')), lambda c, P, N, F: c.memo_tones, clump=fur_clump(.024, bare=('muzzle', 'foot', 'hand', 'jaw')))
    c.eye((.48, .03, .87), .108, .118, '#ffd23c', '#7a58ad', slit=.85, roll=12)
    nose(c, '#f08aa8', .044)
    c.whiskers((.10, h[1] - .15, h[2] + .34), long=.42)
    n = c.nose
    c.pipe([n + [.055, -.095, -.02], n + [.058, -.15, -.012]], [.017, .002], rgb('#fffaf0'), 'head', 6, rough=.3, mirror=True)
    # The towel of the dancers, folded on the head.
    for up, half, bone in ((.030, .185, 0), (.066, .165, 1)):
        u = np.linspace(-1, 1, 15)
        X, Z = np.meshgrid(u, u)
        d = np.stack([X.ravel() * half * 1.15, np.full(225, .42), Z.ravel() * half - .02], 1)
        out = c.on_body(np.tile(h, (225, 1)), unit(d), up, .9, ('ear', 'inner', 'tuft', 'cheek'))
        side = np.maximum(np.abs(X), np.abs(Z)).ravel()
        out = out - unit(d) * (smooth(.82, 1.0, side) * .034)[:, None]
        V, T = grid(out.reshape(15, 15, 3))
        col = np.tile(rgb('#fbf6ea'), (225, 1))
        col = mix(col, rgb('#2f6fc0'), ((np.abs(np.abs(X.ravel()) - .60) < .09) | (np.abs(np.abs(X.ravel()) - .36) < .04)).astype(float))
        c.plain(V, facing(V, T, lambda m: m - h), col, 'head', rough=.95)
    c.collar((0, .745, .02), (0, 1, .16), 'body', '#d2323c', radius=.050, bell=True, outside=('ruff', 'cheek', 'arm'))
    for i, p in enumerate(((.78, 1.15, .1), (-.80, .95, .15), (.0, 1.86, -.2))):
        flame(c, np.array(p), .062, 'root' if i < 2 else 'head', '#ff8a3c', '#ffe9b0')
    flame(c, c.tails[0][-1] + [.02, .14, .06], .080, 'end', '#ff8a3c', '#fff0c0')
    flame(c, c.tails[1][-1] + [-.02, .14, .06], .080, 'end2', '#ff8a3c', '#fff0c0')
    c.save(OUT)


def kappa():
    c = upright('yokai-kappa', 'sitter', glum=True, ears=NONE, tail=([(0, .20, -.30), (0, .16, -.42), (0, .15, -.52)], [.08, .05, .01], 0), size=1.62, skull=(.43, .355, .37), muzzle=(.90, .54, .17), belly=.34, cheeks=0, feet=1.25, ruff=False,
                arms=((.255, .64, .07), (.36, .47, .20), (.30, .40, .36)))
    h = c.head
    # The shell: a dome with plates, a rim, and the plastron in front.
    c.ball((0, .47, -.16), (.40, .43, .30), 'body', .05, 'shell', turn=(8, 0, 0))
    c.ball((0, .46, -.08), (.44, .47, .11), 'body', .03, 'rim', turn=(8, 0, 0))
    c.ball((0, .42, .10), (.26, .30, .245), 'body', .03, 'plate')
    for y in (.27, .42, .57):
        a = np.linspace(-1.1, 1.1, 7)
        p = np.stack([np.sin(a) * .29, a * 0 + y, np.cos(a) * .345 + .01], 1)
        for q, w in zip(p, p[1:]):
            c.cone(q, w, .010, .010, 'body', .014, op=CUT)
    c.cone((0, .16, .33), (0, .70, .34), .010, .010, 'body', .014, op=CUT)
    # Webbed hands and feet.
    for x in (-.05, 0, .05):
        c.cone((.30 + x * .8, .40, .38), (.30 + x * 1.7, .36, .48), .036, .022, 'frontL', .035, 'hand', mirror=True)
        c.cone((.19 + x, .05, .30), (.21 + x * 2.1, .035, .47), .045, .022, 'backL', .045, 'foot', mirror=True)
    # Hair around the dish.
    for i in range(18):
        a = i / 18 * 2 * np.pi
        d = np.array([np.sin(a), 0, np.cos(a)])
        s = h + d * .20 + [0, .30, -.02]
        c.cone(s, h + d * (.41 + .03 * (i % 2)) + [0, .10 - .05 * (i % 2) + .05 * (d[2] > .5), -.02], .058, .008, 'head', .035, 'hair')
    c.ball(h + [0, .355, -.02], (.20, .075, .20), 'head', .02, 'cup')
    c.ball(h + [0, .425, -.02], (.150, .07, .150), 'head', .015, 'bowl', op=CUT)

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        col = np.tile(rgb('#6fc48a'), (len(P), 1))
        col = mix(col, rgb('#3a8f6a'), smooth(0, 1, N[:, 1] + (noise(P, 4) - .5)) * .5)
        spots = smooth(.70, .76, noise(P + 4, 9)) * .6
        col = mix(col, rgb('#3a8f6a'), spots)
        col = mix(col, rgb('#d9efc0'), k.on('plate', soft=.02, rough=.1) * (N[:, 2] > .1) * k.on('body', soft=.05))
        shell = k.on('shell', soft=.02, rough=.05) * (P[:, 2] < -.06)
        # Plates: cells of a net on the dome, with rings.
        g = np.array([(0, .47), (0, .76), (0, .18), (.24, .62), (-.24, .62), (.24, .32), (-.24, .32), (.40, .47), (-.40, .47), (.2, .86), (-.2, .86), (.2, .08), (-.2, .08)])
        d = np.sort(np.linalg.norm(P[:, None, :2] - g[None], axis=2), 1)
        edge = smooth(.022, .010, (d[:, 1] - d[:, 0]))
        rings = smooth(.3, .9, np.sin(d[:, 0] * 90)) * .25
        sc = mix(np.tile(rgb('#8a5f34'), (len(P), 1)), rgb('#c99a58'), smooth(.14, .02, d[:, 0]) * .8 + rings * .5)
        sc = mix(sc, rgb('#4a2f1c'), edge)
        col = mix(col, sc, shell)
        col = mix(col, rgb('#e3c27a'), k.on('rim', soft=.014, rough=.05) * (1 - k.on('shell', soft=.014, rough=.05)))
        col = mix(col, rgb('#f7b84a'), k.on('muzzle', 'jaw', soft=.022, rough=.05))
        col = mix(col, rgb('#2c3a34'), k.on('hair', soft=.02))
        col = mix(col, rgb('#f2e6c8'), k.on('cup', soft=.012, rough=0) * (k.y > h[1] + .33))
        col = mix(col, rgb('#a8e0a0'), k.on('hand', 'foot', soft=.03) * .6)
        c.memo_tones = np.zeros(len(P)), np.zeros(len(P))
        return k.grain(lips(k, blush(k, col, c, much=.6), c, '#8a4a1c'), .5)

    def relief(c, P, N, F):
        g = np.array([(0, .47), (0, .76), (0, .18), (.24, .62), (-.24, .62), (.24, .32), (-.24, .32), (.40, .47), (-.40, .47), (.2, .86), (-.2, .86), (.2, .08), (-.2, .08)])
        d = np.sort(np.linalg.norm(P[:, None, :2] - g[None], axis=2), 1)
        on = smooth(.02, 0, c.near(P, 'shell')) * (P[:, 2] < -.06)
        hair = smooth(.02, 0, c.near(P, 'hair'))
        return on * smooth(.0, .035, d[:, 1] - d[:, 0]) * .022 + hair * (strands(P, F, .016, .2) - .5) * .012 + (noise(P, 26) - .5) * .004
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones)
    c.eye((.46, .05, .88), .100, .112, '#e8a32e', '#6fc48a', slit=.0, roll=4)
    c.blob(c.nose + [.05, .03, -.05], (.016, .012, .012), rgb('#8a4a1c'), 'head', 5, 8, mirror=True)
    # The water that gives it strength, and what it loves.
    w = h + [0, .395, -.02]
    c.blob(w, (.148, .016, .148), rgb('#7fdcf2'), 'head', 7, 18, rough=.08, glow=.25)
    c.blob(w + [.05, .014, .05], (.03, .006, .02), rgb('#ffffff'), 'head', 5, 8, glow=.7)
    p = np.array([(.34, .28, .42), (.32, .42, .47), (.27, .58, .47), (.20, .72, .43)])
    q = curve(p, 11)
    V, T = tube(q, np.array([.012, .052, .064, .068, .068, .068, .068, .066, .062, .048, .010]), 12)
    n = noise(V, 40)
    c.plain(V, facing(V, T, lambda m: m - q[np.argmin(np.linalg.norm(m[:, None] - q[None], axis=2), 1)]), mix(np.tile(rgb('#3f9a3a'), (len(V), 1)), rgb('#b5e07a'), smooth(.5, .8, n)[:, None][:, 0]), 'frontL', rough=.4)
    blossom(c, q[-1] + [0, .02, .0], .055, (0, 1, .3), 'frontL', color='#ffd84a', heart='#ff9a3c')
    # Drops and a cloud of the river it lives in.
    for x, y, z, r in ((.62, 1.0, .2, .05), (-.60, .8, .25, .038), (.52, 1.35, .0, .034), (-.5, 1.42, -.05, .045)):
        sky.bubble(c, (x, y, z), r, 'root')
    for at, s in (((.30, .0, .10), 1.7), ((-.32, .02, .0), 1.6), ((0, .0, -.30), 1.8), ((0, -.02, .34), 1.3)):
        cloud(c, at, s, 'root', '#f4fdff', '#8fd3ea')
    c.save(OUT, rough=.5, fuzz=.35)


def tengu():
    c = upright('yokai-tengu', 'dragon', glum=True, ears=NONE, tail=([(0, .34, -.16), (0, .33, -.20), (0, .32, -.24)], [.04, .03, .01], 0), size=1.62, skull=(.40, .36, .355), muzzle=(.875, .40, .15), belly=.33, cheeks=0, feet=1.0, ruff=False,
                arms=((.255, .64, .07), (.38, .55, .22), (.33, .60, .38)), more_bones=dict(wingL=(.16, .70, -.20), wingLb=(.62, .88, -.15)))
    h = c.head
    # A robe with wide sleeves and skirt, collar, white brows, moustache, beard and mane.
    c.cone((0, .52, 0), (0, .27, .0), .30, .35, 'body', .06, 'robe')
    c.cone((0, .27, 0), (0, .22, 0), .37, .385, 'body', .03, 'robe')
    c.ball((0, -.20, 0), (.60, .36, .60), 'body', .02, 'under', op=CUT)
    c.cone((.155, .32, .04), (.17, .06, .10), .10, .085, 'backL', .03, 'foot', mirror=True)
    c.ball((.175, .055, .16), (.105, .065, .17), 'backL', .03, 'foot', mirror=True)
    c.cone((.28, .62, .10), (.37, .50, .24), .12, .165, 'frontL', .05, 'sleeve', mirror=True)
    c.ball((.40, .43, .22), (.10, .13, .10), 'frontL', .05, 'sleeve', mirror=True)
    for a, b, r in (((.10, .16, .30), (.36, .30, .22), .060), ((.12, .13, .31), (.42, .20, .16), .052)):
        c.cone(h + a, h + b, r, .006, 'head', .03, 'brow', mirror=True)
    for a, b, r in (((.05, -.17, .36), (.36, -.27, .24), .055), ((.04, -.19, .35), (.26, -.40, .28), .050)):
        c.cone(h + a, h + b, r, .006, 'head', .03, 'beard', mirror=True)
    for x, y, r in ((0, -.72, .13), (.10, -.60, .11), (-.10, -.60, .11), (.19, -.46, .09), (-.19, -.46, .09)):
        c.cone(h + [x * .8, -.26, .20], h + [x * 1.3, y, .26], r, .008, 'head', .045, 'beard')
    for i in range(15):
        a = 1.05 + i / 14 * (2 * np.pi - 2.1)
        d = np.array([np.sin(a), 0, np.cos(a)])
        s = h + d * .28 + [0, .10, -.04]
        c.cone(s, h + d * (.52 + .05 * (i % 2)) + [0, -.26 - .10 * (i % 3), -.08], .11, .008, 'head', .05, 'mane')
        c.cone(h + d * .18 + [0, .28, -.03], h + d * .47 + [0, .02 + .06 * (i % 2), -.06], .10, .010, 'head', .05, 'mane')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        col = np.tile(rgb('#d2352c'), (len(P), 1))
        col = mix(col, rgb('#8f1a1c'), smooth(-.1, -.9, N[:, 1]) * .5)
        robe = np.maximum(smooth(.055, .035, k.near('robe', 'sleeve')), k.on('body', soft=.03, rough=.05) * (k.y < h[1] - .27))
        robe = robe * (1 - k.on('hand', soft=.012, rough=0)) * (1 - k.on('foot', soft=.012, rough=0))
        cloth = np.tile(rgb('#fbf3e0'), (len(P), 1))
        fold = strands(P, F * 0 + [0, -1, 0], .05, .5)
        cloth = cloth * (1 - .16 * smooth(.45, .8, fold))[:, None]
        cloth = mix(cloth, rgb('#c8902e'), smooth(.250, .240, k.y) * smooth(.190, .200, k.y))
        cloth = mix(cloth, rgb('#3a2a5e'), smooth(.42, .40, k.y) * smooth(.345, .355, k.y) * k.on('robe', 'body', soft=.05))
        v = np.abs(k.x - (.62 - k.y) * .0 - (k.y - .42) * .42)
        cloth = mix(cloth, rgb('#c23a34'), smooth(.034, .026, v) * (k.y > .42) * (N[:, 2] > .1) * (1 - k.on('sleeve', soft=.02)))
        col = mix(col, cloth, robe)
        white = np.maximum(k.on('brow', 'beard', soft=.016, rough=.15), smooth(.075, .055, k.near('mane')))
        back = (P[:, 2] < h[2] + .12) & (k.y > h[1] - .1) & (np.abs(P[:, 0]) + (h[2] - P[:, 2]) > .22)
        white = np.maximum(white, back * (1 - k.on('robe', 'sleeve', 'arm', 'hand', soft=.01, rough=0)))
        col = mix(col, mix(np.tile(rgb('#fffaf0'), (len(P), 1)), rgb('#c9c2d8'), smooth(.1, -.8, N[:, 1])[:, None][:, 0] * .6), white)
        d = ((k.x - .24) / .07) ** 2 + ((k.y - h[1] + .10) / .045) ** 2
        col = mix(col, rgb('#ff7a5a'), np.exp(-d) * .6 * (P[:, 2] > h[2]) * (1 - white))
        c.memo_tones = np.zeros(len(P)), np.zeros(len(P))
        return k.grain(col, .8)

    def relief(c, P, N, F):
        on = smooth(.02, 0, c.near(P, 'brow', 'beard', 'mane'))
        return on * ((strands(P, F, .018, .25) - .5) * .014 + (strands(P, F, .05, .35) - .5) * .018)
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, clump=lambda c, V, N: (strands(V, c.flow(V, N), .06, .3) - .5) * .02 * smooth(.03, 0, c.near(V, 'beard', 'mane')))
    c.eye((.42, .03, .90), .088, .092, '#ffd23c', '#d2352c', slit=.0, roll=10)
    n = h + np.array([0, -.03, .34])
    p = curve([n, n + [0, .015, .20], n + [0, .055, .44], n + [0, .09, .56]], 12)
    V, T = tube(p, np.array([.10, .092, .080, .072, .066, .062, .060, .060, .062, .062, .050, .012]), 14)
    c.plain(V, facing(V, T, lambda m: m - p[np.argmin(np.linalg.norm(m[:, None] - p[None], axis=2), 1)]), mix(np.tile(rgb('#d2352c'), (len(V), 1)), rgb('#ff6a4a'), smooth(p[4][2], p[-1][2], V[:, 2])), 'head', rough=.4)
    # The little black hat with its cord, the balls on the chest, wooden sandals with one tooth.
    hat = h + [0, .345, .13]
    V, T = tube(np.array([hat, hat + [0, .02, .0], hat + [0, .15, -.02], hat + [0, .175, -.02]]), np.array([.125, .13, .092, .06]), 8)
    c.plain(V, facing(V, T, lambda q: q - hat - [0, .08, 0]), rgb('#201d2a'), 'head', rough=.25)
    c.blob(hat + [0, .085, .115], (.035, .035, .015), GOLD, 'head', 6, 10, metal=.8, rough=.25)
    for y in (.66, .54):
        f = c.on_body(np.array([[.0, y, 0.]]), np.array([unit([.42, 0, 1.])]), .035, .8, ('hand', 'sleeve', 'arm', 'beard'))[0]
        V, T = sphere(f, .068, 10, 14)
        V = f + (V - f) * (1 + .12 * (noise(V, 30) - .5))[:, None]
        c.plain(V, outward(V, T, f), rgb('#f2792e'), 'body', rough=.95, mirror=True)
    for x in (.175,):
        c.blob((x, .012, .15), (.135, .022, .23), rgb('#7a4d2a'), 'backL', 7, 14, rough=.6, mirror=True)
        c.pipe([(x - .10, -.055, .15), (x + .10, -.055, .15)], .045, rgb('#5e3a20'), 'backL', 4, 2, mirror=True)
    # Wings of a crow, and the fan of feathers that moves the winds.
    wing(c, (.16, .70, -.20), .46, .52, (.52, .70), ('#3a3350', '#2c2740', '#211d33'), ('#5a4f7a', '#6a5a9a', '#8a6ad0'), count=(9, 8), lift=.18)
    hand = np.array([.33, .60, .44])
    c.pipe([hand - [0, .17, 0], hand + [0, .08, .01]], .024, rgb('#6b4a2c'), 'frontL', 7, 4)
    for i in range(9):
        a = (i - 4) * .27
        plume(c, hand + [0, .07, .004 * i], hand + [np.sin(a) * .36, .07 + np.cos(a) * .40, .012 * i - .03], .070, (0, 0, 1), '#fffaf0', 'frontL', '#d2352c', n=6)
    c.blob(hand + [0, .08, .02], .042, GOLD, 'frontL', 7, 10, metal=.7, rough=.3)
    c.save(OUT, rough=.7, fuzz=.5)


def nurikabe():
    """A wall that wakes up in the middle of the road."""
    c = Beast('yokai-nurikabe', 'sitter', 1.6)
    c.head = np.array([0, .92, -.20])
    c.skeleton(root=(0, 0, 0), body=(0, .16, 0), head=(0, .55, 0), eyes=(0, .92, .10), frontL=(.66, .72, .06), backL=(.36, .22, .02), tail=(0, .5, -.2))
    # Blocks of stone, each a little out of place, held together by old plaster.
    rng = np.random.default_rng(4)
    rows = 5
    c.wall = []
    for r in range(rows):
        y0 = .20 + r * .275
        n = 3 if r % 2 else 4
        xs = np.linspace(-.72, .72, n + 1) + np.r_[0, (rng.random(n - 1) - .5) * .10, 0]
        for a, b in zip(xs, xs[1:]):
            w, m = (b - a) / 2, (a + b) / 2
            at = np.array([m, y0 + .1375, rng.random() * .035])
            bone = 'body' if r < 2 else 'head'
            hx, hy, hz, rr = w - .064, .092, .165, .048
            # A rounded box from cones along its edges and a filling.
            for sy in (-1, 1):
                for sz in (-1, 1):
                    c.cone(at + [-hx, sy * hy, sz * hz], at + [hx, sy * hy, sz * hz], rr, rr, bone, .012, 'stone', hair=.3)
                    c.cone(at + [-hx, sy * hy * .35, sz * hz], at + [hx, sy * hy * .35, sz * hz], rr * 1.03, rr * 1.03, bone, .016, 'stone', hair=.3)
            for sz in (-.5, 0, .5):
                c.cone(at + [-hx, 0, sz * hz], at + [hx, 0, sz * hz], .108, .108, bone, .02, 'stone', hair=.3)
            c.wall.append(at)
    c.ball((0, .86, 0), (.66, .64, .155), 'head', .02, 'core')
    c.chain([(.70, .74, .06), (.90, .58, .16), (.92, .40, .28)], [.13, .115, .12], ['frontL'], .05, 'limb', mirror=True)
    c.ball((.92, .36, .30), (.13, .13, .13), 'frontL', .04, 'limb', mirror=True)
    c.cone((.36, .26, .02), (.38, .10, .06), .19, .18, 'backL', .05, 'limb', mirror=True)
    c.ball((.38, .075, .14), (.20, .085, .24), 'backL', .05, 'limb', mirror=True)
    # A heavy brow over sleepy eyes, a mouth.
    c.cone((.12, 1.12, .23), (.42, 1.14, .21), .062, .055, 'head', .05, 'face', mirror=True)
    c.ball((0, .84, .24), (.105, .075, .085), 'head', .06, 'face')
    c.ball((.185, .935, .16), (.145, .125, .098), 'head', .03, 'face', mirror=True)
    c.mouth = [(0, .665, .3), (.07, .655, .3), (.15, .675, .3), (.21, .72, .3)]
    for a, b in zip(c.mouth, c.mouth[1:]):
        for z in (.20, .24, .28):
            c.cone(np.array(a) * [1, 1, 0] + [0, 0, z], np.array(b) * [1, 1, 0] + [0, 0, z], .020, .020, 'head', .015, op=CUT, mirror=True)

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        k.wob = (noise(P, 9) - .5) * .12
        i = np.linalg.norm(P[:, None] - np.array(c.wall)[None], axis=2).argmin(1)
        tone = np.random.default_rng(8).random(len(c.wall))[i]
        col = mix(np.tile(rgb('#8f97a8'), (len(P), 1)), rgb('#b9b4ae'), tone)
        n = noise(P, 7) * .5 + noise(P, 17) * .3 + noise(P, 40) * .2
        col = col * (.72 + .56 * n)[:, None]
        limb = k.on('limb', soft=.03, rough=.1)
        col = mix(col, rgb('#7c8496') * (.75 + .5 * n)[:, None], limb)
        # Moss where the rain stays, lichen here and there.
        top = smooth(.25, .75, N[:, 1] + (noise(P, 6) - .5) * 1.1) * smooth(.3, .5, k.y + .25 * noise(P, 3))
        col = mix(col, mix(np.tile(rgb('#4f8a3c'), (len(P), 1)), rgb('#9ac85a'), smooth(.4, .7, noise(P, 30))), top)
        col = mix(col, rgb('#e0b85a'), smooth(.76, .82, noise(P + 9, 12)) * .7 * (1 - top))
        d = ((k.x - .40) / .10) ** 2 + ((k.y - .80) / .055) ** 2
        col = mix(col, rgb('#ff9a8a'), np.exp(-d) * .6 * (P[:, 2] > .1))
        col = mix(col, rgb('#3a3140'), stroke(P * [1, 1, 0], [np.array(q) * [1, 1, 0] for q in c.mouth], .022, .01) * (P[:, 2] > .1))
        # Old signs carved in the stone, that shine.
        s = np.zeros(len(P))
        for pts in ([(0, 1.30, 0), (0, 1.44, 0)], [(-.07, 1.40, 0), (.07, 1.40, 0)], [(-.05, 1.33, 0), (.05, 1.33, 0)]):
            s = np.maximum(s, stroke(P * [1, 1, 0], pts, .016, .006, False) * (P[:, 2] > .1))
        col = mix(col, rgb('#8fe6ff'), s)
        c.memo_tones = np.zeros(len(P)), s
        return col

    def relief(c, P, N, F):
        return (noise(P, 12) - .5) * .02 + (noise(P, 34) - .5) * .010 + smooth(.70, .78, noise(P + 2, 9)) * -.012
    c.fold = (.45, .42, .36)
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=6500, clump=lambda c, V, N: (noise(V, 7) - .5) * .02)
    c.eye((.80, .03, .70), .135, .120, '#8fe6ff', '#7c8496', roll=-6, only=('stone', 'core', 'face'))
    # Grass, a small pine and mushrooms grown on top, a rope with paper.
    for i in range(16):
        x = rng.uniform(-.66, .66)
        a = c.on_body(np.array([[x, 1.3, rng.uniform(-.12, .14)]]), np.array([[0, 1., 0]]), -.01, .6)[0]
        c.leaf(a, a + [rng.uniform(-.06, .06), rng.uniform(.08, .17), rng.uniform(-.05, .05)], .018, (rng.uniform(-1, 1), 0, 1), rgb('#5a9a3f'), 'head', n=4, across=(-1, 0, 1), edge='#b9e06a')
    p = c.on_body(np.array([[.42, 1.3, 0.]]), np.array([[0, 1., 0]]), -.01, .6)[0]
    c.pipe([p, p + [.03, .10, 0], p + [-.02, .20, .02], p + [.04, .30, .0]], [.030, .026, .020, .010], rgb('#6b4a34'), 'head', 7, 8)
    for d, r in (((.03, .33, 0), .11), ((-.09, .23, .04), .085), ((.12, .20, -.02), .075)):
        c.blob(p + d, (r, r * .62, r * .9), rgb('#3f7f45'), 'head', 8, 11, rough=.95)
        c.blob(p + d + [0, r * .22, 0], (r * .8, r * .5, r * .72), rgb('#69ab52'), 'head', 7, 10, rough=.95)
    for x, s in ((-.40, 1.), (-.28, .7)):
        p = c.on_body(np.array([[x, 1.3, .06]]), np.array([[0, 1., 0]]), -.01, .6)[0]
        c.pipe([p, p + [0, .09 * s, 0]], [.026 * s, .020 * s], rgb('#fff3e0'), 'head', 7)
        c.blob(p + [0, .10 * s, 0], (.075 * s, .050 * s, .075 * s), rgb('#e0483c'), 'head', 7, 12, rough=.35)
        for a in (0, 2.1, 4.2):
            c.blob(p + [np.sin(a) * .045 * s, .125 * s, np.cos(a) * .045 * s], .013 * s, rgb('#fff6ea'), 'head', 4, 6)
    a = np.linspace(-.74, .74, 13)
    rope = np.stack([a, .56 - .10 * np.cos(a * 2.1) + .02, a * 0 + .265], 1)
    q = curve(rope, 40)
    V, T = tube(q, .038 * (1 + .18 * np.sin(np.arange(40) * 1.9)), 8)
    c.plain(V, facing(V, T, lambda m: m - q[np.argmin(np.linalg.norm(m[:, None] - q[None], axis=2), 1)]), rgb('#e6c57a'), 'body', rough=.9)
    for x in (-.42, -.14, .14, .42):
        y = .58 - .10 * np.cos(x * 2.1)
        z = .30
        for j, (dx, w) in enumerate(((0, .040), (.028, .040), (.0, .040))):
            top = np.array([x + dx, y - .03 - j * .062, z + .004 * j])
            c.leaf(top, top - [0, .070, -.004], w, (0, 0, 1), rgb('#ffffff'), 'body', n=2, across=(-1, 1), fold=0, thick=.004, shape=lambda t: np.ones_like(t))
    for at, s in (((.40, -.06, .12), 1.7), ((-.40, -.05, .10), 1.7), ((0, -.04, -.12), 1.9)):
        cloud(c, at, s, 'root', '#f4f2f8', '#b9b6cc')
    c.save(OUT, rough=.92, fuzz=.15)


def limbs(n):
    """Places of the long legs of the spider and of the arms of the sea: right side, then left."""
    return {f'{b}{i + 2}': p for i, q in enumerate(n) for b, p in zip(('tail', 'tip', 'end'), q)}


def jorogumo():
    c0 = []
    for s in (1, -1):
        for a in (.62, .12, -.38, -.86):
            d = np.array([np.cos(a) * s, 0, np.sin(a)])
            hip = np.array([0, .36, -.10]) + d * [.20, 0, .26]
            c0.append([hip, hip + d * .46 + [0, .52, 0], hip + d * .86 + [0, -.10, 0], hip + d * 1.02 + [0, -.62, 0]])
    c = Beast('yokai-jorogumo', 'sitter', 1.55)
    h = c.head = np.array([0, 1.22, .20])
    c.skeleton(root=(0, 0, 0), body=(0, .34, -.05), head=(0, .98, .13), eyes=h, tail=(0, .42, -.30), tip=(0, .52, -.62), end=(0, .60, -.9), frontL=(.19, .84, .12), **limbs([q[:3] for q in c0]))
    # Spider below: a small chest, a big round belly behind.
    c.ball((0, .38, -.08), (.24, .19, .28), 'body', .08, 'chest')
    c.ball((0, .52, -.68), (.40, .37, .46), 'tip', .06, 'abdomen', turn=(-14, 0, 0))
    c.cone((0, .42, -.26), (0, .48, -.44), .11, .13, ('tail', 'tip'), .06, 'chest')
    for i, (a, k, b, e) in enumerate(c0):
        t, u, v = f'tail{i + 2}', f'tip{i + 2}', f'end{i + 2}'
        c.cone(a, k, .062, .046, (t, t), .05, 'leg')
        c.cone(k, b, .050, .030, (u, u), .02, 'leg')
        c.cone(b, e, .034, .010, (v, v), .02, 'leg')
        c.ball(k, .056, t, .03, 'knee')
    # A lady above: kimono, neck, face, hair.
    c.cone((0, .42, .04), (0, .80, .08), .235, .165, 'body', .08, 'robe')
    c.ball((0, .82, .09), (.21, .11, .14), 'body', .06, 'robe')
    c.cone((0, .84, .10), (0, 1.02, .14), .075, .07, ('body', 'head'), .04, 'neck')
    c.ball(h, (.300, .290, .275), 'head', .06, 'head')
    c.ball(h + [.12, -.09, .08], (.155, .145, .155), 'head', .08, 'head', mirror=True)
    c.ball(h + [0, -.075, .285], (.022, .018, .022), 'head', .03, 'head')
    c.chain([(.20, .84, .10), (.31, .68, .22), (.22, .62, .36)], [.095, .125, .13], ['frontL'], .05, 'sleeve', mirror=True)
    c.cone((.27, .66, .28), (.28, .40, .27), .11, .10, 'frontL', .05, 'sleeve', mirror=True, squash=((1, 0, 0), .55))
    c.ball((.17, .67, .45), (.052, .048, .060), 'frontL', .02, 'hand', mirror=True)
    c.ball(h + [0, .06, -.05], (.335, .315, .295), 'head', .03, 'hair')
    c.ball(h + [0, -.05, .22], (.255, .27, .20), 'head', .02, 'cut', op=CUT)
    c.ball(h, (.292, .283, .268), 'head', .015, 'head')
    c.ball(h + [.12, -.09, .08], (.15, .14, .15), 'head', .03, 'head', mirror=True)
    c.ball(h + [0, .34, -.12], (.17, .13, .15), 'head', .04, 'hair')
    for x in (.0, .11, .22):
        c.cone(h + [.02 + x * .3, .28, .16], h + [.05 + x * 1.15, .10 - x * .3, .285 - x * .35], .07, .012, 'head', .02, 'hair', mirror=True)
    c.cone(h + [.27, .08, .05], h + [.31, -.42, .12], .075, .012, 'head', .04, 'hair', mirror=True)
    for x in (-.18, -.06, .06, .18):
        c.cone(h + [x, -.02, -.24], h + [x * 1.5, -.72, -.30], .13, .012, 'head', .06, 'hair')
    c.mouth = [(0, h[1] - .150, .5), (.016, h[1] - .158, .5), (.036, h[1] - .152, .5), (.052, h[1] - .140, .5)]

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = P.T
        col = np.tile(rgb('#ffe9dc'), (len(P), 1))
        spider = k.on('chest', 'abdomen', 'leg', 'knee', soft=.014, rough=.08)
        body = np.tile(rgb('#3a2050'), (len(P), 1))
        body = mix(body, rgb('#6a3a86'), smooth(-.2, .9, N[:, 1] + k.wob * 2) * .6)
        q = P - [0, .52, -.68]
        a = np.arctan2(np.abs(x), q[:, 1] + .10)
        r = np.linalg.norm(q, axis=1)
        # On the belly the marks of the joro spider: yellow bands, a red heart.
        ab = k.on('abdomen', soft=.02, rough=.05)
        body = mix(body, rgb('#ffcf3c'), ab * smooth(.25, .6, np.sin(z * 24 + np.abs(x) * 5)) * smooth(-.35, .1, N[:, 1]))
        hx, hy = np.abs(x) / .13, (z + .66) / .15
        heart = smooth(1.12, .95, np.sqrt(hx ** 2 + (hy + .55 * np.sqrt(np.abs(hx)) * .9) ** 2)) * (N[:, 1] > .3) * ab
        body = mix(body, rgb('#ff2f6e'), heart)
        body = mix(body, rgb('#ffcf3c'), k.on('leg', soft=.02) * smooth(.35, .6, np.sin(y * 21 + np.hypot(x, z) * 14)) * .85)
        body = mix(body, rgb('#ff5f9a'), k.on('knee', soft=.012, rough=0) * .8)
        robe = k.on('robe', 'sleeve', soft=.014, rough=.04)
        cloth = np.tile(rgb('#e02f74'), (len(P), 1))
        cloth = mix(cloth, rgb('#8a1658'), smooth(.62, .40, y + k.wob * .5) * .8)
        # Maple and round flowers scattered on it, a web in gold thread at the hem.
        g = np.random.default_rng(3).random((60, 3)) * [.9, .7, .7] - [.45, -.32, .1]
        w = P[:, None] - g[None]
        d = np.sqrt((w ** 2).sum(2))
        j = d.argmin(1)
        th = np.arctan2(w[np.arange(len(P)), j, 1], w[np.arange(len(P)), j, 0] + w[np.arange(len(P)), j, 2])
        flower = smooth(.0, -.006, d.min(1) - .036 * (1 + .28 * np.cos(5 * th)))
        cloth = mix(cloth, rgb('#ffd9e6'), flower)
        cloth = mix(cloth, rgb('#ffc94a'), smooth(.014, .008, d.min(1)))
        v = np.abs(k.x - (y - .56) * .34)
        cloth = mix(cloth, rgb('#fff6ea'), smooth(.030, .022, v) * (y > .58) * (N[:, 2] > .1) * (1 - k.on('sleeve', soft=.014, rough=0)))
        obi = smooth(.475, .485, y) * smooth(.625, .615, y) * k.on('robe', soft=.02, rough=0) * (1 - k.on('sleeve', soft=.01, rough=0))
        cloth = mix(cloth, mix(np.tile(rgb('#2c1c46'), (len(P), 1)), rgb('#e8b04a'), smooth(.3, .6, np.sin(y * 90)) * .8), obi)
        col = mix(col, cloth, robe)
        col = mix(col, body, spider * (1 - robe * (y > .44)))
        hair = k.on('hair', soft=.010, rough=.05) * (1 - k.on('robe', 'sleeve', soft=.01, rough=0))
        col = mix(col, mix(np.tile(rgb('#251a34'), (len(P), 1)), rgb('#6a4a8a'), smooth(.55, .95, strands(P, F, .03, .4)) * .5), hair)
        face = (1 - hair) * (z > h[2])
        b = np.exp(-(((k.x - .175) / .055) ** 2 + ((y - h[1] + .085) / .034) ** 2))
        col = mix(col, rgb('#ff7f96'), b * .6 * face)
        col = mix(col, rgb('#c8143c'), stroke(P * [1, 1, 0], [np.array(q) * [1, 1, 0] for q in c.mouth], .017, .005) * face * (y > h[1] - .2))
        dots = k.spot(np.array([.075, h[1] + .135, h[2] + .25]), (.024, .016, .2), .2, 0)
        col = mix(col, rgb('#4a2a4a'), dots * face)
        c.memo_tones = np.zeros(len(P)), heart * .8
        return k.grain(col, .35)
    c.dress(paint, lambda c, P, N, F: smooth(.02, 0, c.near(P, 'hair')) * (strands(P, F, .02, .35) - .5) * .012 + smooth(.02, 0, c.near(P, 'abdomen', 'leg', 'chest')) * (strands(P, F, .014, .06) - .5) * .008,
            lambda c, P, N, F: c.memo_tones, triangles=8000, sigma=.03)
    c.eye((.42, -.03, .90), .068, .084, '#ff3f86', '#ffe9dc', slit=.3, roll=10, only=('head',))
    # The other eyes of the spider, on the brow.
    for x, y, r in ((.05, .20, .016), (.115, .185, .020)):
        p = c.on_body(h[None], unit(np.array([[x * 3.2, y * 3.2, .8]])), .0, .8, ('hair',))[0]
        c.blob(p, r, rgb('#ff3f86'), 'head', 6, 8, rough=.15, glow=.7, mirror=True)
    # Pins with flowers, a bow behind, the ball of thread in her hands.
    for s in (1, -1):
        c.pipe([h + [s * .08, .33, -.02], h + [s * .40, .47, .04]], [.012, .010], GOLD, 'head', 6, metal=.8, rough=.25)
        c.blob(h + [s * .41, .475, .042], .032, rgb('#ff5f9a'), 'head', 7, 9, rough=.25)
    blossom(c, h + [.21, .28, .12], .095, (.5, .6, .7), 'head', color='#ff9ac0')
    blossom(c, h + [.29, .19, .08], .065, (.8, .4, .6), 'head', color='#fff0f5')
    for s in (1, -1):
        c.leaf((s * .02, .56, -.14), (s * .27, .66, -.20), .11, (0, .3, -1), rgb('#e8b04a'), 'body', n=6, edge='#ffe6a8', fold=.2, thick=.03)
    y = np.array([0, .665, .50])
    c.blob(y, .080, rgb('#fff6ff'), 'body', 12, 16, rough=.8, glow=.35)
    for i in range(5):
        a = np.linspace(0, 2 * np.pi, 15)
        n = unit(np.array([np.sin(i * 1.3), np.cos(i * 1.9), np.sin(i * 2.7 + 1)]))
        u = unit(np.cross(n, [.3, 1, .2])); v = np.cross(n, u)
        c.pipe(y + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v) * .081, .006, rgb('#ffc0dc'), 'body', 4, glow=.4)
    # A web behind her, silver threads with drops.
    m = np.array([0, .95, -.42])
    R = 1.05
    spokes = [m + np.array([np.sin(t) * R, np.cos(t) * R * .92, -.10]) for t in np.arange(12) * np.pi / 6]
    for p in spokes:
        c.pipe([m, p], [.007, .004], rgb('#efe6ff'), 'root', 4, 2, glow=.5)
    for r in (.28, .5, .72, .92):
        for i in range(12):
            a, b = m + (spokes[i] - m) * r, m + (spokes[(i + 1) % 12] - m) * r
            c.pipe([a, (a + b) / 2 + (m - (a + b) / 2) * .10, b], .0045, rgb('#efe6ff'), 'root', 3, 4, glow=.5)
            if (i + int(r * 10)) % 3 == 0:
                c.blob(a, .018, rgb('#bfeaff'), 'root', 5, 6, glow=.8)
    c.save(OUT, rough=.6, fuzz=.6)


def umibozu():
    arms = []
    for s in (1, -1):
        arms.append([(s * .52, .10, .20), (s * .86, .34, .34), (s * .92, .74, .42), (s * .72, .98, .50)])
        arms.append([(s * .46, .08, -.30), (s * .82, .26, -.44), (s * 1.02, .56, -.40), (s * .90, .80, -.30)])
    c = Beast('yokai-umibozu', 'sitter', 1.62)
    h = c.head = np.array([0, 1.10, .10])
    c.skeleton(root=(0, 0, 0), body=(0, .14, 0), head=(0, .66, .02), eyes=h, tail=(0, .3, -.3), **limbs(arms))
    # A mountain of dark water with a bald head.
    c.cone((0, .10, 0), (0, .56, 0), .56, .42, 'body', .14, 'body')
    c.cone((0, .56, 0), (0, .96, .04), .40, .33, ('body', 'head'), .14, 'body')
    c.ball(h, (.400, .400, .375), 'head', .12, 'head')
    c.ball(h + [.15, -.12, .10], (.215, .19, .20), 'head', .10, 'head', mirror=True)
    for i, q in enumerate(arms):
        q = curve(np.array(q), 9)
        r = np.linspace(.15, .035, 9)
        b = [f'{n}{i + 2}' for n in ('tail', 'tip', 'end')]
        for j in range(8):
            c.cone(q[j], q[j + 1], r[j], r[j + 1], (b[min(2, j // 3)], b[min(2, (j + 1) // 3)]), .05, 'arm')
        # The tip curls inward.
        d = unit(q[-1] - q[-2])
        side = np.array([-np.sign(q[-1][0]), 0, 0])
        c.cone(q[-1], q[-1] + d * .05 + side * .08, .036, .028, b[2], .03, 'arm')
        c.cone(q[-1] + d * .05 + side * .08, q[-1] - d * .02 + side * .13, .028, .012, b[2], .02, 'arm')
    rng = np.random.default_rng(2)
    c.ball((0, -.44, 0), (1.1, .40, 1.1), 'root', .03, 'under', op=CUT)
    for i in range(11):  # crests that turn around the foot and curl over
        a = i / 11 * 2 * np.pi
        big = 1 + .28 * np.sin(i * 2.4)
        at = lambda t, r, y: np.array([np.sin(a + t) * r, y, np.cos(a + t) * r])
        q = [at(0, .54, .06), at(.16, .66, .20 * big), at(.34, .74, .33 * big), at(.50, .83, .34 * big), at(.58, .87, .26 * big)]
        for (u, v), (r0, r1) in zip(zip(q, q[1:]), ((.16, .115), (.115, .070), (.070, .040), (.040, .010))):
            c.cone(u, v, r0, r1, 'root', .05, 'wave')
    c.mouth = [(0, h[1] - .200, .5), (.035, h[1] - .196, .5), (.07, h[1] - .182, .5), (.10, h[1] - .158, .5)]

    def paint(c, P, N, F):
        k = Coat(c, P, N, F, lock=.10)
        x, y, z = P.T
        n = noise(P * [1, .5, 1], 4) - .5
        col = mix(np.tile(rgb('#0f2f6a'), (len(P), 1)), rgb('#1f5aa8'), smooth(-.4, .9, N[:, 1] + n))
        col = mix(col, rgb('#3fb6d8'), smooth(.55, .05, y + n * .35) * .75)
        # Streams that run down, foam, and stars of the deep sea.
        flow = smooth(.60, .80, strands(P, F * 0 + [0, -1, 0], .06, .9))
        col = mix(col, rgb('#4fa8dc'), flow * .45 * (1 - k.on('head', soft=.12) * .8))
        foam = k.on('wave', soft=.03, rough=.2) * smooth(.20, .32, y + n * .16)
        col = mix(col, rgb('#eefcff'), foam)
        col = mix(col, rgb('#8fe0f0'), k.on('wave', soft=.03, rough=.2) * (1 - foam) * .7)
        end = k.on('arm', soft=.03) * smooth(.62, .95, y + n * .2)
        col = mix(col, rgb('#9fe6f6'), end * .8)
        stars = smooth(.86, .89, noise(P + 11, 30)) * (y > .45)
        b = np.exp(-(((k.x - .26) / .08) ** 2 + ((y - h[1] + .10) / .045) ** 2)) * (z > .2)
        col = mix(col, rgb('#7f8ff0'), b * .75)
        smile = stroke(P * [1, 1, 0], [np.array(q) * [1, 1, 0] for q in c.mouth], .015, .004) * (z > .2)
        s = np.maximum(stars, smile * .9)
        col = mix(col, rgb('#a8f2ff'), s)
        c.memo_tones = np.zeros(len(P)), s
        return col
    c.fold = (.30, .24, .16)
    c.dress(paint, lambda c, P, N, F: (strands(P, F * 0 + [0, -1, 0], .06, .9) - .5) * .02 * smooth(.0, .14, c.near(P, 'head')), lambda c, P, N, F: c.memo_tones, triangles=7000)
    c.eye((.36, .02, .93), .100, .124, '#ffe27a', '#1f5aa8', slit=0., roll=8, only=('head',))
    for i in range(9):  # foam it stands on
        a = i / 9 * 2 * np.pi + .3
        cloud(c, (np.sin(a) * .56, -.04, np.cos(a) * .56), 1.25 + .3 * (i % 2), 'root', '#ffffff', '#7fd0ea')
    # A lost lantern of a ship, drops in the air, a small fish that jumps.
    top = h + [-.10, .40, .06]
    for x, y, z, r in ((.62, 1.36, .1, .050), (-.66, 1.28, .2, .040), (.40, 1.62, -.1, .034), (-.36, 1.60, .0, .044), (1.02, 1.08, .3, .034), (-1.05, 1.10, .2, .030)):
        sky.bubble(c, (x, y, z), r, 'root')
    g = np.array([.80, 1.13, .56])
    c.pipe([g + [-.06, -.10, -.05], g + [0, -.02, 0]], .008, rgb('#d8c090'), 'end2', 4)
    V, T = sphere(g + [0, -.15, 0], (.085, .10, .085), 10, 14)
    c.plain(V, outward(V, T, g + [0, -.15, 0]), mix(np.tile(rgb('#ff9a3c'), (len(V), 1)), rgb('#ffe9a8'), smooth(.05, -.06, np.abs(V[:, 1] - g[1] + .15) - .03)), 'end2', rough=.6, glow=.9)
    for s in (.075, -.375 + .10):
        c.blob(g + [0, -.15 + (.095 if s > 0 else -.095), 0], (.05, .018, .05), rgb('#3a2a2c'), 'end2', 5, 10)
    c.save(OUT, rough=.28, fuzz=.5)


def ghost():
    """The spirit that runs away in the games of the island."""
    c = Beast('ghost', 'wisp', 1.0)
    h = c.head = np.array([0, .98, .02])
    c.skeleton(root=(0, 0, 0), body=(0, .60, 0), head=(0, .80, 0), eyes=h, tail=(0, .42, -.08), tip=(0, .20, -.24), end=(.03, .05, -.42), wingL=(.33, .80, .06), wingLb=(.38, .84, .28))
    c.ball(h, (.375, .37, .35), 'head', .10, 'head')
    c.ball(h + [.14, -.10, .10], (.20, .18, .19), 'head', .10, 'head', mirror=True)
    c.cone((0, .84, 0), (0, .52, -.02), .345, .31, ('head', 'body'), .10, 'body')
    c.chain([(0, .54, -.02), (0, .34, -.12), (.02, .17, -.26), (.05, .06, -.44), (.02, .08, -.64)], [.31, .235, .15, .070, .004], ['body', 'tail', 'tip', 'end', 'end'], .10, 'body')
    for i in range(9):  # the hem of the sheet
        a = i / 9 * 2 * np.pi + .2
        d = np.array([np.sin(a), 0, np.cos(a)])
        c.cone(d * .24 + [0, .46, -.03], d * (.36 + .03 * (i % 2)) + [0, .20 + .07 * (i % 2), -.10], .10, .012, 'body' if d[2] > 0 else 'tail', .07, 'body')
    c.chain([(.30, .80, .08), (.38, .84, .30), (.33, .80, .46)], [.10, .085, .080], ['wingL', 'wingLb'], .05, 'arm', mirror=True)
    c.cone((.33, .80, .47), (.32, .62, .52), .078, .040, 'wingLb', .05, 'arm', mirror=True)
    c.mouth = [(0, h[1] - .115, .5), (.02, h[1] - .125, .5), (.045, h[1] - .118, .5), (.06, h[1] - .098, .5)]

    def paint(c, P, N, F):
        k = Coat(c, P, N, F, lock=.09)
        x, y, z = P.T
        col = mix(np.tile(rgb('#ffffff'), (len(P), 1)), rgb('#8fdcff'), smooth(.72, .12, y + (k.lock - .5) * .16))
        col = mix(col, rgb('#6a8ff0'), smooth(.22, .02, y) * .6)
        col = mix(col, rgb('#cfeeff'), smooth(.55, .8, k.lock) * .4 * (y < .8))
        b = np.exp(-(((k.x - .225) / .062) ** 2 + ((y - h[1] + .075) / .036) ** 2)) * (z > .1)
        col = mix(col, rgb('#ff8fb0'), b * .85)
        m = smooth(1.1, .9, np.sqrt((x / .042) ** 2 + ((y - h[1] + .135) / .048) ** 2)) * (z > .1)
        col = mix(col, rgb('#6a2a4a'), m)
        col = mix(col, rgb('#ff8fa0'), smooth(1.1, .8, np.sqrt((x / .028) ** 2 + ((y - h[1] + .160) / .020) ** 2)) * (z > .1))
        return col
    c.fold = (.20, .14, .06)
    c.dress(paint, lambda c, P, N, F: (strands(P, F * 0 + [0, -1, 0], .08, .6) - .5) * .045 * smooth(.80, .4, P[:, 1]), triangles=4500)
    c.eye((.40, .06, .90), .068, .096, '#4a3a7a', '#ffffff', roll=3)
    # The white triangle of the ghosts of the stories, tied behind.
    a = np.linspace(0, 2 * np.pi, 31)[:-1]
    d = np.stack([np.sin(a), a * 0 + .42, np.cos(a)], 1)
    p = c.on_body(np.tile(h, (30, 1)), unit(d), .008, .8)
    c.pipe(np.concatenate([p, p[:1]]), .013, rgb('#eef4ff'), 'head', 5, rough=.7)
    f = p[0] + [0, .0, .014]
    V = np.array([f + [-.115, -.012, -.012], f + [.115, -.012, -.012], f + [0, .20, -.05], f + [0, .04, .030]])
    T = np.array([[0, 1, 3], [1, 2, 3], [2, 0, 3], [0, 2, 1]])
    c.plain(V[T].reshape(-1, 3), np.arange(12).reshape(-1, 3), np.repeat(np.array([rgb('#ffffff'), rgb('#f2f6ff'), rgb('#e6eeff'), rgb('#dfe8fa')]), 3, 0), 'head', rough=.8, glow=.2)
    c.save(OUT, rough=.6, fuzz=.9, glow=.34)


ALL = dict(bakeneko=bakeneko, kappa=kappa, tengu=tengu, nurikabe=nurikabe, jorogumo=jorogumo, umibozu=umibozu, ghost=ghost)
if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != 'fast']
    OUT = folk.OUT = sky.OUT = args[0]
    for n in args[1:] or ALL:
        ALL[n]()

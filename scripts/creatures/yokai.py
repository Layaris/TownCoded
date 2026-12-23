"""
The wall, one of the big yokai of the week (the other five are in lords.py), the ghost of the island games and the arms they share.

    python scripts/creatures/yokai.py out/ [name ...] [fast]        then        node scripts/creatures/pack.mjs out/*.glb
"""
import sys

from beast import *
import sky
from sky import cloud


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


ALL = dict(nurikabe=nurikabe, ghost=ghost)
if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != 'fast']
    OUT = sky.OUT = args[0]
    for n in args[1:] or ALL:
        ALL[n]()

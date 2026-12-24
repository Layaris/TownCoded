"""
The ghost of the island games. The big yokai of the week are in lords.py.

    python scripts/creatures/yokai.py out/ [name ...] [fast]        then        node scripts/creatures/pack.mjs out/*.glb
"""
import sys

from beast import *
import sky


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


ALL = dict(ghost=ghost)
if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != 'fast']
    OUT = sky.OUT = args[0]
    for n in args[1:] or ALL:
        ALL[n]()

"""
The fish: those of the album and the aquarium, and those of the sky, caught on foot. One tile long, nose towards +z, middle at 0.

    python scripts/creatures/fish.py out/ [name ...] [fast]        then        node scripts/creatures/pack.mjs out/fish-*.glb
"""
import sys

from beast import *
import folk
import sky
from paws import antlers, lips, smooth
from sky import bubble, cloud, fin, overlap

LONG = .575  # here a fish goes from .64 to -1.10


def place(z):
    return 'head' if z > .20 else 'body' if z > -.14 else 'tail' if z > -.44 else 'tip' if z > -.62 else 'end'


def start(name, head=(0, .02, .36), arm=(.21, -.10, .20), hand=(.36, -.16, .10), size=LONG, **more):
    c = Beast('fish-' + name, 'koi', size)
    c.head = np.array(head, float)
    c.skeleton(root=(0, 0, 0), body=(0, 0, .10), head=(0, 0, .24), eyes=c.head, tail=(0, 0, -.22), tip=(0, .01, -.52), end=(0, .02, -.66), wingL=arm, wingLb=hand, **more)
    return c


def trunk(c, rows, k=.05, tag='body', n=15):
    """rows: z, half width, half height, middle."""
    r = np.array(rows, float)
    z = np.linspace(r[0, 0], r[-1, 0], n)
    w, h, y = (np.maximum(curve(r[:, [0, i]], 60)[:, 1][np.abs(curve(r[:, [0, i]], 60)[:, 0][None] - z[:, None]).argmin(1)], .006) for i in (1, 2, 3))
    y = np.interp(-z, -r[:, 0], r[:, 3])
    for i in range(n - 1):
        q = (w[i] + w[i + 1]) / (h[i] + h[i + 1])
        c.cone((0, y[i], z[i]), (0, y[i + 1], z[i + 1]), h[i], h[i + 1], (place(z[i]), place(z[i + 1])), k, tag, squash=((1, 0, 0), q), flow=(0, 0, -1))
    c.prof = z, w, h, y
    return c


def gill(c, z=.235):
    """The plate behind the cheek: painted and embossed, since a groove cut this thin breaks into teeth."""
    c.gill = z


def behind(c, P):
    """How far in front of the edge of the gill plate, and how much of the edge is there (none on back and belly)."""
    s = side(c, P)
    a = np.arcsin(np.clip(s, -1, 1))
    return P[:, 2] - c.gill - .035 + .115 * np.maximum(0, np.cos(a * 1.15)) ** 1.4, smooth(.86, .52, np.abs(s))


def mouth(c, y, z, w=.075, up=.02, r=.010):
    c.mouth = [(0, y, z), (w * .45, y - up * .3, z - .012), (w * .8, y + up * .15, z - .05), (w, y + up, z - .10)]
    for a, b in zip(c.mouth, c.mouth[1:]):
        c.cone(a, b, r, r, 'head', .014, op=CUT, mirror=True)


def side(c, P):
    """Height on the side of the body: -1 belly, 1 back."""
    z, w, h, y = c.prof
    o = np.argsort(z)
    return (P[:, 1] - np.interp(P[:, 2], z[o], y[o])) / np.maximum(np.interp(P[:, 2], z[o], h[o]), .02)


def skin(back, flank, belly, scale=.055, deep=.20, extra=None, line=None, blush='#ff8f86', cheek=(.19, -.07, .40), glow=None, shadow=.45, bare=.27):
    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        s = side(c, P) + (noise(P, 6) - .5) * .25
        col = mix(np.tile(rgb(flank), (len(P), 1)), rgb(back), smooth(shadow - .35, shadow + .35, s))
        col = mix(col, rgb(belly), smooth(-.15, -.60, s))
        if scale:
            rows = overlap(P, N, F, scale, 1.05)
            col = col * (1 - smooth(bare, bare - .07, P[:, 2]) * deep * (1 - smooth(0, .45, rows)))[:, None]
        light = np.zeros(len(P))
        if line:
            z = P[:, 2]
            col = mix(col, rgb(line), smooth(.055, .02, np.abs(s - .12)) * smooth(.20, .10, z) * smooth(-.70, -.55, z) * .8)
        if extra:
            col, light = extra(c, k, P, N, F, s, col, light)
        d = ((k.x - cheek[0]) / .055) ** 2 + ((k.y - cheek[1]) / .034) ** 2
        col = mix(col, rgb(blush), np.exp(-d - ((P[:, 2] - cheek[2] - .02) / .075) ** 2) * .75 * (N[:, 2] > -.6))
        if hasattr(c, 'gill'):
            d, on = behind(c, P)
            col = col * (1 - on * (.34 * np.exp(-((d + .005) / .0085) ** 2) + .20 * smooth(-.06, -.004, d) * (d < 0)))[:, None]
        if hasattr(c, 'mouth'):
            col = lips(k, col, c, '#5a2a2c')
        c.memo_tones = np.zeros(len(P)), light
        return col
    return paint


def finish(c, paint, scale=.055, deep=.010, triangles=4000, rough=.32, fuzz=.4, bare=.27, clump=None, relief=None):
    def r(c, P, N, F):
        h = overlap(P, N, F, scale, 1.05) * deep * smooth(bare, bare - .07, P[:, 2]) if scale else np.zeros(len(P))
        if hasattr(c, 'gill'):
            d, on = behind(c, P)
            h = h * smooth(.012, -.030, d) + on * .012 * smooth(-.006, .006, d) * smooth(.09, .0, d)
        return h + (relief(c, P, N, F) if relief else 0)
    c.dress(paint, r, lambda c, P, N, F: c.memo_tones, triangles=triangles, clump=clump, quality=80)
    c.gloss = dict(rough=rough, fuzz=fuzz)


def fins(c, color, edge, back=(.16, -.20, .20), arm=.30, belly=True, anal=True, tail=(.34, .30), fork=.55, glow=.08, soft=None, arm_rays=6, second=None, second_edge=None, low=None):
    """The usual set. `back`: from z, to z, height; `tail`: height, length; `fork`: how deep the cut."""
    z, w, h, y = c.prof
    o = np.argsort(z)
    top = lambda q: float(np.interp(q, z[o], (y + h)[o]))
    bot = lambda q: float(np.interp(q, z[o], (y - h)[o]))
    mid = lambda q: float(np.interp(q, z[o], y[o]))
    two, edge2 = second or color, second_edge or edge
    if back:
        a, b, t = back
        fin(c, [(0, top(a) - .02, a), (0, top((a + b) / 2) - .02, (a + b) / 2), (0, top(b) - .02, b)], [(0, top(a) + t * .75, a - .10), (0, top(a) + t, (a + b) / 2 - .14), (0, top(b) + t * .45, b - .16)], place((a + b) / 2), color, edge, 8, glow=glow)
    if arm:
        x = float(np.interp(.17, z[o], w[o])) * .93
        yy = mid(.17) - float(np.interp(.17, z[o], h[o])) * .38
        fin(c, [(x, yy + .015, .20), (x, yy - .01, .12)], [(x + arm * .80, yy - .05, .17), (x + arm, yy - .09, -.02), (x + arm * .62, yy - .10, -.13)], 'wingL', two, edge2, arm_rays, mirror=True, glow=glow, curl=.02)
    if belly:
        fin(c, [(.07, bot(-.10) + .03, -.08), (.065, bot(-.17) + .03, -.17)], [(.17, bot(-.14) - .12, -.14), (.15, bot(-.2) - .11, -.29)], 'tail', two, edge2, 5, mirror=True, glow=glow)
    if anal:
        a, b, t = low or (-.38, -.52, .13)
        fin(c, [(0, bot(a) + .02, a), (0, bot(b) + .02, b)], [(0, bot(a) - t, a - .09), (0, bot(b) - t * .75, b - .13)], 'tip', two, edge2, 5 if t < .2 else 8, glow=glow)
    if tail:
        t, l = tail
        e, r = float(z.min()), float(np.interp(z.min() + .02, z[o], h[o]))
        m = mid(e)
        for s in (1, -1):
            fin(c, [(0, m + s * r * .85, e + .035), (0, m + s * .004, e + .01)], [(.012 * s, m + s * t, e - l), (0, m + s * t * .62, e - l * (1 - fork * .35)), (0, m + s * t * .04, e - l * (1 - fork))], 'end', color, edge, 7, glow=glow, curl=.02 * s)


def done(c):
    c.save(OUT, **c.gloss)


def two_eyes(c, r, iris, lid, look=(.80, .22, .56), tall=1.12, **k):
    c.eye(look, r, r * tall, iris, lid, bulge=k.pop('bulge', .45), **k)


# ---------------------------------------------------------------- of the river, the pond and the ice

SALMON = [(.62, .05, .06, .0), (.52, .115, .135, .0), (.30, .165, .205, .0), (.05, .175, .225, .0), (-.25, .13, .175, .005), (-.50, .07, .095, .01), (-.70, .045, .075, .015)]


def salmon(name, back, flank, belly, fin_color, fin_edge, marks, iris='#5a4a2a', slim=1., line=None, second=None, second_edge=None, hook=0.):
    c = trunk(start(name), [(z, w * slim, h * slim, y) for z, w, h, y in SALMON])
    c.ball((0, .02 * slim, .38), (.145 * slim, .165 * slim, .20), 'head', .06, 'head')
    if hook:
        c.ball((0, -.055, .615), (.045, .035, .05), 'head', .03, 'head')
    gill(c, .22)
    mouth(c, -.035, .640, .085, .018)
    finish(c, skin(back, flank, belly, .036, .10, marks, line, cheek=(.14, -.055, .42)), .036, .005, rough=.26)
    two_eyes(c, .067, iris, flank)
    fins(c, fin_color, fin_edge, (.10, -.12, .19), .26, tail=(.27, .30), fork=.50, second=second, second_edge=second_edge)
    a = .19 * slim
    c.leaf((0, a * .60, -.42), (0, a * .60 + .10, -.52), .035, (1, 0, 0), rgb(fin_color), 'tip', n=5, fold=0, thick=.014, edge=fin_edge)
    done(c)


def dots(P, seed, freq, size, where):
    """Round dots scattered on the skin."""
    from scipy.spatial import cKDTree
    rng = np.random.default_rng(seed)
    pool = P[rng.permutation(len(P))[:4000]]
    keep = []
    for p in pool:
        if all(((p - q) ** 2).sum() > freq ** 2 for q in keep):
            keep.append(p)
    keep = np.array(keep)
    d, i = cKDTree(keep).query(P)
    r = size * (.6 + .7 * rng.random(len(keep)))[i]
    return smooth(1.12, .9, d / r) * where


def parr(P, s, n=7):
    """The dark ovals on the side of the young trout."""
    z = (P[:, 2] + .62) / .80 * n
    i = np.floor(z)
    e = np.sqrt(((z - i - .5) / .30) ** 2 + ((s - .02) / .42) ** 2)
    return smooth(1.15, .80, e) * (i >= 0) * (i < n)


def yamame():
    def marks(c, k, P, N, F, s, col, light):
        col = mix(col, rgb('#ffc0b0'), smooth(.32, .05, np.abs(s)) * .45 * (P[:, 2] < .2))
        col = mix(col, rgb('#3f6582'), parr(P, s) * .72)
        return mix(col, rgb('#1f3440'), dots(P, 3, .060, .014, smooth(.25, .45, s))), light
    salmon('yamame', '#4f7f7c', '#cfdfd8', '#fffdf4', '#d9c79a', '#fff2cf', marks)


def amago():
    def marks(c, k, P, N, F, s, col, light):
        col = mix(col, rgb('#46708a'), parr(P, s) * .62)
        col = mix(col, rgb('#1f3440'), dots(P, 3, .066, .013, smooth(.4, .6, s)))
        return mix(col, rgb('#ef4438'), dots(P, 8, .072, .018, smooth(-.35, -.2, s) * smooth(.62, .5, s) * (P[:, 2] < .22))), light
    salmon('amago', '#4d7f94', '#dfe3cf', '#fffaf0', '#f2a27c', '#ffe2c8', marks)


def iwana():
    def marks(c, k, P, N, F, s, col, light):
        col = mix(col, rgb('#ffa25a'), smooth(-.35, -.6, s) * .8 * (P[:, 2] < .3))
        return mix(col, rgb('#fff3c8'), dots(P, 5, .070, .019, smooth(-.45, -.25, s))), light
    salmon('iwana', '#2f5360', '#5d8a88', '#ffe6c0', '#e8743c', '#ffffff', marks, second='#e8743c', slim=1.04)


def sakura_masu():
    def marks(c, k, P, N, F, s, col, light):
        w = np.sin(P[:, 2] * 27 + (noise(P, 5) - .5) * 4)
        col = mix(col, rgb('#f0608c'), smooth(.25, .8, w) * smooth(.75, .2, np.abs(s)) * (P[:, 2] < .2) * .75)
        # Petals fallen on its side.
        rng = np.random.default_rng(4)
        for i in range(12):
            at = np.array([0, rng.uniform(-.08, .15), rng.uniform(-.5, .18)])
            a = rng.uniform(0, 6)
            u, v = (P[:, 2] - at[2]) * np.cos(a) + (P[:, 1] - at[1]) * np.sin(a), -(P[:, 2] - at[2]) * np.sin(a) + (P[:, 1] - at[1]) * np.cos(a)
            e = np.sqrt((u / .036) ** 2 + (v / (.022 * (1 + .5 * u / .036))) ** 2)
            col = mix(col, rgb('#ffe9f1'), smooth(1.1, .85, e) * (np.abs(P[:, 0]) > .05))
        return col, light
    salmon('sakura_masu', '#a8527c', '#f7b8c8', '#fff4f4', '#e8779c', '#ffe1ea', marks, iris='#8a3a5a', slim=1.10, hook=1)


def wakasagi():
    def marks(c, k, P, N, F, s, col, light):
        z = P[:, 2]
        col = mix(col, rgb('#ffffff'), smooth(.20, .05, np.abs(s - .08)) * (z < .3) * .9)
        light = smooth(.09, .03, np.abs(s - .08)) * (z < .25) * (z > -.68) * .55
        return mix(col, rgb('#bff2ff'), light), light
    salmon('wakasagi', '#7fa6bf', '#d9eaf2', '#ffffff', '#e2f3fa', '#ffffff', marks, iris='#5a8aa8', slim=.78)


def ayu():
    def marks(c, k, P, N, F, s, col, light):
        d = np.sqrt(((P[:, 2] - .12) / .085) ** 2 + ((s - .12) / .34) ** 2)
        col = mix(col, rgb('#ffd21f'), smooth(1.15, .75, d))
        return mix(col, rgb('#ffe9a0'), smooth(.35, .2, np.abs(s + .1)) * .3), light
    salmon('ayu', '#667a3c', '#c3cf8f', '#fffbe4', '#f2b04a', '#fff0b8', marks, slim=.92)


def medaka():
    c = trunk(start('medaka'), [(.56, .07, .07, .03), (.44, .15, .16, .015), (.22, .19, .235, -.02), (.0, .175, .25, -.03), (-.26, .115, .165, .01), (-.50, .06, .09, .03), (-.68, .042, .070, .035)])
    c.ball((0, .02, .36), (.175, .17, .18), 'head', .06, 'head')
    gill(c, .17)
    mouth(c, .012, .625, .06, .012)

    def marks(c, k, P, N, F, s, col, light):
        light = smooth(.70, .95, s) * (P[:, 2] < .25) * .35
        return mix(col, rgb('#fff6c0'), light), light
    finish(c, skin('#f08a2c', '#ffc565', '#fff6da', .058, .20, marks, cheek=(.16, -.06, .38)), .058)
    two_eyes(c, .092, '#3f8ac0', '#ffc565', (.80, .16, .58))
    fins(c, '#ffb85a', '#fff3cf', (-.22, -.42, .17), .27, tail=(.25, .30), fork=.02, low=(-.14, -.46, .15))
    done(c)


def carp():
    c = trunk(start('carp'), [(.62, .08, .075, -.03), (.50, .16, .165, -.01), (.28, .215, .245, .0), (.02, .225, .285, .015), (-.26, .165, .20, .01), (-.50, .085, .115, .01), (-.70, .055, .085, .02)])
    c.ball((0, .0, .40), (.19, .18, .20), 'head', .07, 'head')
    c.ball((0, -.055, .60), (.082, .052, .055), 'head', .03, 'lip')
    gill(c, .22)
    mouth(c, -.062, .655, .062, .010)
    finish(c, skin('#5c6a3a', '#b99a4e', '#ffe2a8', .078, .42, cheek=(.18, -.07, .42)), .078, .016)
    two_eyes(c, .066, '#c88a2c', '#8f8a48')
    fins(c, '#8a5a34', '#e8a860', (.16, -.34, .19), .34, tail=(.34, .36), fork=.55, second='#d9743c', second_edge='#ffc890')
    whisk(c, '#f0c878')
    done(c)


def whisk(c, color, y=-.075, z=.60, long=1.):
    for a, b in (((.052, y, z), (.17 * long, y - .12 * long, z + .02)), ((.072, y - .01, z - .04), (.20 * long, y - .06 * long, z - .10))):
        a, b = np.array(a), np.array(b)
        c.pipe([a, (a + b) / 2 + [.02, -.045, .02], b], [.013, .010, .003], rgb(color), 'head', 5, 6, mirror=True)


def koi():
    c = trunk(start('koi'), [(.62, .08, .075, -.03), (.50, .155, .16, -.01), (.30, .205, .235, .0), (.02, .220, .262, .01), (-.26, .16, .195, .01), (-.50, .085, .115, .01), (-.70, .05, .078, .02)])
    c.ball((0, .02, .40), (.19, .185, .21), 'head', .08, 'head')
    c.ball((0, -.055, .60), (.080, .050, .055), 'head', .03, 'lip')
    gill(c, .23)
    mouth(c, -.062, .652, .060, .010)

    def marks(c, k, P, N, F, s, col, light):
        n = noise(P + 5.3, 3.4) - .5
        for color, wide, blots in (('#ee4630', .7, [((.02, .22, .44), (.13, .18, .15)), ((-.05, .22, .06), (.25, .24, .17)), ((.06, .16, -.34), (.20, .22, .16))]),
                                   ('#262636', .9, [((.13, .19, .24), (.07, .11, .06)), ((-.14, .15, -.14), (.08, .12, .06)), ((.02, .13, -.56), (.09, .09, .05))])):
            for at, r in blots:
                col = mix(col, rgb(color), smooth(1.06, .97, np.sqrt((((P - at) / r) ** 2).sum(1)) + n * wide))
        return col, light
    finish(c, skin('#ffffff', '#fffaf0', '#ffe9d0', .062, .20, marks, cheek=(.19, -.05, .42)), .062, .012)
    two_eyes(c, .070, '#6a4a2a', '#fffaf2')
    fins(c, '#fff6ea', '#ffffff', (.16, -.20, .23), .40, tail=(.37, .42), fork=.55, second='#ffd9c8', second_edge='#ffffff')
    whisk(c, '#ffe6cc')
    done(c)


def dragon_koi():
    c = trunk(start('dragon_koi'), [(.62, .08, .075, -.03), (.50, .155, .16, -.01), (.30, .205, .235, .0), (.02, .220, .262, .01), (-.26, .16, .195, .01), (-.50, .085, .115, .01), (-.70, .05, .078, .02)])
    c.ball((0, .02, .40), (.19, .185, .21), 'head', .08, 'head')
    c.ball((0, -.055, .60), (.080, .050, .055), 'head', .03, 'lip')
    for a, b, r in (((.17, .02, .28), (.33, .10, .06), .055), ((.17, -.05, .28), (.31, -.10, .10), .050)):
        c.cone(a, b, r, .006, 'head', .04, 'mane', mirror=True)
    gill(c, .23)
    mouth(c, -.062, .652, .060, .014)

    def marks(c, k, P, N, F, s, col, light):
        rows = overlap(P, N, F, .070, 1.05)
        gold = smooth(.45, .9, rows) * smooth(-.2, .3, s) * (P[:, 2] < .22)
        col = mix(col, rgb('#fff0a0'), gold * .7)
        n = noise(P + 2.3, 3.4) - .5
        for at, r in (((.0, .22, .42), (.12, .16, .13)), ((-.05, .22, -.02), (.24, .20, .13)), ((.05, .16, -.40), (.16, .2, .12))):
            col = mix(col, rgb('#d8341e'), smooth(1.06, .97, np.sqrt((((P - at) / r) ** 2).sum(1)) + n * .8))
        return mix(col, rgb('#fff6d0'), k.on('mane', soft=.03)), light
    finish(c, skin('#e89a1c', '#ffc93c', '#fff2c0', .070, .40, marks, cheek=(.19, -.05, .42)), .070, .016, rough=.22)
    two_eyes(c, .070, '#e8542c', '#ffc93c', slit=.35, roll=8)
    fins(c, '#ff8a2c', '#fff0a8', (.18, -.34, .27), .48, tail=(.44, .56), fork=.50, glow=.30)
    for a, b, r in (((.035, -.02, .63), (.10, .06, .74), .012), ((.10, .06, .74), (.27, .02, .66), .009), ((.27, .02, .66), (.36, .12, .50), .005)):
        c.pipe([a, b], [r, r * .7], rgb('#ffe27a'), 'head', 5, 3, glow=.25, mirror=True)
    whisk(c, '#ffe27a')
    h = c.head
    c.head = h + [0, -.13, -.02]
    antlers(c, False, '#c8741c', '#fff0b4', metal=.3, glow=.25)
    c.head = h
    c.blob((0, -.21, .56), .050, rgb('#bff4ff'), 'head', 9, 12, rough=.1, glow=.5)
    done(c)


def namazu():
    c = trunk(start('namazu', head=(0, .03, .34)), [(.58, .13, .055, -.02), (.46, .23, .13, -.01), (.28, .25, .19, .0), (.06, .19, .195, .0), (-.20, .115, .16, .01), (-.46, .06, .125, .02), (-.72, .03, .085, .03)])
    c.ball((0, .02, .36), (.235, .135, .21), 'head', .07, 'head')
    c.mouth = [(0, -.035, .640), (.09, -.045, .615), (.17, -.030, .54), (.225, .005, .45)]
    for a, b in zip(c.mouth, c.mouth[1:]):
        c.cone(a, b, .011, .011, 'head', .016, op=CUT, mirror=True)

    def marks(c, k, P, N, F, s, col, light):
        return mix(col, rgb('#8fa4c4'), smooth(.60, .72, noise(P, 8)) * smooth(-.1, .3, s) * .5), light
    finish(c, skin('#38465f', '#5f7593', '#f0ead2', 0, 0, marks, cheek=(.215, -.02, .40)), 0, rough=.16, relief=lambda c, P, N, F: (noise(P, 20) - .5) * .004)
    two_eyes(c, .052, '#e8b03a', '#4a5b78', (.62, .62, .48))
    fins(c, '#4f6382', '#a9bcd8', (.10, -.02, .15), .30, belly=False, tail=(.20, .26), fork=.06, low=(-.10, -.62, .15))
    for q in ([(.13, .02, .56), (.26, .10, .66), (.44, .05, .64), (.60, .14, .46)], [(.10, -.07, .56), (.19, -.16, .60), (.34, -.16, .52)]):
        c.pipe(q, np.linspace(.016, .003, len(q)), rgb('#8398b8'), 'head', 6, 12, mirror=True)
    done(c)


def kajika():
    c = trunk(start('kajika'), [(.60, .11, .07, -.03), (.48, .20, .15, -.02), (.26, .235, .20, .0), (.0, .165, .165, .0), (-.28, .10, .115, .0), (-.52, .058, .075, .01), (-.70, .042, .065, .01)])
    c.ball((0, .0, .38), (.215, .165, .21), 'head', .07, 'head')
    c.ball((.11, .12, .40), (.080, .070, .085), 'head', .05, 'head', mirror=True)
    c.mouth = [(0, -.045, .655), (.08, -.058, .625), (.155, -.040, .55), (.20, -.005, .47)]
    for a, b in zip(c.mouth, c.mouth[1:]):
        c.cone(a, b, .011, .011, 'head', .016, op=CUT, mirror=True)

    def marks(c, k, P, N, F, s, col, light):
        n = noise(P, 5) * .6 + noise(P, 13) * .4
        col = mix(col, rgb('#5a3f30'), smooth(.52, .62, n) * smooth(-.5, -.1, s) * .85)
        band = smooth(.35, .8, np.sin(P[:, 2] * 15 + 1.2)) * smooth(-.4, .1, s) * (P[:, 2] < .22)
        col = mix(col, rgb('#4a3228'), band * .7)
        return mix(col, rgb('#ffe0b0'), dots(P, 6, .085, .016, smooth(-.3, 0, s))), light
    finish(c, skin('#8a6547', '#b98f66', '#fff0d8', 0, 0, marks, cheek=(.20, -.03, .42)), 0, rough=.42, relief=lambda c, P, N, F: (noise(P, 24) - .5) * .008)
    two_eyes(c, .062, '#5aa06a', '#a07a55', (.60, .55, .58))
    fins(c, '#c08a55', '#ffe3b4', (-.14, -.44, .16), .42, tail=(.17, .24), fork=.0, low=(-.20, -.46, .11), arm_rays=9)
    fin(c, [(0, .18, .14), (0, .15, -.08)], [(0, .30, .10), (0, .32, -.01), (0, .22, -.13)], 'body', '#a86f42', '#ffd9a0', 6)
    done(c)


def sawagani():
    """The little red crab of the clear streams."""
    c = start('sawagani', head=(0, .05, .16), arm=(.30, .0, .20), hand=(.42, .06, .42), size=.50)
    c.ball((0, .02, .0), (.42, .22, .34), 'body', .05, 'shell')
    c.ball((0, .10, .06), (.32, .18, .26), 'body', .08, 'shell')
    c.ball((0, -.09, .02), (.32, .14, .26), 'body', .06, 'under')
    for s in (.10, .20, .29):
        c.cone((s, .06, .335 - s * .32), (s + .01, .085, .39 - s * .40), .030, .008, 'body', .02, 'shell', mirror=True)
    c.cone((.13, .12, .24), (.155, .27, .31), .038, .046, 'head', .03, 'stalk', mirror=True)
    c.ball((.16, .31, .33), (.082, .082, .080), 'head', .02, 'stalk', mirror=True)
    # Claws: the arm, the hand and two fingers.
    c.chain([(.33, -.02, .18), (.50, .02, .30), (.44, .06, .46)], [.075, .070, .085], ['wingL', 'wingLb'], .03, 'claw', mirror=True)
    c.ball((.41, .10, .55), (.115, .125, .135), 'wingLb', .03, 'claw', mirror=True)
    c.chain([(.46, .14, .64), (.42, .16, .76), (.34, .13, .82)], [.060, .046, .010], ['wingLb'], .02, 'claw', mirror=True)
    c.chain([(.34, .07, .64), (.29, .06, .73), (.29, .09, .80)], [.045, .034, .008], ['wingLb'], .02, 'claw', mirror=True)
    for i, a in enumerate((.35, -.05, -.45, -.85)):
        d = np.array([np.cos(a), 0, np.sin(a)])
        p = d * [.36, 1, .26]
        c.chain([p + [0, -.03, 0], p + d * .20 + [0, .10, 0], p + d * .36 + [0, -.06, 0], p + d * .42 + [0, -.21, 0]], [.055, .046, .034, .006], ['body'], .02, 'leg', mirror=True)
    c.mouth = [(0, -.035, .36), (.03, -.047, .36), (.06, -.042, .35), (.085, -.020, .34)]
    for a, b in zip(c.mouth, c.mouth[1:]):
        for z in (0, -.03):
            c.cone(np.array(a) + [0, 0, z], np.array(b) + [0, 0, z], .010, .010, 'body', .010, op=CUT, mirror=True)
    c.prof = np.array([1., -1]), np.array([.3, .3]), np.array([.24, .24]), np.array([0., 0])

    def marks(c, k, P, N, F, s, col, light):
        col = mix(col, rgb('#ffb08a'), k.on('under', soft=.03))
        col = mix(col, rgb('#ffcf9a'), smooth(.45, .85, P[:, 2]) * k.on('claw', soft=.03) * .95)
        col = mix(col, rgb('#ff9a6a'), k.on('leg', soft=.03) * smooth(-.02, -.16, P[:, 1]))
        col = mix(col, rgb('#b82a22'), smooth(.62, .74, noise(P, 7)) * k.on('shell', soft=.03) * .45)
        return mix(col, rgb('#ffd9a8'), dots(P, 4, .10, .014, k.on('shell', soft=.03) * (N[:, 1] > .3))), light
    finish(c, skin('#e0402e', '#ee5a3c', '#ff9a70', 0, 0, marks, cheek=(.20, .02, .30)), 0, rough=.24, triangles=5000, relief=lambda c, P, N, F: (noise(P, 26) - .5) * .008)
    c.eye((.10, .16, 1), .062, .068, '#5a2a2c', '#ee5a3c', origin=(.16, .31, .33), bulge=.45, only=('stalk',))
    done(c)


def kame():
    """The turtle, with grass on its shell when it is very old."""
    c = start('kame', head=(0, .10, .50), arm=(.26, -.06, .22), hand=(.42, -.10, .26), size=.56)
    c.ball((0, .02, -.10), (.37, .25, .44), 'body', .03, 'shell')
    c.ball((0, -.04, -.10), (.42, .085, .49), 'body', .03, 'rim')
    c.ball((0, -.09, -.08), (.33, .10, .40), 'body', .04, 'plate')
    c.chain([(0, -.02, .28), (0, .05, .44)], [.12, .12], ['body', 'head'], .05, 'skin')
    c.ball(c.head, (.175, .16, .185), 'head', .05, 'skin')
    c.ball(c.head + [0, -.04, .11], (.12, .085, .10), 'head', .05, 'skin')
    c.chain([(.26, -.07, .20), (.44, -.12, .30), (.60, -.14, .22)], [.095, .085, .020], ['wingL', 'wingLb'], .04, 'skin', mirror=True, squash=((0, 1, 0), .55))
    c.chain([(.24, -.07, -.40), (.37, -.12, -.52), (.42, -.14, -.63)], [.085, .070, .020], ['tail'], .04, 'skin', mirror=True, squash=((0, 1, 0), .6))
    c.cone((0, -.05, -.54), (0, -.05, -.70), .055, .008, 'tip', .04, 'skin')
    mouth(c, c.head[1] - .055, c.head[2] + .215, .085, .022)
    c.prof = np.array([1., -1]), np.array([.3, .3]), np.array([.24, .24]), np.array([0., 0])
    g = np.array([(0, .22), (0, -.08), (0, -.38), (.22, .09), (.22, -.24), (.36, .28), (.42, -.08), (.36, -.42), (.12, .44), (.12, -.60)])

    def cells(P):
        q = np.stack([np.abs(P[:, 0]), P[:, 2]], 1)
        d = np.sort(np.linalg.norm(q[:, None] - g[None], axis=2), 1)
        return d[:, 1] - d[:, 0], d[:, 0]

    def marks(c, k, P, N, F, s, col, light):
        e, d = cells(P)
        shell = k.on('shell', soft=.012, rough=.03) * (P[:, 1] > .0)
        sc = mix(np.tile(rgb('#4f8a4a'), (len(P), 1)), rgb('#a8c860'), smooth(.13, .03, d) * .8 + .2 * smooth(.4, .9, np.sin(d * 120)))
        col = mix(col, mix(sc, rgb('#2f5238'), smooth(.030, .012, e)), shell)
        col = mix(col, rgb('#d9b25a'), k.on('rim', soft=.012, rough=.03) * (1 - shell))
        col = mix(col, rgb('#fff0c0'), k.on('plate', soft=.02) * (N[:, 1] < -.3))
        stripes = smooth(.5, .8, np.sin(P[:, 1] * 60 + P[:, 2] * 14)) * k.on('skin', soft=.02) * smooth(.06, .2, np.abs(P[:, 0]))
        return mix(col, rgb('#f2dc78'), stripes * .55), light
    finish(c, skin('#5fa86a', '#86c47c', '#e6efb0', 0, 0, marks, cheek=(.145, .055, .58)), 0, rough=.42, triangles=5000,
           relief=lambda c, P, N, F: smooth(.02, 0, c.near(P, 'shell')) * smooth(0, .05, cells(P)[0]) * .022 + (noise(P, 26) - .5) * .006)
    two_eyes(c, .058, '#6a4a2a', '#86c47c', (.72, .28, .64), only=('skin',))
    c.blob(c.head + [.035, -.01, .20], (.010, .008, .008), rgb('#3f6a48'), 'head', 5, 6, mirror=True)
    for i in range(12):  # the long green hair of the turtles that live ten thousand years
        x, z = (i % 4 - 1.5) * .07, -.42 - (i // 4) * .06
        a = c.on_body(np.array([[x, 0, z]]), np.array([[0, 1., -.4]]), -.01, .5)[0]
        c.pipe([a, a + [x * .2, .02, -.12], a + [x * .5, -.03 - .02 * (i % 3), -.26 - .03 * (i % 2)]], [.017, .013, .002], rgb('#8fd06a' if i % 2 else '#5fae58'), 'tail', 5, 6)
    done(c)


def ebi():
    """The river shrimp."""
    c = start('ebi', head=(0, .06, .26), arm=(.10, -.10, .30), hand=(.18, -.16, .44), size=.54)
    p = curve(np.array([(0, .06, .40), (0, .09, .20), (0, .08, -.02), (0, .02, -.26), (0, -.10, -.46), (0, -.26, -.58)]), 9)
    r = [.105, .165, .178, .155, .138, .120, .100, .082, .058]
    for i in range(8):
        z = p[i][2]
        c.cone(p[i], p[i + 1], r[i], r[i + 1], (place(z), place(p[i + 1][2])), .02 if i > 2 else .06, 'shell', squash=((1, 0, 0), .80), flow=(0, 0, -1))
        if i > 2:
            c.cone(p[i] - (p[i + 1] - p[i]) * .1, p[i] + (p[i + 1] - p[i]) * .55, r[i] * 1.10, r[i] * .98, place(z), .012, 'plate', squash=((1, 0, 0), .82))
    c.cone((0, .17, .30), (0, .24, .60), .045, .006, 'head', .04, 'shell')
    for i in range(3):
        c.cone((0, .20 + i * .022, .38 + i * .07), (0, .255 + i * .02, .41 + i * .07), .016, .003, 'head', .01, 'shell')
    c.mouth = [(0, -.005, .505), (.02, -.012, .50), (.04, -.010, .49), (.06, .006, .47)]
    c.prof = np.array([1., -1]), np.array([.15, .15]), np.array([.16, .16]), np.array([.06, .06])

    def marks(c, k, P, N, F, s, col, light):
        band = smooth(.35, .85, np.sin(P[:, 2] * 40 + P[:, 1] * 22))
        col = mix(col, rgb('#f0583c'), band * .75 * (P[:, 2] < .20))
        col = mix(col, rgb('#ffe9d8'), smooth(.02, -.10, P[:, 1] - .05 + (P[:, 2] < -.2) * (P[:, 2] + .2) * -.55) * .7)
        return mix(col, rgb('#ffffff'), dots(P, 5, .07, .010, (P[:, 2] > .0) * 1.) * .7), light
    finish(c, skin('#f27a55', '#ffa884', '#ffe6d4', 0, 0, marks, cheek=(.115, .02, .34)), 0, rough=.20, relief=lambda c, P, N, F: (noise(P, 26) - .5) * .005)
    for a in ((.095, .13, .40),):
        c.pipe([(.06, .10, .36), a], [.024, .020], rgb('#ffa884'), 'head', 7, 3, mirror=True)
    c.eye((.9, .15, .45), .058, .062, '#4a2a3c', '#ffa884', origin=(.05, .10, .34), bulge=.5, only=('shell',))
    for q, w in (([(.03, .06, .47), (.14, .18, .74), (.30, .26, .62), (.40, .30, .20), (.42, .20, -.3)], .011), ([(.02, .05, .48), (.07, .20, .80), (.20, .38, .80)], .008)):
        c.pipe(q, np.linspace(w, .002, len(q)), rgb('#ff8a68'), 'head', 5, 18, mirror=True)
    for i in range(4):
        z = .24 - i * .10
        c.pipe([(.07, -.05, z), (.17, -.17, z + .06), (.15, -.30, z + .02)], [.017, .012, .003], rgb('#ff9a78'), 'body' if i else 'wingL', 5, 7, mirror=True)
    c.pipe([(.08, -.05, .32), (.20, -.13, .46), (.16, -.12, .64)], [.020, .018, .016], rgb('#ff8a68'), 'wingL', 6, 8, mirror=True)
    for s in (.014, -.014):
        c.pipe([(.16, -.12, .63), (.155 + s * 2, -.12 + s, .70), (.155 + s, -.12, .76)], [.014, .011, .003], rgb('#ff6a4a'), 'wingL', 6, 5, mirror=True)
    for i in range(4):
        z = -.12 - i * .10
        j = p[np.abs(p[:, 2] - z).argmin()]
        c.leaf(j + [.05, -.11, 0], j + [.09, -.23, -.05], .035, (1, 0, .2), rgb('#ffc0a4'), place(z), n=5, mirror=True)
    e = p[-1]
    for a in (0, .5, 1.0):
        d = unit(np.array([np.sin(a) * .9, -.55, -.75]))
        c.leaf(e + [0, .02, .02], e + d * (.26 if a else .22), .055, (0, .7, -.6), rgb('#f0583c'), 'end', n=6, edge='#ffd0b4', mirror=bool(a), fold=.1)
    done(c)


def hotaru_ika():
    """The firefly squid: it lights up the bay on spring nights."""
    c = start('hotaru_ika', head=(0, .0, .20), arm=(.14, .0, -.62), hand=(.26, .02, -.74), size=.56)
    trunk(c, [(.30, .13, .13, 0), (.16, .165, .165, 0), (.04, .15, .15, 0), (-.02, .185, .185, 0), (-.30, .195, .195, 0), (-.62, .125, .125, 0), (-.92, .015, .015, 0)], .03, 'mantle')
    c.ball((0, 0, .19), (.165, .150, .14), 'head', .04, 'head')
    c.mouth = [(0, -.055, .335), (.02, -.064, .33), (.04, -.058, .32), (.055, -.042, .31)]

    def marks(c, k, P, N, F, s, col, light):
        a = dots(P, 5, .085, .017, np.ones(len(P)))
        light = np.maximum(a, smooth(-.80, -.90, P[:, 2]))
        col = mix(col, rgb('#ff8ab0'), smooth(.55, .7, noise(P, 9)) * .35)
        col = mix(col, rgb('#ffffff'), smooth(.028, .010, np.abs(P[:, 2] + .01)) * .6)
        return mix(col, rgb('#7ff2ff'), light), light
    finish(c, skin('#7a3fa8', '#b06ad0', '#f2c8f0', 0, 0, marks, cheek=(.13, -.03, .26)), 0, rough=.16, relief=lambda c, P, N, F: (noise(P, 22) - .5) * .004)
    two_eyes(c, .080, '#2f8fd8', '#b06ad0', (.86, .10, .46), only=('head', 'mantle'))
    fin(c, [(.10, .02, -.42), (.09, .02, -.62), (.03, .02, -.84)], [(.34, .05, -.46), (.42, .04, -.70), (.12, .02, -.98)], 'wingL', '#b06ad0', '#9ff2ff', 8, mirror=True, glow=.2, curl=.03)
    rng = np.random.default_rng(2)
    for i in range(8):
        a = (i + .5) / 8 * 2 * np.pi
        d = np.array([np.sin(a), np.cos(a), 0])
        o = d * .085 + [0, 0, .28]
        long = i in (2, 5)
        q = np.array([o, o + d * .10 + [0, 0, .12], o + d * (.13 + .03 * (i % 2)) + [0, -.03, .28], o + d * .10 + [d[0] * .06, -.02, .40 if not long else .58]])
        c.pipe(q, [.042, .032, .022, .005], rgb('#a058c4'), 'head', 7, 11, rough=.25)
        c.blob(q[-1], .020 if not long else .032, rgb('#7ff2ff'), 'head', 6, 8, glow=.95)
        for t in (.35, .6):
            c.blob(curve(q, 20)[int(t * 19)] + d * -.024, .010, rgb('#ffe0f4'), 'head', 5, 6)
    done(c)


# ---------------------------------------------------------------- of the sky, from the shore of the island

def awa():
    """The bubble fish: round as a bubble, and it makes them."""
    c = start('awa', head=(0, .02, .22), arm=(.38, -.02, .10), hand=(.52, -.06, .05), size=.60)
    c.ball((0, 0, .0), (.46, .44, .46), 'body', .05, 'body')
    c.ball((0, .02, .16), (.40, .38, .36), 'head', .10, 'body')
    c.cone((0, .02, -.36), (0, .03, -.62), .15, .070, ('tail', 'end'), .12, 'body')
    c.cone((0, -.07, .46), (0, -.07, .55), .082, .070, 'head', .04, 'lip')
    c.ball((0, -.07, .60), (.036, .040, .06), 'head', .02, 'hole', op=CUT)
    c.prof = np.array([.6, .3, 0, -.4, -.7]), np.array([.2, .4, .46, .2, .06]), np.array([.2, .4, .45, .2, .07]), np.array([0, 0, 0, .02, .03])
    rng = np.random.default_rng(3)
    a = np.pi * (3 - 5 ** .5)
    for i in range(46):
        y = 1 - (i + .5) / 46 * 2
        d = np.array([np.cos(i * a) * np.sqrt(1 - y * y), y, np.sin(i * a) * np.sqrt(1 - y * y)])
        if d[2] < .45 and d[2] > -.86:
            c.cone(d * [.42, .41, .42], d * [.545, .53, .545] + [0, 0, -.045], .040, .005, 'body', .035, 'thorn')

    def marks(c, k, P, N, F, s, col, light):
        col = mix(col, rgb('#ff9ab0'), k.on('lip', soft=.03) * (P[:, 2] > .46))
        col = mix(col, rgb('#8a3a5a'), smooth(1.1, .8, np.sqrt((P[:, 0] / .036) ** 2 + ((P[:, 1] + .07) / .040) ** 2)) * (P[:, 2] > .4))
        col = mix(col, rgb('#ffffff'), smooth(.055, .012, k.near('thorn') + .045 * (np.linalg.norm(P / [1, 1, 1], axis=1) < .47)) * .8)
        spots = dots(P, 5, .16, .045, smooth(.15, .4, s) * (P[:, 2] < .30))
        return mix(col, rgb('#2f9ec8'), spots * .7), light
    finish(c, skin('#4fc3e0', '#93e2f0', '#ffffff', 0, 0, marks, cheek=(.30, -.09, .30), shadow=.30), 0, rough=.18, triangles=5500)
    two_eyes(c, .105, '#2f7fb8', '#93e2f0', (.66, .22, .72), bulge=.35, only=('body',))
    for q in (1,):
        fin(c, [(.41, .03, .10), (.42, -.06, .04)], [(.62, .08, .06), (.66, -.04, -.06), (.56, -.14, -.08)], 'wingL', '#ffc0d0', '#ffffff', 6, mirror=True, glow=.12)
        fin(c, [(0, .43, -.06), (0, .37, -.22)], [(0, .60, -.14), (0, .60, -.28), (0, .46, -.38)], 'body', '#ffc0d0', '#ffffff', 6, glow=.12)
        for s in (1, -1):
            fin(c, [(0, .03 + s * .06, -.60), (0, .03, -.63)], [(0, .03 + s * .25, -.84), (0, .03 + s * .14, -.94), (0, .03, -.88)], 'end', '#ffc0d0', '#ffffff', 6, glow=.12)
    for x, y, z, r in ((.12, .10, .78, .070), (-.10, .22, .84, .045), (.05, .36, .76, .058), (.30, .50, .10, .060), (-.34, .46, -.05, .045), (-.48, .30, .25, .036)):
        bubble(c, (x, y, z), r, 'body')
    done(c)


def kirisame():
    """The fish of the drizzle: a streamlined body, drops that follow it."""
    c = trunk(start('kirisame'), [(.66, .03, .035, .0), (.54, .09, .11, .0), (.32, .14, .185, .0), (.05, .15, .205, .0), (-.25, .11, .15, .005), (-.52, .055, .075, .01), (-.72, .036, .06, .015)])
    c.ball((0, .01, .40), (.13, .15, .19), 'head', .06, 'head')
    gill(c, .20)
    mouth(c, -.03, .660, .075, .02)

    def marks(c, k, P, N, F, s, col, light):
        z = P[:, 2]
        rain = smooth(.80, .92, noise(P * [40, 40, 5], 1)) * smooth(-.4, 0, s) * (z < .25)
        light = np.maximum(rain, dots(P, 6, .10, .017, smooth(.1, .3, s) * (z < .3))) * .8
        col = mix(col, rgb('#dff3ff'), smooth(.25, .10, np.abs(s + .05 + .18 * np.sin(z * 14))) * .55)
        return mix(col, rgb('#bfeaff'), light), light
    finish(c, skin('#1f5fc0', '#5fa2ee', '#f4fbff', .044, .16, marks, cheek=(.125, -.05, .42)), .044, .008, rough=.20)
    two_eyes(c, .062, '#1f4f9a', '#5fa2ee')
    fins(c, '#2f78d8', '#dff3ff', (.16, -.22, .28), .36, tail=(.38, .40), fork=.62, glow=.18)
    for x, y, z, r in ((.20, .26, -.10, .034), (-.22, .20, -.35, .028), (.16, -.24, -.55, .030), (-.12, .34, -.62, .024), (.24, .05, -.80, .026), (-.20, -.12, -.95, .022), (.05, .28, -.95, .028)):
        c.blob((x, y, z), (r * .8, r * .8, r), rgb('#a8dcff'), 'body', 8, 10, rough=.08, glow=.35)
        c.pipe([(x, y, z - r * .3), (x, y + .01, z - r * 3.2)], [r * .72, .001], rgb('#cfeeff'), 'body', 8, 4, rough=.08, glow=.35)
    done(c)


def takeuo():
    """The bamboo fish: a cane with leaves for fins."""
    c = start('takeuo', head=(0, .02, .42), arm=(.15, -.06, .20), hand=(.28, -.12, .12), size=.56)
    zs = [.36, .12, -.12, -.36, -.58, -.76]
    rs = [.185, .180, .165, .145, .120, .095]
    for i in range(5):
        b = place((zs[i] + zs[i + 1]) / 2)
        c.cone((0, 0, zs[i]), (0, 0, zs[i + 1]), rs[i], rs[i + 1], (place(zs[i]), place(zs[i + 1])), .02, 'cane')
        c.ball((0, 0, zs[i + 1]), (rs[i + 1] * 1.13, rs[i + 1] * 1.13, .026), place(zs[i + 1]), .018, 'knot')
    c.ball((0, .02, .44), (.205, .195, .20), 'head', .05, 'cane')
    c.ball((0, -.05, .60), (.085, .055, .06), 'head', .04, 'lip')
    mouth(c, -.055, .665, .065, .014)
    c.prof = np.array([1., -1]), np.array([.17, .10]), np.array([.19, .12]), np.array([0., 0])

    def marks(c, k, P, N, F, s, col, light):
        long = strands(P, F * 0 + [0, 0, -1], .018, .6)
        col = col * (1 - .14 * smooth(.45, .8, long) * (P[:, 2] < .36))[:, None]
        ringed = k.on('knot', soft=.012, rough=0) * (P[:, 2] < .30)
        col = mix(col, rgb('#fff6c8'), ringed)
        near = np.min(np.abs(P[:, 2:3] - np.array(zs[1:])[None]), 1)
        col = mix(col, rgb('#3f7a2c'), smooth(.075, .035, near) * (1 - ringed) * .55 * (P[:, 2] < .30))
        return col, light
    finish(c, skin('#55a032', '#8ccc4c', '#e9f7a8', 0, 0, marks, cheek=(.19, -.05, .50)), 0, rough=.26, relief=lambda c, P, N, F: (strands(P, F * 0 + [0, 0, -1], .018, .6) - .5) * .008 * (P[:, 2] < .36))
    two_eyes(c, .078, '#4a6a1c', '#8ccc4c', (.78, .24, .58), only=('cane',))
    G, E = rgb('#4f9a34'), '#c8f07a'
    for a, b, w, bone in (((0, .17, .10), (0, .52, -.12), .060, 'body'), ((0, .16, .02), (0, .42, -.30), .050, 'body'), ((0, .13, -.30), (0, .34, -.52), .045, 'tail'), ((0, -.14, -.25), (0, -.33, -.48), .045, 'tail')):
        c.leaf(a, b, w, (1, 0, 0), G, bone, n=8, edge=E, fold=.25, thick=.014)
    for a, b, w in (((.16, -.05, .22), (.50, -.13, .06), .055), ((.16, -.06, .18), (.42, -.24, .0), .048)):
        c.leaf(a, b, w, (0, 1, .1), G, 'wingL', n=8, edge=E, fold=.25, thick=.014, mirror=True)
    e = np.array([0, 0, -.77])
    for a, l in ((.95, .36), (.42, .42), (-.12, .36), (-.75, .36)):
        c.leaf(e + [0, 0, .03], e + np.array([0, np.sin(a), -np.cos(a)]) * l, .058, (1, 0, 0), G, 'end', n=8, edge=E, fold=.25, thick=.014)
    p = np.array([(0, .20, .40), (.02, .34, .38), (.09, .42, .42)])
    c.pipe(p, [.014, .010, .006], rgb('#6fb83e'), 'head', 6, 8)
    for s, l in ((1, .12), (-.4, .10)):
        c.leaf(p[-1], p[-1] + [s * l, .05, .03], .028, (0, 1, 0), G, 'head', n=6, edge=E)
    done(c)


def chochin():
    """The lantern fish: paper with ribs, and a light it carries in front of itself."""
    c = start('chochin', head=(0, .02, .40), arm=(.34, -.04, .05), hand=(.48, -.10, .0), size=.60)
    zs = np.linspace(.32, -.42, 9)
    c.ball((0, 0, -.05), (.43, .43, .44), 'body', .02, 'paper')
    c.ball((0, 0, .335), (.250, .250, .055), 'head', .012, 'cap')
    c.ball((0, 0, -.465), (.175, .175, .050), 'tail', .012, 'cap')
    c.ball((0, .01, .42), (.218, .208, .185), 'head', .02, 'face')
    c.cone((0, .0, -.50), (0, .01, -.68), .085, .055, ('tip', 'end'), .05, 'stem')
    mouth(c, -.055, .600, .090, .030)
    c.prof = np.array([1., -1]), np.array([.4, .4]), np.array([.4, .4]), np.array([0., 0])

    def marks(c, k, P, N, F, s, col, light):
        paper = k.on('paper', soft=.012, rough=.02)
        rib = smooth(.016, .006, np.min(np.abs(P[:, 2:3] - zs[None]), 1))
        glow = mix(np.tile(rgb('#ff6a2c'), (len(P), 1)), rgb('#ffc45a'), smooth(.45, -.35, P[:, 1]) * .9)
        glow = mix(glow, rgb('#b8281c'), rib)
        # A round sign with a wave, on each side.
        r = np.hypot(P[:, 1] - .02, P[:, 2] + .06)
        sign = smooth(.017, .009, np.abs(r - .155)) + smooth(.017, .009, np.abs(P[:, 1] - .02 - .045 * np.sin((P[:, 2] + .06) * 26))) * (r < .14) + smooth(.017, .009, np.abs(P[:, 1] + .045 - .045 * np.sin((P[:, 2] + .06) * 26))) * (r < .14)
        glow = mix(glow, rgb('#fff6dc'), np.clip(sign, 0, 1) * (np.abs(P[:, 0]) > .2))
        col = mix(col, glow, paper)
        col = mix(col, rgb('#2f2028'), k.on('cap', soft=.010, rough=0))
        col = mix(col, rgb('#ffe3b8'), k.on('face', soft=.010, rough=0) * (P[:, 2] > .38))
        light = paper * (1 - rib) * .75
        return mix(col, rgb('#d8402c'), k.on('stem', soft=.02) * (P[:, 2] < -.5)), light
    finish(c, skin('#ff8a3c', '#ffb35c', '#ffd98a', 0, 0, marks, cheek=(.165, -.045, .52)), 0, rough=.55, triangles=5500, relief=lambda c, P, N, F: smooth(.020, 0, c.near(P, 'paper')) * smooth(0, .030, np.min(np.abs(P[:, 2:3] - zs[None]), 1)) * .014)
    two_eyes(c, .078, '#8a3a1c', '#ffe3b8', (.66, .24, .72), only=('face',))
    fin(c, [(.38, .02, .06), (.38, -.06, -.02)], [(.62, .03, .0), (.66, -.10, -.12), (.52, -.17, -.12)], 'wingL', '#d8402c', '#ffc45a', 6, mirror=True, glow=.2)
    for s in (1, -1):
        fin(c, [(0, .01 + s * .05, -.66), (0, .01, -.69)], [(0, .01 + s * .27, -.94), (0, .01 + s * .16, -1.03), (0, .01, -.94)], 'end', '#d8402c', '#ffc45a', 6, glow=.2)
    fin(c, [(0, .42, -.02), (0, .36, -.22)], [(0, .58, -.10), (0, .60, -.24), (0, .46, -.38)], 'body', '#d8402c', '#ffc45a', 6, glow=.2)
    c.pipe([(0, .22, .38), (0, .46, .48), (0, .50, .68), (0, .40, .78)], [.020, .016, .013, .010], rgb('#3b2a2a'), 'head', 7, 16)
    c.blob((0, .32, .78), (.072, .085, .072), rgb('#ffe58a'), 'head', 10, 14, glow=1.)
    for y in (.405, .235):
        c.blob((0, y, .78), (.040, .014, .040), rgb('#3b2a2a'), 'head', 5, 10)
    c.pipe([(0, .23, .78), (0, .14, .78)], [.010, .016], rgb('#e8402c'), 'head', 6, 3)
    done(c)


def raigyo():
    """The thunder fish."""
    c = trunk(start('raigyo'), [(.66, .035, .04, .0), (.54, .11, .115, .0), (.32, .16, .19, .0), (.05, .16, .205, .0), (-.25, .12, .16, .0), (-.52, .06, .09, .01), (-.72, .042, .07, .015)])
    c.ball((0, .01, .40), (.15, .155, .19), 'head', .06, 'head')
    c.cone((.10, .11, .46), (.17, .15, .34), .040, .030, 'head', .04, 'head', mirror=True)
    gill(c, .20)
    mouth(c, -.035, .660, .10, .026)

    def marks(c, k, P, N, F, s, col, light):
        z = P[:, 2]
        for z0 in (.14, -.08, -.30, -.50):
            q = z - z0
            y = P[:, 1]
            zig = np.interp(y, [-.16, -.05, -.035, .06, .075, .19], [-.055, -.005, -.050, .010, -.035, .035])
            w = np.interp(y, [-.16, -.04, .10, .19], [.003, .017, .021, .008])
            light = np.maximum(light, smooth(1.2, .85, np.abs(q - zig) / w) * (np.abs(y) < .185))
        return mix(col, rgb('#fff07a'), light), light
    finish(c, skin('#36289a', '#6a55dc', '#ffe98a', .050, .16, marks, cheek=(.14, -.045, .44)), .050, .010, rough=.20)
    two_eyes(c, .064, '#ffd21f', '#6a55dc', slit=.6, roll=14)
    fins(c, '#8f78ff', '#fff07a', None, .36, tail=(.38, .40), fork=.60, glow=.30)
    for i, (z, h, l) in enumerate(((.18, .26, .16), (.04, .34, .20), (-.12, .27, .18), (-.27, .19, .14))):
        fin(c, [(0, .185 - i * .012, z), (0, .175 - i * .015, z - .13)], [(0, .19 + h, z - l), (0, .19 + h * .45, z - l - .02), (0, .20, z - .17)], place(z - .06), '#8f78ff', '#fff07a', 4, glow=.35)
    for q in ([(.05, -.03, .62), (.15, -.08, .70), (.20, .0, .62), (.31, -.04, .60), (.33, .05, .50)],):
        c.pipe(q, [.013, .012, .010, .007, .003], rgb('#fff07a'), 'head', 5, 9, glow=.6, mirror=True)
    for at, t in (((.27, .22, .10), .4), ((-.27, .10, -.40), 2.4), ((.24, -.16, -.62), 1.2)):
        z = np.array([(0, .09, 0), (.035, .015, 0), (-.018, .010, 0), (.022, -.085, 0)])
        r = np.array([[np.cos(t), 0, np.sin(t)], [0, 1, 0], [-np.sin(t), 0, np.cos(t)]])
        q = np.concatenate([np.linspace(a, b, 4)[:-1] for a, b in zip(z, z[1:])] + [z[-1:]]) @ r.T + at
        V, T = tube(q, np.array([.004, .012, .017, .018, .017, .016, .015, .010, .005, .001])[:len(q)], 5)
        c.plain(V, facing(V, T, lambda m: m - q[np.argmin(np.linalg.norm(m[:, None] - q[None], axis=2), 1)]), rgb('#fff07a'), 'body', glow=.9)
    done(c)


def hanabira():
    """The petal fish: a cherry blossom for a tail."""
    c = trunk(start('hanabira', size=.60), [(.52, .05, .06, .0), (.42, .11, .17, .0), (.22, .15, .31, .0), (.0, .145, .35, .0), (-.22, .10, .235, .0), (-.42, .05, .10, .0), (-.52, .035, .065, .0)])
    c.ball((0, .0, .30), (.145, .19, .18), 'head', .08, 'head')
    mouth(c, -.035, .565, .055, .016)

    def marks(c, k, P, N, F, s, col, light):
        z = P[:, 2]
        col = mix(col, rgb('#ff86ae'), smooth(.45, .85, np.sin(z * 22 + np.abs(P[:, 1]) * 9 + .6)) * (z < .10) * .55)
        return mix(col, rgb('#ffffff'), dots(P, 6, .10, .018, (z < .2) * 1.) * .9), light
    finish(c, skin('#ff9abc', '#ffc9da', '#fff6f4', .060, .13, marks, cheek=(.14, -.06, .36), blush='#ff5f8f'), .060, .012, rough=.30)
    two_eyes(c, .098, '#b83a6a', '#ffc9da', (.93, .30, .20), bulge=.60)
    P, E = '#ff8fb5', '#fff0f5'
    fin(c, [(0, .30, .12), (0, .34, .0), (0, .26, -.18)], [(0, .58, .02), (.0, .74, -.20), (0, .56, -.46)], 'body', P, E, 9, glow=.15, curl=.02)
    fin(c, [(0, -.30, .10), (0, -.33, .0), (0, -.24, -.18)], [(0, -.52, .0), (.0, -.64, -.22), (0, -.48, -.44)], 'body', P, E, 9, glow=.15, curl=.02)
    fin(c, [(.13, -.04, .14), (.13, -.09, .08)], [(.36, -.02, .10), (.42, -.12, -.04), (.30, -.22, -.08)], 'wingL', P, E, 6, mirror=True, glow=.15)
    # Five petals, open towards who follows it.
    e = np.array([0, 0, -.52])
    for ring_, (n, l, w, lean) in enumerate(((5, .44, .170, .55), (5, .30, .115, .95))):
        for i in range(n):
            a = i / n * 2 * np.pi + ring_ * np.pi / 5
            o = np.array([np.sin(a) * .75, np.cos(a), 0])
            d = unit(o - np.array([0, 0, lean]))
            notch = lambda t: np.sin(np.pi * np.clip(t, 0, 1) ** .75) ** .6 * (t < 1)
            c.leaf(e + o * .03, e + d * l, w, unit(np.cross(d, np.cross(d, [0, 0, 1]))), rgb('#ff7fa8'), 'end', n=8, edge='#ffeaf1', fold=-.25, thick=.012, glow=.12, bend=.06, shape=notch)
    for i in range(6):
        a = i / 6 * 2 * np.pi
        t = e + [np.sin(a) * .07, np.cos(a) * .07, -.20]
        c.pipe([e, t], [.007, .004], rgb('#ffd0dd'), 'end', 5, 3)
        c.blob(t, .014, rgb('#ffd24a'), 'end', 5, 7, glow=.3)
    done(c)


def tsukiei():
    """The ray of the moonlight: the night sky on its back."""
    c = start('tsukiei', head=(0, .03, .36), arm=(.22, .0, .04), hand=(.50, .01, -.04), size=.62)
    c.ball((0, .0, .10), (.23, .105, .42), 'body', .10, 'body')
    c.ball((0, .02, .32), (.17, .10, .20), 'head', .10, 'body')
    for z0, z1, w, r in ((.34, .12, .46, .058), (.20, .02, .66, .052), (.06, -.06, .82, .040), (-.08, -.12, .64, .040), (-.20, -.24, .36, .042)):
        c.cone((.05, .0, z0), (w * .60, .008, (z0 + z1) / 2), r * 1.25, r, ('body', 'wingL'), .09, 'wing', mirror=True)
        c.cone((w * .60, .008, (z0 + z1) / 2), (w, .012, z1), r, .008, ('wingL', 'wingLb'), .08, 'wing', mirror=True)
    c.cone((0, .0, -.18), (0, .0, -.42), .10, .040, ('tail', 'tip'), .08, 'body')
    c.cone((.085, -.005, .46), (.10, -.005, .60), .046, .030, 'head', .03, 'horn', mirror=True)
    c.prof = np.array([1., -1]), np.array([.2, .2]), np.array([.10, .10]), np.array([.0, .0])

    def marks(c, k, P, N, F, s, col, light):
        up = smooth(-.05, .25, N[:, 1])
        x, z = P[:, 0], P[:, 2]
        sky_ = mix(np.tile(rgb('#1f2a6a'), (len(P), 1)), rgb('#5a4fc0'), smooth(.1, .8, np.abs(x) + (noise(P, 5) - .5) * .3))
        sky_ = mix(sky_, rgb('#8f7ae8'), smooth(.55, .75, noise(P + 3, 5)) * .45)
        # A crescent, stars, dust.
        moon = smooth(.118, .108, np.hypot(x, z - .06)) * smooth(.092, .102, np.hypot(x - .045, z - .095))
        stars = dots(P, 4, .115, .014, np.ones(len(P))) * (np.hypot(x, z - .06) > .15)
        light = np.maximum(moon, stars) * up
        edge = smooth(.030, .010, c.near(P, 'wing')) * 0
        col = mix(rgb('#eef0ff') * np.ones((len(P), 3)), sky_, up)
        light = np.maximum(light, edge)
        return mix(col, rgb('#fff3b8'), light), light
    finish(c, skin('#2a3580', '#2a3580', '#eef0ff', 0, 0, marks, cheek=(.15, -.03, .44)), 0, rough=.30, triangles=5000)
    two_eyes(c, .052, '#ffd86a', '#2f3b8a', (.56, .50, .66), only=('body',))
    c.pipe([(0, .0, -.38), (.03, .02, -.62), (-.03, .05, -.86), (.02, .07, -1.06)], [.034, .022, .014, .006], rgb('#3a3f98'), 'end', 8, 16, rough=.35)
    sky.star(c, np.array([.02, .075, -1.09]), .060, 'end', '#fff3b8', glow=.9)
    done(c)


def yukidama():
    """The snow fish: a mane of snow like a lion's."""
    c = trunk(start('yukidama', head=(0, .02, .34), arm=(.26, -.10, .02), hand=(.40, -.16, -.04), size=.60), [(.42, .16, .16, .0), (.20, .22, .24, .0), (-.05, .215, .245, .0), (-.32, .14, .165, .0), (-.55, .07, .09, .01), (-.72, .05, .07, .015)])
    c.ball((0, .02, .36), (.225, .215, .20), 'head', .05, 'face')
    c.ball((.055, -.065, .535), (.070, .055, .05), 'head', .04, 'face', mirror=True)
    rng = np.random.default_rng(5)
    for row, (n, r, z, s) in enumerate(((13, .275, .27, .105), (12, .285, .12, .110), (10, .235, .20, .10))):
        for i in range(n):
            a = (i + row * .5) / n * 2 * np.pi
            d = np.array([np.sin(a), np.cos(a), 0])
            c.ball(d * r + [0, .01, z], (s, s, s * 1.1) * rng.uniform(.88, 1.1, 3), 'head' if row != 1 else 'body', .035, 'mane')
            c.cone(d * (r + .02) + [0, .01, z], d * (r + .16) + [0, .01, z - .15], s * .62, .01, 'head' if row != 1 else 'body', .05, 'mane')
    mouth(c, -.105, .575, .070, .022)

    def marks(c, k, P, N, F, s, col, light):
        m = k.on('mane', soft=.03, rough=.15) * (1 - k.on('face', soft=.012, rough=0) * (P[:, 2] > .36))
        snow = mix(np.tile(rgb('#ffffff'), (len(P), 1)), rgb('#a8d4f4'), smooth(.2, -.8, N[:, 1]) * .6 + smooth(.5, .8, noise(P, 12)) * .12)
        col = mix(col, snow, m)
        col = mix(col, rgb('#8fc8f0'), dots(P, 7, .13, .030, (1 - m) * (P[:, 2] < .1)))
        light = dots(P, 9, .075, .008, m) * .9
        return mix(col, rgb('#e6fbff'), light), light
    finish(c, skin('#6fb4e8', '#b4dcf6', '#ffffff', .058, .16, marks, cheek=(.185, -.06, .46)), .058, .010, rough=.45, triangles=6500, bare=.0, fuzz=.7,
           relief=lambda c, P, N, F: smooth(.03, 0, c.near(P, 'mane')) * (noise(P, 30) - .5) * .016)
    two_eyes(c, .072, '#3f8ad0', '#cfe8fa', (.60, .24, .76), only=('face',))
    c.blob((0, -.045, .585), (.036, .026, .022), rgb('#3f6fa8'), 'head', 7, 10, rough=.2)
    fins(c, '#8fc8f0', '#ffffff', None, None, belly=True, tail=(.32, .34), fork=.50, glow=.15)
    fin(c, [(.24, -.09, -.02), (.23, -.13, -.09)], [(.50, -.10, -.02), (.54, -.20, -.16), (.42, -.27, -.20)], 'wingL', '#8fc8f0', '#ffffff', 6, mirror=True, glow=.15)
    for z, h in ((-.06, .20), (-.20, .25), (-.34, .18)):
        a = np.array([0, float(np.interp(z, c.prof[0][::-1], c.prof[2][::-1])) - .02, z])
        c.pipe([a, a + [0, h, -.10]], [.040, .002], rgb('#a9e6ff'), place(z), 5, 4, rough=.08, glow=.35)
    done(c)


def kumojira():
    """The whale of the clouds."""
    c = start('kumojira', head=(0, .0, .30), arm=(.38, -.14, .14), hand=(.62, -.22, .02), size=.60)
    trunk(c, [(.60, .16, .14, .0), (.48, .32, .28, .0), (.26, .42, .38, .0), (.0, .41, .37, .0), (-.28, .26, .24, .03), (-.55, .12, .12, .08), (-.80, .055, .055, .13)], .06)
    c.ball((0, .02, .30), (.40, .35, .33), 'head', .10, 'body')
    c.mouth = [(0, -.10, .640), (.13, -.105, .60), (.26, -.085, .50), (.355, -.02, .36)]
    for a, b in zip(c.mouth, c.mouth[1:]):
        c.cone(a, b, .013, .013, 'head', .02, op=CUT, mirror=True)

    def marks(c, k, P, N, F, s, col, light):
        a = np.arctan2(P[:, 0], -P[:, 1])
        belly = smooth(-.20, -.38, s) * (P[:, 2] > -.35)
        col = mix(col, rgb('#ffffff'), belly)
        col = mix(col, rgb('#a9c4e8'), belly * smooth(.55, .9, np.cos(a * 22)) * .8)
        light = dots(P, 5, .13, .014, smooth(.0, .3, s)) * .8
        return mix(col, rgb('#f0f8ff'), light), light

    def grooves(c, P, N, F):
        a = np.arctan2(P[:, 0], -P[:, 1])
        return -.014 * smooth(.55, .9, np.cos(a * 22)) * smooth(-.20, -.38, side(c, P)) * (P[:, 2] > -.35)
    finish(c, skin('#4f86cc', '#86b2ea', '#ffffff', 0, 0, marks, cheek=(.34, -.10, .42), shadow=.35), 0, rough=.34, triangles=5000, relief=grooves)
    two_eyes(c, .066, '#2f4f8a', '#86b2ea', (.90, .02, .42), only=('body',))
    B, E = '#5f94d8', '#eaf5ff'
    fin(c, [(.37, -.12, .20), (.36, -.16, .04)], [(.70, -.20, .12), (.86, -.30, -.12), (.62, -.26, -.18)], 'wingL', B, E, 7, mirror=True, thick=.016, glow=.05)
    for s in (1, -1):
        fin(c, [(s * .03, .13, -.76), (0, .135, -.83)], [(s * .40, .20, -.92), (s * .34, .19, -1.10), (s * .02, .15, -.96)], 'end', B, E, 7, thick=.014, glow=.05, curl=.02)
    # Clouds rest on its back, and it breathes a little rain.
    for x, z, s in ((0, .14, 1.9), (.15, -.02, 1.5), (-.16, .0, 1.5), (.02, -.20, 1.5), (-.04, .32, 1.3), (.20, .22, 1.2), (-.21, .24, 1.2)):
        a = c.on_body(np.array([[x, 0, z]]), np.array([[0, 1., 0]]), .0, .6)[0]
        cloud(c, a, s, 'body', '#ffffff', '#b4d0f0')
    o = np.array([0, .46, .34])
    for i in range(5):
        a = (i - 2) * .55
        q = [o, o + [np.sin(a) * .05, .16, 0], o + [np.sin(a) * .19, .23, .0], o + [np.sin(a) * .27, .13, .02]]
        c.pipe(q, [.020, .018, .014, .004], rgb('#d6f2ff'), 'head', 6, 12, rough=.1, glow=.45)
        c.blob(q[-1] - np.array([0, .05, 0]), (.018, .026, .018), rgb('#bfeaff'), 'head', 6, 8, rough=.1, glow=.5)
    done(c)


def ryugu():
    """The messenger of the palace under the sea: the rarest."""
    c = start('ryugu', head=(0, .13, .44), arm=(.14, -.04, .12), hand=(.24, -.14, .20), size=.56)
    q = curve(np.array([(0, .10, .36), (.02, .02, .22), (.10, -.04, .04), (.05, -.02, -.18), (-.10, .03, -.38), (-.08, .05, -.58), (.05, .05, -.78), (.02, .10, -.98)]), 24)
    r = np.interp(np.linspace(0, 1, 24), [0, .12, .35, .6, .85, 1], [.125, .145, .160, .140, .090, .030])
    for i in range(23):
        c.cone(q[i], q[i + 1], r[i], r[i + 1], (place(q[i][2]), place(q[i + 1][2])), .05, 'body', flow=q[i + 1] - q[i])
    h = c.head
    c.ball(h, (.195, .170, .20), 'head', .07, 'head')
    c.ball(h + [.09, -.03, .05], (.11, .10, .13), 'head', .06, 'head', mirror=True)
    c.cone(h + [0, -.03, .12], h + [0, -.045, .30], .108, .082, 'head', .06, 'muzzle', squash=((0, 1, 0), .8))
    c.ball(h + [.046, -.018, .345], (.054, .045, .047), 'head', .03, 'muzzle', mirror=True)
    ny, nz = h[1] - .015, h[2] + .39
    c.nose = np.array([0, ny, nz])
    c.mouth = [(0, ny - .056, nz), (.03, ny - .067, nz - .01), (.07, ny - .072, nz - .07), (.108, ny - .036, nz - .17)]
    for a, b in zip(c.mouth, c.mouth[1:]):
        c.cone(a, b, .009, .009, 'head', .012, op=CUT, mirror=True)
    for a, b, rr in (((.15, .04, -.05), (.36, .13, -.24), .070), ((.16, -.04, -.05), (.35, -.08, -.20), .064), ((.09, .14, -.07), (.18, .29, -.30), .066), ((.09, -.12, -.02), (.20, -.26, -.11), .055)):
        c.cone(h + a, h + b, rr, .006, 'head', .045, 'mane', mirror=True)
    c.cone(h + [0, .15, -.06], h + [0, .31, -.28], .075, .006, 'head', .05, 'mane')
    c.prof = np.array([1., -1]), np.array([.15, .15]), np.array([.15, .15]), np.array([0., 0])

    def marks(c, k, P, N, F, s, col, light):
        body = 1 - k.on('head', 'muzzle', 'mane', soft=.05)
        i = np.linalg.norm(P[:, None] - q[None], axis=2).argmin(1)
        t = i / 23
        rows = overlap(P, N, F, .052, 1.05)
        base = mix(np.tile(rgb('#0f9a86'), (len(P), 1)), rgb('#2fd0b0'), smooth(.1, .8, rows))
        base = mix(base, rgb('#2f7fd8'), smooth(.55, 1., t) * .7)
        low = smooth(-.25, -.5, N[:, 1])
        base = mix(base, rgb('#fff0b0') * (1 - .15 * smooth(.3, .9, np.sin(t[:, None] * 140))), low)
        head = mix(np.tile(rgb('#22b89a'), (len(P), 1)), rgb('#fff0b8'), smooth(-.02, -.07, P[:, 1] - h[1]) * (P[:, 2] > h[2]))
        col = mix(head, base, body)
        m = k.on('mane', soft=.03)
        col = mix(col, rgb('#ffe9a0'), m)
        light = smooth(.75, .95, rows) * body * (1 - low) * .30
        return col, light
    finish(c, skin('#22b89a', '#22b89a', '#fff0b8', 0, 0, marks, cheek=(.155, h[1] - .05, h[2] + .10)), .052, .014, rough=.26, triangles=6000, bare=.34)
    c.eye((.60, .16, .80), .064, .074, '#ff8a2c', '#22b89a', slit=.6, roll=12)
    c.blob(c.nose + [.032, .012, -.018], (.012, .010, .011), rgb('#0b4a42'), 'head', 5, 7, mirror=True)
    c.pipe(np.array([(.065, 0, -.03), (.22, .06, .05), (.34, -.05, -.02), (.48, .05, -.14)]) + c.nose, [.013, .010, .007, .002], rgb('#ffc93c'), 'head', 6, 14, rough=.35, glow=.25, mirror=True)
    c.head = h - [0, .13, 0]
    antlers(c, False, '#e8a03a', '#fff3c4', metal=.3, glow=.25)
    c.head = h
    g = np.gradient(q, axis=0)
    for i in range(3, 22):
        t = unit(g[i])
        up = unit(unit(np.array([0, 1, 0]) - t * t[1]))
        a = c.on_body(q[i][None], up[None], -.015, .5)[0]
        s = .14 * np.sin(np.pi * (i - 1) / 22) ** .5
        c.leaf(a, a + up * s * .85 + t * s * .8, s * .42, np.cross(t, up), rgb('#ff8a3c'), place(q[i][2]), n=5, fold=0, thick=.012, edge='#fff0a0', glow=.35, rough=.4, shape=lambda t: (1 - t) ** .7)
    e, d = q[-1], unit(q[-1] - q[-3])
    for s in (1, -1):
        fin(c, [e + [0, s * .02, .03], e + [0, 0, .0]], [e + [s * .02, s * .30, -.20], e + [0, s * .22, -.36], e + [0, s * .03, -.26]], 'end', '#ff8a3c', '#fff0a0', 7, glow=.35, curl=.03 * s)
    fin(c, [(.17, -.05, .14), (.18, -.09, .06)], [(.42, -.02, .12), (.50, -.14, -.04), (.36, -.24, -.10)], 'wingL', '#2fd0b0', '#fff0a0', 7, mirror=True, glow=.3)
    c.blob(h + [0, -.20, .28], .072, rgb('#e6fbff'), 'head', 12, 16, rough=.06, glow=.55)
    done(c)


ALL = {f.__name__: f for f in (medaka, carp, namazu, yamame, koi, dragon_koi, wakasagi, ayu, kajika, iwana, amago, sakura_masu, sawagani, kame, ebi, hotaru_ika,
                               awa, kirisame, takeuo, chochin, raigyo, hanabira, tsukiei, yukidama, kumojira, ryugu)}
if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != 'fast']
    OUT = folk.OUT = sky.OUT = args[0]
    for n in args[1:] or ALL:
        ALL[n]()

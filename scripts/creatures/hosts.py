"""
Who keeps the stall of the fair in the great square: Suzu the rabbit, Ren the fox, Nami the cat, Kumo the bear. Standing, in a happi.
And the traveller who visits the island now and then.

    python scripts/creatures/hosts.py out/ [name ...] [fast]        then        node scripts/creatures/pack.mjs out/host-*.glb

The head is at 1.17 tiles and the paws at 0.75, on the counter of `stall` (../places/square.mjs): keep them there.
"""
import sys

from beast import *
from folk import TAN_TAIL, Long, Round, kasa, rabbit_paint, scarf, tanuki_paint, upright
from paws import Pointed, blossom, blush, face, foxy, lips, nose, tail_bones, tail_shape

SIZE = .66
HEAD = np.array([0, 1.77, .02])
CLOTH = ('happi', 'sleeve', 'skirt')
DYE, CREAM, NIGHT = rgb('#1f5f73'), rgb('#f6ead0'), rgb('#27243a')


def keeper(name, ears, tail, skull=(.43, .37, .375), muzzle=(-.12, .46, .13), cheeks=3, fluff=1.0, more_bones=None, wide=1.0):
    c = Beast(name, 'keeper', SIZE)
    head = c.head = HEAD.copy()
    c.up = 0
    line = np.array(tail[0], float)
    c.skeleton(root=(0, 0, 0), body=(0, .92, -.02), head=(0, 1.54, .03), eyes=head, earL=head + ears.at, frontL=(.23, 1.38, .02), backL=(.15, .30, 0), **(more_bones or {}), **tail_bones(line))
    # The skirt trousers, then the coat over them, open in front.
    w = wide
    c.cone((0, 1.02, -.01), (0, .12, 0), .25 * w, .335 * w, ('body', 'root'), .05, 'skirt', flow=(0, -1, 0))
    c.ball((0, -.30, 0), (.8, .385, .8), 'root', .015, 'under', op=CUT)
    c.cone((0, 1.40, .0), (0, .86, .0), .225 * w, .305 * w, 'body', .06, 'happi', flow=(0, -1, 0))
    c.ball((0, 1.16, .02), (.285 * w, .30, .265 * w), 'body', .08, 'happi', flow=(0, -1, 0))
    c.cone((0, 1.42, .02), head - [0, .14, .02], .175, .20, ('body', 'head'), .05, 'neck')
    c.ball(head + [0, .02, 0], skull, 'head', .10, 'head')
    c.ball(head + [.20, -.12, .10], (.21, .185, .20), 'head', .12, 'head', mirror=True)
    my, mz, mw = muzzle
    my += head[1]
    c.cone((0, my + .035, head[2] + .14), (0, my, mz), mw * 1.25, mw * .80, 'head', .10, 'muzzle', squash=((0, 1, 0), .84), hair=.5)
    c.ball((.055, my - .012, mz + .015), (mw * .62, mw * .52, .085), 'head', .035, 'muzzle', mirror=True, hair=.4)
    c.cone((0, my - .075, head[2] + .14), (0, my - .075, mz - .03), .09, .058, 'head', .04, 'jaw', hair=.3)
    c.smile(my, mz, mw)
    for a, b, r in (((.26, -.10, .02), (.55, -.17, -.10), .12), ((.24, -.20, .03), (.47, -.34, -.05), .11), ((.17, -.27, .04), (.28, -.42, .02), .10))[:cheeks]:
        c.cone(head + a, head + np.array(a) + (np.array(b) - a) * fluff, r, .006, 'head', .07, 'cheek', mirror=True)
    # Wild hair on top: it comes out of the towel.
    for x, dx, dz, l in ((-.10, -.10, .05, .13), (0, .02, .12, .19), (.09, .13, .06, .14), (.0, -.03, -.10, .13)):
        c.cone(head + [x, .33, .05], head + [x + dx, .34 + l, .05 + dz], .075, .006, 'head', .05, 'top')
    ears(c, head)
    # Wide sleeves, the paws on the counter.
    s, e, h = np.array([.225, 1.365, .02]), np.array([.355, 1.215, .15]), np.array([.325, 1.140, .33])
    c.cone(s, e, .125, .135, 'frontL', .05, 'sleeve', mirror=True)
    c.cone(e, h, .135, .150, 'frontL', .04, 'sleeve', mirror=True)
    c.cone(h - (h - e) * .10, h + (h - e) * 1.2, .108, .122, 'frontL', .014, 'cuff', op=CUT, mirror=True)
    c.cone(e, h + [-.005, .0, .075], .075, .078, 'frontL', .02, 'arm', mirror=True)
    p = h + np.array([-.012, .012, .115])
    c.ball(p, (.088, .066, .100), 'frontL', .03, 'hand', mirror=True, hair=.4)
    for dx in (-.030, .030):
        c.cone(p + [dx, -.05, .105], p + [dx, .030, .095], .008, .006, 'frontL', .014, op=CUT, mirror=True)
    # White fur in the opening of the coat.
    for y, z, n, l in ((1.50, .165, 3, .17), (1.40, .185 * w, 3, .15), (1.30, .215 * w, 2, .13)):
        for i in range(n):
            x = (i - (n - 1) / 2) * .078
            c.cone((x, y, z - abs(x) * .4), (x * 1.15, y - l, z + .055 * w - abs(x) * .5), .070, .006, 'body', .06, 'ruff')
    c.ball((.155, .075, .10), (.115, .070, .19), 'backL', .03, 'foot', mirror=True, flow=(0, 0, 1), hair=.4)
    c.tail = tail_shape(c, name, line, tail[1], locks=tail[2])
    c.tails = [c.tail]
    return c


def petals(u, v, r, n=5):
    """A flower printed on the cloth: 1 inside. `u`, `v`: from its middle."""
    a = np.arctan2(u, v)
    d = np.hypot(u, v) / r
    edge = .62 + .38 * np.abs(np.cos(a * n / 2)) ** .55
    return smooth(1.06, .94, d / edge) * smooth(.16, .22, d)


OPEN = [1.17, 1.28, 1.37, 1.44, 1.56], [-.05, .30, .62, 1.05, 1.5]


def covered(near, P):
    """1 where the cloth is nearer than any fur, but not in the opening of the coat (`OPEN`: heights, half its angle)."""
    cloth = smooth(.006, -.006, near(*CLOTH) - near('hand', 'arm', 'neck', 'foot', 'tail', 'head', 'cheek', 'jaw') + .012)
    return cloth * smooth(-.03, .03, np.abs(np.arctan2(P[:, 0], P[:, 2])) - np.interp(P[:, 1], *OPEN) + .3 * (P[:, 1] < 1.17))


def dressed(paint, special, dye=DYE):
    """The fur of the animal, then its clothes: dyed cotton with waves at the hem, a crest on the chest and a large one on the back."""
    def fn(c, P, N, F):
        col = paint(c, P, N, F)
        k = Coat(c, P, N, F)
        col = mix(col, rgb('#fff3e2') * (.86 + .2 * k.hair + .06 * k.lock)[:, None], smooth(.02, .06, k.near('hand', 'arm')) * (P[:, 2] > 0) * smooth(1.62, 1.54, k.y + k.wob * .5) * smooth(.0, .03, k.near('jaw', 'cheek', 'head') + .02))
        cloth = covered(k.near, P)
        weave = .5 + .25 * np.sin(P[:, 1] * 420) + .25 * np.sin((P[:, 0] + P[:, 2]) * 420)
        worn = noise(P, 5) * .6 + noise(P, 14) * .4
        body = np.tile(dye, (len(P), 1)) * (.80 + .34 * worn + .07 * weave)[:, None]
        # Waves printed at the hem and at the cuffs.
        a = np.arctan2(P[:, 0], P[:, 2])
        hem = k.on('happi', soft=.02, rough=0) * (k.y < 1.02)
        q = np.abs(((a * 14 / np.pi) % 1) - .5) * 2
        body = mix(body, CREAM, hem * smooth(.004, -.004, k.y - .925 - .035 * q))
        body = mix(body, dye * .9, hem * smooth(.004, -.004, np.abs(k.y - .905 - .035 * q) - .006))
        sleeve = smooth(.012, .0, k.near('sleeve')) * smooth(-.01, .01, k.near('happi'))
        e, h = np.array([.355, 1.215, .15]), np.array([.325, 1.140, .33])
        along = (np.stack([k.x, k.y, k.z], 1) - e) @ unit(h - e) / np.linalg.norm(h - e)
        for at, w in ((.98, .10), (.76, .045)):
            body = mix(body, CREAM, sleeve * smooth(w + .02, w - .02, np.abs(along - at)))
        front, rear = (N[:, 2] > .15), (N[:, 2] < -.15)
        happi = k.on('happi', soft=.02, rough=0) * (1 - sleeve)
        body = mix(body, CREAM, happi * front * petals(k.x - .165, k.y - 1.29, .043))
        ring = np.hypot(P[:, 0], k.y - 1.21)
        body = mix(body, CREAM, happi * rear * smooth(.006, -.006, np.abs(ring - .150) - .011))
        body = mix(body, CREAM, happi * rear * petals(P[:, 0], k.y - 1.21, .118))
        # The trousers, darker, with their pleats.
        skirt = smooth(.012, .0, k.near('skirt')) * smooth(.0, .012, k.near('happi'))
        pleat = .5 + .5 * np.cos(a * 16)
        body = mix(body, NIGHT[None] * (.72 + .5 * pleat ** 2)[:, None] * (.9 + .2 * worn)[:, None], skirt)
        c.memo_cloth = cloth
        col = mix(col, body, cloth)
        return mix(col, CREAM * .97, smooth(.012, .0, k.near('foot')) * (1 - cloth))

    def relief(c, P, N, F):
        on = covered(lambda *t: c.near(P, *t), P)
        a = np.arctan2(P[:, 0], P[:, 2])
        skirt = smooth(.012, .0, c.near(P, 'skirt')) * smooth(.0, .012, c.near(P, 'happi'))
        folds = (strands(P, np.tile([0., -1, 0], (len(P), 1)), .075, .42) - .5) * .030 + (noise(P * [1, .6, 1], 9) - .5) * .018 + skirt * (.5 + .5 * np.cos(a * 16)) * .022
        return fur_relief(short=('muzzle', 'hand', 'jaw'))(c, P, N, F) * (1 - on) + folds * on

    def tones(c, P, N, F):
        own, s = special(c, P, N, F) if special else (np.zeros(len(P)), np.zeros(len(P)))
        return own * 0, s * 0
    return dict(paint=fn, relief=relief, special=tones, clump=fur_clump(.022, bare=('muzzle', 'hand', 'jaw', 'foot', *CLOTH)))


def ribbon(c, dirs, y, wide, color, bone='body', lift=.012, thick=.012, away=(), own=0., stripes=None, n=30):
    """A strip of cloth laid on the body. `dirs`: angles around it (0 in front, radians), `y`: heights; both along the strip."""
    t = np.linspace(0, 1, n)
    A = np.interp(t, np.linspace(0, 1, len(dirs)), dirs)
    Y = np.interp(t, np.linspace(0, 1, len(y)), y)
    out = np.stack([np.sin(A), A * 0, np.cos(A)], 1)
    o = np.stack([A * 0, Y, A * 0], 1)
    p = c.on_body(o, out, lift, .8, away)
    for _ in range(4):
        p[1:-1] = .5 * p[1:-1] + .25 * (p[2:] + p[:-2])
    d = unit(np.gradient(p, axis=0))
    out = unit(out - d * (out * d).sum(1, keepdims=True))
    s = np.cross(d, out)
    ring = [(-1, 0), (-.96, .8), (-.5, 1), (0, 1.05), (.5, 1), (.96, .8), (1, 0), (.9, -1), (-.9, -1)]
    R = np.stack([p + s * wide * u + out * thick * v for u, v in ring], 1)
    V, T = grid(R, True)
    T = facing(V, T, lambda m: m - p[np.argmin(np.linalg.norm(m[:, None] - p[None], axis=2), 1)])
    col = np.tile(rgb(color), (len(V), 1))
    u = np.tile([q[0] for q in ring], n)
    if stripes is not None:
        col = mix(col, rgb(stripes), smooth(.72, .80, np.abs(u)))
    c.plain(V, T, col, bone, rough=.85, own=own)
    return p, s, out


def towel(c, tilt=-.10, r=.040):
    """A towel twisted around the head, white and red, knotted at one side."""
    h = c.head
    n = 40
    a = np.linspace(0, 2 * np.pi, n + 1)[:-1]
    nrm = unit([0, 1, tilt])
    f = unit(np.cross([1, 0, 0], nrm)) * -1
    f = f if f[2] > 0 else -f
    d = np.sin(a)[:, None] * np.array([1., 0, 0]) + np.cos(a)[:, None] * f
    p = c.on_body(np.tile(h + [0, .205, 0], (n, 1)), d, r * .45, .9, ('ear', 'tuft', 'top', 'inner', 'cheek'))
    for _ in range(4):
        p = .5 * p + .25 * (np.roll(p, 1, 0) + np.roll(p, -1, 0))
    dd = unit(np.roll(p, -1, 0) - np.roll(p, 1, 0))
    out = unit(d - dd * (d * dd).sum(1, keepdims=True))
    s = np.cross(dd, out)
    fine = 120
    ip = lambda q: np.stack([np.interp(np.linspace(0, n, fine + 1), np.arange(n + 1), np.r_[q[:, i], q[0, i]]) for i in range(3)], 1)
    P, O, S = ip(p), unit(ip(out)), unit(ip(s))
    for j, color in enumerate(('#fff6e4', '#fff6e4', '#d8483c')):
        w = np.linspace(0, 2 * np.pi * 11, fine + 1) + j * 2 * np.pi / 3
        q = P + (O * np.cos(w)[:, None] + S * np.sin(w)[:, None]) * r * .52
        c.pipe(q, r * .62, rgb(color), 'head', 6, rough=.9)
    k = int(n * .13)
    at, o = p[k], out[k]
    c.blob(at + o * r * .5, (r * 1.35, r * 1.25, r * 1.1), rgb('#fff6e4'), 'head', 9, 12, rough=.9)
    for sx, up in ((1, .55), (-.55, 1)):
        c.leaf(at + o * r * .6, at + o * r * 2.2 + unit([sx * .7, up, .15]) * .19, .045, o, rgb('#fff6e4'), 'head', n=7, bend=.10, fold=.35, edge='#d8483c', rough=.9, thick=.01, shape=lambda t: .35 + .65 * np.clip(t * 1.5, 0, 1))


def clothes(c, trim='#f6ead0', sash='#ffffff'):
    away = ('hand', 'sleeve', 'arm', 'cheek', 'muzzle', 'jaw', 'head', 'neck', 'ruff', 'tail', 'cuff')
    # The collar goes round the neck and crosses over the chest.
    for s in (1, -1):
        ribbon(c, [s * 2.6, s * 1.7, s * 1.05, s * .62, s * .30, s * -.12], [1.485, 1.475, 1.44, 1.37, 1.28, 1.17], .040, trim, away=away, lift=.012 + .006 * (s > 0), thick=.014, stripes='#d9b06a')
    # The sash takes the colour of the island.
    ribbon(c, np.linspace(-np.pi, np.pi, 5), [1.175] * 5, .052, sash, away=away, lift=.016, thick=.016, own=1., n=44)
    f = c.on_body(np.array([[.0, 1.175, 0.]]), np.array([[.0, 0, 1.]]), .05, .8, away)[0]
    c.blob(f, (.055, .050, .035), rgb(sash), 'body', 8, 12, rough=.85, own=1.)
    for s in (1, -1):
        c.leaf(f, f + [s * .15, .035, .02], .062, (0, 0, 1), rgb(sash), 'body', n=7, bend=.12, fold=.3, thick=.014, own=1., rough=.85)
        c.leaf(f, f + [s * .06, -.17, .02], .036, (0, 0, 1), rgb(sash), 'body', n=5, fold=.2, thick=.012, own=1., rough=.85, shape=lambda t: .5 + .5 * t)


def cushion(c):
    """What it sits on, over the counter."""
    a = np.linspace(0, 2 * np.pi, 41)[:-1]
    rows, cols = [], []
    for r, y in ((.55, 1.120), (.80, 1.122), (.93, 1.110), (1.0, 1.085), (.95, 1.058), (.80, 1.045)):
        q = r / (np.abs(np.cos(a)) ** 5 + np.abs(np.sin(a)) ** 5) ** .2
        rows.append(np.stack([np.sin(a) * q * .40, a * 0 + y, np.cos(a) * q * .345 - .03], 1))
        cols.append(np.tile(rgb('#e0b04c') if r == 1.0 else rgb('#7a2f5a') if r > .6 else rgb('#63244a'), (40, 1)))
    V, T = grid(np.array(rows), True)
    c.plain(V, facing(V, T, lambda m: m - [0, 1.085, -.03]), np.concatenate(cols), 'root', rough=.8)
    for s in (1, -1):
        c.blob((s * .375, 1.085, .285), (.022, .03, .022), GOLD, 'root', 6, 8, mirror=False)


def finish(c, eye, lid, nose_color, look=(.45, .02, .88), rx=.094, ry=.110, slit=.0, roll=5, whiskers=True, brow=None):
    c.eye(look, rx, ry, eye, lid, slit=slit, roll=roll)
    nose(c, nose_color, .046)
    h = c.head
    if whiskers:
        c.whiskers((.10, c.nose[1] - .055, c.nose[2] - .07), long=.32)
    towel(c)
    clothes(c)
    cushion(c)
    c.save(OUT)


def simple(coat, deep, cream, dark=None, inner='#eba594', stripes=None):
    """Plain fur: darker above, a light muzzle and brows."""
    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        h = c.head
        col = mix(np.tile(rgb(coat), (len(P), 1)), rgb(deep), smooth(.25, 1, N[:, 1] + k.wob) * .6)
        headed = k.on('head', soft=.05) * (k.z > h[2] - .15)
        flat = P * [1, 1, 0]
        if stripes:
            for pts, r in (([(.0, h[1] + .16, 0), (.0, h[1] + .26, 0), (.0, h[1] + .38, 0)], .018), ([(.055, h[1] + .15, 0), (.075, h[1] + .25, 0), (.068, h[1] + .36, 0)], .015)):
                col = mix(col, rgb(stripes), stroke(flat + k.wob[:, None] * [.12, .1, 0], pts, r, .010) * headed * .8)
            side = np.stack([k.z * 0, k.y, k.z], 1)
            for dy in (-.03, -.11):
                col = mix(col, rgb(stripes), stroke(side + k.wob[:, None] * .1, [(0, h[1] + dy, h[2] + .20), (0, h[1] + dy - .02, h[2] + .08), (0, h[1] + dy, h[2] - .08)], .018, .010) * k.on('head', 'cheek') * (k.x > .27) * .8)
            t = np.sin(np.linalg.norm(P[:, None] - c.tail[None], axis=2).argmin(1) * 1.6)
            col = mix(col, rgb(stripes), k.on('tail') * smooth(-.1, .6, t) * .8)
        col = face(k, col, rgb(cream), c, -.05, .12)
        col = mix(col, rgb(cream), np.maximum(k.on('ruff', 'tuft', soft=.02), k.on('happi', soft=.03)))
        col = mix(col, rgb(cream), k.on('muzzle', 'jaw', soft=.03))
        col = mix(col, rgb(cream), k.spot(h + [.135, .175, .33], (.048, .028, .2), .2, .5) * headed)
        if dark:
            col = mix(col, rgb(dark), k.on('hand', 'arm', soft=.03) * .75)
            col = mix(col, rgb(dark), k.on('ear', soft=.02) * smooth(h[1] + .30, h[1] + .40, k.y) * .6)
        col = mix(col, rgb(inner), k.on('inner', soft=.02, rough=.05) * (N[:, 2] > .1) * smooth(-.005, .012, k.near('tuft')))
        return k.grain(lips(k, blush(k, col, c, much=.55), c))
    return paint


def dress(c, paint, special=None):
    d = dressed(paint, special)
    c.dress(d['paint'], d['relief'], d['special'], clump=d['clump'], triangles=8000)


def suzu():
    ears = Long(True)
    c = keeper('host-suzu', ears, ([(0, .98, -.26), (0, 1.0, -.35), (0, 1.03, -.43), (0, 1.06, -.47)], [.09, .13, .12, .04], 9), skull=(.41, .36, .365), muzzle=(-.12, .43, .115), cheeks=2, fluff=.7, more_bones=dict(earLb=HEAD + [.185, .60, -.10]))
    p, s = rabbit_paint('#fbeee0', '#e6c8b4', '#f7a4a6', tips='#eec9a6')
    dress(c, p, s)
    h = c.head
    blossom(c, h + [-.32, .13, .24], .085, (-.7, .4, .7), 'head')
    finish(c, '#d2476a', '#fbeee0', '#ef8792', rx=.092, ry=.116)


def ren():
    c = keeper('host-ren', Pointed(.255, (.395, .74), .165, thick=.42), ([(0, .96, -.26), (0, .90, -.52), (.03, 1.02, -.80), (.06, 1.32, -.90), (.08, 1.60, -.80), (.08, 1.76, -.62)], [.08, .14, .20, .21, .15, .02], 12), muzzle=(-.12, .52, .112))
    p, s = foxy('#ee7d2f', '#c4511c', '#fff0da', '#3c2321', '#fff4e4')
    dress(c, p, s)
    finish(c, '#f0a72c', '#f08a3b', '#2a1a1e', rx=.090, ry=.106, slit=.35, roll=11)


def nami():
    c = keeper('host-nami', Pointed(.27, (.39, .60), .165), ([(0, .96, -.26), (0, .96, -.48), (.06, 1.10, -.68), (.12, 1.36, -.74), (.12, 1.58, -.64), (.06, 1.68, -.54)], [.07, .08, .085, .09, .085, .06], 4), muzzle=(-.13, .43, .122), cheeks=2, fluff=.8)
    dress(c, simple('#a7a3bd', '#807b9c', '#fbf4f2', stripes='#5f5a7c', inner='#f0a3a8'))
    finish(c, '#3fae8f', '#a7a3bd', '#e2787c', rx=.108, ry=.122, slit=.5, roll=8)


def kumo():
    c = keeper('host-kumo', Round((.315, .305, -.03), .150), ([(0, 1.0, -.25), (0, 1.02, -.31), (0, 1.04, -.36)], [.08, .09, .03], 3), skull=(.445, .375, .38), muzzle=(-.13, .46, .150), cheeks=2, fluff=.8, wide=1.08)
    dress(c, simple('#8e5637', '#643923', '#edcfa4', dark='#5a3423', inner='#d99a80'))
    finish(c, '#9a5a2a', '#8e5637', '#2a1a1e', rx=.084, ry=.096, roll=3, whiskers=False)


def traveler():
    """The tanuki who walks from island to island: a cape, a straw hat, one paw on the staff that stands in `traveler` of ../places/landmarks.mjs with its chest and crates."""
    c = upright('traveler', 'guest', Round((.385, .175, -.05), .135), ([(.08, .24, -.24), (.24, .16, -.40), (.44, .22, -.42), (.58, .42, -.34), (.62, .64, -.26), (.58, .78, -.20)], [.09, .15, .19, .18, .13, .02], 12), size=.78, fluff=.95, armed=False, belly=.33, arms=((.235, .64, .05), (.42, .60, .16), (.485, .69, .30)))
    c.cone((0, .80, -.01), (0, .30, -.01), .20, .355, 'body', .05, 'cape', flow=(0, -1, 0))
    # One paw holds the staff, the other offers something to eat.
    for bone, line in (('frontL', ((.235, .66, .05), (.40, .60, .15), (.485, .695, .285))), ('frontR', ((-.235, .66, .05), (-.36, .52, .17), (-.27, .505, .345)))):
        a, b, d = (np.array(q) for q in line)
        c.cone(a, b, .115, .125, bone, .05, 'sleeve')
        c.cone(b, d - (d - b) * .30, .125, .150, bone, .03, 'sleeve')
        c.cone(b + (d - b) * .55, d + (d - b) * 1.2, .090, .104, bone, .012, 'cuff', op=CUT)
        c.cone(b, d, .070, .070, bone, .02, 'arm')
        c.ball(d, (.078, .074, .078), bone, .02, 'hand', hair=.4)
        for k in ((-.026, .026) if bone == 'frontR' else ()):
            c.cone(d + [k, -.04, .085], d + [k, .03, .080], .007, .005, bone, .012, op=CUT)
    # Fingers around the staff.
    for y in (-.040, .0, .040):
        c.cone((.485, .695 + y, .345), (.555, .695 + y, .335), .026, .022, 'frontL', .012, 'hand', hair=.4)
    fur, special = tanuki_paint('#9a6a45', '#46302a', '#f3dcb8', '#4a332c')
    cape, gold = rgb('#2f6f68'), rgb('#dba63f')
    gap = lambda P: np.interp(P[:, 1], [.2, .8], [.36, .52])

    def cloth_of(near, P):
        a = np.abs(np.arctan2(P[:, 0], P[:, 2]))
        sleeve = smooth(.004, -.004, near('sleeve') - np.minimum(near('hand', 'arm'), near('cape')) + .01)
        cape = smooth(.006, -.006, near('cape') - near('hand', 'arm', 'foot', 'tail') + .012) * smooth(-.02, .02, a - gap(P)) * smooth(.29, .30, P[:, 1])
        dressed_ = near('cape', 'sleeve')
        return np.maximum(cape, sleeve) * smooth(-.004, .012, near('head', 'cheek', 'jaw', 'muzzle', 'ear', 'inner', 'tuft', 'tail') - dressed_) * smooth(.06, .04, dressed_)

    def paint(c, P, N, F):
        col = fur(c, P, N, F)
        k = Coat(c, P, N, F)
        col = mix(col, rgb('#f3dcb8') * (.86 + .24 * k.hair)[:, None], smooth(.02, -.04, np.abs(np.arctan2(P[:, 0], P[:, 2])) - gap(P) + k.wob) * (k.y < .74) * smooth(.12, .2, k.y) * smooth(.0, .02, k.near('foot', 'hand', 'arm')))
        on = cloth_of(k.near, P)
        worn = noise(P, 5) * .6 + noise(P, 14) * .4
        dye = np.tile(cape, (len(P), 1)) * (.78 + .38 * worn)[:, None]
        a = np.arctan2(P[:, 0], P[:, 2])
        only = smooth(-.01, .01, k.near('sleeve') - k.near('cape'))
        # Arrow feathers woven above a golden hem, plum flowers over them.
        u, v = (a * 11 / np.pi) % 1 - .5, k.y - .40
        dye = mix(dye, cape * .62, only * smooth(.49, .47, k.y))
        dye = mix(dye, CREAM, only * petals(u * np.pi / 11 * .37, v + .015, .034) * (np.abs(v) < .06))
        dye = mix(dye, gold, only * smooth(.345, .338, k.y))
        dye = mix(dye, CREAM, only * smooth(.007, .003, np.abs(k.y - .355)))
        for tip, back in (((.485, .695, .285), (.40, .60, .15)), ((-.27, .505, .345), (-.36, .52, .17))):
            tip, back = np.array(tip), np.array(back)
            t = ((P - back) @ (tip - back)) / ((tip - back) @ (tip - back))
            near = np.linalg.norm(P - back - t[:, None] * (tip - back), axis=1) < .2
            dye = mix(dye, gold, smooth(.60, .64, t) * near * (1 - only))
        return mix(col, dye, on)

    def relief(c, P, N, F):
        on = cloth_of(lambda *t: c.near(P, *t), P)
        a = np.arctan2(P[:, 0], P[:, 2])
        folds = (strands(P, np.tile([0., -1, 0], (len(P), 1)), .08, .5) - .5) * .034 + .5 * np.cos(a * 15) * smooth(.75, .3, P[:, 1]) * .016
        return fur_relief(short=('muzzle', 'foot', 'hand', 'jaw'))(c, P, N, F) * (1 - on) + folds * on
    c.dress(paint, relief, special, clump=fur_clump(.022, bare=('muzzle', 'foot', 'hand', 'jaw', 'cape', 'sleeve')), triangles=8500)
    c.eye((.44, .02, .88), .088, .098, '#8a5426', '#4a332c', roll=4)
    nose(c, '#2a1a1e', .054)
    c.whiskers((.10, c.nose[1] - .055, c.nose[2] - .07), long=.26, n=2)
    away = ('hand', 'sleeve', 'arm', 'cheek', 'muzzle', 'jaw', 'head', 'ruff', 'tail', 'foot', 'thigh', 'cuff')
    for s in (1, -1):
        ribbon(c, [s * .54, s * .46, s * .39], [.77, .52, .30], .022, '#dba63f', away=away, lift=.006, thick=.010)
    ribbon(c, np.linspace(.39, 2 * np.pi - .39, 7), [.305] * 7, .020, '#dba63f', away=away, lift=.012, thick=.014, n=60)
    for s in (1, -1):  # what it carries on its back hangs from here
        ribbon(c, [s * .70, s * .98, s * 1.5, s * 2.3], [.80, .66, .52, .46], .024, '#6b4427', away=away, lift=.012, thick=.012)
    at = scarf(c, '#c9483a')
    for s in (1, -1):
        c.leaf(at + [0, -.01, .02], at + [s * .12, .02, .05], .05, (0, .2, 1), rgb('#c9483a'), 'body', n=6, bend=.1, fold=.3, thick=.014, rough=.85)
        c.leaf(at + [0, -.01, .02], at + [s * .05, -.15, .06], .034, (0, .1, 1), rgb('#c9483a'), 'body', n=5, fold=.2, thick=.012, rough=.85, shape=lambda t: .5 + .5 * t)
    kasa(c, c.head + [0, .27, -.02], 'head', -.10, r=.55)
    # A rice ball in its leaf.
    p = np.array([-.265, .585, .37])
    c.leaf(p + [-.11, -.03, -.02], p + [.11, -.03, .02], .075, (0, 1, 0), rgb('#4f8a45'), 'frontR', n=8, bend=-.12, fold=.1, thick=.010, edge='#8fc062', rough=.5)
    a = np.linspace(0, 2 * np.pi, 37)[:-1]
    r = .066 / np.maximum.reduce([np.cos(a - t) for t in (np.pi / 6, 5 * np.pi / 6, -np.pi / 2)]) ** .72
    rows = [np.stack([np.cos(a) * r * k, np.sin(a) * r * k + .022, a * 0 + z], 1) + p for k, z in ((.0, -.040), (.7, -.040), (.93, -.030), (1, 0), (.93, .030), (.7, .040), (0, .040))]
    V, T = grid(np.array(rows), True)
    c.plain(V + (noise(V, 90) - .5)[:, None] * .008, facing(V, T, lambda m: m - p - [0, .02, 0]), rgb('#fffaf0'), 'frontR', rough=.8)
    c.blob(p + [0, -.018, .004], (.032, .034, .043), rgb('#1f2a26'), 'frontR', 8, 10, rough=.6)
    c.save(OUT)


ALL = dict(suzu=suzu, ren=ren, nami=nami, kumo=kumo, traveler=traveler)
if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != 'fast']
    OUT = args[0]
    for n in args[1:] or ALL:
        ALL[n]()

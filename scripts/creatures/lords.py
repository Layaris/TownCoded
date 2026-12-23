"""
The six lords of the upside-down pagoda (and yokai of the week) sculpted a second time, tall and proud: the tengu, the jorogumo, the kappa,
the bakeneko, the umibozu, the nurikabe.

    python scripts/creatures/lords.py out/ [name ...] [fast]        then        node scripts/creatures/pack.mjs out/yokai-*.glb
"""
import sys

from beast import *
import sky
from paws import Pointed, blossom, tail_part, tail_shape
from pit import band, fang
from sky import cloud, plume, wing
from yokai import limbs

DOWN = np.array([0., -1, 0])


def cloth_relief(P, deep=.030, wide=.07):
    """Folds that fall."""
    D = np.tile(DOWN, (len(P), 1))
    return (strands(P, D, wide, .5) - .5) * deep + (noise(P * [1, .55, 1], 8) - .5) * .016


def woven(P, base, dark, k):
    """Heavy cloth: worn where it bends, darker in the folds, a weave seen from close."""
    worn = noise(P, 5) * .6 + noise(P, 15) * .4
    fold = strands(P, np.tile(DOWN, (len(P), 1)), .07, .5)
    weave = .5 + .25 * np.sin(P[:, 1] * 430) + .25 * np.sin((P[:, 0] + P[:, 2]) * 430)
    return mix(np.tile(rgb(base), (len(P), 1)), rgb(dark), smooth(.62, .25, fold) * .75) * (.80 + .30 * worn + .08 * weave)[:, None]


def tube_part(c, p, r, sides, color, bone, **k):
    """A bent tube in plain colours, `color` one or a function of 0..1 along it."""
    p = np.asarray(p, float)
    V, T = tube(p, np.asarray(r, float), sides)
    T = facing(V, T, lambda m: m - p[np.argmin(np.linalg.norm(m[:, None] - p[None], axis=2), 1)])
    if callable(color):
        i = np.argmin(np.linalg.norm(V[:, None] - p[None], axis=2), 1)
        color = color(i / (len(p) - 1))
    c.plain(V, T, color, bone, **k)


# --- tengu ------------------------------------------------------------------------------------------------------------

def tengu():
    """The old master of the mountain, in the robe of the monks that live up there."""
    c = Beast('yokai-tengu', 'dragon', 1.16)
    h = c.head = np.array([0, 1.70, .12])
    el, er = np.array([.56, 1.10, .08]), np.array([-.52, 1.10, .04])
    hl, hr = np.array([.64, 1.25, .36]), np.array([-.50, 1.00, .34])
    c.skeleton(root=(0, 0, 0), body=(0, .82, -.02), head=(0, 1.44, .05), eyes=h, tail=(0, .9, -.16), tip=(0, .9, -.22), end=(0, .9, -.26), backL=(.17, .80, 0), backLb=(.26, .40, .04), frontL=(.30, 1.34, .0), frontLb=el, wingL=(.13, 1.28, -.20), wingLb=(.75, 1.60, -.24))
    # Chest and shoulders in a heavy robe, a skirt of it below the sash.
    c.cone((0, .94, .0), (0, .60, .0), .245, .345, 'body', .05, 'robe', flow=DOWN)
    c.ball((0, .26, 0), (.8, .385, .8), 'root', .012, 'under', op=CUT)
    # Below it wide trousers tied under the knee, leggings, bare toes on tall sandals.
    c.cone((.15, .84, 0), (.24, .50, .04), .19, .215, 'backL', .06, 'hakama', mirror=True, flow=DOWN)
    c.ball((.255, .44, .045), (.215, .13, .205), ('backL', 'backLb'), .05, 'hakama', mirror=True, flow=DOWN)
    c.cone((.255, .40, .04), (.255, .20, .03), .115, .082, 'backLb', .02, 'gaiter', mirror=True, flow=DOWN)
    c.ball((.262, .170, .11), (.092, .062, .165), 'backLb', .035, 'foot', turn=(0, 8, 0), mirror=True)
    for dx, z in ((-.052, .275), (-.004, .285), (.044, .272), (.084, .25)):
        c.ball((.272 + dx, .152, z), (.027, .032, .042), 'backLb', .016, 'foot', mirror=True)
    c.ball((0, 1.10, .01), (.285, .32, .235), 'body', .06, 'robe', flow=DOWN)
    c.ball((0, 1.30, -.01), (.36, .165, .215), 'body', .08, 'robe', flow=DOWN)
    c.cone((0, 1.36, .03), h - [0, .12, .03], .15, .15, ('body', 'head'), .05, 'neck')
    for s, e, w, a, b in ((1, el, hl, 'frontL', 'frontLb'), (-1, er, hr, 'frontR', 'frontRb')):
        up = np.array([.31 * s, 1.33, .0])
        c.cone(up, e, .150, .150, (a, a), .06, 'sleeve', flow=DOWN)
        d = unit(w - e)
        c.cone(e, e + d * .20, .150, .185, (a, b), .05, 'sleeve', flow=DOWN)
        c.cone(e + d * .02, e + d * .06 - [0, .20, 0], .12, .11, b, .07, 'sleeve', flow=DOWN)
        c.cone(e + d * .185, e + d * .40, .150, .175, b, .014, 'cuff', op=CUT)
        c.cone(e, w - d * .02, .082, .066, b, .02, 'arm')
        # A fist: the back of the hand, four fingers folded, the thumb over them.
        c.ball(w + d * .035, (.075, .068, .078), b, .03, 'hand')
        n = unit(np.cross(d, [0, 1, 0])) * s
        g = unit(np.cross(n, d))
        for i in range(4):
            q = w + d * .080 + g * (.048 - .032 * i)
            c.cone(q - n * .030, q + n * .042, .022, .021, b, .008, 'hand')
        c.cone(w + d * .03 + g * .062 + n * .01, w + d * .098 + g * .055 + n * .035, .025, .020, b, .012, 'hand')
    # Head: a mask of anger. Skull, cheekbones, jaw, brows like roofs, ears.
    c.ball(h + [0, .03, -.02], (.285, .315, .290), 'head', .06, 'head')
    c.ball(h + [0, -.14, .08], (.205, .175, .205), 'head', .08, 'head')
    c.ball(h + [.155, -.045, .165], (.095, .070, .085), 'head', .05, 'cheekbone', turn=(0, 0, 18), mirror=True)
    c.cone(h + [.040, .070, .275], h + [.215, .165, .185], .052, .042, 'head', .035, 'browbone', mirror=True)
    c.cone(h + [0, .055, .265], h + [0, .12, .26], .040, .030, 'head', .04, 'browbone')
    c.ball(h + [.125, .035, .285], (.070, .042, .050), 'head', .03, 'socket', op=CUT, turn=(0, 0, 14), mirror=True)
    c.cone(h + [.27, .02, -.01], h + [.42, .17, -.07], .062, .008, 'head', .04, 'ear', squash=((.25, 0, 1), .5), mirror=True)
    # An open snarl under the moustache.
    c.ball(h + [0, -.185, .275], (.105, .040, .09), 'head', .018, 'mouth', op=CUT)
    c.cone(h + [-.07, -.238, .262], h + [.07, -.238, .262], .026, .026, 'head', .02, 'lip')
    # The nose: long, a little up at the end.
    p = curve([h + [0, .045, .25], h + [0, .005, .40], h + [0, .025, .58], h + [0, .085, .76], h + [0, .115, .82]], 9)
    r = [.060, .070, .070, .064, .060, .058, .060, .062, .050]
    for i in range(8):
        c.cone(p[i], p[i + 1], r[i], r[i + 1], 'head', .03, 'nose')
    c.ball(h + [.055, -.025, .315], (.042, .034, .046), 'head', .025, 'nose', mirror=True)
    # Brows that rise like flames, moustache, beard, and a mane down to the belt.
    for a, m, b, w in (((.055, .118, .305), (.20, .215, .265), (.38, .40, .15), .036), ((.12, .155, .275), (.26, .225, .225), (.44, .29, .10), .034), ((.03, .13, .29), (.10, .23, .28), (.20, .37, .20), .026)):
        c.chain([h + a, h + m, h + b], [w, w * .82, .005], ['head'], .02, 'brow', mirror=True)
    for a, m, b, w in (((.040, -.092, .320), (.17, -.130, .295), (.33, -.33, .20), .030), ((.040, -.105, .318), (.14, -.18, .30), (.24, -.42, .22), .028)):
        c.chain([h + a, h + m, h + b], [w, w * .85, .005], ['head'], .02, 'beard', mirror=True)
    for x, y, z, w in ((0, -.84, .16, .070), (.06, -.76, .15, .062), (-.06, -.74, .17, .062), (.11, -.62, .13, .058), (-.11, -.64, .13, .058), (.17, -.48, .09, .052), (-.17, -.48, .09, .052), (.03, -.62, .22, .055), (-.04, -.56, .22, .050)):
        a = h + [x * .75, -.265, .17 - abs(x) * .35]
        c.chain([a, h + [x * .95, -.265 + (y + .265) * .5, z + .05], h + [x * .9, y, z]], [w, w * .85, .006], ['head'], .035, 'beard')
    rng = np.random.default_rng(6)
    for i in range(17):
        t = 1.22 + i / 16 * (2 * np.pi - 2.44)
        d = np.array([np.sin(t), 0, np.cos(t)])
        back = smooth(.6, -.7, np.array([d[2]]))[0]
        s = h + d * .20 + [0, .20, -.04]
        long = .42 + .46 * back + .10 * (i % 3)
        c.chain([s, h + d * .35 + [0, .00, -.05], h + d * (.44 - .06 * back) + [0, -long * .62, -.10 - .05 * back], h + d * (.46 - .10 * back + .05 * rng.random()) + [0, -long, -.10]], [.10, .105, .075, .006], ['head'], .04, 'mane')
    for i in range(9):
        t = (i - 4) * .40
        c.chain([h + [np.sin(t) * .06, .30, .08], h + [np.sin(t) * .20, .31, -.04], h + [np.sin(t) * .32, .14, -.14]], [.080, .085, .05], ['head'], .04, 'mane')

    c.chain([h + [0, .28, -.02], h + [0, .28, -.20], h + [0, .05, -.32]], [.15, .15, .12], ['head'], .05, 'mane')

    HAIR = ('brow', 'beard', 'mane')
    CLOTH = ('robe', 'sleeve', 'hakama')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = k.x, k.y, P[:, 2]
        n = noise(P, 7) * .5 + noise(P, 19) * .5
        col = np.tile(rgb('#cf2a20'), (len(P), 1))
        col = mix(col, rgb('#7c1016'), np.clip(smooth(.2, -.8, N[:, 1]) * .55 + smooth(.55, .8, n) * .28, 0, 1))
        col = mix(col, rgb('#ff6a45'), smooth(.25, 1, N[:, 1] + (n - .5)) * .40)
        col = mix(col, rgb('#ff7a50'), smooth(h[2] + .34, h[2] + .84, z) * .55)
        flat = P * [1, 1, 0]
        on_face = (z > h[2] + .05) * (1 - k.on('nose', soft=.01, rough=0))
        for pts, w in (([(.06, h[1] - .02, 0), (.135, h[1] - .07, 0), (.17, h[1] - .15, 0)], .010), ([(.055, h[1] - .005, 0), (.13, h[1] - .015, 0), (.205, h[1] + .005, 0)], .008), ([(.0, h[1] + .20, 0), (.07, h[1] + .185, 0), (.15, h[1] + .22, 0)], .008), ([(.0, h[1] + .245, 0), (.06, h[1] + .235, 0), (.12, h[1] + .262, 0)], .006)):
            col = mix(col, rgb('#5a0a12'), stroke(flat, pts, w, .008) * on_face * .8)
        col = mix(col, rgb('#3a0810'), smooth(.022, .0, c.near(P, 'socket')) * .75 * on_face)
        col = mix(col, rgb('#2a0408'), smooth(.014, -.004, c.near(P, 'mouth')) * on_face)
        # The robe: night blue, white cords and gold clouds at the hem.
        cloth = woven(P, '#2b2a52', '#141430', k)
        a = np.arctan2(P[:, 0], z)
        hem = k.on('robe', soft=.02, rough=0) * (y < .90)
        wave = np.abs((a * 11 / np.pi) % 2 - 1)
        cloth = mix(cloth, rgb('#d9a441'), hem * smooth(.004, -.004, np.abs(y - .655 - .030 * wave) - .009))
        cloth = mix(cloth, rgb('#d9a441'), hem * smooth(.006, -.002, y - .625 - .030 * wave) * .9)
        ring = np.hypot(P[:, 0], y - 1.20)
        rear = k.on('robe', soft=.02, rough=0) * (N[:, 2] < -.15)
        th = np.arctan2(P[:, 0], y - 1.20)
        cloth = mix(cloth, rgb('#d9a441'), rear * np.maximum(smooth(.006, -.006, np.abs(ring - .165) - .010), smooth(.006, -.006, ring - .125 * np.abs(np.cos(th * 2.5)) ** .5) * smooth(.022, .030, ring)))
        for e, w in ((el, hl), (er, hr)):
            d = unit(w - e)
            t = (P - e) @ d
            mine = smooth(.02, .0, k.near('sleeve')) * (np.sign(P[:, 0]) == np.sign(e[0]))
            cloth = mix(cloth, rgb('#d9a441'), mine * smooth(.006, -.006, np.abs(t - .165) - .014) * (np.linalg.norm(P - e - t[:, None] * d, axis=1) > .10))
        legs = smooth(.012, .0, k.near('hakama')) * np.maximum(smooth(-.004, .012, k.near('robe')), smooth(.642, .636, y))
        pale = woven(P, '#efe4cc', '#b7a68a', k)
        lat = np.arctan2(P[:, 0] - np.sign(P[:, 0]) * .22, z)
        pale = pale * (.86 + .16 * np.cos(lat * 9))[:, None]
        g = np.stack([lat * 2.6, y * 9], 1)
        cell = g - np.floor(g) - .5
        pale = mix(pale, rgb('#a9762c'), smooth(.012, -.012, np.abs(np.hypot(cell[:, 0], cell[:, 1]) - .27) - .035) * .8)
        cloth = mix(cloth, pale, legs)
        near = k.near(*CLOTH) - np.minimum(np.where(y > .33, k.near('arm', 'hand', 'neck', 'head'), k.near('foot', 'gaiter')), k.near(*HAIR))
        on = smooth(.004, -.008, near - .020 * k.on('sleeve', soft=.03, rough=0) - .004)
        c.memo_cloth = on
        col = mix(col, cloth, on)
        gaiter = smooth(.008, -.004, k.near('gaiter') - k.near('hakama', 'foot'))
        wrap = smooth(.2, .8, np.sin((y * 1. + a * .02) * 150))
        col = mix(col, rgb('#2b2a52') * (.7 + .5 * wrap)[:, None], gaiter * smooth(.335, .325, y))
        col = mix(col, rgb('#ffd9b0') * .95, smooth(.016, .006, np.linalg.norm(np.stack([(x - .220) % .046 - .023, (y - .168) * 1.3, (z - .312) * .8], 1), axis=1)) * k.on('foot', soft=.02))
        hair = smooth(.010, -.008, k.near(*HAIR) - k.near('head', 'nose', 'cheekbone', 'browbone', *CLOTH) + .012)
        white = mix(np.tile(rgb('#fffaf0'), (len(P), 1)), rgb('#a89fc4'), np.clip(smooth(.2, -.9, N[:, 1]) * .5 + smooth(.55, .2, strands(P, F, .035, .45)) * .62, 0, 1))
        col = mix(col, white, hair)
        c.memo_tones = np.zeros(len(P)), np.zeros(len(P))
        return k.grain(col, .35)

    def relief(c, P, N, F):
        hair = smooth(.012, -.004, c.near(P, *HAIR) - c.near(P, 'head', 'nose', *CLOTH))
        on = smooth(.012, -.004, c.near(P, *CLOTH) - c.near(P, 'arm', 'hand', 'foot', 'head', *HAIR))
        skin = (1 - hair) * (1 - on)
        return hair * ((strands(P, F, .016, .25) - .5) * .016 + (strands(P, F, .045, .4) - .5) * .024) + on * cloth_relief(P) + skin * ((noise(P, 22) - .5) * .008 + (noise(P, 60) - .5) * .003)
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=10500, sigma=.035, clump=lambda c, V, N: (strands(V, c.flow(V, N), .055, .4) - .5) * .024 * smooth(.02, 0, c.near(V, *HAIR)))
    c.eye((.40, .085, .90), .064, .050, '#ffcf2e', '#a81a18', slit=.25, roll=16, only=('head', 'cheekbone', 'browbone'))
    # Fangs that come out of the moustache.
    fang(c, h + [.066, -.150, .295], h + [.074, -.225, .318], .017, 'head')
    fang(c, h + [.036, -.222, .285], h + [.040, -.165, .300], .014, 'head')
    c.pipe([h + [-.05, -.150, .285], h + [.05, -.150, .285]], [.013, .013], rgb('#f6ead2'), 'head', 6, 5, rough=.3)
    # The black cap of the monks, tied under the chin.
    hat = h + np.array([0, .335, .185])
    tilt = unit([0, 1, .42])
    for i, (a, b, r0, r1) in enumerate(((-.03, .015, .098, .104), (.015, .115, .102, .066), (.115, .135, .066, .040))):
        V, T = tube(np.array([hat + tilt * a, hat + tilt * b]), np.array([r0, r1]), 8)
        c.plain(V, facing(V, T, lambda q: q - hat - tilt * .05), rgb('#1a1722') if i else rgb('#c8902e'), 'head', rough=.22 if i else .35, metal=0 if i else .7)
    c.blob(hat + [0, .035, .108], (.026, .030, .014), GOLD, 'head', 7, 10, metal=.8, rough=.25)
    # Collar of white cloth crossed on the chest, two bands with balls of saffron wool, the sash.
    from hosts import ribbon
    away = ('hand', 'sleeve', 'arm', 'head', 'neck', 'beard', 'mane', 'cuff', 'nose', 'cheekbone', 'browbone', 'brow')
    for s in (1, -1):
        ribbon(c, [s * 2.6, s * 1.7, s * 1.0, s * .60, s * .28, s * -.10], [1.47, 1.46, 1.42, 1.34, 1.22, 1.04], .040, '#f6eedc', away=away, lift=.012 + .006 * (s > 0), thick=.014, stripes='#c8902e')
        ribbon(c, [s * .85, s * .80, s * .74, s * .68], [1.44, 1.28, 1.12, .98], .034, '#c8902e', away=away, lift=.020, thick=.016, stripes='#7a4a18')
        for y in (1.27, 1.09):
            f = c.on_body(np.array([[0, y, 0.]]), unit(np.array([[s * .62, 0, .72]])), .055, .8, away)[0]
            V, T = sphere(f, .066, 14, 20)
            q = unit(V - f)
            V = f + (V - f) * (1 + .22 * (noise(V, 42) - .5) + .10 * (noise(V, 90) - .5))[:, None]
            c.plain(V, outward(V, T, f), mix(np.tile(rgb('#ff8a1e'), (len(V), 1)), rgb('#c04a08'), smooth(.3, -.9, q[:, 1]) * .7), 'body', rough=1.)
    ribbon(c, np.linspace(-np.pi - .07, np.pi + .07, 5), [.925] * 5, .058, '#c23a2a', away=away, lift=.016, thick=.018, stripes='#d9a441', n=48)
    f = c.on_body(np.array([[.0, .925, 0.]]), np.array([[.12, 0, 1.]]), .045, .8, away)[0]
    c.blob(f, (.052, .050, .034), rgb('#c23a2a'), 'body', 8, 12, rough=.85)
    for dx, l in ((.05, .34), (-.03, .30)):
        c.leaf(f, f + [dx, -l, .07], .044, (0, 0, 1), rgb('#c23a2a'), 'body', n=8, bend=-.05, fold=.2, thick=.012, rough=.85, edge='#d9a441', shape=lambda t: .55 + .45 * t)
    # Sandals with one tall tooth.
    c.blob((.268, .098, .10), (.115, .020, .215), rgb('#7a4d2a'), 'backLb', 8, 18, rough=.55, mirror=True)
    V, T = tube(np.array([(.268, .085, .09), (.268, .0, .09)]), np.array([.060, .075]), 4)
    c.plain((V - [.268, 0, .09]) * [1.5, 1, .8] + [.268, 0, .09], facing(V, T, lambda q: q - [.268, .05, .09]), rgb('#4f301b'), 'backLb', mirror=True, rough=.6)
    c.pipe([(.262, .125, .275), (.300, .205, .17), (.345, .125, .07)], .017, rgb('#c23a2a'), 'backLb', 6, 8, mirror=True)
    c.pipe([(.262, .125, .275), (.222, .205, .16), (.185, .125, .07)], .017, rgb('#c23a2a'), 'backLb', 6, 8, mirror=True)
    # Great wings of a crow.
    wing(c, (.13, 1.28, -.20), .64, .66, (.74, 1.02), ('#383250', '#29243c', '#1c1930'), ('#5a4f7a', '#5f4f96', '#7a5ad8'), count=(10, 9), lift=.44)
    # The fan of feathers that moves the winds.
    d = unit(hl - el)
    g = hl + d * .075
    up = unit(np.array([-.05, 1, .12]))
    c.pipe([g - up * .20, g + up * .10], [.022, .026], rgb('#5a3320'), 'frontLb', 8, 4, rough=.45)
    c.blob(g - up * .21, .032, GOLD, 'frontLb', 7, 9, metal=.8, rough=.3)
    fw = unit(np.array([.30, 0, 1.]))
    side = np.cross(up, fw)
    for i in range(11):
        t = (i - 5) * .235
        a = g + up * .09 + fw * .003 * i
        plume(c, a, a + (side * np.sin(t) + up * np.cos(t)) * (.44 - .012 * abs(i - 5)) + fw * (.006 * i - .03), .066, fw, '#fff8ea', 'frontLb', '#c8281f', n=9)
    c.blob(g + up * .105, (.055, .045, .040), GOLD, 'frontLb', 8, 12, metal=.8, rough=.28)
    c.pipe([g + up * .105 + side * .05 + fw * .03, g + up * .02 + side * .09 + fw * .05, g - up * .10 + side * .07 + fw * .05], [.010, .010, .010], rgb('#c23a2a'), 'frontLb', 5, 7)
    c.pipe([g - up * .10 + side * .07 + fw * .05, g - up * .20 + side * .07 + fw * .05], [.016, .030], rgb('#c23a2a'), 'frontLb', 8, 3)
    # A staff with six rings.
    d = unit(hr - er)
    g = hr + d * .080
    top, low = g + [-.02, .98, .06], g + [.01, -.94, -.02]
    c.pipe([low, top], [.022, .020], rgb('#6b2a1c'), 'frontRb', 8, 6, rough=.35)
    for y in (-.94, .30, .86, .96):
        q = g + (top - g) * (y / .98) if y > 0 else low + [0, .03, 0]
        V, T = tube(np.array([q - [0, .03, 0], q + [0, .03, 0]]), np.array([.031, .031]), 10)
        c.plain(V, facing(V, T, lambda m: m - q), GOLD, 'frontRb', rough=.28, metal=.8)
    a = np.linspace(-.5, 2 * np.pi - 2.64, 21) + np.pi / 2 + 1.07 - np.pi / 2
    a = np.linspace(-np.pi + .25, np.pi - .25, 22)
    hoop = np.stack([np.sin(a) * .135 * (1 + .10 * np.cos(a)), .155 + np.cos(a) * .150, a * 0], 1)
    c.pipe(top + hoop, .015, GOLD, 'frontRb', 7, metal=.8, rough=.25)
    c.blob(top + [0, .34, 0], (.022, .045, .022), GOLD, 'frontRb', 8, 8, metal=.8, rough=.25)
    for s in (1, -1):
        for j in range(3):
            q = top + np.array([s * (.128 - .012 * j), .14 - .055 * j, .0])
            b = np.linspace(0, 2 * np.pi, 13)
            o = unit(np.array([s * .55, -.8, (j - 1) * .8]))
            u, v = o, unit(np.cross(o, [s, .2, 0.3]))
            c.pipe(q + o * .055 + (np.cos(b)[:, None] * u + np.sin(b)[:, None] * v) * .055, .0075, rgb('#ffdf8a'), 'frontRb', 5, metal=.8, rough=.22)
    c.save(OUT, rough=.72, fuzz=.35)


# --- jorogumo ---------------------------------------------------------------------------------------------------------

def lilies(P, at, r, n=11):
    """Red spider lilies seen from above, thin petals that curl: 1 on the petals. `at`: their middles, `r`: how wide."""
    w = P[:, None] - at[None]
    d = np.sqrt((w ** 2).sum(2))
    j = d.argmin(1)
    i = np.arange(len(P))
    q, dist = w[i, j], d[i, j] / r[j]
    side = np.hypot(q[:, 0], q[:, 2]) * np.sign(q[:, 0] + q[:, 2] * .6)
    a = np.arctan2(q[:, 1], side) + dist * 1.1 + j
    thin = np.abs((a * n / (2 * np.pi)) % 1 - .5) * dist
    return smooth(.115, .07, np.abs(.5 - np.abs((a * n / (2 * np.pi)) % 1 - .5) * 1.) * dist * 1.3 + .02) * smooth(1.02, .92, dist) * (dist > .10), smooth(.16, .10, dist) + thin * 0


def jorogumo():
    """A lady of the old court from the waist up, a golden spider from the waist down. She smiles."""
    c0 = []
    for s in (1, -1):
        for a, l in ((.78, 1.0), (.22, 1.06), (-.34, 1.08), (-.90, 1.12)):
            d = np.array([np.cos(a) * s, 0, np.sin(a)])
            hip = np.array([0, .36, -.14]) + d * [.19, 0, .25]
            c0.append([hip, hip + d * .50 * l + [0, .50, 0], hip + d * .92 * l + [0, .02, 0], hip + d * 1.10 * l + [0, -.36, 0]])
    c = Beast('yokai-jorogumo', 'sitter', 1.44)
    h = c.head = np.array([0, 1.34, .15])
    el, ha = np.array([.335, .735, .13]), np.array([.225, .715, .40])
    c.skeleton(root=(0, 0, 0), body=(0, .36, -.05), head=(0, 1.06, .09), eyes=h, tail=(0, .42, -.30), tip=(0, .54, -.62), end=(0, .60, -.9), frontL=(.19, .92, .05), **limbs([q[:3] for q in c0]))
    # The spider: a chest like a shell, a great painted belly held high, legs like sickles.
    c.ball((0, .37, -.12), (.235, .165, .28), 'body', .06, 'chest')
    c.ball((0, .60, -.74), (.40, .36, .47), 'tip', .05, 'abdomen', turn=(-20, 0, 0))
    c.cone((0, .74, -1.10), (0, .80, -1.24), .10, .02, 'tip', .06, 'abdomen')
    c.cone((0, .41, -.30), (0, .50, -.46), .085, .10, ('tail', 'tip'), .05, 'chest')
    for i, (a, k, b, e) in enumerate(c0):
        t, u, v = f'tail{i + 2}', f'tip{i + 2}', f'end{i + 2}'
        c.cone(a, a + (k - a) * .5, .052, .056, (t, t), .04, 'leg')
        c.cone(a + (k - a) * .5, k, .056, .038, (t, t), .03, 'leg')
        c.cone(k, k + (b - k) * .35, .036, .042, (u, u), .015, 'leg')
        c.cone(k + (b - k) * .35, b, .042, .022, (u, u), .02, 'leg')
        c.cone(b, e, .024, .004, (v, v), .012, 'leg')
        c.ball(k, .043, t, .015, 'knee')
        c.ball(b, .026, u, .012, 'knee')
    # The lady: a narrow waist, sloping shoulders, a long neck.
    c.cone((0, .62, .035), (0, .86, .06), .145, .160, 'body', .05, 'robe', flow=DOWN, squash=((0, 0, 1), .86))
    c.ball((0, .93, .05), (.205, .085, .125), 'body', .06, 'robe', flow=DOWN)
    c.ball((.075, .845, .125), (.090, .080, .080), 'body', .05, 'robe', mirror=True, flow=DOWN)
    c.cone((0, .60, .02), (0, .36, -.02), .155, .290, 'body', .05, 'robe', flow=DOWN)
    c.ball((0, .04, -.02), (.6, .275, .6), 'root', .012, 'under', op=CUT)
    c.cone((0, .95, .06), (0, 1.12, .10), .062, .056, ('body', 'head'), .04, 'neck')
    # Sleeves that nearly touch the ground, thin hands.
    c.cone((.195, .925, .05), el, .088, .100, 'frontL', .05, 'sleeve', mirror=True, flow=DOWN)
    c.cone(el, ha - [-.005, 0, .075], .100, .112, 'frontL', .04, 'sleeve', mirror=True, flow=DOWN)
    for z, y in ((.13, .30), (.21, .24), (.29, .25)):
        c.cone((.325 - (z - .13) * .25, .70, z), (.36 - (z - .13) * .2, y, z + .01), .088, .098, 'frontL', .04, 'sleeve', squash=((1, 0, .15), .42), mirror=True, flow=DOWN)
    c.cone(ha - [-.012, 0, .110], ha + [0, 0, .10], .070, .090, 'frontL', .010, 'cuff', op=CUT, mirror=True)
    c.cone(el + [-.03, 0, .08], ha, .040, .028, 'frontL', .015, 'arm', mirror=True)
    c.ball(ha + [-.008, 0, .035], (.030, .024, .046), 'frontL', .015, 'hand', mirror=True)
    for i in range(4):
        a = ha + [-.032 + .017 * i, .004 - .004 * abs(i - 1.5), .068]
        c.chain([a, a + [-.012, .020, .040], a + [-.026, .008, .078 - .008 * abs(i - 1.5)]], [.0105, .0095, .006], ['frontL'], .005, 'hand', mirror=True)
    c.chain([ha + [-.036, .010, .020], ha + [-.056, .034, .046], ha + [-.066, .040, .070]], [.012, .010, .006], ['frontL'], .006, 'hand', mirror=True)
    # An oval face with a small chin.
    c.ball(h + [0, .035, -.02], (.250, .262, .248), 'head', .05, 'head')
    c.ball(h + [0, -.085, .065], (.182, .165, .170), 'head', .06, 'head')
    c.ball(h + [.095, -.070, .115], (.105, .100, .100), 'head', .05, 'head', mirror=True)
    c.ball(h + [0, -.215, .125], (.062, .046, .058), 'head', .05, 'head')
    c.ball(h + [0, -.085, .242], (.017, .024, .022), 'head', .022, 'nose')
    c.ball(h + [0, -.030, .232], (.013, .040, .014), 'head', .03, 'nose')
    # Hair: straight fringe, long sides, a river of it down the back, a knot with loops on top.
    c.ball(h + [0, .065, -.05], (.290, .285, .270), 'head', .02, 'hair')
    c.ball(h + [0, -.08, .19], (.220, .235, .19), 'head', .012, 'cut', op=CUT)
    c.ball(h + [0, .035, -.02], (.244, .256, .242), 'head', .010, 'head')
    c.ball(h + [0, -.085, .065], (.180, .163, .168), 'head', .02, 'head')
    c.ball(h + [.095, -.070, .115], (.103, .098, .098), 'head', .02, 'head', mirror=True)
    for i in range(9):
        x = (i - 4) * .046
        z = np.sqrt(max(0, 1 - (x / .27) ** 2)) * .235
        c.chain([h + [x * .55, .29, .09], h + [x * .95, .205, z + .015], h + [x * 1.02, .082 + abs(x) * .18, z + .038]], [.052, .040, .013], ['head'], .012, 'hair')
    for x, z, y, w in ((.232, .115, -.30, .036), (.262, .070, -.44, .044), (.275, .010, -.56, .050)):
        c.chain([h + [x * .82, .17, z * .8], h + [x, -.02, z], h + [x * 1.02, y * .55, z + .02], h + [x * .98, y, z + .03]], [.055, w, w * .85, .008], ['head'], .02, 'hair', mirror=True)
    for i in range(9):
        t = (i - 4) * .30
        d = np.array([np.sin(t), 0, -np.cos(t)])
        c.chain([h + d * [.20, 0, .20] + [0, .05, -.03], h + d * [.27, 0, .23] + [0, -.25, -.06], h + d * [.31, 0, .25] + [0, -.58, -.12], h + d * [.33, 0, .30] + [0, -.86 + .05 * (i % 2), -.20]], [.115, .100, .085, .010], ['head'], .035, 'hair')
    for x, y, z, r in ((0, .37, -.08, (.115, .085, .10)), (.105, .385, -.09, (.085, .060, .070)), (-.105, .385, -.09, (.085, .060, .070))):
        c.ball(h + [x, y, z], r, 'head', .025, 'hair', turn=(0, 0, -28 * np.sign(x)))

    rng = np.random.default_rng(11)
    spots = np.array([(.10, .90, .18), (-.15, .80, .16), (.17, .47, .20), (-.05, .46, .26), (-.24, .42, .10), (.26, .40, -.05), (.37, .40, .24), (-.38, .33, .20), (.34, .58, .10), (-.33, .56, .32), (.40, .27, .30), (-.40, .50, .10), (0, .85, -.10), (.12, .50, -.22), (-.14, .48, -.24), (.33, .90, .05), (-.24, .92, .02)])
    wide = .060 + .045 * rng.random(len(spots))

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = k.x, k.y, P[:, 2]
        flat = P * [1, 1, 0]
        col = np.tile(rgb('#fff0e8'), (len(P), 1))
        col = mix(col, rgb('#f3c4c6'), smooth(.1, -.9, N[:, 1]) * .5)
        spider = smooth(.008, -.006, k.near('chest', 'abdomen', 'leg', 'knee') - np.minimum(k.near('robe'), k.near('sleeve')))
        body = np.tile(rgb('#1a1226'), (len(P), 1))
        body = mix(body, rgb('#4a2a66'), smooth(-.1, .9, N[:, 1] + k.wob * 2) * .7)
        ab = k.on('abdomen', soft=.02, rough=.05)
        q = P - [0, .60, -.74]
        along = q @ unit([0, .34, -.94])
        up = q @ unit([0, .94, .34])
        band_ = smooth(.15, .5, np.sin(along * 23 + np.abs(P[:, 0]) * 4 * np.sign(.2 - along)))
        body = mix(body, rgb('#ffc52e'), ab * band_ * smooth(-.16, .02, up + k.wob * .4))
        body = mix(body, rgb('#5fd0c8'), ab * smooth(.75, .95, np.sin(along * 23 + 1.9)) * smooth(.0, .12, up) * .7)
        hx, hy = np.abs(P[:, 0]) / .12, (along + .02) / .17
        glass = smooth(1.05, .92, np.maximum(np.abs(hy), hx / (.24 + .80 * np.abs(hy)))) * (up > .05) * ab
        body = mix(body, rgb('#140a1c'), smooth(1.32, 1.18, np.maximum(np.abs(hy) * .92, hx / (.40 + .80 * np.abs(hy)))) * (up > .05) * ab)
        body = mix(body, rgb('#ff1f4a'), glass)
        leg = k.on('leg', soft=.02, rough=0)
        L = np.zeros(len(P))
        for a, kn, b, e in c0:
            near = np.linalg.norm(P - (a + kn) / 2, axis=1) < .48
            t = np.where(near, np.clip((P - a) @ unit(kn - a), 0, 9), np.clip((P - kn) @ unit(b - kn), 0, 9) + .7)
            who = np.minimum(np.linalg.norm(P - (a + kn) / 2, axis=1), np.linalg.norm(P - (kn + b) / 2, axis=1))
            L = np.where(who < .42, t, L)
        body = mix(body, rgb('#ffc52e'), leg * smooth(.35, .7, np.sin(L * 22)) * .92)
        body = mix(body, rgb('#c81f4a'), k.on('knee', soft=.008, rough=0) * .9)
        # The kimono: night above, blood towards the hems, spider lilies in gold and red.
        low = np.where(k.near('sleeve') < k.near('robe'), smooth(.52, .26, y), smooth(.52, .34, y))
        cloth = woven(P, '#2a1a44', '#120a20', k)
        cloth = mix(cloth, woven(P, '#b8123c', '#5a0826', k), low)
        petal, heart = lilies(P, spots, wide * 1.35)
        cloth = mix(cloth, mix(np.tile(rgb('#ff4a5e'), (len(P), 1)), rgb('#ffcf6a'), low), petal)
        cloth = mix(cloth, rgb('#ffe6a0'), heart)
        hem = k.on('robe', soft=.02, rough=0) * (z > -.4)
        cloth = mix(cloth, rgb('#ffcf6a'), hem * smooth(.005, -.004, np.abs(y - .335) - .008))
        s = k.near('sleeve') < k.near('robe')
        cloth = mix(cloth, rgb('#ffcf6a'), s * smooth(.005, -.004, np.abs(k.near('sleeve')) * 0 + np.abs(y - .215 - .04 * smooth(.30, .13, z)) - .010) * (y < .3))
        robe = smooth(.004, -.006, np.minimum(k.near('robe'), k.near('sleeve')) - np.minimum(k.near('arm', 'hand', 'neck', 'head'), k.near('hair')) - .004)
        # The lining of the sleeves is red silk.
        lining = smooth(.004, -.010, k.near('cuff')) * s
        cloth = mix(cloth, rgb('#d8204a'), lining)
        col = mix(col, body, spider)
        col = mix(col, cloth, robe * (1 - spider))
        hair = smooth(.006, -.006, k.near('hair') - np.minimum(k.near('head', 'nose'), np.minimum(k.near('robe', 'sleeve'), k.near('neck'))) + .002)
        ink = mix(np.tile(rgb('#120d1c'), (len(P), 1)), rgb('#5a4a8a'), smooth(.55, .95, strands(P, F, .022, .5)) * .55)
        # A ring of light around the head, as on lacquer.
        halo = np.exp(-((y - h[1] - .185 - .02 * np.sin(np.arctan2(P[:, 0], z - h[2]) * 9)) / .022) ** 2) * (y > h[1])
        ink = mix(ink, rgb('#9a8ad0'), halo * .7)
        col = mix(col, ink, hair)
        face = (1 - hair) * (1 - robe) * (z > h[2] + .05) * (y > h[1] - .30)
        b = np.exp(-(((x - .135) / .050) ** 2 + ((y - h[1] + .095) / .030) ** 2))
        col = mix(col, rgb('#ff8a96'), b * .45 * face)
        # Red shadow at the corner of the eyes, thin brows high on the forehead, lips.
        col = mix(col, rgb('#d8143c'), stroke(flat, [(.095, h[1] + .040, 0), (.150, h[1] + .052, 0), (.200, h[1] + .092, 0)], .020, .010) * face * .85)
        col = mix(col, rgb('#d8143c'), stroke(flat, [(.120, h[1] - .045, 0), (.165, h[1] - .022, 0), (.195, h[1] + .020, 0)], .011, .006) * face * .7)
        lip = np.maximum(stroke(flat, [(-.002, h[1] - .153, 0), (.016, h[1] - .149, 0), (.044, h[1] - .143, 0)], .0085, .003), stroke(flat, [(-.012, h[1] - .164, 0), (.0, h[1] - .167, 0), (.030, h[1] - .156, 0)], .0105, .003))
        col = mix(col, rgb('#c40f34'), lip * face)
        col = mix(col, rgb('#4a0618'), stroke(flat, [(-.004, h[1] - .157, 0), (.022, h[1] - .1555, 0), (.050, h[1] - .140, 0)], .0032, .002) * face)
        nails = smooth(.016, .008, np.min([np.linalg.norm(np.stack([x, y, z], 1) - (ha + [-.032 + .017 * i - .026, .012 - .004 * abs(i - 1.5), .146 - .008 * abs(i - 1.5)]), axis=1) for i in range(4)], 0))
        col = mix(col, rgb('#c40f34'), nails * k.on('hand', soft=.01, rough=0))
        c.memo_tones = np.zeros(len(P)), glass * .9
        return k.grain(col, .22)

    def relief(c, P, N, F):
        hair = smooth(.012, 0, c.near(P, 'hair')) * smooth(-.004, .008, np.minimum(c.near(P, 'robe', 'sleeve'), c.near(P, 'head')) + .004)
        sp = smooth(.012, 0, c.near(P, 'abdomen', 'leg', 'chest'))
        cl = smooth(.010, 0, np.minimum(c.near(P, 'robe'), c.near(P, 'sleeve'))) * (1 - hair)
        return hair * ((strands(P, F, .013, .5) - .5) * .012 + (strands(P, F, .04, .6) - .5) * .016) + sp * (1 - cl) * (strands(P, F, .012, .05) - .5) * .008 + cl * cloth_relief(P, .022, .06)
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=12500, sigma=.025, size=1024)
    c.eye((.40, -.005, .92), .060, .060, '#ff2f5e', '#ffe2da', slit=.45, roll=13, only=('head',))
    # Lashes: a stroke of ink over each eye that ends in a point.
    e = np.array(c.info['eyes'][0])
    a = np.linspace(-1.0, 1.35, 10)
    q = np.stack([e[0] + a * .060, e[1] + .052 - .040 * (a - .1) ** 2 * (a < .1) - .014 * (a - .1) ** 2 * (a >= .1) + .014 * a + np.clip(a - .8, 0, 1) * .05, a * 0 + h[2] - .05], 1)
    q = c.on_body(q, np.tile([0, 0, 1.], (10, 1)), .012, .8, ('hair',))
    c.pipe(q, [.004, .010, .012, .013, .003], rgb('#120a16'), 'head', 6, rough=.4, mirror=True)
    # The other six eyes of the spider, on the brow, shining.
    for x, y, r in ((.030, .150, .012), (.072, .165, .015), (.118, .150, .012)):
        p = c.on_body(np.array([h + [x, y - .055, -.05]]), np.array([[0, 0, 1.]]), .004, .8, ('hair',))[0]
        c.blob(p, (r, r, r * .8), rgb('#ff2f5e'), 'head', 7, 9, rough=.12, glow=.8, mirror=True)
    # Pins of gold with falling chains, camellias, a comb.
    for s in (1, -1):
        for dy, l in ((.36, .40), (.31, .37)):
            c.pipe([h + [s * .07, dy + .02, -.06], h + [s * l, dy + .12, .0]], [.010, .008], GOLD, 'head', 6, metal=.8, rough=.25)
            c.blob(h + [s * (l + .008), dy + .124, .0], (.026, .026, .026), rgb('#e01f48'), 'head', 8, 10, rough=.2)
        top = h + [s * .33, .38, .0]
        for j in range(3):
            b = top + [s * (.02 - .03 * j), .02 - .012 * j, .015]
            c.pipe([b, b - [0, .12 + .02 * j, 0]], .0035, GOLD, 'head', 4, metal=.8, rough=.25)
            c.blob(b - [0, .13 + .02 * j, 0], (.011, .018, .011), rgb('#ff5a78') if j % 2 else GOLD, 'head', 6, 7, rough=.25)
    for at, r, tone, up in ((h + [.185, .285, .115], .088, '#e01f48', (.5, .5, .75)), (h + [.262, .185, .095], .058, '#fff3f2', (.8, .25, .6)), (h + [.095, .345, .085], .050, '#ff7a92', (.2, .75, .7))):
        blossom(c, at, r, up, 'head', color=tone, heart='#ffd24a')
        blossom(c, at + unit(up) * .012, r * .62, up, 'head', color=tone, heart='#ffd24a')
    # Collars one over the other, a wide sash with a cord, a great bow behind.
    from hosts import ribbon
    away = ('hand', 'sleeve', 'arm', 'head', 'neck', 'hair', 'cuff', 'nose')
    for j, tone in enumerate(('#ffcf6a', '#d8204a', '#fff6ea')):
        for s in (1, -1):
            g = .018 * j
            ribbon(c, [s * 1.25, s * .95, s * .62, s * .34, s * .08, s * -.12], [1.000 + g * .4, .985 + g * .5, .945 + g * .8, .885 + g, .810 + g, .745 + g], .017, tone, away=away, lift=.012 + .005 * j + .003 * (s > 0), thick=.010)
    ribbon(c, np.linspace(-np.pi - .07, np.pi + .07, 5), [.655] * 5, .078, '#e8b04a', away=away, lift=.014, thick=.016, n=44, stripes='#8a1230')
    ribbon(c, np.linspace(-np.pi - .07, np.pi + .07, 5), [.655] * 5, .013, '#fff3e0', away=away, lift=.034, thick=.012, n=44)
    f = c.on_body(np.array([[0, .655, 0.]]), np.array([[0, 0, 1.]]), .045, .8, away)[0]
    c.blob(f, (.030, .030, .016), rgb('#e01f48'), 'body', 8, 12, rough=.2)
    c.blob(f - [0, 0, .004], (.038, .038, .014), GOLD, 'body', 8, 14, rough=.25, metal=.8)
    # The ball of thread: a net of light between her fingers.
    tip = lambda i, s: (ha + [-.058 + .017 * i, .012 - .004 * abs(i - 1.5), .150]) * [s, 1, 1]
    for i, j in ((0, 3), (1, 2), (2, 1), (3, 0), (0, 0), (3, 3)):
        a, b = tip(i, 1), tip(j, -1)
        c.pipe([a, (a + b) / 2 - [0, .020, -.02], b], .0032, rgb('#ffe9f2'), 'body', 4, 7, glow=.7)
    # A web behind her, silver threads with drops.
    m = np.array([0, 1.02, -.48])
    R = 1.22
    spokes = [m + np.array([np.sin(t) * R, np.cos(t) * R * .92, -.12]) for t in np.arange(14) * np.pi / 7]
    for p in spokes:
        c.pipe([m, p], [.007, .004], rgb('#efe6ff'), 'root', 4, 2, glow=.5)
    for r in (.20, .34, .48, .62, .76, .90):
        for i in range(14):
            a, b = m + (spokes[i] - m) * r, m + (spokes[(i + 1) % 14] - m) * r
            c.pipe([a, (a + b) / 2 + (m - (a + b) / 2) * .10, b], .0042, rgb('#efe6ff'), 'root', 3, 4, glow=.5)
            if (i + int(r * 10)) % 4 == 0:
                c.blob(a, .017, rgb('#ffd0dc'), 'root', 5, 6, glow=.8)
    c.save(OUT, rough=.55, fuzz=.35)


# --- kappa ------------------------------------------------------------------------------------------------------------

def net(P, shell):
    """The plates of a shell: distance from the edges between them, from the middle of each, and which one it is."""
    d = np.linalg.norm(P[:, None, :2] - shell[None], axis=2)
    o = np.sort(d, 1)
    return o[:, 1] - o[:, 0], o[:, 0], d.argmin(1)


def kappa():
    """The champion of the river: belt of a wrestler, a shell like a shield, and a bow you must never answer."""
    c = Beast('yokai-kappa', 'sitter', 1.36)
    h = c.head = np.array([0, 1.36, .20])
    el, ha = np.array([.60, .86, .16]), np.array([.56, .70, .46])
    c.skeleton(root=(0, 0, 0), body=(0, .48, 0), head=(0, 1.10, .10), eyes=h, tail=(0, .52, -.34), tip=(0, .48, -.44), end=(0, .46, -.54), backL=(.22, .50, .02), backLb=(.36, .32, .14), frontL=(.36, 1.02, .04), frontLb=el)
    # Short bent legs, wide webbed feet.
    c.chain([(.20, .50, .02), (.355, .335, .15), (.335, .13, .06)], [.165, .125, .080], ['backL', 'backLb', 'backLb'], .05, 'leg', mirror=True)
    c.ball((.35, .072, .12), (.095, .060, .130), 'backLb', .04, 'foot', turn=(0, 14, 0), mirror=True)
    for a in (-.34, .10, .54):
        d = np.array([np.sin(a), 0, np.cos(a)])
        c.chain([np.array([.35, .068, .14]), np.array([.35, .062, .16]) + d * .16, np.array([.35, .035, .16]) + d * .26], [.044, .034, .026], ['backLb'], .03, 'foot', mirror=True)
    c.ball((.375, .040, .27), (.135, .014, .095), 'backLb', .02, 'web', turn=(0, 14, 0), mirror=True)
    # A round strong chest under plates, arms hanging in front.
    c.ball((0, .72, .02), (.335, .36, .285), 'body', .08, 'body')
    c.ball((0, .98, .03), (.30, .15, .20), 'body', .08, 'body')
    c.ball((0, .72, .12), (.255, .315, .235), 'body', .02, 'plate')
    c.ball((.355, 1.00, .03), (.135, .125, .130), ('body', 'frontL'), .06, 'arm', mirror=True)
    c.chain([(.38, .99, .04), el, ha - [0, -.03, .06]], [.112, .086, .060], ['frontL', 'frontLb', 'frontLb'], .05, 'arm', mirror=True)
    c.ball(el + [-.01, -.045, .10], (.082, .078, .10), 'frontLb', .05, 'arm', mirror=True)
    c.ball(ha + [0, .0, .02], (.074, .052, .078), 'frontLb', .03, 'hand', turn=(20, 0, 0), mirror=True)
    for i, (dx, dy, dz) in enumerate(((-.085, -.035, .10), (-.020, -.050, .150), (.055, -.045, .135))):
        a = ha + [dx * .35, 0, .055]
        c.chain([a, a + np.array([dx, dy * .3, dz]) * .62, a + [dx, dy - .03, dz]], [.030, .027, .021], ['frontLb'], .015, 'hand', mirror=True)
    c.chain([ha + [-.05, .02, .02], ha + [-.105, .035, .055], ha + [-.13, .02, .10]], [.030, .026, .019], ['frontLb'], .015, 'hand', mirror=True)
    c.ball(ha + [.0, -.008, .085], (.075, .012, .055), 'frontLb', .015, 'web', turn=(18, 0, 0), mirror=True)
    # The shell: a dome, its rim, plates cut in it.
    tilt = (12, 0, 0)
    c.ball((0, .76, -.20), (.440, .480, .315), 'body', .04, 'shell', turn=tilt)
    c.ball((0, .76, -.115), (.490, .530, .105), 'body', .025, 'rim', turn=tilt)
    for y in (.56, .74, .92):
        a = np.linspace(-1.15, 1.15, 9)
        wide = np.sqrt(max(.05, 1 - ((y - .72) / .32) ** 2))
        p = np.stack([np.sin(a) * .262 * wide, a * 0 + y, .115 + np.cos(a) * .243 * wide], 1)
        for q, w in zip(p, p[1:]):
            c.cone(q, w, .009, .009, 'body', .012, op=CUT)
    a = np.linspace(.42, .99, 7)
    p = np.stack([a * 0, a, .12 + .236 * np.sqrt(np.clip(1 - ((a - .72) / .316) ** 2, .02, 1))], 1)
    for q, w in zip(p, p[1:]):
        c.cone(q, w, .009, .009, 'body', .012, op=CUT)
    # Neck and head: a wide brow over sly eyes, cheeks, a beak.
    c.cone((0, 1.04, .06), h - [0, .10, .02], .155, .150, ('body', 'head'), .06, 'neck')
    c.ball(h + [0, .02, -.02], (.300, .262, .275), 'head', .06, 'head')
    c.ball(h + [0, -.10, .06], (.235, .150, .205), 'head', .08, 'head')
    c.ball(h + [.165, -.055, .140], (.110, .090, .100), 'head', .06, 'head', mirror=True)
    c.cone(h + [.045, .105, .250], h + [.225, .125, .160], .050, .042, 'head', .04, 'brow', mirror=True)
    # The beak: broad, bent down at the tip, open in a smile that goes up to the cheeks.
    c.cone(h + [0, -.045, .20], h + [0, -.070, .385], .112, .066, 'head', .04, 'beak', squash=((0, 1, 0), .70))
    c.ball(h + [0, -.095, .415], (.050, .050, .042), 'head', .04, 'beak')
    c.cone(h + [0, -.145, .18], h + [0, -.150, .335], .092, .050, 'head', .02, 'beak', squash=((0, 1, 0), .55))
    c.cone(h + [0, -.065, .24], h + [0, -.075, .36], .018, .012, 'head', .05, 'beak')
    grin = [h + [0, -.118, .46], h + [.045, -.120, .41], h + [.088, -.112, .325], h + [.118, -.088, .270]]
    for q, w in zip(grin, grin[1:]):
        c.cone(np.array(q), np.array(w), .013, .012, 'head', .010, 'mouth', op=CUT, mirror=True)
    c.ball(h + [.036, -.030, .375], (.012, .010, .014), 'head', .010, op=CUT, mirror=True)
    # The dish that keeps its strength, wet hair all around it.
    cup = h + np.array([0, .285, -.03])
    c.ball(cup - [0, .015, 0], (.185, .055, .185), 'head', .02, 'cup')
    c.ball(cup + [0, .030, 0], (.150, .050, .150), 'head', .010, 'bowl', op=CUT)
    rng = np.random.default_rng(4)
    for i in range(26):
        a = i / 26 * 2 * np.pi
        d = np.array([np.sin(a), 0, np.cos(a)])
        front = smooth(.3, .95, np.array([d[2]]))[0]
        long = (.30 - .235 * front) * (.85 + .3 * rng.random())
        s = cup + d * .185 - [0, .040, 0]
        m = h + d * [.300, 0, .285] + [0, .165 + .045 * front, -.02]
        c.chain([s, m, m + d * .035 - [0, long * .6, 0], m + d * (.045 + .03 * rng.random()) - [0, long, 0]], [.036, .046, .034, .005], ['head'], .018, 'hair')
    # Ears like fins.
    for i, (y, z, l) in enumerate(((.05, -.02, .17), (-.02, -.03, .19), (-.09, -.03, .15))):
        c.cone(h + [.265, y, z], h + [.265 + l, y + .03 - .05 * i, z - .07], .034, .008, 'head', .03, 'fin', squash=((.2, 0, 1), .55), mirror=True)

    shell = np.array([(0, .78), (0, 1.06), (0, .50), (.245, .93), (-.245, .93), (.245, .63), (-.245, .63), (.44, .78), (-.44, .78), (.22, 1.22), (-.22, 1.22), (.22, .34), (-.22, .34), (.44, 1.08), (-.44, 1.08), (.44, .48), (-.44, .48)])

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = k.x, k.y, P[:, 2]
        n = noise(P, 6) * .5 + noise(P, 17) * .5
        col = np.tile(rgb('#3f9d63'), (len(P), 1))
        col = mix(col, rgb('#135a4c'), np.clip(smooth(.0, 1, N[:, 1] + (n - .5) * 1.4) * .55 + smooth(-.1, -.8, N[:, 2]) * .4, 0, 1))
        col = mix(col, rgb('#b6df86'), np.clip(smooth(.1, -.7, N[:, 1] + (n - .5) * .5) * .75, 0, 1) * (1 - k.on('foot', soft=.02)))
        # Spots of a frog, dark with a light ring.
        for seed, f, cut in ((4., 7., .66), (13., 13., .70)):
            v = noise(P + seed, f)
            on = smooth(-.2, .4, N[:, 1] - N[:, 2] * .3 + .2)
            col = mix(col, rgb('#8fd07a'), smooth(cut - .05, cut - .02, v) * .5 * on)
            col = mix(col, rgb('#0e4a42'), smooth(cut - .01, cut + .03, v) * .75 * on)
        front = smooth(.012, -.004, k.near('plate') - np.minimum(k.near('arm', 'hand', 'leg'), k.near('rim'))) * (N[:, 2] > -.1) * k.on('plate', soft=.012, rough=0) * (z > .1)
        belly = mix(np.tile(rgb('#e8d9a0'), (len(P), 1)), rgb('#b98f4a'), np.clip(smooth(.45, .8, n) * .6 + smooth(.05, .27, x) * .4, 0, 1))
        belly = belly * (.90 + .16 * np.sin(y * 170 + n * 5) * .5)[:, None]
        col = mix(col, belly, front)
        edge, mid, which = net(P, shell)
        back = k.on('shell', soft=.014, rough=0) * (z < -.13)
        tone = np.random.default_rng(2).random(len(shell))[which]
        plate_ = mix(mix(np.tile(rgb('#4a2c18'), (len(P), 1)), rgb('#6b4322'), tone), rgb('#d59a4a'), smooth(.15, .0, mid) * .75)
        plate_ = mix(plate_, rgb('#2a180e'), smooth(.2, .9, np.sin(mid * 105 + n * 3)) * .42)
        plate_ = mix(plate_, rgb('#1c100a'), smooth(.024, .008, edge))
        moss = smooth(.5, .75, noise(P + 3, 9) * .6 + noise(P, 33) * .4) * smooth(-.1, .6, N[:, 1])
        plate_ = mix(plate_, mix(np.tile(rgb('#3f7a34'), (len(P), 1)), rgb('#9ac85a'), smooth(.45, .7, noise(P, 40))), moss)
        col = mix(col, plate_, back)
        rim = k.on('rim', soft=.010, rough=0) * (1 - back) * smooth(.0, .02, np.minimum(k.near('body', 'arm', 'neck', 'leg'), k.near('plate')) - k.near('rim') + .004)
        ring = np.arctan2(P[:, 0], y - .76)
        col = mix(col, mix(np.tile(rgb('#caa04e'), (len(P), 1)), rgb('#6f4420'), smooth(.55, .95, np.abs(np.sin(ring * 13)))), rim)
        rest = k.near('body', 'arm', 'hand', 'shell', 'rim', 'neck')
        beak_ = smooth(.006, -.006, k.near('beak') - np.minimum(k.near('head'), rest))
        horn = mix(np.tile(rgb('#f3b23a'), (len(P), 1)), rgb('#b8621a'), np.clip(smooth(h[2] + .30, h[2] + .20, z) * .55 + smooth(.5, .8, n) * .35, 0, 1))
        horn = mix(horn, rgb('#5a3418'), smooth(h[2] + .43, h[2] + .47, z) * .45)
        col = mix(col, horn, beak_)
        col = mix(col, rgb('#4a1a12'), smooth(.012, -.002, k.near('mouth')) * (z > h[2]))
        col = mix(col, rgb('#ff8f6a'), np.exp(-(((x - .215) / .05) ** 2 + ((y - h[1] + .05) / .035) ** 2)) * .45 * (z > h[2]))
        col = mix(col, rgb('#8fe0b0'), k.on('web', soft=.012, rough=0) * (1 - k.on('foot', 'hand', soft=.012, rough=0)))
        ear = k.on('fin', soft=.015, rough=0) * smooth(.24, .30, x)
        col = mix(col, rgb('#f2a24a'), ear * smooth(.27, .42, x))
        hair = smooth(.008, -.006, k.near('hair') - np.minimum(np.minimum(k.near('head', 'brow', 'beak', 'fin'), k.near('cup')), rest) + .004)
        ink = mix(np.tile(rgb('#10231f'), (len(P), 1)), rgb('#3f8f78'), smooth(.55, .95, strands(P, F, .02, .4)) * .6)
        ink = mix(ink, rgb('#9fe0cf'), np.exp(-((y - h[1] - .165 - .012 * np.sin(np.arctan2(P[:, 0], z) * 12)) / .018) ** 2) * .55)
        col = mix(col, ink, hair)
        dish = smooth(.006, -.006, k.near('cup') - k.near('hair', 'head')) * (y > h[1] + .2)
        glaze = mix(np.tile(rgb('#f4ead2'), (len(P), 1)), rgb('#3a6fb0'), smooth(.4, .8, np.sin(np.arctan2(P[:, 0], z - cup[2]) * 16)) * smooth(.150, .160, np.hypot(P[:, 0], z - cup[2])))
        col = mix(col, glaze, dish)
        c.memo_tones = np.zeros(len(P)), np.zeros(len(P))
        return k.grain(col, .2)

    def relief(c, P, N, F):
        edge, mid, _ = net(P, shell)
        back = smooth(.014, 0, c.near(P, 'shell')) * (P[:, 2] < -.13)
        hair = smooth(.012, 0, c.near(P, 'hair')) * smooth(-.004, .008, c.near(P, 'head', 'cup'))
        soft = np.maximum(back, hair)
        # Skin of a frog: small grains and a few warts.
        warts = smooth(.72, .84, noise(P + 7, 26)) * .010 + (noise(P, 42) - .5) * .006 + (noise(P, 85) - .5) * .0025
        plain_ = smooth(.0, .02, c.near(P, 'beak', 'cup'))
        return back * (smooth(.0, .030, edge) * .020 + np.sin(mid * 105) * .0016 + (noise(P, 30) - .5) * .006) + hair * ((strands(P, F, .014, .4) - .5) * .014) + (1 - soft) * warts * plain_
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=11000, sigma=.03)
    c.eye((.43, .10, .88), .074, .066, '#ffc21e', '#2f8558', slit=.72, roll=12, only=('head', 'brow'))
    # Water in the dish.
    w = cup + [0, .012, 0]
    c.blob(w, (.150, .014, .150), rgb('#6fe0f6'), 'head', 7, 22, rough=.06, glow=.30)
    for q, r in (((.05, .013, .06), .032), ((-.06, .013, -.02), .020)):
        a = np.linspace(0, 2 * np.pi, 15)
        c.pipe(w + np.array(q) + np.stack([np.sin(a) * r, a * 0, np.cos(a) * r], 1), .0035, rgb('#ffffff'), 'head', 4, glow=.6)
    # The belt of the wrestlers, dark blue, with its stiff strings and a sacred rope over it.
    from hosts import ribbon
    away = ('hand', 'arm', 'leg', 'shell', 'rim', 'foot', 'web')
    ribbon(c, np.linspace(-np.pi - .07, np.pi + .07, 5), [.475] * 5, .085, '#23356e', away=('hand', 'arm', 'leg', 'foot', 'web'), lift=.018, thick=.030, n=48, stripes='#d9a441')
    f = c.on_body(np.array([[0, .47, 0.]]), np.array([[0, 0, 1.]]), .060, .8, away)[0]
    c.leaf(f + [0, .07, -.01], f + [0, -.30, .03], .105, (0, 0, 1), rgb('#23356e'), 'body', n=9, fold=-.12, thick=.02, bend=.05, edge='#d9a441', rough=.8, shape=lambda t: .80 + .20 * t)
    for i in range(9):
        x = (i - 4) * .048
        a = f + [x, -.075, .012 - abs(x) * .35]
        c.pipe([a, a + [x * .10, -.085, .012], a + [x * .22, -.185 - .01 * (i % 2), .006]], [.0115, .0125, .006], rgb('#ffcf5a') if i % 2 else rgb('#f6eedc'), 'body', 6, 5, rough=.6)
    a = np.linspace(-np.pi, np.pi, 49)
    q = c.on_body(np.stack([a * 0, a * 0 + .565, a * 0], 1), np.stack([np.sin(a), a * 0, np.cos(a)], 1), .040, .8, away[:3] + ('foot', 'web'))
    for _ in range(3):
        q[1:-1] = .5 * q[1:-1] + .25 * (q[2:] + q[:-2])
    out = unit((q - [0, .565, 0]) * [1, 0, 1])
    for j in range(2):
        t = np.linspace(0, 1, 145)
        g = np.stack([np.interp(t, np.linspace(0, 1, 49), q[:, i]) for i in range(3)], 1)
        o = np.stack([np.interp(t, np.linspace(0, 1, 49), out[:, i]) for i in range(3)], 1)
        w2 = t * 2 * np.pi * 22 + j * np.pi
        c.pipe(g + (o * np.cos(w2)[:, None] + np.array([0, 1., 0]) * np.sin(w2)[:, None]) * .018, .023, rgb('#efdfae'), 'body', 6, rough=.95)
    for t in (-.52, .0, .52):
        p = c.on_body(np.array([[0, .55, 0.]]), np.array([[np.sin(t), 0, np.cos(t)]]), .085, .8, away)[0]
        for j, dx in enumerate((0, .024, 0)):
            top = p + np.array([dx, -.012 - j * .046, .004 * j])
            c.leaf(top, top - [0, .054, -.003], .030, (np.sin(t), 0, np.cos(t)), rgb('#ffffff'), 'body', n=2, across=(-1, 1), fold=0, thick=.004, shape=lambda t: np.ones_like(t))
    # What it loves: a cucumber, held like a club.
    g = ha + np.array([-.02, -.012, .085])
    d = unit(np.array([-.42, .80, .30]))
    p = curve([g - d * .20, g + d * .02 + [.014, 0, .01], g + d * .24 + [.018, 0, .02], g + d * .46], 15)
    r = np.array([.012, .042, .054, .058, .060, .060, .060, .060, .060, .060, .058, .054, .048, .036, .010])
    V, T = tube(p, r, 14)
    i = np.argmin(np.linalg.norm(V[:, None] - p[None], axis=2), 1)
    q = unit(V - p[i] + 1e-6)
    V = V + q * (.007 * (noise(V, 60) > .62))[:, None]
    ang = np.arctan2(q @ unit(np.cross(d, [0, 0, 1])), q[:, 2])
    c.plain(V, facing(V, T, lambda m: m - p[np.argmin(np.linalg.norm(m[:, None] - p[None], axis=2), 1)]), mix(mix(np.tile(rgb('#2f7f2c'), (len(V), 1)), rgb('#a5d86a'), smooth(.5, 1, np.cos(ang * 7)) * .8), rgb('#d9ef9a'), smooth(10, 14, i)), 'frontLb', rough=.35)
    blossom(c, p[-1] + d * .012, .052, d, 'frontLb', color='#ffd84a', heart='#ff9a3c')
    # Drops, lily pads and a lotus under it.
    for x, y, z, r in ((.78, 1.2, .2, .050), (-.76, 1.0, .25, .038), (.66, 1.62, .0, .034), (-.62, 1.70, -.05, .045), (-.84, .62, .1, .028)):
        sky.bubble(c, (x, y, z), r, 'root')
    c.save(OUT, rough=.48, fuzz=.15)


# --- bakeneko ---------------------------------------------------------------------------------------------------------

def bakeneko():
    """A cat so old that it stands up, puts on the robe of its master and dances when nobody looks."""
    c = Beast('yokai-bakeneko', 'sitter', 1.26)
    h = c.head = np.array([0, 1.52, .14])
    er, hr = np.array([-.50, 1.18, .12]), np.array([-.66, 1.50, .24])
    el, hl = np.array([.50, .94, .16]), np.array([.60, 1.00, .44])
    a = np.array([(0, .62, -.20), (.10, .50, -.44), (.36, .56, -.66), (.58, .86, -.70), (.62, 1.20, -.56), (.54, 1.46, -.44)])
    b = a * [-1, 1, 1] + [[0, 0, 0], [0, .02, 0], [-.06, .04, 0], [-.06, .10, .04], [-.04, .16, .06], [.02, .22, .06]]
    c.skeleton(root=(0, 0, 0), body=(0, .66, -.02), head=(0, 1.26, .06), eyes=h, tail=a[0], tip=a[2], end=a[4], tail2=b[0], tip2=b[2], end2=b[4], earL=h + [.17, .24, -.03], backL=(.16, .62, 0), backLb=(.19, .32, .10), frontL=(.24, 1.17, .02), frontLb=el)
    # A robe that is too short, torn at the hem.
    c.cone((0, 1.12, .0), (0, .70, .0), .215, .265, 'body', .06, 'robe', flow=DOWN)
    c.ball((0, 1.10, .0), (.265, .135, .185), 'body', .06, 'robe', flow=DOWN)
    c.cone((0, .74, .0), (0, .32, .0), .255, .350, ('body', 'root'), .05, 'robe', flow=DOWN)
    c.ball((0, .06, 0), (.8, .335, .8), 'root', .012, 'under', op=CUT)
    c.ball((.0, .30, .40), (.085, .30, .30), 'root', .02, 'slit', op=CUT)
    for i, x in enumerate((-.26, -.10, .14, .27)):
        for sg in (1, -1):
            c.cone((x, .30, sg * .34 * np.sqrt(1 - (x / .40) ** 2)), (x * 1.02, .43 + .03 * (i % 2), sg * .33 * np.sqrt(1 - (x / .40) ** 2)), .045, .008, 'root', .006, 'tear', op=CUT)
    # Hind legs of a cat that walks on its toes.
    c.chain([(.15, .55, .04), (.215, .37, .13), (.195, .17, -.03), (.20, .07, .05)], [.125, .100, .062, .062], ['backL', 'backLb', 'backLb', 'backLb'], .05, 'leg', mirror=True)
    c.ball((.205, .058, .12), (.082, .056, .125), 'backLb', .03, 'foot', mirror=True, hair=.4)
    for dx in (-.028, .028):
        c.cone((.205 + dx, .03, .25), (.205 + dx, .10, .225), .007, .005, 'backLb', .012, op=CUT, mirror=True)
    c.cone((0, 1.16, .03), h - [0, .12, .02], .135, .150, ('body', 'head'), .05, 'neck')
    for s_, e, w, A, B in ((1, el, hl, 'frontL', 'frontLb'), (-1, er, hr, 'frontR', 'frontRb')):
        up = np.array([.23 * s_, 1.15, .01])
        d = unit(w - e)
        c.cone(up, e, .105, .120, (A, A), .05, 'sleeve', flow=DOWN)
        c.cone(e, e + d * .14, .120, .150, (A, B), .04, 'sleeve', flow=DOWN)
        c.cone(e + d * .04, e + d * .06 - [0, .19, 0], .10, .095, B, .05, 'sleeve', flow=DOWN)
        c.cone(e + d * .125, e + d * .32, .118, .14, B, .012, 'cuff', op=CUT)
        c.cone(e, w, .070, .056, B, .02, 'arm')
        c.cone(e + d * .16, e + d * .10 + [0, -.13, -.02], .05, .004, B, .03, 'arm')
        # A limp paw, as in the dance.
        p = w + d * .02
        q = p + unit(d * .35 + [0, -.9, .55]) * .075
        c.ball(q, (.070, .076, .070), B, .035, 'hand', hair=.4)
        c.cone(p, q, .056, .060, B, .03, 'hand')
        for dx in (-.026, .026):
            c.cone(q + [dx, -.08, .035], q + [dx, -.02, .080], .007, .005, B, .012, op=CUT)
    # A long face: high cheeks, thick muzzle, a smile from one ear to the other.
    c.ball(h + [0, .03, -.01], (.315, .265, .275), 'head', .07, 'head')
    c.ball(h + [.165, -.085, .080], (.150, .120, .145), 'head', .07, 'head', mirror=True)
    c.ball(h + [0, -.130, .10], (.190, .110, .190), 'head', .07, 'jaw', hair=.5)
    c.cone(h + [0, .02, .20], h + [0, -.035, .335], .080, .052, 'head', .06, 'muzzle', hair=.4)
    c.ball(h + [.062, -.080, .290], (.082, .058, .080), 'head', .035, 'muzzle', mirror=True, hair=.4)
    c.cone(h + [.05, .115, .235], h + [.215, .150, .150], .045, .035, 'head', .035, 'brow', mirror=True)
    for A, B, r in (((.24, -.03, .02), (.46, .02, -.10), .085), ((.24, -.11, .02), (.49, -.12, -.08), .090), ((.20, -.18, .03), (.40, -.27, -.03), .085), ((.12, -.21, .06), (.20, -.37, .06), .075)):
        c.cone(h + A, h + B, r, .005, 'head', .05, 'cheek', mirror=True)
    for x, dx, l in ((0, .02, .16), (.075, .05, .13), (-.07, -.05, .14)):
        c.cone(h + [x, .24, .06], h + [x + dx, .26 + l, .02], .055, .005, 'head', .04, 'cheek')
    Pointed(.18, (.30, .60), .135, thick=.42)(c, h)
    # A bite out of one ear.
    e0 = h + [.275, .43, -.04]
    c.ball(e0 + [.030, .0, .0], (.030, .034, .08), 'earL', .008, 'tear', op=CUT)
    grin = [h + [0, -.128, .40], h + [.060, -.142, .375], h + [.130, -.120, .310], h + [.195, -.065, .235], h + [.228, .000, .190]]
    for q, w in zip(grin, grin[1:]):
        c.cone(np.array(q), np.array(w), .021, .018 if w[0] < .2 else .006, 'head', .010, 'mouth', op=CUT, mirror=True)
    c.smile_at = grin
    n = h + np.array([0, .000, .378])
    c.nose = n
    c.tails = [tail_shape(c, 'a', a, [.070, .080, .095, .110, .105, .040], locks=10), tail_shape(c, 'b', b, [.070, .080, .095, .110, .105, .040], tuple(f'{x}2' for x in ('tail', 'tip', 'end')), 10, 1.4)]
    for y, z, m, l in ((1.16, .115, 3, .15), (1.07, .150, 3, .15), (.97, .175, 2, .13)):
        for i in range(m):
            x = (i - (m - 1) / 2) * .062
            c.cone((x, y, z - abs(x) * .4), (x * 1.15, y - l, z + .075 - abs(x) * .5), .055, .005, 'body', .05, 'ruff')

    FUR = ('head', 'neck', 'ruff', 'cheek', 'arm', 'hand', 'leg', 'foot', 'tail', 'jaw')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = k.x, k.y, P[:, 2]
        col = np.tile(rgb('#5b4a78'), (len(P), 1))
        col = mix(col, rgb('#2a2042'), smooth(.0, 1, N[:, 1] + k.wob * 1.5) * .65)
        band_ = smooth(.2, .75, np.sin((y + k.wob * .5 + x * .35) * 34)) * k.on('arm', 'leg', soft=.04)
        col = mix(col, rgb('#1c1430'), band_ * .9)
        t = tail_part(c, P) * k.on('tail', soft=.05) * (z < -.15)
        col = mix(col, rgb('#1c1430'), smooth(.15, .7, np.sin(t * 34 + k.wob * 5)) * (t > .02) * .9)
        col = mix(col, rgb('#6fd6ff'), smooth(.78, .96, t + k.wob))
        pale = np.clip(k.on('muzzle', 'jaw', soft=.05) * smooth(h[1] + .02, h[1] - .04, y + k.wob * .4) + k.on('ruff', soft=.04) + k.on('hand', 'foot', soft=.03) * .8 + k.on('cheek', soft=.02) * smooth(h[1] - .06, h[1] - .16, y) * .8, 0, 1)
        col = mix(col, rgb('#e4d8ee'), pale)
        flat = P * [1, 1, 0]
        headed = k.on('head', 'brow', 'cheek', soft=.05) * (z > h[2])
        for x0, w in ((0, .020), (.070, .017), (.135, .013)):
            col = mix(col, rgb('#1c1430'), stroke(flat, [(x0, h[1] + .15, 0), (x0 * 1.15, h[1] + .22, 0), (x0, h[1] + .31, 0)], w) * headed)
        for y0 in (-.02, -.075):
            col = mix(col, rgb('#1c1430'), stroke(flat, [(.215, h[1] + y0, 0), (.29, h[1] + y0 - .005, 0), (.37, h[1] + y0 + .02, 0)], .013) * headed)
        # Red shadow around the eyes, like the actors of the theatre.
        col = mix(col, rgb('#d8203a'), stroke(flat, [(.085, h[1] + .030, 0), (.165, h[1] + .065, 0), (.265, h[1] + .155, 0)], .038, .014) * headed * .9)
        col = mix(col, rgb('#e98aa6'), k.on('inner', soft=.02, rough=.05) * (N[:, 2] > .05) * smooth(-.005, .012, k.near('tuft')))
        col = mix(col, rgb('#3a0818'), smooth(.012, -.004, k.near('mouth')) * (z > h[2]))
        # The robe of its master: indigo with a pattern of hemp leaves, worn, with a red lining.
        cloth = woven(P, '#1f3f7a', '#0f1f48', k)
        ang = np.arctan2(P[:, 0], z)
        u, v = ang * 13 / np.pi * 2, y * 12.5
        L = np.minimum.reduce([np.abs((u * np.cos(q) + v * np.sin(q)) % 1 - .5) for q in (0, np.pi / 3, 2 * np.pi / 3)])
        leaf_ = smooth(.055, .025, L) * smooth(.25, .6, noise(P, 6) + .25)
        sleeve = smooth(.004, -.004, k.near('sleeve') - k.near('robe'))
        cloth = mix(cloth, rgb('#cfe0f2'), leaf_ * .75 * (1 - sleeve))
        w = P[:, None, 1:] - np.array([(yy, zz) for yy in (.80, .95, 1.10, 1.26, 1.40) for zz in (.0, .14, .28)])[None]
        dot_ = np.linalg.norm(w, axis=2).min(1)
        cloth = mix(cloth, rgb('#cfe0f2'), sleeve * smooth(.004, -.004, np.abs(dot_ - .036) - .007) * .8)
        cloth = mix(cloth, rgb('#c22038'), smooth(.012, -.004, k.near('cuff')) * sleeve)
        cloth = mix(cloth, rgb('#c22038'), k.on('robe', soft=.02, rough=0) * smooth(.014, .004, np.abs(k.near('slit'))) * (y < .62) * (z > 0))
        near = k.near('robe', 'sleeve') - k.near(*[t for t in FUR if t not in ('leg', 'tail')])
        opening = smooth(.0, .02, np.interp(y, [.92, 1.02, 1.12, 1.22], [-.05, .30, .75, 1.3]) - np.abs(ang)) * (z > 0) * (y > .9) * (1 - sleeve)
        on = smooth(.004, -.008, near - .004) * (1 - opening) * smooth(.388, .394, y) * smooth(-.004, .004, k.near('tail') - k.near('robe', 'sleeve') + .012 * (z > -.2))
        c.memo_cloth = on
        col = mix(col, rgb('#e4d8ee') * (.84 + .22 * k.hair + .06 * k.lock)[:, None], opening * k.on('robe', soft=.03, rough=0))
        col = mix(col, cloth, on)
        c.memo_tones = np.zeros(len(P)), smooth(.86, .98, t) * (1 - on)
        return k.grain(col, .8)

    def relief(c, P, N, F):
        on = smooth(.006, -.008, c.near(P, 'robe', 'sleeve') - c.near(P, *FUR))
        return fur_relief(short=('muzzle', 'foot', 'hand', 'jaw'))(c, P, N, F) * (1 - on) + cloth_relief(P, .026, .06) * on
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=11500, sigma=.03, clump=fur_clump(.020, bare=('muzzle', 'foot', 'hand', 'jaw', 'robe', 'sleeve')))
    c.eye((.45, .13, .86), .084, .066, '#ffd21e', '#4a3a66', slit=.92, roll=20, only=('head', 'brow', 'muzzle'))
    c.blob(n + [0, -.004, 0], (.040, .028, .028), rgb('#e0587a'), 'head', 10, 14, rough=.3)
    # Teeth all along the smile, two fangs.
    g = curve(np.array(grin), 24)
    for i in range(1, 21, 2):
        q = g[i]
        o = unit(np.array([q[0] * 1.1, 0, .30]))
        big = .040 if i == 7 else .016 + .004 * (i % 4 == 1)
        c.pipe([q + [0, .016, 0] - o * .016, q + [0, .016 - big * 1.05, 0] - o * (.010 if i != 7 else .0)], [.0125 if i != 7 else .016, .002], rgb('#fff8e6'), 'head', 6, rough=.25, mirror=True)
        if i != 7:
            c.pipe([q - [0, .018, 0] - o * .018, q - [0, .002, 0] - o * .014], [.011, .002], rgb('#f3e8cc'), 'head', 5, rough=.3, mirror=True)
    c.whiskers(h + [.105, -.070, .345], long=.46, thick=.0055)
    # The towel of the dancers over its head, one corner hanging.
    from hosts import ribbon
    m = 21
    u = np.linspace(-1, 1, m)
    X, Z = np.meshgrid(u, u)
    X, Z = X.ravel(), Z.ravel()
    d = unit(np.stack([X * .62, .55 + X * 0, Z * .55 - .05], 1))
    base = c.on_body(np.tile(h - [0, .02, 0], (len(d), 1)), d, .034, .9, ('ear', 'inner', 'tuft', 'cheek', 'tear'))
    side = np.maximum(np.abs(X), np.abs(Z))
    drop = smooth(.60, 1.0, np.abs(X)) * .11 + smooth(.70, 1.0, np.abs(Z)) * .05
    base = base + np.stack([np.sign(X) * drop * .10, -drop + .010 * np.sin(X * 9 + Z * 5) * side, np.sign(Z) * drop * .25], 1)
    for off, inner in ((0, False), (-.012, True)):
        V, T = grid((base + d * off).reshape(m, m, 3))
        c1 = np.tile(rgb('#f8f2e4'), (len(V), 1)) * (.93 + .10 * noise(V, 14))[:, None]
        c1 = mix(c1, rgb('#2a5fae'), ((np.abs(np.abs(Z) - .72) < .07) | (np.abs(np.abs(Z) - .50) < .03)).astype(float))
        rr = np.hypot(X, Z)
        c1 = mix(c1, rgb('#c22038'), smooth(.05, .0, np.abs(rr - .22) - .05))
        c.plain(V, facing(V, T, lambda q: (q - h) * (-1 if inner else 1)), c1, 'head', rough=.95)
    # Collar, sash tied in front, a gourd and a bell.
    away = ('hand', 'sleeve', 'arm', 'head', 'neck', 'cheek', 'jaw', 'cuff', 'muzzle', 'ruff', 'tail')
    for sg in (1, -1):
        ribbon(c, [sg * 2.4, sg * 1.5, sg * .95, sg * .55, sg * .18, sg * -.18], [1.225, 1.21, 1.16, 1.07, .96, .84], .034, '#c22038', away=away, lift=.014 + .006 * (sg > 0), thick=.014, stripes='#7a1024')
    ribbon(c, np.linspace(-np.pi - .07, np.pi + .07, 5), [.800] * 5, .056, '#e8a92e', away=away, lift=.016, thick=.018, n=48, stripes='#a8501c')
    f = c.on_body(np.array([[0, .80, 0.]]), np.array([[-.25, 0, 1.]]), .046, .8, away)[0]
    c.blob(f, (.052, .048, .034), rgb('#e8a92e'), 'body', 8, 12, rough=.85)
    for dx, l, w in ((.06, .30, .042), (-.05, .26, .042)):
        c.leaf(f, f + [dx, -l, .09], w, (0, 0, 1), rgb('#e8a92e'), 'body', n=8, bend=-.05, fold=.2, thick=.012, rough=.85, edge='#a8501c', shape=lambda t: .55 + .45 * t)
    g0 = c.on_body(np.array([[0, .74, 0.]]), np.array([[.75, 0, .75]]), .070, .8, away)[0]
    for dy, r in ((-.02, .050), (-.105, .074)):
        c.blob(g0 + [0, dy, 0], r, rgb('#c8641e'), 'body', 10, 14, rough=.3)
    c.pipe([g0 + [0, .02, 0], g0 + [0, .065, 0]], [.016, .014], rgb('#5a2a12'), 'body', 7)
    c.pipe([g0 + [.0, -.05, .045], g0 + [.02, .05, .02], g0 + [-.03, .10, -.04]], .008, rgb('#c22038'), 'body', 5, 6)
    c.bell(h + [0, -.300, .205], .056, 'head')
    c.collar(h - [0, .245, .05], (0, 1, .22), 'head', '#c22038', radius=.030, bell=False, outside=('ruff', 'cheek', 'arm', 'robe', 'sleeve', 'jaw', 'muzzle'))
    # Two ghost fires at the end of the tails, others that dance around.
    from paws import flame
    for q, b_ in ((c.tails[0][-1], 'end'), (c.tails[1][-1], 'end2')):
        flame(c, q + [0, .10, .03], .088, b_, '#2f8cff', '#dff6ff')
    for i, (q, b_) in enumerate((((.88, 1.40, .10), 'root'), ((-.92, .86, .18), 'root'), ((.10, 2.14, -.22), 'head'))):
        flame(c, np.array(q), .052, b_, '#2f8cff', '#dff6ff')
    c.save(OUT)


# --- umibozu ----------------------------------------------------------------------------------------------------------

def umibozu():
    """The monk of the sea: he comes up on calm nights, black as the deep, with the beads of the temples he has sunk."""
    arms = []
    for s in (1, -1):
        arms.append([(s * .46, .34, .22), (s * .86, .30, .50), (s * 1.10, .66, .56), (s * .98, 1.06, .54), (s * .78, 1.12, .60)])
        arms.append([(s * .46, .30, -.26), (s * .96, .34, -.42), (s * 1.26, .74, -.36), (s * 1.18, 1.16, -.22), (s * .96, 1.30, -.12)])
    c = Beast('yokai-umibozu', 'sitter', 1.50)
    h = c.head = np.array([0, 1.36, .16])
    c.skeleton(root=(0, 0, 0), body=(0, .14, 0), head=(0, .98, .06), eyes=h, tail=(0, .3, -.3), **limbs([[q[0], q[1], q[2]] for q in arms]))
    # A mountain of water with the shoulders of a wrestler and a bald head.
    c.cone((0, .06, 0), (0, .60, 0), .60, .46, 'body', .12, 'body', flow=DOWN)
    c.ball((0, .80, .0), (.50, .26, .36), 'body', .12, 'body', flow=DOWN)
    c.ball((.36, .84, .02), (.22, .18, .21), 'body', .08, 'body', mirror=True, flow=DOWN)
    c.cone((0, .92, .03), h - [0, .14, .03], .26, .25, ('body', 'head'), .10, 'body', flow=DOWN)
    c.ball(h + [0, .07, -.03], (.325, .355, .330), 'head', .08, 'head')
    c.ball(h + [0, -.12, .07], (.255, .200, .230), 'head', .08, 'head')
    c.ball(h + [.165, -.065, .170], (.105, .080, .090), 'head', .06, 'head', mirror=True)
    c.cone(h + [.040, .085, .295], h + [.235, .130, .190], .058, .050, 'head', .04, 'brow', mirror=True)
    c.ball(h + [.130, .030, .300], (.078, .044, .050), 'head', .03, 'socket', op=CUT, turn=(0, 0, 10), mirror=True)
    c.cone(h + [0, .06, .29], h + [0, -.055, .345], .040, .050, 'head', .04, 'nose')
    c.ball(h + [.045, -.065, .315], (.036, .028, .036), 'head', .025, 'nose', mirror=True)
    c.ball(h + [.315, .00, -.03], (.040, .080, .055), 'head', .03, 'ear', mirror=True)
    # A great mouth, and a beard of tentacles.
    mouth = [h + [0, -.150, .40], h + [.075, -.146, .36], h + [.150, -.118, .27], h + [.190, -.080, .22]]
    for q, w in zip(mouth, mouth[1:]):
        c.cone(np.array(q), np.array(w), .021, .015, 'head', .012, 'mouth', op=CUT, mirror=True)
    for i, (x, l, curl) in enumerate(((0, .50, .05), (.075, .44, .08), (-.075, .46, -.06), (.150, .34, .12), (-.150, .36, -.12), (.215, .24, .13), (-.215, .24, -.13))):
        a = h + [x * .9, -.225, .235 - abs(x) * .55]
        q = curve(np.array([a, a + [x * .25, -l * .40, .075], a + [x * .5 + curl * .5, -l * .80, .060], a + [x * .5 + curl * 1.6, -l, .10], a + [x * .5 + curl * 2.1, -l * .84, .12]]), 9)
        r = np.linspace(.060, .010, 9)
        for j in range(8):
            c.cone(q[j], q[j + 1], r[j], r[j + 1], 'head' if j < 5 else 'head', .025, 'beard')
    lines = []
    for i, q in enumerate(arms):
        q = curve(np.array(q), 13)
        r = np.linspace(.155, .030, 13)
        b = [f'{n}{i + 2}' for n in ('tail', 'tip', 'end')]
        for j in range(12):
            c.cone(q[j], q[j + 1], r[j], r[j + 1], (b[min(2, j // 4)], b[min(2, (j + 1) // 4)]), .05, 'arm')
        # The tip rolls up.
        d = unit(q[-1] - q[-2])
        side = np.array([0, -1., 0])
        p0 = q[-1]
        for j, (u, v) in enumerate(((.05, .03), (.06, .09), (.01, .115), (-.02, .075))):
            p1 = q[-1] + d * u + side * v
            c.cone(p0, p1, .030 - .005 * j, .026 - .005 * j, b[2], .015, 'arm')
            p0 = p1
        lines.append(q)
    # Waves with claws of foam, as in the old prints.
    c.ball((0, -.44, 0), (1.3, .40, 1.3), 'root', .03, 'under', op=CUT)
    for i in range(10):
        a = i / 10 * 2 * np.pi + .2
        big = 1.05 + .30 * np.sin(i * 2.4 + .6)
        at = lambda t, r, y: np.array([np.sin(a + t) * r, y, np.cos(a + t) * r])
        q = [at(-.10, .58, .05), at(.10, .74, .22 * big), at(.28, .84, .40 * big), at(.46, .93, .45 * big), at(.58, .99, .38 * big)]
        for (u, v), (r0, r1) in zip(zip(q, q[1:]), ((.17, .125), (.125, .080), (.080, .052), (.052, .030))):
            c.cone(u, v, r0, r1, 'root', .05, 'wave')
        for j in range(6):
            t = .16 + j * .085
            s0 = np.array([np.interp(t, [-.10, .10, .28, .46, .58], [p[m] for p in q]) for m in range(3)])
            o = unit(at(t, 1, 0) * [1, 0, 1])
            top = s0 + [0, .055, 0] + o * .045
            f = top + o * .085 + [0, .030, 0]
            c.cone(top, f, .040, .028, 'root', .025, 'foam')
            c.cone(f, f + o * .045 + unit(at(t + 1.57, 1, 0)) * .02 - [0, .065, 0], .024, .006, 'root', .015, 'foam')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F, lock=.10)
        x, y, z = P.T
        ax = k.x
        n = noise(P * [1, .5, 1], 4) - .5
        fine = noise(P, 14)
        col = mix(np.tile(rgb('#071a3f'), (len(P), 1)), rgb('#154a8c'), smooth(-.3, 1., N[:, 1] + n))
        col = mix(col, rgb('#1c86b8'), smooth(.70, .10, y + n * .35) * .8)
        down = np.tile(DOWN, (len(P), 1))
        flow = smooth(.58, .80, strands(P, down, .05, .9))
        body = k.on('body', soft=.03, rough=.1) * (1 - k.on('head', soft=.10))
        col = mix(col, rgb('#4fb4e0'), flow * .55 * body)
        # Under the skin the lights of the deep: rings on the skull, lines down the cheeks and the shoulders.
        hot = np.zeros(len(P))
        flat = P * [1, 1, 0]
        front = (z > h[2] - .05)
        for pts, w in (([(0, h[1] + .40, 0), (0, h[1] + .30, 0), (0, h[1] + .19, 0)], .017), ([(.055, h[1] + .37, 0), (.075, h[1] + .27, 0), (.045, h[1] + .185, 0)], .011), ([(.125, h[1] + .32, 0), (.150, h[1] + .25, 0), (.120, h[1] + .195, 0)], .009),
                       ([(.205, h[1] - .01, 0), (.235, h[1] - .08, 0), (.205, h[1] - .16, 0)], .010), ([(.250, h[1] + .04, 0), (.280, h[1] - .05, 0), (.255, h[1] - .14, 0)], .008)):
            hot = np.maximum(hot, stroke(flat, pts, w, .005) * front * k.on('head', 'brow', soft=.05, rough=0))
        q = P - (h + [0, .07, -.03])
        lat = np.arctan2(q[:, 1], np.hypot(q[:, 0], q[:, 2]))
        lon = np.arctan2(q[:, 0], q[:, 2])
        crown = k.on('head', soft=.05, rough=0) * (z < h[2] + .05) * (y > h[1] - .1)
        spots = np.hypot((lon * 5.1 / np.pi * 2 + .5 * (np.floor(lat * 5.2) % 2)) % 1 - .5, (lat * 5.2) % 1 - .5)
        hot = np.maximum(hot, crown * smooth(.16, .11, spots) * .9)
        stars = smooth(.865, .885, noise(P + 11, 34)) * (y > .42) * (1 - k.on('beard', 'brow', soft=.02))
        # Suckers on the inside of the arms.
        arm = k.on('arm', soft=.02, rough=.05) * smooth(-.01, .02, k.near('body') + .01)
        cup = np.zeros(len(P))
        for q in lines:
            f = curve(q, 90)
            j = np.linalg.norm(P[:, None] - f[None], axis=2).argmin(1)
            m = np.linalg.norm(P - f[j], axis=1) < .24
            inward = unit(np.array([-np.sign(q[5][0]), .25, .55]))
            o = unit(P - f[j])
            r = np.linspace(.155, .030, 90)[j]
            step = np.cumsum(1 / np.linspace(6.5, 2.6, 90))
            u = (step[j] % 1 - .5) * np.linspace(6.5, 2.6, 90)[j] * (np.linalg.norm(q[1] - q[0]) * 12 / 89)
            side = np.cross(unit(np.gradient(f, axis=0))[j], inward)
            v = (o * side).sum(1) * r
            e = np.hypot(u, v) / (r * .42)
            here = m * ((o * inward).sum(1) > .3)
            cup = np.where(here, np.maximum(cup, smooth(1.0, .85, e) * (.45 + .55 * smooth(.35, .55, e))), cup)
            col = mix(col, rgb('#5f8fd0'), here * smooth(.2, .7, (o * inward).sum(1)) * .55 * arm)
        col = mix(col, rgb('#ffd3c4'), cup * arm * .92)
        col = mix(col, rgb('#020a1e'), np.clip(smooth(.03, .0, c.near(P, 'socket')) * .9, 0, 1) * front)
        col = mix(col, rgb('#020814'), smooth(.012, -.004, c.near(P, 'mouth')) * front)
        beard = smooth(.010, -.006, k.near('beard') - k.near('head', 'body', 'arm', 'wave') + .006)
        col = mix(col, rgb('#2a78b8') * (.7 + .6 * fine)[:, None], beard * .8)
        col = mix(col, rgb('#8ff0ff'), beard * smooth(h[1] - .52, h[1] - .72, y) * .75)
        # The waves: stripes of blue as in a print, white claws.
        wave = smooth(.012, -.006, k.near('wave', 'foam') - np.minimum(k.near('body'), k.near('arm')) + .006)
        stripe = smooth(.35, .65, np.sin((np.hypot(x, z) * 1.1 - y * .55 + n * .10) * 44))
        sea = mix(np.tile(rgb('#1d5fa8'), (len(P), 1)), rgb('#8fd0ea'), stripe * .85)
        sea = mix(sea, rgb('#0f3a78'), smooth(.12, -.04, y) * .7)
        foam = smooth(.024, -.004, k.near('foam') + (fine - .5) * .03)
        sea = mix(sea, rgb('#fbfdff'), foam)
        col = mix(col, sea, wave)
        hot = np.maximum(hot, stars * .8) * (1 - wave) * (1 - arm * cup)
        col = mix(col, rgb('#8ff6ff'), hot)
        c.memo_tones = np.zeros(len(P)), hot
        return col

    def relief(c, P, N, F):
        down = np.tile(DOWN, (len(P), 1))
        body = smooth(.02, 0, c.near(P, 'body')) * smooth(.0, .06, c.near(P, 'head'))
        wave = smooth(.02, 0, c.near(P, 'wave'))
        return body * (strands(P, down, .05, .9) - .5) * .030 + (noise(P, 11) - .5) * .010 + (noise(P, 38) - .5) * .003 + wave * np.sin((np.hypot(P[:, 0], P[:, 2]) * 1.1 - P[:, 1] * .55 + (noise(P * [1, .5, 1], 4) - .5) * .10) * 44) * .004
    c.fold = (.40, .34, .24)
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=14000, sigma=.04)
    c.eye((.40, .045, .90), .070, .048, '#ffe04a', '#0c2450', slit=.0, roll=14, only=('head', 'brow', 'socket'))
    # Teeth, few and wide apart.
    for x, up, l in ((.030, 1, .036), (.085, 1, .030), (.055, -1, .034), (.120, -1, .026)):
        q = np.array([np.interp(x, [0, .075, .150, .190], [m[i] for m in mouth]) for i in range(3)]) - [0, 0, .045 + x * .10]
        c.pipe([q + [0, .022 * up, 0], q + [0, .022 * up - l * up, .006]], [.018, .010], rgb('#f3ecd2'), 'head', 6, rough=.35, mirror=True)
    # The beads of a giant monk, of old wood and jade, with a tassel.
    n = 19
    for i in range(n):
        t = (i - (n - 1) / 2) / n * 2 * np.pi
        d = unit(np.array([np.sin(t), -.36 * max(0, np.cos(t)) - .02, np.cos(t)]))
        p = c.on_body(np.array([[0, .98 - .04 * np.cos(t), .02]]), d[None], .040, 1., ('head', 'beard', 'arm', 'ear', 'nose', 'brow'))[0]
        big = i == (n - 1) // 2
        r = .092 if big else .066
        V, T = sphere(p, r, 12, 16)
        jade = big or i % 5 == 4
        c.plain(V, outward(V, T, p), mix(np.tile(rgb('#2fae8c') if jade else rgb('#7a3a1e'), (len(V), 1)), rgb('#b7f2d4') if jade else rgb('#c8803e'), noise(V, 26 if jade else 40)), 'body', rough=.22 if jade else .35, glow=.12 if jade else 0)
        if big:
            c.blob(p - [0, .105, -.01], (.038, .030, .038), GOLD, 'body', 8, 10, metal=.8, rough=.3)
            for j in range(9):
                b = j / 9 * 2 * np.pi
                c.pipe([p - [0, .12, -.01], p + [np.sin(b) * .034, -.20, .012 + np.cos(b) * .034], p + [np.sin(b) * .046, -.33, .030 + np.cos(b) * .046]], [.013, .013, .006], rgb('#d8203a'), 'body', 5, 5, rough=.9)
    # Shells and corals grown on the shoulders.
    rng = np.random.default_rng(8)
    for s in (1, -1):
        for i in range(8):
            a = rng.uniform(-.5, .9)
            p = c.on_body(np.array([[s * .32, .80, -.02]]), unit(np.array([[s * np.sin(a + .5), 1.2, rng.uniform(-.9, .7)]])), -.012, .9, ('arm', 'head', 'beard'))[0]
            u = unit(p - [s * .30, .72, -.02])
            r = rng.uniform(.020, .038)
            if i % 4 == 3:
                for d in ((0, 0, 0), (.5, .1, .2), (-.4, .0, -.3), (.1, .2, -.6)):
                    w = unit(u + np.array(d) * .8)
                    c.pipe([p, p + w * .06 + u * .03, p + w * .13 + u * .06], [.018, .014, .009], mix(rgb('#ff5f6e')[None], rgb('#ffb0a0'), np.array([.3]))[0], 'body', 6, 5, rough=.7)
            else:
                V, T = tube(np.array([p, p + u * r * .9, p + u * r * 1.3, p + u * r * .8]), np.array([r, r * .72, r * .42, r * .20]), 9)
                c.plain(V, facing(V, T, lambda m: m - p - u * r * .5), rgb('#d8cdb8') * (.8 + .25 * noise(V, 60))[:, None], 'body', rough=.9)
    # A lost lantern of a ship in one of his arms, a small boat on the crest of a wave.
    g = lines[0][-1] + [.02, -.12, .02]
    c.pipe([g + [0, .02, 0], g - [0, .08, 0]], .008, rgb('#d8c090'), 'end2', 4)
    q = g - [0, .19, 0]
    V, T = sphere(q, (.088, .105, .088), 12, 16)
    c.plain(V, outward(V, T, q), mix(np.tile(rgb('#ff8a2e'), (len(V), 1)), rgb('#ffeeb0'), .5 + .5 * np.sin((V[:, 1] - q[1]) * 170)), 'end2', rough=.6, glow=.95)
    for dy in (.098, -.098):
        c.blob(q + [0, dy, 0], (.052, .018, .052), rgb('#2a1a1c'), 'end2', 6, 12)
    a = np.linspace(-1, 1, 13)
    o = np.array([.30, .43, .96])
    R = unit(np.array([.70, -.12, .70]))
    U = unit(np.array([.14, 1, -.02]))
    U = unit(U - R * (U @ R))
    S = np.cross(R, U)
    rows = []
    for t in a:
        w, d, up = .075 * (1 - abs(t) ** 2.6) + .004, .075 * (1 - .5 * t * t), .055 * t * t + .03 * max(0, t) ** 3
        rows.append([o + R * t * .24 + U * (up + .040) + S * w, o + R * t * .24 + U * (up - .1 * d) + S * w * .82, o + R * t * .24 + U * (up - d), o + R * t * .24 + U * (up - .1 * d) - S * w * .82, o + R * t * .24 + U * (up + .040) - S * w,
                     o + R * t * .22 + U * (up + .010) - S * w * .8, o + R * t * .22 + U * (up + .010) + S * w * .8])
    V, T = grid(np.array(rows), True)
    T = facing(V, T, lambda m: m - o - ((m - o) @ R)[:, None] * R - U * .0)
    c.plain(V, T, mix(np.tile(rgb('#8a5228'), (len(V), 1)), rgb('#c98a4a'), np.tile([1., .4, 0, .4, 1., .7, .7], 13)), 'root', rough=.8)
    c.pipe([o + U * .0, o + U * .34], [.011, .007], rgb('#6b3f1f'), 'root', 6, 3)
    sail = np.array([o + U * .07 + R * .02 - S * .105, o + U * .07 + R * .02 + S * .105, o + U * .32 + R * .0 - S * .085, o + U * .32 + R * .0 + S * .085])
    from pit import plate
    plate(c, sail, '#f6efdc', 'root', thick=.006, bow=.045, rough=.95, rows=6, cols=6)
    for x, y, z, r in ((.84, 1.62, .1, .050), (-.86, 1.60, .2, .040), (.52, 1.86, -.1, .034), (-.46, 1.90, .0, .044), (1.24, 1.34, .3, .034), (-1.30, 1.44, .2, .030)):
        sky.bubble(c, (x, y, z), r, 'root')
    for i in range(9):
        a = i / 9 * 2 * np.pi + .3
        cloud(c, (np.sin(a) * .62, -.04, np.cos(a) * .62), 1.35 + .3 * (i % 2), 'root', '#ffffff', '#7fd0ea')
    c.save(OUT, rough=.30, fuzz=.3)


# --- nurikabe ---------------------------------------------------------------------------------------------------------

def nurikabe():
    """A piece of the wall of an old castle that got up one night, roof and all, and stands in the middle of the road."""
    c = Beast('yokai-nurikabe', 'sitter', 1.6)
    h = c.head = np.array([0, .98, .20])
    c.skeleton(root=(0, 0, 0), body=(0, .16, 0), head=(0, .55, 0), eyes=(0, .98, .06), frontL=(.72, .96, .04), backL=(.36, .26, .02), tail=(0, .5, -.2))
    # The curve of the walls of a castle: wide at the foot.
    for y in np.linspace(.32, 1.40, 10):
        w, d = .60 + .15 * (1 - (y - .32) / 1.08) ** 2, .085 + .055 * (1 - (y - .32) / 1.08) ** 1.5
        for z in (-d, d):
            c.cone((-w, y, z), (w, y, z), .125, .125, 'body' if y < .55 else 'head', .02, 'wall', hair=.3)
    # The face of a guardian of the temples, carved in the biggest stone.
    c.ball(h + [0, -.03, -.02], (.44, .35, .13), 'head', .05, 'face')
    c.cone(h + [.045, .085, .125], h + [.235, .185, .085], .078, .068, 'head', .03, 'brow', mirror=True)
    c.ball(h + [.315, .185, .060], (.082, .082, .070), 'head', .03, 'brow', mirror=True)
    c.ball(h + [.155, .010, .150], (.092, .060, .070), 'head', .03, 'socket', op=CUT, turn=(0, 0, 14), mirror=True)
    c.ball(h + [0, -.035, .140], (.085, .075, .085), 'head', .04, 'nose')
    c.ball(h + [.080, -.055, .125], (.058, .046, .060), 'head', .03, 'nose', mirror=True)
    c.ball(h + [.270, -.110, .085], (.105, .090, .080), 'head', .04, 'cheek', mirror=True)
    c.ball(h + [0, -.290, .085], (.270, .085, .110), 'head', .04, 'jaw')
    mouth = [h + [0, -.180, .19], h + [.11, -.185, .18], h + [.21, -.165, .15], h + [.285, -.110, .10]]
    for a, b in zip(mouth, mouth[1:]):
        for z in (0, -.05):
            c.cone(a + [0, 0, z], b + [0, 0, z], .038, .030, 'head', .015, 'mouth', op=CUT, mirror=True)
    curls = []
    for x, y, r in ((0, -.405, .078), (.135, -.385, .072), (.255, -.330, .066), (.350, -.235, .062), (.400, -.120, .058)):
        q = h + [x, y, .105 - x * .10]
        c.ball(q, (r, r, r * .85), 'head', .012, 'curl', mirror=x > 0)
        curls.append((q, r))
    curls.append((h + [.315, .185, .060], .082))
    # Arms and legs of boulders that keep together by themselves.
    boulders = [((.80, .98, .03), (.185, .175, .180)), ((.985, .735, .09), (.145, .150, .145)), ((1.085, .47, .16), (.185, .200, .180)), ((1.090, .255, .235), (.170, .130, .165))]
    for at, r in boulders:
        c.ball(at, r, 'frontL', .006, 'limb', mirror=True)
    for dx in (-.105, 0, .105):
        c.cone((1.09 + dx, .24, .335), (1.09 + dx * 1.15, .125, .345), .060, .050, 'frontL', .008, 'limb', mirror=True)
    c.ball((.36, .24, .0), (.225, .175, .215), 'backL', .006, 'limb', mirror=True)
    c.ball((.385, .090, .080), (.215, .100, .245), 'backL', .006, 'limb', mirror=True)
    for dx in (-.125, 0, .125):
        c.ball((.385 + dx, .070, .285 - abs(dx) * .3), (.068, .066, .075), 'backL', .010, 'limb', mirror=True)
    c.ball((0, -.30, 0), (1.6, .30, 1.2), 'root', .01, 'under', op=CUT)

    rng = np.random.default_rng(11)
    seeds = []
    for r in range(6):
        n = 5 if r % 2 else 6
        for i in range(n):
            for z in (-.24, .24):
                seeds.append([(i - (n - 1) / 2) * .285 + rng.uniform(-.05, .05), .30 + r * .20 + rng.uniform(-.045, .045), z])
    seeds = np.array([q for q in seeds if not (q[2] > 0 and (q[0] / .46) ** 2 + ((q[1] - .93) / .36) ** 2 < 1)])
    tone = rng.random(len(seeds) + 1)

    def stones(P):
        """How far the joint is, and which stone it is. The one of the face is the last."""
        d = np.linalg.norm((P[:, None] - seeds[None]) * [1, 1, .8], axis=2)
        i = np.argsort(d, 1)[:, :2]
        a, b = (np.take_along_axis(d, i[:, k:k + 1], 1)[:, 0] for k in (0, 1))
        edge = (b * b - a * a) / (2 * np.linalg.norm(seeds[i[:, 0]] - seeds[i[:, 1]], axis=1))
        own = (np.hypot(P[:, 0] / .455, (P[:, 1] - .925) / .375) - 1) * .40
        front = P[:, 2] > .06
        edge = np.where(front, np.where(own < 0, -own, np.minimum(edge, own)), edge)
        return edge + (noise(P, 16) - .5) * .018, np.where(front & (own < 0), len(seeds), i[:, 0])

    def whorl(P):
        """The curls of the beard and of the brows: a groove that turns, 0..1."""
        out = np.zeros(len(P))
        X = P * [1, 1, 1]
        X[:, 0] = np.abs(X[:, 0])
        for q, r in curls:
            v = X - q
            d = np.hypot(v[:, 0], v[:, 1]) / r
            a = np.arctan2(v[:, 1], v[:, 0])
            g = .5 + .5 * np.cos(a - d * 9.5)
            out = np.maximum(out, smooth(.62, .92, g) * smooth(1.12, .95, d) * smooth(.06, .16, d) * (v[:, 2] > -.02))
        return out

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
        wall = k.on('wall', 'face', 'brow', 'nose', 'cheek', 'jaw', 'curl', soft=.01, rough=0)
        edge, i = stones(P)
        t = tone[i]
        n = noise(P, 7) * .5 + noise(P, 19) * .3 + noise(P, 46) * .2
        col = mix(mix(np.tile(rgb('#6f7f92'), (len(P), 1)), rgb('#a99f92'), smooth(.45, 1., t)), rgb('#54606f'), smooth(.35, 0., t))
        col = mix(col, rgb('#a7b0b6'), smooth(.5, 1.2, k.on('face', 'brow', 'nose', 'cheek', 'jaw', 'curl', soft=.02, rough=0)))
        col = col * (.58 + .80 * n)[:, None]
        chisel = np.sin((P[:, 0] * np.cos(t * 9) + y * np.sin(t * 9)) * 150 + noise(P, 9) * 9)
        col = col * (1 + .07 * chisel * smooth(.4, .6, noise(P + 4, 6)))[:, None]
        joint = smooth(.022, .004, edge) * wall * smooth(.010, .03, np.minimum(k.near('brow', 'nose', 'cheek', 'jaw', 'curl'), 9))
        col = mix(col, rgb('#171c26'), joint * .92)
        col = mix(col, col * 1.45 + .05, smooth(.022, .034, edge) * smooth(.060, .036, edge) * wall * .45)
        limb = k.on('limb', soft=.012, rough=.05)
        col = mix(col, mix(np.tile(rgb('#66758a'), (len(P), 1)), rgb('#a39a90'), noise(P, 3)) * (.55 + .85 * n)[:, None], limb)
        # Dust in what is carved, light where hands and rain have smoothed it.
        carved = whorl(P)
        col = mix(col, rgb('#28303c'), carved * .8)
        col = mix(col, rgb('#1b202b'), smooth(.030, .0, c.near(P, 'socket')) * (z > .2) * .85)
        col = mix(col, rgb('#10131b'), smooth(.012, -.006, c.near(P, 'mouth')) * (z > .15))
        col = mix(col, rgb('#c9705a'), np.exp(-(((x - .285) / .07) ** 2 + ((y - h[1] + .095) / .045) ** 2)) * .35 * (z > .15))
        # The plaster left under the roof, cracked, with a loophole for the archers on each side.
        lime = smooth(1.335, 1.350, y + (noise(P, 8) - .5) * .16) * wall * smooth(.0, .03, k.near('brow', 'curl', 'face') + .02)
        crack = smooth(.018, .004, np.abs(noise(P, 7) - .5)) * smooth(.35, .6, noise(P + 5, 4))
        white = mix(np.tile(rgb('#efe6d2'), (len(P), 1)), rgb('#b7a98f'), smooth(.4, .8, noise(P, 12)) * .6)
        white = mix(white, rgb('#5e5648'), crack * .8)
        col = mix(col, white, lime)
        # Moss where the rain stays, lichens.
        damp = smooth(.30, .80, N[:, 1] * .75 + (noise(P, 6) - .5) * 1.3 + smooth(.03, .0, edge) * .40 * wall + smooth(.32, .05, y) * .35)
        green = mix(np.tile(rgb('#39702f'), (len(P), 1)), rgb('#a4cf5c'), smooth(.35, .75, noise(P, 34)))
        col = mix(col, green, damp * (1 - lime * .7) * smooth(.10, .15, np.hypot(P[:, 0], y - h[1] - .225) + (z < .2)) * smooth(.0, .05, k.near('nose', 'cheek') + .01))
        col = mix(col, rgb('#d9a848'), smooth(.77, .82, noise(P + 9, 11)) * .75 * (1 - damp))
        col = mix(col, rgb('#e9ecdf'), smooth(.80, .84, noise(P + 21, 15)) * .7 * (1 - damp))
        # What keeps the stones together shines in the joints around the face; three commas of light on the forehead.
        far = np.hypot(P[:, 0] / .62, (y - .92) / .50)
        hot = smooth(.013, .003, edge) * wall * smooth(1.30, .80, far) * smooth(.40, .62, noise(P + 2, 5)) * (z > .05) * (1 - lime)
        m = P[:, :2] - [0, h[1] + .225]
        for j in range(3):
            a = j * 2.094 + .5
            q = [np.array([np.cos(a + w) * r, np.sin(a + w) * r]) for w, r in ((0, .042), (.7, .062), (1.35, .072), (1.9, .075))]
            hot = np.maximum(hot, (np.hypot(*(m - q[0]).T) < .026) * (z > .2))
            for (u, v), r in zip(zip(q, q[1:]), (.017, .011, .006)):
                w = np.clip(((m - u) @ (v - u)) / ((v - u) @ (v - u)), 0, 1)
                hot = np.maximum(hot, smooth(r + .004, r, np.linalg.norm(m - u - w[:, None] * (v - u), axis=1)) * (z > .2))
        col = mix(col, rgb('#7ff0ff'), hot)
        c.memo_tones = np.zeros(len(P)), hot
        return col

    def shape(P):
        edge, i = stones(P)
        flat = smooth(.0, .02, c.near(P, 'brow', 'nose', 'cheek', 'jaw', 'curl', 'limb')) * smooth(1.42, 1.34, P[:, 1])
        return (smooth(.0, .065, edge) - .75) * .050 * flat * (i < len(seeds)) + (smooth(.0, .05, edge) - 1) * .035 * flat * (i == len(seeds))

    def relief(c, P, N, F):
        return (noise(P, 13) - .5) * .018 + (noise(P, 36) - .5) * .010 + (noise(P, 90) - .5) * .003 - whorl(P) * .012 + shape(P) * .35 - smooth(.73, .80, noise(P + 2, 9)) * .008
    c.fold = (.40, .40, .38)
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=12500, clump=lambda c, V, N: shape(V) + (noise(V, 9) - .5) * .012, sigma=.02, smooth_weights=1)
    c.eye((.50, .02, .90), .068, .050, '#7ff0ff', '#6b7886', slit=0, roll=12, only=('face', 'brow', 'socket', 'wall', 'nose'))
    stone = lambda V, a='#d8d2c2', b='#8f8a80': mix(np.tile(rgb(a), (len(V), 1)), rgb(b), smooth(.35, .75, noise(V, 24)))
    # Teeth like small milestones, two of them longer.
    for x, l, w, up in ((.040, .052, .034, 1), (.115, .050, .032, 1), (.080, .046, .032, -1), (.0, .046, .032, -1)):
        q = np.array([np.interp(x, [0, .11, .21, .285], [m[j] for m in mouth]) for j in range(3)]) - [0, 0, .034 + x * .06]
        a, b = q + [0, .036 * up, 0], q + [0, (.036 - l) * up, .004]
        V, T = tube(np.array([a, b * .85 + a * .15, b]), np.array([w, w * .96, w * .70]), 4)
        c.plain(V, facing(V, T, lambda m, o=(a + b) / 2: m - o), stone(V), 'head', rough=.75, mirror=x > 0)
    q = h + [.195, -.185, .125]
    c.pipe([q - [0, .02, 0], q + [.012, .06, .022], q + [.020, .125, .010]], [.036, .029, .006], rgb('#e6dfca'), 'head', 7, 5, rough=.6, mirror=True)

    # The roof: two slopes of grey tiles, rows of round ones over them, a ridge with the masks of two small demons at its ends.
    ridge, eave, wide = np.array([1.735, .045]), np.array([1.485, .435]), .905
    grey = lambda V: mix(mix(np.tile(rgb('#3c4658'), (len(V), 1)), rgb('#76869a'), smooth(.35, .7, noise(V, 11))), rgb('#5a8a44'), smooth(.60, .74, noise(V * [1, 1, 1] + 3, 5)) * .85)
    slope = lambda t, s: np.array([ridge[0] + (eave[0] - ridge[0]) * (t * .80 + .20 * np.sin(t * np.pi / 2)), s * (ridge[1] + (eave[1] - ridge[1]) * t)])
    n, pitch = 13, 2 * wide / 13
    lost = {(1, 8): .55, (1, 9): .30, (1, 10): .62, (-1, 3): .5}
    for s in (1, -1):
        cols = np.linspace(-wide, wide, n * 4 + 1)
        dip = np.abs(np.sin(np.linspace(0, n * np.pi, n * 4 + 1))) * -.018
        up = np.array([[[x, *(slope(t, s) + [d + .012, 0])] for x, d in zip(cols, dip)] for t in (0, .33, .66, 1.)])
        low = up - [0, .040, 0]
        A, TA = grid(up)
        B, TB = grid(low)
        m = n * 4 + 1
        rim = [[3 * m + j, 3 * m + j + 1, 3 * m + j + 1 + len(A)] for j in range(m - 1)] + [[3 * m + j, 3 * m + j + 1 + len(A), 3 * m + j + len(A)] for j in range(m - 1)]
        for e in (0, m - 1):
            rim += [[r * m + e, r * m + m + e, r * m + m + e + len(A)] for r in range(3)] + [[r * m + e, r * m + m + e + len(A), r * m + e + len(A)] for r in range(3)]
        V, T = np.concatenate([A, B]), np.concatenate([TA, TB + len(A), np.array(rim)])
        mid = ((up + low) / 2).reshape(-1, 3)
        T = facing(V, T, lambda q: q - mid[np.argmin(np.linalg.norm(q[:, None] - mid[None], axis=2), 1)] + [0, 0, 1e-4 * s])
        c.plain(V, T, grey(V) * .82, 'head', rough=.55)
        for j in range(n + 1):
            x = -wide + j * pitch
            stop = lost.get((s, j), 1.02)
            q, r = [], []
            for a in np.arange(0, stop - .01, .255):
                b = min(stop, a + .255)
                q += [[x, *(slope(a, s) + [.022, 0])], [x, *(slope(b - .012, s) + [.026, 0])]]
                r += [.034, .041]
            V, T = tube(np.array(q), np.array(r), 7)
            Q = np.array(q)
            c.plain(V, facing(V, T, lambda m: m - Q[np.argmin(np.linalg.norm(m[:, None] - Q[None], axis=2), 1)]), grey(V) * 1.12, 'head', rough=.45)
            if stop > 1:
                e = np.array([x, *(slope(1.02, s) + [.026, 0])])
                c.blob(e, (.047, .047, .016), rgb('#7f8ea2'), 'head', 6, 12, rough=.45)
                c.blob(e + [0, 0, .012 * s], (.021, .021, .010), rgb('#d9a94a'), 'head', 5, 8, rough=.4, metal=.6)
    for y, w, r in ((1.750, .925, .050), (1.795, .915, .040)):
        a = np.linspace(-w, w, 16)
        V, T = tube(np.stack([a, y + .030 * (np.abs(a) / w) ** 3, a * 0], 1), np.full(16, r) * (1 + .05 * (np.arange(16) % 2)), 6)
        c.plain(V, facing(V, T, lambda m: m * [0, 1, 1] - [0, y, 0]), grey(V), 'head', rough=.5)
    for s in (1, -1):
        o = np.array([s * .955, 1.775, 0])
        c.blob(o, (.045, .100, .105), rgb('#8592a4'), 'head', 9, 14, rough=.5)
        c.blob(o + [s * .035, -.005, 0], (.035, .036, .036), rgb('#96a3b4'), 'head', 6, 10, rough=.5)
        for z in (1, -1):
            c.blob(o + [s * .036, .035, z * .042], (.022, .018, .022), rgb('#ffcf6a'), 'head', 5, 8, rough=.3, metal=.6)
            c.pipe([o + [0, .07, z * .05], o + [s * .02, .13, z * .085], o + [s * .015, .185, z * .075]], [.024, .017, .004], rgb('#a7b2c0'), 'head', 6, 4, rough=.5)
            c.pipe([o + [s * .036, -.045, z * .02], o + [s * .055, -.075, z * .028]], [.011, .004], rgb('#f0ead8'), 'head', 5, rough=.5)
    # Where the tiles are gone a small pine has put its roots, with grass around it.
    p = np.array([.50, 1.62, .20])
    c.blob(p + [0, -.015, 0], (.150, .050, .120), rgb('#4f7f38'), 'head', 7, 12, rough=1.)
    trunk = np.array([p, p + [.05, .10, .04], p + [-.03, .19, .06], p + [.06, .28, .04], p + [.03, .36, .02]])
    c.pipe(trunk, [.042, .034, .029, .021, .011], rgb('#7a4f36'), 'head', 8, 12, rough=.95)
    for a, b in ((trunk[1], [.17, .06, .05]), (trunk[2], [-.17, .03, .05]), (trunk[3], [.14, .02, -.04])):
        c.pipe([a, a + np.array(b) * [.5, .3, .5], a + np.array(b)], [.018, .013, .008], rgb('#6e4630'), 'head', 6, 5, rough=.95)
    for q, r in ((trunk[4] + [0, .03, 0], .125), (trunk[1] + [.18, .075, .05], .105), (trunk[2] + [-.18, .045, .05], .110), (trunk[3] + [.145, .035, -.04], .085)):
        c.blob(q - [0, .012, 0], (r * .9, r * .26, r * .76), rgb('#2f6a42'), 'head', 6, 12, rough=.95)
        m = 44
        for i in range(m):
            a, d = i * 2.39996, np.sqrt((i + .5) / m)
            e = q + [np.sin(a) * d * r * .92, r * .30 * (1 - d * d), np.cos(a) * d * r * .78]
            g = unit(np.array([np.sin(a) * d, .75, np.cos(a) * d]))
            c.leaf(e - g * .012, e + g * (.046 + .012 * (i % 3)), .017, (np.cos(a), 0, -np.sin(a)), rgb(('#3f8a4c', '#5aa556', '#317245')[i % 3]), 'head', n=2, across=(-1, 1), fold=0, edge='#a8d86a')
    for i in range(22):
        x, s = rng.uniform(-.85, .85), 1 if i % 3 else -1
        a = np.array([x, *slope(rng.uniform(.02, .9), s)]) + [0, .01, 0]
        if i < 9:
            a = p + [rng.uniform(-.13, .13), .015, rng.uniform(-.09, .10)]
        c.leaf(a, a + [rng.uniform(-.05, .05), rng.uniform(.07, .15), rng.uniform(-.03, .06)], .014, (rng.uniform(-1, 1), 0, 1), rgb('#5a9a3f'), 'head', n=4, across=(-1, 0, 1), edge='#c6e86a')

    # The sacred rope of the places where a spirit lives: three cords twisted, papers folded in lightning.
    m = 96
    t = np.linspace(0, 2 * np.pi, 721)
    path = np.stack([np.sign(np.sin(t)) * np.abs(np.sin(t)) ** .45 * .865, t * 0, np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .45 * .300], 1)
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    ring = np.stack([np.interp(np.arange(m) / m * run[-1], run, path[:, j]) for j in range(3)], 1)
    ring[:, 1] = .475 - .045 * np.maximum(0, 1 - (ring[:, 0] / .8) ** 2) * (ring[:, 2] > 0)
    front = smooth(-.1, .28, ring[:, 2])
    along = unit(np.roll(ring, -1, 0) - np.roll(ring, 1, 0))
    out = unit(np.cross(along, [0, 1., 0]))
    out *= np.sign((out * ring * [1, 0, 1]).sum(1))[:, None]
    fat = .034 + .012 * front * np.maximum(0, 1 - (ring[:, 0] / .8) ** 2)
    for j in range(3):
        w = np.arange(m) / m * 2 * np.pi * 15 + j * 2.094
        q = ring + (out * np.cos(w)[:, None] + np.array([0, 1., 0]) * np.sin(w)[:, None]) * (fat * .80)[:, None]
        q = np.concatenate([q, q[:1]])
        V, T = tube(q, np.append(fat, fat[0]), 6)
        c.plain(V, facing(V, T, lambda m_, q=q: m_ - q[np.argmin(np.linalg.norm(m_[:, None] - q[None], axis=2), 1)]), mix(np.tile(rgb('#e9cf8e'), (len(V), 1)), rgb('#a8813e'), smooth(.3, .8, noise(V, 60))), 'body', rough=.95)
    for x in (-.50, -.17, .17, .50):
        j = np.argmin(np.where(ring[:, 2] > 0, np.abs(ring[:, 0] - x), 9))
        o = ring[j] + out[j] * .055
        for g, dx in enumerate((0, .040, -.004, .036)):
            top = o + [dx - .018, -.030 - g * .068, .006 * g]
            c.leaf(top, top - [0, .080, -.006], .042, (0, 0, 1), rgb('#ffffff'), 'body', n=2, across=(-1, 1), fold=0, thick=.004, shape=lambda t: np.ones_like(t))
    for x in (-.33, 0, .33):
        j = np.argmin(np.where(ring[:, 2] > 0, np.abs(ring[:, 0] - x), 9))
        o = ring[j] + out[j] * .045 - [0, .035, 0]
        for g in range(7):
            b = (g - 3) * .010
            c.pipe([o + [b, 0, 0], o + [b * 1.8, -.07, .012], o + [b * 2.8, -.150 + abs(g - 3) * .008, .010]], [.008, .008, .003], rgb('#e2c27c'), 'body', 4, 4, rough=1.)
    # Old charms of paper, a lantern of bronze under the corner of the roof.
    for x, y, r in ((.555, 1.12, -.10), (-.560, .74, .13)):
        o = c.on_body(np.array([[x, y, 0.]]), np.array([[0, 0, 1.]]), .016, 1., ('limb',))[0]
        g = np.array([np.sin(r), np.cos(r), 0])
        c.leaf(o + g * .105, o - g * .115 + [0, 0, .022], .062, (0, 0, 1), rgb('#f6e6b8'), 'head', n=6, across=(-1, 0, 1), fold=0, thick=.004, bend=.02, shape=lambda t: np.ones_like(t), rough=.95)
        for w, l, u in ((.030, .0, .070), (.040, .0, .030), (.0, .055, .005), (.034, .0, -.045)):
            q = o + g * u + [0, 0, .012]
            e = np.array([g[1], -g[0], 0])
            c.pipe([q - e * w - g * l, q + e * w + g * l * .6], .0068, rgb('#c8281e'), 'head', 4)
    o = np.array([.845, 1.455, .405])
    c.pipe([o, o - [0, .10, 0]], .007, rgb('#c79a4a'), 'head', 4, metal=.6, rough=.4)
    q = o - [0, .185, 0]
    c.blob(q + [0, .062, 0], (.082, .030, .082), rgb('#5c7f74'), 'head', 6, 12, rough=.4, metal=.5)
    c.blob(q, (.056, .060, .056), rgb('#ffc85e'), 'head', 8, 12, rough=.5, glow=.95)
    c.blob(q - [0, .062, 0], (.066, .018, .066), rgb('#5c7f74'), 'head', 6, 12, rough=.4, metal=.5)
    for i in range(6):
        g = i / 6 * 2 * np.pi
        c.pipe([q + [np.sin(g) * .060, .055, np.cos(g) * .060], q + [np.sin(g) * .060, -.055, np.cos(g) * .060]], .006, rgb('#7fa596'), 'head', 4, metal=.5, rough=.4)
    c.save(OUT, rough=.90, fuzz=.12)


ALL = dict(tengu=tengu, jorogumo=jorogumo, kappa=kappa, bakeneko=bakeneko, umibozu=umibozu, nurikabe=nurikabe)
if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != 'fast']
    OUT = args[0]
    for n in args[1:] or ALL:
        sky._NETS.clear()
        ALL[n]()

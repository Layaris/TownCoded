"""
Monsters of the field of bones, for a dungeon still to come: the foot soldier who never went home, the sickle weasel, the flying cloth, the tree
that drinks. Their lord, the giant skeleton, is in gasha.py.

    python scripts/creatures/bones.py out/ [name ...] [fast]        then        node scripts/creatures/pack.mjs out/*.glb
"""
from dread import *
from lords import cloth_relief
from pit import band, fang, open_hand, plate
from tide import limpet, weed
from yokai import limbs

IVORY, OLD, DARK = '#efe3c4', '#a88a5a', '#2c1f24'
GOLD_ = '#e0a83a'


def skull(c, h, s=1., bone='head', jaw=None, tag='bone', open_=.06, cut='hole'):
    """A skull with its face towards +z. `s`: how big. The jaw has a bone of its own if `jaw` says which."""
    h = np.asarray(h, float)
    at = lambda *q: h + np.array(q) * s
    c.ball(at(0, .045, -.035), np.array([.222, .205, .235]) * s, bone, .04 * s, tag)
    c.ball(at(0, -.02, .10), np.array([.170, .135, .130]) * s, bone, .06 * s, tag)
    c.chain([at(.02, .055, .205), at(.10, .070, .195), at(.185, .020, .110)], [.030 * s, .036 * s, .030 * s], [bone], .035 * s, tag, mirror=True)
    c.chain([at(.075, -.085, .185), at(.150, -.080, .145), at(.195, -.040, .040)], [.034 * s, .036 * s, .026 * s], [bone], .03 * s, tag, mirror=True)
    c.ball(at(0, -.130, .150), np.array([.098, .056, .078]) * s, bone, .04 * s, tag)
    c.ball(at(.088, .000, .205), np.array([.064, .060, .085]) * s, bone, .022 * s, cut, op=CUT, mirror=True)
    c.cone(at(.014, -.060, .235), at(.022, -.095, .240), .020 * s, .022 * s, bone, .010 * s, cut, op=CUT, mirror=True)
    c.ball(at(.205, .02, -.01), np.array([.030, .055, .075]) * s, bone, .03 * s, cut, op=CUT, mirror=True)
    j = jaw or bone
    d = open_
    c.chain([at(.175, -.065, .015), at(.165, -.165 - d * .5, .045), at(.105, -.225 - d, .150), at(0, -.232 - d, .195)], [.026 * s, .034 * s, .036 * s, .040 * s], [j], .02 * s, 'jaw', mirror=True)


def teeth(c, h, s=1., bone='head', jaw=None, open_=.06, n=8, color='#fff3d2', gap=()):
    h = np.asarray(h, float)
    for up, y, z0, w, who in ((1, -.172, .150, .085, bone), (-1, -.205 - open_, .130, .092, jaw or bone)):
        for i in range(n):
            if (up, i) in gap:
                continue
            a = (i / (n - 1) - .5) * 2.5
            d = np.array([np.sin(a) * w, 0, np.cos(a) * .080])
            m = h + (np.array([0, y, z0]) + d) * s
            r = np.array([.0145, .026, .0120]) * s
            c.blob(m, r, rgb(color) * (.94 + .06 * (i % 2)), who, 5, 7, rough=.35)


def old_bone(c, P, N, F, k, stain=1.):
    n = noise(P, 7) * .55 + noise(P, 21) * .45
    col = mix(np.tile(rgb(IVORY), (len(P), 1)), rgb(OLD), smooth(.42, .78, n) * .65 * stain + smooth(.3, -.8, N[:, 1]) * .30)
    col = mix(col, rgb('#fffaf0'), smooth(.3, 1, N[:, 1] + (n - .5)) * .35)
    col = mix(col, rgb('#5c4030'), cracks(P, 9, .022, 5.) * smooth(.52, .62, noise(P + 3, 4)) * .8)
    return col


# --- foot soldier -----------------------------------------------------------------------------------------------------

def bones(out):
    """An ashigaru who fell on the field. He still waits for orders, his spear in his hand."""
    c = Beast('bone-bones', 'sitter', 1.10)
    h = c.head = np.array([0, 1.34, .08])
    c.skeleton(root=(0, 0, 0), body=(0, .60, 0), head=(0, 1.13, .02), eyes=h, tail=(0, .58, -.10), tip=(0, .44, -.16), backL=(.12, .56, 0), backLb=(.155, .31, .05), frontL=(.27, 1.03, .0), frontLb=(.42, .80, .06))
    joint(c, 'jaw', 'head', h + [0, -.06, .0])
    skull(c, h, 1.12, 'head', 'jaw', open_=.05)
    # Spine, ribs, hips.
    for i in range(9):
        y = .62 + i * .062
        z = -.055 - .035 * np.sin(i / 8 * np.pi)
        c.ball((0, y, z), (.042, .030, .042), 'body', .014, 'bone')
        c.cone((0, y, z - .02), (0, y - .015, z - .085), .018, .008, 'body', .012, 'bone')
    c.chain([(0, 1.10, -.045), (0, 1.18, -.01)], [.040, .040], ['body', 'head'], .02, 'bone')
    for i in range(5):
        y, w = 1.045 - i * .070, (.165, .195, .205, .190, .155)[i]
        q = [(0, y, -.085), (w * .72, y + .015, -.085), (w, y - .020, .010), (w * .70, y - .055, .100), (.020, y - .050 - .006 * i, .135)]
        if i == 4:
            q = q[:4]
        c.chain(curve(q, 9), [.021] * 9, ['body'], .010, 'bone', mirror=True)
    c.chain([(0, 1.03, .130), (0, .90, .140), (0, .79, .130)], [.030, .032, .018], ['body'], .012, 'bone')
    c.chain([(.0, 1.075, .10), (.15, 1.085, .06), (.27, 1.06, .0)], [.022, .021, .026], ['body', 'body', 'frontL'], .012, 'bone', mirror=True)
    c.ball((.17, .98, -.115), (.085, .095, .022), 'body', .02, 'bone', turn=(0, -16, 10), mirror=True)
    c.ball((.085, .575, -.005), (.105, .080, .075), 'body', .03, 'bone', turn=(0, 0, -20), mirror=True)
    c.ball((.080, .565, .045), (.050, .042, .045), 'body', .015, 'hole', op=CUT, mirror=True)
    # Arms and legs: thin in the middle, a knot at each end.
    def long(a, b, r, bone, tag='bone'):
        a, b = np.array(a, float), np.array(b, float)
        c.chain([a, a + (b - a) * .18, a + (b - a) * .82, b], [r * 1.65, r, r, r * 1.6], [bone], .015, tag, mirror=True)
    long((.285, 1.03, .0), (.42, .80, .06), .027, 'frontL')
    long((.43, .79, .065), (.50, .67, .265), .022, 'frontLb')
    long((.41, .765, .085), (.475, .655, .265), .017, 'frontLb')
    long((.13, .545, .01), (.155, .32, .055), .034, 'backL')
    c.ball((.155, .315, .085), (.036, .036, .028), 'backLb', .012, 'bone', mirror=True)
    long((.155, .30, .05), (.165, .075, .010), .028, 'backLb')
    long((.185, .28, .035), (.190, .085, .000), .015, 'backLb')
    c.ball((.17, .045, -.030), (.045, .040, .055), 'backLb', .02, 'bone', mirror=True)
    for i in range(4):
        x = .128 + i * .030
        c.chain([(.165 + (x - .17) * .5, .055, .02), (x, .038, .105), (x * 1.04 - .004, .020, .190)], [.022, .017, .013], ['backLb'], .008, 'bone', mirror=True)
    hold, along = np.array([.525, .665, .335]), unit(np.array([-.06, 1., .10]))
    # Hands of bone: one closed on the spear, one that looks for a throat.
    joint(c, 'gripL', 'frontLb', hold)
    fist(c, hold, along, [.9, 0, -.35], 'gripL', .80, 'bone')
    side1 = OneSide(c)
    open_hand(side1, (-.505, .665, .285), (-.10, .35, .9), (.8, .3, 0), 'frontRb', 1.20, 'bone', claws='#e8d8b0')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        col = old_bone(c, P, N, F, k)
        hole = smooth(.016, -.002, c.near(P, 'hole'))
        col = mix(col, rgb('#1c1024'), hole * .92)
        x, y, z = P.T
        # The inside of the chest is dark, moss grows on the shoulders.
        inside = (np.hypot(x, z - .02) < .15) * (y > .66) * (y < 1.08) * smooth(.2, -.4, (N * unit(P - [0, 0, .02] - np.stack([x * 0, y, z * 0], 1))).sum(1))
        col = mix(col, rgb('#3b2440'), np.clip(inside, 0, 1) * .8)
        moss = smooth(.56, .70, noise(P + 2, 9)) * smooth(.35, .9, N[:, 1]) * (y < 1.5)
        col = mix(col, rgb('#6f8a3a'), moss * .75)
        crack = stroke(P, [h + [.02, .26, .10], h + [.05, .19, .19], h + [.035, .13, .23], h + [.07, .09, .24]], .010, .004, both=False)
        col = mix(col, rgb('#2a1820'), crack)
        c.memo_tones = np.zeros(len(P)), np.zeros(len(P))
        return col

    def relief(c, P, N, F):
        return (noise(P, 34) - .5) * .008 + (noise(P, 90) - .5) * .003 - cracks(P, 9, .022, 5.) * .003
    c.dress(paint, relief, triangles=8200, voxel=.0115, sigma=.022)
    teeth(c, h, 1.12, 'head', 'jaw', .05, gap=((1, 5), (-1, 2)))
    # Blue fire where the eyes were.
    for s in (1, -1):
        o = h + np.array([.090 * s, .000, .205]) * 1.12
        c.blob(o, (.036, .040, .026), rgb('#38c8ff'), 'head', 7, 10, glow=.9)
        c.blob(o + [0, -.004, .018], (.017, .020, .014), rgb('#f2ffff'), 'head', 6, 8, glow=1.)
        for j, (dx, l, r_) in enumerate(((.0, 1.25, .036), (.022, .85, .026), (-.020, .70, .022))):
            c.fire([o + [dx, .0, .012], o + [dx * 1.3 + .02 * s, .075 * l, .030], o + [dx + .045 * s, .135 * l, .0], o + [dx + .040 * s, .215 * l, -.045]],
                   [r_ * .8, r_ * 1.1, r_ * .7, .002], ('#b8f6ff', '#38b8ff', '#2a5cf0'), 'head', 8)
    # His hat of lacquered iron.
    n, top = 28, h + [0, .400, -.045]
    prof = [(0, .02), (.05, .005), (.16, -.065), (.30, -.150), (.395, -.188), (.402, -.200), (.385, -.200), (.28, -.165), (.10, -.06), (0, -.03)]
    cols = [rgb(GOLD_), rgb(GOLD_), rgb('#b2232a'), rgb('#a01c26'), rgb('#7d1420'), rgb(GOLD_), rgb('#2a1a1c'), rgb('#2a1a1c'), rgb('#2a1a1c'), rgb('#2a1a1c')]
    bite = lambda a, i: 1 - (.20 * np.exp(-((a - 4.1) / .16) ** 2) + .10 * np.exp(-((a - 4.55) / .10) ** 2)) * (3 < i < 8)
    lathe(c, top, (.10, 1, -.16), prof, np.array(cols), 'head', 36, wob=bite, rough=.28, metal=.12)
    up = unit(np.array([.10, 1, -.16]))
    # The sign of his lord on the hat: three leaves in a ring.
    f = top + np.array([.02, -.070, .235])
    nrm = unit(np.array([.03, .82, .57]))
    s1 = unit(np.cross([0, 1, 0], nrm)); s2 = np.cross(nrm, s1)
    a = np.linspace(0, 2 * np.pi, 19)
    c.pipe(f + (np.cos(a)[:, None] * s1 + np.sin(a)[:, None] * s2) * .062, .009, rgb('#ffd977'), 'head', 5, rough=.3, metal=.6)
    for i in range(3):
        b = i * 2.0944 + np.pi / 2
        d = np.cos(b) * s1 + np.sin(b) * s2
        c.leaf(f + d * .004 + nrm * .006, f + d * .056 + nrm * .006, .026, nrm, rgb('#ffd977'), 'head', 5, thick=.005, rough=.3, metal=.6)
    c.pipe([h + [.225, .10, .02], h + [.215, -.10, .08], h + [.13, -.27, .16], h + [0, -.335, .20]], .010, rgb('#c23a3a'), 'jaw', 5, 12, rough=.7, mirror=True)
    # What is left of his armour: half a chest, one shoulder, two plates over the hips, all tied with blue cords.
    def scale(q, w, l, nrm, bone, color='#2b3040', lace='#3f7fd6'):
        q, nrm = np.array(q, float), unit(np.array(nrm, float))
        s = unit(np.cross([0, 1, 0], nrm))
        d = unit(np.cross(nrm, s)) * -1
        plate(c, [q - s * w * 1.06 + d * l, q + s * w * 1.06 + d * l, q - s * w, q + s * w], color, bone, .020, None, 3, 4, .018, rough=.34, metal=.3)
        c.pipe([q - s * w * 1.06 + d * l + nrm * .006, q + d * l + nrm * .024, q + s * w * 1.06 + d * l + nrm * .006], .0095, rgb(GOLD_), bone, 5, 5, rough=.3, metal=.6)
        for i in (-.55, 0, .55):
            c.pipe([q + s * w * i + nrm * .022, q + s * w * i + d * l * .5 + nrm * .034], .010, rgb(lace), bone, 4, rough=.8)
    for r in range(3):
        for i in range(2 if r else 1):
            scale((-.075 - .10 * i * (1 if r else 0), .985 - r * .105, .165 - .035 * i), .062, .105, (-.25 - .5 * i, .10, 1), 'body')
    for r in range(3):
        scale((-.345 - .022 * r, 1.085 - r * .080, .03), .092, .088, (-1, .45 - .16 * r, .15), 'frontR', '#a01c26', '#f0e2bc')
    for x, bone in ((.13, 'backL'), (-.14, 'backR')):
        for r in range(2):
            scale((x * (1 + .08 * r), .585 - r * .092, .115 + .012 * r), .068, .090, (x * 1.2, .08, 1), bone if r else 'body')
    ring = body_ring(c, .605, .020, 26, ('jaw',), at=(0, .0))
    cord(c, ring, .024, '#d9c9a0', 'body', 12, 50, '#7a5a34', 7)
    # A torn cloth behind him, on the tail bones.
    rows = []
    for t in np.linspace(0, 1, 8):
        rows.append([np.array([.17 * v * (1 - .15 * t), .60 - .44 * t + .05 * np.sin(v * 9 + 1) * (t > .99), -.115 - .11 * t + .028 * np.sin(v * 6 + 1) * t]) for v in np.linspace(-1, 1, 9)])
    A, TA = grid(np.array(rows)); B, TB = grid(np.array(rows) + [0, 0, .010])
    V = np.concatenate([A, B]); T = np.concatenate([facing(A, TA, lambda m: m * 0 - [0, 0, 1.]), facing(B, TB, lambda m: m * 0 + [0, 0, 1.]) + len(A)])
    w = np.zeros((len(V), len(c.bones)))
    t = np.tile(np.repeat(np.linspace(0, 1, 8), 9), 2)
    w[:, c.bones.index('tail')], w[:, c.bones.index('tip')] = 1 - smooth(.3, .8, t), smooth(.3, .8, t)
    c.plain(V, T, mix(np.tile(rgb('#8e2430'), (len(V), 1)), rgb('#2c0f1a'), smooth(.4, 1, t)), None, skin=w, rough=.95)
    # The spear: longer than him.
    rod = lambda t: hold + along * t
    c.pipe([rod(-.58), rod(0), rod(.95)], [.017, .018, .016], rgb('#6b2a22'), 'gripL', 8, 9, rough=.5)
    for t in (.62, .70, .78, .90):
        lathe(c, rod(t), along, [(0, -.012), (.024, -.012), (.024, .012), (0, .012)], rgb(GOLD_), 'gripL', 9, rough=.35, metal=.7)
    lathe(c, rod(-.58), along, [(0, -.05), (.020, -.01), (.022, .05), (0, .05)], rgb('#8a939b'), 'gripL', 8, rough=.35, metal=.7)
    x1 = unit(np.cross(along, [0, 0, 1.]))
    p = [rod(.93 + .30 * t) for t in np.linspace(0, 1, 7)]
    w = np.array([.020, .046, .050, .044, .034, .020, .001])
    V, T = grid(np.array([[q + x1 * a_, q + np.cross(along, x1) * min(.012, a_ * .5), q - x1 * a_, q - np.cross(along, x1) * min(.012, a_ * .5)] for q, a_ in zip(p, w)]), True)
    E_ = np.concatenate([V, [p[0], p[-1]]])
    T = np.concatenate([T, [[len(V), (j + 1) % 4, j] for j in range(4)], [[len(V) + 1, len(V) - 4 + j, len(V) - 4 + (j + 1) % 4] for j in range(4)]])
    c.plain(E_, T, np.concatenate([np.tile([rgb('#eef4f8'), rgb('#8f9ba8'), rgb('#eef4f8'), rgb('#8f9ba8')], (7, 1)), np.tile(rgb('#dfe8ee'), (2, 1))]), 'gripL', rough=.2, metal=.6)
    # Horsehair under the blade.
    for i in range(9):
        b = i / 9 * 2 * np.pi
        d = x1 * np.cos(b) + np.cross(along, x1) * np.sin(b)
        c.pipe([rod(.885) + d * .014, rod(.84) + d * .060, rod(.70) + d * .072 + DOWN * .02, rod(.60) + d * .050], [.012, .020, .014, .001], rgb('#d23a2e') * (.8 + .2 * (i % 2)), 'gripL', 5, 6, rough=.9)
    # An arrow that did not miss.
    b, d = np.array([.10, .93, .10]), unit(np.array([.35, .42, .84]))
    c.pipe([b, b + d * .40], .008, rgb('#c9a56a'), 'body', 5, rough=.7)
    for i in range(3):
        o = unit(np.cross(d, [np.cos(i * 2.09), np.sin(i * 2.09), .2]))
        c.leaf(b + d * .27 + o * .004, b + d * .40 + o * .010, .030, np.cross(d, o), rgb('#f4f0e2'), 'body', 4, thick=.003, fold=0, edge='#c23a3a', across=(-1, 0, 1), rough=.9)
    c.save(out, rough=.62, fuzz=.0)


# --- sickle weasel ----------------------------------------------------------------------------------------------------

def weasel(out):
    """It comes with the wind. First you fall, then you are cut; it does not hurt until you look."""
    c = Beast('bone-weasel', 'sitter', 1.05)
    h = c.head = np.array([0, 1.16, .26])
    c.skeleton(root=(0, 0, 0), body=(0, .42, -.02), head=(0, .98, .10), eyes=h, tail=(0, .34, -.20), tip=(0, .42, -.52), end=(0, .74, -.72), backL=(.13, .32, .0), backLb=(.17, .16, .07), frontL=(.17, .84, .12), frontLb=(.35, .74, .28), earL=(.10, 1.30, .18), tail2=(0, .20, 0))
    # A long body like a question mark.
    line = curve([(0, .30, -.08), (0, .46, -.06), (0, .66, .00), (0, .84, .02), (0, 1.00, .10), (0, 1.10, .20)], 9)
    c.chain(line, [.205, .205, .180, .172, .168, .160, .150, .145, .145], ['body', 'body', 'body', 'body', 'body', 'body', 'body', 'head', 'head'], .06, 'body')
    c.ball((0, .84, .08), (.155, .15, .13), 'body', .06, 'chest')
    c.ball((.12, .30, .02), (.115, .150, .150), 'backL', .06, 'leg', mirror=True)
    c.cone((.145, .22, .05), (.165, .08, .02), .075, .050, 'backLb', .04, 'leg', mirror=True)
    c.ball((.17, .045, .085), (.062, .044, .115), 'backLb', .035, 'paw', mirror=True)
    # A flat head, a short muzzle, round ears.
    c.ball(h, (.175, .145, .190), 'head', .06, 'head')
    c.ball(h + [0, -.030, .165], (.098, .075, .095), 'head', .05, 'muzzle')
    c.ball(h + [.095, -.045, .060], (.090, .072, .090), 'head', .05, 'cheek', mirror=True)
    c.ball(h + [0, .006, .262], (.030, .022, .022), 'head', .010, 'nose')
    c.ball(h + [.125, .125, -.035], (.066, .072, .028), 'earL', .025, 'ear', turn=(10, 24, -18), mirror=True)
    c.ball(h + [.130, .125, .002], (.040, .046, .024), 'earL', .012, 'inner', op=CUT, turn=(10, 24, -18), mirror=True)
    for i, (x, y, l) in enumerate(((.17, -.05, .12), (.16, -.10, .10), (.165, .0, .09))):
        c.cone(h + [x * .8, y, .02], h + [x + l, y - .045, -.09], .045, .004, 'head', .03, 'cheek', mirror=True)
    for x, l in ((-.035, .10), (0, .14), (.035, .09)):
        c.cone(h + [x * .8, .115, .06], h + [x * 1.6, .135 + l * .55, -.06 - l * .5], .036, .004, 'head', .025, 'tuft')
    # Arms, and where the hands should be, sickles.
    c.chain([(.145, .86, .10), (.27, .78, .20), (.35, .74, .28)], [.082, .066, .060], ['frontL', 'frontL', 'frontLb'], .04, 'arm', mirror=True)
    c.chain([(.35, .74, .28), (.375, .80, .42)], [.062, .058], ['frontLb'], .03, 'arm', mirror=True)
    for i in range(5):
        a = i * 1.2566
        c.cone((.375, .80, .40), np.array([.375, .80, .41]) + np.array([np.cos(a) * .085, np.sin(a) * .085, -.045]), .035, .004, 'frontLb', .02, 'arm', mirror=True)
    # The tail: fat in the middle, with a blade at the end.
    c.chain([(0, .32, -.18), (0, .32, -.38), (0, .44, -.58), (0, .64, -.70), (.0, .84, -.70)], [.100, .125, .150, .125, .055], ['tail', 'tail', 'tip', 'end', 'end'], .06, 'tail')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F, lock=.045)
        x, y, z = k.x, k.y, P[:, 2]
        n = noise(P, 6)
        col = mix(np.tile(rgb('#c96a2e'), (len(P), 1)), rgb('#7d3216'), smooth(.35, .8, n) * .5 + smooth(-.2, -.9, N[:, 2]) * .45)
        col = mix(col, rgb('#f2a04a'), smooth(.55, .85, k.lock) * .5)
        cream = np.maximum(k.spot(np.array([0, .72, .20]), (.105, .42, .24), .25, .8), k.spot(h + [0, -.075, .14], (.15, .072, .20), .2, .5))
        cream = np.maximum(cream, k.on('paw', soft=.02) * 0)
        col = mix(col, rgb('#fff1da'), cream)
        dark = np.maximum(k.on('paw', soft=.03), k.on('arm', soft=.02) * smooth(.24, .36, x + (z - .2) * .4))
        dark = np.maximum(dark, k.on('tail', soft=.02) * smooth(.56, .72, y))
        col = mix(col, rgb('#3a1a1c'), dark)
        # A mask of war: dark around the eyes, a scythe on the brow.
        q = np.stack([x, y, z], 1)
        col = mix(col, rgb('#3a1a1c'), stroke(q, [h + [.030, .000, .20], h + [.090, .035, .165], h + [.175, .070, .06]], .042, .015))
        col = mix(col, rgb('#fff1da'), stroke(q, [h + [.045, .075, .17], h + [.095, .098, .13], h + [.135, .095, .08]], .017, .008))
        col = mix(col, rgb('#ff8f86'), k.on('inner', soft=.01, rough=.1))
        col = mix(col, rgb('#2a1218'), k.on('nose', soft=.006, rough=0))
        wind = np.zeros(len(P))
        for i in range(3):
            y0 = .50 + i * .11
            wind = np.maximum(wind, stroke(q, [(.20, y0, -.12), (.19, y0 + .03, .02), (.13, y0 + .015, .10)], .013, .006) * (1 - k.on('arm', soft=.02)))
        col = mix(col, rgb('#7ef0d8'), wind)
        c.memo_tones = np.zeros(len(P)), wind * .8
        return k.grain(col, 1.1)
    c.dress(paint, fur_relief(.006, .015), lambda c, P, N, F: c.memo_tones, triangles=7200, clump=fur_clump(.020))
    c.eye((.50, .17, .86), .052, .044, '#6cff9a', '#3a1a1c', slit=.8, roll=22, only=('head', 'muzzle', 'cheek'))
    for s, l in ((.030, .050), (.012, .022)):
        fang(c, h + [s, -.075, .235], h + [s * 1.05, -.075 - l, .240], .011, 'head')
    c.whiskers(h + [.075, -.030, .215], long=.20, thick=.004)
    # Sickles: dark iron, an edge that shines like wind.
    def sickle(at, bone, s=1., mirror=True, plane=((0, .55, 1.), (0, 1, 0))):
        f, u = unit(np.array(plane[0], float)), np.array(plane[1], float)
        u = unit(u - f * (u @ f))
        a = np.linspace(-.15, 1.95, 13)
        mid = np.asarray(at, float) + (f * .06 + u * .02) * s
        p = mid + (np.sin(a)[:, None] * f * .36 + (np.cos(a) - 1)[:, None] * u * -.0 + (1 - np.cos(a))[:, None] * -u * .30) * s
        w = np.interp(np.linspace(0, 1, 13), [0, .15, .5, 1], [.030, .060, .062, .001]) * s
        inn = unit(np.cross(np.gradient(p, axis=0), np.cross(f, u)))
        if ((inn[6]) @ (p.mean(0) - p[6])) < 0:
            inn = -inn
        o = np.cross(f, u) * .011 * s
        V, T = grid(np.array([[p[i] + inn[i] * w[i], p[i] + o * min(1, w[i] * 40), p[i] - inn[i] * w[i] * .45, p[i] - o * min(1, w[i] * 40)] for i in range(13)]), True)
        E_ = np.concatenate([V, [p[0], p[-1]]])
        T = np.concatenate([T, [[len(V), (j + 1) % 4, j] for j in range(4)], [[len(V) + 1, len(V) - 4 + j, len(V) - 4 + (j + 1) % 4] for j in range(4)]])
        col = np.concatenate([np.tile([rgb('#d6fff2'), rgb('#7f97a0'), rgb('#39444e'), rgb('#7f97a0')], (13, 1)), np.tile(rgb('#8fa3ab'), (2, 1))])
        glow = np.concatenate([np.tile([.45, 0, 0, 0], 13), [0, 0]])
        c.plain(E_, T, col, bone, rough=.18, metal=.55, glow=glow, mirror=mirror)
        lathe(c, np.asarray(at) + f * .02 * s, f, [(0, -.03 * s), (.040 * s, -.03 * s), (.046 * s, 0), (.040 * s, .03 * s), (0, .03 * s)], rgb(GOLD_), bone, 10, rough=.3, metal=.7, mirror=mirror)
    sickle((.38, .815, .455), 'frontLb', 1.0, True, ((.05, .75, .75), (0, .75, -.75)))
    sickle((0, .87, -.70), 'end', .92, False, ((0, .95, .10), (0, .10, -.95)))
    # A scarf of the colour of the wind, two ends that fly.
    front = c.collar((0, .985, .10), (0, .86, .50), 'body', '#1f8f86', .046, False, ('cheek', 'ear', 'tuft', 'arm'), .010)
    for s, l, sw in ((.05, .52, 1), (-.05, .44, -1)):
        b = np.array([s, 1.02, -.055])
        p = curve([b, b + [.05 * sw, .04, -.17], b + [.10 * sw, -.02, -.34 * l / .5], b + [.17 * sw, .06, -l]], 9)
        rows = []
        for i, q in enumerate(p):
            w = .034 + .030 * i / 8
            rows.append([q + np.array([0, v * w, .012 * np.sin(v * 3 + i)]) for v in (-1, -.3, .3, 1)])
        A, TA = grid(np.array(rows)); B, TB = grid(np.array(rows) + [.008, 0, 0])
        V = np.concatenate([A, B]); T = np.concatenate([facing(A, TA, lambda m: m * 0 - [1., 0, 0]), facing(B, TB, lambda m: m * 0 + [1., 0, 0]) + len(A)])
        c.plain(V, T, mix(np.tile(rgb('#1f8f86'), (len(V), 1)), rgb('#9ff5dc'), np.tile(np.repeat(np.linspace(0, 1, 9) ** 3, 4), 2)), 'body', rough=.85)
    # The whirlwind it rides: it turns on a bone of its own.
    for i, (r0, y0, y1, turns, r) in enumerate(((.46, .06, .30, .82, .026), (.38, .14, .40, .75, .020), (.54, .02, .12, .62, .022), (.33, .26, .52, .70, .016))):
        t = np.linspace(0, 1, 22)
        a = i * 1.9 + t * turns * 2 * np.pi
        rad = r0 * (1 - .18 * t)
        p = np.stack([np.sin(a) * rad, y0 + (y1 - y0) * t, np.cos(a) * rad], 1)
        w = r * np.sin(np.pi * np.clip(t * .96 + .02, 0, 1)) ** .7 + .0008
        V, T = tube(p, w, 6)
        j = np.linalg.norm(V[:, None] - p[None], axis=2).argmin(1)
        V = p[j] + (V - p[j]) * [1, 1.9, 1]
        c.plain(V, T, mix(np.tile(rgb('#54d8c0'), (len(V), 1)), rgb('#f2fffb'), np.sin(np.pi * t[j]) ** 2), 'tail2', rough=.3, glow=.55)
    for i in range(7):
        a, y = i * 2.4, .06 + .065 * i
        q = np.array([np.sin(a) * (.44 - .02 * i), y, np.cos(a) * (.44 - .02 * i)])
        d = unit(np.array([np.cos(a), .35, -np.sin(a)]))
        c.leaf(q, q + d * .085, .028, (np.sin(a), .5, np.cos(a)), rgb(('#d8582a', '#e8a23a', '#8fae3a')[i % 3]), 'tail2', 5, bend=.12, thick=.004, across=(-1, 0, 1), rough=.8)
    c.save(out)


# --- flying cloth -----------------------------------------------------------------------------------------------------

def cloth(out):
    """Ittan-momen: ten metres of cotton nobody came back to fetch. It wraps around heads."""
    c = Beast('bone-cloth', 'wisp', 1.05)
    # It stands like a cobra, the rest flows behind.
    line = curve([(0, 1.52, .10), (0, 1.36, .20), (0, 1.12, .16), (0, .86, .02), (0, .64, -.18), (0, .54, -.46), (0, .60, -.78), (0, .72, -1.06), (0, .70, -1.36)], 30)
    h = c.head = np.array([0, 1.28, .19])
    c.skeleton(root=(0, 0, 0), body=(0, .80, 0), head=(0, 1.06, .13), eyes=h, tail=(0, .60, -.26), tip=(0, .56, -.62), end=(0, .68, -.98), frontL=(.24, 1.02, .12), frontLb=(.42, .92, .26))
    d = unit(np.gradient(line, axis=0))
    s = np.linspace(0, 1, 30)
    names = np.array(['head'] * 9 + ['body'] * 6 + ['tail'] * 5 + ['tip'] * 5 + ['end'] * 5)
    wide = np.interp(s, [0, .06, .25, .55, .85, 1], [.17, .235, .27, .235, .20, .13])
    for i in range(29):
        n = np.cross(d[i], [1., 0, 0])
        roll_ = .16 * np.sin(s[i] * 11) * (s[i] > .3)
        x = np.array([np.cos(roll_), np.sin(roll_), 0])
        for v in (-1, -.5, 0, .5, 1):
            a = line[i] + x * wide[i] * v + n * (.050 * np.cos(v * 1.9) - .03) * (1 if s[i] < .35 else .6 * np.sin(s[i] * 14))
            v2 = line[i + 1] + x * wide[i + 1] * v + n * (.050 * np.cos(v * 1.9) - .03) * (1 if s[i + 1] < .35 else .6 * np.sin(s[i + 1] * 14))
            c.cone(a, v2, .060, .060, (names[i], names[i + 1]), .045, 'cloth', squash=(n, .42))
    # Something pushes from inside: a brow, a nose, a jaw.
    c.chain([h + [.035, .075, .055], h + [.13, .100, .040], h + [.205, .150, .0]], [.042, .046, .020], ['head'], .05, 'cloth', mirror=True)
    c.ball(h + [0, -.005, .060], (.034, .052, .040), 'head', .05, 'cloth')
    c.ball(h + [0, -.135, .030], (.120, .040, .055), 'head', .025, 'mouth', op=CUT)
    c.chain([h + [0, -.215, .030], h + [.10, -.20, .020], h + [.17, -.15, .0]], [.050, .042, .020], ['head'], .05, 'cloth', mirror=True)
    # Two little arms, twisted out of the hem.
    c.chain([(.22, 1.04, .12), (.36, .94, .20), (.42, .93, .30)], [.070, .050, .044], ['frontL', 'frontL', 'frontLb'], .05, 'cloth', mirror=True)
    c.ball((.445, .955, .375), (.062, .058, .066), 'frontLb', .03, 'cloth', mirror=True)
    for i in range(3):
        a = (i - 1) * .55
        c.cone((.445 + .02 * (i - 1), .965, .40), np.array([.445 + np.sin(a) * .13, 1.02 + .02 * np.cos(a), .49]), .030, .006, 'frontLb', .015, 'cloth', mirror=True)
    # The torn end.
    for i in range(7):
        v = (i - 3) / 3
        c.cone(line[-1] + [v * .115, 0, 0], line[-1] + [v * .16, .02 * np.sin(i * 4), -.13 - .07 * ((i * 5) % 3) / 2], .040, .004, 'end', .02, 'cloth', squash=((0, 1, 0), .5))

    from scipy.spatial import cKDTree
    many = np.stack([np.interp(np.linspace(0, 1, 3000), s, line[:, i]) for i in range(3)], 1)
    tree = cKDTree(many[:, 1:])

    def place(P):
        return tree.query(P[:, 1:])[1] / 2999

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = P.T
        t = place(P)
        n = noise(P, 5) * .6 + noise(P, 15) * .4
        u = x / np.interp(t, s, wide)
        col = mix(np.tile(rgb('#f6efdd'), (len(P), 1)), rgb('#d3c19a'), smooth(.42, .75, n) * .7)
        col = col * (.95 + .07 * noise(np.stack([x, t * 3, x * 0], 1), 60)[:, None])
        arms = smooth(.30, .36, np.abs(x)) * (y > .8)
        # Two indigo bands along the sides, waves between them from the chest down.
        ind = rgb('#23408f')
        band_ = smooth(.055, .035, np.abs(np.abs(u) - .92)) + smooth(.018, .008, np.abs(np.abs(u) - .80))
        low = smooth(.25, .30, t)
        sc = .235
        row = np.floor((t - .25) / .036)
        px = (u + .5 * sc * (row % 2)) / sc
        fx = px - np.floor(px) - .5
        fy = (t - .25) / .036 - row
        r = np.hypot(fx * 1.0, fy * .55)
        wave = np.maximum.reduce([smooth(.055, .025, np.abs(r - q)) for q in (.48, .33, .17)])
        col = mix(col, ind, np.clip(band_, 0, 1) * (1 - arms) * .95)
        col = mix(col, ind, wave * low * (np.abs(u) < .76) * .85)
        col = mix(col, ind, arms * smooth(.38, .44, np.abs(x)) * .95)
        # A stain that is not wine, and the red seal of the weaver.
        stain = smooth(.60, .66, noise(P + 8, 4.2)) * smooth(.45, .75, t)
        col = mix(col, rgb('#8a1f2a'), stain * .75)
        # The face, drawn with a wet brush.
        q = np.stack([np.abs(x), y, z], 1)
        front = (N[:, 2] > .0) * (y > 1.0) * (z > .1)
        flat_ = q * [1, 1, 0]
        o = h * [1, 1, 0]
        eye = np.linalg.norm((flat_ - (o + [.105, .035, 0])) / [.082, .056, 1], axis=1)
        col = mix(col, rgb('#1a1430'), smooth(1.15, .90, eye) * front)
        for pts, r_ in (([(.030, .070), (.11, .118), (.205, .175)], .020), ([(.155, -.02), (.185, -.09), (.16, -.17)], .009), ([(.060, -.040), (.085, -.055), (.075, -.085)], .006)):
            col = mix(col, rgb('#1a1430'), stroke(flat_, [o + [a, b, 0] for a, b in pts], r_, .006) * front)
        m = c.near(P, 'mouth')
        col = mix(col, rgb('#b81f30'), smooth(.026, .008, m) * front)
        col = mix(col, rgb('#2a0614'), smooth(.008, -.006, m) * front)
        c.memo_tones = np.zeros(len(P)), np.zeros(len(P))
        return col

    def relief(c, P, N, F):
        t = place(P)
        return np.sin(P[:, 0] * 190) * .0015 + np.sin(t * 420) * .0015 + cloth_relief(P * [1.4, .4, .4], .022, .06)
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=8200, voxel=.0125, sigma=.03)
    def inside(x, y):
        return np.array([[x, y, many[np.abs(many[:900, 1] - y).argmin(), 2]]])
    for s_ in (1, -1):
        o = c.on_body(inside(.105 * s_, h[1] + .032), np.array([[0, 0, 1.]]), -.006, .6, ('mouth',))[0]
        c.blob(o, (.036, .036, .022), rgb('#ff3a2a'), 'head', 8, 12, glow=.9)
        c.blob(o + [0, 0, .016], (.013, .022, .012), rgb('#fff2c0'), 'head', 6, 8, glow=1.)
    m = h + [0, -.135, .0]
    for i in range(7):
        x = (i - 3) * .030
        b = c.on_body(inside(x, h[1] - .092), np.array([[0, 0, 1.]]), -.012, .6, ('mouth',))[0]
        c.pipe([b, b + [x * .06, -.045 - .02 * (i in (1, 5)), .002]], [.013, .001], rgb('#fffdf2'), 'head', 5, rough=.4)
    # Seal, and the wooden bolt it was rolled on, still tied to its end.
    q = c.on_body(inside(.10, .90), np.array([[0, .35, 1.]]), .006, .8, ())[0]
    f = unit(np.array([0, .35, 1]))
    s1 = np.array([1., 0, 0]); s2 = unit(np.cross(f, s1))
    flat(c, [q + s1 * .046 + s2 * .046, q - s1 * .046 + s2 * .046, q - s1 * .046 - s2 * .046, q + s1 * .046 - s2 * .046], 'body', '#d2202c', .006, f, rough=.8)
    for a, b in (((-.026, .022), (.026, .022)), ((0, .034), (0, -.032)), ((-.026, -.004), (.026, -.004)), ((-.024, -.028), (.024, -.028))):
        c.pipe([q + s1 * a[0] + s2 * a[1] + f * .009, q + s1 * b[0] + s2 * b[1] + f * .009], .005, rgb('#fff1dc'), 'body', 4, rough=.8)
    c.save(out, rough=.9, fuzz=.18)


# --- the tree that drinks ---------------------------------------------------------------------------------------------

def tree(out):
    """Jubokko grew where a battle was. Its roots walk at night, its leaves are never green."""
    c = Beast('bone-tree', 'sitter', 1.15)
    h = c.head = np.array([0, .92, .14])
    roots = []
    for i in range(8):
        a = (.32 + (i % 4) * .80) * (1 if i < 4 else -1)
        d = np.array([np.sin(a), 0, np.cos(a)])
        l = (1.0, 1.12, 1.05, 1.15)[i % 4]
        roots.append([d * .17 + [0, .36, 0], d * .40 * l + [0, .24, 0], d * .60 * l + [0, .06, 0], d * .80 * l + [0, .015, 0]])
    c.skeleton(root=(0, 0, 0), body=(0, .36, 0), head=(0, .74, 0), eyes=h, frontL=(.20, .96, .02), frontLb=(.46, .98, .14), earL=(.12, 1.30, -.02), **limbs([q[:3] for q in roots]))
    joint(c, 'jaw', 'head', h + [0, -.10, .0])
    rng = np.random.default_rng(12)
    # A trunk of twisted cords.
    for i in range(7):
        a = i / 7 * 2 * np.pi
        q = [np.array([np.sin(a + t * 1.1) * r, y, np.cos(a + t * 1.1) * r]) for t, (y, r) in enumerate(((.26, .19), (.50, .145), (.76, .150), (1.02, .165), (1.24, .125)))]
        c.chain(q, [.125, .110, .115, .115, .070], ['body', 'body', 'head', 'head', 'head'], .035, 'bark')
    for i, q in enumerate(roots):
        c.chain(q, [.100, .072, .045, .010], [f'tail{i + 2}', f'tail{i + 2}', f'tip{i + 2}', f'end{i + 2}'], .035, 'root')
        a = q[1]
        s = np.cross(unit(q[2] - q[1]), [0, 1, 0])
        c.chain([a, a + (q[2] - a) * .7 + s * .13 * (1 if i % 2 else -1), [a[0] * 1.6 + s[0] * .22 * (1 if i % 2 else -1), .012, a[2] * 1.6 + s[2] * .22 * (1 if i % 2 else -1)]], [.042, .032, .006], [f'tail{i + 2}', f'tip{i + 2}', f'tip{i + 2}'], .02, 'root')
    # The face opened by itself in the wood.
    c.chain([h + [.03, .085, .175], h + [.11, .125, .150], h + [.215, .205, .06]], [.046, .052, .022], ['head'], .03, 'brow', mirror=True)
    c.ball(h + [.098, .035, .150], (.068, .052, .060), 'head', .025, 'hole', op=CUT, mirror=True)
    c.chain([h + [0, .07, .17], h + [.0, -.02, .235], h + [.01, -.045, .30]], [.036, .034, .016], ['head'], .03, 'bark')
    c.ball(h + [0, -.145, .130], (.150, .085, .12), 'head', .025, 'mouth', op=CUT)
    c.chain([h + [0, -.255, .150], h + [.11, -.235, .120], h + [.19, -.140, .05]], [.050, .046, .030], ['jaw'], .02, 'bark', mirror=True)
    # Two great arms, fingers like thorns.
    c.chain([(.14, .98, .0), (.32, 1.05, .04), (.46, .98, .14)], [.085, .066, .060], ['frontL', 'frontL', 'frontLb'], .04, 'bark', mirror=True)
    c.chain([(.46, .98, .14), (.56, .84, .28), (.58, .74, .40)], [.062, .054, .058], ['frontLb'], .03, 'bark', mirror=True)
    c.cone((.44, 1.00, .12), (.56, 1.22, .06), .036, .005, 'frontLb', .025, 'twig', mirror=True)
    c.cone((.53, .88, .24), (.70, .96, .20), .026, .004, 'frontLb', .02, 'twig', mirror=True)
    for i in range(4):
        a = (i - 1.5) * .42
        b = np.array([.58, .74, .42])
        m = b + np.array([np.sin(a) * .12, .03 - abs(a) * .03, .12])
        e = b + np.array([np.sin(a) * .20, -.10 - .02 * (i % 2), .24])
        c.chain([b, m, e], [.036, .026, .005], ['frontLb'], .015, 'twig', mirror=True)
    # Its crown of bare branches.
    tips = []
    for i, (a, up, l, r) in enumerate(((.5, 1.0, .50, .060), (1.5, .8, .56, .062), (2.5, 1.1, .58, .064), (3.4, 1.0, .50, .058), (4.4, .85, .54, .062), (5.5, 1.1, .52, .058))):
        d = np.array([np.sin(a), 0, np.cos(a)])
        s = np.array([0, 1.22, 0]) + d * .09
        m = s + d * .18 * l / .5 + [0, .20 * up, 0]
        e = m + d * .13 + np.array([.05 * np.sin(i * 3), .26 * up, .04 * np.cos(i * 5)])
        c.chain([s, m, e], [r, r * .62, .010], ['head'], .03, 'twig')
        tips += [e, m]
        for j in range(3):
            w = rng.normal(size=3) * [1, .3, 1]
            q = s + (m - s) * (.55 + .2 * j) if j < 2 else m + (e - m) * .45
            t = q + unit(d * .6 + w * .55 + [0, .75, 0]) * (.17 + .06 * rng.random())
            c.cone(q, t, .026, .004, 'head', .015, 'twig')
            tips.append(t)

    def paint(c, P, N, F):
        k = Coat(c, P, N, F, lock=.035)
        x, y, z = P.T
        n = noise(P, 5) * .5 + noise(P, 14) * .5
        bark = strands(P, F, .022, .30)
        col = mix(np.tile(rgb('#6a4a44'), (len(P), 1)), rgb('#2c1b26'), smooth(.55, .25, bark))
        col = mix(col, rgb('#a88472'), smooth(.62, .88, bark) * .65)
        col = mix(col, rgb('#8d9a6a'), smooth(.58, .72, noise(P + 1, 6)) * smooth(-.1, .5, N[:, 1] + N[:, 0] * .3) * .55)
        col = mix(col, rgb('#1c0f18'), smooth(.02, -.005, c.near(P, 'hole')) * .95)
        m = c.near(P, 'mouth')
        col = mix(col, rgb('#a3142a'), smooth(.030, .010, m))
        col = mix(col, rgb('#2a0410'), smooth(.012, -.01, m))
        # What it drank runs under the bark.
        v = cracks(P * [1, .55, 1], 6.5, .040, 1.) * smooth(1.55, 1.2, y)
        v = v * smooth(.35, .6, noise(P + 13, 3.5))
        col = mix(col, rgb('#ff2a3a'), v)
        tips_ = k.on('twig', soft=.01) * smooth(.50, .62, np.hypot(x, z)) * (y < 1.0)
        col = mix(col, rgb('#c21f30'), tips_ * .8)
        ends = k.on('root', soft=.02) * smooth(.45, .85, np.hypot(x, z))
        col = mix(col, rgb('#8a1a2c'), ends * .6)
        c.memo_tones = np.zeros(len(P)), np.clip(v * 1.0, 0, 1)
        return col

    def relief(c, P, N, F):
        return (strands(P, F, .024, .30) - .5) * .040 + (noise(P, 40) - .5) * .008
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=8600, sigma=.03, clump=lambda c, V, N: (strands(V, c.flow(V, N), .05, .35) - .5) * .034 * smooth(.06, 0, c.near(V, 'bark', 'root')))
    for s in (1, -1):
        o = h + [.098 * s, .032, .118]
        c.blob(o, (.040, .036, .026), rgb('#ff4a1a'), 'head', 8, 12, glow=1.)
        c.blob(o + [0, 0, .018], (.017, .019, .014), rgb('#ffe9a0'), 'head', 6, 8, glow=1.)
    mo = h + [0, -.145, .120]
    for up, n, s, bone in ((1, 7, 1.25, 'head'), (-1, 6, 1.05, 'jaw')):
        for i in range(n):
            a = (i / (n - 1) - .5) * 2.3
            b = mo + np.array([np.sin(a) * .135, up * .078, np.cos(a) * .095])
            e = b + [.012 * np.sin(i * 5), -up * (.052 + .024 * (i % 2)) * s, .012]
            c.pipe([b, (b + e) / 2 + [0, 0, .010], e], [.021, .015, .001], rgb('#d9b98a'), bone, 5, 4, rough=.7)
    # Leaves the colour of blood, in small sprays at the ends of the branches.
    for i, t in enumerate(tips):
        for j in range(4):
            a = i * 1.7 + j * 1.65
            d = unit(np.array([np.sin(a), .25 + .5 * np.sin(i + j), np.cos(a)]))
            b = t + d * .012
            c.leaf(b, b + d * (.150 + .035 * np.sin(i * 3 + j)), .054, (np.cos(a) * .4, 1, np.sin(a) * .4), rgb(('#d01f35', '#ff5a3a', '#8f1030')[(i + j) % 3]), 'head', 5, bend=-.14, thick=.004, edge='#ffb060' if (i + j) % 3 == 1 else None, across=(-1, 0, 1), rough=.75)
    # Bound by monks, long ago: a sacred rope, papers, and prayers that no longer work.
    ring = body_ring(c, .60, .030, 26, ('root', 'twig', 'jaw'), tilt=(.03, .02))
    cord(c, ring, .040, '#ead7a0', 'body', 13, 60, '#8a6428', 8)
    for i in (3, 8, 14, 20, 24):
        q = ring[i]
        f = unit(q * [1, 0, 1])
        shide(c, q + f * .045 + [0, -.02, 0], 'body', .19, .062, f, lean=.10, steps=3)
    for x, y, tl in ((-.13, 1.16, 8), (.17, 1.10, -10)):
        q = c.on_body(np.array([[x * .3, y, 0]]), unit(np.array([[x, 0, .22]])), .010, .8, ('brow',))[0]
        f = unit(np.array([x, 0, .22]))
        s1 = unit(np.cross([0, 1, 0], f))
        s1 = unit(s1 + np.array([0, np.sin(np.radians(tl)), 0]))
        s2 = unit(np.cross(f, s1))
        flat(c, [q + s1 * .042 + s2 * .10, q - s1 * .042 + s2 * .10, q - s1 * .042 - s2 * .10, q + s1 * .042 - s2 * .10], 'head', '#f4e3a8', .005, f, rough=.9)
        for y2, w in ((.070, .026), (.040, .018), (.010, .028), (-.030, .016), (-.065, .024)):
            c.pipe([q + s2 * y2 - s1 * w + f * .008, q + s2 * y2 + s1 * w + f * .008], .0052, rgb('#c21f30'), 'head', 4, rough=.9)
        c.pipe([q + s2 * .075 + f * .008, q - s2 * .080 + f * .008], .0048, rgb('#c21f30'), 'head', 4, rough=.9)
    # A skull among the roots, a helmet it kept.
    def small_skull(at, s, face_, bone):
        at, f = np.asarray(at, float), unit(np.asarray(face_, float))
        r = unit(np.cross([0, 1, 0], f)); u = np.cross(f, r)
        M = np.stack([r, u, f], 1)
        g = lambda *q: at + M @ (np.array(q) * s)
        c.blob(g(0, .02, 0), np.array([.10, .10, .115]) * s, rgb(IVORY), bone, 8, 12, turn=M, rough=.6)
        c.blob(g(0, -.065, .055), np.array([.062, .050, .055]) * s, rgb('#dcc9a0'), bone, 6, 9, turn=M, rough=.6)
        for e in (1, -1):
            c.blob(g(.040 * e, .005, .095), np.array([.030, .030, .020]) * s, rgb('#1c1018'), bone, 6, 8, turn=M, rough=.8)
        c.blob(g(0, -.035, .108), np.array([.010, .016, .010]) * s, rgb('#1c1018'), bone, 5, 6, turn=M, rough=.8)
        for i in range(4):
            c.blob(g((i - 1.5) * .022, -.105, .092), np.array([.010, .018, .009]) * s, rgb('#fff3d2'), bone, 4, 6, turn=M, rough=.5)
    small_skull((.27, .30, .28), .95, (.5, .15, .85), 'body')
    small_skull((-.24, .27, -.24), .80, (-.6, .1, -.7), 'body')
    b = np.array([-.70, 1.28, .10]) * [0, 0, 0] + np.array([-.53, 1.10, .08])
    c.pipe([b, b + DOWN * .13], .007, rgb('#d9c9a0'), 'frontRb', 5, rough=.9)
    small_skull(b + DOWN * .22, .85, (-.15, 0, 1), 'frontRb')
    c.save(out, rough=.85, fuzz=.0)


ALL = dict(bones=bones, weasel=weasel, cloth=cloth, tree=tree)
if __name__ == '__main__':
    run(ALL, __name__)

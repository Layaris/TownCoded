"""
The lord of the drowned palace, for a dungeon still to come: Heike, the samurai crab. The warriors of the Taira who drowned at Dan-no-ura live
in it, and the shell has their face.

    python scripts/creatures/crab.py out/ [heike] [fast]
"""
from dread import *
from pit import band, fang, plate
from tide import limpet, weed
from yokai import limbs

GOLD_, RED_ = '#f0b23c', '#b3202a'


def heike(out):
    c = Beast('deep-heike', 'sitter', 1.0)
    h = c.head = np.array([0, .96, .42])
    legs = []
    for i in range(8):
        a = (.98 + (i % 4) * .46) * (1 if i < 4 else -1)
        d = np.array([np.sin(a), 0, np.cos(a)])
        far = (1.42, 1.56, 1.56, 1.42)[i % 4]
        legs.append([d * [.52, 0, .44] + [0, .58, -.05], d * far * .66 + [0, 1.06 - .05 * (i % 4), -.05], d * far * .93 + [0, .42, -.05], d * far * 1.06 + [0, .0, -.05]])
    c.skeleton(root=(0, 0, 0), body=(0, .62, 0), head=(0, .82, .12), eyes=h, frontL=(.50, .66, .34), frontLb=(.88, .86, .62), earL=(.20, 1.30, .22), **limbs([q[:3] for q in legs]))
    joint(c, 'jawL', 'frontLb', (1.03, .86, .98))
    # The shell: wide, high in front, low behind. The face is on it.
    c.ball((0, .84, -.02), (.76, .47, .60), 'head', .06, 'shell')
    c.ball((0, .98, .14), (.56, .42, .44), 'head', .12, 'shell')
    c.ball((0, .60, -.06), (.62, .24, .50), 'body', .06, 'belly')
    for a, l in ((.80, .15), (1.15, .19), (1.50, .20), (1.85, .17), (2.25, .14), (2.7, .12)):
        d = np.array([np.sin(a), 0, np.cos(a)])
        c.cone(d * [.68, 0, .54] + [0, .80, -.02], d * [.76 + l, 0, .60 + l] + [0, .90, -.02], .080, .010, 'head', .05, 'spike', mirror=True)
    # Brows like flames, eyes in the dark, cheekbones, nose, a mouth that never forgave.
    c.chain([h + [.045, .115, .165], h + [.20, .150, .135], h + [.38, .290, .0]], [.062, .070, .018], ['head'], .03, 'brow', mirror=True)
    c.ball(h + [.175, .035, .125], (.110, .070, .085), 'head', .03, 'socket', op=CUT, mirror=True)
    c.ball(h + [.25, -.105, .110], (.125, .085, .10), 'head', .05, 'cheek', mirror=True)
    c.chain([h + [0, .085, .165], h + [0, -.045, .245]], [.040, .058], ['head'], .035, 'nose')
    c.ball(h + [.058, -.055, .195], (.042, .034, .042), 'head', .02, 'nose', mirror=True)
    c.ball(h + [0, -.225, .125], (.255, .085, .13), 'head', .025, 'mouth', op=CUT)
    c.chain([h + [0, -.125, .215], h + [.16, -.135, .175], h + [.30, -.215, .06]], [.042, .040, .018], ['head'], .025, 'lip', mirror=True)
    c.chain([h + [0, -.335, .125], h + [.17, -.315, .105], h + [.29, -.235, .04]], [.066, .052, .020], ['body'], .03, 'chin', mirror=True)
    c.chain([h + [0, .22, .10], h + [0, .32, .0], h + [0, .38, -.20]], [.040, .050, .030], ['head'], .04, 'brow')
    # Stalk eyes, small, the true ones: above the brows.
    c.chain([(.17, 1.30, .28), (.215, 1.43, .34)], [.045, .036], ['head', 'earL'], .03, 'stalk', mirror=True)
    c.ball((.225, 1.475, .355), (.070, .070, .070), 'earL', .015, 'ball', mirror=True)
    # Legs: plates of armour one after the other.
    for i, (a, b, d, e) in enumerate(legs):
        n = i + 2
        c.cone(a, a + (b - a) * .30, .115, .100, 'body', .04, 'leg')
        c.cone(a + (b - a) * .22, b, .092, .090, f'tail{n}', .02, 'leg')
        c.ball(b, (.098, .098, .098), (f'tail{n}'), .02, 'knee')
        c.cone(b + (d - b) * .10, d, .080, .058, f'tip{n}', .02, 'leg')
        c.ball(d, (.066, .066, .066), f'tip{n}', .015, 'knee')
        c.cone(d + (e - d) * .1, e, .052, .008, f'end{n}', .015, 'toe')
        o = unit((b - a) * [1, 0, 1])
        c.cone(b, b + o * .10 + [0, .15, 0], .050, .006, f'tail{n}', .025, 'spike')
    # Two claws as big as its shell.
    c.chain([(.46, .64, .34), (.72, .74, .52), (.90, .84, .66)], [.135, .125, .115], ['frontL', 'frontL', 'frontLb'], .04, 'arm', mirror=True)
    c.ball((.74, .82, .50), (.10, .10, .10), 'frontL', .04, 'spike', mirror=True)
    palm, fwd = np.array([1.00, .86, .92]), unit(np.array([-.12, .10, 1.]))
    c.ball(palm, (.205, .285, .300), 'frontLb', .05, 'claw', turn=(-6, -7, 0), mirror=True)
    c.ball(palm + [.02, .06, -.14], (.17, .20, .19), 'frontLb', .06, 'claw', mirror=True)
    c.chain([palm + [-.01, -.09, .20], palm + [-.05, -.165, .46], palm + [-.10, -.06, .74]], [.160, .115, .018], ['frontLb'], .04, 'claw', mirror=True, squash=((1, 0, 0), .8))
    c.chain([palm + [-.01, .15, .13], palm + [-.05, .285, .42], palm + [-.10, .085, .76]], [.150, .115, .018], ['jawL'], .03, 'claw', mirror=True, squash=((1, 0, 0), .8))
    for k_, (z, y, bone, s) in enumerate(((.33, -.075, 'frontLb', 1), (.46, -.070, 'frontLb', 1.1), (.58, -.045, 'frontLb', .8), (.36, .150, 'jawL', -1.0), (.50, .175, 'jawL', -1.1), (.62, .130, 'jawL', -.8))):
        b = palm + [-.035 - .06 * (z - .3), y, z]
        c.cone(b + [0, -.03 * np.sign(s), 0], b + [0, .062 * s, .015], .046, .006, bone, .015, 'tooth', mirror=True)
    for z, y, l in ((-.10, .28, .13), (.08, .33, .15), (.26, .375, .13)):
        c.cone(palm + [.03, y - .07, z], palm + [.075, y + l, z - .04], .060, .006, 'frontLb' if z < .1 else 'jawL', .03, 'spike', mirror=True)

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = k.x, k.y, P[:, 2]
        n = noise(P, 4) * .55 + noise(P, 13) * .45
        q = np.stack([x, y, z], 1)
        # Red lacquer, darker where the sea ate it.
        col = mix(np.tile(rgb('#d23322'), (len(P), 1)), rgb('#6e0f1c'), smooth(.40, .75, n) * .60 + smooth(.3, -.7, N[:, 1]) * .45)
        col = mix(col, rgb('#ff7a3a'), smooth(.45, 1, N[:, 1] + (n - .5) * .8) * .55)
        pits = smooth(.66, .74, noise(P, 30))
        col = mix(col, rgb('#ffb070'), pits * .40)
        shell = k.on('shell', soft=.03, rough=0)
        # Grooves of the shell, drawn like brush strokes around the face.
        ink = np.zeros(len(P))
        for pts, r in (([(.05, h[1] + .23, .5), (.24, h[1] + .285, .4), (.42, h[1] + .36, .2)], .016), ([(.0, h[1] - .115, .6), (.17, h[1] - .115, .6), (.33, h[1] - .20, .5)], .012),
                       ([(.36, h[1] + .06, .45), (.45, h[1] - .06, .4), (.42, h[1] - .22, .4)], .015), ([(.46, h[1] + .12, .4), (.56, h[1] - .02, .3), (.52, h[1] - .20, .3)], .013),
                       ([(.055, h[1] + .10, .6), (.05, h[1] + .16, .6), (.075, h[1] + .20, .5)], .009)):
            p2 = np.array(pts) * [1, 1, 0]
            ink = np.maximum(ink, stroke(q * [1, 1, 0], p2, r, .008) * (z > .0))
        col = mix(col, rgb('#2e0612'), ink * shell * .9)
        # Gold on the edges, as on armour.
        ridge = k.on('brow', soft=.012, rough=0)
        col = mix(col, rgb('#3a0a16'), ridge * .75)
        col = mix(col, rgb('#ffc85a'), ridge * smooth(.60, .85, strands(P, F, .022, .3)) * .9)
        lip = k.on('lip', 'chin', soft=.012, rough=0)
        col = mix(col, rgb('#4a0c18'), lip * .7)
        s = np.linalg.norm((q - (h + [.175, .035, .125])) / [.135, .092, .11], axis=1)
        col = mix(col, rgb('#1a0410'), smooth(1.12, .85, s))
        m = c.near(P, 'mouth')
        col = mix(col, rgb('#1a0208'), smooth(.012, -.004, m) * (z > .2))
        belly = k.on('belly', soft=.02, rough=0) * smooth(.62, .52, y)
        col = mix(col, rgb('#f3c9a0'), belly * .85)
        # Joints pale, tips black.
        col = mix(col, rgb('#ffcf96'), k.on('knee', soft=.012, rough=0) * .75)
        limb = k.on('leg', 'arm', soft=.02, rough=0) * (1 - shell)
        rings = smooth(.55, .95, np.sin(np.linalg.norm(P * [1, 0, 1], axis=1) * 34))
        col = mix(col, rgb('#5a0d18'), limb * rings * .55)
        col = mix(col, rgb('#ffe3b0'), k.on('spike', soft=.015, rough=0) * .75 * smooth(-.2, .5, k.lock))
        toe = k.on('toe', soft=.01, rough=0)
        col = mix(col, rgb('#2a0d18'), toe)
        claw = k.on('claw', soft=.015, rough=0)
        tip = smooth(1.34, 1.60, z)
        col = mix(col, rgb('#24101c'), claw * tip)
        spots = smooth(.66, .72, noise(P + 6, 9)) * claw * (1 - tip)
        col = mix(col, rgb('#ffd08a'), spots * .75)
        # A wave of gold on each claw, like the crests on a sleeve.
        w = P * [1, 1, 1] - 0
        a = np.arctan2(w[:, 1] - palm[1] - .02, z - palm[2] - .02)
        r = np.hypot(w[:, 1] - palm[1] - .02, z - palm[2] - .02)
        spiral = smooth(.70, .92, np.sin(np.log(r * 9 + .5) * 7 - a)) * smooth(.215, .185, r) * (N[:, 0] * np.sign(P[:, 0]) > .15) * claw
        col = mix(col, rgb('#ffd05a'), spiral)
        col = mix(col, rgb('#fff2dc'), k.on('tooth', soft=.008, rough=0))
        col = mix(col, rgb('#fff1cf'), k.on('ball', soft=.01, rough=0))
        c.memo_tones = np.zeros(len(P)), np.clip(spiral * .25, 0, 1)
        return col

    def relief(c, P, N, F):
        return (noise(P, 26) - .5) * .010 + (noise(P, 70) - .5) * .005 - smooth(.60, .72, noise(P, 30)) * .006
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=8600, voxel=.0165, sigma=.03)
    c.eye((0.02, .10, 1), .054, .054, '#ffe04a', '#8a1a1c', origin=(.225, 1.475, .355), slit=.75, roll=8, bulge=.16, bone='earL', only=('ball',))
    twin = c.parts[-1]
    twin['skin'] = np.zeros_like(twin['skin']); twin['skin'][:, c.bones.index('earR')] = 1
    # What looks out of the shell.
    for s in (1, -1):
        o = h + [.175 * s, .030, .070]
        c.blob(o, (.066, .042, .040), rgb('#ff9a2a'), 'head', 8, 12, glow=1., turn=roll(14 * s))
        c.blob(o + [0, 0, .022], (.026, .030, .024), rgb('#fff6c0'), 'head', 6, 9, glow=1.)
    m = h + [0, -.225, .115]
    for up, n, s in ((1, 10, 1.), (-1, 9, .9)):
        for i in range(n):
            a = (i / (n - 1) - .5) * 2.3
            d = np.array([np.sin(a) * .235, 0, np.cos(a) * .115])
            b = m + d + [0, up * .078 - .02 * abs(np.sin(a)) , 0]
            big = 1.75 if i in (2, n - 3) else 1.
            e = b + [0, -up * .056 * s * big, .010]
            c.pipe([b, (b + e) / 2 + [0, 0, .008], e], [.022, .018, .002], rgb('#ffe9c0'), 'head', 5, 4, rough=.25)
    # The crest of a general: two horns of gold, the butterfly of the Taira between them.
    seat = np.array([0, 1.375, .235])
    for s in (1, -1):
        p = curve([seat + [.05 * s, .0, .02], seat + [.23 * s, .11, .03], seat + [.40 * s, .34, .0], seat + [.44 * s, .66, -.06]], 13)
        t = np.linspace(0, 1, 13)
        w = .072 * (1 + .55 * np.sin(np.pi * np.clip(t * 1.1, 0, 1))) * (1 - t ** 4) + .003
        d = unit(np.gradient(p, axis=0))
        o = np.array([0, 0, 1.])
        u = unit(np.cross(d, o))
        V, T = grid(np.array([[p[i] - u[i] * w[i], p[i] + o * .020, p[i] + u[i] * w[i], p[i] - o * .020] for i in range(13)]), True)
        E = np.concatenate([V, [p[0], p[-1]]])
        T = np.concatenate([T, [[len(V), (j + 1) % 4, j] for j in range(4)], [[len(V) + 1, len(V) - 4 + j, len(V) - 4 + (j + 1) % 4] for j in range(4)]])
        col = np.tile([rgb('#a86a14'), rgb('#ffcf5a'), rgb('#fff0b0'), rgb('#ffcf5a')], (13, 1))
        c.plain(E, T, np.concatenate([col, [rgb(GOLD_), rgb(GOLD_)]]), 'head', rough=.22, metal=.85)
    lathe(c, seat + [0, .04, .055], (0, .12, 1), [(0, .035), (.080, .030), (.098, .012), (.110, .012), (.110, -.03), (0, -.03)], np.array([rgb(RED_), rgb(RED_), rgb(GOLD_), rgb(GOLD_), rgb('#7a4a10'), rgb('#7a4a10')]), 'head', 20, rough=.28, metal=.5)
    f = seat + [0, .046, .096]
    for s in (1, -1):
        for (x, y, rx, ry, r) in ((.040, .022, .036, .022, 34), (.034, -.026, .026, .018, -28)):
            c.blob(f + [x * s, y, 0], (rx, ry, .010), rgb('#ffe08a'), 'head', 5, 9, rough=.25, metal=.8, turn=roll(r * s))
    c.blob(f, (.010, .040, .013), rgb('#fff0b8'), 'head', 6, 7, rough=.25, metal=.8)
    # The neck plates of the helmet, now on its back: three rows laced with white and blue.
    off = ('leg', 'knee', 'spike', 'claw', 'arm', 'stalk', 'ball', 'brow')
    for row in range(3):
        high = 4
        y0, half = 1.17 - row * .150, 1.02 + .06 * row
        cols = 22
        a = np.pi + np.linspace(-half, half, cols)
        d = np.stack([np.sin(a), a * 0, np.cos(a)], 1)
        sheet = []
        for j, t in enumerate(np.linspace(0, 1, high)):
            q = c.on_body(np.tile([0, y0 - .165 * t, -.05], (cols, 1)), d, 0, 1.5, off)
            sheet.append(q + d * (.022 + .050 * t) + [0, .012 * np.cos(j * 9), 0])
        A = np.array(sheet)
        B = A[::-1] - d[None] * .026
        V, T = grid(np.concatenate([A, B, A[:1]]))
        front = np.tile(rgb('#22365f') if row % 2 == 0 else rgb('#8e1c2a'), (1, cols, 1))
        tone = np.concatenate([np.repeat(front, high, 0), np.tile(rgb('#101a30'), (high, cols, 1)), np.tile(rgb(GOLD_), (1, cols, 1))])
        tone[0] = tone[high - 1] = rgb(GOLD_)
        c.plain(V, T, tone.reshape(-1, 3), 'head', rough=.38, metal=.2)
    # Swords of the ones who tried, and the flag of the Taira, still red.
    def sword(at, d, long, color):
        d = unit(np.array(d, float))
        s = unit(np.cross(d, [0, 0, 1.]))
        blade(c, [at, at + d * long * .55, at + d * long * .62], np.cross(d, s), .024, .008, '#8f9aa3', '#dfe8ee', 'head', tip=30, rust='#8a4a28')
        g = at + d * long * .62
        lathe(c, g, d, [(0, -.012), (.062, -.012), (.062, .012), (0, .012)], rgb(GOLD_), 'head', 12, rough=.35, metal=.7)
        cord(c, [g, g + d * .30], .021, color, 'head', 5, 16, '#f0e8d0', 8, 2)
        c.blob(g + d * .31, .026, rgb(GOLD_), 'head', 6, 8, rough=.35, metal=.7)
    b = c.on_body(np.array([[0, .84, -.05]]), unit(np.array([[.45, .85, -.35]])), -.05, 1.5, ('spike', 'leg', 'arm', 'claw', 'stalk'))[0]
    sword(b, (.42, .88, -.40), .66, '#2b3f7a')
    b = c.on_body(np.array([[0, .84, -.05]]), unit(np.array([[-.62, .72, -.25]])), -.05, 1.5, ('spike', 'leg', 'arm', 'claw', 'stalk'))[0]
    sword(b, (-.66, .72, -.16), .56, '#7a2430')
    b = c.on_body(np.array([[0, .84, -.05]]), unit(np.array([[-.22, .9, -.52]])), -.05, 1.5, ('spike', 'leg', 'arm', 'claw', 'stalk'))[0]
    top = b + [-.08, .98, -.16]
    c.pipe([b, (b + top) / 2, top], [.024, .022, .016], rgb('#2a1a16'), 'head', 8, 6, rough=.4)
    c.blob(top, .034, rgb(GOLD_), 'head', 6, 9, rough=.3, metal=.8)
    side = unit(np.array([.88, 0, -.48]))
    c.pipe([top + [0, -.06, 0], top + [0, -.055, 0] + side * .34], .013, rgb('#2a1a16'), 'head', 6, rough=.4)
    rows = []
    for t in np.linspace(0, 1, 11):
        rows.append([top + [0, -.065, 0] + side * (.335 * v * (1 - (.10 * np.sin(t * 17) + .16) * smooth(.6, 1, t) * (v > .7))) + (b - top) * .70 * t * (1 - .12 * v * (t > .95)) + np.cross(side, [0, 1, 0]) * .035 * np.sin(v * 5 + t * 4) * t for v in np.linspace(0, 1, 7)])
    A, TA = grid(np.array(rows))
    B, TB = grid(np.array(rows) - np.cross(side, [0, 1, 0]) * .008)
    o = np.cross(side, [0, 1, 0])
    uv = np.stack(np.meshgrid(np.linspace(0, 1, 11), np.linspace(0, 1, 7), indexing='ij'), 2).reshape(-1, 2)
    col = mix(np.tile(rgb('#c8202c'), (77, 1)), rgb('#5a0c18'), smooth(.55, 1, uv[:, 0]))
    c.plain(np.concatenate([A, B]), np.concatenate([facing(A, TA, lambda m: m * 0 + o), facing(B, TB, lambda m: m * 0 - o) + 77]), np.concatenate([col, col]), 'head', rough=.9)
    for s in (1, -1):
        lathe(c, np.array(rows)[4, 3] + o * (.004 if s > 0 else -.010) * 1., o * s, [(0, .016), (.085, .012), (.092, 0), (0, 0)], rgb('#ffdc80'), 'head', 18, rough=.5)
    for d, r in (((.75, .55, .05), .055), ((.62, .72, .10), .040), ((-.80, .45, .10), .050), ((-.35, .9, -.1), .036), ((.15, .95, -.35), .045)):
        q = c.on_body(np.array([[0, .84, 0.]]), unit(np.array([d])), -.004, 1.5, ('spike', 'leg', 'arm', 'claw', 'stalk'))[0]
        limpet(c, q, d, r, 'head')
    for i, (dx, l) in enumerate(((.60, .40), (-.55, .46), (-.66, .30))):
        q = c.on_body(np.array([[0, .92, 0.]]), unit(np.array([[dx, .12, .55]])), .004, 1.5, ('spike', 'leg', 'arm', 'claw', 'stalk'))[0]
        weed(c, q, 'head', l, .045, seed=i * 2, out_=(dx, 0, .6))
    # A sacred rope on each claw.
    for s in (1, -1):
        a = np.linspace(0, 2 * np.pi, 25)
        q = palm + np.array([.0, .03, -.23])
        ring = (q + np.stack([np.cos(a) * .185, np.sin(a) * .225, a * 0 + .02 * np.cos(a)], 1)) * [s, 1, 1]
        cord(c, ring, .034, '#ead7a0', 'frontLb' if s > 0 else 'frontRb', 12, 40, '#8a6428', 7)
    c.save(out, rough=.34, fuzz=.08)


ALL = dict(heike=heike)
if __name__ == '__main__':
    run(ALL, __name__)

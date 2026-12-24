"""
Three more common monsters for the dungeons to come, one for each place: the porcupine fish that swells (drowned gate), the maid of the well who counts
her plates (field of bones), the drum that beats itself (thunder peak).

    python scripts/creatures/minions.py out/ [name ...] [fast]        then        node scripts/creatures/pack.mjs out/*.glb
"""
from dread import *
from lords import cloth_relief
from pit import band, fang, open_hand
from tide import limpet, weed

GOLD_ = '#e0a83a'


# --- porcupine fish ---------------------------------------------------------------------------------------------------

def fugu(out):
    """The taster of the drowned palace. He is good to eat, if you know where to cut; he knows where to cut you."""
    c = Beast('deep-fugu', 'wisp', 1.0)
    m = np.array([0, .74, 0])
    h = c.head = m + [0, .03, .06]
    c.skeleton(root=(0, 0, 0), body=m, head=m, eyes=h, tail=m + [0, .02, -.36], tip=m + [0, .03, -.52], end=m + [0, .03, -.64], wingL=m + [.40, -.04, .06], wingLb=m + [.54, -.05, .02])
    joint(c, 'jaw', 'head', m + [0, -.13, .30])
    c.ball(m, (.455, .420, .445), 'body', .05, 'body')
    c.ball(m + [0, -.12, .06], (.415, .340, .400), 'body', .08, 'belly')
    c.ball(m + [0, .06, .24], (.330, .270, .230), 'head', .08, 'body')
    # Two cheeks, a brow, and a mouth that pouts.
    c.ball(m + [.215, -.055, .315], (.105, .090, .085), 'head', .05, 'body', mirror=True)
    c.chain([m + [.075, .155, .420], m + [.180, .225, .375], m + [.320, .285, .235]], [.034, .054, .026], ['head'], .022, 'brow', mirror=True)
    c.chain([m + [0, -.040, .440], m + [.075, -.055, .425], m + [.120, -.105, .385]], [.044, .042, .034], ['head'], .02, 'lip', mirror=True)
    c.chain([m + [0, -.190, .415], m + [.075, -.180, .400], m + [.120, -.125, .380]], [.042, .040, .032], ['jaw'], .02, 'lip', mirror=True)
    c.ball(m + [0, -.115, .430], (.088, .052, .110), 'head', .015, 'mouth', op=CUT)
    c.chain([m + [0, .02, -.34], m + [0, .03, -.52], m + [0, .03, -.60]], [.150, .078, .070], ['body', 'tail', 'tip'], .08, 'body')
    fin = ((1, 0, 0), .20)
    for y, l, r in ((.16, .22, .060), (.03, .26, .070), (-.10, .22, .060)):
        c.cone(m + [0, .03 + y * .3, -.60], m + [0, .03 + y * 1.35, -.60 - l], r, .036, ('tip', 'end'), .035, 'fin', squash=fin)
    c.cone(m + [0, .33, -.24], m + [0, .60, -.46], .100, .030, 'body', .04, 'fin', squash=fin)
    c.cone(m + [0, -.28, -.28], m + [0, -.44, -.44], .075, .022, 'body', .04, 'fin', squash=fin)
    for i, (y, z) in enumerate(((.10, -.10), (.0, -.15), (-.11, -.12))):
        c.cone(m + [.42, -.03 + y * .4, .05], m + [.70, -.05 + y * 1.5, .02 + z], .068, .030, ('wingL', 'wingLb'), .035, 'fin', squash=(unit(np.array([.25, .1, 1.])), .24), mirror=True)

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = P.T
        q = P - m
        n = noise(P, 6) * .55 + noise(P, 18) * .45
        up = q[:, 1] + (noise(P, 4) - .5) * .10
        col = mix(np.tile(rgb('#f0a52e'), (len(P), 1)), rgb('#1f8f8c'), smooth(.02, .20, up))
        col = mix(col, rgb('#0f4a66'), smooth(.20, .42, up) * .9)
        # White as rice below, with a rosy light.
        col = mix(col, rgb('#fbf3e2'), smooth(.02, -.09, up))
        col = mix(col, rgb('#f7c9b0'), smooth(-.06, -.30, up) * smooth(.45, .75, n) * .5)
        # Rings around dark spots, like the eyes of somebody else.
        rng = np.random.default_rng(3)
        for i in range(44):
            a, e = rng.uniform(0, 2 * np.pi), rng.uniform(.05, 1.35)
            o = m + np.array([np.cos(e) * np.sin(a) * .455, np.sin(e) * .42, np.cos(e) * np.cos(a) * .445])
            if o[2] - m[2] > .24:
                continue
            d = np.linalg.norm(P - o, axis=1) + (n - .5) * .03
            r = rng.uniform(.022, .060)
            col = mix(col, rgb('#ffe08a'), smooth(r * 1.75, r * 1.5, d) * .75)
            col = mix(col, rgb('#0a2238'), smooth(r * 1.15, r * .9, d))
        fins = k.on('fin', soft=.02, rough=.05)
        ray = strands(P, F, .022, .4)
        col = mix(col, mix(np.tile(rgb('#ff9a2e'), (len(P), 1)), rgb('#c8311f'), smooth(.35, .7, ray)), fins)
        lip = k.on('lip', soft=.012, rough=.03) * (z > m[2] + .3)
        col = mix(col, rgb('#ef7f63'), lip)
        col = mix(col, rgb('#ffc0a0'), lip * smooth(.2, .9, N[:, 1]) * .6)
        col = mix(col, rgb('#0d3a52'), k.on('brow', soft=.02, rough=.1) * .8)
        cheek = np.linalg.norm((np.stack([k.x, y, z], 1) - (m + [.24, -.05, .37])) / [.085, .060, .10], axis=1)
        col = mix(col, rgb('#ff8a78'), smooth(1.2, .4, cheek) * .7)
        col = mix(col, rgb('#4a0a1c'), smooth(.010, -.004, c.near(P, 'mouth')) * (z > m[2] + .25))
        c.memo_tones = np.zeros(len(P)), np.zeros(len(P))
        return col

    def relief(c, P, N, F):
        return (noise(P, 40) - .5) * .008 + (noise(P, 100) - .5) * .003 + smooth(.02, 0, c.near(P, 'fin')) * (strands(P, F, .022, .4) - .5) * .02
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=5200, sigma=.03)
    c.eye((.52, .27, .84), .100, .092, '#ffd23a', '#0f4a66', origin=m + [0, .02, .03], slit=.15, roll=14, bulge=.38, only=('body',))
    # Two teeth like a rabbit's, and spines everywhere else.
    for s in (1, -1):
        for (y, l, w_, bone) in ((-.070, .056, .030, 'head'), (-.166, -.044, .026, 'jaw')):
            b = m + np.array([.031 * s, y, .436])
            V = np.array([b + [dx * w_, -t_ * l, .014 * (1 - abs(dx)) + dz] for dz in (0, -.022) for t_ in (0, .55, 1.) for dx in (-1, -.5, .5, 1)])
            V[8:12, 0] = b[0] + (V[8:12, 0] - b[0]) * .82
            V[20:24, 0] = b[0] + (V[20:24, 0] - b[0]) * .82
            T = [[r * 4 + q, r * 4 + q + 1, r * 4 + q + 5] for r in range(2) for q in range(3)] + [[r * 4 + q, r * 4 + q + 5, r * 4 + q + 4] for r in range(2) for q in range(3)]
            T = np.array(T + [[x_ + 12 for x_ in t_] for t_ in T] + [[8 + q, 9 + q, 21 + q] for q in range(3)] + [[8 + q, 21 + q, 20 + q] for q in range(3)] + [[0, 4, 12], [4, 16, 12], [4, 8, 16], [8, 20, 16], [3, 7, 15], [7, 19, 15], [7, 11, 19], [11, 23, 19]])
            c.plain(V, outward(V, T, V.mean(0)), rgb('#fff6e0'), bone, rough=.2)
    g = (1 + 5 ** .5) / 2
    count = 0
    for i in range(96):
        y = 1 - 2 * (i + .5) / 96
        a = 2 * np.pi * i / g
        d = np.array([np.sqrt(1 - y * y) * np.sin(a), y, np.sqrt(1 - y * y) * np.cos(a)])
        if d[2] > .52 or (d[2] < -.86) or (abs(d[0]) > .86 and abs(d[1]) < .3) or (abs(d[0]) < .16 and d[1] > .3 and d[2] < 0):
            continue
        b = c.on_body((m + d * .05)[None], d[None], -.012, 1.2, ('fin',))[0]
        lean = unit(d + np.array([0, 0, -.35]))
        l = .125 + .045 * ((i * 7) % 5) / 4
        V, T = tube(np.array([b, b + lean * l * .5, b + lean * l]), np.array([.022, .013, .001]), 5)
        t = np.clip((V - b) @ lean / l, 0, 1)
        c.plain(V, outward(V, T, b + lean * l * .4), mix(np.tile(rgb('#fff3d2'), (len(V), 1)), rgb('#b4382a'), smooth(.45, .95, t)), 'body', rough=.35)
        count += 1
    # A little rope of the kitchen tied around the head, and the paper that says who he is for.
    a = np.linspace(-.05, np.pi + .05, 22)
    p = m + np.stack([np.cos(a) * .40, .16 + np.sin(a) * .235, .12 + np.sin(a) * .015], 1)
    p = c.on_body(np.tile(m, (len(p), 1)), unit(p - m), .012, 1.2, ('fin', 'brow'))
    cord(c, p, .026, '#e8d29a', 'head', 10, 44, '#8a6430', 7)
    shide(c, p[4] + [.02, .0, .03], 'head', .17, .055, (.7, 0, .6))
    shide(c, p[-5] + [-.02, .0, .03], 'head', .17, .055, (-.7, 0, .6))
    weed(c, m + [-.24, -.30, -.12], 'body', .26, .030, seed=6, out_=(-.5, 0, -.3))
    c.save(out, rough=.30, fuzz=.05)


# --- the maid of the well ---------------------------------------------------------------------------------------------

def well(out):
    """Okiku counts the plates: one, two... at nine she screams, because the tenth was never there."""
    c = Beast('bone-well', 'sitter', 1.10)
    h = c.head = np.array([0, 1.42, .10])
    c.skeleton(root=(0, 0, 0), body=(0, .62, 0), head=(0, 1.22, .03), eyes=h, tail=(0, 1.40, -.10), tip=(0, 1.10, -.20), end=(0, .84, -.24), frontL=(.18, 1.09, .02), frontLb=(.36, .92, .16))
    # The well: rings of old stones, no two alike.
    rng = np.random.default_rng(11)
    for r in range(4):
        n = 9
        y = .085 + r * .150
        R = .455 - .020 * r + (.035 if r == 3 else 0)
        for i in range(n):
            a = (i + .5 * (r % 2) + rng.uniform(-.06, .06)) / n * 2 * np.pi
            w = np.pi * R / n * .92
            c.ball((np.sin(a) * R, y + rng.uniform(-.008, .008), np.cos(a) * R), (w * rng.uniform(.92, 1.04), .074 * rng.uniform(.9, 1.06), .098 * rng.uniform(.9, 1.1)), 'root', .012, 'stone', turn=(rng.uniform(-6, 6), np.degrees(a), rng.uniform(-6, 6)))
    c.gon((0, .285, 0), .420, .280, .405, 18, 'root', .01, 'stone')
    c.gon((0, .72, 0), .335, .24, .350, 18, 'root', .012, 'dark', op=CUT)
    # Out of it, from the waist up.
    c.cone((0, .45, .0), (0, .80, .0), .215, .150, ('root', 'body'), .05, 'robe')
    c.cone((0, .78, .0), (0, 1.06, .0), .150, .168, 'body', .05, 'robe')
    c.chain([(0, 1.09, .0), (.15, 1.09, .0), (.20, 1.06, .02)], [.085, .078, .070], ['body', 'body', 'frontL'], .04, 'robe', mirror=True)
    c.chain([(.18, 1.08, .02), (.33, .95, .13), (.38, .94, .27)], [.078, .078, .080], ['frontL', 'frontL', 'frontLb'], .045, 'robe', mirror=True)
    c.chain([(.35, .93, .14), (.40, .83, .17), (.42, .755, .17)], [.070, .062, .026], ['frontL', 'frontLb', 'frontLb'], .05, 'robe', squash=(unit(np.array([.9, 0, -.45])), .40), mirror=True)
    c.chain([(.37, .92, .25), (.41, .82, .30), (.42, .76, .30)], [.062, .048, .014], ['frontLb'], .045, 'robe', squash=(unit(np.array([.9, 0, -.45])), .40), mirror=True)
    c.ball((.385, .940, .345), (.056, .056, .045), 'frontLb', .012, 'cuff', op=CUT, mirror=True)
    c.chain([(.37, .94, .24), (.40, .955, .42)], [.036, .028], ['frontLb'], .012, 'skin', mirror=True)
    # One hand carries the plates that are left, the other throws.
    open_hand(OneSide(c), (.405, .955, .42), (.05, .10, 1), (-.9, .2, 0), 'frontLb', 1.05, 'skin', claws='#5a2a48')
    open_hand(OneSide(c), (-.405, .955, .42), (-.10, .55, .8), (.8, .3, 0), 'frontRb', 1.05, 'skin', claws='#5a2a48')
    c.cone((0, 1.10, .0), h - [0, .12, .03], .052, .050, ('body', 'head'), .04, 'skin')
    c.ball(h + [0, .015, .0], (.165, .185, .165), 'head', .05, 'skin')
    c.ball(h + [0, -.095, .045], (.108, .100, .100), 'head', .05, 'skin')
    c.cone(h + [0, .02, .155], h + [0, -.035, .175], .016, .018, 'head', .02, 'skin')
    c.ball(h + [0, -.108, .145], (.036, .046, .050), 'head', .012, 'mouth', op=CUT)
    c.ball(h + [.066, .012, .165], (.046, .036, .040), 'head', .02, 'socket', op=CUT, mirror=True)
    # Hair down to the stones, one side over the face.
    c.ball(h + [0, .065, -.030], (.185, .165, .180), 'head', .02, 'hair')
    for i, (a, l, w, off) in enumerate(((-.30, .52, .044, .02), (-.52, .60, .050, .02), (-.80, .64, .054, .01), (-1.15, .72, .058, 0), (-1.55, .78, .060, 0), (.86, .62, .046, 0), (1.12, .70, .056, 0), (1.5, .78, .060, 0), (1.95, .80, .062, 0), (-2.0, .80, .062, 0))):
        d = np.array([np.sin(a), 0, np.cos(a)])
        s = h + d * [.150, 0, .150] + [0, .085, -.02]
        q = s + d * .050 + [0, -l * .34, .0]
        e = q + d * -.02 + [0, -l * .33, .015]
        z = e + d * -.035 + [.02 * np.sin(i * 2.1), -l * .33, -.01]
        c.chain([s, q, e, z], [w * .9, w, w * .75, .006], ['head', 'head', 'body', 'body'], .018, 'hair', squash=(d, .55))
    for x in (-.11, 0, .11):
        c.chain([h + [x, .06, -.13], h + [x * 1.2, -.22, -.24], h + [x * 1.1, -.52, -.28], h + [x * .8, -.74, -.24]], [.085, .080, .062, .008], ['tail', 'tail', 'tip', 'end'], .035, 'hair')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = P.T
        n = noise(P, 6) * .6 + noise(P, 17) * .4
        tone = noise(np.stack([np.round(np.arctan2(x, z) * 9 / (2 * np.pi) + .5 * (np.round((y - .085) / .15) % 2)) * 3.1, np.round((y - .085) / .15) * 5.3, x * 0], 1), 1.)
        col = mix(np.tile(rgb('#8f9099'), (len(P), 1)), rgb('#5a5a6c'), smooth(.35, .75, n) * .7)
        col = col * (.95 + .5 * tone)[:, None]
        col = mix(col, rgb('#c9c6bd'), smooth(.4, .95, N[:, 1]) * smooth(.4, .7, n) * .5)
        moss = smooth(.58, .74, noise(P + 7, 7) + .18 * N[:, 1] + .10 * (y < .2))
        col = mix(col, mix(np.tile(rgb('#4f7a34'), (len(P), 1)), rgb('#9ab547'), smooth(.4, .8, noise(P, 30))), moss * .9)
        col = mix(col, rgb('#0b0a18'), smooth(.02, -.01, c.near(P, 'dark') if 'dark' in c.tags else np.ones(len(P))) * smooth(.42, .36, np.hypot(x, z)) * smooth(.66, .52, y))
        robe = smooth(.006, -.004, k.near('robe') - np.minimum(np.minimum(k.near('skin'), k.near('hair')), k.near('stone')) * .9)
        cloth = mix(np.tile(rgb('#eef0f4'), (len(P), 1)), rgb('#a9b2d0'), smooth(.4, .75, n) * .5)
        cloth = mix(cloth, rgb('#5f6aa8'), smooth(.95, .50, y + (n - .5) * .3) * .75)
        cloth = cloth * (1 + cloth_relief(P * [1, .4, 1])[:, None] * 6)
        front = (N[:, 2] > .1) * (np.abs(x) < .2)
        for s_ in (1, -1):
            d = np.abs(x * s_ - (y - .84) * .42)
            cloth = mix(cloth, rgb('#8fa0e0'), smooth(.030, .025, d) * front * (y > .84) * .9)
        belt = smooth(.050, .044, np.abs(y - .80)) * (np.hypot(x, z) < .26)
        cloth = mix(cloth, rgb('#7a2a4a'), belt)
        cloth = mix(cloth, rgb('#f0c070'), belt * smooth(.009, .004, np.abs(np.abs(y - .80) - .030)))
        col = mix(col, cloth, robe)
        skin = smooth(.008, -.004, np.minimum(k.near('skin'), k.near('socket')) - np.minimum(k.near('robe'), k.near('hair')) * .8) * (y > .7)
        flesh = mix(np.tile(rgb('#dfe6ee'), (len(P), 1)), rgb('#a5b2cf'), smooth(.45, .8, n) * .45)
        u = np.stack([np.abs(x), y, z], 1)
        flesh = mix(flesh, rgb('#4a3f78'), smooth(1.3, .5, np.linalg.norm((u - (h + [.066, .010, .150])) / [.060, .046, .08], axis=1)) * .9)
        flesh = mix(flesh, rgb('#8a2f58'), smooth(.030, .008, c.near(P, 'mouth')) * .7)
        flesh = mix(flesh, rgb('#14061a'), smooth(.006, -.004, c.near(P, 'mouth')))
        flesh = mix(flesh, rgb('#6a4a90'), cracks(P, 10, .03, 1.) * .45)
        col = mix(col, flesh, skin)
        hair = smooth(.005, -.003, k.near('hair') - np.minimum(np.minimum(k.near('skin'), k.near('robe')), k.near('stone')) + (k.hair - .5) * .006)
        wet = strands(P, np.tile(DOWN, (len(P), 1)), .014, .35)
        col = mix(col, mix(np.tile(rgb('#0d0c1a'), (len(P), 1)), rgb('#4a4f86'), smooth(.58, .88, wet)), hair)
        c.memo_tones = np.zeros(len(P)), np.clip(smooth(.38, .30, np.hypot(x, z)) * (y < .55) * .0, 0, 1)
        return col

    def relief(c, P, N, F):
        hair = smooth(.02, 0, c.near(P, 'hair'))
        robe = smooth(.015, 0, c.near(P, 'robe')) * (1 - hair)
        stone = smooth(.02, 0, c.near(P, 'stone')) * (1 - hair) * (1 - robe)
        return hair * (strands(P, np.tile(DOWN, (len(P), 1)), .018, .35) - .5) * .018 + robe * cloth_relief(P * [1, .4, 1]) + stone * ((noise(P, 22) - .5) * .018 + (noise(P, 60) - .5) * .008)
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=8600, sigma=.022, voxel=.0125)
    # One eye looks out; the other is behind the hair, and it is better not to ask.
    o = h + [.066, .010, .140]
    c.blob(o, (.024, .021, .014), rgb('#b9a4ff'), 'head', 7, 10, glow=1.)
    c.blob(o + [0, 0, .010], (.010, .009, .007), rgb('#ffffff'), 'head', 5, 7, glow=1.)
    # Cold light from the bottom.
    a = np.linspace(0, 2 * np.pi, 25)[:-1]
    ring = lambda r, y: np.stack([np.sin(a) * r, a * 0 + y, np.cos(a) * r], 1)
    V, T = grid(np.array([ring(.335, .50), ring(.24, .515), ring(.01, .505)]), True)
    c.plain(V, facing(V, T, lambda m_: m_ * 0 + [0, 1., 0]), np.repeat([rgb('#3a2fa0'), rgb('#6a7cff'), rgb('#bfe0ff')], 24, 0), 'root', rough=.15, glow=.75)
    # The beam with its wheel, broken on one side, and the bucket.
    wood = lambda V: mix(np.tile(rgb('#7a5236'), (len(V), 1)), rgb('#3a241c'), smooth(.4, .7, noise(V, 14)))
    def beam(a_, b_, w, up=(0, 0, 1), bone='root'):
        a_, b_ = np.array(a_, float), np.array(b_, float)
        d = unit(b_ - a_); s = unit(np.cross(d, up)); u = np.cross(s, d)
        rows = []
        for t in np.linspace(0, 1, 6):
            q = a_ + (b_ - a_) * t
            j = w * (1 + .10 * np.sin(t * 11 + a_[0] * 9))
            rows.append([q + s * j + u * j, q - s * j + u * j, q - s * j - u * j, q + s * j - u * j])
        rows = [[rows[0][0] * .25 + rows[0][1] * .25 + rows[0][2] * .25 + rows[0][3] * .25] * 4, *rows, [sum(rows[-1]) / 4] * 4]
        V, T = grid(np.array(rows), True)
        T = facing(V, T, lambda m_: m_ - (a_ + np.clip((m_ - a_) @ d, 0, np.linalg.norm(b_ - a_))[:, None] * d))
        c.plain(V, T, wood(V), bone, rough=.85)
    beam((-.47, .45, -.12), (-.50, 1.78, -.16), .038)
    beam((.47, .45, -.12), (.49, 1.30, -.16), .038)
    beam((.485, 1.24, -.155), (.53, 1.42, -.17), .026)
    beam((-.62, 1.74, -.16), (.18, 1.86, -.16), .034)
    beam((-.49, 1.50, -.155), (-.28, 1.76, -.16), .022)
    for i in range(3):
        o = np.array([-.54 + i * .24, 1.80 + i * .036, -.16])
        shide(c, o + [.02, -.045, .042], 'root', .17, .05)
    cord(c, [(-.50, .74, -.115), (-.53, .80, -.10), (-.47, .86, -.10), (-.53, .90, -.13)], .016, '#d8c48c', 'root', 4, 18, '#6b5434', 6)
    lathe(c, (-.10, 1.72, -.16), (0, 0, 1), [(0, -.022), (.070, -.022), (.052, 0), (.070, .022), (0, .022)], rgb('#4a4d58'), 'root', 14, rough=.4, metal=.6)
    c.pipe([(-.165, 1.71, -.16), (-.170, 1.50, -.155), (-.168, 1.32, -.150)], .010, rgb('#c9b078'), 'root', 5, 6, rough=.9)
    prof = [(0, -.075), (.066, -.075), (.080, .055), (.070, .055), (.058, -.05), (0, -.05)]
    lathe(c, (-.168, 1.20, -.15), (0, 1, 0), prof, np.where(np.arange(12) % 2 == 0, .8, 1.)[None, :, None] * np.array([.7, .8, 1.1, .7, .3, .3])[:, None, None] * rgb('#9a6a3c'), 'root', 12, rough=.8)
    # Nine plates of blue porcelain.
    dish = lambda at, up, r, bone: lathe(c, at, up, [(0, -.006), (r * .55, -.010), (r, .020), (r * .96, .027), (r * .5, .004), (0, .002)], np.array([rgb('#dfe8f8'), rgb('#dfe8f8'), rgb('#3f5fc8'), rgb('#f6f8ff'), rgb('#6f8fe8'), rgb('#f6f8ff')]), bone, 16, rough=.12, glow=.10)
    top = np.array([.395, .985, .53])
    for i in range(7):
        j = np.array([.010 * np.sin(i * 2.4), 0, .010 * np.cos(i * 1.7)])
        dish(top + j + [0, .026 * i, 0], (.06 * np.sin(i * 1.9), 1, .05 * np.cos(i * 2.3)), .115, 'frontLb')
    dish(np.array([-.425, 1.105, .535]), (-.15, .25, 1), .115, 'frontRb')
    # Red spider lilies grow where she fell.
    for ang, r, s_ in ((.55, .50, 1.), (-2.5, .50, .9)):
        b = np.array([np.sin(ang) * r, .02, np.cos(ang) * r])
        t_ = b + np.array([np.sin(ang) * .07, .30 * s_, np.cos(ang) * .07])
        c.pipe([b, (b + t_) / 2 + [.01, 0, 0], t_], [.009, .008, .007], rgb('#5f8a3a'), 'root', 5, 6, rough=.8)
        for i in range(7):
            d = np.array([np.sin(i * .898), .25, np.cos(i * .898)])
            c.pipe([t_, t_ + d * .055 + [0, .02, 0], t_ + d * .085 + [0, .055, 0]], [.010, .008, .001], rgb('#e8283a'), 'root', 4, 5, rough=.6, glow=.15)
    c.save(out, rough=.70, fuzz=.05)


# --- the drum that beats itself ---------------------------------------------------------------------------------------

def drum(out):
    """One of the drums of the god of thunder. It fell from the ring, and since then it has been keeping its own time."""
    c = Beast('peak-drum', 'sitter', 1.08)
    m = np.array([0, .84, 0])
    c.head = m + [0, 0, .30]
    c.skeleton(root=(0, 0, 0), body=(0, .50, 0), head=(0, .84, 0), eyes=m + [0, .08, .30], backL=(.21, .46, 0), backLb=(.27, .24, .05), frontL=(.45, .92, .0), frontLb=(.64, .74, .06))
    joint(c, 'jaw', 'head', m + [0, -.10, .02])
    # Legs of an oni, thick and short; arms that come out of the wood.
    c.ball((0, .46, -.01), (.25, .13, .20), 'body', .06, 'flesh')
    c.chain([(.20, .45, 0), (.265, .27, .05), (.265, .13, .01)], [.145, .118, .095], ['backL', 'backLb', 'backLb'], .05, 'flesh', mirror=True)
    c.ball((.275, .075, .08), (.118, .075, .165), 'backLb', .05, 'flesh', turn=(0, 12, 0), mirror=True)
    for dx in (-.055, .012, .076):
        c.ball((.285 + dx, .055, .225 - abs(dx) * .3), (.037, .042, .048), 'backLb', .02, 'flesh', mirror=True)
    c.chain([(.38, .93, 0), (.52, .90, .02), (.63, .76, .06)], [.110, .115, .088], ['frontL', 'frontL', 'frontLb'], .05, 'flesh', mirror=True)
    c.cone((.63, .76, .06), (.665, .78, .30), .098, .074, 'frontLb', .04, 'flesh', mirror=True)
    hold, along = np.array([.665, .80, .385]), unit(np.array([-.42, .75, .50]))
    joint(c, 'gripL', 'frontLb', hold)
    fist(c, hold, along, [.8, .25, -.3], 'gripL', 1.20, 'flesh', mirror=True)
    # The body: a barrel that lies on its side.
    for r_, z_ in ((.428, .275), (.452, .19), (.470, .09)):
        c.gon(m, r_, z_, r_, 28, 'head', .02, 'wood', turn=(90, 0, 0))
    c.ball(m, (.455, .455, .335), 'head', .01, 'wood')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = P.T
        q = P - m
        r, a = np.hypot(q[:, 0], q[:, 1]), np.arctan2(q[:, 0], q[:, 1])
        n = noise(P, 7) * .55 + noise(P, 19) * .45
        grain = strands(P, np.tile([0, 0, 1.], (len(P), 1)), .016, .5)
        wood = mix(np.tile(rgb('#a81f2a'), (len(P), 1)), rgb('#5a0f1c'), smooth(.60, .30, grain) * .6)
        wood = mix(wood, rgb('#e2503a'), smooth(.62, .85, grain) * .35 + smooth(.4, .95, N[:, 1]) * .18)
        # A golden cloud with its lightning, painted all around.
        t = a * 3 / np.pi
        w_ = np.abs(z - .035 * np.sin(t * 6.28) - .02 * np.sin(t * 17))
        cloud = smooth(.115, .105, w_) * (r > .40)
        wood = mix(wood, rgb('#1c2450'), cloud)
        wood = mix(wood, rgb('#f2c14a'), smooth(.012, .007, np.abs(w_ - .108)) * (r > .40))
        zig_ = np.abs(z - .045 * (2 * np.abs((a * 9 / np.pi) % 1 - .5) * 2 - 1) * np.sign(np.sin(a * 4.5)))
        wood = mix(wood, rgb('#8fe0ff'), smooth(.016, .008, zig_) * cloud)
        flesh = mix(np.tile(rgb('#3f63c4'), (len(P), 1)), rgb('#1f2c7a'), smooth(.45, .8, n) * .5 + smooth(.1, -.9, N[:, 1]) * .4)
        flesh = mix(flesh, rgb('#7fa8f0'), smooth(.3, .95, N[:, 1] * .7 + N[:, 2] * .5) * .55)
        band_ = smooth(.45, .85, np.sin(y * 34 + (noise(P, 5) - .5) * 5)) * (y > .1) * (y < .42)
        flesh = mix(flesh, rgb('#16205c'), band_ * .6)
        col = mix(wood, flesh, smooth(.006, -.004, k.near('flesh') - k.near('wood')))
        # The two skins: the one in front has a face, and that is the one you should not look at.
        hide = smooth(.408, .400, r) * smooth(.255, .268, np.abs(z)) * smooth(.004, -.004, k.near('wood') - k.near('flesh'))
        pelt = mix(np.tile(rgb('#f3dfb4'), (len(P), 1)), rgb('#c0894c'), np.clip(smooth(.27, .41, r) * .7 + (n - .5) * .5, 0, 1))
        pelt = mix(pelt, rgb('#a8743c'), cracks(P, 7, .02, 4.) * .35)
        red = rgb('#a01c26')
        u = q[:, :2]
        back = np.zeros(len(P))
        for i in range(3):
            # Three commas that run after each other.
            b = i * 2.0944
            back = np.maximum(back, smooth(.105, .097, np.linalg.norm(u - np.array([np.sin(b), np.cos(b)]) * .155, axis=1)))
            for t_ in np.linspace(0, 1, 24):
                e = b + .30 + t_ * 1.45
                back = np.maximum(back, smooth(.066 * (1 - t_) + .010, .058 * (1 - t_) + .004, np.linalg.norm(u - np.array([np.sin(e), np.cos(e)]) * (.225 + .045 * t_), axis=1)))
        face = smooth(.010, .006, np.abs(r - .345))
        face = np.maximum(face, smooth(.012, .008, np.abs(r - .375 + .010 * np.cos(a * 18))))
        for sx in (1, -1):
            for o in (0, .055):
                face = np.maximum(face, smooth(.016, .011, np.abs((q[:, 0] * sx - .235 - o * .6) + (q[:, 1] + .02) * .45)) * smooth(-.17 + o, -.15 + o, q[:, 1]) * smooth(.0, -.02, q[:, 1]))
        pelt = mix(pelt, red, np.where(z > 0, face, back))
        pelt = mix(pelt, rgb('#5a0f1c'), smooth(1.22, 1.0, np.linalg.norm((u - [0, .085]) / [.215, .160], axis=1)) * (z > 0) * .92)
        col = mix(col, pelt, hide)
        c.memo_tones = np.zeros(len(P)), np.clip(smooth(.016, .008, zig_) * cloud * .9, 0, 1) * smooth(.004, -.004, k.near('wood') - k.near('flesh')) * (1 - hide)
        return col

    def relief(c, P, N, F):
        wood = smooth(.01, 0, c.near(P, 'wood'))
        return wood * (strands(P, np.tile([0, 0, 1.], (len(P), 1)), .016, .5) - .5) * .008 + (1 - wood) * ((noise(P, 34) - .5) * .008 + (noise(P, 80) - .5) * .003)
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=5600, sigma=.03)
    # Studs and iron around the two skins.
    a = np.linspace(0, 2 * np.pi, 49)[:-1]
    for z, s in ((.285, 1), (-.285, -1)):
        for i in range(20):
            b = i / 20 * 2 * np.pi
            c.blob(m + np.array([np.sin(b) * .437, np.cos(b) * .437, z - s * .038]), .027, rgb('#f2c14a'), 'head', 4, 7, rough=.25, metal=.75)
        ring = m + np.stack([np.sin(a) * .413, np.cos(a) * .413, a * 0 + z], 1)
        c.pipe(np.concatenate([ring[::2], ring[:1]]), .022, rgb('#1c1420'), 'head', 6, rough=.4, metal=.3)
    # One eye, wide open.
    f = m + [0, .085, .315]
    V, T = sphere(f, (.150, .105, .055), 11, 20)
    c.plain(V, outward(V, T, f), rgb('#fff7e2'), 'head', rough=.15, glow=.15)
    V, T = sphere(f + [0, -.005, .030], (.072, .078, .036), 9, 18)
    d = np.hypot(V[:, 0] - f[0], (V[:, 1] - f[1] + .005)) / .075
    c.plain(V, outward(V, T, f + [0, 0, .03]), mix(mix(np.tile(rgb('#ffdc3a'), (len(V), 1)), rgb('#f0641e'), smooth(.55, .95, d)), rgb('#1a0a14'), smooth(.52, .44, d)), 'eyes', rough=.1, glow=.45)
    c.blob(f + [.026, .032, .062], (.013, .013, .006), rgb('#ffffff'), 'eyes', 5, 7, glow=1.)
    for up, w_, th in ((1, .168, .030), (-1, .160, .020)):
        b = np.linspace(-1.35, 1.35, 11)
        lid = f + np.stack([np.sin(b) * w_, up * np.cos(b) * .112 - (up > 0) * .018, .030 * np.cos(b)], 1)
        c.pipe(lid, [th * .5, th, th * 1.1, th, th * .5], rgb('#7d1420'), 'head', 6, 13, rough=.5)
    for sx in (1, -1):
        horn(c, [f + [.09 * sx, .110, .015], f + [.17 * sx, .165, .035], f + [.27 * sx, .200, .01]], .036, 'head', '#2a1020', '#6a2036', 8, 7)
    # A grin under it, with the teeth of who has never eaten.
    g = m + [0, -.140, .305]
    V, T = sphere(g, (.215, .078, .035), 10, 20)
    c.plain(V, outward(V, T, g), rgb('#3a0612'), 'head', rough=.5)
    b = np.linspace(-1, 1, 13)
    c.pipe(g + np.stack([b * .222, .060 * (1 - b ** 2) ** .5 + .018 * b ** 2, .026 * (1 - b ** 2) + .010], 1), .020, rgb('#a01c26'), 'head', 6, 15, rough=.5)
    c.pipe(g + np.stack([b * .222, -.075 * (1 - b ** 2) ** .5 + .018 * b ** 2, .026 * (1 - b ** 2) + .010], 1), .020, rgb('#a01c26'), 'jaw', 6, 15, rough=.5)
    for i in range(8):
        u = (i - 3.5) / 4.2
        t_ = g + [u * .20, .050 * (1 - u ** 2) ** .5, .030]
        long = .075 if i in (1, 6) else .044
        c.pipe([t_, t_ + [0, -long * .6, .008], t_ + [0, -long, .004]], [.024, .019, .003], rgb('#fff3d2'), 'head', 5, 4, rough=.25)
    for i in range(7):
        u = (i - 3) / 3.8
        t_ = g + [u * .19, -.064 * (1 - u ** 2) ** .5, .030]
        c.pipe([t_, t_ + [0, .034, .008], t_ + [0, .052 + .022 * (i in (1, 5)), .004]], [.022, .017, .003], rgb('#f6e3b8'), 'jaw', 5, 4, rough=.25)
    # Flames of gold behind it, as on the ring it hung from.
    for i in range(9):
        b = (i - 4) * .36
        l = (.26, .21, .27, .22, .36, .22, .27, .21, .26)[i]
        d, e = np.array([np.sin(b), np.cos(b), 0]), np.array([np.cos(b), -np.sin(b), 0])
        o = m + d * .445 + [0, 0, -.02]
        way = np.sign(i - 4)
        for k_, (side, ll, ww) in enumerate(((0, 1., .075), (.050, .62, .048), (-.050, .62, .048))):
            p = curve([o + e * side, o + e * (side * 1.5 + way * .015) + d * l * ll * .45, o + e * (side * 1.4 - way * .010) + d * l * ll * .75, o + e * (side * 1.5 + way * .006) + d * l * ll], 8)
            w_ = ww * np.sin(np.pi * np.linspace(.22, 1, 8)) ** .8 + .001
            rows = np.array([[q + e * a_, q + np.array([0, 0, .018]) * min(1, a_ * 30), q - e * a_, q - np.array([0, 0, .018]) * min(1, a_ * 30)] for q, a_ in zip(p, w_)])
            rows = np.concatenate([[[p[0]] * 4], rows])
            V, T = grid(rows, True)
            t_ = np.repeat(np.linspace(0, 1, 9), 4)
            T = facing(V, T, lambda m_, p=p: m_ - p[np.argmin(np.linalg.norm(m_[:, None] - p[None], axis=2), 1)])
            c.plain(V, T, mix(np.tile(rgb('#ffdf6a'), (len(V), 1)), rgb('#e8641e'), smooth(.45, 1., t_) * .8), 'head', rough=.25, metal=.55, glow=.10)
    # The sticks: heavier than a drum needs.
    for s in (1, -1):
        H, A_ = hold * [s, 1, 1], along * [s, 1, 1]
        bone = 'gripL' if s > 0 else 'gripR'
        p = [H - A_ * .20, H, H + A_ * .20, H + A_ * .40, H + A_ * .50]
        tb = np.array([.034, .032, .034, .046, .050])
        c.pipe(p, tb, rgb('#e2b06a'), bone, 9, 9, rough=.5)
        c.blob(H + A_ * .50, .064, rgb('#e2b06a'), bone, 7, 10, rough=.5)
        for t in (.30, .36):
            lathe(c, H + A_ * t, A_, [(0, -.014), (.050, -.014), (.050, .014), (0, .014)], rgb('#a01c26'), bone, 9, rough=.6)
        for i, w_ in enumerate((-.02, .02)):
            q = H - A_ * .20
            c.pipe([q, q + [w_ * 3, -.08, .02], q + [w_ * 5, -.20, -.01]], [.014, .012, .008], rgb('#d23a2e'), bone, 5, 6, rough=.9)
    # A rope to belt it, white paper, and the skin of a tiger.
    ring = body_ring(c, .50, .018, 26, ('wood',), at=(0, .0))
    n_ = 22
    rows = []
    b = np.linspace(0, 2 * np.pi, n_ + 1)
    for t in np.linspace(0, 1, 6):
        rows.append(np.stack([np.sin(b) * (.275 + .055 * t), .50 - (.20 + .035 * np.cos(b * 5.5)) * t, np.cos(b) * (.235 + .055 * t)], 1))
    A, TA = grid(np.array(rows)); B, TB = grid(np.array(rows) * [.95, 1, .95])
    V = np.concatenate([A, B]); mid = lambda m_: m_ * [1, 0, 1]
    T = np.concatenate([facing(A, TA, mid), facing(B, TB, lambda m_: -mid(m_)) + len(A)])
    st = smooth(.45, .75, np.sin(np.arctan2(V[:, 0], V[:, 2]) * 11 + V[:, 1] * 26 + (noise(V, 8) - .5) * 7))
    w = np.zeros((len(V), len(c.bones)))
    t = np.tile(np.repeat(np.linspace(0, 1, 6), n_ + 1), 2)
    side = np.clip(V[:, 0] / .16, -1, 1)
    w[:, c.bones.index('body')] = 1 - .55 * t
    w[:, c.bones.index('backL')], w[:, c.bones.index('backR')] = .55 * t * (side + 1) / 2, .55 * t * (1 - side) / 2
    c.plain(V, T, mix(np.tile(rgb('#f2a838'), (len(V), 1)), rgb('#2a1420'), st * .92), None, skin=w, rough=.9)
    cord(c, np.stack([np.sin(b) * .285, b * 0 + .505, np.cos(b) * .245], 1), .034, '#efe0b4', 'body', 14, 60, '#8a6a34')
    for x in (-.13, .13):
        shide(c, (x, .48, .275), 'body', .17, .06)
    c.save(out, rough=.45, fuzz=.05)


ALL = dict(fugu=fugu, well=well, drum=drum)
if __name__ == '__main__':
    run(ALL, __name__)

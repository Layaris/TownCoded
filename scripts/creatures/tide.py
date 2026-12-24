"""
Monsters of the drowned palace, for a dungeon still to come: the bell jellyfish, the drowned sailor, the shark with the anchor, the ogre of the
turban shell. Their lord, the samurai crab, is in crab.py.

    python scripts/creatures/tide.py out/ [name ...] [fast]        then        node scripts/creatures/pack.mjs out/*.glb
"""
from dread import *
import paws
from lords import cloth_relief, tube_part, woven
from pit import band, fang, open_hand
from yokai import limbs

GOLD_ = '#e0a83a'


# --- bell jellyfish ---------------------------------------------------------------------------------------------------

def jelly(out):
    """The bell of a drowned shrine: it swims as if it were ringing, and stings."""
    c = Beast('deep-jelly', 'wisp', 1.0)
    h = c.head = np.array([0, 1.30, 0])
    arms = []
    for i in range(8):
        # Right ones first (+x), then left, as for the legs of the spiders.
        a = (.35 + (i % 4) * .80) * (1 if i < 4 else -1)
        d = np.array([np.sin(a), 0, np.cos(a)])
        arms.append([d * .37 + [0, 1.06, 0], d * .44 + [0, .74, 0], d * .40 + [0, .42, 0], d * .47 + [0, .10, 0]])
    c.skeleton(root=(0, 0, 0), body=(0, 1.0, 0), head=(0, 1.08, 0), eyes=h, tail=(0, 1.04, 0), tip=(0, .74, -.02), end=(0, .46, -.04), **limbs([q[:3] for q in arms]))
    c.ball((0, 1.25, 0), (.485, .405, .485), 'head', .04, 'bell')
    c.cone((0, 1.17, 0), (0, 1.03, 0), .475, .435, 'head', .06, 'bell')
    c.ball((0, .60, 0), (.60, .46, .60), 'head', .04, 'under', op=CUT)
    n = 16
    for i in range(n):
        a = i / n * 2 * np.pi
        d = np.array([np.sin(a), 0, np.cos(a)])
        c.ball(d * .425 + [0, 1.005, 0], (.074, .066, .074), 'head', .045, 'hem')
    # The arms of its mouth: four curtains that wave.
    for i in range(4):
        a = i / 4 * 2 * np.pi + .4
        d, s = np.array([np.sin(a), 0, np.cos(a)]), np.array([np.cos(a), 0, -np.sin(a)])
        q = [d * .09 + [0, 1.16, 0], d * .13 + s * .03 + [0, .92, 0], d * .11 - s * .03 + [0, .70, -.02], d * .15 + s * .04 + [0, .48, -.04], d * .12 + [0, .26 + .05 * (i % 2), -.05]]
        c.chain(q, [.105, .115, .105, .080, .012], ['tail', 'tail', 'tip', 'end', 'end'], .03, 'veil', squash=(d, .42))
    c.ball((0, 1.10, 0), (.20, .14, .20), 'head', .06, 'veil')
    for i, q in enumerate(arms):
        c.chain(q, [.038, .027, .021, .007], [f'tail{i + 2}', f'tip{i + 2}', f'end{i + 2}', f'end{i + 2}'], .02, 'whip')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F, lock=.12)
        x, y, z = P.T
        a, r = np.arctan2(x, z), np.hypot(x, z)
        up = smooth(1.02, 1.62, y)
        col = mix(np.tile(rgb('#5a3fd0'), (len(P), 1)), rgb('#2a1c78'), smooth(.25, .75, noise(P, 4)) * .6)
        col = mix(col, rgb('#ff6ac8'), smooth(1.20, 1.0, y) * .75)
        col = mix(col, rgb('#3fc6f0'), smooth(.35, 1., up) * .55)
        # Channels that go down to the hem, each ends in a light.
        ray = np.abs((a * n / (2 * np.pi)) % 1 - .5) * 2
        vein = smooth(.80, .97, ray) * smooth(.16, .30, r) * (y > 1.0)
        thin = smooth(.86, 1., np.abs(((a * n / (2 * np.pi)) * 2 + .14 * np.sin(y * 26)) % 1 - .5) * 2) * smooth(1.32, 1.10, y) * (y > 1.0)
        col = mix(col, rgb('#a9f3ff'), np.maximum(vein * .8, thin * .5))
        # Four leaves of light in the crown: what one sees from above.
        q4 = np.stack([np.abs(np.abs(x) - 0) * 0 + x, z], 1)
        t = np.arctan2(q4[:, 0], q4[:, 1]) * 2
        leaf = np.abs(r - .165 - .055 * np.cos(t * 2)) - .030
        heart = smooth(.012, -.012, leaf) * smooth(.05, .22, np.abs(np.sin(t))) * (y > 1.3)
        col = mix(col, rgb('#fff0a8'), heart)
        spots = smooth(.735, .775, noise(P * [1, 1.2, 1] + 3, 17)) * (y > 1.04) * (r > .27) * (1 - smooth(.62, .5, noise(P + 7, 3.1)) * .9)
        col = mix(col, rgb('#ffd6f4'), spots * .8)
        hem = k.on('hem', soft=.012, rough=0) * (y < 1.03)
        col = mix(col, rgb('#ffe0a0'), hem * .75)
        inside = smooth(.012, -.006, k.near('under')) * (k.near('veil') > .02) * (y < 1.13)
        col = mix(col, rgb('#ff9ae0'), inside)
        veil = smooth(.010, -.006, k.near('veil') - k.near('bell', 'hem')) * (y < 1.14)
        frill = strands(P, np.tile(DOWN, (len(P), 1)), .05, .3)
        col = mix(col, mix(np.tile(rgb('#ff8fd6'), (len(P), 1)), rgb('#fff2ff'), smooth(.45, .75, frill)), veil)
        col = mix(col, rgb('#7a4ae0'), veil * smooth(.75, .30, y) * .55)
        whip = k.on('whip', soft=.008, rough=0) * (y < 1.0)
        bead = smooth(.35, .85, np.sin(y * 46))
        col = mix(col, mix(np.tile(rgb('#4a35c0'), (len(P), 1)), rgb('#9ff4ff'), bead), whip)
        glow = np.clip(.16 + heart * .9 + vein * .55 + thin * .25 + spots * .6 + hem * .55 + inside * .6 + veil * (.30 + .3 * frill) + whip * (.25 + .7 * bead), 0, 1)
        c.memo_tones = np.zeros(len(P)), glow
        return col
    c.fold = (.25, .35, .15)

    def relief(c, P, N, F):
        a = np.arctan2(P[:, 0], P[:, 2])
        return np.cos(a * n) * .010 * (P[:, 1] > 1.02) + smooth(.01, -.01, c.near(P, 'veil')) * (strands(P, np.tile(DOWN, (len(P), 1)), .045, .3) - .5) * .05

    def clump(c, V, N):
        a = np.arctan2(V[:, 0], V[:, 2])
        veil = smooth(.012, -.006, c.near(V, 'veil')) * (V[:, 1] < 1.02)
        return np.cos(a * n) * .011 * smooth(1.55, 1.1, V[:, 1]) * (V[:, 1] > .98) + veil * (strands(V, np.tile(DOWN, (len(V), 1)), .06, .24) - .5) * .11
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=8200, clump=clump, sigma=.03)
    c.eye((.34, -.02, .94), .088, .098, '#ffe14a', '#5a3fd0', origin=(0, 1.235, 0), slit=.55, roll=16, bulge=.28, only=('bell',))
    # Brows of coral, and a small grim mouth.
    for s in (1, -1):
        p = [c.on_body(np.array([[0, 1.235, 0.]]), unit(np.array([[s * x, q, .94]])), .008, 1.2, ('hem', 'veil', 'whip'))[0] for x, q in ((.10, .125), (.30, .20), (.58, .36))]
        c.pipe(p, [.012, .036, .006], rgb('#ff5a7a'), 'head', 7, 8, rough=.45)
    p = [c.on_body(np.array([[0, 1.235, 0.]]), unit(np.array([[x, q, .94]])), .004, 1.2, ('hem', 'veil', 'whip'))[0] for x, q in ((-.17, -.27), (-.08, -.215), (.08, -.215), (.17, -.27))]
    c.pipe(p, [.006, .016, .016, .006], rgb('#2a1048'), 'head', 6, 8, rough=.5)
    for x in (-.075, .075):
        q = c.on_body(np.array([[0, 1.235, 0.]]), unit(np.array([[x, -.225, .94]])), .010, 1.2, ('hem', 'veil', 'whip'))[0]
        fang(c, q, q + [0, -.055, .008], .013, 'head', mirror=False)
    # The sacred rope of the shrine is still tied around it, with its paper and a golden bell on top.
    ring = body_ring(c, 1.455, .016, 26, ('hem', 'veil', 'whip'), tilt=(.02, .03))
    cord(c, ring, .034, '#e9d29a', 'head', 15, 72, '#8a6428')
    for i in (1, 6, 11, 15, 20, 25):
        q = ring[i]
        f = unit(q * [1, 0, 1])
        shide(c, q + f * .040 + [0, -.015, 0], 'head', .17, .058, f, lean=.18, steps=3)
    top = np.array([0, 1.655, 0])
    c.blob(top, (.085, .022, .085), rgb(GOLD_), 'head', 7, 16, rough=.3, metal=.8)
    c.bell(top + [0, .075, 0], .066, 'head')
    c.pipe([top + [0, .14, 0], top + [.01, .19, 0], top + [-.01, .235, 0]], [.018, .014, .004], RED_, 'head', 7, 5, rough=.8)
    # Coral has grown on it.
    for (x, q, z), s in (((.60, .55, -.35), 1.), ((-.72, .35, -.40), .8), ((-.35, .75, -.5), .7)):
        b = c.on_body(np.array([[0, 1.235, 0.]]), unit(np.array([[x, q, z]])), -.01, 1.2, ('hem', 'veil', 'whip'))[0]
        o = unit(np.array([x, q + .3, z]))
        for dx, dz, l in ((0, 0, .17), (.5, .2, .12), (-.4, .4, .11), (.1, -.6, .10)):
            e = b + unit(o + np.array([dx, 0, dz])) * l * s
            c.pipe([b, (b + e) / 2 + [0, .012, 0], e], [.022 * s, .016 * s, .011 * s], rgb('#ff6f61'), 'head', 6, 5, rough=.6)
            c.blob(e, .016 * s, rgb('#ffd0c0'), 'head', 5, 7, rough=.6)
    c.save(out, rough=.26, fuzz=.10)


RED_ = rgb('#c8281f')
WEED = '#3f7a3a'


def weed(c, at, bone, long=.3, wide=.035, color=WEED, sway=.05, seed=0, out_=(0, 0, 1), mirror=False):
    """A ribbon of seaweed that hangs."""
    at, o = np.asarray(at, float), unit(np.asarray(out_, float))
    s = unit(np.cross(DOWN, o))
    n = 8
    t = np.linspace(0, 1, n)
    p = at + DOWN * (t * long)[:, None] + s * (np.sin(t * 5 + seed) * sway)[:, None] + o * (.02 + .03 * np.sin(t * 7 + seed))[:, None]
    w = wide * (np.sin(np.pi * (t * .86 + .10)) ** .6) * (1 + .3 * np.sin(np.arange(n) * 2.4 + seed))
    rows = np.array([[p[k] - s * w[k], p[k] + o * w[k] * .25, p[k] + s * w[k]] for k in range(n)])
    A, TA = grid(rows)
    B, TB = grid(rows - o * .008)
    V, T = np.concatenate([A, B]), np.concatenate([facing(A, TA, lambda m: m * 0 + o), facing(B, TB, lambda m: m * 0 - o) + len(A)])
    col = mix(np.tile(rgb(color), (len(V), 1)), rgb('#a8c850'), np.tile([.1, .75, .1], n * 2) * .7)
    c.plain(V, T, col, bone, rough=.35, mirror=mirror)


def limpet(c, at, out_, r, bone, color='#d8cdb4', mirror=False):
    """A barnacle: a small ridged volcano."""
    at, o = np.asarray(at, float), unit(np.asarray(out_, float))
    a1 = unit(np.cross(o, [.3, 1, .2]))
    b1 = np.cross(o, a1)
    n = 9
    a = np.linspace(0, 2 * np.pi, n + 1)[:-1]
    ring = lambda q, h: at + o * h * r + (np.cos(a)[:, None] * a1 + np.sin(a)[:, None] * b1) * (q * r * (1 + .10 * np.cos(np.arange(n) * np.pi)))[:, None]
    V, T = grid(np.array([ring(1., -.3), ring(.72, .55), ring(.40, .95), ring(.26, .62), ring(.02, .45)]), True)
    col = np.repeat([.62, .95, 1.1, .35, .15], n)[:, None] * rgb(color)
    c.plain(V, T, col, bone, rough=.85, mirror=mirror)


# --- drowned sailor ---------------------------------------------------------------------------------------------------

def drowned(out):
    """Who went down with his boat. With his ladle he fills yours."""
    c = Beast('deep-drowned', 'wisp', 1.05)
    h = c.head = np.array([0, 1.30, .12])
    c.skeleton(root=(0, 0, 0), body=(0, .62, 0), head=(0, 1.13, .05), eyes=h, tail=(0, .52, -.02), tip=(0, .32, -.08), end=(0, .17, -.20), frontL=(.24, 1.02, .02), frontLb=(.42, .80, .16))
    # A thin bent man: what is below his belt is only water.
    c.cone((0, 1.00, .0), (0, .60, .0), .190, .200, 'body', .06, 'robe')
    c.cone((0, .62, .0), (0, .42, -.03), .200, .215, ('body', 'tail'), .06, 'robe')
    c.ball((0, 1.00, -.01), (.25, .12, .165), 'body', .06, 'robe')
    c.cone((0, 1.04, .03), h - [0, .10, .03], .070, .070, ('body', 'head'), .05, 'skin')
    c.chain([(0, .50, -.02), (0, .30, -.08), (.03, .17, -.22), (-.03, .13, -.40), (.03, .20, -.58)], [.150, .150, .110, .060, .006], ['tail', 'tip', 'end', 'end', 'end'], .05, 'wave')
    c.chain([(.10, .34, -.02), (.17, .16, -.06), (.24, .10, -.16)], [.070, .045, .004], ['tail', 'tip', 'tip'], .04, 'wave', mirror=True)
    rng = np.random.default_rng(4)
    for i in range(12):
        a = i / 12 * 2 * np.pi + .2
        d = np.array([np.sin(a), 0, np.cos(a)])
        l = .16 + .14 * rng.random()
        c.cone(d * .165 + [0, .42, -.03], d * (.25 + .05 * rng.random()) + [0, .42 - l, -.07], .068, .006, ('tail', 'tip'), .04, 'robe', squash=(d, .45))
    # Sleeves, wide and heavy with water: a thin arm comes out of them.
    c.chain([(.20, 1.00, .0), (.40, .84, .12), (.46, .815, .24)], [.095, .090, .092], ['body', 'frontL', 'frontLb'], .05, 'robe', mirror=True)
    c.chain([(.42, .82, .12), (.47, .66, .17), (.485, .54, .19)], [.080, .075, .050], ['frontL', 'frontLb', 'frontLb'], .06, 'robe', squash=(unit(np.array([.9, 0, -.45])), .42), mirror=True)
    c.chain([(.46, .80, .22), (.49, .64, .26), (.50, .50, .27)], [.075, .060, .020], ['frontLb'], .05, 'robe', squash=(unit(np.array([.9, 0, -.45])), .42), mirror=True)
    c.ball((.478, .815, .315), (.070, .070, .05), 'frontLb', .015, 'cuff', op=CUT, mirror=True)
    c.chain([(.45, .82, .22), (.50, .835, .42)], [.045, .036], ['frontLb'], .012, 'skin', mirror=True)
    hold, along = np.array([.525, .845, .50]), unit(np.array([.10, .62, .48]))
    joint(c, 'gripL', 'frontLb', hold)
    fist(c, hold, along, [.9, .1, -.3], 'gripL', .98, 'skin', claw='#20343c')
    open_hand(OneSide(c), (-.505, .84, .45), (-.15, .25, .9), (.8, .3, 0), 'frontRb', 1.35, 'skin', claws='#20343c')
    # A long face, hollow under the cheekbones.
    c.ball(h, (.185, .205, .185), 'head', .05, 'skin')
    c.ball(h + [0, -.13, .055], (.115, .125, .115), 'head', .05, 'skin')
    c.ball(h + [.105, -.030, .115], (.055, .038, .050), 'head', .04, 'skin', mirror=True)
    c.cone(h + [0, .05, .17], h + [0, -.045, .205], .026, .030, 'head', .025, 'skin')
    c.ball(h + [.075, .030, .185], (.056, .050, .045), 'head', .03, 'socket', op=CUT, mirror=True)
    c.ball(h + [0, -.150, .165], (.058, .062, .070), 'head', .015, 'mouth', op=CUT)
    c.cone(h + [.18, 0, -.01], h + [.225, .02, -.03], .035, .018, 'head', .02, 'skin', mirror=True)
    # Wet hair, stuck to him.
    c.ball(h + [0, .06, -.035], (.200, .175, .195), 'head', .03, 'hair')
    for i, (a, l, w) in enumerate(((.78, .52, .046), (.98, .62, .060), (1.3, .56, .060), (1.7, .66, .065), (2.1, .60, .065), (2.6, .70, .070), (3.14, .64, .075), (-.80, .50, .042), (-1.0, .58, .060), (-1.4, .66, .060), (-1.8, .56, .065), (-2.3, .70, .065), (-2.75, .62, .070))):
        d = np.array([np.sin(a), 0, np.cos(a)])
        s = h + d * [.165, 0, .165] + [0, .06, -.03]
        m = s + d * .055 + [0, -l * .45, 0]
        e = m + d * -.02 + [.03 * np.sin(i * 2.3), -l * .55, .01]
        c.chain([s, m, e], [w, w * .9, .008], ['head', 'head', 'body' if l > .5 else 'head'], .025, 'hair', squash=(d, .6))

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = P.T
        n = noise(P, 6) * .6 + noise(P, 17) * .4
        # The cloth: white once. It never dries: dark from the hem up, with weed on it.
        q = noise(P * [1, .5, 1], 11)
        col = mix(np.tile(rgb('#dfe6da'), (len(P), 1)), rgb('#a9c4bd'), smooth(.4, .7, n) * .6)
        wet = smooth(.95, .45, y + (q - .5) * .35 + (np.abs(x) > .33) * (y - .82) * .8)
        col = mix(col, rgb('#4f8a90'), wet * .75)
        col = mix(col, rgb('#1d4456'), smooth(.55, .22, y + (q - .5) * .25) * .85)
        col = mix(col, rgb('#5d8a35'), smooth(.60, .72, noise(P + 4, 13)) * smooth(.62, .40, y) * .7)
        fold_ = cloth_relief(P * [1, .35, 1])
        col = col * (1 + fold_[:, None] * 6)
        # The two edges of the robe, and the belt.
        front = (N[:, 2] > .15) * (y > .60) * (y < 1.12) * (np.abs(x) < .22)
        dark = rgb('#1f3a78')
        lap = smooth(.034, .028, np.abs(x + (y - .82) * .52)) * front * (y > .82) + smooth(.034, .028, np.abs(x - (y - .82) * .52)) * front
        col = mix(col, dark, np.clip(lap, 0, 1))
        col = mix(col, rgb('#fff8e0'), smooth(.006, .003, np.abs(np.abs(x - (y - .82) * .52) - .034)) * front * .9)
        belt = smooth(.040, .034, np.abs(y - .665)) * (np.hypot(x, z) < .30)
        col = mix(col, rgb('#a8322a'), belt)
        col = mix(col, rgb('#ffd98a'), belt * smooth(.008, .004, np.abs(np.abs(y - .665) - .024)))
        wave = k.on('wave', soft=.02, rough=.05) * (c.near(P, 'robe') > .002)
        deep = strands(P, unit(np.stack([-z, y * 0 + .8, x], 1)), .05, .5)
        sea = mix(np.tile(rgb('#1c6f8c'), (len(P), 1)), rgb('#8ff0e6'), smooth(.52, .80, deep))
        sea = mix(sea, rgb('#e8fffa'), smooth(.30, .12, y) * smooth(.45, .7, n) * .8)
        col = mix(col, sea, wave)
        skin = smooth(.010, -.004, np.minimum(k.near('skin'), k.near('socket')) - np.minimum(k.near('robe'), k.near('hair')) * .6)
        flesh = mix(np.tile(rgb('#bfe3d2'), (len(P), 1)), rgb('#6fa8a8'), smooth(.45, .75, n) * .6)
        flesh = mix(flesh, rgb('#dff2e4'), smooth(.2, .9, N[:, 1]) * .35)
        vein = cracks(P, 9, .035, 3.)
        flesh = mix(flesh, rgb('#3a7a96'), vein * .4)
        flesh = mix(flesh, rgb('#23404e'), smooth(.075, .03, np.linalg.norm((np.stack([np.abs(x), y, z], 1) - (h + [.075, .028, .17])) * [1, 1, .5], axis=1)) * .85)
        flesh = mix(flesh, rgb('#2d4a5a'), smooth(.02, .0, c.near(P, 'mouth')) * .8)
        flesh = mix(flesh, rgb('#120c18'), smooth(.006, -.004, c.near(P, 'mouth')))
        col = mix(col, flesh, skin)
        hair = smooth(.005, -.003, k.near('hair') - np.minimum(k.near('skin'), k.near('robe')) + (k.hair - .5) * .006)
        wet = strands(P, np.tile(DOWN, (len(P), 1)), .016, .3)
        col = mix(col, mix(np.tile(rgb('#101a26'), (len(P), 1)), rgb('#4d7f92'), smooth(.55, .85, wet)), hair)
        c.memo_tones = np.zeros(len(P)), np.clip(wave * (.35 + .5 * smooth(.5, .8, deep)), 0, 1)
        return col

    def relief(c, P, N, F):
        hair = smooth(.02, 0, c.near(P, 'hair'))
        robe = smooth(.015, 0, c.near(P, 'robe')) * (1 - hair)
        return hair * (strands(P, np.tile(DOWN, (len(P), 1)), .02, .3) - .5) * .018 + robe * cloth_relief(P * [1, .35, 1]) + (noise(P, 60) - .5) * .003
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=8000, sigma=.04, clump=lambda c, V, N: (strands(V, np.tile(DOWN, (len(V), 1)), .05, .3) - .5) * .03 * smooth(.03, 0, c.near(V, 'hair', 'robe', 'wave')) * smooth(1.35, 1.05, V[:, 1]))
    # Two lights at the bottom of the sockets.
    for s in (1, -1):
        c.blob(h + [.075 * s, .022, .158], (.026, .024, .016), rgb('#aafff0'), 'head', 7, 10, glow=1.)
        c.blob(h + [.075 * s, .022, .170], (.010, .010, .008), rgb('#ffffff'), 'head', 5, 7, glow=1.)
    for x in (-.026, .004, .032):
        fang(c, h + [x, -.098, .186], h + [x * .9, -.122, .190], .010, 'head', '#d8d0b0', mirror=False)
    # The straw hat, broken on one side.
    n, rows, col = 48, [], []
    a = np.linspace(0, 2 * np.pi, n + 1)[:-1]
    bite = 1 - .34 * np.exp(-((a - 1.05) / .22) ** 2) - .16 * np.exp(-((a - 1.55) / .12) ** 2) - .12 * np.exp(-((a - 4.4) / .15) ** 2)
    fray = 1 + .035 * np.array([np.sin(i * 12.9898) for i in range(n)])
    top = h + [0, .335, -.17]
    lean = np.array([.06, 0, .30])
    straw = lambda t: mix(np.tile(rgb('#d9ab5e'), (n, 1)), rgb('#6d4a24'), (.5 + .5 * np.cos(np.arange(n) * np.pi)) * .45 + .45 * (np.abs((t * 5) % 1 - .5) < .17))
    d = np.stack([np.sin(a), a * 0, np.cos(a)], 1)
    for t in np.linspace(0, 1, 11):
        r = .46 * t * np.where(t > .5, 1 - (1 - bite * fray) * (t - .5) * 2, 1)
        y = -.225 * t ** 1.15 - .012 * t * np.cos(a * n / 2)
        rows.append(top + d * r[:, None] + np.stack([a * 0, y + (d @ lean) * r, a * 0], 1))
        col.append(straw(t))
    under = [r - [0, .016, 0] for r in rows[::-1]]
    V, T = grid(np.array(rows + under), True)
    c.plain(V, T, np.concatenate(col + [q * .40 for q in col[::-1]]), 'head', rough=.95)
    cord(c, [top + [.0, -.01, 0], top + [.0, .05, -.01]], [.055, .030], '#8a6430', 'head', 1, 7)
    c.pipe([h + [.20, .16, -.02], h + [.17, -.05, .06], h + [.09, -.24, .10], h + [0, -.275, .13]], .009, rgb('#a8322a'), 'head', 5, 12, rough=.7, mirror=True)
    # The ladle, as long as he is.
    c.pipe([hold - along * .62, hold - along * .1, hold + along * .60], [.019, .021, .020], rgb('#8a5a34'), 'gripL', 8, 8, rough=.7)
    cup, up = hold + along * .66 + [0, .02, .03], unit(np.array([-.05, .75, -.55]))
    wood = rgb('#b0733f')
    stave = np.where(np.arange(18) % 3 == 0, .66, 1.)[None, :, None]
    prof = [(0, -.10), (.135, -.10), (.145, -.02), (.155, .10), (.135, .10), (.125, .0), (0, .0)]
    q1, q2 = lathe(c, cup, up, prof, stave * np.array([.6, .7, .95, 1.15, 1.1, .5, .4])[:, None, None] * wood, 'gripL', 18, front=along, rough=.75)
    a = np.linspace(0, 2 * np.pi, 19)[:-1]
    ring = lambda r, y: cup + up * y + (np.cos(a)[:, None] * q1 + np.sin(a)[:, None] * q2) * r
    for y, r in ((-.055, .144), (.055, .154)):
        c.pipe(np.concatenate([ring(r, y), ring(r, y)[:1]]), .010, rgb('#5b4a30'), 'gripL', 5, rough=.5)
    # Cursed water, brighter than it should be.
    V, T = grid(np.array([ring(.133, .06), ring(.075, .085), ring(.01, .075)]), True)
    c.plain(V, facing(V, T, lambda m: m * 0 + up), np.repeat([[.35, .92, .92], [.75, 1, .96], [1, 1, 1]], 18, 0), 'gripL', rough=.1, glow=.8)
    for i, (x, l) in enumerate(((.12, .20), (-.05, .13))):
        c.pipe([cup + q1 * x + q2 * .10 + up * .09, cup + q1 * x + q2 * .175 + up * .05, cup + q1 * x + q2 * .185 + DOWN * l], [.030, .022, .003], rgb('#7ff0ea'), 'gripL', 6, 8, rough=.1, glow=.65)
    weed(c, h + [.10, .20, .16], 'head', .30, .026, seed=1, out_=(.2, 0, 1))
    weed(c, (-.20, 1.09, .14), 'body', .42, .036, seed=2, out_=(-.3, 0, 1))
    weed(c, (-.27, 1.08, .06), 'body', .30, .030, '#6d5a24', seed=4, out_=(-.8, 0, .6))
    for at, o, r, b in (((.21, 1.10, .06), (.5, 1, .3), .035, 'body'), ((.26, 1.08, .0), (.7, 1, 0), .026, 'body'), ((.17, 1.10, -.05), (.3, 1, -.4), .024, 'body'), ((-.33, .99, .09), (-.4, 1, .3), .030, 'frontR')):
        limpet(c, at, o, r, b)
    # A broken chain on the wrist: what kept him down.
    chainlinks(c, [(-.51, .74, .42), (-.55, .62, .42), (-.53, .50, .40), (-.50, .38, .41)], .030, .010, rgb('#6b5a52'), 'frontRb', 6)
    a = np.linspace(0, 2 * np.pi, 15)
    c.pipe(np.array([-.505, .825, .425]) + np.cos(a)[:, None] * np.array([.062, 0, .01]) + np.sin(a)[:, None] * np.array([0, .062, 0]), .016, rgb('#6b5a52'), 'frontRb', 6, rough=.45, metal=.6)
    c.save(out, rough=.55, fuzz=.15)


# --- shark ------------------------------------------------------------------------------------------------------------

def shark(out):
    """The guard of the drowned gate: he found an anchor, and he uses it as an axe."""
    c = Beast('deep-shark', 'sitter', 1.12)
    h = c.head = np.array([0, 1.26, .20])
    c.skeleton(root=(0, 0, 0), body=(0, .44, 0), head=(0, 1.06, .06), eyes=h, tail=(0, .52, -.22), tip=(0, .42, -.50), end=(0, .42, -.74), backL=(.19, .42, 0), backLb=(.225, .24, .04), frontL=(.41, 1.00, .02), frontLb=(.60, .74, .10))
    c.ball((0, .60, .03), (.34, .27, .29), 'body', .10, 'belly')
    c.ball((0, .90, .0), (.40, .25, .28), 'body', .10, 'chest')
    c.ball((.34, 1.02, -.02), (.18, .15, .17), ('body', 'frontL'), .08, 'chest', mirror=True)
    c.cone((0, 1.00, .0), h - [0, .02, .10], .27, .25, ('body', 'head'), .10, 'neck')
    c.chain([(.41, 1.00, .0), (.56, .80, .04), (.61, .75, .08)], [.150, .135, .110], ['frontL', 'frontL', 'frontLb'], .06, 'arm', mirror=True)
    c.cone((.61, .75, .08), (.655, .60, .29), .118, .088, 'frontLb', .05, 'arm', mirror=True)
    # A fin on each arm.
    c.cone((.66, .74, .08), (.86, .86, -.16), .085, .010, 'frontLb', .03, 'fin', squash=(unit(np.array([.55, -.2, .35])), .30), mirror=True)
    hold, along = np.array([.66, .545, .36]), unit(np.array([.10, .60, .80]))
    joint(c, 'gripL', 'frontLb', hold)
    fist(c, hold, along, [.95, .15, .1], 'gripL', 1.42, mirror=True)
    c.chain([(.19, .44, 0), (.235, .27, .05), (.235, .12, .02)], [.175, .130, .100], ['backL', 'backLb', 'backLb'], .06, 'leg', mirror=True)
    c.ball((.245, .070, .10), (.125, .070, .180), 'backLb', .05, 'foot', turn=(0, 10, 0), mirror=True)
    for dx in (-.060, .010, .080):
        c.cone((.25 + dx * .7, .058, .20), (.25 + dx * 1.3, .040, .335), .050, .026, 'backLb', .025, 'foot', mirror=True)
    # The head of a shark: a snout like a plough, a mouth from one side to the other.
    c.ball(h + [0, .03, .0], (.285, .225, .29), 'head', .08, 'head')
    c.chain([h + [0, .06, .10], h + [0, .085, .30], h + [0, .080, .44]], [.225, .165, .085], ['head'], .08, 'head', squash=((0, 1, 0), .74))
    c.ball(h + [0, -.155, .085], (.235, .105, .235), 'head', .05, 'jaw')
    c.ball(h + [0, -.060, .225], (.235, .070, .235), 'head', .022, 'mouth', op=CUT)
    c.cone(h + [.10, .175, .16], h + [.20, .150, .06], .045, .040, 'head', .04, 'head', mirror=True)
    # Fins: one on the back, one on the head, and the tail.
    side = ((1, 0, 0), .26)
    c.cone((0, 1.02, -.20), (0, 1.46, -.56), .190, .018, 'body', .04, 'fin', squash=side)
    c.cone(h + [0, .16, -.06], h + [0, .40, -.27], .110, .012, 'head', .04, 'fin', squash=side)
    c.chain([(0, .56, -.18), (0, .44, -.48), (0, .42, -.74)], [.200, .130, .070], ['tail', 'tip', 'end'], .06, 'tail')
    c.cone((0, .43, -.72), (0, .84, -1.02), .105, .012, 'end', .03, 'fin', squash=side)
    c.cone((0, .43, -.72), (0, .16, -.96), .085, .010, 'end', .03, 'fin', squash=side)
    c.cone((0, .56, -.42), (0, .72, -.58), .060, .008, 'tip', .03, 'fin', squash=side)
    ny = h[1]

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = k.x, k.y, P[:, 2]
        n = noise(P, 5) * .55 + noise(P, 15) * .45
        fins = k.on('fin', soft=.02, rough=.05)
        col = mix(np.tile(rgb('#3d7ea6'), (len(P), 1)), rgb('#1d3f63'), smooth(.0, .9, N[:, 1]) * .55 + smooth(.5, .8, n) * .35)
        # Stripes of a tiger shark on the back and on the arms.
        q = z * 9 + y * 6 * (z < -.1) + (y * 13) * (z >= -.1) + (noise(P, 5) - .5) * 5
        st = smooth(.45, .85, np.sin(q)) * smooth(-.35, .15, N[:, 1] * .8 - N[:, 2] * .9 + .25)
        col = mix(col, rgb('#122a4a'), st * .8)
        # White below: the belly, the throat, the inside of the arms.
        head = k.on('head', 'jaw', 'neck', soft=.03, rough=0) * (y > 1.02)
        low = np.maximum(k.spot(np.array([0, .62, .34]), (.27, .30, .30), .25, .35) * (N[:, 2] > -.1), k.spot(np.array([0, .98, .32]), (.27, .24, .26), .25, .35) * (N[:, 2] > 0))
        low = np.maximum(low, head * smooth(.02, -.03, y - (ny + .015 + .10 * (.30 - z) * 0) + (k.lock - .5) * .02) * smooth(-.05, .08, z))
        low = np.maximum(low, k.on('foot', 'leg', soft=.02) * smooth(.2, -.6, N[:, 1]) * .5)
        col = mix(col, mix(np.tile(rgb('#f3efe2'), (len(P), 1)), rgb('#b9cfd2'), smooth(.4, .75, n) * .7), low)
        col = mix(col, rgb('#ff8f7a'), low * smooth(.5, .8, noise(P + 9, 8)) * .18)
        # Gills.
        for i in range(4):
            g = [(.0 + .265 - i * .010, ny - .02 + .04 - i * .004, .055 - i * .052), (.262, ny - .10, .035 - i * .052), (.245, ny - .19, .055 - i * .045)]
            col = mix(col, rgb('#7a1f2c'), stroke(P * [1, 1, 1], g, .013, .006) * .95)
        col = mix(col, rgb('#122a4a'), fins * smooth(.25, .60, n) * .5)
        edge = fins * smooth(.55, .85, strands(P, F, .05, .3))
        col = mix(col, rgb('#6fb7cf'), edge * .4)
        # Scars.
        sc = np.zeros(len(P))
        for a, b in (((-.10, ny + .19, .40), (.03, ny + .10, .56)), ((.20, .96, .3), (.05, .80, .36)), ((.17, .99, .3), (.02, .83, .36))):
            sc = np.maximum(sc, stroke(P * [1, 1, 1], [a, (np.array(a) + b) / 2 + [.01, 0, 0], b], .011, .006, both=False))
        col = mix(col, rgb('#ffc3b0'), sc)
        inside = smooth(.012, -.002, c.near(P, 'mouth'))
        col = mix(col, rgb('#c4283a'), inside)
        col = mix(col, rgb('#4a0a18'), smooth(-.05, -.12, z - (h[2] + .20)) * inside * (z < h[2] + .12))
        nose = smooth(.018, .010, np.linalg.norm(np.stack([x, y, z], 1) - (h + [.060, .092, .475]), axis=1))
        col = mix(col, rgb('#0e1d30'), nose)
        c.memo_tones = np.zeros(len(P)), np.zeros(len(P))
        return col

    def relief(c, P, N, F):
        return (noise(P, 46) - .5) * .006 + (noise(P, 110) - .5) * .003 + smooth(.02, 0, c.near(P, 'fin')) * (strands(P, F, .035, .3) - .5) * .016
    c.dress(paint, relief, triangles=7600)
    c.eye((.84, .32, .66), .066, .056, '#ffcf30', '#1d3f63', slit=.8, roll=20, bulge=.30, only=('head',))
    # Teeth: two rows above, one below.
    m = h + [0, -.060, .225]
    for up, n, r0, s in ((1, 13, .93, 1), (1, 10, .72, .8), (-1, 11, .90, .9)):
        for i in range(n):
            a = (i / (n - 1) - .5) * 3.0
            d = np.array([np.sin(a), 0, np.cos(a)])
            b = m + d * .235 * r0 + [0, up * .045, 0]
            c_ = b + [0, -up * (.070 + .012 * (i % 2)) * s, 0] + d * .010
            c.pipe([b, (b + c_) / 2 + d * .006, c_], [.019 * s, .014 * s, .001], rgb('#fffaf0'), 'head', 5, 4, rough=.2)
    # The anchor.
    iron, rust = '#59626c', '#a4552c'
    rod = lambda t: hold + along * t
    side_ = unit(np.cross(along, [1, 0, 0]))
    def forged(p, r, sides=8, n=None, **k):
        p = curve(p, n or 8)
        V, T = tube(p, np.interp(np.linspace(0, 1, len(p)), np.linspace(0, 1, len(np.atleast_1d(r))), np.atleast_1d(r)), sides)
        T = facing(V, T, lambda m: m - p[np.argmin(np.linalg.norm(m[:, None] - p[None], axis=2), 1)])
        c.plain(V, T, mix(np.tile(rgb(iron), (len(V), 1)), rgb(rust), smooth(.42, .62, noise(V, 11))), 'gripL', rough=.5, metal=.45, **k)
    forged([rod(-.40), rod(.2), rod(.98)], [.040, .044, .058], 9)
    a = np.linspace(0, 2 * np.pi, 15)
    c.pipe(rod(-.49) + np.cos(a)[:, None] * along * .085 + np.sin(a)[:, None] * side_ * .085, .020, rgb(rust), 'gripL', 6, rough=.5, metal=.5)
    stock = np.array([1., 0, 0]) - along * along[0]
    stock = unit(stock)
    forged([rod(-.30) - stock * .27, rod(-.30), rod(-.30) + stock * .27], [.030, .036, .030], 8)
    for s in (1, -1):
        c.blob(rod(-.30) + stock * .28 * s, .046, rgb(rust), 'gripL', 6, 9, rough=.5, metal=.45)
        # The two arms curl back towards the hand; a spade at the end of each.
        q = [rod(1.00), rod(.96) + side_ * .22 * s, rod(.78) + side_ * .39 * s, rod(.60) + side_ * .455 * s]
        forged(q, [.066, .058, .046, .030], 9, 10)
        t = q[3]
        e = unit(q[3] - q[2])
        o = unit(np.cross(e, stock)) * s
        V = np.array([t + e * .15, t + stock * .13 - e * .10, t - e * .05 + o * .05, t - stock * .13 - e * .10, t - e * .05 - o * .035])
        T = np.array([[0, 1, 2], [0, 2, 3], [0, 4, 1], [0, 3, 4], [1, 4, 2], [2, 4, 3]])
        T = facing(V, T, lambda m, V=V: m - V.mean(0))
        c.plain(V, T, mix(np.tile(rgb('#aab4bb'), (5, 1)), rgb(rust), np.array([0, .3, .7, .3, .7])), 'gripL', rough=.35, metal=.5)
    for t, d, r in ((.55, .056, .030), (.70, -.058, .024), (.30, -.05, .022)):
        limpet(c, rod(t) + side_ * d, side_ * np.sign(d), r, 'gripL')
    chainlinks(c, [rod(-.56), rod(-.66) + [.05, -.08, 0], (.70, .22, -.18), (.60, .10, -.36)], .038, .013, rgb('#6f665f'), 'gripL', 7)
    weed(c, rod(.86) - side_ * .06, 'gripL', .34, .032, seed=3)
    # A rope for a belt, a loincloth of old sail, a glass float in its net.
    ring = body_ring(c, .47, .016, 30, ('arm', 'finger', 'hand', 'tail', 'fin'), at=(0, .02))
    cord(c, ring, .036, '#d8bd84', 'body', 16, 72, '#7a5a2c')
    front = ring[0]
    for i, (sx, l, col) in enumerate(((0, .27, '#c23a2e'),)):
        rows = []
        for t in np.linspace(0, 1, 7):
            w = .125 - .02 * t
            rows.append([front + [w * v, -.01 - l * t + .025 * np.sin(v * 9) * (t > .99), .010 + .028 * np.sin(v * 5 + 1) * t + .03 * t] for v in np.linspace(-1, 1, 9)])
        A, TA = grid(np.array(rows)); B, TB = grid(np.array(rows) - [0, 0, .014])
        V = np.concatenate([A, B]); T = np.concatenate([facing(A, TA, lambda m: m * 0 + [0, 0, 1.]), facing(B, TB, lambda m: m * 0 - [0, 0, 1.]) + len(A)])
        hem = np.tile(np.repeat(np.linspace(0, 1, 7), 9), 2)
        c.plain(V, T, mix(np.tile(rgb(col), (len(V), 1)), rgb('#5a1420'), smooth(.1, 1., hem)), 'body', rough=.9)
    ball = np.array([-.335, .36, .13])
    c.blob(ball, .098, rgb('#58c9a8'), 'body', 10, 14, rough=.08, glow=.12)
    for r in range(4):
        d = unit(np.array([np.cos(r * np.pi / 4), 0, np.sin(r * np.pi / 4)]))
        a = np.linspace(0, 2 * np.pi, 17)
        c.pipe(ball + (np.cos(a)[:, None] * d + np.sin(a)[:, None] * [0, 1., 0]) * .101, .007, rgb('#caa868'), 'body', 4, rough=.9)
    c.pipe([ball + [0, .10, 0], ball + [.03, .14, -.01]], .016, rgb('#caa868'), 'body', 5, rough=.9)
    for at, o, r, b in (((.33, 1.165, -.02), (.2, 1, 0), .036, 'body'), ((.40, 1.14, .06), (.5, 1, .4), .028, 'body'), ((.27, 1.16, .08), (.1, 1, .5), .022, 'body')):
        q = c.on_body(np.array([[at[0], at[1] - .16, at[2]]]), unit(np.array([o])), -.006, 1., ('fin',))[0]
        limpet(c, q, o, r, b)
    # A golden ring in the fin on his head.
    q, a = h + [0, .245, -.185], np.linspace(0, 2 * np.pi, 15)
    c.pipe(q + np.cos(a)[:, None] * np.array([.055, 0, 0]) + np.sin(a)[:, None] * np.array([0, .040, -.045]), .011, rgb(GOLD_), 'head', 6, rough=.25, metal=.8)
    c.save(out, rough=.42, fuzz=.10)


# --- ogre of the turban shell -----------------------------------------------------------------------------------------

def shell(out):
    """A sea snail that lived a hundred years and grew arms. The door of its shell is its shield; when it is scared it closes it."""
    c = Beast('deep-shell', 'sitter', 1.05)
    h = c.head = np.array([0, .80, .40])
    c.skeleton(root=(0, 0, 0), body=(0, .30, 0), head=(0, .62, .22), eyes=h, tail=(0, .10, -.30), tip=(0, .08, -.55), frontL=(.28, .60, .22), frontLb=(.50, .48, .34), earL=(.12, .96, .40), backL=(.2, .14, .1), backLb=(.3, .08, .3))
    # The shell: one tube that turns around a leaning axis, wider and wider.
    axis = unit(np.array([.10, .86, -.50]))
    u1 = unit(np.cross(axis, [1, 0, .1])); u2 = np.cross(axis, u1)
    base = np.array([0, .46, -.10])
    at, rad = [], []
    turns = 2.55
    N_ = 46
    for i in range(N_):
        t = i / (N_ - 1)
        a = 1.9 + turns * 2 * np.pi * t
        g = (1 - t) ** 1.12
        at.append(base + axis * (.20 + .84 * t ** .86) + (u1 * np.cos(a) + u2 * np.sin(a)) * .235 * g)
        rad.append(.305 * g + .022)
    for i in range(N_ - 1):
        c.cone(at[i], at[i + 1], rad[i], rad[i + 1], 'body', .012 if i else 0, 'shell')
    c.ball(base + axis * .16, (.30, .26, .30), 'body', .08, 'shell')
    knots = []
    for i in range(1, N_ - 6, 3):
        a = 1.9 + turns * 2 * np.pi * i / (N_ - 1)
        d = unit((u1 * np.cos(a) + u2 * np.sin(a)) + axis * .30)
        if d[2] > .72 and i < 14:
            continue
        s = at[i] + d * rad[i] * .82
        e = at[i] + d * (rad[i] * 1.0 + .06 + .17 * (1 - i / N_)) + axis * .035
        c.cone(s, e, .075 * (1.1 - i / N_), .010, 'body', .03, 'spike')
        knots.append(e)
    # What lives inside: a wide foot, a chest, a head that is all mouth.
    c.ball((0, .13, .10), (.36, .13, .46), 'root', .06, 'foot')
    for i in range(13):
        a = (i / 12 - .5) * 4.6
        c.ball((np.sin(a) * .36, .062, .10 + np.cos(a) * .46), (.075, .055, .075), 'root', .05, 'foot')
    c.chain([(0, .13, -.25), (0, .085, -.52), (0, .05, -.78)], [.19, .10, .015], ['tail', 'tip', 'tip'], .06, 'foot')
    c.cone((0, .26, .12), (0, .58, .24), .25, .225, 'body', .08, 'skin')
    c.ball((.17, .60, .22), (.13, .11, .12), ('body', 'frontL'), .06, 'skin', mirror=True)
    c.ball(h, (.265, .215, .235), 'head', .08, 'skin')
    c.ball(h + [0, -.125, .04], (.245, .120, .220), 'head', .05, 'skin')
    c.ball(h + [0, -.055, .215], (.205, .075, .13), 'head', .02, 'mouth', op=CUT)
    c.cone(h + [.02, .12, .20], h + [.16, .175, .13], .045, .045, 'head', .04, 'skin', mirror=True)
    c.ball(h + [0, .045, .235], (.050, .038, .045), 'head', .03, 'skin')
    # Eyes on stalks.
    c.chain([h + [.10, .15, .02], h + [.150, .285, .05], h + [.185, .385, .09]], [.052, .036, .036], ['head', 'earL', 'earL'], .04, 'stalk', mirror=True)
    c.ball(h + [.190, .415, .10], (.088, .088, .088), 'earL', .02, 'ball', mirror=True)
    # Arms of a wrestler.
    c.chain([(.25, .60, .22), (.45, .56, .24), (.50, .50, .30)], [.105, .105, .090], ['frontL', 'frontL', 'frontLb'], .05, 'skin', mirror=True)
    c.cone((.50, .50, .30), (.505, .44, .47), .098, .075, 'frontLb', .05, 'skin', mirror=True)
    hold, along = np.array([.505, .435, .545]), unit(np.array([-.12, 1., .28]))
    joint(c, 'gripL', 'frontLb', hold)
    fist(c, hold, along, [.9, .0, .1], 'gripL', 1.25, mirror=True)

    fine = curve(at, 400)
    fat = np.interp(np.linspace(0, 1, 400), np.linspace(0, 1, N_), rad)

    from scipy.spatial import cKDTree
    tree = cKDTree(fine)

    def whorl(P):
        """Which turn of the shell a point is on: 0..1 along the tube, and where around it."""
        d, i = tree.query(P, 60)
        d = d - fat[i]
        j = d.argmin(1)[:, None]
        i = np.take_along_axis(i, j, 1)[:, 0]
        return i / (len(fine) - 1), np.take_along_axis(d, j, 1)[:, 0], i

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = k.x, k.y, P[:, 2]
        n = noise(P, 6) * .55 + noise(P, 18) * .45
        t, d, i = whorl(P)
        high = ((P - fine[i]) @ axis) / fat[i]
        isshell = k.on('shell', 'spike', soft=.012, rough=0) * (k.near('skin', 'foot') > .0)
        col = mix(np.tile(rgb('#2e7d6c'), (len(P), 1)), rgb('#c98a3a'), smooth(-.2, .75, np.sin(high * 9 + n * 1.5)) * .85)
        col = mix(col, rgb('#173f46'), smooth(.45, .75, noise(P * 1.0 + 5, 5)) * .6)
        grow = np.sin(t * 330 + n * 3)
        col = mix(col, rgb('#f0dcae'), smooth(.55, .95, grow) * .30)
        col = mix(col, rgb('#123036'), smooth(.55, .95, -high) * .7)
        col = mix(col, rgb('#f3e2bd'), k.on('spike', soft=.02, rough=0) * smooth(.02, .10, d))
        moss = smooth(.55, .72, noise(P + 2, 7)) * smooth(.45, .95, N[:, 1])
        col = mix(col, rgb('#6fae3a'), moss * .75)
        flesh = mix(np.tile(rgb('#ef8a5a'), (len(P), 1)), rgb('#b8443e'), smooth(.45, .75, n) * .55 + smooth(.4, -.6, N[:, 1]) * .35)
        flesh = mix(flesh, rgb('#ffd29a'), smooth(.2, .9, N[:, 2]) * smooth(.75, .45, y) * .6)
        dots = smooth(.68, .76, noise(P + 11, 15)) * smooth(-.1, .5, N[:, 1])
        flesh = mix(flesh, rgb('#7a1f45'), dots * .8)
        foot = k.on('foot', soft=.03, rough=0)
        flesh = mix(flesh, rgb('#7b3a6a'), foot * smooth(.20, .06, y) * .8)
        flesh = mix(flesh, rgb('#ffc58a'), foot * smooth(.06, .035, y) * .0)
        flesh = mix(flesh, rgb('#fff1d8'), k.on('ball', soft=.012, rough=0))
        m = c.near(P, 'mouth')
        flesh = mix(flesh, rgb('#8a1730'), smooth(.022, .004, m))
        flesh = mix(flesh, rgb('#3a0618'), smooth(.004, -.01, m) * smooth(.23, .13, z - h[2]))
        c.memo_tones = np.zeros(len(P)), np.zeros(len(P))
        return mix(flesh, col, isshell)

    def relief(c, P, N, F):
        t, d, i = whorl(P)
        s = smooth(.015, 0, c.near(P, 'shell')) * (c.near(P, 'skin', 'foot') > .0)
        high = ((P - fine[i]) @ axis) / fat[i]
        return s * (np.sin(high * 26) * .006 + np.sin(t * 330) * .004 + (noise(P, 40) - .5) * .006) + (1 - s) * ((noise(P, 30) - .5) * .010 + (noise(P, 70) - .5) * .004)
    c.dress(paint, relief, triangles=8400, clump=lambda c, V, N: np.sin(np.arctan2(V[:, 0], V[:, 2] - .1) * 24) * .010 * smooth(.10, .04, V[:, 1]) * smooth(.02, 0, c.near(V, 'foot')))
    c.eye((.10, .10, 1), .068, .068, '#7de03c', '#c85a48', origin=h + [.190, .415, .10], slit=.7, roll=6, bulge=.16, bone='earL', only=('ball',))
    # The eyes are mirrored on the bone of one side: the twin gets its own.
    twin = c.parts[-1]
    twin['skin'] = np.zeros_like(twin['skin']); twin['skin'][:, c.bones.index('earR')] = 1
    m = h + [0, -.055, .205]
    for up, n, s in ((1, 8, 1.), (-1, 7, 1.15)):
        for i in range(n):
            a = (i / (n - 1) - .5) * 2.5
            d = np.array([np.sin(a), 0, np.cos(a) * .55])
            b = m + d * .190 + [0, up * .060, -.012]
            big = 1.7 if up < 0 and i in (1, n - 2) else 1.
            e = b + [0, -up * .062 * s * big, .012]
            c.pipe([b, (b + e) / 2 + [0, 0, .008], e], [.026 * s, .021 * s, .003], rgb('#fff0cf'), 'head', 6, 4, rough=.28)
    # The door of the shell, on its left arm: a spiral carved in mother of pearl.
    ctr, face_ = np.array([-.60, .47, .66]), unit(np.array([-.45, .06, .90]))
    s1 = unit(np.cross([0, 1, 0], face_)); s2 = np.cross(face_, s1)
    R, S_ = 15, 40
    rows, cols_ = [], []
    for i in range(R):
        r = i / (R - 1)
        a = np.linspace(0, 2 * np.pi, S_ + 1)[:-1]
        sp = np.sin(np.log(r * 6 + .55) * 6.2 - a)
        rim = 1 + .045 * np.cos(a * 11)
        rows.append(ctr + (np.cos(a)[:, None] * s1 * .335 + np.sin(a)[:, None] * s2 * .365) * (r * rim)[:, None] + face_ * (.085 * (1 - r ** 2) + .020 * sp * min(1, r * 4) * (r < .97))[:, None])
        base_ = mix(np.tile(rgb('#e9f2ea'), (S_, 1)), rgb('#e79bc0'), .5 + .5 * np.sin(a * 2 + r * 5))
        base_ = mix(base_, rgb('#7fd6d2'), smooth(.2, 1, np.sin(a * 3 - r * 7)) * .6)
        cols_.append(mix(base_, rgb('#2d5c5c'), smooth(-.45, -.95, sp) * .85) if r < .90 else np.tile(rgb('#7a4a2c'), (S_, 1)))
    rows.append(rows[-1] - face_ * .055); cols_.append(cols_[-1] * .7)
    rows.append(np.tile(ctr - face_ * .05, (S_, 1))); cols_.append(cols_[-1] * .5)
    V, T = grid(np.array(rows), True)
    T = facing(V, T, lambda m: np.where(((m - ctr) @ face_ < -.045)[:, None], -face_, face_ + (m - ctr) * 2))
    c.plain(V, T, np.concatenate(cols_), 'frontRb', rough=.16, metal=.15)
    # A club: the jaw of a swordfish... a post of the drowned gate, with nails.
    rod = lambda t: hold + along * t
    p = np.array([rod(t) for t in (-.20, .0, .25, .55, .80, .84)])
    V, T = tube(p, np.array([.034, .038, .060, .092, .100, .060]), 8)
    T = facing(V, T, lambda m: m - p[np.argmin(np.linalg.norm(m[:, None] - p[None], axis=2), 1)])
    c.plain(V, T, mix(np.tile(rgb('#7a2f26'), (len(V), 1)), rgb('#c94a34'), smooth(.45, .6, noise(V, 12))), 'gripL', rough=.7)
    for t in (.36, .70):
        r = np.interp(t, [.25, .55, .8], [.062, .094, .102])
        a = np.linspace(0, 2 * np.pi, 13)
        x1 = unit(np.cross(along, [0, 0, 1.])); x2 = np.cross(along, x1)
        c.pipe(rod(t) + (np.cos(a)[:, None] * x1 + np.sin(a)[:, None] * x2) * r, .017, rgb(GOLD_), 'gripL', 6, rough=.35, metal=.7)
        for j in range(5):
            d = x1 * np.cos(j * 1.2566 + t * 5) + x2 * np.sin(j * 1.2566 + t * 5)
            b = rod(t + .09) + d * r * .95
            c.pipe([b, b + d * .075 + along * .01], [.018, .001], rgb('#c9ced2'), 'gripL', 5, rough=.3, metal=.7)
    for (i, o, r) in ((9, (.6, .6, .2), .040), (20, (-.7, .5, .3), .034), (27, (.8, .3, -.2), .028)):
        d = unit(np.array(o))
        limpet(c, at[i] + d * rad[i] * .97, d, r, 'body')
    weed(c, at[12] + [-.20, .10, .12], 'body', .34, .036, seed=5, out_=(-.5, 0, .8))
    c.save(out, rough=.36, fuzz=.08)


ALL = dict(jelly=jelly, drowned=drowned, shark=shark, shell=shell)
if __name__ == '__main__':
    run(ALL, __name__)

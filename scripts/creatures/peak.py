"""
Monsters of the thunder peak, for a dungeon still to come: the wheel that burns, the stone lantern that walks, the beast of the storm, the iron rat.
Their lord, the serpent with eight heads, is in orochi.py.

    python scripts/creatures/peak.py out/ [name ...] [fast]        then        node scripts/creatures/pack.mjs out/*.glb
"""
from dread import *
from lords import cloth_relief
from pit import band, fang, open_hand, plate
from tide import weed

GOLD_, IRON = '#e0a83a', '#4b515c'


# --- burning wheel ----------------------------------------------------------------------------------------------------

def wheel(out):
    """Wanyudo: a wheel of the cart that took the wicked away. The coachman is still in the middle, and he is angrier than ever."""
    c = Beast('peak-wheel', 'wisp', 1.05)
    m = np.array([0, .86, 0])
    h = c.head = m + [0, 0, .06]
    # The wheel turns on the bone of the tail, the face stays where it is.
    c.skeleton(root=(0, 0, 0), body=m, head=m, eyes=h, tail=m)
    joint(c, 'jaw', 'head', m + [0, -.06, .02])
    R = .60
    n = 24
    at = lambda a, r, z=0.: m + np.array([np.sin(a) * r, np.cos(a) * r, z])
    for i in range(n):
        a, b = i / n * 2 * np.pi, (i + 1) / n * 2 * np.pi
        c.cone(at(a, R), at(b, R), .088, .088, 'tail', .012, 'rim', squash=((0, 0, 1), 1.0))
    for i in range(12):
        a = i / 12 * 2 * np.pi
        c.chain([at(a, .24), at(a, .40), at(a, R - .04)], [.036, .046, .036], ['tail'], .012, 'spoke')
        c.ball(at(a + .26, R, .0), (.030, .030, .112), 'tail', .012, 'nail')
    for i in range(12):
        a = (i + .5) / 12 * 2 * np.pi
        c.ball(at(a, R + .072), (.044, .044, .060), 'tail', .02, 'nail')
    # Fire all around it, bent by the run.
    rng = np.random.default_rng(7)
    for i in range(20):
        a = i / 20 * 2 * np.pi
        # Only the embers are sculpted: the tongues are living fire, added below.
        c.ball(at(a, R + .035), (.070, .060, .085), 'tail', .040, 'fire')
    # A round head: brow, cheeks, a nose like a potato, a mouth full of teeth.
    c.ball(m + [0, .015, .0], (.300, .310, .235), 'head', .05, 'skin')
    c.ball(h + [0, -.155, .090], (.215, .145, .150), 'head', .06, 'skin')
    c.chain([h + [.03, .095, .205], h + [.125, .125, .180], h + [.235, .200, .070]], [.050, .058, .020], ['head'], .035, 'skin', mirror=True)
    c.ball(h + [.165, -.045, .150], (.092, .075, .075), 'head', .04, 'skin', mirror=True)
    c.ball(h + [0, .0, .225], (.064, .056, .062), 'head', .03, 'nose')
    c.ball(h + [.050, -.012, .212], (.040, .034, .040), 'head', .02, 'nose', mirror=True)
    c.ball(h + [0, -.145, .200], (.158, .075, .110), 'head', .022, 'mouth', op=CUT)
    c.chain([h + [0, -.245, .190], h + [.10, -.228, .170], h + [.18, -.155, .090]], [.042, .040, .026], ['jaw'], .02, 'skin', mirror=True)
    c.ball(h + [.300, .0, -.02], (.042, .090, .055), 'head', .025, 'skin', turn=(0, 20, -8), mirror=True)
    # Brows, beard and what is left of his hair.
    for i, (x, l) in enumerate(((.075, .12), (.125, .17), (.175, .19), (.215, .17))):
        c.cone(h + [x, .125 + .10 * x, .195 - x * .35], h + [x + l * .85, .175 + l * .75, .150 - x * .5], .034, .004, 'head', .018, 'hair', mirror=True)
    for i in range(7):
        a = (i - 3) * .36
        b = h + np.array([np.sin(a) * .190, -.235 + .045 * abs(a), .125 * np.cos(a) + .02])
        c.cone(b, b + np.array([np.sin(a) * .13, -.15 - .035 * (i % 2), .035 * np.cos(a)]), .046, .004, 'jaw', .022, 'hair')
    for s_ in (1, -1):
        for i in range(3):
            c.cone(h + [.265 * s_, .10 - .075 * i, -.06], h + [(.36 + .03 * i) * s_, .17 - .10 * i, -.10], .050, .005, 'head', .03, 'hair')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = P.T
        q = P - m
        r, a = np.hypot(q[:, 0], q[:, 1]), np.arctan2(q[:, 0], q[:, 1])
        n_ = noise(P, 8) * .55 + noise(P, 22) * .45
        # Black lacquer, worn on the edges, on wood.
        grain = strands(P, unit(np.stack([np.cos(a), -np.sin(a), a * 0], 1)), .018, .3)
        wood = mix(np.tile(rgb('#5a2a22'), (len(P), 1)), rgb('#1f0f16'), smooth(.6, .3, grain))
        wood = mix(wood, rgb('#a85a34'), smooth(.62, .85, grain) * .7)
        joints = smooth(.030, .018, np.abs(((a / (2 * np.pi) * 12) % 1) - .5) * .5 * 1.0)
        wood = mix(wood, rgb('#14090f'), joints * (r > .5) * .9)
        ember = cracks(P, 8, .035, 2.)
        wood = mix(wood, rgb('#ff7a1e'), ember * .9)
        iron = smooth(.012, .006, np.abs(np.abs(z) - .058)) * (r > .52) * (r < .72)
        wood = mix(wood, rgb('#8a8f9a'), iron * .8)
        wood = mix(wood, rgb('#d9a441'), k.on('nail', soft=.006, rough=0))
        fire = smooth(.012, -.004, k.near('fire') - np.minimum(k.near('rim'), .06)) * (r > R - .02)
        t = smooth(R + .02, R + .36, r + (noise(P, 9) - .5) * .10)
        fl = mix(np.tile(rgb('#ffe06a'), (len(P), 1)), rgb('#ffa322'), smooth(.02, .30, t))
        fl = mix(fl, rgb('#ff5a1a'), smooth(.28, .62, t))
        fl = mix(fl, rgb('#c21a2a'), smooth(.62, 1., t))
        col = mix(wood, fl, fire)
        skin = smooth(.008, -.004, np.minimum(k.near('skin'), k.near('nose')) - np.minimum(k.near('spoke'), k.near('hair')) * .8)
        flesh = mix(np.tile(rgb('#e8543a'), (len(P), 1)), rgb('#8f1f2a'), smooth(.45, .8, n_) * .5 + smooth(.2, -.8, N[:, 1]) * .35)
        flesh = mix(flesh, rgb('#ff9a62'), smooth(.3, .95, N[:, 2] * .6 + N[:, 1] * .7) * .55)
        flesh = mix(flesh, rgb('#b3202e'), k.on('nose', soft=.015, rough=0) * .55)
        u = np.stack([np.abs(x), y, z], 1)
        for pts, w in (([(.055, -.03), (.115, -.085), (.165, -.165)], .011), ([(.03, .165), (.10, .205), (.16, .255)], .009), ([(.02, .205), (.08, .245), (.13, .285)], .008)):
            flesh = mix(flesh, rgb('#6a1220'), stroke(u * [1, 1, 0], [h * [1, 1, 0] + [p[0], p[1], 0] for p in pts], w, .006) * (z > .08) * .85)
        eye = np.linalg.norm((u - (h + [.112, .050, .165])) / [.095, .062, .12], axis=1)
        flesh = mix(flesh, rgb('#4a0d1c'), smooth(1.2, .8, eye) * .8)
        flesh = mix(flesh, rgb('#30060f'), smooth(.012, -.004, c.near(P, 'mouth')) * (z > .1))
        col = mix(col, flesh, skin * (r < .42))
        hair = smooth(.006, -.003, k.near('hair') - np.minimum(k.near('skin'), k.near('spoke')) * .9)
        col = mix(col, mix(np.tile(rgb('#f4ead8'), (len(P), 1)), rgb('#a08a86'), smooth(.55, .3, strands(P, F, .016, .2))), hair)
        c.memo_tones = np.zeros(len(P)), np.clip(fire * (1.0 - .45 * t) + ember * (1 - fire) * (1 - skin) * (1 - hair) * .8, 0, 1)
        return col

    def relief(c, P, N, F):
        q = P - m
        a = np.arctan2(q[:, 0], q[:, 1])
        w = smooth(.02, 0, c.near(P, 'rim', 'spoke'))
        return w * (strands(P, unit(np.stack([np.cos(a), -np.sin(a), a * 0], 1)), .018, .3) - .5) * .014 + smooth(.02, 0, c.near(P, 'hair')) * (strands(P, F, .016, .2) - .5) * .018 + (noise(P, 45) - .5) * .004
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=9200, sigma=.02)
    c.eye((.50, .215, .84), .066, .052, '#ffe23a', '#8f1f2a', origin=m, slit=.35, roll=16, bulge=.25, only=('skin',))
    for i in range(34):
        a = i / 34 * 2 * np.pi
        l = (.24, .46, .30, .38)[i % 4] + .10 * rng.random()
        z = (.050, -.045, .0)[i % 3]
        c.fire([at(a, R + .02, z), at(a - .10, R + .05 + l * .36, z * 1.4), at(a - .27, R + .06 + l * .74, z * .9), at(a - .50, R + .05 + l * 1.05, z * .3)],
               [.066, .088, .056, .003], ('#fff0a0', '#ff9a22', '#e02a14'), 'tail', 7, 8)
    mo = h + [0, -.145, .195]
    for up, n2, s, bone in ((1, 8, 1., 'head'), (-1, 7, 1.05, 'jaw')):
        for i in range(n2):
            a = (i / (n2 - 1) - .5) * 2.3
            b = mo + np.array([np.sin(a) * .145, up * .066, np.cos(a) * .060])
            big = 1.9 if (up < 0 and i in (1, n2 - 2)) else 1.
            e = b + [0, -up * .050 * s * big, .010]
            c.pipe([b, (b + e) / 2 + [0, 0, .008], e], [.021, .018, .003], rgb('#fff1cf'), 'head' if bone == 'head' else 'jaw', 5, 4, rough=.3)
    # Behind him the hub: bronze, with its pin.
    lathe(c, m + [0, 0, -.185], (0, 0, -1), [(0, .16), (.040, .16), (.050, .10), (.150, .085), (.205, .045), (.235, .03), (.235, -.06), (0, -.06)],
          np.array([rgb('#ffe39a'), rgb('#ffd777'), rgb('#8a5a20'), rgb('#e0a83a'), rgb('#b57a26'), rgb('#ffd777'), rgb('#7a4a18'), rgb('#7a4a18')]), 'tail', 20, rough=.3, metal=.65)
    c.save(out, rough=.55, fuzz=.05)


# --- stone lantern ----------------------------------------------------------------------------------------------------

def statue(out):
    """A lantern of the path to the peak. For three hundred years nobody lit it; then it lit by itself, and stood up."""
    c = Beast('peak-statue', 'sitter', 1.20)
    h = c.head = np.array([0, 1.20, .03])
    c.skeleton(root=(0, 0, 0), body=(0, .44, 0), head=(0, .98, .0), eyes=h, backL=(.17, .40, 0), backLb=(.185, .22, .02), frontL=(.36, .88, .0), frontLb=(.54, .62, .06))
    q4 = (0, 45, 0)
    # The lantern: a box with windows under a roof that curls up at its corners.
    c.gon((0, 1.015, .02), .235, .045, .255, 6, 'head', .010, 'stone', round=.018)
    c.gon((0, 1.185, .02), .200, .145, .215, 6, 'head', .010, 'stone', round=.022)
    c.gon((0, 1.225, .02), .150, .115, .150, 6, 'head', .004, 'hollow', op=CUT, round=.02)
    for i, (x, y, w, hh) in enumerate(((.085, 1.205, .055, .050), (-.085, 1.205, .055, .050))):
        c.ball((x, y, .215), (w, hh, .09), 'head', .008, 'window', op=CUT)
    c.ball((0, 1.095, .235), (.115, .030, .09), 'head', .010, 'window', op=CUT)
    for s_ in (1, -1):
        c.ball((.235 * s_, 1.185, -.06), (.08, .062, .062), 'head', .01, 'window', op=CUT)
    c.gon((0, 1.395, .02), .405, .075, .130, 6, 'head', .010, 'roof', round=.022)
    for i in range(6):
        a = (i + .5) * np.pi / 3
        d = np.array([np.sin(a), 0, np.cos(a)])
        c.chain([d * .33 + [0, 1.345, .02], d * .445 + [0, 1.345, .02], d * .500 + [0, 1.415, .02]], [.045, .042, .026], ['head'], .02, 'roof')
    c.gon((0, 1.485, .02), .115, .030, .095, 6, 'head', .012, 'stone', round=.012)
    c.chain([(0, 1.53, .02), (0, 1.60, .02), (0, 1.70, .02)], [.070, .082, .012], ['head'], .02, 'stone')
    # Brows cut in the stone.
    c.chain([(.03, 1.245, .225), (.10, 1.270, .215), (.175, 1.315, .145)], [.026, .030, .018], ['head'], .012, 'stone', mirror=True)
    # A chest, a waist, hips: blocks one on the other.
    c.gon((0, .81, .0), .245, .150, .335, 6, 'body', .012, 'stone', turn=(0, 30, 0), round=.040)
    c.ball((.0, .84, .155), (.235, .125, .14), 'body', .03, 'stone')
    c.gon((0, .595, .0), .215, .075, .195, 6, 'body', .010, 'stone', turn=(0, 0, 0), round=.030)
    c.gon((0, .475, .0), .265, .065, .245, 6, 'body', .010, 'stone', turn=(0, 30, 0), round=.030)
    # Arms of rock, too big for it.
    c.gon((.415, .885, .0), .130, .115, .165, 4, 'frontL', .012, 'stone', turn=(6, 20, 14), round=.045, mirror=True)
    c.gon((.505, .715, .035), .095, .085, .105, 6, 'frontL', .02, 'stone', turn=(-14, 0, 22), round=.030, mirror=True)
    c.gon((.575, .500, .125), .165, .145, .115, 4, 'frontLb', .012, 'stone', turn=(-22, 28, 10), round=.050, mirror=True)
    c.gon((.600, .315, .205), .135, .080, .150, 4, 'frontLb', .012, 'stone', turn=(-22, 20, 10), round=.045, mirror=True)
    for i in range(3):
        c.gon((.545 + i * .070, .250, .300 - abs(i - 1) * .012), .034, .060, .036, 4, 'frontLb', .006, 'stone', turn=(-34, 10 * (i - 1), 6), round=.016, mirror=True)
    c.gon((.475, .300, .265), .032, .055, .036, 4, 'frontLb', .008, 'stone', turn=(-20, 0, -28), round=.016, mirror=True)
    # Legs like the feet of a lantern.
    c.gon((.175, .345, .0), .100, .095, .120, 4, 'backL', .012, 'stone', turn=(0, 12, 4), round=.030, mirror=True)
    c.gon((.190, .175, .015), .135, .085, .100, 4, 'backLb', .012, 'stone', turn=(0, 10, 2), round=.032, mirror=True)
    c.gon((.200, .055, .045), .165, .058, .145, 4, 'backLb', .010, 'stone', turn=(0, 8, 0), round=.030, mirror=True)

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = P.T
        n = noise(P, 6) * .5 + noise(P, 17) * .5
        speck = noise(P, 85)
        col = mix(np.tile(rgb('#a7aaa6'), (len(P), 1)), rgb('#6d7480'), smooth(.35, .75, n) * .75)
        col = mix(col, rgb('#d8d6c8'), smooth(.62, .85, speck) * .45)
        col = mix(col, rgb('#3e434f'), smooth(.36, .15, speck) * .55)
        col = mix(col, rgb('#d9d2bb'), smooth(.4, 1, N[:, 1]) * .30)
        # Rain has run down it for centuries.
        streak = strands(P * [1, .25, 1], np.tile(DOWN, (len(P), 1)), .03, .25)
        col = mix(col, rgb('#4d525c'), smooth(.55, .85, streak) * smooth(.4, -.1, np.abs(N[:, 1])) * .5)
        lichen = smooth(.63, .69, noise(P + 5, 13)) * smooth(-.4, .3, N[:, 1])
        col = mix(col, rgb('#d9b95a'), lichen * .55)
        m_ = noise(P + 2, 5) * .6 + noise(P + 2, 16) * .4
        moss = smooth(.50, .60, m_) * smooth(.25, .75, N[:, 1])
        moss = np.maximum(moss, smooth(.54, .64, m_) * smooth(.30, .05, y) * .8)
        col = mix(col, mix(np.tile(rgb('#5f9a34'), (len(P), 1)), rgb('#a9cf4a'), smooth(.4, .8, noise(P, 40))), moss)
        crack = cracks(P, 4.2, .013, 7.) * smooth(.50, .60, noise(P + 21, 2.6))
        col = mix(col, rgb('#ffb030'), crack * .95)
        hot = smooth(.010, -.004, np.minimum(c.near(P, 'window'), c.near(P, 'hollow'))) * (y > 1.03) * (y < 1.36)
        col = mix(col, rgb('#ffcf5a'), hot * .92)
        # An old word cut on the chest, painted red: light.
        q = np.stack([x, y - .800], 1)
        ink = np.zeros(len(P))
        for a, b in (((0, .085), (0, .035)), ((-.050, .070), (-.028, .038)), ((.050, .070), (.028, .038)), ((-.075, .022), (.075, .022)), ((-.018, .015), (-.030, -.040)), ((-.030, -.040), (-.068, -.068)), ((.018, .015), (.022, -.052)), ((.022, -.052), (.070, -.058)), ((.070, -.058), (.072, -.030))):
            ink = np.maximum(ink, stroke(np.stack([q[:, 0], q[:, 1], x * 0], 1), [np.array([*a, 0]), np.array([*b, 0])], .0115, .003, both=False))
        ink = ink * (N[:, 2] > .3) * (z > .1)
        col = mix(col, rgb('#c4202c'), ink * .92)
        c.memo_ink = ink
        c.memo_tones = np.zeros(len(P)), np.clip(hot * 1.0 + crack * .9, 0, 1)
        return col

    def relief(c, P, N, F):
        chips = noise(P, 11)
        q = np.stack([P[:, 0], P[:, 1] - .800], 1)
        return (noise(P, 40) - .5) * .010 + (noise(P, 90) - .5) * .006 - smooth(.62, .75, chips) * .010 - cracks(P, 4.2, .013, 7.) * smooth(.50, .60, noise(P + 21, 2.6)) * .008
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=8800, sigma=.012, clump=lambda c, V, N: (noise(V, 14) - .5) * .018)
    # The fire inside it: what looks at you.
    c.blob((0, 1.185, .03), (.125, .130, .115), rgb('#ff8a1e'), 'head', 9, 12, glow=1.)
    for s_ in (1, -1):
        c.blob((.085 * s_, 1.205, .140), (.050, .044, .030), rgb('#ffd44a'), 'head', 8, 11, glow=1.)
        c.blob((.080 * s_, 1.200, .166), (.018, .024, .012), rgb('#7a1a10'), 'head', 6, 8, rough=.4)
    c.pipe(curve([(0, 1.24, .02), (.02, 1.33, .02), (-.01, 1.40, .02)], 5), [.07, .05, .01], rgb('#ffd44a'), 'head', 7, glow=1.)
    # A sacred rope around its waist, papers, a red bib like the guardians of the road, offerings that people still leave.
    ring = body_ring(c, .600, .030, 26)
    cord(c, ring, .042, '#ead7a0', 'body', 12, 60, '#8a6428', 8)
    for i in (2, 9, 17, 24):
        q = ring[i]
        f = unit(q * [1, 0, 1])
        shide(c, q + f * .045 + [0, -.02, 0], 'body', .18, .060, f, lean=.05, steps=3)
    rows = []
    for t in np.linspace(0, 1, 7):
        w = .235 - .05 * t ** 2
        line = []
        for v in np.linspace(-1, 1, 11):
            y = .975 - .035 * abs(v) - (.235 - .11 * v * v) * t
            q = c.on_body(np.array([[w * v, y, 0]]), np.array([[v * .35, .05, 1.]]), .014 + .012 * t, .8, ())[0]
            line.append(q)
        rows.append(line)
    A = np.array(rows)
    VA, TA = grid(A); VB, TB = grid(A - [0, 0, .012])
    V = np.concatenate([VA, VB]); T = np.concatenate([facing(VA, TA, lambda m: m * 0 + [0, 0, 1.]), facing(VB, TB, lambda m: m * 0 - [0, 0, 1.]) + len(VA)])
    # The word stays in sight: the bib is torn, half of it is left.
    keep = np.tile(np.repeat(np.linspace(0, 1, 7), 11), 2)
    side = np.tile(np.tile(np.linspace(-1, 1, 11), 7), 2)
    gone = (side[T].mean(1) > .05 + .10 * np.sin(keep[T].mean(1) * 14)) | (side[T].mean(1) < -.99)
    c.plain(V, T[gone == 0], mix(np.tile(rgb('#c9252f'), (len(V), 1)), rgb('#5c0f1c'), smooth(.5, 1, keep)), 'body', rough=.95) if False else None
    c.pipe([c.on_body(np.array([[0, y_, 0]]), np.array([[np.sin(a), 0, np.cos(a)]]), .012, .8, ('roof',))[0] for a, y_ in ((-1.2, .99), (-.8, .965), (-.4, .945), (0, .935), (.4, .945), (.8, .965), (1.2, .99))], .024, rgb('#c9252f'), 'body', 7, 12, rough=.9)
    for i, a in enumerate((-.55, -.28, 0, .28, .55)):
        q = c.on_body(np.array([[0, .935 + .02 * abs(a), 0]]), np.array([[np.sin(a), 0, np.cos(a)]]), .030, .8, ('roof',))[0]
        c.blob(q + [0, -.022, 0], (.026, .026, .026), rgb('#e0a83a'), 'body', 7, 9, rough=.3, metal=.7)
    # A sparrow's nest on one shoulder... and a small jizo hat of snow it never took off.
    b = np.array([-.435, 1.005, -.01])
    lathe(c, b, (-.12, 1, 0), [(0, -.02), (.085, -.02), (.112, .035), (.098, .050), (.060, .020), (0, .012)], np.array([rgb('#6b4a2c'), rgb('#7a5632'), rgb('#a57c48'), rgb('#b88c54'), rgb('#5a3c22'), rgb('#5a3c22')]), 'frontR', 14, wob=lambda a, i: 1 + .06 * np.sin(a * 7 + i), rough=.95)
    for i in range(3):
        a = i * 2.09
        c.blob(b + [np.sin(a) * .032 - .004, .038, np.cos(a) * .032], (.022, .028, .022), rgb('#e9f2ea'), 'frontR', 7, 9, rough=.5)
    for i in range(10):
        a = i * 2.4
        d = np.array([np.sin(a), .1 + .35 * np.sin(i * 1.7), np.cos(a)])
        c.pipe([b + d * .075, b + d * .150], [.006, .002], rgb('#a57c48'), 'frontR', 4, rough=.95)
    # Ferns in the cracks.
    for at_, o in (((.30, 1.00, -.12), (.4, .9, -.4)), ((-.20, .53, .16), (-.4, .3, .9)), ((.62, .62, .06), (.9, .5, .1)), ((-.12, 1.45, -.06), (-.4, .9, -.3))):
        for j in range(4):
            d = unit(np.array(o) + np.array([np.sin(j * 1.9), .2, np.cos(j * 1.9)]) * .55)
            bone = 'frontLb' if at_[0] > .5 else 'head' if at_[1] > 1.3 else 'body'
            c.leaf(at_, np.array(at_) + d * (.13 + .03 * (j % 2)), .020, np.cross(d, [.3, .1, 1]), rgb('#4f9a3a') * (.85 + .12 * j), bone, 5, bend=-.16, thick=.003, edge='#b5dc5a', across=(-1, 0, 1), rough=.8)
    c.save(out, rough=.88, fuzz=0.)


# --- beast of the storm -----------------------------------------------------------------------------------------------

def thunder(out):
    """Raiju falls with the lightning and runs until the next one. It sleeps in navels, they say."""
    c = Beast('peak-thunder', 'paws', .92)
    h = c.head = np.array([0, 1.06, .72])
    c.skeleton(root=(0, 0, 0), body=(0, .72, .10), head=(0, .92, .42), eyes=h, tail=(0, .80, -.52), tip=(0, 1.02, -.80), end=(0, 1.02, -1.12), earL=(.14, 1.26, .62), frontL=(.21, .66, .30), frontLb=(.225, .34, .30), backL=(.18, .62, -.40), backLb=(.20, .34, -.54))
    joint(c, 'jaw', 'head', h + [0, -.06, .04])
    # High shoulders, thin waist: made to jump.
    c.chain([(0, .76, .30), (0, .74, .06), (0, .70, -.20), (0, .72, -.46)], [.275, .235, .175, .200], ['body'], .10, 'body')
    c.ball((0, .60, .30), (.195, .22, .20), 'body', .10, 'body')
    c.cone((0, .84, .34), h - [0, .05, .16], .215, .170, ('body', 'head'), .10, 'body')
    c.chain([(.19, .74, .30), (.225, .52, .24), (.225, .32, .30), (.23, .10, .32)], [.150, .115, .085, .078], ['frontL', 'frontL', 'frontLb', 'frontLb'], .06, 'leg', mirror=True)
    c.ball((.155, .66, -.42), (.125, .205, .185), 'backL', .08, 'leg', turn=(14, 0, 0), mirror=True)
    c.chain([(.19, .52, -.38), (.205, .36, -.58), (.205, .10, -.50)], [.115, .072, .066], ['backL', 'backLb', 'backLb'], .05, 'leg', mirror=True)
    for z, b, r in ((.37, 'frontLb', 1.15), (-.46, 'backLb', 1.)):
        c.ball((.222, .062, z), (.098 * r, .062, .120 * r), b, .03, 'paw', mirror=True, flow=(0, -.2, 1))
        for i in range(3):
            c.ball((.222 + (i - 1) * .060 * r, .050, z + .115 * r), (.034, .040, .045), b, .018, 'paw', mirror=True)
    # Sparks for spurs.
    for z, b, y0 in ((.24, 'frontLb', .20), (-.55, 'backLb', .24)):
        for i in range(4):
            a = np.pi + (i - 1.5) * .75
            d = np.array([np.sin(a), 0, np.cos(a)])
            c.cone(np.array([.222, y0, z + .06]) + d * .045, np.array([.222, y0 + .10 + .05 * (i % 2), z + .06]) + d * .19, .044, .004, b, .025, 'spur', mirror=True)
    # A long skull, all jaws.
    c.ball(h, (.205, .175, .215), 'head', .08, 'head')
    c.chain([h + [0, -.010, .12], h + [0, -.030, .30], h + [0, -.040, .40]], [.125, .100, .078], ['head'], .05, 'muzzle', squash=((0, 1, 0), .80))
    c.chain([h + [0, -.115, .06], h + [0, -.150, .24], h + [0, -.150, .345]], [.095, .072, .055], ['jaw'], .025, 'jaw', squash=((0, 1, 0), .70))
    c.ball(h + [0, -.098, .27], (.115, .022, .175), 'head', .012, 'mouth', op=CUT)
    c.ball(h + [0, .010, .465], (.046, .034, .030), 'head', .015, 'nose')
    c.cone(h + [.045, .085, .150], h + [.145, .120, .060], .042, .040, 'head', .03, 'head', mirror=True)
    c.cone(h + [.115, .125, -.06], h + [.225, .400, -.175], .080, .008, 'earL', .03, 'ear', squash=(unit(np.array([-.25, .1, 1])), .42), mirror=True)
    c.cone(h + [.120, .160, -.03], h + [.205, .345, -.115], .044, .006, 'earL', .010, 'inner', op=CUT, squash=(unit(np.array([-.25, .1, 1])), .42), mirror=True)
    # Mane: locks like the rays of a drawing of thunder.
    rng = np.random.default_rng(6)
    for row, (n, y0, z0, r0, l, back) in enumerate(((7, .12, -.05, .150, .36, .30), (9, .00, -.13, .185, .44, .45), (9, -.12, -.24, .205, .42, .70))):
        for i in range(n):
            a = (i / (n - 1) - .5) * (4.0 + row * .25)
            d = np.array([np.sin(a), np.cos(a), 0])
            b = h + [0, y0 * .4, z0] + d * r0 * [1, 1, 1]
            e = b + unit(d + [0, .10, -back]) * l * (.8 + .35 * rng.random())
            mid = (b + e) / 2 + d * .035
            c.chain([b, mid, e], [.070, .046, .003], ['head' if row < 2 else 'body'], .030, 'mane')
    for i in range(6):
        z = .10 - i * .125
        c.cone((0, .93 - .02 * i, z), (0, 1.10 - .035 * i + .03 * (i % 2), z - .14), .066, .005, 'body', .03, 'mane')
    # The tail is a bolt.
    q = [(0, .80, -.52), (0, 1.12, -.68), (0, .98, -.86), (0, 1.30, -1.06), (0, 1.12, -1.20), (0, 1.38, -1.50)]
    c.chain(q, [.085, .090, .080, .078, .060, .004], ['tail', 'tip', 'tip', 'end', 'end', 'end'], .012, 'bolt', squash=((1, 0, 0), .55))

    def paint(c, P, N, F):
        k = Coat(c, P, N, F, lock=.045)
        x, y, z = k.x, k.y, P[:, 2]
        n = noise(P, 5)
        col = mix(np.tile(rgb('#3d5fd0'), (len(P), 1)), rgb('#1c2570'), smooth(.35, .75, n) * .55 + smooth(-.1, .9, N[:, 1]) * .45)
        col = mix(col, rgb('#6f9bff'), smooth(.55, .85, k.lock) * .45)
        pale = np.maximum(k.spot(np.array([0, .52, .30]), (.17, .24, .34), .25, .8) * (N[:, 1] < .35), k.on('jaw', soft=.02))
        pale = np.maximum(pale, k.on('muzzle', soft=.03) * smooth(h[1] + .01, h[1] - .06, y))
        col = mix(col, rgb('#e6eeff'), pale * .92)
        col = mix(col, rgb('#141a48'), k.on('paw', soft=.05) * .9 + k.on('leg', soft=.02) * smooth(.36, .20, y) * .6)
        # Bolts in its fur: they light up.
        q = np.stack([x, y, z], 1)
        hot = np.zeros(len(P))
        for pts, r in (([(.24, .96, .34), (.28, .78, .20), (.255, .82, .10), (.26, .60, .02)], .030), ([(.18, .88, -.02), (.20, .72, -.12), (.185, .77, -.19), (.18, .58, -.27)], .024),
                       ([(.20, .88, -.36), (.27, .68, -.40), (.265, .73, -.48), (.25, .48, -.52)], .028), ([(.32, .62, .30), (.315, .46, .33), (.31, .50, .25), (.305, .30, .31)], .022),
                       ([(.27, .46, -.52), (.27, .32, -.60), (.27, .35, -.52), (.27, .20, -.52)], .018),
                       ([h + [.045, .165, .13], h + [.07, .115, .19], h + [.03, .11, .20], h + [.05, .05, .24]], .012)):
            hot = np.maximum(hot, zig(q, pts, r))
        hot = hot * (1 - k.on('mane', soft=.01, rough=.1) * (y > .9))
        col = mix(col, rgb('#ffe95a'), hot)
        mane = k.on('mane', soft=.02, rough=.2)
        mid = h + [0, 0, -.12]
        far = np.where(z > .12, np.linalg.norm(P - mid, axis=1), .30 + (y - .95) * 1.2)
        tip = smooth(.32, .60, far + (k.lock - .5) * .12)
        ray = mix(np.tile(rgb('#2a3aa0'), (len(P), 1)), rgb('#58d0ff'), smooth(.05, .55, tip))
        ray = mix(ray, rgb('#fffbd0'), smooth(.60, 1, tip))
        col = mix(col, ray, mane)
        spur = k.on('spur', soft=.015, rough=.1)
        st = smooth(.05, .19, np.minimum(np.hypot(x - .222, z - .30), np.hypot(x - .222, z + .49)))
        col = mix(col, mix(np.tile(rgb('#58d0ff'), (len(P), 1)), rgb('#fffbd0'), st), spur * st)
        bolt = k.on('bolt', soft=.012, rough=0) * (z < -.50)
        t = smooth(-.55, -1.35, z)
        col = mix(col, mix(mix(np.tile(rgb('#58d0ff'), (len(P), 1)), rgb('#fff27a'), smooth(.1, .5, t)), rgb('#fffef0'), smooth(.6, 1, t)), bolt * smooth(.0, .12, t))
        col = mix(col, rgb('#7be0ff'), k.on('inner', soft=.01, rough=.1))
        col = mix(col, rgb('#0e1030'), k.on('nose', soft=.006, rough=0))
        col = mix(col, rgb('#10123a'), smooth(.012, .002, c.near(P, 'mouth')) * (z > h[2] + .05))
        col = mix(col, rgb('#10123a'), stroke(q, [h + [.050, .035, .22], h + [.115, .070, .15], h + [.185, .110, .02]], .034, .012) * .9)
        c.memo_tones = np.zeros(len(P)), np.clip(hot * 1.0 + mane * smooth(.35, 1, tip) * .85 + spur * st * .8 + bolt * smooth(0, .3, t), 0, 1)
        return k.grain(col, .9)
    c.dress(paint, fur_relief(.007, .016, short=('muzzle', 'paw', 'jaw')), lambda c, P, N, F: c.memo_tones, triangles=8600, clump=fur_clump(.022, bare=('muzzle', 'nose', 'jaw', 'paw', 'bolt')))
    c.eye((.50, .20, .86), .056, .046, '#fff06a', '#141a48', slit=.75, roll=24, only=('head', 'muzzle'))
    for i in range(7):
        a = i / 6
        for up, bone in ((1, 'head'), (-1, 'jaw')):
            z = .16 + .24 * a
            xw = (.098 - .035 * a)
            y0 = -.082 if up > 0 else -.128
            l = (.075 if i in (5,) else .038) if up > 0 else (.062 if i == 5 else .032)
            b = h + [xw, y0, z]
            fang(c, b, b + [.004, -up * l, .006], .012 if l < .05 else .016, bone)
    # Drums of the god of thunder on a hoop: the voice of the storm.
    ctr = np.array([0, .86, -.06])
    a = np.linspace(-.62 * np.pi, .62 * np.pi, 27)
    hoop = ctr + np.stack([np.sin(a) * .56, np.cos(a) * .56, a * 0 - .02], 1)
    c.pipe(hoop, .020, rgb('#b3262e'), 'body', 7, rough=.35)
    for i, v in enumerate(np.linspace(-.55 * np.pi, .55 * np.pi, 5)):
        d = np.array([np.sin(v), np.cos(v), 0])
        q = ctr + d * .56 + [0, 0, -.02]
        prof = [(0, .072), (.074, .072), (.090, .055), (.098, 0), (.090, -.055), (.074, -.072), (0, -.072)]
        cols = np.array([rgb('#fbf1d8'), rgb('#f3e2b8'), rgb(GOLD_), rgb('#c22a2e'), rgb(GOLD_), rgb('#f3e2b8'), rgb('#fbf1d8')])
        lathe(c, q, (0, 0, 1), prof, cols, 'body', 16, rough=.5)
        # Three commas, the sign of thunder.
        for j in range(3):
            b = j * 2.0944 + .4
            for s_ in (1, -1):
                c.blob(q + [np.sin(b) * .032, np.cos(b) * .032, .073 * s_], (.017, .017, .005), rgb('#23285e'), 'body', 5, 8, rough=.6)
    front = c.collar((0, .90, .44), (0, .72, .69), 'body', '#8f1d2c', .032, True, ('mane', 'ear', 'jaw', 'leg'), .012)
    c.save(out)


def zig(q, pts, r):
    """A bolt: straight pieces with sharp corners, thin at both ends."""
    p = np.asarray(pts, float)
    best = np.zeros(len(q))
    n = len(p) - 1
    for i in range(n):
        a, b = p[i], p[i + 1]
        t = np.clip(((q - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
        w = r * (1 - (i + t) / n * .85)
        best = np.maximum(best, smooth(w + .004, w - .003, np.linalg.norm(q - a - t[:, None] * (b - a), axis=1)))
    return best


# --- iron rat ---------------------------------------------------------------------------------------------------------

def rat(out):
    """Tesso: a monk they lied to starved himself, and came back with teeth of iron to eat the sutras of the others."""
    c = Beast('peak-rat', 'sitter', 1.05)
    h = c.head = np.array([0, .98, .36])
    c.skeleton(root=(0, 0, 0), body=(0, .36, -.02), head=(0, .84, .16), eyes=h, tail=(0, .22, -.30), tip=(0, .10, -.66), end=(.10, .16, -1.00), backL=(.15, .26, .02), backLb=(.19, .13, .06), frontL=(.23, .74, .14), frontLb=(.40, .58, .26), earL=(.15, 1.14, .24))
    joint(c, 'jaw', 'head', h + [0, -.07, .06])
    # Bent under the robe.
    c.chain([(0, .24, -.02), (0, .46, -.10), (0, .68, -.08), (0, .82, .06)], [.265, .280, .245, .190], ['body'], .08, 'robe')
    for i in range(13):
        a = i / 13 * 2 * np.pi
        d = np.array([np.sin(a), 0, np.cos(a)])
        c.cone(d * [.22, 0, .22] + [0, .30, -.04], d * [.315, 0, .32] + [0, .065 + .02 * (i % 2), -.04], .085, .050, 'body', .05, 'robe', squash=(d, .6))
    c.cone((0, .80, .06), h - [0, .02, .10], .165, .150, ('body', 'head'), .08, 'fur')
    c.ball((.185, .050, .185), (.075, .046, .135), 'backLb', .03, 'foot', mirror=True)
    for i in range(3):
        c.cone((.185 + (i - 1) * .045, .042, .28), (.185 + (i - 1) * .068, .030, .375), .026, .016, 'backLb', .012, 'foot', mirror=True)
    # Sleeves, hands of a thief.
    c.chain([(.19, .75, .12), (.32, .64, .18), (.40, .58, .28)], [.105, .110, .125], ['frontL', 'frontL', 'frontLb'], .05, 'sleeve', mirror=True)
    c.cone((.38, .56, .22), (.40, .38, .20), .095, .035, 'frontLb', .05, 'sleeve', squash=((1, 0, 0), .55), mirror=True)
    c.ball((.415, .585, .385), (.085, .085, .055), 'frontLb', .015, 'cuff', op=CUT, mirror=True)
    c.chain([(.40, .585, .28), (.43, .600, .43)], [.050, .042], ['frontLb'], .012, 'fur', mirror=True)
    hold, along = np.array([.455, .605, .505]), unit(np.array([-.05, 1., .16]))
    joint(c, 'gripL', 'frontLb', hold)
    fist(c, hold, along, [.9, .05, -.35], 'gripL', .92, 'skin', claw='#7d8794')
    open_hand(OneSide(c), (-.435, .600, .455), (-.10, .55, .75), (.8, .2, 0), 'frontRb', 1.20, 'skin', claws='#7d8794')
    # A long head, round ears with a bite missing.
    c.ball(h, (.185, .165, .205), 'head', .06, 'fur')
    c.chain([h + [0, -.020, .12], h + [0, -.050, .27], h + [0, -.060, .37]], [.125, .088, .052], ['head'], .05, 'muzzle')
    c.ball(h + [.095, -.055, .12], (.080, .070, .100), 'head', .04, 'fur', mirror=True)
    c.ball(h + [0, -.045, .425], (.036, .030, .028), 'head', .012, 'nose')
    c.chain([h + [0, -.135, .10], h + [0, -.165, .22], h + [0, -.160, .29]], [.080, .056, .036], ['jaw'], .02, 'muzzle')
    c.ball(h + [0, -.118, .26], (.066, .026, .12), 'head', .010, 'mouth', op=CUT)
    c.ball(h + [.165, .185, -.10], (.120, .130, .032), 'earL', .03, 'ear', turn=(6, 22, -22), mirror=True)
    c.ball(h + [.172, .185, -.060], (.082, .092, .030), 'earL', .012, 'inner', op=CUT, turn=(6, 22, -22), mirror=True)
    c.ball(h + [.275, .285, -.115], (.040, .036, .06), 'earL', .008, 'inner', op=CUT)
    for x, y, l in ((.155, -.06, .11), (.150, -.11, .10), (.160, .0, .08)):
        c.cone(h + [x * .85, y, .02], h + [x + l, y - .05, -.10], .045, .004, 'head', .03, 'fur', mirror=True)
    # A tail in rings, like a chain.
    c.chain([(0, .24, -.24), (.02, .11, -.46), (.0, .055, -.68), (.08, .10, -.90), (.14, .28, -1.06), (.10, .46, -1.08)], [.075, .064, .054, .044, .034, .012], ['tail', 'tail', 'tip', 'end', 'end', 'end'], .03, 'tail')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F, lock=.04)
        x, y, z = P.T
        n = noise(P, 6) * .6 + noise(P, 18) * .4
        fur = mix(np.tile(rgb('#8b8794'), (len(P), 1)), rgb('#4a4656'), smooth(.35, .8, n) * .6 + smooth(.0, .9, N[:, 1]) * .35)
        fur = mix(fur, rgb('#d9d3d6'), k.spot(h + [0, -.115, .16], (.11, .070, .22), .25, .6) * .9)
        fur = k.grain(fur, 1.2)
        robe = smooth(.008, -.004, k.near('robe', 'sleeve') - np.minimum(k.near('fur', 'muzzle'), k.near('skin', 'foot', 'tail')) * .8)
        cloth_ = mix(np.tile(rgb('#3a2f52'), (len(P), 1)), rgb('#1e1830'), smooth(.4, .75, n) * .6)
        cloth_ = cloth_ * (1 + cloth_relief(P * [1, .4, 1])[:, None] * 6)
        # The stole of a high monk over one shoulder: patches sewn with gold.
        s = x * .72 + (y - .62) * .70
        stole = smooth(.135, .128, np.abs(s - .06)) * (np.abs(x) < .34) * (y > .20) * (k.near('robe', 'sleeve') < .02) * (1 - smooth(.30, .33, np.abs(x)))
        u = -x * .70 + (y - .62) * .72
        patch = np.floor((s + 1) / .090) + np.floor((u + 2) / .130)
        pc = np.where((patch % 2 == 0)[:, None], rgb('#c9782a'), rgb('#e3a03a'))
        seam = np.maximum(smooth(.010, .004, np.abs(((s + 1) / .090) % 1 - .5) * .09 - .0 + 0 * s) * 0, np.maximum(smooth(.44, .48, np.abs(((s + 1) / .090) % 1 - .5)), smooth(.455, .485, np.abs(((u + 2) / .130) % 1 - .5))))
        pc = mix(pc, rgb('#7a2f1c'), seam)
        pc = pc * (1 + cloth_relief(P * [1, .4, 1])[:, None] * 5)
        cloth_ = mix(cloth_, pc, stole)
        cloth_ = mix(cloth_, rgb('#d9b45a'), smooth(.012, .006, np.abs(np.abs(s - .06) - .128)) * (np.abs(x) < .33) * (y > .2))
        cloth_ = mix(cloth_, rgb('#120e1e'), smooth(.20, .06, y) * .7)
        cloth_ = mix(cloth_, rgb('#8a7f9a'), smooth(.030, .020, k.near('cuff')) * .6)
        col = mix(fur, cloth_, robe)
        pink = np.maximum(k.on('skin', soft=.008, rough=0), k.on('foot', soft=.010, rough=0) * (1 - robe))
        pinkc = mix(np.tile(rgb('#e8a59a'), (len(P), 1)), rgb('#a85a60'), smooth(.45, .8, n) * .6)
        col = mix(col, pinkc, pink)
        tail = k.on('tail', soft=.01, rough=0) * (z < -.22) * (1 - robe)
        t = np.arctan2(y, -z) * 0 + np.linalg.norm(P * [1, 1, 1] - [0, .24, -.24], axis=1)
        ring = np.abs(np.sin(t * 46))
        col = mix(col, mix(pinkc, rgb('#6b3c48'), smooth(.35, .1, ring)), tail)
        col = mix(col, rgb('#f0a7a0'), k.on('inner', soft=.01, rough=.1))
        col = mix(col, rgb('#d9606a'), k.on('nose', soft=.006, rough=0))
        col = mix(col, rgb('#3a0f1c'), smooth(.008, -.002, c.near(P, 'mouth')) * (z > h[2] + .1))
        q = np.stack([np.abs(x), y, z], 1)
        col = mix(col, rgb('#2a2434'), np.clip(1.25 - np.linalg.norm((q - (h + [.105, .040, .140])) / [.085, .065, .09], axis=1), 0, 1) * .9 * (1 - robe))
        c.memo_tones = np.zeros(len(P)), np.zeros(len(P))
        return col

    def relief(c, P, N, F):
        r = smooth(.012, 0, c.near(P, 'robe', 'sleeve'))
        t = np.linalg.norm(P - [0, .24, -.24], axis=1)
        return r * cloth_relief(P * [1, .4, 1]) + (1 - r) * ((strands(P, F, .012, .15) - .5) * .010 + smooth(.01, 0, c.near(P, 'tail')) * np.abs(np.sin(t * 46)) * .010)
    c.dress(paint, relief, triangles=7600, sigma=.035)
    c.eye((.56, .20, .80), .046, .042, '#ff4a3a', '#4a4656', slit=.0, roll=14, only=('fur', 'muzzle'))
    # Teeth of iron: they went through a whole library.
    for s_ in (1, -1):
        for up, l, w, bone, y0, z0 in ((1, .125, .026, 'head', -.090, .375), (-1, .080, .020, 'jaw', -.140, .305)):
            b = h + [.024 * s_, y0, z0]
            V, T = grid(np.array([[b + np.array([sx * w * (1 - .15 * t), -up * l * t, sz * .014 * (1 - .9 * t) + .012 * t]) for sx, sz in ((-1, 1), (1, 1), (1, -1), (-1, -1))] for t in (0, .45, 1)]), True)
            E_ = np.concatenate([V, [V[:4].mean(0), V[-4:].mean(0)]])
            T = np.concatenate([T, [[12, (j + 1) % 4, j] for j in range(4)], [[13, 8 + j, 8 + (j + 1) % 4] for j in range(4)]])
            c.plain(E_, T, mix(np.tile(rgb('#8f99a6'), (14, 1)), rgb('#eef4f8'), np.repeat([.0, .3, 1, .5], [4, 4, 4, 2])), bone, rough=.2, metal=.7)
    c.whiskers(h + [.070, -.040, .330], long=.26, thick=.004, color='#e8e4ea')
    # Beads around his neck, as big as plums.
    ring = c.on_body(np.tile([0, .80, .10], (22, 1)), np.stack([np.sin(np.linspace(0, 2 * np.pi, 23)[:-1]), -.30 - .35 * np.clip(np.cos(np.linspace(0, 2 * np.pi, 23)[:-1]), 0, 1), np.cos(np.linspace(0, 2 * np.pi, 23)[:-1])], 1), .024, .8, ('muzzle', 'ear', 'skin', 'sleeve', 'cuff'))
    for i, q in enumerate(ring):
        big = i in (0,)
        c.blob(q, .044 if big else .031, rgb('#e0a83a') if big else rgb(('#7a2a1e', '#8f3626')[i % 2]), 'body', 7, 10, rough=.22, metal=.6 if big else 0.)
    tas = ring[0]
    for i in range(6):
        a = i * 1.047
        c.pipe([tas + [0, -.03, .0], tas + [np.sin(a) * .022, -.085, np.cos(a) * .022], tas + [np.sin(a) * .030, -.165, np.cos(a) * .030]], [.012, .012, .007], rgb('#c9252f'), 'body', 4, rough=.9)
    # The staff of a pilgrim: six rings that nobody wants to hear at night.
    rod = lambda t: hold + along * t
    c.pipe([rod(-.56), rod(0), rod(.78)], [.018, .019, .018], rgb('#5a2f22'), 'gripL', 8, 8, rough=.5)
    lathe(c, rod(-.56), along, [(0, -.05), (.018, -.02), (.026, .03), (0, .03)], rgb('#8f99a6'), 'gripL', 8, rough=.3, metal=.7)
    x1 = unit(np.cross(along, [0, 0, 1.])); x2 = np.cross(along, x1)
    lathe(c, rod(.78), along, [(0, -.05), (.030, -.05), (.036, -.01), (.024, .03), (.032, .05), (0, .07)], rgb(GOLD_), 'gripL', 10, rough=.28, metal=.75)
    a = np.linspace(-.38 * np.pi, 1.38 * np.pi, 19)
    loop = rod(.93) + np.cos(a)[:, None] * x1 * .115 + np.sin(a)[:, None] * along * .125
    c.pipe(loop, .017, rgb(GOLD_), 'gripL', 7, rough=.28, metal=.75)
    lathe(c, rod(1.075), along, [(0, -.03), (.030, 0), (.022, .03), (0, .09)], rgb('#ffe39a'), 'gripL', 9, rough=.28, metal=.75)
    for s_ in (1, -1):
        for j in range(3):
            v = .15 + j * .55
            p0 = rod(.93) + np.cos(v) * x1 * .115 * s_ + np.sin(v - .5) * along * .10
            b = np.linspace(0, 2 * np.pi, 13)
            o = unit(x1 * s_ * .5 + x2 * (.8 if j % 2 else -.8))
            c.pipe(p0 + DOWN * .045 + np.cos(b)[:, None] * np.array([0, .048, 0]) + np.sin(b)[:, None] * o * .044, .0075, rgb('#d8dfe6'), 'gripL', 5, rough=.25, metal=.75)
    # Scrolls on his back, chewed; one hangs open.
    for i, (x, y, z, r, l, tl) in enumerate(((0, .62, -.375, .062, .27, 6), (.01, .735, -.335, .055, .23, -8), (-.01, .50, -.385, .050, .24, 2))):
        ax = unit(np.array([1, np.sin(np.radians(tl)), 0]))
        lathe(c, (x, y, z), ax, [(0, -l * 1.12), (.018, -l * 1.12), (.022, -l * 1.0), (.018, -l * .98), (r, -l * .93), (r, l * .93), (.018, l * .98), (.022, l * 1.0), (.018, l * 1.12), (0, l * 1.12)],
              np.array([rgb('#c9252f')] * 4 + [rgb(('#f1e4c0', '#e6d3a2', '#f1e4c0')[i])] * 2 + [rgb('#c9252f')] * 4), 'body', 12, rough=.8)
        for s_ in (-.5, .5):
            b = np.linspace(0, 2 * np.pi, 13)
            o1 = unit(np.cross(ax, [0, 0, 1.])); o2 = np.cross(ax, o1)
            c.pipe(np.array([x, y, z]) + ax * l * s_ + (np.cos(b)[:, None] * o1 + np.sin(b)[:, None] * o2) * (r + .004), .008, rgb('#2f6f5a'), 'body', 5, rough=.8)
    rows = []
    for t in np.linspace(0, 1, 9):
        rows.append([np.array([-.02 + .115 * v * (1 - .5 * smooth(.75, 1, t) * (.5 + .5 * np.sin(v * 14))), .455 - .40 * t, -.425 - .10 * t + .035 * np.sin(t * 7 + v)]) for v in np.linspace(-1, 1, 7)])
    A = np.array(rows)
    VA, TA = grid(A); VB, TB = grid(A + [0, 0, .008])
    V = np.concatenate([VA, VB]); T = np.concatenate([facing(VA, TA, lambda m: m * 0 - [0, 0, 1.]), facing(VB, TB, lambda m: m * 0 + [0, 0, 1.]) + len(VA)])
    c.plain(V, T, mix(np.tile(rgb('#f1e4c0'), (len(V), 1)), rgb('#a5834a'), smooth(.6, 1, np.tile(np.repeat(np.linspace(0, 1, 9), 7), 2))), 'body', rough=.95)
    for i in range(3):
        for j in range(6):
            t0 = .12 + j * .105
            q0 = A[0, 3] + (A[8, 3] - A[0, 3]) * t0
            xx = -.02 + (i - 1) * .060
            zz = np.interp(t0, np.linspace(0, 1, 9), A[:, 3, 2]) - .010
            c.pipe([(xx - .014, q0[1] + .012, zz), (xx + .012, q0[1] - .006, zz)], .0045, rgb('#2a1c22'), 'body', 4, rough=.9)
    c.save(out, rough=.82, fuzz=.45)


ALL = dict(wheel=wheel, statue=statue, thunder=thunder, rat=rat)
if __name__ == '__main__':
    run(ALL, __name__)

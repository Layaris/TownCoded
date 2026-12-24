"""
The champions of the dungeons to come, who guard the way to the lords: the great octopus of the drowned gate, the horseman without a head of the field
of bones, the god of the wind on the thunder peak.

    python scripts/creatures/champions.py out/ [name ...] [fast]        then        node scripts/creatures/pack.mjs out/*.glb
"""
from dread import *
from sculpt import _vertex_normals
from bones import skull, teeth, old_bone
from lords import cloth_relief
from pit import band, fang, open_hand, plate
from tide import limpet, weed
from yokai import limbs

GOLD_ = '#e0a83a'


# --- the great octopus ------------------------------------------------------------------------------------------------

def octopus(out):
    """Akkorokamui: red as the evening on the water. The gate of the drowned shrine fell on its head, and it kept it."""
    c = Beast('deep-octopus', 'wisp', 1.0)
    h = c.head = np.array([0, .72, .16])
    arms = []
    for i in range(8):
        a = (.36 + (i % 4) * .80) * (1 if i < 4 else -1)
        d = np.array([np.sin(a), 0, np.cos(a)])
        side = np.array([d[2], 0, -d[0]]) * (1 if i < 4 else -1)
        front = i % 4 == 0
        # The two in front are held up, the others lie on the boards; the points curl.
        if front:
            q = [d * .30 + [0, .42, 0], d * .62 + [0, .30, 0] + side * .05, d * .92 + [0, .40, 0] + side * .16, d * 1.02 + [0, .68, 0] + side * .24, d * .92 + [0, .90, 0] + side * .26, d * .76 + [0, .92, 0] + side * .24, d * .74 + [0, .78, 0] + side * .22]
        else:
            q = [d * .30 + [0, .40, 0], d * .62 + [0, .17, 0] + side * .04, d * .92 + [0, .105, 0] + side * .12, d * 1.18 + [0, .12, 0] + side * .02, d * 1.34 + [0, .23, 0] - side * .10, d * 1.28 + [0, .36, 0] - side * .16, d * 1.16 + [0, .33, 0] - side * .15]
        arms.append(np.array(q))
    c.skeleton(root=(0, 0, 0), body=(0, .44, 0), head=(0, .58, 0), eyes=h, tail=(0, .92, -.16), tip=(0, 1.22, -.24), **limbs([[q[0], q[2], q[3]] for q in arms]))
    joint(c, 'jaw', 'head', (-.22, .60, .20))
    # A bag of a head that leans back, and the ridge over the eyes.
    c.ball((0, 1.10, -.14), (.500, .540, .520), ('head', 'tail'), .10, 'mantle')
    c.ball((0, 1.36, -.24), (.400, .360, .420), ('tail', 'tip'), .12, 'mantle')
    c.ball((0, .68, .04), (.420, .270, .400), 'head', .12, 'face')
    c.ball((0, .46, .0), (.440, .160, .430), 'body', .10, 'face')
    c.ball((.240, .800, .315), (.160, .150, .150), 'head', .06, 'socket', mirror=True)
    c.chain([(.070, .850, .455), (.200, .945, .455), (.375, .990, .300)], [.040, .062, .030], ['head'], .035, 'brow', mirror=True)
    c.chain([(-.24, .60, .24), (-.33, .56, .36), (-.36, .57, .46)], [.090, .075, .066], ['jaw'], .04, 'pipe')
    c.ball((-.366, .572, .50), (.040, .040, .060), 'jaw', .012, 'hole', op=CUT)
    rr = [.200, .172, .130, .098, .070, .046, .018]
    line = []
    for i, q in enumerate(arms):
        n = i + 2
        p = curve(q, 15)
        r = np.interp(np.linspace(0, 1, 15), np.linspace(0, 1, 7), rr)
        t = np.linspace(0, 1, 15)
        b = ['body' if v < .06 else f'tail{n}' if v < .30 else f'tip{n}' if v < .52 else f'end{n}' for v in t]
        c.chain(p, r, b, .045, f'arm{i}')
        line.append((p, r))
    # Skin between the arms.
    for i in range(8):
        a = np.pi * 2 * (i + .5) / 8 + .36 - .39
        d = np.array([np.sin(a), 0, np.cos(a)])
        c.cone(d * .20 + [0, .40, 0], d * .56 + [0, .17, 0], .15, .045, 'body', .10, 'web')
    under, sides = [], []
    for i, (p, r) in enumerate(line):
        t = unit(np.gradient(p, axis=0))
        # Where the suckers are: below, or in front on the two that are held up, and from there along the curl without a twist.
        o = np.zeros_like(p)
        v = DOWN if i % 4 else np.array([0, -.25, 1.])
        for j in range(len(p)):
            v = o[j] = unit(v - t[j] * (v @ t[j]))
        sides.append(o)
        s = np.cross(t, o)
        for j in range(1, len(p)):
            for m_ in ((0, .5) if j < 9 else (0,)):
                k_ = min(len(p) - 1.001, j + m_)
                f0 = int(k_); w_ = k_ - f0
                lerp = lambda A: A[f0] * (1 - w_) + A[min(f0 + 1, len(p) - 1)] * w_
                R = lerp(r)
                for sd in (-1, 1):
                    under.append((lerp(p) + unit(lerp(o) + lerp(s) * sd * .55) * R, R * .33, i))

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = P.T
        n = noise(P, 5) * .55 + noise(P, 16) * .45
        col = mix(np.tile(rgb('#d8362a'), (len(P), 1)), rgb('#8a1426'), smooth(.35, .72, n) * .65)
        col = mix(col, rgb('#ff7a3c'), smooth(.35, .95, N[:, 1]) * smooth(.65, .35, n) * .6)
        # Cells of colour, as they have when they are angry.
        cell = noise(P, 24)
        col = mix(col, rgb('#5a0a22'), smooth(.60, .72, cell) * .55)
        col = mix(col, rgb('#ffb45a'), smooth(.36, .28, cell) * .35)
        # Rings on the bag, like eyes that are not there.
        for o_, r_ in (((.30, 1.22, .26), .115), ((-.34, 1.10, .24), .100), ((.02, 1.46, .16), .120), ((.44, 1.08, -.10), .110), ((-.42, 1.36, -.02), .105), ((.24, 1.50, -.42), .115), ((-.20, 1.24, -.62), .120), ((.30, 1.05, -.56), .110)):
            d = np.linalg.norm(P - o_, axis=1) + (n - .5) * .03
            d = np.minimum(d, 9)
            near_ = smooth(.22, .12, np.abs(d))
            col = mix(col, rgb('#ffc56a'), smooth(.020, .012, np.abs(d - r_)) * near_ * .85)
            col = mix(col, rgb('#4a0a26'), smooth(r_ * .72, r_ * .55, d) * .7)
        # Paler below, rose inside the arms.
        belly = np.zeros(len(P))
        for i, (p, r) in enumerate(line):
            d = np.linalg.norm(P[:, None] - p[None], axis=2) - r[None]
            j = np.argmin(d, 1)
            o = sides[i][j]
            belly = np.maximum(belly, smooth(.05, .02, d[np.arange(len(P)), j]) * smooth(.15, .60, (N * o).sum(1)) * smooth(1, 2.5, j))
        col = mix(col, rgb('#ffc9b4'), belly * .85)
        for q, r_, i in under:
            d = np.linalg.norm(P - q, axis=1)
            hit = d < r_ * 1.5
            if not hit.any():
                continue
            e = d[hit] / r_
            u = mix(col[hit], rgb('#fff1dc'), smooth(1.15, .95, e))
            u = mix(u, rgb('#b8455a'), smooth(.55, .35, e))
            col[hit] = u
        col = mix(col, rgb('#6a0f26'), k.on('brow', soft=.02, rough=.08) * .75)
        col = mix(col, rgb('#3a0618'), smooth(.012, -.004, c.near(P, 'hole')) * (x < -.25))
        rim = np.linalg.norm((np.stack([np.abs(x), y, z], 1) - [.225, .800, .44]) / [.150, .125, .10], axis=1)
        col = mix(col, rgb('#4a0820'), smooth(1.15, .85, rim) * .8)
        c.memo_tones = np.zeros(len(P)), np.zeros(len(P))
        return col

    def relief(c, P, N, F):
        h_ = (noise(P, 26) - .5) * .014 + (noise(P, 70) - .5) * .005
        for q, r_, i in under:
            d = np.linalg.norm(P - q, axis=1) / r_
            h_ = h_ + (d < 1.3) * (smooth(1.2, .9, d) - 1.6 * smooth(.75, .45, d)) * r_ * .22
        return h_
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=9000, sigma=.05, voxel=.0155)
    c.eye((.46, .02, .88), .112, .092, '#ffd52e', '#6a0f26', origin=(0, .795, .02), slit=0., roll=14, bulge=.34, only=('socket', 'face'))
    # The gate, that it wears like a crown: two posts, two beams, one end broken.
    up, tilt = unit(np.array([.16, 1, -.24])), unit(np.array([1, -.17, .10]))
    back = unit(np.cross(tilt, up))
    o = np.array([0, 1.52, -.22])
    at = lambda a_, b_, e_=0.: o + tilt * a_ + up * b_ + back * e_
    red = lambda V: mix(mix(np.tile(rgb('#c8321f'), (len(V), 1)), rgb('#5a1a1c'), smooth(.52, .68, noise(V, 9)) * .8), rgb('#4f7f62'), smooth(.62, .74, noise(V + 5, 7)) * .8)
    def beam(p, w_, d_, ends=1., paint_=red, bone='tip'):
        p = np.asarray(p, float)
        rows = []
        for i, q in enumerate(p):
            t_ = unit(p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)])
            u_ = unit(np.cross(back, t_))
            rows.append([q + u_ * w_ + back * d_, q + u_ * w_ - back * d_, q - u_ * w_ * ends - back * d_, q - u_ * w_ * ends + back * d_])
        rows = [[p[0]] * 4, *rows, [p[-1]] * 4]
        V, T = grid(np.array(rows), True)
        T = facing(V, T, lambda m_: m_ - p[np.argmin(np.linalg.norm(m_[:, None] - p[None], axis=2), 1)])
        c.plain(V, T, paint_(V), bone, rough=.6)
    for sx in (1, -1):
        p = [at(.27 * sx, -.10), at(.255 * sx, .20), at(.24 * sx, .52)]
        c.pipe(p, [.046, .042, .040], red(np.array([p[0]]))[0], 'tip', 10, 7, rough=.55)
        lathe(c, at(.262 * sx, .06), up, [(0, -.03), (.062, -.03), (.062, .03), (0, .03)], rgb('#241a22'), 'tip', 12, rough=.5)
    beam([at(-.36, .385), at(0, .385), at(.36, .385)], .030, .026)
    beam([at(x_, .535 + .10 * abs(x_) ** 1.8) for x_ in np.linspace(-.52, .36, 9)], .040, .042)
    beam([at(x_, .600 + .12 * abs(x_) ** 1.8) for x_ in np.linspace(-.58, .37, 9)], .026, .058, paint_=lambda V: mix(np.tile(rgb('#2a2230'), (len(V), 1)), rgb('#5f8a6a'), smooth(.55, .7, noise(V, 8)) * .8))
    c.pipe([at(.36, .535), at(.41, .56), at(.43, .55)], [.034, .020, .002], rgb('#8a5a3a'), 'tip', 5, rough=.9)
    c.pipe([at(.35, .555, .02), at(.40, .60, .02), at(.44, .62, .015)], [.026, .014, .002], rgb('#a8764a'), 'tip', 5, rough=.9)
    # The sign of the shrine, still legible: a gold wave on black.
    beam([at(0, .505), at(0, .425)], .055, .012, paint_=lambda V: np.tile(rgb('#1c1a2c'), (len(V), 1)))
    # Rope and paper around the bag.
    ring = c.on_body(np.stack([np.zeros(41), 1.10 + .07 * np.cos(np.linspace(0, 2 * np.pi, 41)), np.full(41, -.10)], 1), np.stack([np.sin(np.linspace(0, 2 * np.pi, 41)), np.zeros(41), np.cos(np.linspace(0, 2 * np.pi, 41))], 1), .020, 1.4, ('brow', 'socket', 'pipe'))
    cord(c, ring, .052, '#e6d09a', 'head', 20, 84, '#80602c')
    for j in (6, 10, 15, 26, 31, 35):
        q = ring[j]
        d = unit((q - [0, q[1], -.10]) * [1, 0, 1])
        shide(c, q + d * .045 + [0, -.02, 0], 'head', .24, .075, d, lean=.25)
    # Pots of the fishermen that did not come back, tied behind.
    for (px, py, pz), s_ in (((.52, .84, -.34), 1.), ((-.56, .82, -.28), .86)):
        q, d = np.array([px, py, pz]), unit(np.array([px, .1, pz]))
        clay = np.array([rgb('#7a3f2a'), rgb('#8f4c30'), rgb('#b0653c'), rgb('#b0653c'), rgb('#8f4c30'), rgb('#c07a4a'), rgb('#3a1a1a'), rgb('#1c0f16')])
        lathe(c, q, (d[0] * .3, 1, d[2] * .3), [(0, -.155 * s_), (.075 * s_, -.150 * s_), (.125 * s_, -.06 * s_), (.120 * s_, .04 * s_), (.078 * s_, .10 * s_), (.092 * s_, .135 * s_), (.070 * s_, .130 * s_), (0, .05 * s_)], clay, 'head', 14, rough=.6)
        c.pipe([q + [0, .10 * s_, 0], q + [-d[0] * .06, .17, -d[2] * .06], q + [-d[0] * .10, .22, -d[2] * .10]], .012, rgb('#d8bd84'), 'head', 5, rough=.9)
        limpet(c, q + d * .118 * s_ + [0, -.02, 0], d, .026, 'head')
    for q, d, r_ in (((.36, 1.40, .10), (.6, .5, .5), .045), ((.42, 1.32, .04), (.9, .3, .3), .034), ((-.30, 1.52, .02), (-.5, .8, .3), .040), ((-.46, .98, .10), (-.9, .1, .4), .036)):
        q = c.on_body(np.array([[0, q[1] - .1, -.14]]), unit(np.array(q) - [0, q[1] - .1, -.14])[None], -.004, 1.4)[0]
        limpet(c, q, d, r_, 'tail')
    weed(c, at(-.50, .55), 'tip', .34, .034, seed=2, out_=(0, 0, 1))
    weed(c, at(.24, .36, .03), 'tip', .26, .028, seed=5, out_=(0, 0, 1))
    c.save(out, rough=.28, fuzz=.05)


# --- the horseman without a head --------------------------------------------------------------------------------------

def rider(out):
    """He lost his head at noon and won the battle at sunset. Now he looks for somebody to give it back to."""
    c = Beast('bone-rider', 'paws', 1.0)
    # The horse: bones and blue fire.
    h = c.head = np.array([0, 1.26, .86])
    c.skeleton(root=(0, 0, 0), body=(0, .92, 0), head=(0, 1.16, .52), eyes=h, tail=(0, 1.02, -.52), tip=(0, .86, -.72), end=(0, .62, -.82),
               frontL=(.15, .90, .36), frontLb=(.165, .50, .40), backL=(.16, .92, -.38), backLb=(.175, .52, -.46))
    joint(c, 'jaw', 'head', h + [0, -.05, -.02])
    joint(c, 'rider', 'body', (0, 1.12, -.06))
    joint(c, 'armL', 'rider', (.27, 1.62, -.06))
    joint(c, 'elbowL', 'armL', (.44, 1.38, .06))
    joint(c, 'gripL', 'elbowL', (.50, 1.34, .36))
    B = 'bone'
    c.chain(curve([(0, 1.02, -.52), (0, 1.03, -.2), (0, 1.01, .15), (0, 1.04, .42)], 12), [.052] * 12, ['body'], .02, B)
    for i in range(11):
        z_ = -.46 + i * .088
        c.ball((0, 1.055, z_), (.024, .048, .022), 'body', .014, B)
    for i in range(6):
        z_, w_, d_ = .30 - i * .105, (.150, .185, .200, .198, .180, .145)[i], (.30, .34, .35, .33, .29, .22)[i]
        q = curve([(0, 1.03, z_), (w_ * .8, .99, z_), (w_, .99 - d_ * .5, z_ + .02), (w_ * .55, .99 - d_ * .95, z_ + .05), (.02, .99 - d_, z_ + .07)], 9)
        c.chain(q, [.024] * 9, ['body'], .010, B, mirror=True)
    c.chain([(0, .70, .36), (0, .64, .1), (0, .70, -.18)], [.036, .034, .018], ['body'], .012, B)
    c.ball((.105, .97, -.42), (.075, .115, .135), 'body', .03, B, turn=(-20, 0, -20), mirror=True)
    c.ball((.130, .94, .34), (.042, .160, .085), 'body', .03, B, turn=(18, 0, 8), mirror=True)
    c.ball((.115, .95, -.36), (.030, .045, .050), 'body', .015, 'hole', op=CUT, mirror=True)
    neck = curve([(0, 1.05, .42), (0, 1.16, .56), (0, 1.30, .66), (0, 1.36, .74)], 8)
    c.chain(neck, [.068, .064, .060, .056, .054, .052, .050, .048], ['body', 'body', 'head'], .02, B)
    for p in neck[1:-1]:
        c.ball(p + [0, .03, -.02], (.030, .055, .024), 'head', .014, B, turn=(-40, 0, 0))
    def long(a, b, r, bone, z=1.6):
        a, b = np.array(a, float), np.array(b, float)
        c.chain([a, a + (b - a) * .16, a + (b - a) * .84, b], [r * z, r, r, r * z], [bone], .015, B, mirror=True)
    long((.140, .88, .37), (.170, .66, .28), .036, 'frontL')
    long((.170, .66, .29), (.170, .40, .37), .030, 'frontL')
    c.ball((.170, .395, .385), (.046, .042, .044), 'frontLb', .016, B, mirror=True)
    long((.170, .39, .38), (.170, .165, .36), .024, 'frontLb')
    long((.150, .92, -.40), (.180, .68, -.28), .042, 'backL')
    long((.180, .68, -.28), (.180, .46, -.50), .034, 'backL')
    c.ball((.180, .455, -.52), (.040, .048, .052), 'backLb', .016, B, mirror=True)
    long((.180, .45, -.50), (.180, .165, -.46), .026, 'backLb')
    for z_, b in ((.375, 'frontLb'), (-.445, 'backLb')):
        c.cone((.17 if z_ > 0 else .18, .15, z_), (.17 if z_ > 0 else .18, .055, z_ + .05), .040, .074, b, .02, 'hoof', mirror=True)
        c.ball((.175, -.04, z_ + .05), (.2, .05, .2), b, .008, 'hoof', op=CUT, mirror=True)
    # Skull of a horse, long.
    c.ball(h + [0, .075, -.10], (.108, .110, .130), 'head', .04, 'skull')
    c.chain([h + [0, .070, -.02], h + [0, .015, .16], h + [0, -.035, .30]], [.092, .062, .050], ['head'], .04, 'skull')
    c.chain([h + [.055, .02, .02], h + [.062, -.035, .14], h + [.040, -.075, .29]], [.040, .034, .030], ['head'], .03, 'skull', mirror=True)
    c.ball(h + [.092, .062, -.005], (.042, .044, .050), 'head', .014, 'hole', op=CUT, mirror=True)
    c.ball(h + [.040, -.010, .305], (.018, .024, .050), 'head', .010, 'hole', op=CUT, mirror=True)
    c.chain([h + [.070, -.02, -.09], h + [.066, -.115, -.05], h + [.040, -.150, .12], h + [.022, -.155, .25]], [.040, .036, .026, .028], ['jaw'], .02, 'skull', mirror=True)
    for s_ in (1,):
        c.cone(h + [.062, .150, -.15], h + [.092, .270, -.20], .034, .006, 'head', .02, 'skull', mirror=True)
    # He: a cuirass, a skirt of plates, no head.
    y0 = 1.12
    c.cone((0, y0 + .02, -.06), (0, y0 + .20, -.06), .165, .175, 'rider', .03, 'under')
    c.ball((0, y0 + .36, -.06), (.225, .215, .165), 'rider', .05, 'plate')
    c.ball((0, y0 + .20, -.05), (.200, .150, .155), 'rider', .05, 'plate')
    c.cone((0, y0 + .52, -.06), (0, y0 + .60, -.055), .100, .090, 'rider', .03, 'under')
    c.ball((0, y0 + .69, -.055), (.082, .080, .082), 'rider', .010, 'cut', op=CUT)
    c.ball((.26, y0 + .47, -.06), (.095, .090, .095), ('rider', 'armL'), .04, 'under', mirror=True)
    c.chain([(.27, 1.60, -.06), (.44, 1.39, .05)], [.082, .070], ['armL'], .04, 'under', mirror=True)
    c.chain([(.44, 1.38, .06), (.50, 1.345, .30)], [.070, .052], ['elbowL'], .03, 'plate', mirror=True)
    c.chain([(.10, y0 + .02, -.02), (.255, y0 - .06, .14), (.285, y0 - .36, .10)], [.120, .100, .070], ['body'], .05, 'under', mirror=True)
    c.chain([(.285, y0 - .34, .11), (.285, y0 - .46, .10)], [.066, .056], ['body'], .03, 'plate', mirror=True)
    c.ball((.290, y0 - .515, .16), (.056, .042, .110), 'body', .03, 'under', mirror=True)
    hold, along = np.array([.505, 1.345, .385]), unit(np.array([.18, .52, .84]))
    fist(c, hold, along, [.9, .2, -.2], 'gripL', 1.02, 'under')
    # Left arm: it holds what he lost.
    open_hand(OneSide(c), (-.50, 1.335, .33), (.55, .10, .8), (0, 1, .1), 'gripR', 1.25, 'under')
    k0 = np.array([-.44, 1.50, .46])
    joint(c, 'lost', 'gripR', k0)
    c.ball(k0, (.120, .135, .125), 'lost', .02, 'face')
    c.ball(k0 + [0, -.075, .035], (.080, .075, .080), 'lost', .04, 'face')
    c.ball(k0 + [0, -.005, .125], (.022, .036, .026), 'lost', .02, 'face')
    c.ball(k0 + [0, -.080, .118], (.048, .022, .040), 'lost', .010, 'hole2', op=CUT)
    c.ball(k0 + [.048, .022, .118], (.030, .020, .030), 'lost', .010, 'hole2', op=CUT)
    c.ball(k0 + [-.048, .022, .118], (.030, .020, .030), 'lost', .010, 'hole2', op=CUT)

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = P.T
        n = noise(P, 7) * .55 + noise(P, 21) * .45
        col = old_bone(c, P, N, F, k)
        col = mix(col, rgb('#8fa3c8'), .22)
        col = mix(col, rgb('#1a1430'), smooth(.012, -.002, c.near(P, 'hole')) * .95)
        inside = (np.abs(x) < .13) * (y > .66) * (y < 1.0) * (np.abs(z) < .4) * smooth(.2, -.4, N[:, 0] * np.sign(x))
        col = mix(col, rgb('#2a2452'), inside * .8)
        col = mix(col, rgb('#2a2230'), k.on('hoof', soft=.01, rough=.05))
        bone_ = np.minimum(k.near('bone'), k.near('skull', 'hoof'))
        # Black lacquer with cords of blue and rows of gold.
        lac = mix(np.tile(rgb('#23263a'), (len(P), 1)), rgb('#0f1020'), smooth(.4, .7, n))
        rows = np.abs(((y * 13) % 1) - .5)
        lac = mix(lac, rgb('#4a86e8'), smooth(.12, .06, np.abs(rows - .28)) * smooth(.25, .1, np.abs(((np.arctan2(x, z + .06) * 7) % 1) - .5)) * .95)
        lac = mix(lac, rgb('#d9a441'), smooth(.47, .49, rows))
        lac = mix(lac, rgb('#c23a3a'), smooth(.62, .74, noise(P + 8, 6)) * .35)
        crest = np.linalg.norm((P - [0, y0 + .40, .12])[:, :2], axis=1) + (z < .02) * 9
        lac = mix(lac, rgb('#ffd977'), smooth(.012, .006, np.abs(crest - .070)))
        for i in range(3):
            b = i * 2.0944 + np.pi / 2
            lac = mix(lac, rgb('#ffd977'), smooth(.030, .024, np.linalg.norm((P - [0, y0 + .40, 0])[:, :2] - np.array([np.cos(b), np.sin(b)]) * .032, axis=1)) * (z > .02))
        cloth = mix(np.tile(rgb('#5a1f3a'), (len(P), 1)), rgb('#2a0f28'), smooth(.4, .75, n))
        cloth = cloth * (1 + cloth_relief(P)[:, None] * 6)
        dia = np.abs((((np.arctan2(x, z) * 6 + y * 9) % 1) - .5)) + np.abs((((np.arctan2(x, z) * 6 - y * 9) % 1) - .5))
        cloth = mix(cloth, rgb('#c98a4a'), smooth(.16, .08, dia) * .8)
        pl, un = k.near('plate'), k.near('under')
        body_ = smooth(.006, -.004, np.minimum(pl, un) - np.minimum(bone_, k.near('face')))
        col = mix(col, mix(cloth, lac, smooth(.004, -.004, pl - un)), body_)
        # Where the head was: a coal still burning.
        cut = smooth(.012, -.004, c.near(P, 'cut')) * (y > y0 + .55)
        col = mix(col, rgb('#1a2a7a'), cut)
        face = smooth(.006, -.003, k.near('face') - np.minimum(un, bone_))
        flesh = mix(np.tile(rgb('#b9cfd8'), (len(P), 1)), rgb('#7f97b8'), smooth(.4, .75, n) * .7)
        flesh = mix(flesh, rgb('#4a4a86'), smooth(.05, .02, np.linalg.norm((np.stack([np.abs(x - k0[0]), y, z], 1) - [.048, k0[1] + .022, k0[2] + .11]) * [1, 1.1, .6], axis=1)) * .9)
        flesh = mix(flesh, rgb('#140a1e'), smooth(.006, -.003, c.near(P, 'hole2')))
        flesh = mix(flesh, rgb('#7a2f4a'), smooth(.10, .14, k0[1] - y + (n - .5) * .05) * .9)
        col = mix(col, flesh, face)
        c.memo_tones = np.zeros(len(P)), np.clip(cut * .8 + inside * .35, 0, 1)
        return col

    def relief(c, P, N, F):
        pl = smooth(.01, 0, c.near(P, 'plate'))
        rows = np.abs(((P[:, 1] * 13) % 1) - .5)
        return (1 - pl) * ((noise(P, 34) - .5) * .008 + (noise(P, 90) - .5) * .003) - pl * smooth(.44, .5, rows) * .014
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=7400, sigma=.022, voxel=.0135)
    glow_ = lambda q, r, col, bone, g_=.95: c.blob(q, r, rgb(col), bone, 6, 9, glow=g_)
    for s in (1, -1):
        glow_(h + [.088 * s, .062, -.002], (.026, .030, .032), '#3ac8ff', 'head')
        glow_(h + [.104 * s, .062, .006], (.012, .015, .015), '#f2ffff', 'head', 1.)
        glow_(k0 + [.048 * s, .022, .100], (.018, .013, .012), '#5ad8ff', 'lost', 1.)
    for i in range(6):
        for s in (1, -1):
            q = h + np.array([(.040 - .004 * i) * s, -.095 + .004 * i, .295 - i * .030])
            c.blob(q, (.012, .022, .013), rgb('#f0e2bc'), 'head', 4, 6, rough=.4)
    # Blue fire: mane, tail, hooves, neck.
    def flame(p, r, bone=None, skin=None, seed=0):
        p = curve(p, 7)
        V, T = tube(p, np.asarray(r), 5)
        T = facing(V, T, lambda m_: m_ - p[np.argmin(np.linalg.norm(m_[:, None] - p[None], axis=2), 1)])
        t_ = np.argmin(np.linalg.norm(V[:, None] - p[None], axis=2), 1) / 6
        c.plain(V, T, mix(mix(np.tile(rgb('#d8ffff'), (len(V), 1)), rgb('#3aa8ff'), smooth(.05, .45, t_)), rgb('#4a2ad8'), smooth(.5, 1., t_)), bone, glow=.95 - .25 * t_, rough=.4, skin=skin)
    prof = lambda r: r * np.array([.55, .98, .98, .82, .58, .30, .01])
    rng = np.random.default_rng(5)
    for i in range(9):
        t_ = i / 8
        q = neck[0] * (1 - t_) + neck[-1] * t_ + [0, .07 + .05 * np.sin(t_ * np.pi), -.05]
        l = .26 + .10 * rng.random()
        s = .035 * (1 if i % 2 else -1)
        flame([q, q + [s, l * .35, -l * .35], q + [s * 2.2, l * .50, -l * .85], q + [s * 1.5, l * .85, -l * 1.35]], prof(.050), 'head' if t_ > .3 else 'body')
    for i in range(6):
        a = i / 6 * 2 * np.pi
        o = np.array([np.cos(a), np.sin(a), 0]) * .035
        for part, (p0, p1, p2, bone, r) in enumerate((((0, 1.03, -.52), (0, .98, -.70), (0, .84, -.80), 'tail', .050), ((0, .86, -.76), (0, .68, -.86), (0, .50, -.86), 'tip', .046), ((0, .56, -.85), (0, .38, -.90), (0, .20, -1.02), 'end', .040))):
            if part and i % 2 == part % 2:
                continue
            flame([np.array(p0) + o, np.array(p1) + o * 1.8, np.array(p2) + o * 2.4, np.array(p2) + o * 3 + [0, -.13, -.08]], prof(r), bone)
    for z_, b, x_ in ((.40, 'frontLb', .17), (-.42, 'backLb', .18)):
        for sx in (1, -1):
            bone = b if sx > 0 else b.replace('L', 'R')
            for j in range(3):
                a = 2.2 + j * .95
                d = np.array([np.sin(a) * .06, 0, np.cos(a) * .06])
                q = np.array([x_ * sx, .10, z_]) + d
                flame([q, q + d * .8 + [0, .06, -.04], q + d * 1.0 + [0, .12, -.10], q + d * 1.1 + [0, .20, -.12]], prof(.026), bone)
    o = np.array([0, y0 + .60, -.055])
    for i in range(7):
        a = i * 2.4
        d = np.array([np.sin(a), 0, np.cos(a)]) * (.045 if i else 0)
        l = .30 if not i else .16 + .06 * (i % 3)
        flame([o + d, o + d * 1.4 + [0, l * .4, -.02], o + d * .9 + [.02, l * .75, -.05], o + d * .6 + [-.01, l * 1.2, -.10]], prof(.060 if not i else .036), 'rider')
    # Shoulder plates, skirt of plates, all with gold on the edge.
    def scale(q, w_, l, nrm, bone, color='#23263a', lace='#4a86e8'):
        q, nrm = np.array(q, float), unit(np.array(nrm, float))
        s = unit(np.cross([0, 1, 0], nrm))
        d = -unit(np.cross(nrm, s))
        plate(c, [q - s * w_ * 1.08 + d * l, q + s * w_ * 1.08 + d * l, q - s * w_, q + s * w_], color, bone, .020, None, 3, 3, .018, rough=.3, metal=.3)
        c.pipe([q - s * w_ * 1.08 + d * l + nrm * .006, q + d * l + nrm * .024, q + s * w_ * 1.08 + d * l + nrm * .006], .010, rgb(GOLD_), bone, 5, 5, rough=.3, metal=.6)
        for i in (-.5, .5):
            c.pipe([q + s * w_ * i + nrm * .020, q + s * w_ * i + d * l * .55 + nrm * .034], .011, rgb(lace), bone, 4, rough=.8)
    for sx in (1, -1):
        for r in range(3):
            scale(((.335 + .030 * r) * sx, 1.70 - r * .082, -.06), .125, .092, (sx, .42 - .15 * r, .05), 'armL' if sx > 0 else 'armR')
        for r in range(2):
            scale(((.255 + .03 * r) * sx, 1.13 - .10 * r, .10 + .02 * r), .095, .108, (sx * .95, .30, .35), 'body')
            scale(((.215 + .03 * r) * sx, 1.13 - .10 * r, -.17), .090, .108, (sx * .85, .30, -.6), 'body')
    scale((0, 1.14, .125), .085, .10, (0, .55, 1), 'rider')
    ring = c.on_body(np.stack([np.zeros(27), np.full(27, y0 + .13), np.full(27, -.055)], 1), np.stack([np.sin(np.linspace(0, 2 * np.pi, 27)), np.zeros(27), np.cos(np.linspace(0, 2 * np.pi, 27))], 1), .016, .5, ('bone', 'skull'))
    cord(c, ring, .028, '#c8323a', 'rider', 12, 44, '#5a1020', 7)
    # The helmet of the head that he carries: horns of a stag beetle, a neck guard.
    dome = [(0, .075), (.05, .072), (.10, .045), (.134, -.01), (.140, -.055), (.128, -.055), (.11, -.01), (0, .03)]
    lathe(c, k0 + [0, .085, -.010], (0, 1, -.06), dome, np.array([rgb('#ffd977'), rgb('#3a3f58'), rgb('#23263a'), rgb('#23263a'), rgb(GOLD_), rgb('#15121e'), rgb('#15121e'), rgb('#15121e')]), 'lost', 20, rough=.28, metal=.35)
    for r in range(3):
        a = np.linspace(.75, 2 * np.pi - .75, 15)
        R0, R1 = .138 + .022 * r, .158 + .024 * r
        y_ = k0[1] + .038 - r * .042
        up_ = np.stack([k0[0] + np.sin(a) * R0, a * 0 + y_, k0[2] - .01 + np.cos(a) * R0], 1)
        lo_ = np.stack([k0[0] + np.sin(a) * R1, a * 0 + y_ - .044, k0[2] - .01 + np.cos(a) * R1], 1)
        A, TA = grid(np.array([up_, lo_])); Bq, TB = grid(np.array([up_, lo_]) - [0, .008, 0])
        V = np.concatenate([A, Bq])
        out_ = lambda m_: (m_ - k0) * [1, 0, 1] + [0, .05, 0]
        T = np.concatenate([facing(A, TA, out_), facing(Bq, TB, lambda m_: -out_(m_)) + len(A)])
        e = np.tile(np.repeat([0, 1.], 15), 2)
        c.plain(V, T, mix(np.tile(rgb('#23263a'), (len(V), 1)), rgb('#4a86e8'), e * .7), 'lost', rough=.35, metal=.25)
    for sx in (1, -1):
        horn(c, [k0 + [.045 * sx, .105, .115], k0 + [.13 * sx, .17, .14], k0 + [.17 * sx, .29, .12], k0 + [.11 * sx, .39, .10]], .021, 'lost', '#b57a26', '#ffe9a8', 10, 7, rough=.25, metal=.6)
    lathe(c, k0 + [0, .100, .125], (0, .25, 1), [(0, -.01), (.036, -.01), (.036, .010), (.02, .018), (0, .018)], rgb('#ffd977'), 'lost', 14, rough=.25, metal=.65)
    c.pipe([k0 + [.115, .02, .03], k0 + [.085, -.10, .06], k0 + [0, -.150, .09], k0 + [-.085, -.10, .06], k0 + [-.115, .02, .03]], .009, rgb('#c8323a'), 'lost', 5, 14, rough=.7)
    for x_ in (-.030, 0, .030):
        c.pipe([k0 + [x_, -.066, .118], k0 + [x_, -.084, .120]], [.008, .002], rgb('#f0e2bc'), 'lost', 4, rough=.3)
    # The blade on its long pole.
    rod = lambda t: hold + along * t
    c.pipe([rod(-.95), rod(0), rod(.70)], [.021, .023, .021], rgb('#2a1a24'), 'gripL', 8, 10, rough=.4)
    for t_ in np.linspace(-.85, .6, 8):
        lathe(c, rod(t_), along, [(0, -.010), (.027, -.010), (.027, .010), (0, .010)], rgb(GOLD_), 'gripL', 9, rough=.35, metal=.7)
    lathe(c, rod(.72), along, [(0, -.03), (.034, -.03), (.052, 0), (.034, .03), (0, .03)], rgb(GOLD_), 'gripL', 12, rough=.3, metal=.7)
    lathe(c, rod(-.97), along, [(0, -.07), (.026, -.01), (.026, .06), (0, .06)], rgb('#8a939b'), 'gripL', 8, rough=.35, metal=.7)
    edge = unit(np.cross([1, 0, 0], along)) * -1
    pts = [rod(.74 + .56 * t_) - edge * (.13 * t_ ** 2) for t_ in np.linspace(0, 1, 11)]
    blade(c, pts, edge, [.050, .062, .066, .064, .058, .046, .030], .013, '#8fa0b4', '#f2f8ff', 'gripL', back=.55, rough=.18, metal=.65, glow=.12, tip=7.)
    for i in range(7):
        a = i / 7 * 2 * np.pi
        s1 = unit(np.cross(along, [0, 0, 1.])); s2 = np.cross(along, s1)
        d = s1 * np.cos(a) + s2 * np.sin(a)
        c.pipe([rod(.68) + d * .02, rod(.62) + d * .06, rod(.50) + d * .065 + DOWN * .03, rod(.42) + d * .045 + DOWN * .06], [.012, .019, .013, .001], rgb('#c8323a') * (.8 + .2 * (i % 2)), 'gripL', 5, 6, rough=.9)
    # Banner on his back, torn; the sign is the head he wants.
    pole = [np.array([.02, y0 + .30, -.25]), np.array([.02, y0 + 1.22, -.36])]
    c.pipe(pole, .015, rgb('#2a1a24'), 'rider', 6, 6, rough=.5)
    c.pipe([pole[1] + [0, -.02, 0], pole[1] + [-.30, -.0, -.05]], .011, rgb('#2a1a24'), 'rider', 5, 4, rough=.5)
    rows = []
    for t_ in np.linspace(0, 1, 12):
        w0 = pole[1] + (pole[0] - pole[1]) * t_ * .80 + [0, -.03, 0]
        rows.append([w0 + np.array([-.29 * v * (1 - .15 * t_ * (v > .6)), -.02 * v + .035 * np.sin(v * 11) * (t_ > .99), -.05 * v + .035 * np.sin(v * 5 + t_ * 6) * v]) for v in np.linspace(.02, 1, 9)])
    A, TA = grid(np.array(rows)); Bq, TB = grid(np.array(rows) - [0, 0, .010])
    V = np.concatenate([A, Bq]); T = np.concatenate([facing(A, TA, lambda m_: m_ * 0 + [0, 0, 1.]), facing(Bq, TB, lambda m_: m_ * 0 - [0, 0, 1.]) + len(A)])
    t_ = np.tile(np.repeat(np.linspace(0, 1, 12), 9), 2); v_ = np.tile(np.tile(np.linspace(0, 1, 9), 12), 2)
    c.plain(V, T, mix(np.tile(rgb('#3a4fb8'), (len(V), 1)), rgb('#141a4a'), smooth(.4, 1, t_)), 'rider', rough=.95)
    # The sign on both faces: a round head and, under it, the line where it was cut.
    mid_ = lambda v, t_: pole[1] + (pole[0] - pole[1]) * t_ * .80 + np.array([-.29 * v, -.03 - .02 * v, -.05 * v + .035 * np.sin(v * 5 + t_ * 6) * v])
    for sd in (1, -1):
        o = np.array([0, 0, .014 * sd - (.010 if sd < 0 else 0)])
        a = np.linspace(0, 2 * np.pi, 19)
        disk = np.array([mid_(.5, .34) + o] + [mid_(.5 + .33 * np.sin(b_), .34 - .135 * np.cos(b_)) + o for b_ in a[:-1]])
        T2 = np.array([[0, 1 + i, 1 + (i + 1) % 18] for i in range(18)])
        c.plain(disk, facing(disk, T2, lambda m_: m_ * 0 + [0, 0, sd]), rgb('#f2ecd8'), 'rider', rough=.95)
        for t0, w_ in ((.62, .36), (.72, .24)):
            q = np.array([mid_(.5 + v * w_, t0 + e_) + o for e_ in (-.028, .028) for v in np.linspace(-1, 1, 6)])
            T2 = np.array([[i, i + 1, i + 7] for i in range(5)] + [[i, i + 7, i + 6] for i in range(5)])
            c.plain(q, facing(q, T2, lambda m_: m_ * 0 + [0, 0, sd]), rgb('#f2ecd8'), 'rider', rough=.95)
    # Reins, saddle, the harness of a lord.
    sad = plate
    sad(c, [(-.24, 1.07, -.30), (.24, 1.07, -.30), (-.24, 1.07, .20), (.24, 1.07, .20)], '#7a1f2c', 'body', .05, None, 5, 7, .075, trim=GOLD_, rough=.6)
    for sx in (1, -1):
        plate(c, [(.245 * sx, .72, -.24), (.245 * sx, .72, .16), (.225 * sx, 1.05, -.24), (.225 * sx, 1.05, .16)], '#5a1626', 'body', .018, None, 4, 5, .0, trim=GOLD_, rough=.7)
        c.pipe([h + [.070 * sx, -.07, .20], (.17 * sx, 1.18, .56), (.26 * sx, 1.22, .36), (.30 * sx, 1.22, .26)], .012, rgb('#c8323a'), 'head', 5, 10, rough=.8)
        for j in range(4):
            c.pipe([(.10 * sx, .90 - .02 * j, .47 - .03 * j), (.12 * sx + .03 * j * sx, .80, .47 - .03 * j)], [.012, .022], rgb('#c8323a'), 'body', 5, rough=.9)
    c.pipe([(-.17, .95, .36), (-.10, .90, .47), (0, .88, .50), (.10, .90, .47), (.17, .95, .36)], .018, rgb('#c8323a'), 'body', 6, 12, rough=.8)
    c.pipe([h + [-.076, -.050, .200], h + [-.072, .030, .195], h + [0, .082, .180], h + [.072, .030, .195], h + [.076, -.050, .200]], .013, rgb('#c8323a'), 'head', 5, 9, rough=.8)
    c.save(out, rough=.50, fuzz=.0)


# --- the god of the wind ----------------------------------------------------------------------------------------------

def fujin(out):
    """Fujin: all the winds are in his bag. He opens it when he is bored, and he is always bored."""
    c = Beast('peak-fujin', 'sitter', 1.05)
    h = c.head = np.array([0, 1.62, .16])
    c.skeleton(root=(0, 0, 0), body=(0, .82, 0), head=(0, 1.42, .06), eyes=h, tail=(0, .84, -.16), tip=(0, .66, -.26), end=(0, .48, -.34), backL=(.17, .78, 0), backLb=(.25, .46, .08), frontL=(.36, 1.34, -.02), frontLb=(.64, 1.42, .06))
    joint(c, 'jaw', 'head', h + [0, -.08, .02])
    joint(c, 'gripL', 'frontLb', (.72, 1.74, .16))
    joint(c, 'sack', 'body', (0, 1.60, -.30))
    F_ = 'flesh'
    c.ball((0, 1.18, -.01), (.315, .215, .215), 'body', .07, F_)
    c.ball((.128, 1.240, .120), (.165, .088, .078), 'body', .035, F_, mirror=True)
    c.cone((0, 1.07, 0), (0, .84, 0), .245, .225, 'body', .06, F_)
    for y_ in (1.055, .965, .880):
        c.ball((.060, y_, .165 - (1.055 - y_) * .1), (.056, .040, .040), 'body', .018, F_, mirror=True)
    c.ball((.33, 1.33, -.02), (.140, .125, .130), ('body', 'frontL'), .05, F_, mirror=True)
    c.chain([(.36, 1.33, -.02), (.50, 1.345, .02), (.64, 1.42, .06)], [.115, .122, .088], ['frontL', 'frontL', 'frontLb'], .04, F_, mirror=True)
    c.ball((.51, 1.385, .02), (.085, .080, .075), 'frontL', .04, F_, mirror=True)
    c.chain([(.65, 1.43, .06), (.69, 1.57, .10), (.715, 1.68, .14)], [.092, .092, .062], ['frontLb'], .04, F_, mirror=True)
    c.cone((0, 1.34, .0), h + [0, -.10, -.06], .115, .110, ('body', 'head'), .06, F_)
    # Legs: one step on the air.
    c.chain([(.15, .78, 0), (.27, .55, .13), (.265, .47, .13)], [.150, .125, .100], ['backL', 'backL', 'backLb'], .05, F_, mirror=True)
    c.chain([(.265, .47, .12), (.27, .36, .05), (.262, .17, .04)], [.096, .100, .060], ['backLb'], .04, F_, mirror=True)
    c.ball((.268, .085, .10), (.085, .055, .135), 'backLb', .04, F_, turn=(0, 10, 0), mirror=True)
    for dx in (-.045, .015, .070):
        c.ball((.280 + dx, .065, .220 - abs(dx) * .35), (.032, .034, .046), 'backLb', .015, F_, mirror=True)
    c.ball((0, .755, .01), (.225, .150, .190), 'body', .04, 'hide')
    c.chain([(.10, .80, 0), (.175, .72, .040), (.235, .635, .095)], [.172, .170, .162], ['body', 'backL', 'backL'], .04, 'hide', mirror=True)
    # Head: a wide grin, a flat nose.
    c.ball(h, (.215, .225, .205), 'head', .05, F_)
    c.ball(h + [0, -.115, .065], (.165, .120, .145), 'head', .05, F_)
    c.chain([h + [.025, .070, .185], h + [.105, .100, .170], h + [.190, .165, .090]], [.040, .046, .018], ['head'], .028, F_, mirror=True)
    c.ball(h + [.130, -.035, .130], (.070, .058, .060), 'head', .03, F_, mirror=True)
    c.ball(h + [0, -.010, .205], (.050, .042, .046), 'head', .025, F_)
    c.ball(h + [.040, -.018, .192], (.030, .026, .030), 'head', .015, F_, mirror=True)
    c.ball(h + [0, -.120, .175], (.122, .060, .090), 'head', .018, 'mouth', op=CUT)
    c.chain([h + [0, -.200, .160], h + [.075, -.188, .145], h + [.135, -.125, .080]], [.036, .034, .022], ['jaw'], .02, F_, mirror=True)
    c.cone(h + [.205, .0, -.01], h + [.330, .075, -.06], .046, .008, 'head', .025, F_, squash=(unit(np.array([.2, -.3, 1.])), .45), mirror=True)
    # Hair that has never known a calm day.
    c.ball(h + [0, .080, -.050], (.215, .185, .205), 'head', .02, 'hair')
    rng = np.random.default_rng(9)
    for i in range(26):
        a = rng.uniform(-2.6, 2.6)
        e = rng.uniform(.05, 1.35)
        d = np.array([np.cos(e) * np.sin(a), np.sin(e), np.cos(e) * -abs(np.cos(a)) * .9 + .15 * np.cos(e)])
        d = unit(d)
        s = h + [0, .07, -.05] + d * [.18, .16, .17]
        l = .26 + .18 * rng.random()
        way = unit(d + np.array([.55 * np.sign(d[0] + .01), .55, -.55]))
        c.chain([s, s + d * l * .30 + [0, .02, 0], s + d * l * .35 + way * l * .45, s + d * l * .2 + way * l * 1.0 + [0, .05, -.03]], [.064, .058, .036, .003], ['head'], .018, 'hair')
    # The bag: from one hand to the other, over his head, full.
    arc = curve([(-.735, 1.80, .16), (-.86, 2.00, -.04), (-.66, 2.26, -.24), (0, 2.42, -.34), (.66, 2.26, -.24), (.86, 2.00, -.04), (.735, 1.80, .16)], 17)
    t = np.linspace(-1, 1, 17)
    fine = curve(arc, 41)
    steps_ = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(fine, axis=0), axis=1))])
    half_ = steps_[-1] / 2
    along_ = steps_ / half_ - 1
    rad = .050 + .235 * np.clip(1 - np.abs(t) ** 2.6, 0, 1) ** .8
    c.chain(arc, rad, ['gripR' if v < -.80 else 'gripL' if v > .80 else 'sack' for v in t], .05, 'sack')
    for sx in (1, -1):
        for j in range(4):
            a = j * 1.57 + .4
            q = np.array([.725 * sx, 1.775, .17])
            c.cone(q, q + np.array([np.cos(a) * .055 - .02 * sx, -.10, np.sin(a) * .055 + .03]), .036, .012, 'gripL' if sx > 0 else 'gripR', .02, 'sack')
        fist(c, (.728 * sx, 1.755, .165), (0, 1, -.1), (.7 * sx, .0, -.55), 'gripL' if sx > 0 else 'gripR', 1.22, F_, claw='#f4e6c0')

    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        x, y, z = P.T
        n = noise(P, 6) * .55 + noise(P, 18) * .45
        flesh = mix(np.tile(rgb('#3fa46a'), (len(P), 1)), rgb('#1b6a58'), smooth(.42, .78, n) * .55 + smooth(.0, -.9, N[:, 1]) * .35)
        flesh = mix(flesh, rgb('#9fe08a'), smooth(.25, .95, N[:, 1] * .7 + N[:, 2] * .55) * .5)
        flesh = mix(flesh, rgb('#ffb38a'), np.clip(np.maximum(k.spot(h + [.130, -.035, .160], (.060, .045, .06), .5, .3), k.spot(h + [0, -.005, .235], (.05, .04, .04), .5, .3)), 0, 1) * .45)
        # White whirls painted on the skin: chest, shoulders, thighs.
        u = np.stack([np.abs(x), y, z], 1)
        for o, r_, mir in (((0, 1.185, .215), .118, 0), ((.52, 1.37, .11), .085, 1), ((.262, .36, .14), .070, 1)):
            d = (u if mir else P) - np.array(o)
            R, a = np.hypot(d[:, 0], d[:, 1]), np.arctan2(d[:, 1], d[:, 0])
            sp = np.abs(((R / r_ * 2.0 - a / (2 * np.pi)) % 1) - .5)
            flesh = mix(flesh, rgb('#f2fff0'), smooth(.20, .12, sp) * smooth(r_, r_ * .92, R) * smooth(.10, .06, np.abs(d[:, 2])) * (N[:, 2] > .1) * .92)
        flesh = mix(flesh, rgb('#0d3a3c'), stroke(P, [h + [.02, .075, .22], h + [.105, .112, .20], h + [.185, .175, .11]], .017, .006) * .9)
        eye = np.linalg.norm((u - (h + [.088, .034, .165])) / [.075, .050, .10], axis=1)
        flesh = mix(flesh, rgb('#0f3f42'), smooth(1.25, .85, eye) * .85)
        flesh = mix(flesh, rgb('#5a0f1e'), smooth(.012, -.004, c.near(P, 'mouth')) * (z > h[2] + .06))
        hair = smooth(.006, -.003, k.near('hair') - k.near(F_) * .9)
        st = strands(P, F, .016, .25)
        mane = mix(np.tile(rgb('#ff6a1e'), (len(P), 1)), rgb('#a81c1c'), smooth(.62, .35, st))
        mane = mix(mane, rgb('#ffd04a'), smooth(.62, .85, st) * .7 + smooth(1.85, 2.15, y) * .35)
        col = mix(flesh, mane, hair)
        sack = smooth(.006, -.004, k.near('sack') - np.minimum(k.near(F_), k.near('hair')))
        # White cloth with rings of blue wind, tight where it is full.
        j = np.argmin(np.linalg.norm(P[:, None] - fine[None], axis=2), 1)
        tt = along_[j] + ((P - fine[j]) * unit(np.gradient(fine, axis=0))[j]).sum(1) / half_
        # Around the bag: 0 in front, half a turn behind; the same signs on the two faces.
        ax = unit(np.gradient(fine, axis=0))[j]
        fr = unit(np.array([0, -.25, 1.]) - ax * (ax @ np.array([0, -.25, 1.]))[:, None])
        around = np.arctan2(((P - fine[j]) * np.cross(ax, fr)).sum(1), ((P - fine[j]) * fr).sum(1))
        around = np.where(np.abs(around) > np.pi / 2, (np.pi - np.abs(around)) * np.sign(around), around)
        pleat = strands(P, unit(np.gradient(fine, axis=0))[j], .035, .6)
        cloth = mix(np.tile(rgb('#fbf6e6'), (len(P), 1)), rgb('#c3cfe0'), smooth(.55, .25, pleat) * smooth(.35, .95, np.abs(tt)) * .9 + smooth(.5, .8, n) * .25)
        cloth = mix(cloth, rgb('#8fb4e0'), smooth(.1, -.8, N[:, 1]) * .35)
        for o, r_ in ((-.52, .19), (0, .21), (.52, .19), (-.27, .085), (.27, .085)):
            d = np.stack([(tt - o) * half_, (around - (0 if r_ > .1 else .75)) * .27], 1)
            R, a = np.hypot(d[:, 0], d[:, 1]), np.arctan2(d[:, 1], d[:, 0])
            sp = np.abs(((R / r_ * (1.9 if r_ > .1 else 1.2) - a / (2 * np.pi)) % 1) - .5)
            cloth = mix(cloth, rgb('#2f7fd0'), smooth(.17, .10, sp) * smooth(r_, r_ * .93, R) * .95)
        for o in (-.80, .80):
            cloth = mix(cloth, rgb('#d9a441'), smooth(.030, .024, np.abs(tt - o)))
        col = mix(col, cloth, sack)
        # The skin of a leopard: rings of dark spots on gold.
        hide = smooth(.004, -.004, k.near('hide') - np.minimum(k.near(F_), k.near('sack')))
        hide = np.maximum(hide, (np.abs(x) < .17) * smooth(.875, .865, y) * (y > .56))
        sp = noise(P * [1, 1.1, 1] + 2, 15)
        fur = mix(mix(np.tile(rgb('#f2b04a'), (len(P), 1)), rgb('#c9752a'), smooth(.4, .75, n) * .6), rgb('#2e1418'), smooth(.075, .045, np.abs(sp - .62)) * smooth(.35, .5, noise(P + 7, 22)))
        fur = mix(fur, rgb('#a85a22'), smooth(.64, .70, sp) * .8)
        col = mix(col, fur, hide)
        c.memo_tones = np.zeros(len(P)), np.zeros(len(P))
        return col

    def relief(c, P, N, F):
        hair = smooth(.02, 0, c.near(P, 'hair'))
        sack = smooth(.02, 0, c.near(P, 'sack')) * (1 - hair)
        j = np.argmin(np.linalg.norm(P[:, None] - arc[None], axis=2), 1)
        return hair * (strands(P, F, .018, .25) - .5) * .020 + sack * (strands(P, unit(np.gradient(arc, axis=0))[j], .035, .6) - .5) * .020 * smooth(.15, .85, np.abs(t[j])) + (1 - hair) * (1 - sack) * ((noise(P, 34) - .5) * .007 + (noise(P, 85) - .5) * .003)
    c.dress(paint, relief, lambda c, P, N, F: c.memo_tones, triangles=9000, sigma=.03, voxel=.0140)
    c.eye((.46, .185, .86), .056, .046, '#ffe04a', '#0f3f42', origin=h, slit=.3, roll=16, bulge=.28, only=(F_,))
    for sx in (1, -1):
        horn(c, [h + [.085 * sx, .185, .115], h + [.110 * sx, .285, .150], h + [.095 * sx, .380, .120]], .036, 'head', '#c89a5a', '#fff3d2', 9, 9, .07)
    mo = h + [0, -.120, .172]
    for up, n2, bone in ((1, 8, 'head'), (-1, 7, 'jaw')):
        for i in range(n2):
            a = (i / (n2 - 1) - .5) * 2.2
            b = mo + np.array([np.sin(a) * .112, up * .054, np.cos(a) * .048])
            big = 2.0 if (up < 0 and i in (1, n2 - 2)) else 1.
            e = b + [0, -up * .040 * big, .010]
            c.pipe([b, (b + e) / 2 + [0, 0, .006], e], [.0175, .0150, .003], rgb('#fff6e0'), bone, 5, 4, rough=.25)
    # Skin of a leopard, a sash that flies, rings of gold on wrists and ankles.
    b = np.linspace(0, 2 * np.pi, 27)
    cord(c, np.stack([np.sin(b) * .238, b * 0 + .885, np.cos(b) * .228], 1), .036, '#e8f0ff', 'body', 13, 60, '#3a6ab8')
    for sx in (1, -1):
        band(c, (.268 * sx, .215, .042), .072, GOLD_, 'backLb' if sx > 0 else 'backRb', .022, .018, 18, rough=.25, metal=.7)
        band(c, (.700 * sx, 1.625, .120), .078, GOLD_, 'frontLb' if sx > 0 else 'frontRb', .022, .018, 18, rough=.25, metal=.7)
    # A long scarf behind him, carried by the wind.
    for sx, b_ in ((1, 1.), (-1, .86)):
        rows = []
        for t_ in np.linspace(0, 1, 13):
            q = np.array([(.15 + .34 * t_ + .08 * np.sin(t_ * 7)) * sx, .86 + .10 * np.sin(t_ * 5.2) - .28 * t_ * b_, -.21 - .34 * t_])
            wd = .052 * (1 - .35 * t_)
            tw = t_ * 2.4
            rows.append([q + np.array([.2 * sx * np.sin(tw), np.cos(tw), np.sin(tw)]) * wd * v for v in (-1, 0, 1)])
        R = np.array(rows)
        A, TA = grid(R)
        nn = _vertex_normals(A, TA)
        V = np.concatenate([A + nn * .006, A - nn * .006])
        T = np.concatenate([TA, TA[:, ::-1] + len(A)])
        t2 = np.tile(np.repeat(np.linspace(0, 1, 13), 3), 2)
        w = np.zeros((len(V), len(c.bones)))
        w[:, c.bones.index('tail')] = smooth(.45, .2, t2)
        w[:, c.bones.index('tip')] = smooth(.2, .45, t2) * smooth(.85, .6, t2)
        w[:, c.bones.index('end')] = smooth(.6, .85, t2)
        c.parts.append(dict(V=V, T=T, N=np.concatenate([nn, -nn]), skin=w, color=np.concatenate([mix(np.tile(rgb('#e8f4ff'), (len(V), 1)), rgb('#2f7fd0'), smooth(.3, 1, t2)), np.zeros((len(V), 1))], 1), fx=np.tile([128 / 255, .9, 0, 0], (len(V), 1)), uv=np.full((len(V), 2), .5)))
    # A small cloud under each foot, and a curl of wind that leaves it.
    for sx in (1, -1):
        bone = 'backLb' if sx > 0 else 'backRb'
        for dx, dy, dz, r_ in ((0, .030, .12, .105), (.095, .040, .05, .078), (-.095, .038, .06, .075), (.05, .035, -.06, .080), (-.05, .045, -.10, .062), (.02, .05, .24, .060)):
            c.blob(np.array([(.27 + dx) * sx, dy, .07 + dz]), (r_, r_ * .62, r_), rgb('#eaf4ff') * (.92 + .08 * (dx > 0)), bone, 5, 9, rough=.75, glow=.14)
        a = np.linspace(0, 5.2, 15)
        rr = np.linspace(.17, .035, 15)
        p = np.stack([.27 * sx + sx * (.10 + np.sin(a) * rr), .10 + np.cos(a) * rr * .8, -.16 - np.linspace(0, .06, 15)], 1)
        c.pipe(p, .026 * np.sin(np.linspace(.25, np.pi - .05, 15)) + .003, rgb('#eaf6ff'), bone, 6, rough=.7, glow=.18)
    c.save(out, rough=.48, fuzz=.10)


ALL = dict(octopus=octopus, rider=rider, fujin=fujin)
if __name__ == '__main__':
    run(ALL, __name__)

"""What is needed for fishing: the rod, the tackle box, the bucket, the float and the stall of the baits on the bank."""
import numpy as np

from kit import *

BAMBOO, KNOT = '#d3b56a', '#9a7a3c'


def glowing(m):
    m.materials['glow'] = dict(rough=.4, metal=0)


def cane(m, points, r, seed=0, knots=6, dye=BAMBOO, material='satin', rows=40, sides=8):
    """Bamboo that bends, with its joints."""
    p = spline(np.array(points, float), rows)
    s = np.linspace(0, 1, rows)
    w = np.interp(s, [0, 1], [r, r * .38])
    m.put(tube(p, w, sides, rows), fade(dye, KNOT, 1, p[0][1], p[-1][1], vary=.16), material, crease=60)
    for k in (np.arange(knots) + .6) / knots:
        i = int(k * (rows - 1))
        d = unit(p[min(i + 1, rows - 1)] - p[max(i - 1, 0)])
        m.put(tube([p[i] - d * r * .5, p[i], p[i] + d * r * .5], [w[i] * .98, w[i] * 1.28, w[i] * .98], sides, 3), KNOT, material, crease=60)
    return p


def bob(m, at, size=1., turn=(0, 0, 0)):
    """The float: red and white, with its little flag of light."""
    since = m.count
    a = np.linspace(-PI / 2, PI / 2, 15)
    prof = [[np.cos(t) * .11 + 1e-4, np.sin(t) * .118] for t in a]
    paint = lambda P, N: mix(mix(np.broadcast_to(tone('#fbf6ea'), P.shape), np.broadcast_to(tone('#e33b2e'), P.shape), smooth(.000, .004, P[:, 1])), np.broadcast_to(tone('#2f2a36'), P.shape), smooth(.010, .006, np.abs(P[:, 1])))
    m.put(lathe(prof, 26, rows=30), paint, 'glaze', crease=180)
    m.put(lathe([[.026, .105], [.030, .118], [.018, .135], [.013, .150]], 14), '#d9a441', 'brass', crease=50)
    m.put(tube([[0, .14, 0], [0, .29, 0]], [.011, .008], 8, 4), wood('#3b2a2a', 1), 'satin')
    glowing(m)
    m.put(ball((.030, .036, .030), 2), '#ffe27a', 'glow', at=(0, .305, 0), crease=180, glow='#ffcf4a')
    m.put(ring(.013, .004, 12, 6), '#d9a441', 'brass', at=(0, -.128, 0), turn=(90, 0, 0), crease=180)
    m.put(lathe([[.022, -.112], [.017, -.122], [0, -.126]], 12, flat=False), '#d9a441', 'brass', crease=60)
    m.group(at=at, turn=turn, size=size, since=since)


def float_(name):
    m = Model(name, ground=False)
    bob(m, (0, 0, 0))
    return m


def rod(name):
    m = Model(name, ground=False)
    p = cane(m, [(-.50, .13, 0), (-.30, .52, .0), (.02, 1.02, .0), (.26, 1.33, .0), (.52, 1.51, .03)], .030, 1, 8)
    d = unit(p[6] - p[0])
    # The grip: cord wound round it, a cap of brass, the reel with its handle.
    lean = -np.degrees(np.arctan2(d[0], d[1]))
    since = m.count
    m.put(lathe([[0, -.015], [.040, -.010], [.046, .010], [.044, .030]], 16), '#c9963e', 'brass', crease=50)
    for i in range(22):
        m.put(ring(.040 + .003 * np.sin(i * .15), .0085, 14, 5), ('#3f7a72', '#35675f')[i % 2], 'cloth', at=(0, .036 + i * .0135, 0), crease=180)
    m.put(lathe([[.044, .330], [.047, .340], [.040, .360], [.032, .368]], 16), '#c9963e', 'brass', crease=50)
    m.put(box(.024, .14, .030, .006), '#8a8f99', 'iron', at=(0, .44, .040))
    m.put(lathe([[0, -.045], [.085, -.045], [.090, -.038], [.090, -.030], [.050, -.026], [.050, .026], [.090, .030], [.090, .038], [.085, .045], [0, .045]], 24), wood('#b8803f', 0, seed=2), 'satin', at=(0, .44, .125), turn=(0, 0, 90), crease=40)
    for i in range(6):
        m.put(ring(.050, .0062, 20, 5), '#efe8d2', 'cloth', at=(-.020 + i * .008, .44, .125), turn=(0, 0, 90), crease=180)
    m.put(tube([[.045, .44, .125], [.075, .44, .125], [.082, .475, .150]], .008, 7, 8), '#8a8f99', 'iron', crease=60)
    m.put(lathe([[0, 0], [.013, .003], [.016, .020], [.012, .036], [0, .040]], 12), wood('#6a3b28', 1), 'satin', at=(.082, .475, .150), turn=(0, 0, -90), crease=60)
    m.group(at=p[0], turn=(0, 0, lean), since=since)
    for i in (17, 25, 32, 38):  # the guides of the line, tied with red thread
        q, e = p[i], unit(p[i + 1] - p[i - 1])
        t = -np.degrees(np.arctan2(e[0], e[1]))
        m.put(ring(.020 - i * .0002, .0035, 14, 5), '#c9963e', 'brass', at=q + np.array([0, 0, .036]), turn=(0, 0, t), crease=180)
        for k in (-1, 0, 1):
            m.put(ring(.0225 - i * .00028, .0035, 10, 4), '#c23a34', 'cloth', at=q + e * k * .007, turn=(0, 0, t), crease=180)
    m.put(tube([p[-1], (.535, 1.2, .06), (.525, .82, .08), (.53, .60, .09)], .0032, 5, 18), '#e8e4d2', 'matte', crease=180, edge=0)
    bob(m, (.53, .44, .09), .85)
    m.put(tube([(.53, .33, .09), (.53, .26, .09), (.545, .225, .09), (.565, .235, .09), (.562, .262, .09)], [.003, .004, .005, .005, .001], 6, 14), '#b8bcc6', 'iron', crease=180)
    return m


def tackle_box(name):
    m = Model(name)
    G, L = '#3f7f74', '#5fa392'
    V, T = box(1.12, .34, .66, .040, 3, (10, 4, 6))
    m.put((V, T), wood(G, 0, seed=1, grain=.12), 'lacquer', at=(0, .200, 0), crease=40)
    # The lid is a low vault, with a groove between it and the box.
    s = np.linspace(0, PI, 17)
    out = np.concatenate([np.stack([np.cos(s) * .338, np.sin(s) ** .8 * .150], 1), [[-.338, -.030], [.338, -.030]]])
    m.put(plate(out, 1.15, .022), wood(L, 0, seed=4, grain=.12), 'lacquer', at=(0, .405, 0), turn=(0, 90, 0), crease=40)
    m.put(box(1.10, .020, .64, .004), '#26443f', 'matte', at=(0, .378, 0))
    for x in (-.545, .545):  # corners and bands of brass
        for z in (-.315, .315):
            m.put(box(.085, .085, .085, .018, 2), '#d9a441', 'brass', at=(x * .985, .060, z * .985))
            m.put(ball((.012, .012, .008), 1), '#a8762c', 'brass', at=(x * .985 - .0, .062, z * 1.125), crease=180)
    for x in (-.30, .30):
        band = np.concatenate([np.stack([np.cos(s) * .346, np.sin(s) ** .8 * .158], 1), np.stack([np.cos(s[::-1]) * .334, np.sin(s[::-1]) ** .8 * .146], 1)])
        m.put(plate(band, .060, .005), wood('#7a4a2e', 0, seed=3), 'satin', at=(x, .408, 0), turn=(0, 90, 0), crease=40)
        m.put(box(.085, .125, .030, .010, 2), '#d9a441', 'brass', at=(x, .375, .338))
        m.put(box(.050, .055, .030, .010, 2), '#f0c564', 'brass', at=(x, .355, .354))
        m.put(tube([(x - .018, .335, .372), (x, .322, .376), (x + .018, .335, .372)], .006, 6, 8), '#a8762c', 'brass', crease=180)
        m.put(box(.080, .100, .022, .006), '#d9a441', 'brass', at=(x, .375, -.336))
    m.put(tube([(-.17, .560, 0), (-.165, .625, 0), (-.11, .658, 0), (0, .666, 0), (.11, .658, 0), (.165, .625, 0), (.17, .560, 0)], [.018, .020, .026, .030, .026, .020, .018], 10, 36), wood('#7a4a2e', 0, seed=8), 'satin', crease=70)
    for x in (-.17, .17):
        m.put(lathe([[.042, 0], [.040, .014], [.024, .020], [0, .022]], 16), '#d9a441', 'brass', at=(x, .548, 0), crease=50)
    # A label with a fish drawn by brush.
    m.put(box(.30, .13, .012, .004), plain('#f6ecd2', vary=.05), 'matte', at=(0, .195, .334))
    a = np.linspace(0, TAU, 26, endpoint=False)
    fish_ = np.stack([np.cos(a) * .072 + .012, np.sin(a) * .030 * (1 - .25 * np.cos(a))], 1)
    m.put(plate(fish_, .006, .002), '#2f5f8a', 'matte', at=(0, .195, .342), crease=40)
    m.put(plate([[-.046, 0], [-.098, .034], [-.086, 0], [-.098, -.034]], .006, .002), '#2f5f8a', 'matte', at=(0, .195, .342), crease=40)
    m.put(ball((.007, .007, .004), 1), '#f6ecd2', 'matte', at=(.052, .202, .346), crease=180)
    return m


def pail(m, water='#7fd3e6', n=16):
    """A bucket of staves with two hoops, water inside and a handle of rope."""
    for i in range(n):
        a = i / n * TAU
        w = TAU / n * .5
        t = np.linspace(-w * 1.004, w * 1.004, 4)
        out = np.concatenate([np.stack([np.sin(t), np.cos(t)], 1) * 1.0, np.stack([np.sin(t[::-1]), np.cos(t[::-1])], 1) * .915])
        V, T = plate(out, 1, 0)
        k = V[:, 2] + .5
        r = .250 + .085 * k
        V = np.column_stack([V[:, 0] * r, k * (.600 + .012 * np.sin(i * 2.7)), V[:, 1] * r])
        F = np.cross(V[T[0, 1]] - V[T[0, 0]], V[T[0, 2]] - V[T[0, 0]])
        m.put((V, T[:, ::-1]), wood(('#c08c54', '#b57f49', '#cc9a62')[i % 3], 1, seed=i, grain=.26), 'wood', turn=(0, np.degrees(a), 0), crease=30)
    for y in (.13, .46):
        r = .250 + .085 * y / .6
        m.put(lathe([[r + .000, y - .032], [r + .013, y - .030], [r + .016, y + .030], [r + .004, y + .032]], 32), '#6c7482', 'iron', crease=40)
        m.put(ball((.013, .013, .008), 1), '#4a505c', 'iron', at=(0, y, r + .017), crease=180)
    m.put(lathe([[.245, .03], [.0, .031]][::1], 24), wood('#a5743f', 0), 'wood', crease=180)
    s = np.linspace(0, 1, 9)
    water_ = np.array([[.312 * (1 - q) + 1e-4, .470 + .006 * np.sin(q * 14)] for q in s])
    m.put(lathe(water_, 26), lambda P, N: mix(np.broadcast_to(tone(water), P.shape), np.broadcast_to(tone('#e9fbff'), P.shape), smooth(.6, 1., np.sin(np.hypot(P[:, 0], P[:, 2]) * 60)) * .6), 'glaze', crease=180)
    for s_ in (-1, 1):
        m.put(box(.050, .135, .022, .010, 2), wood('#8a5a3c', 1, seed=s_), 'wood', at=(s_ * .345, .600, 0), turn=(0, 90, 0))
    p = [(-.352, .625, 0), (-.335, .78, 0), (-.20, .905, .0), (0, .940, .0), (.20, .905, .0), (.335, .78, 0), (.352, .625, 0)]
    q = spline(np.array(p, float), 46)
    m.put(tube(q, .017 * (1 + .16 * np.sin(np.arange(46) * 1.7)), 8, 46), fade('#e0c27a', '#a98742', 1, .6, .95, vary=.2), 'cloth', crease=180)
    for s_ in (-1, 1):
        m.put(ball((.030, .030, .030), 1), '#c9a55c', 'cloth', at=(s_ * .355, .622, 0), crease=180)


def bucket(name):
    m = Model(name)
    pail(m)
    # Two small fish looking out of the water.
    for x, z, t, dye in ((-.09, .03, 40, '#ff9a4a'), (.11, -.05, 200, '#fff3e6')):
        since = m.count
        m.put(ball((.048, .046, .115), 2), fade(dye, '#fff6ea', 1, -.03, .005), 'glaze', crease=180)
        m.put(sheet(lambda u, v: ((v - .5) * .02, (v - .5) * .13 * (.3 + u), -.10 - u * .10), 5, 5, .006), dye, 'satin', crease=60)
        for s_ in (-1, 1):
            m.put(ball((.010, .013, .013), 1), '#23202c', 'glaze', at=(s_ * .040, .016, .058), crease=180)
        m.group(at=(x, .478, z), turn=(-8, t, 0), since=since)
    return m


def stall(name):
    m = Model(name)
    glowing(m)
    OAK, DARK = '#a8703f', '#6b4430'
    for x in (-.62, .62):
        for z, h in ((-.32, 1.66), (.30, 1.44)):
            m.put(box(.080, h, .080, .016, 2, (1, 9, 1)), wood(DARK, 1, seed=x * 3 + z, grain=.26), 'wood', at=(x, h / 2, z))
            m.put(box(.125, .055, .125, .016, 2), stone('#a7a9a8', moss=.3, seed=x + z), 'stone', at=(x, .026, z))
    # Counter of three planks, drawers behind, a cloth with waves in front.
    for i, z in enumerate((-.19, .02, .23)):
        m.put(box(1.48, .058, .200, .014, 2, (14, 1, 2)), wood(('#c08c54', '#b57f49', '#c69660')[i], 0, seed=i, grain=.26), 'wood', at=(0, .635, z))
    m.put(box(1.30, .055, .045, .010), wood(DARK, 0, seed=4), 'wood', at=(0, .12, .28))
    m.put(box(1.22, .50, .040, .008), wood(OAK, 0, seed=6), 'wood', at=(0, .36, -.30))

    def waves(P, N):
        c = np.broadcast_to(tone('#2f6690'), P.shape)
        s = .20
        y = np.floor(P[:, 1] / (s * .5))
        best = np.zeros(len(P))
        for k in (1, 0):  # rows of scales, each over the one above
            r = y + k
            cx = (np.floor(P[:, 0] / s - (r % 2) * .5) + .5 + (r % 2) * .5) * s
            d = np.hypot(P[:, 0] - cx, P[:, 1] - r * s * .5 + s * .5) / (s * .56)
            on = d < 1
            best = np.where(on, np.maximum(smooth(.11, .06, np.abs(d - .93)), np.maximum(smooth(.10, .05, np.abs(d - .64)), smooth(.26, .20, d))), best)
        c = mix(c, np.broadcast_to(tone('#e6f3f7'), P.shape), best * .9)
        return mix(c, np.broadcast_to(tone('#1f4a6e'), P.shape), smooth(.135, .125, P[:, 1]) + smooth(.575, .585, P[:, 1]))
    m.put(sheet(lambda u, v: ((u - .5) * 1.18, .095 + v * .515, .318 + .012 * np.sin(u * 40) * (1 - v * .8)), 78, 32, .012), waves, 'cloth', crease=180)
    # The awning: striped cloth that hangs between the beams, with a scalloped edge.
    for z, y in ((-.36, 1.635), (.36, 1.425)):
        m.put(box(1.62, .060, .060, .014, 2, (12, 1, 1)), wood(DARK, 0, seed=z), 'wood', at=(0, y, z))
    for x in (-.62, .62):
        m.put(tube([(x, 1.635, -.40), (x, 1.395, .42)], .022, 8, 4), wood(DARK, 2, seed=x), 'wood', crease=60)
    red, white = tone('#e0493c'), tone('#fff4de')

    def cloth(P, N):
        k = np.floor((P[:, 0] + .84) / .1866)
        return np.where((k % 2 == 0)[:, None], red, white) * (.92 + .16 * noise(P, 14))[:, None]

    def awning(u, v):
        x = (u - .5) * 1.68
        belly = .5 + .5 * np.cos((x + .84) / .1866 * TAU)
        z = -.44 + v * .96
        return x, 1.722 - v * .262 - .028 * np.sin(v * PI) - .012 * belly * np.sin(v * PI), z
    m.put(sheet(awning, 73, 9, .012), cloth, 'cloth', crease=70)
    for z0, y0, tilt in ((.52, 1.460, .02), (-.44, 1.722, -.02)):
        def hem(u, v, z0=z0, y0=y0, tilt=tilt):
            x = (u - .5) * 1.68
            f = ((x + .84) / .1866) % 1
            return x, y0 - v * (.055 + .075 * np.sqrt(np.maximum(1 - (2 * f - 1) ** 2, 0))), z0 + tilt * v + .006 * np.sin(x * 30)
        m.put(sheet(hem, 91, 4, .008), cloth, 'cloth', crease=70)
    # Rice balls on a leaf, a jar of glow worms, golden flies on a card, a basket of worms.
    m.put(sheet(lambda u, v: (-.43 + (u - .5) * .40, .668 + .012 * np.cos(u * PI) ** 2, .10 + (v - .5) * .17 * np.sin(np.clip(u, .03, .97) * PI) ** .5), 18, 6, .006), fade('#6fae48', '#3f7a35', 0, -.6, -.25), 'satin', crease=60)
    a = np.linspace(0, TAU, 30, endpoint=False)
    tri = np.stack([np.sin(a) * .072 * (1 + .10 * np.cos(3 * a)), np.cos(a) * .070 * (1 + .16 * np.cos(3 * a))], 1)
    for x, y, z, t in ((-.51, .735, .08, 8), (-.37, .735, .10, -14), (-.44, .735, .16, 3)):
        m.put(plate(tri, .066, .020), lambda P, N: np.broadcast_to(tone('#fffdf6'), P.shape) * (.90 + .14 * noise(P, 90))[:, None], 'matte', at=(x, y, z), turn=(-8, t, 0), crease=60)
        m.put(box(.052, .055, .072, .006), '#26352b', 'satin', at=(x, y - .042, z), turn=(-8, t, 0))
    m.put(lathe([[0, .664], [.088, .664], [.098, .680], [.100, .800], [.092, .835], [.070, .850], [.070, .868]], 24), fade('#d8f3ea', '#a6dcd0', 1, .67, .86), 'glaze', at=(-.10, 0, .10), crease=50)
    m.put(lathe([[.078, .866], [.080, .872], [.080, .896], [.070, .904], [0, .906]], 22), wood('#8a5a3c', 0), 'wood', at=(-.10, 0, .10), crease=50)
    m.put(ring(.078, .007, 22, 5), '#c23a34', 'cloth', at=(-.10, .862, .10), crease=180)
    rng = np.random.default_rng(3)
    for i in range(9):
        t = rng.uniform(-1.2, 1.2)
        m.put(ball((.011, .011, .011), 1), '#f4ff9a', 'glow', at=(-.10 + np.sin(t) * .101, rng.uniform(.70, .82), .10 + np.cos(t) * .101), crease=180, glow='#d8ff5a')
    m.put(box(.30, .016, .235, .005), plain('#fff4dc', vary=.05), 'matte', at=(.20, .672, .12), turn=(0, -6, 0))
    for i, x in enumerate((.11, .20, .29)):
        o = np.array([x, .690, .12 + (i - 1) * -.010])
        m.put(ball((.013, .012, .036), 1), '#e8a81f', 'gold', at=o, crease=180)
        for s in (-1, 1):
            m.put(ball((.026, .003, .013), 1), '#fff0b0', 'satin', at=o + [s * .026, .010, -.008], turn=(0, s * 25, s * 16), crease=180)
        m.put(tube([o + [0, 0, .034], o + [0, -.008, .056], o + [.012, -.010, .060]], .0028, 5, 6), '#b8bcc6', 'iron', crease=180)
    m.put(lathe([[0, .664], [.085, .664], [.112, .735], [.104, .738], [.080, .690], [0, .688]], 22), fade('#d6b06a', '#9a7440', 1, .67, .74, vary=.25), 'cloth', at=(.52, 0, .10), crease=50)
    for y in (.685, .710, .735):
        m.put(ring(.092 + (y - .685) * .40, .007, 26, 5), '#b8904c', 'cloth', at=(.52, y, .10), crease=180)
    for i in range(7):
        t = i * .9
        o = np.array([.52 + np.cos(t) * .045, .705 + (i % 3) * .008, .10 + np.sin(t) * .045])
        m.put(tube([o, o + [.018, .012, .012], o + [.034, .002, -.004], o + [.048, .010, .010]], .0085, 6, 10), ('#e58a7c', '#d6705f')[i % 2], 'glaze', crease=180, edge=0)
    # Price tags on little sticks.
    for x in (-.28, .06, .39):
        m.put(tube([(x, .665, .235), (x, .745, .230)], .005, 5, 2), KNOT, 'matte')
        m.put(box(.070, .048, .008, .003), plain('#fff4dc'), 'matte', at=(x, .755, .234), turn=(-8, 0, 0))
        m.put(ball((.010, .010, .003), 1), '#d23c30', 'matte', at=(x - .014, .757, .240), crease=180)
        m.put(box(.022, .006, .004, .001), '#33303a', 'matte', at=(x + .014, .757, .240), turn=(-8, 0, 0))
    # A paper lantern at the corner, bells of glass that the wind plays.
    m.put(tube([(.62, 1.40, .42), (.62, 1.30, .45)], .005, 5, 2), '#3b2a2a', 'matte')
    a = np.linspace(-1.2, 1.2, 17)
    m.put(lathe([[np.cos(t) * .098 * (1 + .035 * (i % 2)), 1.185 + np.sin(t) * .108] for i, t in enumerate(a)], 22, flat=False), fade('#fff0c8', '#ffb45a', 1, 1.28, 1.09), 'glow', at=(.62, 0, .45), crease=60, glow='#ff9a3c')
    for y in (1.292, 1.078):
        m.put(lathe([[0, -.012], [.044, -.012], [.044, .012], [0, .012]], 16), '#2f2430', 'lacquer', at=(.62, y, .45), crease=40)
    m.put(tube([(.62, 1.07, .45), (.62, .98, .45)], [.006, .016], 7, 4), '#d23c30', 'cloth')
    for x in (-.45, -.33):
        m.put(tube([(x, 1.43, .46), (x, 1.345, .46)], .003, 4, 2), '#efe8d2', 'matte')
        m.put(lathe([[.010, 1.345], [.040, 1.325], [.048, 1.290], [.040, 1.262]][::-1], 16), fade('#bfeaf2', '#7fb8e0', 1, 1.26, 1.34), 'glaze', at=(x, 0, .46), crease=60)
        m.put(box(.030, .095, .003, .001), '#fff4dc' if x < -.4 else '#ffc4d4', 'matte', at=(x, 1.175, .462), turn=(0, 20, 4))
        m.put(tube([(x, 1.27, .46), (x, 1.22, .46)], .002, 4, 2), '#efe8d2', 'matte')
    # Rods that lean on the side, the bucket and the box of who sells.
    for i in range(3):
        cane(m, [(.80 + i * .012, .02, .26 - i * .11), (.885, .95, .15 - i * .10), (.90 - i * .01, 1.95 + i * .06, -.04 - i * .10)], .020, i, 5, ('#c9a15c', '#a9843f', '#d8bd74')[i], rows=12, sides=6)
        since = m.count
        for k in range(7):
            m.put(ring(.024, .006, 9, 4), ('#3f7a72', '#c23a34', '#3b4a7a')[i], 'cloth', at=(0, k * .011, 0), crease=180)
        m.group(at=(.812 + i * .012, .16, .245 - i * .11), turn=(-6, 0, -2), since=since)
    since = m.count
    pail(m, n=10)
    m.group(at=(-.94, 0, .16), turn=(0, 30, 0), size=.52, since=since)
    # The flag: a carp of cloth in the wind.
    m.put(tube([(-.62, .03, -.42), (-.62, 2.52, -.42)], [.032, .022], 9, 8), wood(DARK, 1, seed=11), 'wood', crease=60)
    m.put(ball((.055,) * 3, 2), '#e8b23c', 'gold', at=(-.62, 2.555, -.42), crease=180)
    s = np.linspace(0, 1, 30)
    axis = spline(np.array([(-.56, 2.34, -.42), (-.28, 2.36, -.37), (.02, 2.27, -.45), (.30, 2.29, -.40), (.46, 2.25, -.42)]), 30)
    w = np.interp(s, [0, .06, .25, .7, .92, 1], [.118, .135, .142, .100, .066, .062])
    since = m.count
    V, T = tube(axis, w, 16, 30, caps=False)
    m_red, m_low, m_line = tone('#f05a46'), tone('#fff0dc'), tone('#8f1f24')

    def carp(P, N):
        i = np.linalg.norm(P[:, None] - axis[None], axis=2).argmin(1)
        t, h = s[i], (P[:, 1] - axis[i, 1]) / w[i]
        q = np.floor(t * 17)
        off = np.arctan2(P[:, 2] - axis[i, 2], h * w[i]) / TAU * 12 + (q % 2) * .5
        e = np.hypot((t * 17 - q) * 1.0, (off % 1 - .5) * 1.5)
        c = mix(np.broadcast_to(m_red, P.shape), np.broadcast_to(m_low, P.shape), smooth(-.45, -.75, h))
        c = mix(c, np.broadcast_to(tone('#ffb09a'), P.shape), smooth(.10, .04, np.abs(e - .72)) * (t > .26) * (h > -.5) * .9)
        return mix(c, np.broadcast_to(m_low, P.shape), smooth(.030, .020, np.abs(t - .245)) + smooth(.04, .03, t))
    m.put((V, T), carp, 'cloth', crease=80)
    m.put((V, T[:, ::-1]), '#8a2f2c', 'cloth', size=1, crease=80, edge=0)
    for z in (-1, 1):
        o = axis[4] + np.array([0, .045, z * .125])
        m.put(ball((.050, .050, .016), 2), '#fffdf6', 'satin', at=o, crease=180)
        m.put(ball((.028, .028, .012), 2), '#23202c', 'glaze', at=o + [.0, 0, z * .010], crease=180)
        m.put(ball((.009, .009, .006), 1), '#ffffff', 'glaze', at=o + [-.008, .012, z * .021], crease=180)
        m.put(sheet(lambda u, v, z=z: (axis[12][0] + u * .15, axis[12][1] - .03 - v * .07 * (.4 + u), axis[12][2] + z * (.125 + u * .05)), 6, 5, .006), '#ffb09a', 'cloth', crease=60)
    e = axis[-1]
    out = np.array([[-.01, .062], [.12, .105], [.25, .205], [.215, .09], [.175, .0], [.215, -.09], [.25, -.205], [.12, -.105], [-.01, -.062]])
    m.put(plate(out, .016, .004), fade('#f05a46', '#ffc4b0', 0, .0, .24), 'cloth', at=e, turn=(0, 8, 0), crease=40)
    m.put(tube([(-.62, 2.44, -.42), (-.565, 2.45, -.42)], .006, 5, 2), '#efe8d2', 'matte')
    m.put(tube([(-.62, 2.24, -.42), (-.565, 2.23, -.42)], .006, 5, 2), '#efe8d2', 'matte')
    return m


MODELS = {
    'attivita/fishing_rod-v2': rod,
    'attivita/tackle_box-v2': tackle_box,
    'attivita/fishing_bucket-v2': bucket,
    'attivita/fishing_float': float_,
    'attivita/bait_stall-v3': stall,
}

"""Small things of the plots: fence, sign, banner, parcel, terminal, stairs, bench, and the three ages of the vegetable bed."""
from kit import *

OAK, OAK_DARK, CEDAR, PLUM = '#b07a4c', '#7c5236', '#c89460', '#5d3b30'


def rope(m, at, r, turns=3, thick=.014, colour='#d8c08a', turn=(0, 0, 0), squash=1.0):
    """Turns of straw rope round a post."""
    since = m.count
    for i in range(turns):
        V, T = ring(r, thick, 16, 6)
        m.put((V, T), wood(colour, grain=.3, seed=i), 'cloth', at=(0, i * thick * 1.7, 0), turn=(2, i * 40, 2), crease=180)
    m.group(at=at, turn=turn, since=since)


def nail(m, at, r=.016, turn=(90, 0, 0)):
    m.put(lathe([[r, 0], [r * .95, r * .35], [r * .5, r * .7], [0, r * .8]], 8, flat=True), '#5b5a60', 'iron', at=at, turn=turn, crease=60)


def post(m, x, z, h, r=.085, seed=0, turn=(0, 0, 0)):
    """A trunk squared by hand with a copper cap on it."""
    since = m.count
    m.put(box(r * 2, h, r * 2, r * .32, 2, (1, 6, 1)), wood(OAK_DARK, 1, seed=seed, grain=.26), 'wood', at=(0, h / 2, 0))
    m.put(lathe([[r * 1.22, h - .035], [r * 1.26, h - .01], [r * 1.2, h + .01], [r * .5, h + .065], [0, h + .08]], 4, flat=True), stone('#7fa08c', vary=.2, seed=seed), 'brass', turn=(0, 45, 0), crease=30)
    m.group(at=(x, 0, z), turn=turn, since=since)


def fence(name):
    m = Model(name)
    for i, x in enumerate((-.93, -.31, .31, .93)):
        post(m, x, 0, .74 + (i % 2) * .012, .068, i, (0, 0, (-1, .8, -.6, 1)[i]))
        for y in (.27, .55):
            nail(m, (x, y, .106), .016)
    for k, y in enumerate((.27, .55)):
        # Rails with the bend of the branch they come from.
        s = np.linspace(-1, 1, 9)
        p = np.stack([s * 1.02, y + .012 * np.sin(s * 5 + k * 2), .078 + .004 * np.cos(s * 7)], 1)
        m.put(tube(p, .040, 10, 28, squash=.62), wood(OAK, 0, seed=k + 5, grain=.24), 'wood', crease=70)
    # Split bamboo between the rails, tied with dark cord.
    for i, x in enumerate(np.linspace(-.80, .80, 11)):
        if min(abs(x - c) for c in (-.93, -.31, .31, .93)) < .09:
            continue
        h = .66 + .02 * np.sin(i * 2.4)
        prof = [[.021, .05]] + [q for y in np.linspace(.18, h - .1, 3) for q in ([.021, y - .012], [.026, y], [.021, y + .012])] + [[.021, h], [.012, h + .004], [0, h - .006]]
        m.put(lathe(prof, 8, flat=True), fade('#c8bd72', '#93a45a', vary=.1), 'satin', at=(x, 0, .02), turn=(0, i * 33, np.sin(i * 1.9) * 1.6), crease=50)
        for y in (.27, .55):
            m.put(ring(.036, .008, 10, 5), '#4a3a39', 'cloth', at=(x, y, .032), turn=(90, 0, 0), size=(1, 1.9, 1.0), crease=180)
    for i, x in enumerate((-.93, .31)):
        rope(m, (x, .39, 0), .098, 3, .013)
    return m


def sign(name):
    m = Model(name)
    m.materials['#cb8a8a'] = dict(rough=.6, metal=0, color='#cb8a8a')
    for x in (-.20, .20):
        m.put(box(.066, .70, .066, .016, 2, (1, 6, 1)), wood(OAK_DARK, 1, seed=x * 9, grain=.26), 'wood', at=(x, .35, -.035))
        m.put(rock((.085, .045, .08), int(x * 10 + 4), 1), stone('#aeb0ac', moss=.4), 'stone', at=(x, .018, -.03), crease=35)
    # The board: one slab of cedar with its bark edge, and paper framed on it.
    s = np.linspace(-1, 1, 15)
    top = np.stack([s * .345, .715 + .010 * np.sin(s * 5)], 1)
    low = np.stack([s[::-1] * .350, .385 + .012 * np.sin(s[::-1] * 6 + 1)], 1)
    m.put(plate(np.concatenate([top, low]), .06, .014), wood(CEDAR, 0, seed=3, grain=.22), 'wood', crease=35)
    m.put(box(.57, .225, .016, .006, 1), wood(OAK_DARK, 0, seed=4), 'wood', at=(0, .55, .032))
    m.put(box(.535, .19, .014, .004, 1), plain('#f1e7cd', vary=.035), 'matte', at=(0, .55, .038), edge=.4)
    # A plum blossom in the owner's colour, then two strokes of the brush.
    a = np.linspace(0, TAU, 50, endpoint=False)
    r = .050 * (.80 + .20 * np.abs(np.cos(a * 2.5)) ** .8) + .008
    m.put(plate(np.stack([np.sin(a) * r, np.cos(a) * r], 1), .014, .004), lambda P, N: np.broadcast_to(.80 + .22 * smooth(.01, .05, np.linalg.norm(P[:, :2], axis=1)), (3, len(P))).T, '#cb8a8a', at=(-.185, .55, .050), crease=40)
    m.put(ball((.013, .013, .008), 1), '#e8b64e', 'gold', at=(-.185, .55, .060), crease=180)
    for k in range(5):
        b = k * TAU / 5
        m.put(ball((.005, .005, .004), 0), '#e8b64e', 'gold', at=(-.185 + np.sin(b) * .024, .55 + np.cos(b) * .024, .059), crease=180)
    for y, x0, x1 in ((.587, -.095, .225), (.517, -.09, .165)):
        t = np.linspace(0, 1, 12)
        w = .013 * (.45 + .75 * np.sin(PI * np.clip(t * .9 + .1, 0, 1)) ** .6) * (1 - .55 * t ** 6)
        px, mid = x0 + (x1 - x0) * t, y + .004 * np.sin(t * 6)
        m.put(plate(np.concatenate([np.stack([px, mid + w], 1), np.stack([px, mid - w], 1)[::-1]]), .006), '#3a3233', 'matte', at=(0, 0, .046), crease=30)
    # A little roof of planks and copper against the rain.
    for q in (-1, 1):
        m.put(box(.80, .028, .125, .009, 2, (8, 1, 1)), wood(OAK, 0, seed=q + 7), 'wood', at=(0, .795, q * .050), turn=(q * 27, 0, 0))
    m.put(tube([[-.405, .828, 0], [.405, .828, 0]], .022, 8, 2), stone('#7fa08c', vary=.2), 'brass', crease=60)
    for x in (-.405, .405):
        m.put(ball((.026, .030, .030), 1), stone('#7fa08c', vary=.2), 'brass', at=(x, .828, 0), crease=180)
    # A bell of red cord at one side.
    m.put(tube([[.31, .77, .05], [.312, .70, .06], [.31, .66, .058]], .006, 6, 6), '#b8443c', 'cloth', crease=180)
    m.put(lathe([[.020, 0], [.026, .010], [.027, .024], [.016, .040], [0, .044]], 12, 10), '#e0b458', 'gold', at=(.31, .625, .058), crease=180)
    return m


def banner(name):
    m = Model(name)
    m.materials['#8e829c'] = dict(rough=.88, metal=0, color='#8e829c')
    m.put(lathe([[.205, 0], [.215, .03], [.20, .075], [.13, .10], [.10, .105], [0, .105]], 8, flat=True), stone('#aeb0ac', moss=.3), 'stone', crease=30)
    m.put(lathe([[.075, .10], [.080, .125], [.055, .15], [0, .15]], 16, flat=True), '#8a7a4c', 'brass', crease=40)
    m.put(tube([[0, .1, 0], [0, 1.72, 0]], .030, 12, 12), wood('#4c322d', 1, grain=.2), 'lacquer', crease=60)
    for y in (.55, 1.0):
        m.put(lathe([[.031, 0], [.037, .006], [.037, .03], [.031, .036]], 12, flat=True), '#e0b458', 'gold', at=(0, y, 0), crease=40)
    m.put(lathe([[.03, 1.71], [.052, 1.725], [.035, 1.745], [.056, 1.775], [.058, 1.80], [.030, 1.835], [0, 1.855]], 16, 16), '#e3b659', 'gold', crease=60)
    m.put(tube([[-.055, 1.63, 0], [.60, 1.655, 0]], .019, 10, 8), wood('#4c322d', 0), 'lacquer', crease=60)
    m.put(ball(.028, 1), '#e3b659', 'gold', at=(.605, 1.655, 0), crease=180)
    m.put(ball(.024, 1), '#e3b659', 'gold', at=(-.06, 1.63, 0), crease=180)
    wave = lambda x, y: .035 * np.sin(x * 9 + (1.6 - y) * 3.2) * (1.62 - y) + .012 * np.sin(x * 17 - y * 6)
    X0, X1, Y0, Y1 = .085, .565, .60, 1.585
    def cloth(u, v):
        x, y = X0 + (X1 - X0) * u, Y1 - (Y1 - Y0) * v
        y = y - .045 * np.cos(u * PI * 2 * 2.5) * smooth(.93, 1, v)
        return x, y, wave(x, y)
    def dye(P, N):
        x, y = P[:, 0], P[:, 1]
        weave = noise(P * [70, 40, 1], 1) * .06
        c = .93 + weave - .20 * smooth(1.1, .6, y)
        line = (smooth(.012, .006, np.abs(x - X0 - .035)) + smooth(.012, .006, np.abs(x - X1 + .035)))
        band = smooth(.026, .016, np.abs(y - .76))
        return np.clip(c * .86 * (1 + .75 * np.clip(line + band, 0, 1)), 0, 1.0)[:, None] * np.ones(3)
    m.put(sheet(cloth, 27, 34, .012), dye, '#8e829c', crease=60)
    # The crest: a cherry blossom of gold in a ring.
    cx, cy = .325, 1.27
    def on(shape, at, material='gold', colour='#e9c063'):
        V, T = shape
        V = V + [at[0], at[1], 0]
        for z, flip in ((.012, 1), (-.012, -1)):
            W = V * [1, 1, 1.0]
            W[:, 2] = W[:, 2] * flip + wave(V[:, 0], V[:, 1]) + z
            m.put((W, T if flip > 0 else T[:, ::-1]), colour, material, crease=40)
    a = np.linspace(0, TAU, 40, endpoint=False)
    c = lambda r: np.stack([np.cos(a) * r, np.sin(a) * r], 1)
    on(plate(c(.165), .008, .002, c(.148)), (cx, cy))
    for k in range(5):
        b = k * TAU / 5
        t = np.linspace(0, 1, 9)
        w = .050 * np.sin(PI * t ** .8) ** .8
        y = .022 + t * .105
        o = np.concatenate([np.stack([w, y], 1), [[0, .108]], np.stack([-w, y], 1)[::-1]])[1:-1]
        o = o @ np.array([[np.cos(b), -np.sin(b)], [np.sin(b), np.cos(b)]])
        on(plate(o, .008, .002), (cx, cy))
    on(ball((.018, .018, .008), 1), (cx, cy), 'lacquer', '#b8443c')
    for i, x in enumerate(np.linspace(X0 + .03, X1 - .03, 5)):
        m.put(ring(.030, .008, 12, 6), '#b8443c', 'cloth', at=(x, 1.612 + x * .038, 0), turn=(0, 0, 90), crease=180)
    # Cords with a tassel.
    for x, y0 in ((.60, 1.64),):
        p = [[x, y0, 0], [x + .008, 1.50, .012], [x, 1.36, 0]]
        m.put(tube(p, .007, 6, 8), '#b8443c', 'cloth', crease=180)
        m.put(ball(.020, 1), '#e3b659', 'gold', at=(x, 1.35, 0), crease=180)
        m.put(lathe([[.026, 0], [.022, .06], [.010, .105], [0, .11]], 10, 8), fade('#c2473e', '#8e2f30'), 'cloth', at=(x, 1.235, 0), crease=180)
    return m


def parcel(name):
    m = Model(name, ground=False)
    # A crate of planks wrapped in cloth, tied with a red cord.
    W, H, D = .50, .30, .36
    y0 = -.18
    for i, (h, s) in enumerate(((.096, 1), (.096, 2), (.096, 3))):
        y = y0 + .012 + h * i + h / 2 + i * .003
        for z in (-1, 1):
            m.put(box(W, h, .024, .007, 1, (6, 2, 1)), wood(CEDAR, 0, seed=i * 3 + z, grain=.24), 'wood', at=(0, y, z * (D / 2 - .012)))
        for x in (-1, 1):
            m.put(box(.024, h, D - .05, .007, 1, (1, 2, 5)), wood(CEDAR, 2, seed=i * 5 + x, grain=.24), 'wood', at=(x * (W / 2 - .012), y, 0))
    m.put(box(W - .04, .25, D - .04, .01), '#6a452e', 'wood', at=(0, y0 + .14, 0))
    for x in (-1, 1):
        for z in (-1, 1):
            m.put(box(.036, .305, .036, .008), wood(OAK_DARK, 1, seed=x + z), 'wood', at=(x * (W / 2 - .006), y0 + .153, z * (D / 2 - .006)))
            m.put(box(.044, .036, .044, .007), '#8d8157', 'brass', at=(x * (W / 2 - .006), y0 + .018, z * (D / 2 - .006)))
            nail(m, (x * (W / 2 - .006), y0 + .26, z * (D / 2 + .012)), .009, (90 if z > 0 else -90, 0, 0))
    for i, z in enumerate((-.128, 0, .128)):
        m.put(box(W + .035, .026, .122, .008, 1, (6, 1, 2)), wood('#d3a26c', 0, seed=i + 20, grain=.22), 'wood', at=(0, y0 + .322, z))
    top = y0 + .336
    # The cloth over the lid.
    def scarf(u, v):
        s, t = (u - .5) * 2, (v - .5) * 2
        x, z = s * .155, t * .245
        far = np.abs(t) * .305
        over = smooth(.199, .23, far)
        zz = np.sign(t) * (np.minimum(far, .199) + .003 * over)
        y = top + .004 - np.maximum(far - .199, 0) + .003 * np.sin(s * 9 + t * 4) - .012 * over * np.cos(s * 6)
        return x, y, zz
    def cloth(P, N):
        x, z = P[:, 0], P[:, 2]
        k = np.stack([np.sin(x * 62), np.sin((np.abs(z) - P[:, 1]) * 62)], 1)
        dots = smooth(.72, .84, k[:, 0] * k[:, 1])
        edge = smooth(.128, .134, np.abs(x))
        return mix(mix(np.broadcast_to(tone('#38735f'), P.shape), np.broadcast_to(tone('#e8dcb8'), P.shape), dots * .85), np.broadcast_to(tone('#1f4a40'), P.shape), edge * .8)
    m.put(sheet(scarf, 26, 44, .008), cloth, 'cloth', crease=50)
    # Cord and bow.
    red = '#c5413a'
    for x in (-.19, .19):
        q = .006
        p = [[x, y0 + .02, D / 2 + .008 + q], [x, y0 + .30, D / 2 + .008 + q], [x, top + q, D / 2 + .012], [x, top + q, 0], [x, top + q, -D / 2 - .012], [x, y0 + .30, -D / 2 - .008 - q], [x, y0 + .02, -D / 2 - .008 - q]]
        m.put(tube(p, .009, 5, 24), red, 'cloth', crease=180)
    m.put(tube([[-.24, top + .014, 0], [0, top + .018, 0], [.24, top + .014, 0]], .009, 6, 16), red, 'cloth', crease=180)
    for s in (-1, 1):
        m.put(tube([[0, top + .02, 0], [s * .05, top + .050, .018], [s * .105, top + .042, .010], [s * .10, top + .018, -.012], [s * .04, top + .018, -.008], [0, top + .02, 0]], .011, 6, 24, squash=.7), red, 'cloth', crease=180)
        m.put(tube([[0, top + .02, 0], [s * .035, top + .018, .05], [s * .055, top + .012, .105]], .010, 6, 10, squash=.6), red, 'cloth', crease=180)
    m.put(ball((.020, .017, .020), 1), '#a9332f', 'cloth', at=(0, top + .024, 0), crease=180)
    # The label with the seal of the shop.
    m.put(box(.150, .115, .006, .002, 1, (3, 3, 1)), plain('#f3e9cf', vary=.05), 'matte', at=(0, y0 + .155, D / 2 + .004), turn=(0, 0, -3), edge=.3)
    a = np.linspace(0, TAU, 24, endpoint=False)
    m.put(plate(np.stack([np.cos(a), np.sin(a)], 1) * .032, .004), '#bb3b35', 'matte', at=(-.034, y0 + .158, D / 2 + .008))
    m.put(plate(np.stack([np.cos(a), np.sin(a)], 1) * .020, .003, 0, np.stack([np.cos(a), np.sin(a)], 1) * .014), '#f7e7d0', 'matte', at=(-.034, y0 + .158, D / 2 + .010))
    for i, w in enumerate((.052, .040, .046)):
        m.put(box(w, .006, .003, .001), '#4a3d39', 'matte', at=(.010 + w / 2, y0 + .180 - i * .021, D / 2 + .008), turn=(0, 0, -3))
    return m


def terminal(name):
    m = Model(name, ground=True)
    m.materials['terminal-display'] = dict(rough=.35, metal=0)
    # The base: dark lacquer on a wooden heart, keys like river stones.
    m.put(box(.66, .034, .42, .015, 2, (6, 1, 4)), plain('#2f3a44', vary=.03), 'lacquer', at=(0, .030, .02))
    m.put(box(.665, .010, .425, .004, 1), '#d9b064', 'brass', at=(0, .016, .02))
    for x in (-.26, .26):
        for z in (-.13, .17):
            m.put(lathe([[.022, 0], [.026, .004], [.024, .014]], 10, flat=True), '#54443a', 'wood', at=(x, 0, z))
    m.put(box(.57, .008, .215, .003), '#1e262f', 'matte', at=(0, .0465, -.025), edge=0)
    keys = np.array([tone('#e9e2d0'), tone('#ded5c0'), tone('#f0e9d9')])
    for r in range(4):
        n = 11 if r < 3 else 0
        for i in range(n):
            c = '#d4574d' if (r, i) == (0, 0) else '#7fb7a2' if (r, i) in ((2, 10), (1, 10)) else keys[(r * 5 + i * 3) % 3]
            m.put(box(.040, .014, .038, .006, 1), plain(c, vary=.02), 'satin', at=(-.250 + i * .050, .053, -.105 + r * .050), edge=.6)
        if r == 3:
            for x, w in ((-.205, .13), (0, .24), (.205, .13)):
                m.put(box(w, .014, .038, .006, 1), plain(keys[0], vary=.02), 'satin', at=(x, .053, .045), edge=.6)
    m.put(box(.16, .006, .088, .003, 1), '#41505c', 'satin', at=(0, .0475, .142))
    # The lid opens on a hinge at the back, facing +z.
    since = m.count
    m.put(box(.66, .40, .020, .012, 2, (6, 4, 1)), wood('#6d4a38', 0, grain=.12), 'lacquer', at=(0, .20, 0))
    m.put(box(.655, .395, .006, .003), '#1b222b', 'matte', at=(0, .20, .010), edge=0)
    def screen(P, N):
        x, y = P[:, 0] / .30, (P[:, 1]) / .17
        c = mix(np.broadcast_to(tone('#173247'), P.shape), np.broadcast_to(tone('#2f6f7f'), P.shape), smooth(-1, 1, y))
        return c
    V, T = box(.60, .335, .004, .0, 1, (16, 10, 1))
    m.put((V, T), screen, 'terminal-display', at=(0, .205, .0135), glow='#1f4d57', ao=0, edge=0)
    # Lines of work: a hill of light, a sun, words nobody reads.
    glow = lambda c: dict(material='terminal-display', ao=0, edge=0)
    rng = np.random.default_rng(5)
    colours = ['#8ff0d6', '#f7cf7e', '#ff9fb0', '#bfe8ff']
    for r in range(8):
        x = -.265 + (r % 3 > 0) * .03
        for _ in range(rng.integers(2, 4)):
            w = rng.uniform(.03, .10)
            if x + w > .07:
                break
            m.put(box(w, .011, .002, 0), colours[rng.integers(4)], 'terminal-display', at=(x + w / 2, .335 - r * .034, .0165), glow='#5fae9c', ao=0, edge=0)
            x += w + .015
    a = np.linspace(0, TAU, 24, endpoint=False)
    m.put(plate(np.stack([np.cos(a), np.sin(a)], 1) * .058, .002), '#ffb27c', 'terminal-display', at=(.18, .255, .0165), glow='#b8603c', ao=0, edge=0)
    for k in range(5):
        b = k * TAU / 5
        m.put(plate(np.stack([np.cos(a) * .017, np.sin(a) * .024], 1), .002), '#fff0e4', 'terminal-display', at=(.18 + np.sin(b) * .026, .255 + np.cos(b) * .026, .018), turn=(0, 0, -np.degrees(b)), glow='#a8806c', ao=0, edge=0)
    for i in range(5):
        m.put(box(.022, .02 + .012 * ((i * 3) % 4), .002, 0), '#8ff0d6', 'terminal-display', at=(.12 + i * .030, .085 + (.02 + .012 * ((i * 3) % 4)) / 2, .0165), glow='#5fae9c', ao=0, edge=0)
    # On the back a cherry blossom inlaid in gold.
    for k in range(5):
        b = k * TAU / 5
        m.put(plate(np.stack([np.cos(a) * .020, np.sin(a) * .031], 1), .006, .002), '#e8bd62', 'gold', at=(np.sin(b) * .034, .20 + np.cos(b) * .034, -.012), turn=(0, 180, np.degrees(b)), crease=40)
    m.put(ball((.010, .010, .006), 1), '#c5413a', 'lacquer', at=(0, .20, -.015), crease=180)
    for x in (-.315, .315):
        for y in (.015, .385):
            m.put(box(.040, .040, .026, .008), '#d9b064', 'brass', at=(x, y, 0))
    m.group(at=(0, .050, -.185), turn=(-17, 0, 0), since=since)
    for x in (-.2, .2):
        m.put(tube([[x - .05, .050, -.185], [x + .05, .050, -.185]], .014, 10, 2), '#d9b064', 'brass', crease=60)
    m.group(turn=(0, 180, 0))  # the screen looks at the spirit, the blossom at everybody else
    return m


def stairs(name):
    m = Model(name, ground=True)
    rng = np.random.default_rng(3)
    for i in range(5):
        y, z = .116 * i, .38 - i * .185
        x = -.52
        while x < .50:
            w = min(rng.uniform(.26, .48), .52 - x)
            if .52 - x - w < .18:
                w = .52 - x
            V, T = box(w - .012, .13, .30, .020, 2, (3, 1, 2))
            V = V * (1 + (noise(V * 6 + i * 3 + x * 5, 1) - .5)[:, None] * .09)
            m.put((V, T), stone('#b9b8ae' if (i + int(x * 9)) % 2 else '#abacA8', moss=.30 if x < -.3 or x + w > .4 else .12, seed=i + x), 'stone', at=(x + w / 2, y + .058, z), turn=(rng.uniform(-1, 1), rng.uniform(-1.5, 1.5), 0), crease=30)
            x += w
        m.put(box(1.0, .10 + y, .19, .01), stone('#8f9190', seed=i), 'stone', at=(0, y / 2, z - .06), crease=30)
    for s in (-1, 1):
        for i in range(7):
            z = .50 - i * .165
            y = max(0, (.42 - z)) * .60
            r = rng.uniform(.085, .115)
            m.put(rock((r, r * 1.05, r * 1.05), i * 2 + (s > 0), 1), stone('#a2a5a4', moss=.45, seed=i), 'stone', at=(s * .565, y + .035, z), turn=(0, i * 60, 0), crease=35)
    from land import tufts, flower
    tufts(m, [(-.57, .02, .56), (.60, .02, .52), (-.60, .14, .22), (.62, .26, -.02), (-.58, .42, -.28)], 3, .10, 6)
    flower(m, (.50, .02, .575), .024, .06, '#fff3ea', seed=3); flower(m, (-.50, .01, .59), .026, .07, '#ffc2d6', seed=4)
    return m


def bench(name):
    m = Model(name)
    for i, z in enumerate((-.13, .0, .13)):
        m.put(box(1.26, .046, .122, .014, 2, (12, 1, 2)), wood('#c08a58', 0, seed=i, grain=.24), 'wood', at=(0, .44 + (i == 1) * -.004, z))
    for x in (-.47, .47):
        # Curved irons with a scroll, a foot at each end.
        for q in (-1, 1):
            m.put(box(.058, .43, .058, .013, 2, (1, 4, 1)), wood(OAK_DARK, 1, seed=x + q), 'wood', at=(x, .21, q * .125), turn=(q * -5, 0, 0))
        m.put(box(.05, .05, .33, .012), wood(OAK_DARK, 2, seed=x), 'wood', at=(x, .392, 0))
        m.put(box(.042, .042, .25, .010), wood(OAK_DARK, 2, seed=x + 2), 'wood', at=(x, .15, 0))
        p = [[x, .40, -.155], [x, .62, -.175], [x, .80, -.215], [x, .885, -.245]]
        m.put(tube(p, [.034, .032, .028, .022], 8, 14), wood(OAK_DARK, 1, seed=x + 4), 'wood', crease=60)
        m.put(tube([[x, .66, -.18], [x, .655, -.02], [x, .635, .11], [x, .60, .155]], .024, 8, 14), wood(OAK, 2, seed=x + 1), 'wood', crease=60)
        m.put(tube([[x, .45, .13], [x, .62, .125]], .022, 8, 4), wood(OAK_DARK, 1, seed=x), 'wood', crease=60)
        for y, z in ((.468, -.13), (.464, 0), (.468, .13)):
            nail(m, (x, y - .005, z), .013, (0, 0, 0))
    m.put(tube([[-.47, .15, 0], [.47, .15, 0]], .022, 8, 6), wood(OAK_DARK, 0), 'wood', crease=60)
    s = np.linspace(-1, 1, 21)
    for i, (y, h, z) in enumerate(((.615, .085, -.148), (.745, .10, -.178))):
        o = np.concatenate([np.stack([s * .635, h / 2 + (i * .030) * np.cos(s * PI / 2) - .010 * s ** 8], 1), np.stack([s[::-1] * .635, -h / 2 + 0 * s + .010 * s ** 8], 1)])
        m.put(plate(o, .034, .010), wood('#c08a58', 0, seed=i + 6, grain=.24), 'wood', at=(0, y, z), turn=(-13, 0, 0), crease=35)
        for x in (-.47, .47):
            nail(m, (x, y, z + .020), .013, (77, 0, 0))
    # A blossom carved in the back, a cushion on the seat.
    a = np.linspace(0, TAU, 20, endpoint=False)
    for k in range(5):
        b = k * TAU / 5
        m.put(plate(np.stack([np.cos(a) * .012, np.sin(a) * .020], 1), .008, .002), '#8a5636', 'wood', at=(np.sin(b) * .022, .755 + np.cos(b) * .022, -.158 - np.cos(b) * .005), turn=(-13, 0, -np.degrees(b)), crease=40)
    c = lambda P, N: mix(mix(np.broadcast_to(tone('#9c3f45'), P.shape), np.broadcast_to(tone('#f0dfbd'), P.shape), (smooth(.80, .9, np.sin(P[:, 0] * 75) * np.sin(P[:, 2] * 75)))), np.broadcast_to(tone('#e4c27a'), P.shape), smooth(.006, .002, np.abs(P[:, 1])))
    V, T = box(.32, .064, .29, .030, 3, (18, 1, 16))
    V[:, 1] *= 1 - .35 * smooth(.10, .0, np.hypot(V[:, 0], V[:, 2])) * (V[:, 1] > 0)
    m.put((V, T), c, 'cloth', at=(-.26, .493, .005), turn=(0, 7, 0), crease=70)
    return m


def leaf(m, base, tip, wide, colour, dark, seed=0, lobes=3, curl=.25):
    """One big leaf with a fold in the middle and teeth on the edge, from its stalk to its tip."""
    base, tip = np.asarray(base, float), np.asarray(tip, float)
    d = tip - base
    l = np.linalg.norm(d); d = d / l
    side = unit(np.cross(d, [0, 1, 0]) + 1e-6)
    up = np.cross(side, d)
    n = lobes * 2 + 2
    t = np.linspace(0, 1, n)
    w = wide * np.sin(PI * np.clip(t * .92 + .08, 0, 1)) ** .7 * np.where(np.arange(n) % 2 == 1, 1.0, .66)
    w[0] *= .5; w[-1] = 0
    mid = base + d * (t * l)[:, None] - np.array([0, 1, 0]) * (curl * l * t ** 2)[:, None]
    V = np.concatenate([mid, mid + side * w[:, None] + up * (w * .35)[:, None] + d * (w * .3)[:, None], mid - side * w[:, None] + up * (w * .35)[:, None] + d * (w * .3)[:, None]])
    i = np.arange(n - 1)
    T = np.concatenate([np.stack([i, i + n, i + 1], 1), np.stack([i + 1, i + n, i + n + 1], 1), np.stack([i, i + 1, i + 2 * n], 1), np.stack([i + 1, i + 2 * n + 1, i + 2 * n], 1)])
    f = np.cross(V[T[0, 1]] - V[T[0, 0]], V[T[0, 2]] - V[T[0, 0]])
    if (f * up).sum() < 0:
        T = T[:, ::-1]
    T = np.concatenate([T, T[:, ::-1]])
    C = mix(np.broadcast_to(tone(dark), V.shape), np.broadcast_to(tone(colour), V.shape), np.concatenate([np.full(n, .25), .62 + .38 * t, .62 + .38 * t]))
    N = np.concatenate([np.broadcast_to(up, (n, 3)), np.broadcast_to(unit(up - side * .35), (n, 3)), np.broadcast_to(unit(up + side * .35), (n, 3))])
    m.bits.append(dict(V=V, T=T, N=unit(N + [0, .4, 0]), C=C, material='leaf', glow=None, ao=.45))


def tomato(m, at, r, ripe=1.0, seed=0):
    x, y, z = at
    a = lambda k: np.cos(k)
    V, T = lathe([[.0, -.80], [.45, -.76], [.80, -.50], [1.0, -.02], [.88, .48], [.50, .76], [.18, .70], [0, .60]], 15, 12)
    lob = 1 + .035 * np.cos(np.arctan2(V[:, 2], V[:, 0]) * 5) * smooth(.95, .3, np.abs(V[:, 1]))
    V[:, [0, 2]] *= lob[:, None]
    c = mix(tone('#a9c45a'), mix(tone('#f0803c'), tone('#d8362c'), smooth(.4, 1, ripe)), smooth(.1, .5, ripe))
    m.put((V * r, T), fade(c * .92, np.clip(c * 1.10, 0, 1)), 'glaze', at=at, turn=(seed * 13 % 20 - 10, seed * 40, 0), crease=180, edge=0)
    V, T = [[0, .012, 0]], []
    for k in range(5):
        b = k * TAU / 5 + seed
        for da, q, h in ((-.5, .32, .02), (0, .95, .10 if k % 2 else -.16), (.5, .32, .02)):
            V.append([np.cos(b + da) * q, h, np.sin(b + da) * q])
        T += [[0, 3 * k + 2, 3 * k + 1], [0, 3 * k + 3, 3 * k + 2]]
    V, T = np.array(V) * r, np.array(T)
    m.put((np.concatenate([V, V]), np.concatenate([T, T[:, ::-1] + len(V)])), '#5b8f3e', 'leaf', at=(x, y + r * .74, z), crease=180, ao=.3, edge=0)


def bed(m, stage):
    """The wooden bed, .88 by .50, with its soil raked in three rows."""
    rng = np.random.default_rng(4)
    W, D, H = .43, .245, .105
    for z in (-1, 1):
        for i in range(2):
            m.put(box(W * 2 - .03, H / 2 - .003, .026, .007, 1, (8, 1, 1)), wood('#b07646', 0, seed=i + z, grain=.26), 'wood', at=(0, H / 4 + i * H / 2, z * (D - .013)))
    for x in (-1, 1):
        for i in range(2):
            m.put(box(.026, H / 2 - .003, D * 2 - .05, .007, 1, (1, 1, 5)), wood('#b07646', 2, seed=i + x * 3, grain=.26), 'wood', at=(x * (W - .013), H / 4 + i * H / 2, 0))
        for z in (-1, 1):
            m.put(box(.048, H + .024, .048, .010, 1), wood('#74492f', 1, seed=x + z), 'wood', at=(x * (W - .016), H / 2 + .010, z * (D - .016)))
            nail(m, (x * (W - .016), H * .72, z * (D + .008)), .008, (90 if z > 0 else -90, 0, 0))
    def soil(u, v):
        x, z = (u - .5) * 2 * (W - .02), (v - .5) * 2 * (D - .02)
        q = np.stack([x, 0 * x, z], -1).reshape(-1, 3)
        rough = (noise(q, 26) * .6 + noise(q + 4, 60) * .4).reshape(x.shape) - .5
        return x, .074 + .016 * np.cos(z * TAU / .155) + rough * .020, z
    V, T = sheet(soil, 46, 26)
    f = np.cross(V[T[0, 1]] - V[T[0, 0]], V[T[0, 2]] - V[T[0, 0]])
    T = T if f[1] > 0 else T[:, ::-1]
    m.put((V, T), lambda P, N: mix(np.broadcast_to(tone('#4a2f25'), P.shape), np.broadcast_to(tone('#8a5b3f'), P.shape), smooth(.060, .096, P[:, 1])) * (.88 + .24 * noise(P, 70))[:, None], 'stone', crease=80, edge=.6)
    for i in range(10):
        m.put(rock((.012, .008, .010), i, 0, cuts=3), '#9a7458' if i % 2 else '#b5a595', 'stone', at=(rng.uniform(-.38, .38), .083, rng.uniform(-.20, .20)), turn=(0, i * 40, 0))
    if stage > 1:  # straw between the plants
        for i in range(34):
            a, x, z = rng.uniform(0, PI), rng.uniform(-.37, .37), rng.uniform(-.20, .20)
            d = np.array([np.cos(a), 0, np.sin(a)]) * rng.uniform(.03, .06)
            m.put(tube([np.array([x, .094, z]) - d, np.array([x, .098, z]) + d], .0028, 4, 2, caps=False), ('#e2c67c', '#cfae62')[i % 2], 'cloth', crease=180, ao=.4, edge=0)
    # The little tag stuck in the corner.
    m.put(box(.010, .12, .008, .003), wood(CEDAR, 1), 'wood', at=(-.36, .13, .185), turn=(0, 0, 4))
    m.put(box(.070, .048, .008, .003), wood('#e6cda0', 0, grain=.1), 'wood', at=(-.363, .185, .187), turn=(0, 8, 4))
    m.put(ball((.011, .010, .003), 1), '#cf3f33', 'matte', at=(-.363, .183, .192), crease=180)


def garden(name, stage):
    m = Model(name)
    bed(m, stage)
    rng = np.random.default_rng(stage + 6)
    if stage == 0:  # nothing planted yet: a tag that waits for a name, the trowel left in the soil
        m.put(tube([[-.30, .06, -.10], [-.302, .16, -.10], [-.298, .27, -.10]], .008, 7, 5), fade('#dcc98a', '#b0a564', vary=.1), 'satin', crease=180)
        m.put(box(.105, .068, .010, .003, 1), wood('#e0bd8a', 0, grain=.2), 'wood', at=(-.30, .25, -.090), turn=(-8, 6, 3))
        leaf(m, np.array([-.30, .236, -.083]), np.array([-.318, .272, -.080]), .010, '#7db04a', '#38703a', 0, 1, .2)
        leaf(m, np.array([-.30, .236, -.083]), np.array([-.280, .268, -.080]), .010, '#a6cf62', '#38703a', 1, 1, .2)
        since = m.count
        m.put(plate([[-.026, .02], [.026, .02], [.030, .075], [.018, .112], [0, .125], [-.018, .112], [-.030, .075]], .006, .002), '#aeb6bd', 'iron', crease=40)
        m.put(tube([[0, .02, 0], [0, .0, .006], [0, -.02, .004]], .006, 6, 4), '#8d959c', 'iron', crease=180)
        m.put(lathe([[0, -.11], [.012, -.108], [.015, -.09], [.011, -.06], [.013, -.03], [.009, -.018], [0, -.018]], 10), wood('#b5553c', 1, grain=.2), 'wood', crease=180)
        m.group(at=(.20, .155, .05), turn=(196, 30, 14), since=since)
        return m
    G, GD, GL = '#7db04a', '#38703a', '#a6cf62'
    plants = [(-.24, -.02), (.02, .03), (.27, -.03)]
    if stage == 1:
        spots = [(x + dx, z) for x in (-.27, -.09, .09, .27) for dx, z in ((0, -.155), (.02, 0), (-.01, .155))]
        for i, (x, z) in enumerate(spots):
            if (x < -.2 and z > .1):
                continue
            h = rng.uniform(.035, .075)
            top = np.array([x + rng.uniform(-.012, .012), .088 + h, z])
            m.put(tube([[x, .080, z], [x + .004, .085 + h * .5, z], top], .0055, 5, 4, caps=False), fade('#8fbf56', '#cfd79a'), 'leaf', crease=180)
            a = rng.uniform(0, TAU)
            for k in range(2 if h < .05 else 4):
                b = a + k * PI / (1 if k < 2 else 1) + (PI / 2 if k > 1 else 0)
                l = (.058 if k < 2 else .038) * rng.uniform(.9, 1.15)
                leaf(m, top, top + [np.cos(b) * l, l * (.45 if k < 2 else .9), np.sin(b) * l], l * .30, GL, G, k, 1, .5)
        return m
    tall = .33 if stage == 2 else .37
    for i, (x, z) in enumerate(plants):
        top = .09 + tall * (1.0, .92, .97)[i]
        lean = rng.uniform(-.02, .02)
        # A bamboo cane and the vine that climbs it.
        prof = [[.0085, .06]] + [q for y in np.arange(.15, top + .02, .085) for q in ([.0085, y - .006], [.0105, y], [.0085, y + .006])] + [[.0085, top + .03], [0, top + .031]]
        m.put(lathe(prof, 7, flat=True), fade('#dcc98a', '#b0a564', vary=.1), 'satin', at=(x, 0, z), turn=(0, 0, lean * 40), crease=50)
        t = np.linspace(0, 1, 9)
        vine = np.stack([x + .020 * np.cos(t * 8 + i), .08 + (top - .09) * t, z + .020 * np.sin(t * 8 + i)], 1)
        m.put(tube(vine, np.linspace(.0115, .0055, 9), 6, 16), fade('#6c9c43', '#4c6e35'), 'leaf', crease=180)
        for y in (.18, .30):
            if y < top:
                m.put(ring(.018, .0035, 10, 5), '#d9c08a', 'cloth', at=(x, y, z), crease=180)
        for k in range(9 if stage == 2 else 11):
            u = .16 + .82 * k / (8 if stage == 2 else 10)
            j = u * 8; a0 = int(min(j, 7)); p = vine[a0] + (vine[a0 + 1] - vine[a0]) * (j - a0)
            b = k * 2.4 + i * 1.3
            l = (.135 - .055 * u) * rng.uniform(.9, 1.12)
            q = p + np.array([np.cos(b), .30, np.sin(b)]) * l * .30
            m.put(tube([p, (p + q) / 2 + [0, .004, 0], q], .0040, 4, 3, caps=False), GD, 'leaf', crease=180)
            leaf(m, q, q + np.array([np.cos(b), .28, np.sin(b)]) * l * .85, l * .30, GL if u > .7 else G, GD, k, 3, .55)
            for s in (-1, 1):
                e = np.array([np.cos(b + s * 1.0), .1, np.sin(b + s * 1.0)])
                leaf(m, q, q + e * l * .5, l * .18, GL if u > .7 else G, GD, k, 2, .4)
        if stage == 2:
            for k in range(4):
                b = k * 1.9 + i; y = .2 + k * .055
                c = np.array([x + np.cos(b) * .048, y, z + np.sin(b) * .048])
                for q in range(5):
                    w = q * TAU / 5
                    leaf(m, c, c + np.array([np.cos(w) * .020, .008, np.sin(w) * .020]), .006, '#ffe27a', '#f2b93c', q, 1, .2)
                m.put(ball(.005, 0), '#e79a2c', 'leaf', at=c + [0, .003, 0], crease=180, edge=0)
        else:
            for k in range(6):
                b = k * 2.15 + i * 1.1 + .5; y = .165 + k * .043
                r = (.036, .034, .038, .032, .029, .024)[k] * (1 if i != 1 else .95)
                d = .045 + r * .55
                c = np.array([x + np.cos(b) * d, y, z + np.sin(b) * d])
                m.put(tube([[x, y + r + .02, z], [x + np.cos(b) * d * .7, y + r + .022, z + np.sin(b) * d * .7], c + [0, r * .7, 0]], .0038, 4, 5, caps=False), G, 'leaf', crease=180)
                tomato(m, c, r, (1, .95, .8, .7, .45, .15)[(k + i) % 6], k + i)
    return m


MODELS = {
    'ambiente/plot_fence-v2': fence,
    'ambiente/plot_sign-v2': sign,
    'ambiente/clan_banner-v2': banner,
    'ambiente/delivery_parcel-v2': parcel,
    'ambiente/work_terminal-v2': terminal,
    'ambiente/stone_stairs-v2': stairs,
    'ambiente/wood_bench-v2': bench,
    'decorazioni/garden_stage_0': lambda n: garden(n, 0),
    'decorazioni/garden_stage_1-v2': lambda n: garden(n, 1),
    'decorazioni/garden_stage_2-v2': lambda n: garden(n, 2),
    'decorazioni/garden_stage_3-v2': lambda n: garden(n, 3),
}

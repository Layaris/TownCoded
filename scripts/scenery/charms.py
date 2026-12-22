"""Luck charms and statues: daruma, the beckoning cats, the fine-weather doll, the fox of the shrine. Their forged versions are made by the game."""
from bits import *


def daruma(name):
    m = Model(name)
    # A lacquered foot with a purple cushion.
    m.put(lathe([[.205, 0], [.215, .010], [.210, .040], [.190, .050], [0, .050]], 30, flat=True), INK, 'lacquer', crease=50); m.put(ring(.212, .006, 34, 6), GOLD, 'gold', at=(0, .026, 0), crease=180)
    m.put(lathe([[.17, .048], [.19, .062], [.17, .085], [.12, .092], [0, .09]], 30, 14), '#5f3f86', 'cloth', crease=180)
    # The body: a soft egg, wide below, with the hood around the face.
    n = 60
    V, T = ico(4)
    h = V[:, 1]
    k = 1 + .10 * smooth(.35, -.55, h) - .07 * smooth(.35, 1.0, h)
    B = V * np.stack([k * .235, np.full(len(V), .262), k * .225], 1)
    B[:, 1] = np.maximum(B[:, 1], -.232) + .312
    # Face: an oval window cut in the front.
    e = np.hypot(V[:, 0] / .66, (V[:, 1] - .18) / .56)
    front = V[:, 2] > 0
    ind = np.where(front, smooth(1.02, .88, e), 0) * .020
    B[:, 2] -= ind
    rim = np.where(front, np.exp(-((e - 1.06) / .07) ** 2), 0)
    B += V * rim[:, None] * .012
    def paint(P, N):
        c = mix(np.broadcast_to(tone('#a31720'), P.shape), np.broadcast_to(tone('#e23b2e'), P.shape), smooth(.05, .50, P[:, 1]))
        x, y = P[:, 0] / .235, (P[:, 1] - .312) / .262
        e = np.hypot(x / .66, (y - .18) / .56)
        f = P[:, 2] > 0
        c = mix(c, np.broadcast_to(tone('#fbe6cf'), P.shape), np.where(f, smooth(1.0, .93, e), 0))
        return c
    m.put((B, T), paint, 'lacquer', crease=180, edge=.2)
    def on(x, y, lift=0.0):
        """A point of the face."""
        k = 1 + .10 * smooth(.35, -.55, y) - .07 * smooth(.35, 1.0, y)
        z = np.sqrt(np.maximum(1 - (x / k) ** 2 - y ** 2, 0)) * k * .225 - .018 + lift
        return np.stack(np.broadcast_arrays(x * .235, y * .262 + .312, z), -1)
    # The gold hem of the hood and the folds of the robe are laid on top: painted, they would follow the triangles.
    t = np.linspace(0, TAU, 49)
    x, y = np.sin(t) * .66 * 1.05, .18 + np.cos(t) * .56 * 1.05
    k = 1 + .10 * smooth(.35, -.55, y) - .07 * smooth(.35, 1.0, y)
    d = np.stack([x / k, y, np.sqrt(np.maximum(1 - (x / k) ** 2 - y ** 2, 0))], 1)
    hem = d * np.stack([k * .235, np.full(49, .262), k * .225], 1) + d * .012 + [0, .312, 0]
    m.put(tube(hem, .0095, 7, 72), GOLD, 'gold', crease=180, ao=.2)
    for q in range(3):
        t = np.linspace(-1, 1, 41)
        x = t * (.84 - q * .10)
        y = -.52 - q * .115 + .13 * np.abs(np.sin(t * PI * 1.5)) ** 1.2
        k = 1 + .10 * smooth(.35, -.55, y)
        z = np.sqrt(np.maximum(1 - (x / k) ** 2 - y ** 2, 0)) * k * .225
        m.put(tube(np.stack([x * .235, y * .262 + .312, z + .001], 1), .0045 * (1 - .75 * np.abs(t) ** 4) + .0005, 6, 60), GOLD, 'gold', crease=180, ao=.2)
    # One eye painted, the other waits for the wish.
    for s, full in ((-1, True), (1, False)):
        c = on(s * .29, .24)
        turn = (-12, s * 20, 0)
        m.put(ball((.044, .046, .012), 2), '#fffdf6', 'glaze', at=c, turn=turn, crease=180, ao=.2, edge=0); m.put(ring(.044, .0045, 26, 5), INK, 'satin', at=c + [0, 0, .004], turn=(78, s * 20 * 0, 0), crease=180, ao=0)
        if full:
            m.put(ball((.022, .023, .007), 2), INK, 'glaze', at=c + turned_by(turn) @ [0, 0, .010], turn=turn, crease=180, ao=0, edge=0); m.put(ball((.006, .006, .003), 1), '#ffffff', 'glaze', at=c + turned_by(turn) @ [.007, .009, .017], ao=0)
        # Brows like cranes, moustache like tortoises: thick strokes of ink.
        t = np.linspace(0, 1, 9)
        for q in range(3):
            x = s * (.10 + .50 * t); y = .50 + .13 * np.sin(PI * t ** .8) - .10 * t ** 2 + q * .035 * (1 - t)
            m.put(tube(on(x, y, .004), .0135 * np.sin(PI * np.clip(t * .85 + .12, 0, 1)) ** .8 + .002, 6, 14, squash=.6), INK, 'satin', crease=180, ao=.2)
        for q in range(4):
            x = s * (.07 + (.44 + .03 * q) * t); y = -.08 - q * .050 - (.10 - q * .012) * np.sin(PI * t * .8) + (.16 - q * .035) * t ** 2.5
            m.put(tube(on(x, y, .003), .0115 * np.sin(PI * np.clip(t * .85 + .10, 0, 1)) ** .8 + .002, 6, 14, squash=.6), INK, 'satin', crease=180, ao=.2)
    m.put(ball((.021, .018, .020), 2), '#f3c7a4', 'satin', at=on(0, .06, .006), crease=180)
    t = np.linspace(-1, 1, 9)
    m.put(tube(on(t * .13, -.215 + .035 * np.abs(t) ** 2, .004), .008 * (1 - .6 * t ** 2), 6, 12), '#b8242a', 'satin', crease=180, ao=0)
    for s in (-1, 1):
        m.put(ball((.022, .013, .004), 1), '#f4a08e', 'satin', at=on(s * .47, .03, .002), turn=(0, s * 30, 0), crease=180, ao=0, edge=0)
    # The good-luck sign in gold: a round seal with a blossom, no words.
    a = np.linspace(0, TAU, 30, endpoint=False)
    c = on(0, -.60, .030)
    m.put(ring(.040, .005, 26, 6), GOLD, 'gold', at=c, turn=(105, 0, 0), crease=180)
    for i in range(5):
        b = i * TAU / 5
        m.put(ball((.0105, .016, .005), 1), GOLD, 'gold', at=c + turned_by((15, 0, 0)) @ [np.sin(b) * .019, np.cos(b) * .019, 0], turn=(15, 0, -np.degrees(b)), crease=180, ao=0)
    return m


def clay_skin(k, voxel, tris):
    V, T = k.skin(voxel, tris)
    return V, T


def beckoning(name, gold=False):
    m = Model(name)
    fur, shade = ('#f3c65a', '#c98a2c') if gold else ('#fdf9ef', '#e3d3bf')
    skin = 'gold' if gold else 'glaze'
    # Cushion with tassels.
    red, red2 = ('#a3262b', '#7c1a22') if gold else ('#3f7f73', '#2b5c55')
    V, T = box(.46, .075, .36, .034, 3, (6, 1, 5))
    V[:, 1] += -.012 * smooth(.18, 0, np.hypot(V[:, 0], V[:, 2])) * (V[:, 1] > 0)
    m.put((V, T), lambda P, N: mix(np.broadcast_to(tone(red), P.shape), np.broadcast_to(tone(GOLD), P.shape), smooth(.010, .005, np.abs(P[:, 1])) + smooth(.80, .92, np.sin(P[:, 0] * 58) * np.sin(P[:, 2] * 58)) * (P[:, 1] > .02) * .7), 'cloth', at=(.03, .040, .01), crease=70)
    for x in (-.20, .26):
        for z in (-.165, .185):
            m.put(ball(.014, 1), GOLD, 'gold', at=(x, .035, z), crease=180); m.put(lathe([[.013, -.035], [.010, -.012], [.005, 0]], 7), red2, 'cloth', at=(x * 1.02, .034, z), crease=180)
    k = Clay()
    X = .02
    # Sitting body, big head, haunches, paws.
    k.ball((X, .22, -.01), (.130, .150, .115), .05, 'b'); k.ball((X, .145, .0), (.150, .095, .125), .05, 'b'); k.ball((X, .30, .0), (.105, .09, .095), .05, 'b')
    for s in (-1, 1):
        k.ball((X + s * .112, .135, .045), (.058, .070, .080), .03, 'b'); k.ball((X + s * .085, .093, .125), (.044, .030, .055), .015, 'b')
    k.ball((X, .515, .005), (.165, .140, .128), .03, 'h'); k.ball((X, .475, .06), (.105, .070, .085), .04, 'h')
    for s in (-1, 1):
        k.ball((X + s * .075, .470, .080), (.050, .040, .040), .03, 'h')
        k.cone((X + s * .098, .60, -.005), (X + s * .132, .715, -.008), .060, .014, .025, 'h', squash=None)
    # The left paw on the coin, the right one raised to call.
    k.limb([(X - .100, .335, .035), (X - .125, .265, .105), (X - .055, .225, .148)], [.040, .036, .036], .02, 'b')
    k.limb([(X + .098, .335, .02), (X + .180, .40, .045), (X + .195, .53, .060), (X + .178, .610, .085)], [.040, .036, .036, .044], .018, 'b')
    k.limb([(X + .08, .10, -.10), (X + .17, .095, -.13), (X + .215, .15, -.115), (X + .205, .21, -.095)], [.034, .032, .030, .026], .02, 'b')
    V, T = clay_skin(k, .0065, 9000)
    def coat(P, N):
        c = mix(np.broadcast_to(tone(shade), P.shape), np.broadcast_to(tone(fur), P.shape), smooth(-.75, .15, N[:, 1]) * .8 + .2)
        if not gold:
            g = noise(P + 3.1, 5.2)
            orange = smooth(.56, .60, g) * (P[:, 2] < .075) + smooth(.045, .035, np.hypot(P[:, 0] - X - .085, (P[:, 1] - .60) * .9)) * (P[:, 2] > -.1) * 0
            c = mix(c, np.broadcast_to(tone('#f0953f'), P.shape), np.clip(orange, 0, 1))
            ear = smooth(.030, .022, np.hypot(P[:, 0] - X + .115, (P[:, 1] - .655) * .62)) + smooth(.62, .65, noise(P + 9.4, 4.6)) * (P[:, 2] < .05)
            c = mix(c, np.broadcast_to(tone('#4b3b38'), P.shape), np.clip(ear, 0, 1))
        return c * (.97 + .06 * noise(P, 22))[:, None]
    m.put((V, T), coat, skin, crease=180, edge=.4)
    for s in (-1, 1):  # inside of the ears
        o = np.array([[-.024, 0], [.024, 0], [.012, .048], [0, .064], [-.012, .048]])
        m.put(plate(o, .012, .004), '#ef8f8a' if not gold else '#d8574a', 'satin', at=(X + s * .108, .610, .042), turn=(-14, s * 8, -s * 15), crease=40, ao=.2)
    F = .128
    face = lambda x, y, d=0: np.array([X + x, y, .005 + np.sqrt(max(1 - (x / .165) ** 2 - ((y - .515) / .140) ** 2, .05)) * F + d])
    for s in (-1, 1):
        t = np.linspace(-1, 1, 9)
        m.put(tube([face(s * .070 + q * .027, .532 + .015 * (1 - q * q), .007) for q in t], .0058 * 1.0, 6, 12), INK, 'satin', crease=180, ao=0)  # laughing eyes
        m.put(tube([face(s * .092, .531, .007), face(s * .108, .537, .004)], [.005, .001], 5, 3), INK, 'satin', crease=180, ao=0)
        m.put(ball((.024, .014, .005), 1), '#f58f86', 'satin', at=face(s * .108, .492, .004), turn=(0, s * 38, 0), crease=180, ao=0, edge=0)
        for q in (-1, 0, 1):
            a, b = np.array([X + s * .088, .474 + q * .011, .104]), np.array([X + s * .175, .478 + q * .028, .085])
            m.put(tube([a, (a + b) / 2 + [0, .004, .004], b], [.0028, .0024, .0012], 4, 5), INK if not gold else '#7a4a1a', 'satin', crease=180, ao=0)
        m.put(tube([[X, .474, .147], [X + s * .016, .458, .146], [X + s * .036, .461, .138], [X + s * .045, .470, .130]], .0042, 5, 9), INK, 'satin', crease=180, ao=0)
    m.put(ball((.013, .010, .010), 2), '#e8716c', 'glaze', at=(X, .486, .144), crease=180, ao=0)
    # Pads of the raised paw.
    p = np.array([X + .178, .615, .128])
    m.put(ball((.017, .014, .006), 1), '#f5a09a', 'satin', at=p + [0, -.012, 0], crease=180, ao=0)
    for q in (-1, 0, 1):
        m.put(ball((.0075, .0085, .005), 1), '#f5a09a', 'satin', at=p + [q * .017, .012 - .003 * abs(q), -.002], crease=180, ao=0)
    for s in (-1, 1):
        for q in (-1, 1):
            m.put(tube([[X + s * .085 + q * .014, .090, .178], [X + s * .085 + q * .014, .108, .168]], .003, 4, 2), shade, 'satin', crease=180, ao=0)
    # Collar with a bell and a bib of brocade.
    t = np.linspace(0, TAU, 25)
    m.put(tube(np.stack([X + np.sin(t) * .112, .372 - .014 * np.cos(t), .012 + np.cos(t) * .108], 1), .0150, 8, 40, squash=.8), '#d8352f' if not gold else '#a3262b', 'cloth', crease=180)
    m.put(ball((.031, .031, .030), 2), GOLD if not gold else '#fff0b0', 'gold', at=(X, .338, .130), crease=180); m.put(box(.040, .005, .010, .002), INK, 'matte', at=(X, .328, .157), ao=0); m.put(ball((.006, .006, .004), 1), INK, 'matte', at=(X, .325, .158), ao=0); m.put(ring(.0315, .003, 20, 5), '#b9832f', 'gold', at=(X, .340, .130), crease=180)
    # The big old coin with its square hole, between the paws.
    a = np.linspace(0, TAU, 32, endpoint=False)
    oval = np.stack([np.cos(a) * .070, np.sin(a) * .098], 1)
    c = GOLD if not gold else '#fff1b8'
    since = m.count
    m.put(plate(oval, .020, .005), c, 'gold', crease=40); m.put(tube(np.concatenate([np.column_stack([oval * .86, np.full(32, .010)]), [[*(oval[0] * .86), .010]]]), .0035, 5, 40), '#a8742a', 'gold', crease=180, ao=0)
    for y in (-.045, -.015, .015, .045):
        m.put(box(.066 - abs(y) * .5, .0045, .004, .001), '#a8742a', 'gold', at=(0, y, .011), ao=0)
    for i in range(5):
        b = i * TAU / 5
        m.put(ball((.007, .010, .003), 1), '#d8352f', 'lacquer', at=(np.sin(b) * .012, np.cos(b) * .012, .012), turn=(0, 0, -np.degrees(b)), crease=180, ao=0)
    m.group(at=(X - .045, .190, .172), turn=(-14, -8, 10), since=since)
    if gold:  # small coins heaped on the cushion
        for i, (x, z, y) in enumerate(((-.13, .15, 0), (-.15, .11, .0), (-.115, .135, .012), (.17, .14, 0), (.20, .10, 0), (.185, .125, .012), (.155, .165, 0))):
            m.put(lathe([[.026, 0], [.028, .003], [.026, .010], [.018, .008], [0, .008]], 14, flat=True), '#fff0b0' if i % 2 else GOLD, 'gold', at=(X + x, .080 + y, z), turn=((i * 7) % 11 - 5, i * 50, (i * 5) % 9 - 4), crease=40)
    return m


def teru(name):
    m = Model(name)
    hexagon = [[.115, 0], [.12, .02], [.11, .045], [.07, .06], [0, .06]]
    m.put(lathe(hexagon, 8, flat=True), stone('#b0b1ab', moss=.35), 'stone', crease=30)
    w = wood('#7a4a34', 1, grain=.24)
    m.put(box(.05, .93, .05, .011, 1, (1, 7, 1)), w, 'wood', at=(0, .51, 0)); m.put(box(.46, .042, .042, .010, 1, (5, 1, 1)), wood('#7a4a34', 0, grain=.24), 'wood', at=(.195, .955, 0))
    m.put(tube([[.0, .74, 0], [.07, .84, 0], [.16, .94, 0]], .013, 7, 6), wood('#7a4a34', 1), 'wood', crease=60)
    # A little roof with its tiles: boards under it, round tiles in rows with their discs, the ridge with a cap at each end.
    m.put(plate([[-.088, 0], [.088, 0], [0, .056]], .60, .004), wood('#7a4a34', 0, grain=.24), 'wood', at=(.18, .972, 0), turn=(0, 90, 0), crease=30)
    slate = lambda i: stone(('#4f7f78', '#5c8f86', '#487069')[i % 3], vary=.14, seed=i)
    for s in (-1, 1):
        m.put(sheet(lambda u, v, s=s: (.18 + (u - .5) * .64, 1.034 - .062 * v + .010 * v * v, s * (.006 + .098 * v)), 2, 5, .010), slate(2), 'glaze', crease=40)
        for i in range(12):
            q = -.12 + .60 * i / 11
            m.put(tube([[q, 1.040, s * .008], [q, 1.010, s * .056], [q, .986, s * .108]], .0145, 7, 5), slate(i), 'glaze', crease=60)
            m.put(lathe([[.017, 0], [.017, .006], [.010, .009], [0, .008]], 10, flat=True), slate(i + 1), 'glaze', at=(q, .986, s * .106), turn=(s * 78, 0, 0), crease=40)
    m.put(tube([[-.150, 1.052, 0], [.18, 1.047, 0], [.510, 1.052, 0]], .022, 9, 9), slate(2), 'glaze', crease=60)
    for q in (-.150, .510):
        m.put(lathe([[.034, -.010], [.036, 0], [.030, .008], [.012, .011], [0, .010]], 14, flat=True), slate(1), 'glaze', at=(q, 1.050, 0), turn=(0, 0, 90 if q < 0 else -90), crease=40)
    # Pegs of brass on the post, stones and grass at its foot.
    for y in (.085, .110):
        m.put(box(.056, .012, .056, .003, 1), GOLD, 'gold', at=(0, y, 0), crease=40)
    rng = np.random.default_rng(3)
    for i, (a, r, q) in enumerate(((.5, .120, .075), (1.5, .125, .055), (2.7, .118, .070), (3.9, .122, .060), (5.0, .120, .080), (5.8, .128, .050))):
        lay(m, boulder(rng, 11, 2), (np.cos(a) * r, q * .22, np.sin(a) * r), (q * 1.2, q * .8, q), (0, PI / 2 - a, 0), tone('#b3b4ae'), .35, whole=True, alone=True, top=1)
    tufts(m, [(np.cos(a) * .135, 0, np.sin(a) * .135) for a in (1.05, 2.1, 3.3, 4.5, 5.45)], 5, .075, 6)
    rope(m, (0, .92, 0), .036, 3, .008); nail(m, (0, .955, .024), .009)
    x = .345
    m.put(tube([[x, .935, 0], [x + .003, .88, .002], [x, .845, 0]], .0045, 5, 5), '#e9ddc2', 'cloth', crease=180)
    # The doll: a round head and a skirt of cloth with folds, moved by the wind.
    V, T = ico(3)
    cloth = lambda P, N: mix(np.broadcast_to(tone('#d8d0c4'), P.shape), np.broadcast_to(tone('#fffdf6'), P.shape), smooth(-.9, .3, N[:, 1])) * (.97 + .06 * noise(P * [80, 80, 80], 1))[:, None]
    m.put((V * [.098, .096, .098], T), cloth, 'cloth', at=(x, .755, 0), crease=180, edge=0)
    n, r = 60, 16
    a = np.linspace(0, TAU, n + 1)
    rows = []
    for i in range(r):
        t = i / (r - 1)
        rad = .045 + .105 * t ** .75
        fold = 1 + (.03 + .20 * t) * np.cos(a * 8 + .6 * np.sin(a * 2)) * t ** .5
        y = .672 - .255 * t - .012 * np.cos(a * 8 + .8) * t ** 2
        rows.append(np.stack([x + np.cos(a) * rad * fold + .030 * t ** 2, y, np.sin(a) * rad * fold + .020 * t ** 2 * np.sin(a)], 1))
    V = np.concatenate(rows); T = grid_faces(r, n + 1)
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (f * (V[T].mean(1) - [x, .55, 0]))[:, [0, 2]].sum() < 0:
        T = T[:, ::-1]
    V2, T2 = weld(V, T)
    m.put((V2, T2), cloth, 'cloth', crease=180); m.put((V2 * [1, 1, 1], T2[:, ::-1]), '#cfc6ba', 'cloth', crease=180, edge=0)
    # The ribbon with a bow and a bell; the smile.
    m.put(tube([[x + np.cos(q) * .056, .676, np.sin(q) * .056] for q in np.linspace(0, TAU, 20)], .0105, 7, 30), '#e0483f', 'cloth', crease=180)
    for s in (-1, 1):
        m.put(tube([[x, .672, .062], [x + s * .036, .700, .074], [x + s * .060, .676, .070], [x + s * .030, .656, .070], [x, .672, .062]], .0085, 6, 18, squash=.7), '#e0483f', 'cloth', crease=180); m.put(tube([[x, .672, .062], [x + s * .018, .632, .082], [x + s * .030, .590, .100]], .0075, 6, 8, squash=.7), '#e0483f', 'cloth', crease=180)
    m.put(ball(.016, 2), GOLD, 'gold', at=(x, .668, .072), crease=180)
    face = lambda u, y: [x + u, .755 + y, np.sqrt(max(.098 ** 2 - u * u - y * y * 1.04, 0)) + .001]
    for s in (-1, 1):
        t = np.linspace(-1, 1, 7)
        m.put(tube([face(s * .034 + q * .013, .012 + .008 * (1 - q * q)) for q in t], .0038, 5, 9), INK, 'satin', crease=180, ao=0); m.put(ball((.013, .008, .003), 1), '#f8a59c', 'satin', at=face(s * .056, -.014), turn=(0, s * 35, 0), crease=180, ao=0, edge=0)
    t = np.linspace(-1, 1, 7)
    m.put(tube([face(q * .016, -.022 + .008 * q * q) for q in t], .0034, 5, 9), INK, 'satin', crease=180, ao=0)
    # A small sun charm on the pole asks for good weather.
    m.put(lathe([[.026, 0], [.026, .008], [0, .009]], 20, flat=True), '#f39a3a', 'satin', at=(0, .60, .026), turn=(90, 0, 0), crease=40)
    for i in range(8):
        b = i * TAU / 8
        m.put(plate([[-.007, .031], [.007, .031], [0, .046]], .006), '#f7c94d', 'satin', at=(0, .60, .030), turn=(0, 0, np.degrees(b)), crease=30, ao=0)
    return m


def fox(name):
    m = Model(name)
    s1 = stone('#c9c7bd', moss=.20, seed=1, vary=.10)
    m.put(box(.60, .085, .66, .022, 1, (4, 1, 4)), stone('#a4a5a0', moss=.42, seed=4), 'stone', at=(0, .043, -.05)); m.put(box(.50, .075, .55, .018, 1, (4, 1, 4)), stone('#b3b3ac', moss=.25, seed=2), 'stone', at=(0, .122, -.05))
    m.put(box(.30, .045, .010, .004), stone('#8f918c'), 'stone', at=(0, .122, .230))
    k = Clay()
    B = .16
    # Seated: straight front legs, haunches, a long neck, narrow muzzle, tail that climbs behind.
    k.ball((0, B + .16, -.10), (.115, .150, .150), .06, 'b'); k.ball((0, B + .30, -.03), (.095, .120, .098), .06, 'b'); k.ball((0, B + .24, .04), (.082, .10, .07), .05, 'b')
    for s in (-1, 1):
        k.limb([(s * .058, B + .29, .035), (s * .062, B + .16, .085), (s * .060, B + .045, .095)], [.048, .036, .031], .022, 'b'); k.ball((s * .060, B + .022, .118), (.034, .024, .046), .015, 'b')
        k.ball((s * .098, B + .105, -.09), (.052, .098, .110), .03, 'b'); k.ball((s * .100, B + .024, .015), (.036, .025, .070), .02, 'b')
    k.limb([(0, B + .36, -.02), (0, B + .47, .01)], [.078, .070], .04, 'b')
    k.ball((0, B + .575, .022), (.098, .088, .090), .035, 'h'); k.cone((0, B + .55, .075), (0, B + .532, .172), .054, .024, .03, 'h')
    for s in (-1, 1):
        k.ball((s * .062, B + .545, .045), (.044, .044, .048), .025, 'h'); k.cone((s * .056, B + .640, -.002), (s * .082, B + .775, -.020), .042, .008, .018, 'h')
        k.cone((s * .085, B + .545, .02), (s * .125, B + .505, -.01), .028, .006, .02, 'h')
    k.limb([(0, B + .06, -.20), (.02, B + .08, -.28), (.055, B + .24, -.305), (.045, B + .42, -.275), (-.010, B + .555, -.25), (-.03, B + .66, -.285)], [.045, .058, .078, .080, .056, .008], .03, 't')
    V, T = k.skin(.0075, 9500)
    def carved(P, N):
        c = s1(P, N)
        tail = smooth(.0, 1, (P[:, 2] < -.17) * 1.0)
        c = c * (1 + .06 * np.sin(P[:, 1] * 90 + P[:, 0] * 60) * tail)[:, None]
        return mix(c, np.broadcast_to(tone('#f6f1e4'), P.shape), smooth(B + .50, B + .60, P[:, 1]) * tail * .7)
    m.put((V, T), carved, 'stone', crease=180, edge=.8)
    # Painted face, as on the masks of the fair.
    red = '#c8352f'
    for s in (-1, 1):
        m.put(plate(np.array([[-.020, 0], [.020, 0], [.010, .058], [0, .078], [-.010, .058]]), .010, .003), red, 'matte', at=(s * .066, B + .655, .024), turn=(-10, s * 10, -s * 11), crease=40, ao=.2)
        e = np.array([[s * .030, B + .582, .104], [s * .050, B + .592, .099], [s * .078, B + .606, .076]])
        m.put(tube(e, [.0045, .0065, .002], 6, 9), INK, 'satin', crease=180, ao=0); m.put(tube(e + [0, .012, -.002], [.002, .0045, .002], 6, 9), red, 'satin', crease=180, ao=0)
        for q in range(2):
            m.put(tube([[s * .060, B + .550 - q * .016, .094], [s * .082, B + .546 - q * .020, .074]], [.0035, .0012], 5, 4), red, 'satin', crease=180, ao=0)
    m.put(ball((.014, .011, .011), 1), INK, 'glaze', at=(0, B + .543, .192), crease=180); m.put(ball((.009, .014, .004), 1), red, 'satin', at=(0, B + .625, .103), turn=(-30, 0, 0), crease=180, ao=0)
    # The red bib, a rope with a bell, and the jewel under its paw.
    def bib(u, v):
        a = (u - .5) * 2.3
        r = .098 + .030 * v
        return np.sin(a) * r * (1 - .25 * v), B + .445 - .190 * v * (1 - .32 * np.abs(u - .5) * 2) + .01 * np.sin(u * 14) * v, .000 + np.cos(a) * (r + .012 * v) + .03 * v
    m.put(sheet(bib, 20, 12, .010), lambda P, N: mix(np.broadcast_to(tone('#c8352f'), P.shape), np.broadcast_to(tone('#8f1f22'), P.shape), smooth(B + .40, B + .25, P[:, 1]) * .5), 'cloth', crease=70)
    t = np.linspace(0, TAU, 21)
    twisted(m, np.stack([np.sin(t) * .100, B + .447 - .012 * np.cos(t), .004 + np.cos(t) * .098], 1), .014, 2, 14, '#e8d49a', 60, 5)
    m.put(ball(.025, 2), GOLD, 'gold', at=(0, B + .405, .125), crease=180); m.put(box(.03, .004, .008, .001), INK, 'matte', at=(0, B + .397, .148), ao=0)
    m.put(ball(.038, 3), fade('#bfeaf2', '#5fb6d8'), 'glaze', at=(.0, B + .036, .165), crease=180, glow='#2f6f86', edge=0); m.put(ring(.030, .007, 16, 5), GOLD, 'gold', at=(0, B + .006, .165), crease=180)
    # Fried tofu, its favourite, on a dish; fallen maple leaves.
    m.put(lathe([[.030, 0], [.036, .004], [.052, .014], [.048, .015], [0, .008]], 16, flat=True), '#f7f1e2', 'glaze', at=(-.165, B, .16), crease=50)
    for i in range(2):
        m.put(box(.052, .018, .034, .007, 1), stone('#e0a24c', vary=.2), 'matte', at=(-.165 + i * .006, B + .019 + i * .017, .16), turn=(0, 20 - i * 35, 0))
    tufts(m, [(.27, .02, .24), (-.29, .02, -.2), (.29, .02, -.3)], 2, .08, 5)
    return m


C = 'catalogo/'
MODELS = {
    C + 'daruma-v2': daruma, C + 'maneki_neko-v2': beckoning, C + 'golden_maneki-v2': lambda n: beckoning(n, True), C + 'teru_bozu-v3': teru,
    C + 'spirit_fox_statue-v2': fox,
}

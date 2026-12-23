"""
The trees of the island: ambiente/pine, round_tree, maple_autumn, snow_pine, snow_rowan, the sakura and the great tree of the square.
Trunks are one skin with bark that runs along the boughs (`timber`), crowns are sprays of leaves on soft clouds (`sprays`).
"""
from kit import *


def leafy(name, dark, mid, light, tile='leaf', count=330, size=.42, seed=3, berries=None, snow=False, spots=None, bark=('#a87d63', '#5d4036', '#d6ad8b')):
    """A broad crown in clouds on a bent trunk with its arms."""
    m = Model(name, fold=(.46, .46, .40), reach=.26)
    puffs = [((.05, 1.62, .0), (.52, .38, .49)), ((-.44, 1.20, .14), (.38, .28, .37)), ((.46, 1.27, -.10), (.39, .29, .38)), ((.12, 1.17, .42), (.38, .26, .33)), ((-.08, 1.32, -.42), (.40, .29, .33)), ((-.31, 1.54, -.10), (.34, .28, .34)), ((.34, 1.57, .20), (.31, .25, .32))]
    timber(m, [([[0, -.06, 0], [.02, .22, 0], [-.06, .55, .02], [.02, .90, .0], [.06, 1.35, -.02]], [.150, .118, .100, .082, .04]),
               ([[-.05, .58, .02], [-.24, .84, .09], [-.42, 1.15, .13]], [.062, .046, .024]), ([[.0, .78, 0], [.24, .98, -.05], [.44, 1.22, -.10]], [.060, .044, .022]),
               ([[-.02, .72, .02], [.08, .94, .24], [.12, 1.14, .38]], [.052, .038, .020]), ([[.02, .88, 0], [-.05, 1.10, -.22], [-.09, 1.28, -.36]], [.048, .034, .018])],
           root_limbs(.15, 6, seed), *bark, voxel=.0135, triangles=2100, seed=seed, k=.05, width=.030, long=.26, deep=.018)
    c, r = zip(*puffs)
    sprays(m, c, r, count, size, tile, dark, mid, light, seed, spots=spots)
    rng = np.random.default_rng(seed)
    if berries:
        for i in range(24):
            k = rng.integers(len(c)); d = unit(rng.normal(size=3) * [1, .5, 1] + [0, -.25, 0])
            p = np.array(c[k]) + d * r[k] * 1.12
            for j in range(3):
                m.put(ball(.032, 0), fade(berries, '#8e1f22'), 'glaze', crease=180, at=p + rng.normal(size=3) * .030, ao=.4)
    if snow:
        blanket(m, c, r, seed, size * .92, 170)
    return m


def blanket(m, centers, radii, seed, size, count, detail=3, tile='leaf', deep=.21):
    """
    Snow on a crown. Heaps of soft lumps lie on top of each cloud and end where the leaves begin; around them, and in the gaps,
    sprays of leaves that carry their own snow, so the white goes over into the green a leaf at a time and never in a straight hem.
    """
    centers, radii = np.asarray(centers, float), np.broadcast_to(np.asarray(radii, float), (len(centers), 3))
    rng = np.random.default_rng(seed + 9)
    for i, (c, r) in enumerate(zip(centers, radii)):
        V, T = ico(detail)
        # Lumps: the nearest of some points on the cloud decides how high the snow stands, so it bulges between soft valleys.
        spots = unit(rng.normal(size=(26, 3)) * [1, .8, 1] + [0, .35, 0])
        near = np.sort(np.linalg.norm(V[:, None] - spots[None], axis=2), axis=1)
        lump = smooth(.0, .34, near[:, 1] - near[:, 0]) * .75 + .25 * smooth(.75, .1, near[:, 0])
        cut = .30 + (noise(V * [1, .4, 1] + i * 3.7 + seed, 3.4) - .5) * .75 + (.5 - lump) * .22
        up = V[:, 1] - cut
        P = V * r * (.86 + smooth(-.02, .42, up)[:, None] * deep * (.55 + .9 * lump)[:, None] + .035 * smooth(-.05, .1, up)[:, None])
        keep = (up[T] > -.10).all(1)
        white, blue = tone('#fcfeff'), tone('#b4c9e0')
        C = mix(np.broadcast_to(blue, V.shape), np.broadcast_to(white, V.shape), np.clip(.25 + .55 * smooth(.0, .5, up) + .35 * (lump - .4), 0, 1))
        raw(m, P + c, T[keep], C, 'cloth', ao=.7)
    # Leaves with their snow: many at the hem, fewer on the top, where they come through the heap.
    sprays(m, centers, radii, count, size, tile, '#9fb8d0', '#dce8f3', '#ffffff', seed + 31, core=.1, core_detail=0, skip_below=.02, shell=(.90, 1.03), lean=.45, bend=.34, ao=.4)


def conifer(name, tiers, snow=False, seed=5):
    """A fir: rings of boughs one above the other, each bough a spray of needles that falls outwards."""
    m = Model(name, fold=(.46, .44, .38), reach=.24)
    top = tiers[-1][0] + tiers[-1][2]
    timber(m, [([[0, -.05, 0], [.01, .25, 0], [0, .8, 0], [0, top * .80, 0]], [.125, .088, .065, .018])], root_limbs(.125, 6, seed), '#a0765c', '#573b31', '#cda283', voxel=.0135, triangles=1500, seed=seed, k=.04, width=.028, long=.24, deep=.016)
    rng = np.random.default_rng(seed)
    dark, mid, light = tone('#1b4740'), tone('#3a8064'), tone('#a3cf86')
    n = len(tiers)
    for i, (y, rad, tall) in enumerate(tiers):
        level = i / (n - 1)
        # A dark skirt behind the needles closes the tree.
        V, T = lathe([[rad * .10, y + tall * .10], [rad * .60, y + tall * .14], [rad * .46, y + tall * .32], [rad * .20, y + tall * .70], [.0, y + tall * .98]], 14)
        m.put((V, T), fade(mix(dark, mid, .30), dark * .85), 'fronds', crease=180, ao=.6, edge=0)
        for row, (length, lift, many) in enumerate(((1.0, 0, 1.0), (.78, .20, .8))):
            count = max(5, int(round((7.5 + rad * 10) * many)))
            a = rng.uniform(0, TAU) + (np.arange(count) + rng.uniform(-.22, .22, count)) * TAU / count
            L = rad * length * rng.uniform(.90, 1.12, count)
            wide = np.maximum(TAU * rad * length / count * 1.15, .17) * rng.uniform(.9, 1.1, count)
            t = np.array([0, .5, 1.0])
            # Three rows of three corners: steep at the trunk, level at the tip, folded along the twig like a roof.
            reach = t[None] * L[:, None] + .02
            drop = y + tall * (lift + .58 * (1 - t[None]) ** 1.5) + .05 * tall * t[None] ** 3 + rng.uniform(-.03, .03, (count, 1))
            s = np.array([-.5, 0, .5])
            d, e = np.stack([np.sin(a), 0 * a, np.cos(a)], 1), np.stack([np.cos(a), 0 * a, -np.sin(a)], 1)
            P = (d[:, None, None] * reach[:, :, None, None] + e[:, None, None] * (s[None, None, :, None] * wide[:, None, None, None])
                 + np.array([0, 1, 0]) * (drop[:, :, None, None] - np.abs(s)[None, None, :, None] * wide[:, None, None, None] * .42))
            V = P.reshape(-1, 3)
            f = np.array([[0, 3, 1], [1, 3, 4], [1, 4, 2], [2, 4, 5]])
            T = (np.concatenate([f, f + 3])[None] + (np.arange(count) * 9)[:, None, None]).reshape(-1, 3)
            q = V[T]
            if np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])[:, 1].sum() < 0:
                T = T[:, ::-1]
            uv = corner('fir', np.tile(s + .5, count * 3), np.tile(np.repeat(1 - t, 3), count))
            k = np.clip(np.tile(np.repeat(t, 3), count) * .62 + level * .16 + row * .06 + np.repeat(rng.uniform(-.10, .14, count), 9), 0, 1)
            C = mix(mix(np.broadcast_to(dark, V.shape), np.broadcast_to(mid, V.shape), smooth(0, .50, k)), np.broadcast_to(light, V.shape), smooth(.46, 1.0, k))
            N = unit(np.repeat(d, 9, 0) * .8 + [0, .75, 0])
            m.bits.append(dict(V=V, T=T, N=N, C=C, UV=uv, material='fronds', glow=None, ao=.5))
            if snow:
                # The same boughs once more, white, a little higher and shorter: the green tips look out.
                to = .80 if row == 0 else .86
                P2 = (d[:, None, None] * (reach * to)[:, :, None, None] + e[:, None, None] * (s[None, None, :, None] * wide[:, None, None, None] * .92)
                      + np.array([0, 1, 0]) * (np.stack([np.interp(t * to, t, r) for r in drop])[:, :, None, None] + .030 - np.abs(s)[None, None, :, None] * wide[:, None, None, None] * .36))
                q = np.repeat(np.tile([.75, 1.0, .9], count), 3)
                m.bits.append(dict(V=P2.reshape(-1, 3), T=T, N=unit(N + [0, .5, 0]), C=np.clip(mix(np.broadcast_to(tone('#c4d8ea'), V.shape), np.broadcast_to(tone('#ffffff'), V.shape), q) * 1.08, 0, 1), UV=uv, material='fronds', glow=None, ao=.35))
    # The last tuft, that points at the sky.
    for j in range(3):
        a = j * PI / 3 + .3
        e = np.array([np.cos(a), 0, -np.sin(a)]) * .11
        y0, y1 = tiers[-1][0] + tiers[-1][2] * .35, top * 1.07
        V = np.array([[0, y0, 0] - e, [0, y0, 0] + e, [0, y1, 0] - e, [0, y1, 0] + e])
        m.bits.append(dict(V=V, T=np.array([[0, 1, 2], [1, 3, 2]]), N=np.repeat(unit(np.array([[np.sin(a), .8, np.cos(a)]])), 4, 0), C=np.tile(mix(mid, light, .75), (4, 1)), UV=corner('fir', [0, 1, 0, 1], [1, 1, 0, 0]), material='fronds', glow=None, ao=.2))
    if snow:
        m.put(place(ball((.075, .10, .075), 2), at=(0, top * .93, 0)), fade('#fdfeff', '#c3d6ea', b=.6), 'cloth', crease=180, ao=.3, edge=0)
    return m


def raw(m, V, T, C, material, ao=1.0):
    """A sheet whose points already have their colours, soft all over."""
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    N = np.zeros_like(V)
    for i in range(3):
        np.add.at(N, T[:, i], f)
    m.bits.append(dict(V=V, T=T, N=unit(N), C=np.array(C, float), material=material, glow=None, ao=ao))


FIR = [(.30, .78, .52), (.63, .67, .50), (.95, .56, .48), (1.25, .45, .46), (1.52, .33, .44), (1.77, .21, .42)]


def sakura(name, seed=11):
    """The cherry of the plots and of the woods: `fronds` light up at dusk, `bark` never does."""
    m = Model(name, fold=(.26, .38, .28), reach=.24)
    m.materials['bark'] = dict(rough=.8, metal=0)
    timber(m, [([[0, -.06, 0], [-.05, .28, .02], [.05, .62, 0], [.0, .98, -.02], [-.04, 1.42, 0]], [.155, .122, .102, .078, .03]),
               ([[.03, .56, 0], [-.28, .88, .08], [-.64, 1.18, .11]], [.078, .054, .024]), ([[.04, .66, 0], [.34, .92, -.06], [.72, 1.22, -.08]], [.074, .052, .024]),
               ([[.02, .74, .02], [.11, 1.0, .32], [.16, 1.18, .54]], [.058, .042, .020]), ([[.0, .84, 0], [-.11, 1.12, -.30], [-.17, 1.32, -.50]], [.056, .040, .020])],
           root_limbs(.155, 6, seed), '#8f5f6b', '#4b2c3a', '#c39a9d', voxel=.0135, triangles=2600, seed=seed, k=.055, width=.030, long=.26, deep=.018, material='bark')
    puffs = [((-.02, 1.62, 0), (.58, .36, .52)), ((-.64, 1.25, .10), (.43, .28, .40)), ((.70, 1.30, -.08), (.45, .29, .41)), ((.16, 1.26, .54), (.45, .27, .37)), ((-.18, 1.38, -.50), (.47, .29, .37)), ((-.42, 1.53, .12), (.37, .26, .37)), ((.42, 1.57, .16), (.37, .26, .35)), ((-.35, 1.14, .46), (.29, .19, .26)), ((.51, 1.20, -.46), (.30, .20, .27))]
    c, r = zip(*puffs)
    sprays(m, c, r, 360, .40, 'blossom', '#c2648c', '#f6a9c1', '#ffecef', seed)
    sprays(m, c, r, 70, .34, 'cherry', '#e07fa4', '#fbc0d1', '#fff6f4', seed + 5, core=.2, core_detail=0, shell=(.97, 1.05))
    return m


def plaza(name, seed=21, season='spring'):
    """The great tree of the square, one file for each crown (spring flowers, leaves that the game dyes, snow): see PlazaTree.tsx."""
    m = Model(name, fold=(.40, .44, .36), reach=.20)
    m.materials['bark'] = dict(rough=.77, metal=0)  # the number tells the bark to `makePaint` (BARK in painted.ts): nothing else here may have it
    rng = np.random.default_rng(seed)
    trunk = ([[.05, -.35, 0], [-.10, .7, .05], [.16, 1.6, .0], [.02, 2.5, -.12], [.18, 3.4, -.05], [.12, 4.6, 0], [.10, 6.0, 0]], [.80, .60, .52, .46, .34, .20, .08])
    roots = []
    for i in range(10):
        a = TAU * (i + rng.uniform(-.25, .25)) / 10
        d, e = np.array([np.sin(a), 0, np.cos(a)]), np.array([np.cos(a), 0, -np.sin(a)]) * rng.uniform(-.5, .5)
        l, t = rng.uniform(1.30, 1.85), rng.uniform(.8, 1.15)
        roots.append(([d * .30 + [0, .95, 0], d * .70 + [0, .42, 0], d * (l * .74) + e * .5 + [0, .12, 0], d * l + e * 1.1 + [0, -.16, 0]], [.22 * t, .20 * t, .15 * t, .06]))
    arms = [([-.0, 1.7, 0], [-1.1, 2.5, .3], [-2.3, 3.0, .5], [-3.4, 3.8, .5]), ([.1, 1.9, 0], [1.3, 2.7, -.1], [2.5, 3.25, -.3], [3.7, 4.05, -.2]), ([.1, 2.3, .1], [.5, 3.0, 1.1], [.9, 3.55, 2.1], [1.0, 4.15, 2.8]),
            ([0, 2.5, -.1], [-.5, 3.2, -1.1], [-.9, 3.85, -2.0], [-1.1, 4.45, -2.8]), ([.1, 3.0, 0], [-.8, 3.9, .5], [-1.6, 4.7, .9], [-1.9, 5.5, 1.1]), ([.1, 3.2, 0], [1.0, 4.1, -.5], [1.7, 4.9, -1.0], [2.0, 5.7, -1.2])]
    limbs = [trunk]
    for k, p in enumerate(arms):
        big = .31 if k < 4 else .22
        limbs.append((p, [big, big * .72, big * .46, .06]))
        q = np.array(p)
        for i, l in ((1, .9), (2, 1.0)):  # smaller boughs, on alternate sides
            for s in (-1, 1):
                d = unit(q[i + 1] - q[i - 1]); side = unit(np.cross(d, [0, 1, 0])) * s
                o = q[i] + (q[i + 1] - q[i]) * (.15 if s > 0 else .45)
                limbs.append(([o, o + d * .45 * l + side * .42 * l + [0, .24, 0], o + d * .85 * l + side * .85 * l + [0, .52, 0]], [big * .34, big * .24, .035]))
    timber(m, limbs, roots, '#a4765f', '#54362d', '#d3a586', voxel=.034, triangles=20000, seed=seed, k=.16, width=.105, long=1.0, deep=.085, moss=.34, floor=-.12, material='bark')
    # The kerb of old stones, the moss inside it, and the sacred rope with its paper.
    m.put(place(lathe([[2.02, -.12], [1.9, .04], [1.2, .09], [0, .10]], 34, 9)), stone('#7f9a55' if season != 'winter' else '#e4edf1', seed=4, vary=.22 if season != 'winter' else .06), 'leaf', crease=180)
    for i in range(24):
        a = TAU * i / 24 + rng.uniform(-.03, .03); s = rng.uniform(.9, 1.12)
        m.put(rock((.31 * s, .19 * s, .23), seed + i, 3 if i % 2 else 2, cuts=5, rough=.05), stone('#b9b6aa', moss=.26, seed=i, low='#7d7a70'), 'stone', at=(np.sin(a) * 2.12, .03, np.cos(a) * 2.12), turn=(0, np.degrees(a), 0), crease=180)
    # The rope lies on the bark: how far the trunk comes out at each angle is read from the trunk itself.
    B = m.bits[0]['V']
    B = B[(B[:, 1] > 1.02) & (B[:, 1] < 1.34)]
    way, far = np.arctan2(B[:, 0], B[:, 2]), np.hypot(B[:, 0], B[:, 2])
    grid = np.arange(72) * TAU / 72
    out = np.array([np.quantile(far[np.abs((way - g + PI) % TAU - PI) < .11], .93) for g in grid])
    for _ in range(3):  # tight over the hollows, as a rope is
        out = np.maximum(out, (np.roll(out, 1) + np.roll(out, -1)) / 2 * .995)
    bark = lambda a: np.interp(np.asarray(a) % TAU, np.append(grid, TAU), np.append(out, out[0]))
    drop = lambda a: 1.20 - .055 * np.abs(np.sin(np.asarray(a) * 2.5))
    k = np.linspace(0, TAU, 241)
    for turn in range(3):
        w = k * 17 + turn * TAU / 3
        r = bark(k) + .052 + np.cos(w) * .034
        m.put(tube(np.stack([np.sin(k) * r, drop(k) + np.sin(w) * .034, np.cos(k) * r], -1), .040, 6, 241, caps=False), fade('#f3dfae', '#c79f5c', vary=.12), 'cloth', crease=180)
    for i in range(5):
        a = TAU * (i + .5) / 5
        d, e = np.array([np.sin(a), 0, np.cos(a)]), np.array([np.cos(a), 0, -np.sin(a)])
        o = d * (bark(a) + .115) + [0, drop(a) - .06, 0]
        # A strip of paper folded four times: each fold hangs lower, on the other side, and leans out a little.
        for j in range(4):
            x, y, z = (.0, .062)[j % 2] - .031, -j * .088, .010 * (j % 2) + j * .012
            q = [o + e * (x + u * .052 + v * .012 * (1 if j % 2 else -1)) + [0, y - v * .118 - u * .009, 0] + d * (z + v * .016) for u in (-1, 1) for v in (0, 1)]
            q = np.array(q).reshape(2, 2, 3)
            at = lambda u, v, q=q: tuple(q[0, 0, c] * (1 - u) * (1 - v) + q[1, 0, c] * u * (1 - v) + q[0, 1, c] * (1 - u) * v + q[1, 1, c] * u * v for c in range(3))
            m.put(sheet(at, 2, 3, .007), fade('#ffffff', '#e6e1d6', b=.7), 'cloth', crease=30, ao=.35)
        # Between two papers a tassel of straw.
        a = TAU * (i + 1) / 5
        d, e = np.array([np.sin(a), 0, np.cos(a)]), np.array([np.cos(a), 0, -np.sin(a)])
        o = d * (bark(a) + .10) + [0, drop(a) - .05, 0]
        m.put(place(lathe([[.0, 0], [.030, -.01], [.034, -.05], [.022, -.075], [.036, -.12], [.058, -.27], [.050, -.285], [.0, -.27]][::-1], 9, 12), at=o), fade('#edd49b', '#b98f4d', vary=.16), 'cloth', crease=50)
    puffs = [((-3.35, 3.75, .5), (1.45, .80, 1.25)), ((3.65, 4.0, -.2), (1.45, .82, 1.25)), ((1.0, 4.15, 2.75), (1.55, .82, 1.15)), ((-1.1, 4.45, -2.85), (1.6, .85, 1.2)), ((-2.0, 5.5, 1.1), (1.55, .92, 1.35)), ((2.1, 5.7, -1.2), (1.6, .95, 1.4)),
             ((.1, 6.55, .0), (1.9, 1.15, 1.75)), ((-1.0, 4.9, 2.2), (1.15, .68, 1.0)), ((2.3, 4.75, 1.6), (1.25, .72, 1.05)), ((-2.7, 4.65, -1.3), (1.3, .75, 1.1)), ((1.4, 4.7, -2.7), (1.3, .72, 1.05)), ((-4.0, 3.2, 1.3), (.75, .42, .65)), ((4.35, 3.4, .7), (.72, .42, .65))]
    c, r = zip(*puffs)
    # Leaves of summer and autumn: painted light and dark, the game dyes them.
    if season == 'leaves':
        sprays(m, c, r, 1250, 1.16, 'leaf', '#b75f83', '#ee9fb8', '#ffe4e6', seed, inside='#6a5c2b')
    # Spring: clouds of small flowers, and here and there those that one can count.
    if season == 'spring':
        sprays(m, c, r, 1150, 1.10, 'blossom', '#d0638f', '#ff9fbc', '#ffe6ec', seed + 3)
        sprays(m, c, r, 200, .86, 'cherry', '#e285a8', '#fbc3d2', '#fff6f4', seed + 5, core=.2, core_detail=0, shell=(.96, 1.04), lean=.55)
    # Winter: leaves white with frost under the snow.
    if season == 'winter':
        sprays(m, c, r, 700, 1.10, 'leaf', '#7d93a6', '#b3c8d4', '#eef5f8', seed + 8)
        blanket(m, c, r, seed, 1.0, 620)
    return m


MODELS = {
    'ambiente/pine-v4': lambda n: conifer(n, FIR),
    'ambiente/snow_pine-v4': lambda n: conifer(n, FIR, snow=True),
    'ambiente/round_tree-v4': lambda n: leafy(n, '#2c6638', '#68a944', '#cfe67c', seed=3),
    'ambiente/maple_autumn-v4': lambda n: leafy(n, '#a83220', '#ec6f26', '#ffcb5c', tile='maple', spots=[('#f9b23c', .20), ('#cf4226', .18)], count=330, size=.44, seed=3),
    'ambiente/snow_rowan-v4': lambda n: leafy(n, '#1f4a40', '#3f8063', '#9cc9a0', seed=3, count=260, berries='#e0403a', snow=True),
    'catalogo/sakura_tree-v3': sakura,
    'ambiente/plaza_sakura-v6': plaza,
    'ambiente/plaza_leaves-v4': lambda n: plaza(n, season='leaves'),
    'ambiente/plaza_winter-v5': lambda n: plaza(n, season='winter'),
}

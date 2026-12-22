"""The giant sky fox: cream and orange, dark socks, three thick tails."""
import sys
import numpy as np
from sculpt import *
import tack


def build(name='fox_celestial', only=None, head=1.22, snout=0):
    """`only`: the tails it has (kon.py: one); `head`: how large its head is; `snout`: how much shorter its muzzle."""
    c = Creature(name)
    c.snout = snout
    c.bone('root', None, (0, 0, 0))
    c.bone('hips', 'root', (0, 1.06, -.62))
    c.bone('spine', 'hips', (0, 1.09, -.25))
    c.bone('chest', 'spine', (0, 1.09, .16))
    c.bone('neck1', 'chest', (0, 1.22, .46))
    c.bone('neck2', 'neck1', (0, 1.42, .66))
    c.bone('head', 'neck2', (0, 1.62, .80))
    c.bone('jaw', 'head', (0, 1.565, .98))
    for s, k in ((1, 'L'), (-1, 'R')):
        c.bone('ear' + k, 'head', (s * .17, 1.86, .76))
        c.bone('ear_tip' + k, 'ear' + k, (s * .235, 2.08, .72))
        c.bone('fa' + k, 'chest', (s * .17, 1.0, .36))
        c.bone('fb' + k, 'fa' + k, (s * .185, .66, .27))
        c.bone('fc' + k, 'fb' + k, (s * .185, .27, .34))
        c.bone('fd' + k, 'fc' + k, (s * .185, .10, .37))
        c.bone('ha' + k, 'hips', (s * .16, 1.0, -.60))
        c.bone('hb' + k, 'ha' + k, (s * .21, .68, -.42))
        c.bone('hc' + k, 'hb' + k, (s * .2, .36, -.75))
        c.bone('hd' + k, 'hc' + k, (s * .2, .10, -.68))
    tails = {'tailM': (0, 0), 'tailL': (1, .55), 'tailR': (-1, .55)}
    tails = {k: v for k, v in tails.items() if not only or k in only}
    shape = np.array([(0, 1.14, -.80), (0, 1.22, -1.06), (0, 1.46, -1.36), (0, 1.84, -1.52), (0, 2.22, -1.44), (0, 2.5, -1.18)])
    fat = [.085, .135, .215, .235, .165, .02]
    roots = {}
    for name, (s, out) in tails.items():
        p = shape.copy()
        r = np.linspace(0, 1, 6) ** 1.1
        p[:, 0] = s * (.05 + r * 1.06)
        p[:, 1] -= out * r * .62
        p[:, 2] -= out * r * .16
        for i in range(5):
            c.bone(f'{name}{i}', 'hips' if i == 0 else f'{name}{i - 1}', p[i])
        roots[name] = p

    # Body.
    c.chain([(0, 1.06, -.66), (0, 1.08, -.28), (0, 1.07, .12), (0, 1.13, .38)], [.262, .235, .29, .275], ['hips', 'spine', 'chest', 'chest'], .16, 'body')
    c.ball((0, .94, .22), (.235, .24, .3), 'chest', .16, 'body', turn=(-14, 0, 0))
    c.chain([(0, 1.18, .40), (0, 1.40, .62), (0, 1.60, .77)], [.26, .205, .185], ['neck1', 'neck2', 'head'], .14, 'body')
    # Head: broad skull, thin muzzle.
    c.ball((0, 1.70, .84), (.262, .225, .235), 'head', .10, 'head')
    c.ball((.135, 1.615, .90), (.125, .115, .13), 'head', .09, 'head', mirror=True)
    c.cone((0, 1.635, .98), (0, 1.60, 1.29 - snout), .125, .058, ('head', 'head'), .09, 'muzzle', squash=((0, 1, 0), .86))
    c.cone((0, 1.555, .96), (0, 1.545, 1.235 - snout), .075, .036, ('jaw', 'jaw'), .03, 'jaw', hair=.4)
    c.ball((0, 1.628, 1.325 - snout), (.043, .034, .034), 'head', .012, 'nose', hair=0)
    # Brow and the hollow where the eye sits.
    c.cone((.06, 1.765, 1.03), (.175, 1.80, .955), .030, .022, 'head', .05, 'head', mirror=True, hair=.5)
    c.ball((.125, 1.715, 1.03), (.072, .060, .06), 'head', .03, 'head', op=CUT, turn=(0, 32, 14), mirror=True)
    # Mouth line.
    c.cone((0, 1.562, 1.30 - snout), (.072, 1.572, 1.07), .009, .007, 'head', .016, 'head', op=CUT, mirror=True)
    # Cheeks: three locks a side.
    for a, b, r in (((.19, 1.66, .88), (.40, 1.60, .70), .085), ((.18, 1.59, .87), (.345, 1.46, .71), .08), ((.13, 1.53, .86), (.24, 1.35, .75), .075)):
        c.cone(a, b, r, .006, 'head', .06, 'cheek', mirror=True)
    # Ears.
    c.cone((.155, 1.84, .775), (.275, 2.235, .70), .125, .012, ('earL', 'ear_tipL'), .05, 'ear', squash=((.35, 0, 1), .42), mirror=True)
    c.cone((.165, 1.885, .845), (.262, 2.15, .755), .078, .008, 'earL', .02, 'inner', op=CUT, squash=((.35, 0, 1), .6), mirror=True)
    for i in (-1, 0, 1):
        c.cone((.115 + .03 * i, 1.86, .80), (.165 + .045 * i, 2.0 - .03 * abs(i), .815), .026, .004, 'earL', .02, 'tuft', mirror=True)
    # Chest: a collar of thick locks.
    for row, (y, z, n, long, r) in enumerate(((1.40, .74, 3, .30, .085), (1.24, .62, 4, .33, .095), (1.06, .55, 3, .31, .09))):
        for i in range(n):
            x = (i - (n - 1) / 2) * .135
            c.cone((x, y, z - abs(x) * .5), (x * 1.35, y - long, z + .035 - abs(x) * .55), r, .006, ('neck1', 'chest') if row else ('neck2', 'neck1'), .05, 'ruff')
    # Shoulders and front legs.
    c.chain([(.165, 1.02, .34), (.19, .68, .265), (.185, .30, .335), (.185, .12, .36)], [.17, .102, .072, .076], ['faL', 'fbL', 'fcL', 'fdL'], .075, 'leg', mirror=True)
    c.ball((.187, .066, .41), (.104, .074, .145), 'fdL', .035, 'paw', mirror=True, flow=(0, -.2, 1), hair=.4)
    # Hind legs.
    c.chain([(.15, 1.01, -.60), (.215, .70, -.43)], [.225, .135], ['haL', 'hbL'], .10, 'leg', mirror=True)
    c.chain([(.215, .70, -.43), (.2, .37, -.735), (.2, .13, -.69)], [.135, .072, .072], ['hbL', 'hcL', 'hdL'], .05, 'leg', mirror=True)
    c.ball((.202, .066, -.625), (.10, .074, .145), 'hdL', .035, 'paw', mirror=True, flow=(0, -.2, 1), hair=.4)
    # Toes: two lines in each paw.
    for z, b in ((.41, 'fdL'), (-.625, 'hdL')):
        for dx in (-.031, .031):
            c.cone((.187 + dx, .075, z + .145), (.187 + dx, .125, z + .06), .007, .005, b, .014, op=CUT, mirror=True)
    # Locks behind elbows and thighs, and down the back of the neck.
    c.cone((.19, .82, .24), (.215, .60, .10), .075, .006, 'faL', .05, 'leg', mirror=True)
    c.cone((.19, .88, -.74), (.20, .62, -.90), .10, .006, 'haL', .06, 'leg', mirror=True)
    c.cone((.215, .56, -.60), (.21, .38, -.86), .05, .005, 'hbL', .04, 'leg', mirror=True)
    for y, z in ((1.70, .60), (1.52, .47), (1.36, .30)):
        c.cone((0, y, z), (0, y - .06, z - .24), .09, .006, ('neck2', 'neck1') if y > 1.5 else ('neck1', 'chest'), .06, 'back')
    # Tails: thick in the middle, pointed, with locks leaving the line.
    for name, p in roots.items():
        b = [f'{name}{i}' for i in range(5)]
        q = curve(p, 11)
        f = np.interp(np.linspace(0, 5, 11), range(6), fat)
        for i in range(10):
            j = min(4, i // 2)
            c.cone(q[i], q[i + 1], f[i], f[i + 1], (b[j], b[min(4, (i + 1) // 2)]), .05, name)
        out = unit(p[-1] - p[0])
        for i, (at, turn) in enumerate(((3, 0), (4, 2.1), (5, 4.2), (6, 1.0), (7, 3.1), (8, 5.2), (5, 1.4), (7, .2))):
            d = unit(q[at + 1] - q[at])
            side = unit(np.cross(d, [1, .2, 0]))
            up = np.cross(side, d)
            w = np.cos(turn) * side + np.sin(turn) * up
            s = q[at] + w * f[at] * .72
            c.cone(s, s + d * .27 + w * .09, f[at] * .42, .005, b[min(4, at // 2)], .05, name)
    c.grow(('head', 'muzzle', 'jaw', 'nose', 'cheek', 'ear', 'inner', 'tuft'), [b for b in c.bones if b == 'jaw' or b.startswith('ear')], c.at('head') - [0, .02, .02], head)
    return c, roots


def clump(c, V, N):
    """Locks of fur big enough to show in the outline."""
    F = c.flow(V, N)
    bare = smooth(.03, .10, np.minimum(c.near(V, 'muzzle', 'nose', 'jaw'), c.near(V, 'paw')))
    s = strands(V, F, .075, .34)
    return (s - .5) * .026 * bare


ORANGE, DEEP, CREAM, SOCK, RED = rgb('#f2883a'), rgb('#c9541f'), rgb('#fff0d8'), rgb('#3b2420'), rgb('#c8202f')


def tones(c, P, N, F, coat, deep, cream, sock, sign, tip):
    X = c.shrunk(P)
    x, y, z = np.abs(X[:, 0]), X[:, 1], X[:, 2]
    lock = strands(P, F, .05, .4)
    hair = strands(P, F, .014, .16)
    wob = (lock - .5) * .16
    col = np.tile(coat, (len(P), 1))
    # Darker along the back, lighter at the sides.
    col = mix(col, deep, smooth(.55, 1.0, N[:, 1] + wob) * smooth(.9, 1.1, y) * (z < .75) * .55)
    # Belly, chest and inside of the legs.
    body = c.near(P, 'body')
    belly = smooth(-.15, -.62, N[:, 1] + wob * 2) * (y > .45) * smooth(.5, .2, z)
    if c.snout:
        belly = belly * smooth(.0, .06, c.near(P, 'tailM'))
    col = mix(col, cream, belly)
    ruff = smooth(.055, .0, c.near(P, 'ruff') + wob * .3)
    col = mix(col, cream, ruff)
    # Face: cream from the muzzle back to the cheeks, a flame of orange down the nose.
    head = smooth(.12, .02, np.minimum(c.near(P, 'head', 'muzzle', 'jaw', 'cheek'), 1))
    low = smooth(1.715, 1.635, y + wob * .35 - .42 * np.clip(z - 1.02, 0, .3) + .0 * x)
    side = smooth(.035, .075, x + wob * .1 - .1 * np.clip(1.25 - z, 0, .3)) * smooth(1.76, 1.68, y)
    col = mix(col, cream, head * np.maximum(low, side * smooth(.86, 1.0, z)))
    col = mix(col, cream, smooth(.03, .0, c.near(P, 'cheek') + wob * .2) * smooth(1.67, 1.58, y + wob * .3))
    # Two cream dots for brows, as foxes of the stories have.
    col = mix(col, cream, head * smooth(1, .75, ((x - .085) / .034) ** 2 + ((y - 1.865) / .024) ** 2) * (z > .9))
    # Ears: dark at the back and at the tip, cream inside.
    ear = smooth(.03, .008, c.near(P, 'ear')) * smooth(1.84, 1.93, y)
    inside = ear * smooth(.0, .35, N[:, 2])
    col = mix(col, sock, ear * smooth(1.98, 2.10, y + wob * .4) * (1 - inside * .75))
    col = mix(col, mix(cream, rgb('#e9a58c'), .35), inside * smooth(2.17, 2.05, y))
    # Socks, with a ragged edge.
    leg = smooth(.05, .02, c.near(P, 'leg', 'paw'))
    col = mix(col, sock, leg * smooth(.60, .40, y + wob * 1.1))
    # Tails end in cream.
    for name, p in c.roots.items():
        near = smooth(.08, .03, c.near(P, name))
        along = np.linalg.norm(P - p[-1], axis=1)
        col = mix(col, tip, near * smooth(.70, .50, along + wob * 1.3))
        col = mix(col, deep, near * smooth(.62, .74, along + wob) * smooth(1.05, .8, along) * .35)
    col = mix(col, rgb('#1c1212'), smooth(.012, .004, c.near(P, 'nose')))
    col = mix(col, rgb('#2a1614'), smooth(.008, .0, _mouth(X, c.snout)))
    col = mix(col, sign, signs(c, X, N))
    return col * (.93 + .12 * hair + .10 * (lock - .5))[:, None]


def _mouth(P, snout=0):
    """Distance from the line of the lips."""
    x = np.abs(P[:, 0])
    a, b = np.array([0, 1.562, 1.32 - snout]), np.array([.076, 1.574, 1.06])
    q = np.stack([x, P[:, 1], P[:, 2]], 1)
    t = np.clip(((q - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(q - a - t[:, None] * (b - a), axis=1) - .004


def _stroke(P, pts, r):
    """A brush stroke: thick in the middle, thin at the ends."""
    q = np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1)
    line = curve(pts, 14)
    best = np.full(len(P), 9.0)
    for i in range(len(line) - 1):
        a, b = line[i], line[i + 1]
        t = np.clip(((q - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
        w = r * np.sin(np.pi * (i + t + .35) / (len(line) - .3)) ** .7
        best = np.minimum(best, np.linalg.norm(q - a - t[:, None] * (b - a), axis=1) - w)
    return smooth(.004, -.004, best)


def signs(c, P, N):
    """Painted marks: a flame on the brow, lines under the eyes and on the cheeks."""
    face = (P[:, 2] > .72) * (P[:, 1] > 1.4)
    s = np.zeros(len(P))
    s = np.maximum(s, _stroke(P, [(0, 1.80, 1.05), (.012, 1.86, 1.02), (0, 1.94, .93)], .022))
    s = np.maximum(s, _stroke(P, [(.03, 1.83, 1.03), (.06, 1.90, .98), (.055, 1.955, .90)], .012))
    s = np.maximum(s, _stroke(P, [(.175, 1.685, 1.02), (.225, 1.70, .97), (.262, 1.745, .88)], .013))
    s = np.maximum(s, _stroke(P, [(.165, 1.635, 1.02), (.215, 1.63, .95), (.262, 1.655, .87)], .011))
    return s * face


def paint(c, P, N, F):
    return tones(c, P, N, F, ORANGE, DEEP, CREAM, SOCK, RED, rgb('#fff6e6'))


def paint_last(c, P, N, F):
    """The last stage: white as the moon, blue fire at the ends."""
    return tones(c, P, N, F, rgb('#f4f3fb'), rgb('#c3cdf0'), rgb('#ffffff'), rgb('#4a64c4'), rgb('#2f7bf0'), rgb('#59b8ff'))


def relief(c, P, N, F):
    bare = smooth(.0, .05, c.near(P, 'nose')) * (.35 + .65 * smooth(.02, .09, c.near(P, 'muzzle', 'jaw', 'paw')))
    return ((strands(P, F, .018, .22) - .5) * .008 + (strands(P, F, .05, .36) - .5) * .018) * bare


def glow(c, P, N, F):
    return signs(c, c.shrunk(P), N)[:, None] * rgb('#ff5a4a') * .55


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'out'
    fast = 'fast' in sys.argv
    c, c.roots = build()
    c.mesh(.018 if fast else .013, 9000 if fast else 17000, clump)
    c.bake(paint, relief, 768 if fast else 1024, glow, looks=None if fast else {'last': paint_last})
    at, by = c.grown[1:]
    for s, k in ((1, 'L'), (-1, 'R')):
        tack.eye(c, k, at + (np.array([s * .112, 1.712, .985]) - at) * by, .092, (s * .50, .05, .86), 'eye' + k, 'lid' + k, slit=True, lid='#f7a862', roll=14)
    c.skin = np.pad(c.skin, ((0, 0), (0, len(c.bones) - c.skin.shape[1])))
    info = tack.saddle(c, .22, -.50, 1.06, seat_z=-.12, bones=('hips', 'spine', 'chest'), outside=('ruff', 'back', 'leg'))
    tack.bells(c, (0, 1.40, .60), (0, .74, .62), ('neck1', 'neck2'), outside=('ruff', 'back', 'cheek'))
    tack.banner(c, (0, 1.3, -.44), 'hips')
    print('seat', info)
    c.save(f'{out}/fox_celestial.glb', {
        'body': dict(roughness=.86), 'eye': dict(roughness=.12), 'lid': dict(roughness=.8), 'tack': dict(roughness=.55), 'flag': dict(roughness=.8, double=True)})

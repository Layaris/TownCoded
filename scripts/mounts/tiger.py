"""The majestic tiger: orange gold, ink stripes laid by hand one stroke at a time, a long tail in an S."""
import sys
import numpy as np
from numba import njit, prange
from sculpt import *
import tack, xatlas

HEAD = np.array([0, 1.47, 1.06])  # the middle of the skull: face strokes are thrown from here onto the skin
FRONT = np.array([(.245, 1.0, .44), (.262, .62, .33), (.25, .27, .405), (.25, .11, .43)])
HIND = np.array([(.20, .95, -.90), (.275, .60, -.68), (.25, .335, -1.07), (.25, .11, -1.0)])
TAIL = np.array([(0, 1.10, -1.14), (0, .97, -1.50), (0, .80, -1.86), (0, .90, -2.24), (0, 1.27, -2.42), (0, 1.62, -2.28), (0, 1.80, -2.02)])


EYE = .074


class Tiger(Creature):
    def shade(self, P, N):
        """The ruff moves with the head: it must not leave its shadow painted on the neck."""
        out = super().shade(P, N)
        neck = self.near(P, 'cheek', 'head', 'jaw') > .012
        rows, self.rows = self.rows, [r for r, t in zip(self.rows, self.tags) if t not in ('cheek', 'jaw')]
        out[neck] = super().shade(P[neck], N[neck])
        self.rows = rows
        return out


def build():
    c = Tiger('tiger_royal')
    c.fold = (.30, .44, .50)
    c.bone('root', None, (0, 0, 0))
    c.bone('hips', 'root', (0, 1.04, -.86))
    c.bone('spine', 'hips', (0, 1.04, -.44))
    c.bone('chest', 'spine', (0, 1.02, .10))
    c.bone('neck1', 'chest', (0, 1.13, .54))
    c.bone('neck2', 'neck1', (0, 1.29, .76))
    c.bone('head', 'neck2', (0, 1.45, .94))
    c.bone('jaw', 'head', (0, 1.375, 1.10))
    for s, k in ((1, 'L'), (-1, 'R')):
        m = np.array([s, 1, 1])
        c.bone('ear' + k, 'head', np.array((.19, 1.68, .98)) * m)
        c.bone('ear_tip' + k, 'ear' + k, np.array((.235, 1.77, .97)) * m)
        for names, line, top in ((('fa', 'fb', 'fc', 'fd'), FRONT, 'chest'), (('ha', 'hb', 'hc', 'hd'), HIND, 'hips')):
            for i, n in enumerate(names):
                c.bone(n + k, top if i == 0 else names[i - 1] + k, line[i] * m)
    for i in range(6):
        c.bone(f'tailM{i}', 'hips' if i == 0 else f'tailM{i - 1}', TAIL[i])

    # Trunk: deep chest, long back, belly a little tucked.
    c.ball((0, .975, -.90), (.285, .278, .33), 'hips', .16, 'body')
    c.chain([(0, .985, -.80), (0, .985, -.42), (0, .96, .05), (0, .97, .40)], [.255, .235, .265, .30], ['hips', 'spine', 'chest', 'chest'], .16, 'body')
    c.ball((0, .965, -.36), (.295, .245, .50), 'spine', .14, 'body')
    c.ball((0, .885, .22), (.345, .335, .47), 'chest', .16, 'body', turn=(-6, 0, 0))
    c.ball((0, .90, .58), (.29, .31, .22), 'chest', .14, 'body')
    # Neck: thick, with a crest.
    c.chain([(0, 1.05, .42), (0, 1.21, .70), (0, 1.43, .94)], [.31, .275, .25], ['chest', 'neck1', 'neck2'], .16, 'body')
    # Shoulder blades, high.
    c.ball((.135, 1.19, .33), (.085, .20, .155), ('chest', 'faL'), .09, 'body', turn=(28, 0, 16), mirror=True)
    c.ball((.225, 1.0, .43), (.165, .24, .20), 'faL', .08, 'body', turn=(20, 0, 0), mirror=True)

    # Head: broad skull, wide cheeks, short strong muzzle.
    c.ball((0, 1.505, 1.04), (.275, .235, .275), 'head', .10, 'head')
    c.ball((.165, 1.415, 1.07), (.155, .155, .165), 'head', .10, 'head', mirror=True)
    c.cone((0, 1.555, 1.18), (0, 1.475, 1.41), .115, .066, 'head', .08, 'bridge', squash=((0, 1, 0), .9))
    c.ball((.073, 1.395, 1.375), (.098, .083, .125), 'head', .045, 'muzzle', turn=(6, 8, 0), mirror=True)
    c.cone((0, 1.312, 1.12), (0, 1.292, 1.375), .12, .072, 'jaw', .04, 'jaw')
    c.cone((-.030, 1.474, 1.470), (.030, 1.474, 1.470), .030, .030, 'head', .016, 'nose', hair=0)
    c.ball((0, 1.452, 1.484), (.036, .032, .026), 'head', .018, 'nose', hair=0)
    c.cone((.030, 1.452, 1.515), (.062, 1.468, 1.485), .008, .009, 'head', .010, 'nose', op=CUT, mirror=True)
    # Brows that weigh on the eyes, and the hollows.
    c.cone((.050, 1.588, 1.300), (.205, 1.648, 1.180), .042, .034, 'head', .04, 'head', mirror=True)
    c.ball((.135, 1.535, 1.30), (.075, .055, .06), 'head', .03, 'head', op=CUT, turn=(0, 28, 14), mirror=True)
    # Mouth: a slot deep into the head, arched like the lips of a big cat; it opens when the jaw turns.
    c.ball((.07, 1.332, 1.30), (.094, .0112, .23), 'head', .006, 'slot', op=CUT, turn=(4, 0, -15), mirror=True)
    c.ball((0, 1.3475, 1.34), (.055, .0112, .27), 'head', .006, 'slot', op=CUT, turn=(4, 0, 0))
    c.cone((0, 1.425, 1.512), (0, 1.35, 1.50), .009, .011, 'head', .02, 'slot', op=CUT)
    # Whisker ruff: broad locks sweeping back and down.
    for a, b, r in (((.20, 1.54, 1.00), (.365, 1.535, .80), .075), ((.21, 1.48, 1.02), (.425, 1.43, .82), .085), ((.21, 1.41, 1.04), (.435, 1.31, .85), .085),
                    ((.19, 1.35, 1.05), (.385, 1.195, .89), .082), ((.15, 1.30, 1.06), (.285, 1.115, .94), .075)):
        c.cone(a, b, r, .008, 'head', .055, 'cheek', mirror=True, squash=((.75, .2, .6), .72))
    # A short beard under the chin.
    c.cone((0, 1.275, 1.27), (0, 1.215, 1.235), .066, .034, 'jaw', .05, 'jaw')
    # Ears: small, round.
    c.ball((.205, 1.695, .965), (.080, .098, .045), 'earL', .045, 'ear', turn=(-6, 26, -26), mirror=True)
    c.ball((.216, 1.705, 1.012), (.050, .066, .032), 'earL', .018, 'inner', op=CUT, turn=(-6, 26, -26), mirror=True)
    for i in (0, 1):
        c.cone((.165 + .02 * i, 1.665, 1.005), (.20 + .03 * i, 1.745 - .02 * i, 1.012), .022, .004, 'earL', .02, 'tuft', mirror=True)
    c.grow(('head', 'bridge', 'muzzle', 'jaw', 'nose', 'slot', 'cheek', 'ear', 'inner', 'tuft'), [b for b in c.bones if b == 'jaw' or b.startswith('ear')], (0, .94, .98), 1.14)

    # Front legs: heavy forearms.
    c.chain(FRONT, [.20, .165, .112, .105], ['faL', 'fbL', 'fcL', 'fdL'], .07, 'leg', mirror=True)
    c.ball((.285, .52, .345), (.115, .17, .15), 'fbL', .07, 'leg', mirror=True)
    c.cone((.27, .84, .26), (.268, .63, .20), .125, .075, ('faL', 'fbL'), .07, 'leg', mirror=True)
    # Hind legs: big haunch.
    c.chain(HIND[:2], [.27, .150], ['haL', 'hbL'], .10, 'leg', mirror=True)
    c.ball((.215, .885, -.87), (.175, .265, .28), 'haL', .07, 'leg', turn=(-20, 0, 0), mirror=True)
    c.chain(HIND[1:], [.142, .09, .092], ['hbL', 'hcL', 'hdL'], .09, 'leg', mirror=True)
    c.ball((.27, .50, -.80), (.11, .15, .13), 'hbL', .09, 'leg', turn=(35, 0, 0), mirror=True)
    # Paws: very big, four toes each.
    for (x, z), b in (((.25, .50), 'fdL'), ((.25, -.935), 'hdL')):
        w = 1 if b == 'fdL' else .92
        c.ball((x, .088, z), (.15 * w, .10, .17), b, .05, 'paw', mirror=True, flow=(0, -.2, 1), hair=.4)
        for dx, dz in ((-.105, .075), (-.038, .130), (.038, .130), (.105, .075)):
            c.ball((x + dx * w, .062, z + dz), (.052 * w, .066, .082), b, .016, 'paw', mirror=True, flow=(0, -.2, 1), hair=.4)
    # The elbow, and the thick fur of the breast.
    c.cone((.25, .72, .20), (.262, .575, .12), .07, .024, 'faL', .05, 'leg', mirror=True)
    c.ball((0, .97, .715), (.17, .20, .10), 'chest', .10, 'ruff', turn=(-14, 0, 0), flow=(0, -1, .1))
    # Tail: thick to the end.
    q = curve(TAIL, 19)
    f = np.interp(np.linspace(0, 6, 19), range(7), [.125, .102, .096, .102, .110, .106, .066])
    for i in range(18):
        b = [f'tailM{min(5, int((i + e) / 3 + .01))}' for e in (0, 1)]
        c.cone(q[i], q[i + 1], f[i], f[i + 1], b, .05, 'tail')
    return c


# --- the mouth ---------------------------------------------------------------------------------------------------------

def lips(P):
    """Height of the slot of the mouth at a place."""
    x = np.abs(P[:, 0])
    return 1.332 - np.tan(np.radians(15)) * (x - .07) - np.tan(np.radians(4)) * (P[:, 2] - 1.30)


def detail(c):
    """The face gets more of the picture than its size: the atlas is laid out on a tiger with a bigger head."""
    class Atlas(xatlas.Atlas):
        def add_mesh(self, V, T, N):
            big = smooth(1.02, 1.16, V[:, 2] + .35 * (V[:, 1] - 1.3))[:, None]
            super().add_mesh((V + (V - up(c, HEAD)) * .55 * big).astype(np.float32), T, N)
    import sculpt
    sculpt.xatlas = type('Laid', (), dict(Atlas=Atlas, ChartOptions=xatlas.ChartOptions, PackOptions=xatlas.PackOptions))


def shut(c):
    """The slot is wide enough to sculpt; here the lips meet."""
    X = c.shrunk(c.V)
    d = X[:, 1] - lips(X)
    here = smooth(.05, .02, np.minimum(c.near(c.V, 'jaw'), c.near(c.V, 'muzzle'))) * smooth(1.08, 1.16, X[:, 2]) * smooth(.21, .17, np.abs(X[:, 0]))
    c.V[:, 1] -= np.sign(d) * .0122 * smooth(.065, .014, np.abs(d)) * here


def jaw_weights(c):
    def keep(W, skin):
        """Above the lips all head, below all jaw, melting together behind the corners of the mouth."""
        near = smooth(.16, .06, c.near(W, 'jaw', 'muzzle'))
        V = c.shrunk(W)
        x = np.abs(V[:, 0])
        behind = np.maximum(smooth(1.27, 1.12, V[:, 2]), smooth(.14, .20, x))
        d = V[:, 1] - lips(V)
        w = smooth(1, -1, d / (.006 + .11 * behind)) * smooth(1.06, 1.26, V[:, 2] + .3 * (.2 - x)) * smooth(.26, .16, x)
        j, h = c.bones.index('jaw'), c.bones.index('head')
        both = skin[:, j] + skin[:, h]
        out = skin.copy()
        out[:, j] = skin[:, j] * (1 - near) + near * both * w
        out[:, h] = both - out[:, j]
        return out
    return keep


def up(c, p):
    """From the measures the head was drawn in to its real size."""
    _, pivot, by = c.grown
    return pivot + (np.asarray(p, float) - pivot) * by


# --- strokes of ink -----------------------------------------------------------------------------------------------------

@njit(parallel=True, fastmath=True)
def _ink(P, S, start, ball):
    out = np.empty(len(P))
    for i in prange(len(P)):
        x, y, z = P[i]
        best = .2
        for k in range(len(ball)):
            bx, by, bz, br = ball[k]
            if (x - bx) ** 2 + (y - by) ** 2 + (z - bz) ** 2 > (br + min(best, .06)) ** 2:
                continue
            for j in range(start[k], start[k + 1]):
                s = S[j]
                dx, dy, dz = s[3] - s[0], s[4] - s[1], s[5] - s[2]
                px, py, pz = x - s[0], y - s[1], z - s[2]
                t = min(1., max(0., (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz + 1e-12)))
                d = np.sqrt((px - t * dx) ** 2 + (py - t * dy) ** 2 + (pz - t * dz) ** 2) - (s[6] + (s[7] - s[6]) * t)
                best = min(best, d)
        out[i] = best
    return out


class Ink:
    """Brush strokes lying on the skin. Each is a line of places, thrown onto the body from inside it."""
    def __init__(self, c, seed=5):
        self.c, self.lines, self.rng = c, [], np.random.default_rng(seed)

    def throw(self, origins, points, width, press=.35, n=16):
        """press: where along the stroke the brush leans hardest (0 start, 1 end)."""
        O, D = curve(origins, n), curve(points, n)
        L = self.c.on_body(O, D - O, 0)
        t = np.linspace(0, 1, n)
        a, b = .75 * press / .5 + .12, .75 * (1 - press) / .5 + .12
        w = t ** a * (1 - t) ** b
        w = width * w / w.max()
        # Where the brush would leap to another part of the body, it lifts.
        step = np.linalg.norm(np.diff(L, axis=0), axis=1)
        leap = step > 3.5 * np.median(step) + .01
        w[1:][leap] = w[:-1][leap] = -.2
        self.lines.append((L, w))

    def both(self, fn, jitter=1.0):
        for s in (1, -1):
            j = self.rng.normal(0, 1, 4) * jitter if s < 0 else np.zeros(4)
            fn(np.array([s, 1, 1]), np.clip(j, -1.6, 1.6))

    def trunk(self, zs, angles, width, press=.35, y=.98):
        """From the back down the side: places along the body and degrees from the top."""
        def one(m, j):
            a = np.radians(np.asarray(angles, float) * (1 + .05 * j[0]))
            z = np.asarray(zs, float) + .012 * j[1]
            O = np.stack([z * 0, z * 0 + y, z], 1)
            self.throw(O, O + np.stack([np.sin(a), np.cos(a), a * 0], 1) * m * .3, width * (1 + .1 * j[2]), press)
        self.both(one)

    def ring(self, line, t, a0, a1, width, press=.5, tilt=0.0, sided=True):
        """Around a limb: t along its line, from angle a0 to a1 (0 outside, 90 behind, -90 in front). tilt: slides along it."""
        q = curve(line, 60)
        def one(m, j):
            a = np.radians(np.linspace(a0, a1, 9) + 5 * j[0])
            u = np.clip((t + tilt * np.linspace(-1, 1, 9) + .006 * j[1]) * 59, 0, 59)
            i = np.minimum(u.astype(int), 58)
            O = q[i] + (q[i + 1] - q[i]) * (u - i)[:, None]
            d = unit(q[i + 1] - q[i])
            side = unit(np.array([1., 0, 0]) - d * d[:, :1])
            back = np.cross(side, d)
            back = np.where(back[:, 2:] > 0, -back, back)
            D = np.cos(a)[:, None] * side + np.sin(a)[:, None] * back
            self.throw(O * m, (O + D * .1) * m, width * (1 + .1 * j[2]), press)
        self.both(one) if sided else one(np.ones(3), np.zeros(4))

    def side(self, zy, width, press=.4, x=.12):
        """Drawn on the side view: (z, y) places, thrown outwards."""
        def one(m, j):
            q = np.asarray(zy, float) + .010 * j[:2]
            O = np.stack([q[:, 0] * 0 + x, q[:, 1], q[:, 0]], 1)
            self.throw(O * m, (O + [.3, 0, 0]) * m, width * (1 + .1 * j[2]), press)
        self.both(one)

    def face(self, pts, width, press=.4, middle=False, origin=HEAD):
        P = up(self.c, np.asarray(pts, float))
        O = np.tile(up(self.c, origin), (len(P), 1))
        if middle:
            self.throw(O, P, width, press)
        else:
            self.both(lambda m, j: self.throw(O, P * m, width * (1 + .06 * j[2]), press), .5)

    def done(self):
        S, start, ball = [], [0], []
        for L, w in self.lines:
            S.append(np.concatenate([L[:-1], L[1:], w[:-1, None], w[1:, None]], 1))
            start.append(start[-1] + len(L) - 1)
            m = L.mean(0)
            ball.append([*m, np.linalg.norm(L - m, axis=1).max() + w.max()])
        self.S, self.start, self.ball = np.concatenate(S), np.array(start), np.array(ball)
        return self

    def at(self, P):
        return _ink(P, self.S, self.start, self.ball)


def stripes(c):
    k = Ink(c)
    # Flanks: tall strokes that open in two like a leaf; flicks on the spine and flicks from the belly fill between them.
    for i, (z, lean, end) in enumerate(((.105, .015, 126), (-.075, .03, 114), (-.25, .045, 128), (-.425, .05, 112), (-.585, .03, 88))):
        k.trunk([z, z + .01, z + lean * .6, z + lean + .03, z + lean + .035], [(0, 8)[i % 2], 24, 50, end * .78, end], .038, .30)
        if i < 4:
            k.trunk([z + lean * .4 - .012, z + lean - .058, z + lean - .068], [44, 70, end * .92], .027, .38)
            k.trunk([z - .055, z - .06, z - .05], [136, 116, 94], .021, .35)
            k.trunk([z - .098, z - .092, z - .08], [(5, 0)[i % 2], 18, 38], .022, .35)
    # Rump: the strokes turn with the haunch.
    for z0, pts, w in ((-.68, [(-.67, 1.12), (-.62, .96), (-.60, .82)], .031), (-.80, [(-.80, 1.14), (-.75, .98), (-.70, .84), (-.60, .74)], .035),
                       (-.92, [(-.93, 1.13), (-.89, .96), (-.82, .82), (-.70, .70)], .035), (-1.03, [(-1.05, 1.07), (-1.02, .90), (-.95, .76), (-.82, .64)], .030)):
        if z0 > -1:
            k.trunk([z0, z0, z0], [3, 25, 48], w * .85, .3)
        k.side(pts, w, .4)
    for y, w, e in ((.90, .025, .07), (.77, .025, .05), (.65, .020, .03)):
        k.both(lambda m, j: k.throw(np.tile([.20, y + .02, -.92], (4, 1)) * m, np.array([(.37, y + e, -1.12), (.32, y + .02, -1.19), (.23, y - .02, -1.22), (.12, y - .01, -1.21)]) * m, w, .35))
    # Shoulders: few and bold, a leaf that opens in the middle.
    k.trunk([.33, .32, .29], [4, 26, 48], .028, .4)
    k.side([(.27, 1.18), (.20, 1.02), (.23, .85)], .030, .4)
    k.side([(.40, 1.20), (.345, 1.04), (.385, .88), (.50, .78)], .031, .4)
    k.side([(.44, 1.10), (.43, 1.0), (.475, .90)], .020, .45)
    k.side([(.55, 1.12), (.535, .98), (.60, .86)], .026, .4)
    # Breast: short strokes that point to the middle.
    for y, w in ((1.02, .020), (.92, .022), (.82, .019)):
        k.both(lambda m, j: k.throw(np.tile([0, y, .50], (3, 1)), np.array([(.26, y + .06, .74), (.17, y + .015, .80), (.07, y - .04, .84)]) * m, w, .3))
    # Neck.
    for z, y, e in ((.52, 1.10, 56), (.66, 1.18, 52), (.80, 1.26, 46)):
        k.trunk([z, z - .02, z + .02], [4, e * .55, e], .022, .35, y)
    # Legs.
    for t, a0, a1, w in ((.35, -115, 45, .027), (.45, -60, 125, .025), (.55, -125, 60, .026), (.645, -50, 125, .022), (.735, -120, 65, .021), (.82, -70, 110, .017)):
        k.ring(FRONT, t, a0, a1, w, .45, .012)
    for t, a0, a1, w in ((.40, -110, 60, .029), (.49, -60, 120, .027), (.58, -110, 90, .025), (.665, -90, 100, .022), (.75, -30, 115, .019), (.89, -110, 60, .017)):
        k.ring(HIND, t, a0, a1, w, .5, .012 if t < .6 else -.008)
    # Tail: rings that close underneath, then the dark tip.
    for t in np.linspace(.115, .82, 9):
        for a0, a1 in ((-100, 40), (100, -40)):
            k.ring(TAIL, t, a0, a1, .034, .35, .0, False)
            k.ring(TAIL, t, a0 + 180, a1 + 180, .034, .35, .0, False)
    # Face. The king's mark: three bars and a spine; then arcs that open like a fan to the ears.
    f = 1.30
    k.face([(-.19, 1.90, f), (-.09, 1.885, f), (0, 1.875, f), (.09, 1.885, f), (.19, 1.90, f)], .019, .5, True)
    k.face([(-.135, 1.755, f), (0, 1.735, f), (.135, 1.755, f)], .017, .5, True)
    k.face([(-.075, 1.655, f), (0, 1.642, f), (.075, 1.655, f)], .013, .5, True)
    k.face([(0, 2.10, f), (0, 1.80, f), (0, 1.62, f)], .016, .45, True)
    k.face([(.17, 1.70, f), (.215, 1.80, f), (.215, 1.95, f)], .015, .4)
    k.face([(.195, 1.655, 1.25), (.265, 1.70, 1.18), (.30, 1.78, 1.10)], .016, .4)
    # Round the eye and away.
    k.face([(.065, 1.49, 1.36), (.085, 1.53, 1.33), (.135, 1.585, 1.29), (.20, 1.575, 1.23)], .012, .6)
    k.face([(.195, 1.56, 1.22), (.25, 1.565, 1.12), (.29, 1.60, 1.02)], .015, .3)
    # Cheeks: arcs that follow the ruff.
    k.face([(.215, 1.50, 1.20), (.275, 1.475, 1.10), (.32, 1.49, .98), (.36, 1.50, .90)], .015, .4)
    k.face([(.20, 1.435, 1.20), (.27, 1.385, 1.10), (.33, 1.375, .98), (.40, 1.36, .88)], .016, .45)
    k.face([(.175, 1.36, 1.18), (.24, 1.29, 1.10), (.30, 1.24, 1.0), (.36, 1.20, .93)], .015, .45)
    return k.done()


# --- colours ----------------------------------------------------------------------------------------------------------

def tones(c, P, N, F, coat, deep, cream, ink, rim, sign, nose):
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    lock = strands(P, F, .04, .26)
    hair = strands(P, F, .012, .12)
    wob = (lock - .5) * .14
    col = np.tile(coat, (len(P), 1))
    trunk = smooth(1.0, .8, z)
    col = mix(col, deep, smooth(.30, .98, N[:, 1] + wob) * smooth(.95, 1.15, y) * trunk * .8)
    # Belly, chest, inside of the legs.
    col = mix(col, cream, smooth(-.10, -.60, N[:, 1] + wob * 2) * smooth(1.0, .8, z) * smooth(.0, .03, c.near(P, 'leg', 'paw')))
    col = mix(col, cream, smooth(.25, .80, N[:, 2] + wob) * smooth(1.12, .95, y) * smooth(.24, .12, x + wob * .3) * smooth(.45, .6, z))
    inner = smooth(-.15, -.65, N[:, 0] * np.sign(P[:, 0]) + wob * 1.5) * smooth(.02, .0, c.near(P, 'leg', 'paw')) * smooth(.95, .75, y)
    col = mix(col, cream, inner)
    col = mix(col, cream, smooth(.20, .07, y + wob * .4) * smooth(.04, .01, c.near(P, 'paw')) * .85)
    col = mix(col, cream, smooth(.03, .0, c.near(P, 'ruff') + wob * .3))
    X = c.shrunk(P)
    body_z, (x, y, z) = z, (np.abs(X[:, 0]), X[:, 1], X[:, 2])
    # Face: white muzzle, cheeks, chin, and a white patch over each eye.
    head = smooth(.05, .01, c.near(P, 'head', 'muzzle', 'jaw', 'cheek', 'bridge')) * smooth(.88, .96, z + .25 * (x > .2))
    low = smooth(1.475, 1.42, y + wob * .3 - .10 * smooth(.12, .30, x))
    col = mix(col, cream, head * low)
    col = mix(col, cream, smooth(.02, .0, c.near(P, 'cheek') + wob * .15) * smooth(1.50, 1.42, y + wob * .3))
    spot = ((x - .145) / .075) ** 2 + ((y - 1.625 - .25 * (x - .145)) / .030) ** 2
    col = mix(col, cream, head * smooth(1.25, .7, spot + wob) * (z > 1.1))
    col = mix(col, cream, head * smooth(1.3, .7, ((x - .15) / .075) ** 2 + ((y - 1.475) / .034) ** 2 + wob) * (z > 1.1))
    # Ears: ink behind with a white spot, pale inside.
    ear = smooth(.014, .004, c.near(P, 'ear')) * smooth(1.63, 1.67, y)
    front = smooth(-.1, .25, N[:, 2])
    e = ear * (1 - front)
    col = mix(col, ink, e)
    col = mix(col, cream, e * smooth(1.2, .7, ((x - .215) / .034) ** 2 + ((y - 1.705) / .04) ** 2))
    hollow = smooth(1.15, .85, ((x - .213) / .056) ** 2 + ((y - 1.70) / .072) ** 2)
    col = mix(col, mix(cream, rgb('#e9a48c'), .45), ear * front * hollow)
    # The strokes, their edges broken by the fur.
    d = c.ink.at(P) + (lock - .5) * .009 + (hair - .5) * .004
    if rim is not None:
        col = mix(col, rim, smooth(.022, .002, d) * .8)
    col = mix(col, ink, smooth(.0035, -.0035, d))
    t = c.near(P, 'tail')
    along = np.linalg.norm(P - TAIL[-1], axis=1)
    col = mix(col, ink, smooth(.05, .02, t) * smooth(.25, .20, along + wob * .5) * (body_z < -1.6))
    # Nose, lips, the dark of the mouth, dots of the whiskers.
    n = c.near(P, 'nose')
    col = mix(col, ink, smooth(.016, .008, n) * (y > 1.40) * .8)
    col = mix(col, nose, smooth(.007, .001, n) * smooth(1.428, 1.436, y))
    a, b = np.array([.030, 1.452]), np.array([.064, 1.470])
    q = np.stack([x, y], 1) - a
    t = np.clip(q @ (b - a) / ((b - a) @ (b - a)), 0, 1)
    col = mix(col, ink, smooth(.0105, .0065, np.linalg.norm(q - t[:, None] * (b - a), axis=1) - .004 * t) * (z > 1.45))
    h = np.abs(y - lips(X))
    mouth = (z > 1.08) * (x < .20) * (y > 1.25) * smooth(.06, .05, np.minimum(c.near(P, 'jaw'), c.near(P, 'muzzle')))
    col = mix(col, ink, mouth * smooth(.016, .010, h))
    col = mix(col, ink, smooth(.010, .006, x) * (y > 1.34) * (y < 1.432) * (z > 1.44) * 1.0)
    deep_in = mouth * (h < .016) * smooth(.13, .10, x) * smooth(-.022, -.034, np.minimum(c.near(P, 'jaw'), c.near(P, 'muzzle')))
    col = mix(col, mix(rgb('#4a1014'), rgb('#c4525a'), (y < lips(X)) * smooth(.075, .05, x)), deep_in)
    dots = np.zeros(len(P))
    for r, (yy, xs) in enumerate(((1.43, (.075, .105, .133)), (1.40, (.065, .098, .130)), (1.372, (.075, .105)))):
        for q in xs:
            dots = np.maximum(dots, smooth(.0065, .0035, np.hypot(x - q, y - yy)))
    col = mix(col, ink, dots * (z > 1.32) * .85)
    col = mix(col, sign, signs(c, P))
    return col * (.94 + .10 * hair + .09 * (lock - .5))[:, None]


def signs(c, P):
    return smooth(.003, -.003, c.marks.at(P))


def marks(c):
    """Red and gold: a drop between the brows, a line at the corner of each eye."""
    k = Ink(c, 8)
    k.face([(0, 1.60, 1.32), (0, 1.565, 1.35), (0, 1.52, 1.39)], .014, .4, True)
    k.face([(.215, 1.535, 1.22), (.265, 1.525, 1.13), (.31, 1.55, 1.02)], .009, .3)
    return k.done()


INK = rgb('#1c1210')


def paint(c, P, N, F):
    return tones(c, P, N, F, rgb('#f48c1e'), rgb('#bf4c0c'), rgb('#fff2dc'), INK, None, rgb('#d8301c'), rgb('#dc7468'))


def paint_last(c, P, N, F):
    """The last stage: Byakko, the white tiger of the west."""
    return tones(c, P, N, F, rgb('#eef1f8'), rgb('#b9c6e2'), rgb('#ffffff'), rgb('#1d2358'), rgb('#4fc9d6'), rgb('#1fa9c4'), rgb('#d57f90'))


def relief(c, P, N, F):
    bare = smooth(.0, .03, c.near(P, 'nose')) * (.45 + .55 * smooth(.02, .09, c.near(P, 'muzzle', 'jaw', 'paw')))
    return ((strands(P, F, .015, .14) - .5) * .005 + (strands(P, F, .045, .28) - .5) * .006) * bare


def clump(c, V, N):
    """Only the ruff and the chest break the outline; the rest is muscle under short fur."""
    F = c.flow(V, N)
    long = smooth(.03, .0, c.near(V, 'cheek', 'ruff')) * smooth(.02, .06, c.near(V, 'muzzle', 'jaw'))
    return (strands(V, F, .05, .26) - .5) * (.004 + .016 * long)


def glow(c, P, N, F):
    return signs(c, P)[:, None] * rgb('#ff7a3a') * .5


def sockets(c):
    """A dark rim fixed over each eye, under the upper lid: when the lid comes down no white shows above it."""
    for part in c.extra:
        if not part['name'].startswith('lidb_'):
            continue
        k = part['name'][-1]
        V, T = sphere((0, 0, 0), 1, 22, 28)
        a = np.arctan2(V[:, 1], V[:, 2])
        high = (a > np.radians(44)) & (a < np.radians(165)) & (np.abs(V[:, 0]) < .97)
        high |= V[:, 0] * (1 if k == 'L' else -1) > .87  # and at the outer corner
        T = T[high[T].all(1)]
        used, T = np.unique(T, return_inverse=True)
        V, T = V[used], T.reshape(-1, 3)
        for key, more in (('V', V * EYE * 1.045 + c.at('eye' + k)), ('N', V), ('color', np.tile(rgb('#1d100c'), (len(V), 1))), ('skin', np.tile(part['skin'][:1], (len(V), 1)))):
            T_from = len(part['V']) if key == 'V' else T_from
            part[key] = np.concatenate([part[key], more])
        part['T'] = np.concatenate([part['T'], T + T_from])


# --- teeth and whiskers -------------------------------------------------------------------------------------------------

def teeth(c):
    """Fangs, hidden in the other jaw while the mouth is shut."""
    for bone, name, x, z, tip in (('head', 'fangs', .050, 1.375, -.062), ('jaw', 'fangs_low', .038, 1.402, .05)):
        parts = []
        for s in (1, -1):
            p = np.array([s * x, float(lips(np.array([[x, 0, z]]))[0]) - np.sign(tip) * .02, z])
            line = curve([p, p + [0, tip * .55, .006], p + [s * .002, tip * 1.2, -.008]], 6)
            parts.append(tube(up(c, line), np.array([.016, .0155, .013, .010, .006, .001]) * c.grown[2], 8))
        c.add(name, *merge(*parts), 'fang', bones=bone)


def whiskers(c):
    parts = []
    for s in (1, -1):
        for x, y, dx, dy, dz in ((.12, 1.43, .30, .055, -.02), (.125, 1.40, .33, -.01, -.03), (.115, 1.372, .29, -.075, -.03)):
            o = up(c, [0, 1.40, 1.30])
            p = c.on_body([o], [up(c, [x, y, 1.40]) - o], -.006)[0]
            q = p + [dx * .55, dy * .9, dz + .02]
            e = p + [dx, dy * 1.1 - .045, dz * 3.5]
            parts.append(tube(curve([p, q, e], 7) * [s, 1, 1], np.linspace(.0042, .0010, 7), 4, False))
    c.add('whiskers', *merge(*parts), 'fang', bones='head')


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'out'
    fast = 'fast' in sys.argv
    c = build()
    c.ink, c.marks = stripes(c), marks(c)
    c.mesh(.016 if fast else .012, 11000 if fast else 17500, clump, keep=jaw_weights(c))
    shut(c)
    detail(c)
    c.bake(paint, relief, 768 if fast else 1024, glow, looks=dict(last=paint_last))
    for s, k in ((1, 'L'), (-1, 'R')):
        tack.eye(c, k, up(c, (s * .130, 1.533, 1.232)), EYE, (s * .36, -.02, .93), 'eye' + k, 'lid' + k, iris='#ff9d0c', low='#ffe07a', slit=False, lid='#33201a', roll=13, droop=48, under=43)
    sockets(c)
    c.skin = np.pad(c.skin, ((0, 0), (0, len(c.bones) - c.skin.shape[1])))
    teeth(c)
    whiskers(c)
    info = tack.saddle(c, .13, -.55, .98, seat_z=-.20, bones=('hips', 'spine', 'chest'), outside=('ruff', 'leg'))
    tack.bells(c, (0, 1.22, .72), (0, .64, .77), ('neck1', 'neck2'), outside=('ruff', 'cheek'))
    tack.banner(c, (0, 1.18, -.66), 'hips')
    print('seat', info)
    c.save(f'{out}/tiger_royal.glb', {
        'body': dict(roughness=.84), 'eye': dict(roughness=.12), 'lid': dict(roughness=.8), 'tack': dict(roughness=.55), 'flag': dict(roughness=.8, double=True),
        'fang': dict(color='#fff6e4', roughness=.35)})

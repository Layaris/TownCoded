"""Nue, the chimera of the night: the face of a monkey, the back of a raccoon dog, the legs of a tiger, a snake for a tail."""
import sys
import numpy as np
from sculpt import *
import tack
import tiger
from tiger import FRONT, HIND, Ink, detail, jaw_weights, shut, up

HEAD = np.array([0, 1.47, 1.02])
# Over the back and forward: the snake watches over the shoulder of who rides.
TAIL = np.array([(0, 1.10, -1.14), (0, .93, -1.50), (0, 1.02, -1.88), (0, 1.36, -2.04), (0, 1.70, -1.90), (0, 1.86, -1.66)])
SNAKE = np.array([0, 1.885, -1.52])
EYE = .071


def lips(P):
    """The mouth is a long straight cut that turns up at its ends."""
    x = np.abs(P[:, 0])
    return 1.332 + .9 * np.maximum(0, x - .04) ** 2 * 3.2


tiger.HEAD, tiger.lips = HEAD, lips  # the tools of the tiger, on this face


class Nue(Creature):
    def shade(self, P, N):
        """The mane moves with the head: it must not leave its shadow painted on the neck."""
        out = super().shade(P, N)
        neck = self.near(P, 'mane', 'head', 'jaw') > .012
        rows, self.rows = self.rows, [r for r, t in zip(self.rows, self.tags) if t not in ('mane', 'jaw')]
        out[neck] = super().shade(P[neck], N[neck])
        self.rows = rows
        return out


def build():
    c = Nue('nue_abyss')
    c.fold = (.30, .44, .50)
    c.bone('root', None, (0, 0, 0))
    c.bone('hips', 'root', (0, 1.04, -.86))
    c.bone('spine', 'hips', (0, 1.04, -.44))
    c.bone('chest', 'spine', (0, 1.02, .10))
    c.bone('neck1', 'chest', (0, 1.13, .54))
    c.bone('neck2', 'neck1', (0, 1.29, .76))
    c.bone('head', 'neck2', (0, 1.45, .92))
    c.bone('jaw', 'head', (0, 1.375, 1.06))
    for s, k in ((1, 'L'), (-1, 'R')):
        m = np.array([s, 1, 1])
        c.bone('ear' + k, 'head', np.array((.26, 1.55, .98)) * m)
        c.bone('ear_tip' + k, 'ear' + k, np.array((.33, 1.60, .96)) * m)
        for names, line, top in ((('fa', 'fb', 'fc', 'fd'), FRONT, 'chest'), (('ha', 'hb', 'hc', 'hd'), HIND, 'hips')):
            for i, n in enumerate(names):
                c.bone(n + k, top if i == 0 else names[i - 1] + k, line[i] * m)
    for i in range(6):
        c.bone(f'tailM{i}', 'hips' if i == 0 else f'tailM{i - 1}', TAIL[i])

    # Trunk: round and furry, higher at the shoulders.
    c.ball((0, .985, -.88), (.300, .290, .33), 'hips', .16, 'body')
    c.chain([(0, .995, -.80), (0, 1.0, -.42), (0, .98, .05), (0, .99, .40)], [.265, .255, .280, .305], ['hips', 'spine', 'chest', 'chest'], .16, 'body')
    c.ball((0, .955, -.36), (.310, .265, .50), 'spine', .14, 'body')
    c.ball((0, .905, .22), (.350, .345, .47), 'chest', .16, 'body', turn=(-6, 0, 0))
    c.ball((0, .92, .58), (.30, .32, .22), 'chest', .14, 'body')
    c.chain([(0, 1.06, .42), (0, 1.22, .69), (0, 1.42, .90)], [.31, .275, .24], ['chest', 'neck1', 'neck2'], .16, 'body')
    c.ball((.135, 1.20, .33), (.09, .21, .16), ('chest', 'faL'), .09, 'body', turn=(28, 0, 16), mirror=True)
    c.ball((.225, 1.0, .43), (.165, .24, .20), 'faL', .08, 'body', turn=(20, 0, 0), mirror=True)
    # Locks along the back, like smoke blown backwards.
    for z, h, b in ((.36, .16, 'chest'), (.16, .13, 'chest'), (-.72, .13, 'hips'), (-.92, .11, 'hips')):
        c.cone((0, 1.22, z), (0, 1.27 + h, z - .20), .085, .008, b, .06, 'crest', squash=((1, 0, 0), .62), flow=(0, .5, -1))

    # The head of a monkey: high round skull, a brow like a shelf, cheeks, a muzzle that comes forward.
    c.ball((0, 1.565, .985), (.250, .240, .255), 'head', .10, 'head')
    c.ball((.115, 1.445, 1.085), (.125, .125, .135), 'head', .08, 'head', mirror=True)
    c.cone((.030, 1.598, 1.195), (.175, 1.612, 1.125), .052, .044, 'head', .035, 'brow', mirror=True)
    c.ball((.092, 1.522, 1.235), (.070, .052, .060), 'head', .03, 'head', op=CUT, turn=(0, 20, 6), mirror=True)
    c.ball((0, 1.400, 1.205), (.150, .092, .155), 'head', .055, 'muzzle')
    c.ball((.060, 1.385, 1.285), (.085, .070, .085), 'head', .04, 'muzzle', mirror=True)
    c.cone((0, 1.312, 1.09), (0, 1.290, 1.260), .125, .088, 'jaw', .04, 'jaw')
    # The nose: a ridge, two nostrils that look forward.
    c.cone((0, 1.545, 1.215), (0, 1.462, 1.325), .032, .036, 'head', .03, 'bridge')
    c.ball((.030, 1.450, 1.345), (.032, .025, .026), 'head', .016, 'nose', hair=0, mirror=True)
    c.ball((.029, 1.444, 1.378), (.0135, .0115, .018), 'head', .006, 'nose', op=CUT, turn=(0, 0, 22), mirror=True)
    # Mouth.
    c.ball((0, 1.332, 1.26), (.075, .0112, .20), 'head', .006, 'slot', op=CUT)
    c.ball((.095, 1.3405, 1.23), (.065, .0112, .19), 'head', .006, 'slot', op=CUT, turn=(0, 0, 15), mirror=True)
    # Ears: bare, round, standing out.
    c.ball((.285, 1.545, .985), (.032, .075, .056), 'earL', .03, 'ear', turn=(0, 32, -8), mirror=True, hair=0)
    c.ball((.305, 1.545, 1.012), (.026, .050, .034), 'earL', .014, 'inner', op=CUT, turn=(0, 32, -8), mirror=True, hair=0)
    # The mane: flames of pale fur all around the face, swept back.
    R = np.random.default_rng(11)
    for row, (n, y, z, r0, long, thick, bend) in enumerate(((13, 1.49, 1.005, .215, .27, .058, -.20), (12, 1.48, .94, .225, .36, .064, -.30), (10, 1.45, .84, .215, .40, .070, -.42))):
        for i in range(n):
            a = 90 - (i + (.5 if row % 2 else 0)) * 172 / (n - 1 + .5) + R.normal(0, 2.5)
            middle = i == 0 and row % 2 == 0
            t = np.pi / 2 if middle else np.radians(a)
            d = np.array([0 if middle else np.cos(t), np.sin(t), 0])
            side = np.array([-d[1], d[0], 0])
            l = long * R.uniform(.80, 1.22) * (1 - .22 * (d[1] < -.6))
            w = R.uniform(.030, .070) * (1 if i % 2 else -1) * (0 if middle else 1)  # each lock curls its own way, like a flame
            o = np.array([0, y, z]) + d * r0 * [1, 1.03, 1]
            p = [o, o + d * l * .40 + side * w + [0, 0, bend * .22], o + d * l * .72 - side * w * .2 + [0, .02, bend * .60], o + d * l * .92 + side * w * .8 + [0, .05, bend]]
            q = curve(p, 7)
            f = np.interp(np.linspace(0, 1, 7), [0, .3, .65, 1], [thick * 1.05, thick * .92, thick * .55, .004])
            bone = ['head'] * 7 if row < 2 else ['head'] * 3 + ['neck2'] * 4
            # Only the root melts into the head: a soft union between the pieces of a lock would swell each joint like a knuckle.
            for j in range(6):
                c.cone(q[j], q[j + 1], f[j], f[j + 1], (bone[j], bone[j + 1]), .030 if j == 0 else .0015, 'mane', mirror=not middle, flow=d * .7 + [0, .1, -.8])
    c.cone((0, 1.275, 1.17), (0, 1.12, 1.10), .070, .010, 'jaw', .045, 'beard')
    c.cone((.055, 1.285, 1.14), (.085, 1.155, 1.05), .058, .010, 'jaw', .045, 'beard', mirror=True)
    c.grow(('head', 'brow', 'bridge', 'muzzle', 'jaw', 'nose', 'slot', 'mane', 'ear', 'inner', 'beard'), [b for b in c.bones if b == 'jaw' or b.startswith('ear')], (0, .94, .96), 1.16)

    # The legs of the tiger.
    c.chain(FRONT, [.20, .165, .112, .105], ['faL', 'fbL', 'fcL', 'fdL'], .07, 'leg', mirror=True)
    c.ball((.285, .52, .345), (.115, .17, .15), 'fbL', .07, 'leg', mirror=True)
    c.cone((.27, .84, .26), (.268, .63, .20), .125, .075, ('faL', 'fbL'), .07, 'leg', mirror=True)
    c.chain(HIND[:2], [.27, .150], ['haL', 'hbL'], .10, 'leg', mirror=True)
    c.ball((.215, .885, -.87), (.175, .265, .28), 'haL', .07, 'leg', turn=(-20, 0, 0), mirror=True)
    c.chain(HIND[1:], [.142, .09, .092], ['hbL', 'hcL', 'hdL'], .09, 'leg', mirror=True)
    c.ball((.27, .50, -.80), (.11, .15, .13), 'hbL', .09, 'leg', turn=(35, 0, 0), mirror=True)
    for (x, z), b in (((.25, .50), 'fdL'), ((.25, -.935), 'hdL')):
        w = 1 if b == 'fdL' else .92
        c.ball((x, .088, z), (.15 * w, .10, .17), b, .05, 'paw', mirror=True, flow=(0, -.2, 1), hair=.4)
        for dx, dz in ((-.105, .075), (-.038, .130), (.038, .130), (.105, .075)):
            c.ball((x + dx * w, .062, z + dz), (.052 * w, .066, .082), b, .016, 'paw', mirror=True, flow=(0, -.2, 1), hair=.4)
    # Fur hanging over the elbows and the haunches: where the dark coat ends.
    for a, b, bone in (((.30, .84, .36), (.335, .60, .20), 'faL'), ((.29, .80, .47), (.325, .58, .40), 'faL'), ((.30, .78, -.78), (.335, .54, -.84), 'haL'), ((.28, .80, -.98), (.31, .57, -1.10), 'haL')):
        c.cone(a, b, .085, .008, bone, .05, 'skirt', mirror=True, squash=((1, 0, 0), .62), flow=(0, -1, -.3))
    c.ball((0, .96, .725), (.18, .21, .11), 'chest', .10, 'ruff', turn=(-14, 0, 0), flow=(0, -1, .1))

    # The snake.
    q = curve(TAIL, 19)
    f = np.interp(np.linspace(0, 5, 19), range(6), [.120, .108, .100, .090, .076, .064])
    for i in range(18):
        b = [f'tailM{min(5, int((i + e) / 3.6 + .01))}' for e in (0, 1)]
        c.cone(q[i], q[i + 1], f[i], f[i + 1], b, .05 if i < 2 else .02, 'tail', hair=0)
    c.ball(SNAKE + [0, .006, -.02], (.105, .066, .115), 'tailM5', .04, 'snake', hair=0)
    c.ball(SNAKE + [0, -.004, .085], (.066, .046, .095), 'tailM5', .03, 'snake', hair=0)
    c.ball(SNAKE + [.066, .038, .030], (.028, .022, .048), 'tailM5', .018, 'snake', hair=0, mirror=True, turn=(0, -18, 0))
    c.ball(SNAKE + [0, -.018, .150], (.120, .0055, .10), 'tailM5', .004, 'bite', op=CUT, hair=0)
    return c


def stripes(c):
    k = Ink(c)
    for t, a0, a1, w in ((.35, -115, 45, .027), (.45, -60, 125, .025), (.55, -125, 60, .026), (.645, -50, 125, .022), (.735, -120, 65, .021), (.82, -70, 110, .017)):
        k.ring(FRONT, t, a0, a1, w, .45, .012)
    for t, a0, a1, w in ((.30, -110, 60, .029), (.40, -110, 60, .029), (.49, -60, 120, .027), (.58, -110, 90, .025), (.665, -90, 100, .022), (.75, -30, 115, .019), (.89, -110, 60, .017)):
        k.ring(HIND, t, a0, a1, w, .5, .012 if t < .6 else -.008)
    return k.done()


def marks(c):
    """Lightning on the coat, and the paint of the face: lit in the dark."""
    k = Ink(c, 8)
    for z in (.14, -.30, -.70):
        k.trunk([z, z - .07, z + .02, z - .09, z - .02], [16, 36, 44, 66, 92], .0105, .35)
        k.trunk([z - .09, z - .15, z - .10], [66, 76, 96], .0075, .3)
    k.side([(.36, 1.10), (.42, .99), (.36, .93), (.43, .80)], .0095, .35)
    k.side([(-.92, 1.02), (-.84, .92), (-.92, .86), (-.83, .72)], .0095, .35)
    f = 1.24
    k.face([(0, 1.80, f), (0, 1.73, f), (0, 1.655, f)], .013, .5, True)
    k.face([(.055, 1.79, f), (.065, 1.72, f), (.055, 1.665, f)], .009, .5)
    k.face([(.150, 1.455, 1.16), (.185, 1.415, 1.10), (.195, 1.36, 1.05)], .0095, .3)
    k.face([(.120, 1.445, 1.20), (.150, 1.400, 1.15), (.155, 1.345, 1.10)], .0085, .3)
    return k.done()


def along(P):
    """Where on the snake: how far down its line, in tiles, and the turn around it (0 above)."""
    q = curve(np.concatenate([TAIL, SNAKE[None] + [0, 0, .12]]), 90)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
    i = np.argmin(((P[:, None] - q[None]) ** 2).sum(-1), axis=1) if len(P) < 4000 else np.concatenate([np.argmin(((p[:, None] - q[None]) ** 2).sum(-1), axis=1) for p in np.array_split(P, len(P) // 4000 + 1)])
    t = unit(np.gradient(q, axis=0))[i]
    d = P - q[i]
    s = s[i] + (d * t).sum(1)
    upward = np.stack([t[:, 0] * 0, t[:, 2], -t[:, 1]], 1)  # outside of the bend: the back of the snake
    return s, np.arctan2(np.abs(d[:, 0]), (d * upward).sum(1))


def tones(c, P, N, F, coat, high, pale, skin, legs, belly, ink, snake, gold, sign):
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    lock, hair = strands(P, F, .04, .26), strands(P, F, .012, .12)
    wob = (lock - .5) * .14
    col = np.tile(coat, (len(P), 1))
    # The coat: lighter where the moon would touch it.
    col = mix(col, high, smooth(.15, .95, N[:, 1] + wob * 2) * .55)
    col = mix(col, high, smooth(.02, .0, c.near(P, 'crest')) * smooth(1.24, 1.42, y + wob * .4))
    col = mix(col, high, smooth(.05, .0, c.near(P, 'ruff') + wob * .3) * .8)
    # Legs of a tiger from the hem of the coat down.
    hem = smooth(.78, .66, y + wob * .9 + .05 * np.sin(z * 21)) * smooth(.02, .0, c.near(P, 'leg', 'paw')) * smooth(.0, .012, c.near(P, 'skirt') + .012 * (y < .62))
    leg = np.tile(legs, (len(P), 1))
    inner = smooth(-.15, -.65, N[:, 0] * np.sign(P[:, 0]) + wob * 1.5)
    leg = mix(leg, belly, inner)
    leg = mix(leg, belly, smooth(.20, .07, y + wob * .4) * .85)
    d = c.ink.at(P) + (lock - .5) * .009 + (hair - .5) * .004
    leg = mix(leg, ink, smooth(.0035, -.0035, d))
    col = mix(col, leg, hem)
    X = c.shrunk(P)
    x, y, z = np.abs(X[:, 0]), X[:, 1], X[:, 2]
    # The mane pales to its tips.
    m = smooth(.02, .0, c.near(P, 'mane', 'beard')) * smooth(.05, .15, P[:, 2])
    far = np.linalg.norm((X - [0, 1.48, 1.0]) * [1, 1, .55], axis=1)
    col = mix(col, mix(np.tile(high, (len(P), 1)), pale, smooth(.24, .42, far + wob * .8)), m)
    # The bare face, a heart between brows and cheeks.
    head = smooth(.03, .01, c.near(P, 'head', 'muzzle', 'jaw', 'brow', 'bridge', 'nose'))
    heart = np.minimum(1.18 - ((x - .070) / .118) ** 2 - ((y - 1.515) / .118) ** 2, 9)
    heart = np.maximum(heart, 1.12 - (x / .172) ** 2 - ((y - 1.385) / .128) ** 2)
    face = head * smooth(-.10, .16, heart + wob * .7) * smooth(1.02, 1.08, z)
    tone = mix(np.tile(skin, (len(P), 1)), skin * .52, np.maximum(smooth(1.25, .7, ((x - .092) / .080) ** 2 + ((y - 1.528) / .062) ** 2), .8 * smooth(.012, .0, c.near(P, 'nose'))))
    tone = mix(tone, rgb('#ffb08a'), smooth(1.4, .5, ((x - .055) / .10) ** 2 + ((y - 1.395) / .052) ** 2) * .42)
    col = mix(col, tone, face)
    # A white line around the face.
    col = mix(col, pale, head * smooth(.34, .10, np.abs(heart + .28 + wob)) * smooth(1.0, 1.06, z) * .9)
    ear = smooth(.012, .003, c.near(P, 'ear')) * smooth(.24, .26, x)
    col = mix(col, skin * .85, ear)
    n = (z > 1.33) * smooth(1.25, .75, ((x - .029) / .0145) ** 2 + ((y - 1.444) / .0125) ** 2)
    col = mix(col, ink, n)
    h = np.abs(y - lips(X))
    inside = smooth(.06, .05, np.minimum(c.near(P, 'jaw'), c.near(P, 'muzzle')))
    mouth = (z > 1.05) * (x < .165) * (y > 1.25) * inside
    col = mix(col, ink, mouth * smooth(.012, .006, h))
    deep = mouth * (h < .018) * smooth(.14, .11, x) * smooth(-.018, -.030, np.minimum(c.near(P, 'jaw'), c.near(P, 'muzzle')))
    col = mix(col, mix(rgb('#3a0a18'), rgb('#c4525a'), (y < lips(X)) * smooth(.075, .05, x)), deep)
    # The snake: diamonds down its back, plates below.
    t = smooth(.035, .012, c.near(P, 'tail', 'snake')) * (P[:, 2] < -1.17)
    if t.any():
        k = np.flatnonzero(t > 0)
        s, a = along(P[k])
        cell = np.abs((s / .165) % 1 - .5) * 2
        dia = cell + a / 1.35
        q = np.tile(snake, (len(k), 1)) * (.86 + .22 * scales(s, a))[:, None]
        q = mix(q, ink, smooth(1.02, .94, dia))
        q = mix(q, gold, smooth(.84, .76, dia) * smooth(.40, .48, dia))
        q = mix(q, belly * (.80 + .2 * smooth(.10, .3, np.abs((s / .045) % 1 - .5) * 2))[:, None], smooth(2.15, 2.45, a))
        v = P[k] - SNAKE
        q = mix(q, rgb('#5a0f1e'), smooth(.009, .004, np.abs(v[:, 1] + .018)) * (v[:, 2] > .03))
        q = mix(q, ink, smooth(.012, .006, np.abs(np.abs(v[:, 0]) - .072 - .25 * (.03 - v[:, 2]))) * smooth(.02, .035, v[:, 1] + .02) * (v[:, 2] < .0) * (v[:, 2] > -.13))
        col[k] = mix(col[k], q, t[k])
    col = mix(col, sign, signs(c, P))
    rough = smooth(.0, .02, c.near(P, 'tail', 'snake'))
    return col * (1 + rough * (-.06 + .10 * hair + .09 * (lock - .5)))[:, None]


def scales(s, a):
    """Rows of overlapping scales, 0 between two of them and 1 on top."""
    u, v = s / .034, a / .26
    v = v + .5 * (np.floor(u) % 2)
    return np.clip(1.25 - np.hypot((u % 1 - .45) * 1.5, (v % 1 - .5) * 1.7), 0, 1)


def signs(c, P):
    return smooth(.003, -.003, c.marks.at(P))


INK = rgb('#171021')


def paint(c, P, N, F):
    return tones(c, P, N, F, rgb('#33285c'), rgb('#6a58a8'), rgb('#d9cdf2'), rgb('#d8412e'), rgb('#ea8a26'), rgb('#fbe6c6'), INK, rgb('#2f9a72'), rgb('#ffd36a'), rgb('#9fd8ff'))


def paint_last(c, P, N, F):
    """The last stage: the storm itself, white mane and white fire on a coat as black as the well."""
    return tones(c, P, N, F, rgb('#12121f'), rgb('#33406e'), rgb('#f6fbff'), rgb('#2f3fb0'), rgb('#dfe6f6'), rgb('#ffffff'), rgb('#141a3c'), rgb('#6a3fc8'), rgb('#7af0ff'), rgb('#7af0ff'))


def relief(c, P, N, F):
    skin = smooth(.0, .03, c.near(P, 'nose')) * (.30 + .70 * smooth(.02, .07, c.near(P, 'muzzle', 'jaw', 'paw', 'brow', 'bridge'))) * smooth(.0, .02, c.near(P, 'ear')) * smooth(.0, .02, c.near(P, 'tail', 'snake'))
    out = ((strands(P, F, .015, .14) - .5) * .006 + (strands(P, F, .045, .28) - .5) * .009) * skin
    k = np.flatnonzero((c.near(P, 'tail', 'snake') < .015) & (P[:, 2] < -1.17))
    if len(k):
        s, a = along(P[k])
        out[k] += (scales(s, a) - .5) * .009
    return out


def clump(c, V, N):
    F = c.flow(V, N)
    long = smooth(.02, .0, c.near(V, 'mane', 'ruff', 'crest', 'skirt', 'beard')) * smooth(.02, .06, c.near(V, 'muzzle', 'jaw')) * smooth(.0, .03, c.near(V, 'snake', 'tail'))
    return (strands(V, F, .05, .26) - .5) * (.005 * smooth(.0, .03, c.near(V, 'snake', 'tail', 'nose', 'ear')) + .010 * long)


def glow(c, P, N, F):
    return signs(c, P)[:, None] * rgb('#6ab8ff') * 1.1


def extras(c):
    """Fangs of the monkey; eyes, fangs and tongue of the snake."""
    for bone, x, z, tip in (('head', .062, 1.300, -.070), ('jaw', .046, 1.315, .056)):
        parts = []
        for s in (1, -1):
            p = np.array([s * x, float(lips(np.array([[x, 0, z]]))[0]) - np.sign(tip) * .02, z])
            parts.append(tube(up(c, curve([p, p + [0, tip * .55, .008], p + [s * .003, tip * 1.2, -.004]], 6)), np.array([.017, .0165, .014, .011, .006, .001]) * c.grown[2], 8))
        c.add('fangs' + bone, *merge(*parts), 'fang', bones=bone)
    eyes, slits, teeth = [], [], []
    for s in (1, -1):
        e = SNAKE + [s * .076, .024, .042]
        eyes.append(sphere(e, .0225, 10, 14))
        slits.append(sphere(e + np.array([s * .0135, .003, .0085]), (.0085, .0170, .0060), 6, 8))
        teeth.append(tube(curve([SNAKE + [s * .026, -.020, .158], SNAKE + [s * .027, -.050, .166], SNAKE + [s * .026, -.074, .152]], 5), np.array([.008, .0075, .006, .004, .0008]), 6))
    c.add('snake_eyes', *merge(*eyes), 'gem', bones='tailM5')
    c.add('snake_slits', *merge(*slits), 'slit', bones='tailM5')
    c.add('snake_fangs', *merge(*teeth), 'fang', bones='tailM5')
    a = SNAKE + [0, -.020, .15]
    fork = [tube(curve([a, a + [0, -.004, .07], a + [0, .002, .115]], 6), np.full(6, .0065), 6)] + [tube(curve([a + [0, .001, .112], a + [s * .012, .010, .145], a + [s * .030, .008, .170]], 5), np.linspace(.0058, .001, 5), 5) for s in (1, -1)]
    c.add('tongue', *merge(*fork), 'tongue', bones='tailM5')


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'out'
    fast = 'fast' in sys.argv
    c = build()
    c.ink, c.marks = stripes(c), marks(c)
    c.mesh(.016 if fast else .012, 12000 if fast else 19000, clump, keep=jaw_weights(c))
    shut(c)
    detail(c)
    c.bake(paint, relief, 768 if fast else 1024, glow, looks=dict(last=paint_last))
    for s, k in ((1, 'L'), (-1, 'R')):
        tack.eye(c, k, up(c, (s * .092, 1.522, 1.168)), EYE, (s * .20, -.02, .97), 'eye' + k, 'lid' + k, iris='#ffd21c', low='#fff3a0', slit=False, lid='#6a1a1a', roll=10, droop=46, under=42)
    c.skin = np.pad(c.skin, ((0, 0), (0, len(c.bones) - c.skin.shape[1])))
    extras(c)
    info = tack.saddle(c, .13, -.55, .98, seat_z=-.20, bones=('hips', 'spine', 'chest'), outside=('ruff', 'leg', 'crest', 'skirt'))
    tack.bells(c, (0, 1.22, .72), (0, .64, .77), ('neck1', 'neck2'), outside=('ruff', 'mane', 'beard'))
    tack.banner(c, (0, 1.18, -.66), 'hips')
    print('seat', info)
    c.save(f'{out}/nue_abyss.glb', {
        'body': dict(roughness=.82), 'eye': dict(roughness=.12), 'lid': dict(roughness=.7), 'tack': dict(roughness=.55), 'flag': dict(roughness=.8, double=True),
        'fang': dict(color='#fff6e4', roughness=.35), 'gem': dict(color='#ffcf2a', roughness=.08), 'slit': dict(color='#120a16', roughness=.2), 'tongue': dict(color='#e0203c', roughness=.3)})

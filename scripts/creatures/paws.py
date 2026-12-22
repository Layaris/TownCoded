"""
Pets and familiars on four paws: cats, foxes, shiba, deer. One body with measures to change, then each has its own paint.

    python scripts/creatures/paws.py out/ [name ...] [fast]        then        node scripts/creatures/pack.mjs out/*.glb
"""
import sys

from beast import *

H = np.array([0, 1.03, .36])  # middle of the head


def tail_shape(c, name, line, fat, bones=('tail', 'tip', 'end'), locks=10, seed=0., n=11, tag='tail', k=.05):
    """A bushy tail along a line, with locks that leave it."""
    q = curve(line, n)
    f = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(fat)), fat)
    at = lambda i: bones[min(len(bones) - 1, int(i / n * len(bones)))]
    for i in range(n - 1):
        c.cone(q[i], q[i + 1], f[i], f[i + 1], (at(i), at(i + 1)), k, tag)
    if tag == 'tail' and f[-1] < f.max() * .5:  # the end closes to a point, like a brush
        d = unit(q[-1] - q[-3])
        c.cone(q[-3], q[-1] + d * f.max() * .95, f[-3] * .97, .008, bones[-1], k, tag)
    for i in range(locks):
        j = 2 + int((n - 4) * i / max(1, locks))
        a = seed + i * 2.4
        d = unit(q[j + 1] - q[j])
        side = unit(np.cross(d, [1, .2, 0]))
        w = np.cos(a) * side + np.sin(a) * np.cross(side, d)
        s = q[j] + w * f[j] * .66
        c.cone(s, s + d * f[j] * 1.5 + w * f[j] * .5, f[j] * .44, .005, at(j), .045, tag)
    return q


def tail_bones(line, n=''):
    q = curve(line, 7)
    return {f'tail{n}': q[0], f'tip{n}': q[2], f'end{n}': q[4]}


def quadruped(name, ears, tail, size=.47, muzzle=(.90, .74, .135, .10), cheeks=2, ruff=True, more=(), leg=1.0, slim=1.0, skull=(.43, .375, .385), fluff=1.0, neck=0.):
    """muzzle: height, front, width, depth. ears: function that adds them. tail: (line, radii, locks)."""
    global H
    c = Beast(name, 'paws', size)
    up = (leg - 1) * .5
    L = lambda x, y, z: (x, y + up, z)
    head = np.array([0, 1.03 + up + neck, .36 + neck * .25])
    c.head, c.up = head, up
    line = np.array(tail[0], float) + [0, up, 0]
    c.skeleton(root=(0, 0, 0), body=L(0, .52, .16), head=(0, .80 + up + neck * .35, .22), eyes=head, earL=head + ears.at,
               frontL=L(.145, .46, .17), frontLb=(.15, .25 + up * .5, .175), backL=L(.155, .48, -.34), backLb=(.165, .25 + up * .5, -.43), **tail_bones(line), **{k: v for i, (m, *_) in enumerate(more) for k, v in tail_bones(np.array(m, float) + [0, up, 0], i + 2).items()})
    s = slim
    c.chain([L(0, .56, -.38), L(0, .565, -.10), L(0, .575, .15)], [.225 * s, .225 * s, .245 * s], ['body'], .12, 'body')
    c.ball(L(0, .50, .20), (.20 * s, .21 * s, .19), 'body', .12, 'body')
    c.ball(L(0, .565, -.45), (.20 * s, .20 * s, .17), 'body', .12, 'body')
    c.cone(L(0, .64, .16), head - [0, .16, .08], .205 * s, .20, ('body', 'head'), .12, 'body')
    # Head: wide skull, soft cheeks, small muzzle.
    c.ball(head + [0, .02, 0], skull, 'head', .10, 'head')
    c.ball(head + [.20, -.12, .10], (.205, .185, .20), 'head', .12, 'head', mirror=True)
    my, mz, mw, md = muzzle
    my += up + neck
    mz += neck * .25
    c.cone((0, my + .035, head[2] + .14), (0, my, mz), mw * 1.25, mw * .80, 'head', .10, 'muzzle', squash=((0, 1, 0), .84), hair=.5)
    c.ball((.055, my - .012, mz + .015), (mw * .62, mw * .52, .085), 'head', .035, 'muzzle', mirror=True, hair=.4)
    c.cone((0, my - .075, head[2] + .14), (0, my - .075, mz - .03), .09, .058, 'head', .04, 'jaw', hair=.3)
    # The line of the mouth: down from the nose, then a smile on each side.
    ny, nz = my + .055, mz + .085
    c.nose = np.array([0, ny, nz])
    c.mouth = [(0, ny - .03, nz + .02), (.004, ny - .082, nz + .008), (.045, ny - .104, nz - .015), (.108, ny - .066, nz - .065)]
    for a, b in zip(c.mouth, c.mouth[1:]):
        c.cone(a, b, .009, .009, 'head', .012, op=CUT, mirror=True)
    # Cheeks: locks that point out and down.
    for i, (a, b, r) in enumerate((((.26, -.10, .02), (.53, -.17, -.10), .12), ((.24, -.20, .03), (.45, -.34, -.05), .11), ((.17, -.27, .04), (.28, -.45, .02), .10))[:cheeks]):
        c.cone(head + a, head + np.array(a) + (np.array(b) - a) * fluff, r, .006, 'head', .07, 'cheek', mirror=True)
    ears(c, head)
    if ruff:
        for row, (y, z, n, long, r) in enumerate(((.80, .36, 3, .20, .085), (.68, .34, 4, .24, .085), (.55, .30, 3, .20, .075))):
            for i in range(n):
                x = (i - (n - 1) / 2) * .115
                c.cone((x, y + up, z - abs(x) * .5), (x * 1.3, y + up - long * fluff, z + .07 - abs(x) * .6), r, .006, 'body', .055, 'ruff')
    # Legs with a real elbow and hock.
    fy = lambda y: y + up * min(1, y / .46)
    c.chain([(.135, fy(.47), .16), (.15, fy(.26), .165), (.152, .10, .185)], [.128 * s, .088, .078], ['frontL', 'frontLb', 'frontLb'], .06, 'leg', mirror=True)
    c.ball((.154, .066, .225), (.098, .068, .125), 'frontLb', .03, 'paw', mirror=True, flow=(0, -.2, 1), hair=.4)
    c.ball((.145, fy(.46), -.33), (.125 * s, .195, .185), 'backL', .08, 'leg', turn=(12, 0, 0), mirror=True)
    c.chain([(.16, fy(.36), -.30), (.168, fy(.24), -.44), (.168, .10, -.41)], [.115 * s, .078, .072], ['backL', 'backLb', 'backLb'], .05, 'leg', mirror=True)
    c.ball((.170, .066, -.355), (.096, .068, .13), 'backLb', .03, 'paw', mirror=True, flow=(0, -.2, 1), hair=.4)
    for z, b in ((.225, 'frontLb'), (-.355, 'backLb')):
        for dx in (-.032, .032):
            c.cone((.16 + dx, .055, z + .135), (.16 + dx, .125, z + .055), .008, .006, b, .014, op=CUT, mirror=True)
    c.cone((.15, fy(.40), .10), (.165, fy(.25), .02), .06, .006, 'frontL', .04, 'leg', mirror=True)
    c.cone((.155, fy(.36), -.42), (.165, fy(.20), -.56), .075, .006, 'backL', .05, 'leg', mirror=True)
    c.tail = tail_shape(c, name, line, tail[1], locks=tail[2])
    c.tails = [c.tail]
    for i, (m, fat, locks) in enumerate(more):
        c.tails.append(tail_shape(c, name, np.array(m, float) + [0, up, 0], fat, tuple(f'{b}{i + 2}' for b in ('tail', 'tip', 'end')), locks, i + 1.))
    return c


def nose(c, color, w=.052):
    c.blob(c.nose + [0, -.004, .0], (w, w * .70, w * .72), rgb(color), 'head', 10, 14, rough=.3)
    c.blob(c.nose + [w * .3, w * .34, w * .38], (w * .22, w * .13, w * .16), rgb('#ffffff') * .85, 'head', 5, 7, rough=.2)


class Pointed:
    """Ears of cats, foxes and dogs."""

    def __init__(self, base=.27, tip=(.40, .66), r=.155, back=0., thick=.40, lean=.35):
        self.base, self.tip, self.r, self.back, self.thick, self.lean = base, tip, r, back, thick, lean
        self.at = np.array([base * .9, .27, -.03])

    def __call__(self, c, head):
        a, b = head + [self.base * .92, .20, -.03], head + [self.tip[0], self.tip[1], -.05 - self.back]
        sq = ((self.lean, 0, 1), self.thick)
        c.cone(a, b, self.r, .014, 'earL', .05, 'ear', squash=sq, mirror=True)
        i0, i1 = a + (b - a) * .18 + [0, 0, self.r * self.thick * .82], a + (b - a) * .86 + [0, 0, self.r * self.thick * .42]
        c.cone(i0, i1, self.r * .66, .010, 'earL', .02, 'inner', op=CUT, squash=((self.lean, 0, 1), self.thick * 1.25), mirror=True)
        c.inner = (a, b)
        for i in (-1, 0, 1):
            s = a + [-.03 + .035 * i - .02, .0, .055]
            c.cone(s, s + (b - a) * (.42 - .08 * abs(i)) + [.02 * i - .02, 0, .035], .030, .004, 'earL', .02, 'tuft', mirror=True)


def face(k, col, light, c, low=-.02, wide=.16):
    """Muzzle, chin and lower cheeks in the light colour."""
    h = c.head
    d = k.y + k.wob * .5 - (h[1] + low) - .25 * np.clip(k.z - h[2] - .28, 0, .3)
    head = k.on('head', 'muzzle', 'jaw', 'cheek', soft=.05)
    under = smooth(.04, -.05, d + .28 * np.clip(wide - k.x, 0, 1) * (k.z < h[2] + .34))
    return mix(col, light, head * under * smooth(h[2] - .12, h[2] + .06, k.z))


def lips(k, col, c, color='#3a2024'):
    return mix(col, rgb(color), np.maximum(*[stroke(k.P, c.mouth[:3], .0085, .006), stroke(k.P, c.mouth[1:], .010, .006)]))


def blush(k, col, c, color='#ff8f86', much=.45):
    h = c.head
    d = ((k.x - .30) / .085) ** 2 + ((k.y - h[1] + .125) / .05) ** 2
    return mix(col, col * rgb(color) + .03, np.exp(-d) * much * (k.z > h[2]))


# --- neko: an orange tabby --------------------------------------------------------------------------------------------

CAT_TAIL = ([(0, .62, -.50), (0, .66, -.72), (.03, .86, -.90), (.05, 1.13, -.93), (.02, 1.33, -.80), (-.03, 1.36, -.66)], [.075, .08, .085, .09, .09, .07], 4)


def tabby(c, P, N, F):
    k = Coat(c, P, N, F)
    h = c.head
    col = np.tile(rgb('#f0913c'), (len(P), 1))
    col = mix(col, rgb('#d8702a'), smooth(.3, 1, N[:, 1]) * .5)
    cream = rgb('#fff1da')
    dark = rgb('#b4501c')
    # Stripes: bands across the back and the tail, an M on the brow, two lines on the cheeks.
    body = k.on('body', soft=.05) * (1 - k.on('head', 'cheek', soft=.05))
    band = np.sin((k.z + k.x * .35 + k.wob * .5) * 30)
    col = mix(col, dark, body * smooth(.1, .75, band) * smooth(-.35, .25, N[:, 1] + k.wob) * .85)
    leg = k.on('leg', 'paw', soft=.03)
    col = mix(col, dark, leg * smooth(.35, .85, np.sin((k.y + k.wob * .35) * 42)) * smooth(.14, .2, k.y) * .75)
    tail = k.on('tail')
    along = np.linalg.norm(P[:, None] - c.tail[None], axis=2).argmin(1) / (len(c.tail) - 1)
    near = c.tail[np.linalg.norm(P[:, None] - c.tail[None], axis=2).argmin(1)]
    d = np.gradient(c.tail, axis=0)
    u = along * (len(c.tail) - 1) + ((P - near) * unit(d)[(along * (len(c.tail) - 1) + .5).astype(int)]).sum(1) / np.linalg.norm(d, axis=1).mean()
    col = mix(col, dark, tail * smooth(-.1, .6, np.sin(u * 2.9 + k.wob * 5)) * .85)
    brow = k.on('head', soft=.05) * (k.z > h[2] - .15)
    for pts, r in (([(.0, h[1] + .20, 0), (.0, h[1] + .30, 0), (.0, h[1] + .40, 0)], .020), ([(.055, h[1] + .185, 0), (.075, h[1] + .28, 0), (.068, h[1] + .38, 0)], .017),
                   ([(.125, h[1] + .22, 0), (.135, h[1] + .285, 0), (.125, h[1] + .36, 0)], .014)):
        flat = P * [1, 1, 0]
        col = mix(col, dark, stroke(flat + k.wob[:, None] * [.12, .1, 0], pts, r, .010) * brow * .9)
    for dy, s in ((-.055, 0), (-.125, -.05)):
        side = np.stack([k.z * 0, k.y, k.z], 1)
        col = mix(col, dark, stroke(side + k.wob[:, None] * .1, [(0, h[1] + dy, h[2] + .22), (0, h[1] + dy - .015, h[2] + .10), (0, h[1] + dy + .01, h[2] - .04)], .019, .010) * k.on('head', 'cheek') * (k.x > .27) * .85)
    col = face(k, col, cream, c, -.075, .15)
    belly = smooth(-.25, -.7, N[:, 1] + k.wob * 2) * body
    col = mix(col, cream, np.maximum(belly, k.on('ruff', soft=.03) * smooth(.3, .1, k.x)))
    col = mix(col, cream, leg * smooth(.17, .11, k.y + k.wob * .5))
    col = mix(col, rgb('#ef9d92'), k.on('inner', soft=.02, rough=.05) * (N[:, 2] > .1) * smooth(-.01, .01, k.near('tuft')))
    col = mix(col, cream, k.on('tuft', soft=.015))
    col = lips(k, blush(k, col, c), c)
    return k.grain(col)


def neko():
    c = quadruped('neko', Pointed(.27, (.39, .60), .165), CAT_TAIL, muzzle=(.895, .70, .125, .1), cheeks=2, fluff=.75, slim=.95)
    c.dress(tabby, fur_relief(), clump=fur_clump(.018))
    h = c.head
    c.eye((.47, .02, .88), .114, .130, '#7fc04a', '#f0913c', slit=.55, roll=8)
    nose(c, '#e2787c', .044)
    c.whiskers((.105, h[1] - .150, h[2] + .375))
    c.collar((0, .745, .235), (0, 1, .42), 'body', '#c8323c')
    c.save(OUT)


# --- foxes ------------------------------------------------------------------------------------------------------------

FOX_TAIL = ([(0, .60, -.48), (0, .60, -.74), (0, .78, -1.02), (0, 1.12, -1.14), (0, 1.42, -1.02), (0, 1.60, -.80)], [.08, .13, .20, .215, .16, .02], 12)


def along_tail(c, P, q=None):
    """0 at the root of the tail, 1 at its end."""
    q = c.tail if q is None else q
    fine = curve(q, 60)
    return np.linalg.norm(P[:, None] - fine[None], axis=2).argmin(1) / 59


def tail_part(c, P):
    """The same for any of its tails: the nearest one."""
    best, far = np.zeros(len(P)), np.full(len(P), 9.)
    for q in c.tails:
        fine = curve(q, 60)
        d = np.linalg.norm(P[:, None] - fine[None], axis=2)
        i, m = d.argmin(1), d.min(1)
        best = np.where(m < far, i / 59, best)
        far = np.minimum(m, far)
    return best


def foxy(coat, deep, cream, sock, tip, marks=None, ear=None, edge=.62, sock_at=.30, own=False, shine=False, warm=False):
    def tones(c, P, N, F, k):
        h = c.head
        col = np.tile(rgb(coat), (len(P), 1))
        mine = np.ones(len(P))
        col = mix(col, rgb(deep), smooth(.35, 1, N[:, 1] + k.wob) * .55 * (1 - k.on('tail')))
        light = lambda col, m, color=cream: mix(col, rgb(color), m)
        body = k.on('body', soft=.05)
        parts = []
        belly = smooth(-.2, -.65, N[:, 1] + k.wob * 2) * body * (k.y < h[1] - .2)
        parts.append((belly, cream))
        parts.append((k.on('ruff', soft=.045) * smooth(.36, .16, k.x + k.wob * .4), cream))
        parts.append((k.on('tuft', soft=.015), cream))
        t = tail_part(c, P)
        parts.append((k.on('tail', soft=.05) * smooth(edge - .05, edge + .05, t + k.wob * 1.3), tip))
        legs = k.on('leg', 'paw', soft=.04)
        parts.append((legs * smooth(sock_at + .05, sock_at - .05, k.y + k.wob * 1.3), sock))
        backs = k.on('ear', soft=.02) * smooth(h[1] + .40, h[1] + .52, k.y + k.wob * .6)
        parts.append((backs * (1 - k.on('inner', soft=.02, rough=0)), ear or sock))
        # Cream mask: cheeks and muzzle, with a flame of the coat down to the nose.
        face_ = face(k, np.zeros((len(P), 3)), np.ones(3), c, -.045, .10)[:, 0]
        parts.append((face_, cream))
        for m, color in parts:
            col = light(col, m, color)
            mine = mine * (1 - np.clip(m, 0, 1))
        inside = k.on('inner', soft=.02, rough=.05) * (N[:, 2] > .05) * smooth(-.005, .012, k.near('tuft'))
        col = mix(col, rgb('#eba594'), inside)
        mine = mine * (1 - inside)
        # Two little dots for brows.
        dots = k.spot(h + [.125, .185, .335], (.040, .026, .2), .2, .5) * (k.z > h[2])
        col, mine = mix(col, rgb(cream), dots), mine * (1 - dots)
        s = fox_signs(c, k) if marks else np.zeros(len(P))
        if marks:
            col, mine = mix(col, rgb(marks), s), mine * (1 - s)
        col = lips(k, blush(k, col, c, much=.35), c)
        return k.grain(col), mine, s

    def paint(c, P, N, F):
        c.memo_tones = tones(c, P, N, F, Coat(c, P, N, F))
        return c.memo_tones[0]

    def special(c, P, N, F):
        _, mine, s = c.memo_tones
        if warm:  # gold tails keep a little light of their own
            s = np.maximum(s, .45 * (1 - mine) * k_tail(c, P))
        return mine if own else mine * 0, s * (1 if shine else 0)
    return paint, special


def k_tail(c, P):
    return smooth(.03, .0, c.near(P, 'tail')) * smooth(.6, .85, tail_part(c, P))


def fox_signs(c, k):
    """A flame on the brow, a stroke at the outer corner of each eye, one on the cheek."""
    h = c.head
    flat = k.P * [1, 1, 0]
    front = (k.z > h[2] + .05) * k.on('head', soft=.05)
    s = stroke(flat, [(0, h[1] + .15, 0), (.012, h[1] + .22, 0), (0, h[1] + .31, 0)], .026)
    s = np.maximum(s, stroke(flat, [(.045, h[1] + .185, 0), (.075, h[1] + .25, 0), (.060, h[1] + .31, 0)], .013))
    side = np.stack([k.z * 0, k.y, k.z], 1)
    edge = (k.x > .30) * k.on('head', 'cheek', soft=.05)
    a = np.maximum(stroke(side, [(0, h[1] - .015, h[2] + .20), (0, h[1] + .02, h[2] + .10), (0, h[1] + .09, h[2] + .0)], .017),
                   stroke(side, [(0, h[1] - .075, h[2] + .19), (0, h[1] - .07, h[2] + .08), (0, h[1] - .03, h[2] - .02)], .014))
    return np.maximum(s * front, a * edge)


def leaf_charm(c, at, bone='body', color='#4f9a4e'):
    c.leaf(at + [0, .0, .02], at + [.05, -.17, .05], .055, (0, .15, 1), rgb(color), bone, edge='#9ad27a', rough=.5)
    c.blob(at + [0, -.005, .015], .026, GOLD, bone, 6, 8, rough=.3, metal=.7)


def jewel(c, at, color, bone='body', r=.05, glow=.5):
    """A curved bead, a magatama."""
    a = np.linspace(.2, 4.6, 9)
    p = np.stack([np.cos(a) * r * .62, -np.sin(a) * r * .8 - r * .9, a * 0 + .012], 1) + at
    c.pipe(p, [r * .62, r * .60, r * .5, r * .36, r * .10], rgb(color), bone, 9, 10, rough=.18, glow=glow)
    c.blob(at + [0, -.004, .01], .022, GOLD, bone, 6, 8, rough=.3, metal=.7)


def fox(name, paint, eye, lid='#f08a3b', pet=False, tail=FOX_TAIL, more=(), charm=None, cord='#2f7d6b', fluff=1.0, slit=.35, whisk='#fff8ee', roll=12):
    c = quadruped(name, Pointed(.255, (.395, .74), .165, thick=.42), tail, muzzle=(.905, .80, .115, .1), cheeks=3, more=more, fluff=fluff)
    c.dress(paint[0], fur_relief(), paint[1], clump=fur_clump(.022))
    h = c.head
    c.eye((.46, .02, .88), .098, .112, eye, lid, slit=slit, roll=roll)
    nose(c, '#2a1a1e', .042)
    at = c.collar((0, .745, .235), (0, 1, .42), 'body', cord, bell=charm is None)
    if charm:
        charm(c, at + [0, -.02, .02])
    c.save(OUT)


def kitsune():
    fox('kitsune', foxy('#ee7d2f', '#c4511c', '#fff0da', '#3c2321', '#fff4e4', marks='#d2202c'), '#f0a72c', cord='#1f6f63')


def snow_fox():
    fox('ltd_snow_fox', foxy('#eef2fa', '#c6d3ec', '#ffffff', '#c3d2ee', '#ffffff', marks='#6fb4f2', ear='#a9c0ea', edge=.7, sock_at=.16, shine=True), '#5fb6f0',
        cord='#3b63b8', charm=lambda c, a: jewel(c, a, '#9fdcff'), fluff=1.25, slit=.0)


def fox_claude():
    fox('fox', foxy('#fffaf4', '#d8a48e', '#fff3e0', '#43292a', '#fff6ea', own=True), '#e39a2a', charm=leaf_charm, slit=.2)


def fan(spread, drop):
    """The tails at the sides of the middle one."""
    line = np.array(FOX_TAIL[0], float)
    t = np.linspace(0, 1, len(line)) ** 1.1
    out = []
    for s in (1, -1):
        p = line.copy()
        p[:, 0] += s * t * spread
        p[:, 1] -= t * drop
        out.append((p.tolist(), [.07, .115, .18, .195, .145, .02], 9))
    return out


def fox_legend():
    fox('fox-legend', foxy('#fffaf4', '#e0a48a', '#fff6e6', '#5a2f2a', '#ffc84a', marks='#ffc03c', own=True, shine=True, edge=.66, warm=True), '#ffb428', more=fan(.62, .30),
        charm=lambda c, a: jewel(c, a, '#ff6a4a', r=.058), cord='#b8232f', slit=.5, roll=15, fluff=1.15)


# --- cats of the stories ----------------------------------------------------------------------------------------------

def spirit_cat(patch, patch2, marks=None, tips=None):
    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        h = c.head
        col = np.tile(rgb('#fffdf8'), (len(P), 1))
        mine = np.ones(len(P))
        # A calico as light as rice paper: one spot over an ear, one on the back, one on the tail.
        n = noise(P + 3.1, 5.2) - .5
        def blot(at, r):
            return smooth(1.12, .92, np.sqrt((((P - at) / r) ** 2).sum(1)) + n * .75 + k.wob)
        a = np.maximum(blot(h + [.30, .26, .02], (.26, .30, .30)), blot(np.array([.12, .74, -.22]), (.22, .22, .22)))
        b = np.maximum(blot(h + [-.32, .30, -.08], (.22, .28, .26)), blot(np.array([-.14, .70, -.05]), (.18, .2, .15)))
        t = tail_part(c, P) * k.on('tail', soft=.05)
        a = np.maximum(a, k.on('tail', soft=.05) * smooth(.2, .28, t + k.wob) * smooth(.52, .44, t + k.wob))
        if tips:
            end = k.on('tail', soft=.05) * smooth(.66, .80, t + k.wob)
            col = mix(col, rgb(tips), end)
            mine = mine * (1 - end)
        else:
            b = np.maximum(b, k.on('tail', soft=.05) * smooth(.74, .82, t + k.wob))
        for m, color in ((a, patch), (b, patch2)):
            col, mine = mix(col, rgb(color), m), mine * (1 - m)
        inside = k.on('inner', soft=.02, rough=.05) * (N[:, 2] > .05) * smooth(-.005, .012, k.near('tuft'))
        col, mine = mix(col, rgb('#f0a09c'), inside), mine * (1 - inside)
        s = fox_signs(c, k) if marks else np.zeros(len(P))
        col, mine = mix(col, rgb(marks or '#ffffff'), s), mine * (1 - s)
        shine = s if not tips else np.maximum(s, k.on('tail', soft=.05) * smooth(.74, .95, t) * .8)
        c.memo_tones = mine, shine
        return k.grain(lips(k, blush(k, col, c), c))
    return paint, lambda c, P, N, F: c.memo_tones


FORK = ([(0, .62, -.50), (0, .66, -.70), (.05, .84, -.88), (.16, 1.08, -.95), (.27, 1.30, -.88), (.30, 1.46, -.72)], [.07, .075, .08, .085, .075, .03], 5)
FORK2 = ([(0, .62, -.50), (0, .66, -.70), (-.05, .82, -.90), (-.18, 1.02, -1.0), (-.32, 1.20, -.95), (-.40, 1.36, -.80)], [.07, .075, .08, .085, .075, .03], 5)


def cat():
    c = quadruped('cat', Pointed(.27, (.39, .60), .165), CAT_TAIL, muzzle=(.895, .70, .125, .1), cheeks=2, fluff=.9, slim=.95)
    p, s = spirit_cat('#f0a45c', '#5a4a52')
    c.dress(p, fur_relief(), s, clump=fur_clump(.018))
    c.eye((.47, .02, .88), .112, .128, '#4fb3a6', '#fffdf8', slit=.5, roll=8)
    nose(c, '#e2787c', .044)
    c.whiskers((.105, c.head[1] - .150, c.head[2] + .375), color='#8a7f88')
    c.collar((0, .745, .235), (0, 1, .42), 'body', '#3f8f86')
    c.save(OUT)


def flame(c, at, r, bone, color='#a06bff', hot='#efe2ff'):
    """A ghost light over the tip of a tail."""
    n, m = 9, 10
    t = np.linspace(0, 1, n)
    prof = np.array([0, .62, .92, 1, .86, .62, .38, .17, 0])
    a = np.linspace(0, 2 * np.pi, m + 1)[:-1]
    rows = [at + np.stack([np.cos(a) * r * prof[i] + np.sin(t[i] * 5) * r * .22 * t[i], np.full(m, t[i] * r * 3.0 - r * .6), np.sin(a) * r * prof[i]], 1) for i in range(n)]
    V, T = grid(np.array(rows), True)
    T = facing(V, T, lambda q: (q - at) * [1, .2, 1])
    c.plain(V, T, mix(np.tile(rgb(hot), (len(V), 1)), rgb(color), smooth(.1, .8, np.repeat(t, m))), bone, rough=.9, glow=1.)


def nekomata():
    c = quadruped('cat-legend', Pointed(.27, (.40, .64), .165), FORK, muzzle=(.895, .70, .125, .1), cheeks=3, fluff=1.1, slim=.95, more=(FORK2,))
    p, s = spirit_cat('#c98be0', '#4a3560', marks='#9a5cf0', tips='#a878ff')
    c.dress(p, fur_relief(), s, clump=fur_clump(.020))
    c.eye((.47, .02, .88), .112, .128, '#b26bff', '#fffdf8', slit=.75, roll=14)
    nose(c, '#e2787c', .044)
    c.whiskers((.105, c.head[1] - .150, c.head[2] + .375), color='#8a7f88')
    at = c.collar((0, .745, .235), (0, 1, .42), 'body', '#5a2f8a', bell=False)
    jewel(c, at + [0, -.02, .02], '#c79bff', r=.055)
    flame(c, c.tails[0][-1] + [.02, .10, .03], .075, 'end')
    flame(c, c.tails[1][-1] + [-.02, .10, .03], .075, 'end2')
    c.save(OUT)


# --- shiba ------------------------------------------------------------------------------------------------------------

CURL = ([(0, .66, -.46), (0, .80, -.62), (0, 1.00, -.68), (.02, 1.14, -.56), (.06, 1.10, -.38), (.10, .96, -.36), (.12, .92, -.46)], [.09, .125, .15, .155, .14, .10, .03], 9)


def shiba_paint(c, P, N, F):
    k = Coat(c, P, N, F)
    h = c.head
    col = np.tile(rgb('#e8913f'), (len(P), 1))
    cream = rgb('#fff3e0')
    col = mix(col, rgb('#b9591f'), smooth(.3, 1, N[:, 1] + k.wob) * .5 * (1 - k.on('tail')))
    body = k.on('body', soft=.05)
    col = mix(col, cream, smooth(-.05, -.5, N[:, 1] + k.wob * 2) * body * (k.y < h[1] - .2))
    col = mix(col, cream, k.on('ruff', soft=.06) * smooth(.40, .22, k.x + k.wob * .4))
    legs = k.on('leg', 'paw', soft=.04)
    col = mix(col, cream, legs * smooth(.30, .16, k.y + k.wob * 1.3))
    q = c.tail
    mid = np.array([.06, .98, -.50])
    inner = smooth(.02, -.06, np.linalg.norm((P - mid)[:, 1:], axis=1) - .20 + k.wob * .3)
    col = mix(col, cream, k.on('tail', soft=.05) * np.maximum(inner, smooth(.85, .95, tail_part(c, P))))
    col = face(k, col, cream, c, -.01, .085)
    col = mix(col, cream, k.spot(h + [.150, .200, .33], (.068, .040, .25), .25, .6) * (k.z > h[2]))
    inside = k.on('inner', soft=.02, rough=.05) * (N[:, 2] > .05) * smooth(-.005, .012, k.near('tuft'))
    col = mix(mix(col, cream, k.on('tuft', soft=.015)), rgb('#e9a08c'), inside)
    return k.grain(lips(k, blush(k, col, c, much=.55), c))


def kerchief(c, center, normal, color, trim, bone='body'):
    """A triangle of cloth over the chest, laid on the fur, with a white print."""
    rows, cols = 9, 13
    at = np.array(center, float)
    O, D = [], []
    for i in range(rows):
        v = i / (rows - 1)
        for j in range(cols):
            u = (j / (cols - 1) * 2 - 1)
            a = u * 1.45 * (1 - v * .985)
            O.append(at + [0, -.03 - v * .33, .0])
            D.append([np.sin(a), 0, np.cos(a)])
    p = c.on_body(np.array(O), np.array(D), .026, .8, ('cheek', 'head', 'muzzle', 'jaw')).reshape(rows, cols, 3)
    for _ in range(4):
        q = p.copy()
        q[1:-1] = .5 * p[1:-1] + .25 * (p[2:] + p[:-2])
        q[:, 1:-1] = .5 * q[:, 1:-1] + .25 * (q[:, 2:] + q[:, :-2])
        p = q
    # Folds that fall from the knot.
    V, T = grid(p)
    u, v = np.tile(np.linspace(-1, 1, cols), rows), np.repeat(np.linspace(0, 1, rows), cols)
    V[:, 2] += .012 * np.sin(u * 9) * (1 - v)
    T = facing(V, T, lambda m: m - at)
    e = np.maximum(smooth(.80, .90, np.abs(u)), smooth(.80, .90, v))
    dot = np.zeros(len(V))
    col = mix(mix(np.tile(rgb(color), (len(V), 1)), rgb(trim), e), np.ones(3), dot)
    c.plain(V, T, col, bone, rough=.85)
    c.plain(V - unit(V - at) * .006, T[:, ::-1], col * .7, bone, rough=.85)
    return p


def shiba():
    c = quadruped('shiba', Pointed(.27, (.375, .56), .150, thick=.5), CURL, muzzle=(.895, .77, .135, .1), cheeks=3, fluff=.8, slim=1.06)
    c.dress(shiba_paint, fur_relief(), clump=fur_clump(.018))
    c.eye((.44, .02, .88), .090, .098, '#5a3420', '#fff3e0', roll=6)
    nose(c, '#2a1a1e', .050)
    kerchief(c, (0, .75, .16), (0, 1, .4), '#1f7a5c', '#f3e6c4')
    c.collar((0, .745, .235), (0, 1, .42), 'body', '#1f7a5c', radius=.036, bell=False)
    c.save(OUT)


# --- deer -------------------------------------------------------------------------------------------------------------

class Leafy(Pointed):
    """Ears of a deer: leaves that point sideways."""

    def __init__(self):
        super().__init__()
        self.at = np.array([.28, .20, -.06])

    def __call__(self, c, head):
        a, b = head + [.27, .19, -.06], head + [.68, .36, -.12]
        mid = (a + b) / 2 + [0, .02, 0]
        sq = ((.15, -.35, 1), .42)
        c.cone(a, mid, .065, .125, 'earL', .05, 'ear', squash=sq, mirror=True)
        c.cone(mid, b, .125, .012, 'earL', .03, 'ear', squash=sq, mirror=True)
        c.cone(a + [.05, 0, .055], mid + [.0, 0, .062], .03, .085, 'earL', .02, 'inner', op=CUT, squash=sq, mirror=True)
        c.cone(mid + [0, 0, .062], b + [-.06, -.02, .03], .085, .01, 'earL', .02, 'inner', op=CUT, squash=sq, mirror=True)
        for i in (-1, 0, 1):
            s = a + [.03, .02 * i, .05]
            c.cone(s, s + [.17, .06 + .03 * i, .04], .028, .004, 'earL', .02, 'tuft', mirror=True)


STUB = ([(0, .66, -.50), (0, .74, -.60), (0, .83, -.66), (0, .88, -.70)], [.075, .10, .085, .02], 5)


def deer_paint(legend):
    def paint(c, P, N, F):
        k = Coat(c, P, N, F)
        h = c.head
        col = np.tile(rgb('#fffaf4'), (len(P), 1))
        mine = np.ones(len(P))
        col = mix(col, rgb('#c79c86'), smooth(.45, 1, N[:, 1] + k.wob) * .6)
        cream = rgb('#fff2de')
        body = k.on('body', soft=.05)
        def lay(m, color):
            nonlocal col, mine
            col, mine = mix(col, rgb(color) if isinstance(color, str) else color, m), mine * (1 - np.clip(m, 0, 1))
        lay(smooth(-.15, -.6, N[:, 1] + k.wob * 2) * body * (k.y < h[1] - .3), cream)
        lay(smooth(.12, .03, k.x + k.wob * .5) * smooth(.1, .5, N[:, 2]) * k.on('body', 'ruff', soft=.05) * (k.y < h[1] - .2), cream)
        # Fawn spots in rows along the back.
        s = np.zeros(len(P))
        for i, z in enumerate(np.linspace(-.52, .14, 6)):
            for j, (x, y) in enumerate(((.06, .755), (.135, .715), (.185, .63))):
                s = np.maximum(s, k.spot(np.array([x, y + c.up, z + (.055 if j % 2 else 0)]), .030 - j * .003, .25, .7))
        s = s * (1 - k.on('leg', 'tail', soft=.02))
        lay(s, '#fff7e6' if not legend else '#ffe08a')
        lay(k.on('tail', soft=.03) * smooth(0, -.4, N[:, 1] + k.wob), cream)
        lay(face(k, np.zeros((len(P), 3)), np.ones(3), c, -.10, .13)[:, 0], cream)
        lay(k.spot(h + [.215, .02, .30], (.155, .165, .3), .18, .8) * (k.z > h[2]) * .55, cream)
        legs = k.on('leg', 'paw', soft=.03)
        lay(legs * smooth(.13, .10, k.y + k.wob * .3), '#3d2a2b')
        lay(k.on('tuft', soft=.015), cream)
        lay(k.on('inner', soft=.02, rough=.05) * (N[:, 2] > -.2) * smooth(-.005, .012, k.near('tuft')), '#ecab98')
        m = np.zeros(len(P))
        if legend:
            m = fox_signs(c, k) * (k.x < .2)
            lay(m, '#ffc53d')
        c.memo_tones = mine, np.maximum(m, s * .8) if legend else m
        return k.grain(lips(k, blush(k, col, c), c))
    return paint, lambda c, P, N, F: c.memo_tones


def antlers(c, big, color, tip, metal=0., glow=0.):
    h = c.head
    b = h + [.135, .33, -.04]
    k = 1.0 if big else .72
    main = np.array([(0, -.03, 0), (.04, .10, -.02), (.14, .22, -.06), (.24, .36, -.05), (.25, .54, .02)]) * k + b
    twigs = [np.array([(.05, .11, -.02), (.05, .17, .07), (.03, .25, .13)]) * k + b, np.array([(.15, .235, -.06), (.27, .29, -.05), (.34, .38, .0)]) * k + b]
    if big:
        twigs += [np.array([(.235, .35, -.05), (.17, .45, -.09), (.15, .56, -.10)]) * k + b, np.array([(.245, .42, -.02), (.33, .49, -.01), (.37, .58, .03)]) * k + b]
    for i, line in enumerate((main, *twigs)):
        n = 12 if i == 0 else 7
        r = np.linspace(.040, .010, n) if i == 0 else np.linspace(.026, .007, n)
        t = np.repeat(np.linspace(0, 1, n), 8)
        q = curve(line, n)
        V, T = tube(q, r * (1 + .10 * np.sin(np.arange(n) * 2.1)), 8, False)
        T = facing(V, T, lambda m: m - q[np.argmin(np.linalg.norm(m[:, None] - q[None], axis=2), 1)])
        c.plain(V, T, mix(np.tile(rgb(color), (len(V), 1)), rgb(tip), t), 'head', rough=.32 if metal else .7, metal=metal, glow=glow * np.linspace(.3, 1, n).repeat(8), mirror=True)
    return b, k


def blossom(c, at, r, up, bone, color='#ffc2d6', heart='#ffd76a'):
    up = unit(up)
    a = unit(np.cross(up, [.3, .2, 1]))
    b = np.cross(up, a)
    for i in range(5):
        t = i * 2 * np.pi / 5
        d = a * np.cos(t) + b * np.sin(t)
        c.leaf(at + d * r * .12, at + d * r + up * r * .25, r * .42, up, rgb(color), bone, n=5, edge='#fff0f5', thick=.006, rough=.6, shape=lambda t: np.sin(np.pi * np.clip(t * .8 + .12, 0, 1)) ** .7)
    c.blob(at + up * r * .12, r * .20, rgb(heart), bone, 5, 7, rough=.4)


def deer(legend=False):
    c = quadruped('deer-legend' if legend else 'deer', Leafy(), STUB, size=.44, muzzle=(.90, .80, .115, .1), cheeks=1, fluff=.6, leg=1.55, slim=.86, neck=.10, skull=(.375, .345, .37))
    p, s = deer_paint(legend)
    c.dress(p, fur_relief(.004, .009), s, clump=fur_clump(.010))
    h = c.head
    c.eye((.52, .02, .85), .100, .118, '#6b3f22' if not legend else '#c98a1e', '#fff2de', roll=5)
    nose(c, '#2a1a1e', .046)
    b, k = antlers(c, legend, '#8a6a50' if not legend else '#d99a2c', '#d9c3a0' if not legend else '#ffe9a0', *((.85, .35) if legend else (0., 0.)))
    neck = np.array([0, .80 + c.up + .02, .25])
    at = c.collar(neck, (0, 1, .5), 'body', '#3f8f5a' if not legend else '#b8232f', bell=not legend)
    if legend:
        jewel(c, at + [0, -.02, .02], '#8fe0b0', r=.055)
        for s_ in (1, -1):
            m = np.array([s_, 1, 1])
            blossom(c, b * m + np.array([.155, .245, -.03]) * m, .085, (s_ * .4, .5, 1), 'head')
            blossom(c, b * m + np.array([.245, .37, -.0]) * m, .065, (s_ * .8, .4, .7), 'head')
            blossom(c, b * m + np.array([.03, .06, .03]) * m, .07, (s_ * .2, .4, 1), 'head')
    c.save(OUT)


ALL = dict(neko=neko, kitsune=kitsune, snow_fox=snow_fox, fox=fox_claude, fox_legend=fox_legend, cat=cat, cat_legend=nekomata, shiba=shiba, deer=deer, deer_legend=lambda: deer(True))
if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != 'fast']
    OUT = args[0]
    for n in args[1:] or ALL:
        ALL[n]()

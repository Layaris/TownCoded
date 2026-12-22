"""What every mount wears: saddle cloth, seat, girth, collar with bells, reins, clan banner. Fitted on the body it is given."""
import numpy as np
from sculpt import grid, tube, curve, sphere, merge, unit, mix, rgb, smooth

# The game repaints these per saddle: the red channel says which paint, the others shade it.
# 0 cloth, 1 trim, 2 leather, 3 gold, 4 cord, 5 lining
PAINTS = ['#b8202c', '#f0b040', '#8a4526', '#ffb52e', '#e2402f', '#6e1420']


def paint(n, i, shade=1.0):
    return np.clip(np.tile(rgb(PAINTS[i]), (n, 1)) * shade, 0, 1)


def flat(P, closed=False, thick=.012):
    """A sheet with a little thickness, so its hem catches the light."""
    V, T = grid(P, closed)
    return V, T


def strap(c, origins, axis_u, axis_v, a0, a1, width, n=28, lift=.012, along=(0, 0, 1), puff=.008, outside=None):
    """A band around the body: rays from `origins` (one point) turning from angle a0 to a1 in the plane u, v."""
    o, u, v, w = (np.asarray(x, float) for x in (origins, axis_u, axis_v, along))
    a = np.radians(np.linspace(a0, a1, n))
    D = np.cos(a)[:, None] * u + np.sin(a)[:, None] * v
    rows = []
    for s, up in ((-1, 0), (-.8, 1), (0, 1.25), (.8, 1), (1, 0)):
        rows.append(c.on_body(np.tile(o + w * width * .5 * s, (n, 1)), D, lift * (.2 if up == 0 else 1) + puff * up, outside=outside))
    P = np.array(rows)
    V, T = grid(P)
    # Outwards, whichever way it was turned.
    N = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if ((V[T].mean(1) - o) * N).sum() < 0:
        T = T[:, ::-1]
    return V, T


def saddle(c, front, back, axis_y, drop=112, tassels=True, seat=.2, seat_z=None, bones=None, outside=None, material='tack', width=1.0):
    """
    A cloth over the back from z = back to z = front, hanging `drop` degrees each side, with a trim, tassels, a padded seat
    and a girth. axis_y: height of the middle of the body there.
    """
    V, T, C = [], [], []
    n = 0

    def put(vt, color):
        nonlocal n
        v, t = vt
        V.append(v); T.append(np.asarray(t) + n)
        C.append(color if len(np.shape(color)) == 2 else paint(len(v), color))
        n += len(v)

    rows, cols = 11, 33
    a = np.radians(np.linspace(-drop, drop, cols))
    z = np.linspace(back, front, rows)
    def sheet(zs, angles, lift):
        O = np.stack(np.broadcast_arrays(np.zeros(1), np.full(1, axis_y), zs[:, None]), -1)
        O = np.broadcast_to(O, (len(zs), len(angles), 3)).reshape(-1, 3)
        D = np.broadcast_to(np.stack([np.sin(angles), np.cos(angles), np.zeros_like(angles)], -1), (len(zs), len(angles), 3)).reshape(-1, 3)
        return c.on_body(O, D, lift, outside=outside).reshape(len(zs), len(angles), 3)
    P = sheet(z, a, .02)
    put(_out(grid(P), axis_y), 0)
    # Hem: under edge so the cloth has a body.
    edge = np.concatenate([P[0], P[1:, -1], P[-1, ::-1][1:], P[1:-1, 0][::-1]])
    inner = sheet(z, a, -.03)
    inner = np.concatenate([inner[0], inner[1:, -1], inner[-1, ::-1][1:], inner[1:-1, 0][::-1]])
    put(grid(np.array([edge, inner]), True), 5)
    put(grid(np.array([inner, edge]), True), 5)
    # Trim, a finger inside the border, and a second thin line.
    for inset, w, lift, col in ((.09, .06, .034, 1), (.2, .018, .031, 1)):
        zi = (back + inset, front - inset)
        ai = np.radians(drop) - inset * 1.9
        band = w
        for z0 in (zi[0], zi[1] - band):
            put(_out(grid(sheet(np.linspace(z0, z0 + band, 3), np.linspace(-ai, ai, 33), lift)), axis_y), col)
        for s in (-1, 1):
            put(_out(grid(sheet(np.linspace(*zi, 9), np.linspace(s * ai - band * .9, s * ai + band * .9, 3), lift)), axis_y), col)
    # Tassels along the lower hem.
    if tassels:
        for side in (0, -1):
            for i in np.linspace(1, rows - 2, 5).astype(int):
                p = P[i, side]
                q = p + [0, -.03, 0]
                put(sphere(q, .028, 5, 7), 3)
                put(tube([q + [0, -.01, 0], q + [0, -.05, 0], q + [0, -.15, 0]], [.016, .03, .036], 6), 4)
    # The seat: a padded cushion that rises at both ends, on the top of the back.
    sz = (front + back) / 2 if seat_z is None else seat_z
    u = np.linspace(-1, 1, 17)
    v = np.linspace(0, 2 * np.pi, 21)[:-1]
    top = sheet(sz + u * seat * 1.35, np.zeros(1), 0)[:, 0]
    rings = []
    for i, s in enumerate(u):
        e = np.sqrt(max(0, 1 - s ** 4))
        rise = .05 + .12 * abs(s) ** 2.2 * (1.25 if s < 0 else .85)
        cx = np.cos(v) * seat * width * .92 * e
        cy = np.sin(v) * (.055 * e + .004)
        rings.append(np.stack([cx, top[i, 1] + rise + cy - .35 * np.abs(cx) ** 1.7, np.full_like(cx, top[i, 2])], -1))
    put(_out(grid(np.array(rings), True), None), 2)
    for k in (0, -1):
        i = 1 if k == 0 else len(u) - 2
        rim = rings[i][:, :] * [1.05, 1, 1]
        arc = rim[np.argsort(v)][:11]
        put(tube(curve(arc + [0, .012, 0], 20), .024, 8), 3)
    # The pommel.
    p = np.array([0, top[-1, 1] + .2, top[-1, 2] + .01])
    put(tube([p - [0, .1, .01], p], [.03, .024], 10), 3)
    put(sphere(p + [0, .03, 0], .05, 10, 14), 3)
    # Girth under the belly.
    for gz in (front - .17, back + .2):
        v_, t_ = strap(c, (0, axis_y, gz), (0, -1, 0), (1, 0, 0), -180 + drop, 180 - drop, .06, 26, .014, outside=outside)
        put((v_, t_), 2)
    V, T, C = np.concatenate(V), np.concatenate(T), np.concatenate(C)
    c.add('saddle', V, T, material, skin=_only(c, V, bones), color=C)
    c.seat = [0, float(top[len(u) // 2, 1] + .07), float(sz)]
    return dict(seat=c.seat)


def _out(vt, axis_y):
    V, T = vt
    N = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    m = V[T].mean(1)
    c = V.mean(0) if axis_y is None else np.array([0, axis_y, 0])
    d = m - c
    if axis_y is not None:
        d[:, 2] = 0
    return (V, T[:, ::-1]) if (d * N).sum() < 0 else (V, T)


def _only(c, P, bones):
    s = c.weights_at(P)
    if bones:
        keep = np.array([b in bones for b in c.bones])
        s = s * keep + keep * 1e-6
        s /= s.sum(1, keepdims=True)
    return s


def bells(c, center, normal_up, bones, n=5, spread=70, radius=.05, width=.055, outside=None):
    """A cord around the neck with round bells in front. center: the middle of the neck; normal_up: along the neck."""
    o, w = np.asarray(center, float), unit(normal_up)
    x = np.array([1.0, 0, 0])
    f = unit(np.cross(x, w))
    if f[2] < 0:
        f = -f
    parts, colors = [], []
    v, t = strap(c, o, f, x, -180, 180, width, 40, .016, w, .012, outside)
    parts.append((v, t)); colors.append(paint(len(v), 4))
    for a in np.radians(np.linspace(-spread, spread, n)):
        d = np.cos(a) * f + np.sin(a) * x
        p = c.on_body([o], [d], .03 + radius * .75, outside=outside)[0] - w * (radius * .9)
        r = radius * (1.35 if n % 2 and abs(a) < .01 else 1)
        v, t = sphere(p, r, 9, 12)
        parts.append((v, t))
        dark = np.abs((v - p) @ w + r * .25) < r * .16
        colors.append(np.where(dark[:, None], rgb('#7a5310'), paint(len(v), 3)))
        parts.append(tube([p + w * r * .8, p + w * r * 1.5], .014, 6)); colors.append(paint(len(parts[-1][0]), 3))
    V, T = merge(*parts)
    c.add('bells', V, T, 'tack', skin=_only(c, V, bones), color=np.concatenate(colors))


def banner(c, at, bone, tall=1.15, wide=.42, long=.62):
    """The clan's banner on a pole behind the seat: the game paints the clan's colour and crest on the mesh `flag`."""
    p = np.asarray(at, float)
    top = p + [0, tall, 0]
    pole = tube([p, top], .018, 8)
    bar = tube([top - [0, .04, 0], top + [wide * 1.06, -.04, 0]], .013, 8)
    knob = sphere(top + [0, .02, 0], .036, 9, 12)
    V, T = merge(pole, bar, knob)
    c.add('banner', V, T, 'tack', bones=bone, color=np.concatenate([paint(len(pole[0]), 2), paint(len(bar[0]), 2), paint(len(knob[0]), 3)]))
    u, v = np.meshgrid(np.linspace(0, 1, 7), np.linspace(0, 1, 11))
    P = np.stack([top[0] + .02 + u * wide, top[1] - .06 - v * long, top[2] + np.zeros_like(u)], -1)
    V, T = grid(P)
    c.add('flag', V, T, 'flag', bones=bone, uv=np.stack([u, v], -1).reshape(-1, 2))


def eye(c, side, center, radius, look, bone, lid_bone, iris='#ffa41c', low='#ffd76a', slit=True, lid='#ffffff', lash='#2a1512', white='#fff4e2', roll=0, parent='head', droop=42, under=22):
    """
    An eyeball with iris, pupil and lights, that turns, and two lids. look: where it points at rest; roll: degrees the outer
    corner goes up; droop / under: how much of the eye the lids cover at rest (degrees). The game closes the upper lid by
    turning its bone around the eye.
    """
    c.bone(bone, parent, center)
    c.bone(lid_bone, parent, center)
    for e in c.extra:  # bones added later: the weights of what is there grow with zeros
        e['skin'] = np.pad(e['skin'], ((0, 0), (0, len(c.bones) - e['skin'].shape[1])))
    n = unit(look)
    r = unit(np.cross([0, 1, 0], n))
    u = np.cross(n, r)
    t = np.radians(roll) * (1 if look[0] > 0 else -1)
    r, u = r * np.cos(t) + u * np.sin(t), u * np.cos(t) - r * np.sin(t)
    M = np.stack([r, u, n], 1)
    rows, cols = 26, 32
    a = np.linspace(0, np.pi * .62, rows)
    b = np.linspace(0, 2 * np.pi, cols + 1)[:-1]
    p = np.stack([np.sin(a)[:, None] * np.cos(b), np.sin(a)[:, None] * np.sin(b), np.cos(a)[:, None] * np.ones_like(b)], -1)
    V, T = grid(p, True)
    c.images['eye'] = iris_picture(iris, low, lash, white, slit)
    ink = rgb(lash)
    c.add(f'eye_{side}', V @ M.T * radius + center, T, 'eye', bones=bone, uv=np.stack([V[:, 0], -V[:, 1]], 1) * .5 + .5)

    def shell(top, bottom, thick, color, where):
        # A strip of a slightly larger ball, from one height to another, tapering at the corners of the eye.
        s = np.linspace(-1, 1, 19)
        rows = []
        for k, h in ((0, 1.05), (0, thick), (.5, thick), (.86, thick), (1, thick * 1.03), (1, 1.0)):
            ends = np.sqrt(np.maximum(0, 1 - s ** 2))
            e = np.radians(bottom + (top - bottom) * (1 - k))
            lat = e * np.ones_like(s)
            lon = s * np.pi / 2
            q = np.stack([np.sin(lon), np.cos(lon) * np.sin(lat), np.cos(lon) * np.cos(lat)], -1) * h
            rows.append(q)
        V, T = grid(np.array(rows))
        N = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        if (V[T].mean(1) * N).sum() < 0:
            T = T[:, ::-1]
        dark = np.repeat(np.array([0, 0, 0, .0, 1, 1]), 19)
        return V @ M.T * radius + center, T, mix(np.tile(rgb(color), (len(V), 1)), ink, dark)
    V, T, C = shell(150, 90 - droop - 12, 1.10, lid, 'upper')
    c.add(f'lid_{side}', V, T, 'lid', bones=lid_bone, color=C)
    V, T, C = shell(-130, -90 + under + 22, 1.08, lid, 'lower')
    c.add(f'lidb_{side}', V, T, 'lid', bones=parent, color=C)


def iris_picture(iris, low, lash, white, slit, size=192):
    """The eye seen from the front. The same picture for both: the big light is up on the same side, as from one sun."""
    n = size * 3
    y, x = np.mgrid[0:n, 0:n]
    x, y = (x + .5) / n * 2 - 1, 1 - (y + .5) / n * 2
    r = np.hypot(x, y)
    ink = rgb(lash)
    soft = lambda d, w=.012: smooth(w, -w, d)
    im = np.tile(rgb(white), (n, n, 1))
    im = im * (1 - .28 * smooth(.35, .8, y))[..., None]  # the lid's shadow
    R = .80
    rays = .5 + .5 * np.sin(np.arctan2(y, x) * 23 + 2 * np.sin(np.arctan2(y, x) * 5))
    col = mix(rgb(iris) * .62, rgb(iris), smooth(.55, -.05, y))
    col = mix(col, rgb(low), smooth(.0, -.62, y) * smooth(.2, .7, r) * .9) * (.94 + .1 * rays * smooth(.3, .7, r))[..., None]
    im = mix(im, col, soft(r - R))
    im = mix(im, ink, soft(np.abs(r - R + .035) - .04))
    hole = np.sqrt((x / (.27 if slit else .43)) ** 2 + (y / (.55 if slit else .43)) ** 2) - 1
    im = mix(im, ink * .45, smooth(.05, -.05, hole))
    for hx, hy, hr, k in ((.27, .33, .20, 1), (-.26, -.34, .10, .85), (-.05, .5, .06, .8)):
        im = mix(im, np.ones(3), soft(np.hypot(x - hx, y - hy) - hr) * k)
    return im.reshape(size, 3, size, 3, 3).mean((1, 3))

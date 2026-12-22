"""The plinths of the forged decorations: gold for the shiny ones, night crystal for the mythic ones. The game gilds the decoration and sets it on top."""
from bits import *


def petals(m, r, y, count, length, width, colour, low, turn=0, tilt=20, material='gold'):
    """A crown of lotus petals that open outwards."""
    for i in range(count):
        a = (i + turn) * TAU / count
        def leafy(u, v):
            w = width * np.sin(PI * np.clip(v * .86 + .14, 0, 1)) ** .8 * (u - .5) * 2
            return w, length * v, .30 * width * (1 - (u - .5) ** 2 * 4) + .22 * length * v ** 2
        s = sheet(leafy, 6, 6, .006)
        m.put(s, lambda P, N: mix(np.broadcast_to(tone(low), P.shape), np.broadcast_to(tone(colour), P.shape), smooth(0, length * .9, P[:, 1])), material, at=(np.sin(a) * r, y, np.cos(a) * r), turn=(tilt, np.degrees(a), 0), crease=70)


def shiny(name):
    m = Model(name)
    m.put(lathe([[.262, 0], [.270, .006], [.270, .018], [.262, .024], [0, .024]], 8, flat=True), '#8d2430', 'lacquer', crease=30)
    m.put(lathe([[.240, .022], [.252, .028], [.250, .036], [.225, .040], [0, .040]], 40, flat=True), fade('#ffdf86', '#d99a2e', 1, .02, .04), 'gold', crease=50)
    petals(m, .205, .030, 16, .056, .040, '#ffe59a', '#c9852a', 0, 42); petals(m, .200, .034, 16, .050, .036, '#fff1bf', '#dba23c', .5, 26)
    m.put(lathe([[.200, .036], [.212, .066], [.222, .074], [.218, .080], [0, .080]], 40, flat=True), fade('#ffe08a', '#c98a2c', 1, .03, .08), 'gold', crease=50)
    m.put(ring(.200, .005, 48, 6), '#a02a35', 'lacquer', at=(0, .081, 0), crease=180)
    for i in range(8):
        a = (i + .5) * TAU / 8
        m.put(ball((.011, .009, .006), 1), '#ff6b5c', 'glaze', at=(np.sin(a) * .252, .014, np.cos(a) * .252), turn=(0, np.degrees(a), 0), crease=180, glow='#5a1414')
    return m


def mythic(name):
    m = Model(name)
    m.put(lathe([[.262, 0], [.274, .010], [.262, .026], [0, .026]], 8, flat=True), fade('#4b2a8f', '#1f1450', 1, 0, .03), 'glaze', crease=30)
    m.put(ring(.266, .0055, 8, 6), '#ffd872', 'gold', at=(0, .027, 0), crease=40)
    petals(m, .205, .032, 12, .062, .048, '#a884ff', '#3b2286', 0, 44, 'glaze'); petals(m, .200, .036, 12, .054, .042, '#d8c0ff', '#5b38b0', .5, 27, 'glaze')
    m.put(lathe([[.200, .030], [.214, .068], [.226, .078], [.218, .086], [0, .086]], 40, flat=True), fade('#6d48c8', '#2a1a68', 1, .03, .08), 'glaze', crease=50)
    m.put(ring(.221, .006, 48, 6), '#ffe08a', 'gold', at=(0, .083, 0), crease=180); m.put(ring(.150, .003, 40, 5), '#ffe08a', 'gold', at=(0, .087, 0), crease=180)
    # Shards of night crystal at the corners, with the light inside.
    for i in range(4):
        a = (i + .5) * TAU / 4
        for q, (h, r, off) in enumerate(((.115, .021, 0), (.070, .015, .13), (.050, .012, -.14))):
            b = a + off
            m.put(lathe([[r * .8, 0], [r, h * .55], [0, h]], 6, flat=True), fade('#e9dcff', '#6a3fd0', 1, 0, h), 'glaze', at=(np.sin(b) * .243, .020, np.cos(b) * .243), turn=(16, np.degrees(b), 0), crease=20, glow='#4a2a9a', ao=.4)
    for i in range(10):
        a = i * TAU / 10 + .2
        o = np.array([[np.sin(k * TAU / 8) * (.012 if k % 2 == 0 else .004), np.cos(k * TAU / 8) * (.012 if k % 2 == 0 else .004)] for k in range(8)])
        m.put(plate(o, .003), '#fff0b8', 'gold', at=(np.sin(a) * .185, .0885, np.cos(a) * .185), turn=(-90, i * 40, 0), crease=30, glow='#7a5a1c', ao=0)
    return m


MODELS = {'decorazioni/forged_shiny': shiny, 'decorazioni/forged_mythic': mythic}

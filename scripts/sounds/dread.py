"""Voices of the monsters of the dungeons to come: one call when they arrive, and for the lords the breath they leave with. Run by make.py.

They have a pack of their own, which nobody downloads as long as no open dungeon holds them.
"""
def creak(d, lo, hi, folds=17):
    """Old wood that bends: many small steps of a rough edge, each ringing in the trunk."""
    x = np.zeros(int(d * SR) + SR // 2)
    at = 0.0
    while at < d - .05:
        k = at / d
        f = lo * (hi / lo) ** k * d_rng(.96, 1.04)
        one = wood(f, .12, .5) * (.35 + .65 * np.sin(np.pi * k))
        i = int(at * SR)
        x[i:i + len(one)] += one
        at += (1 / folds) * d_rng(.45, 1.5) * (1.3 - .7 * np.sin(np.pi * k))
    return x[:int(d * SR)]
def d_rng(a, b): return d.rng.uniform(a, b)
def rattle(many, gap, lo, hi, d_=.09):
    """Dry bones, teeth, dice: small hard things one against the other."""
    out, at = [], 0.0
    for i in range(many):
        out.append((wood(d_rng(lo, hi), d_, d_rng(.8, 1.6)), at, d_rng(.4, 1)))
        at += gap * d_rng(.5, 1.5)
    return mix(*out)
def drops(k): return shift(raw('a_bubbles', [.3, 1.2][k], 1.3), [.8, .66][k])
def splash(k, d_=.8): return raw(['a_splash2', 'a_splash3'][k], .03, d_) * env(d_, .004, d_ / 3)
def stones(n, gap, k=.5): return mix(*[(shift(cut('footstep-stone', i), k), i * gap, d_rng(.6, 1)) for i in range(n)])
def flap(k): return mix(*[(shift(f('foley-fabric-slide'), [1.1, .9, 1.25][i]), i * .13 + .02 * k, .9 - .2 * i) for i in range(3)], (shift(raw('a_wings', [.2, 4.05][k], .5), 1.3), .05, .4))

# The deep: everything is heard through water.
@sound('dread/jelly', -23, 2)
def _(k):
    # A lantern under the sea: it hums, it tinkles, it bubbles.
    hum = osc(glide([(0, 330), (.4, 494), (1, 294)], 1)) * env(1, .2, .3)
    return hall(mix((hum, 0, .28), (choir([392, 330][k], 1, (420, 900, 2300), .5), 0, .25), (drops(k), .05, .5), (sparkle(.8, [1175, 1397, 1760, 2349], 12, .5, [1, -1][k]), .1, .4)), 1.6, .34)
@sound('dread/drowned', -20, 2)
def _(k):
    # A voice that still tries to call, with the lungs full.
    v = growl(choir([147, 131][k], 1.1, (380, 760, 2100), .25), 19, .85)
    return hall(mix((v, 0, .7), (growl(animal('whale', 5.75, 1.2, 80, .8, k=1.25), 23, .6), .05, .6), (drops(k), .1, .8), (shift(f('props-drip'), [.8, 1][k]), .75, .35), (band(noise(.9), 300, 1500) * env(.9, .3, .25), .1, .18)), 1.6, .3)
@sound('dread/shark', -17, 2)
def _(k):
    # The chest of a lion in the mouth of a fish: a wave, the growl, the jaws.
    v = drive(animal('lion3', [14.2, 18.55][k], 1, 60, .9, k=[.66, .6][k]), 1.7)
    snap = mix((wood(300, .12, 1.6), 0, 1), (cut('impact-hits', 6), 0, .5), (wood(240, .12, 1.4), .015, .8))
    return hall(mix((splash(k), 0, .5), (v, .08, 1), (sub(80, 38, .7), .05, .4), (snap, .86, .8)), 1.1, .16)
@sound('dread/shell', -20, 2)
def _(k):
    # The shell is the horn of the mountain monks, blown from the inside.
    n = shift(raw(['b_hn-as2', 'b_hn-c4'][k], 0, [1.2, 1.6][k]), [1.12, .56][k])[:int(1.05 * SR)]
    horn = n * np.interp(np.linspace(0, 1, len(n)), [0, .12, .75, 1], [0, 1, .8, 0])
    return hall(mix((drive(horn / (np.max(np.abs(horn)) + 1e-9), 1.4), 0, .55), (band(noise(1), 250, 900) * env(1, .15, .3), 0, .18), (rattle(6, .06, 700, 1300, .06), .72, .4), (drops(k), .2, .35)), 1.7, .32)

# The valley of bones: dry things that move by themselves.
@sound('dread/bones', -21, 2)
def _(k):
    # It puts itself together, one bone after the other, then the breath through the ribs.
    return hall(mix((rattle(11, .05, 520, 1250), 0, .9), (rattle(3, .16, 300, 420, .16), .5, .8), (gust(.8, [(0, 700), (.5, 1500), (1, 500)], 2.4, .4), .3, .35), (growl(choir([196, 175][k], .7, (600, 1100, 2400), .3), 27, .9), .4, .3)), 1.1, .22)
@sound('dread/weasel', -21, 2)
def _(k):
    # So fast that the blades are heard before the voice.
    v = mix((animal('gecker', [.4, 1.1][k], .45, 300, k=[1.15, 1.3][k]), 0, 1), (animal('fox3', 19.05, .42, 420, k=1.5), .16, .5))
    return hall(mix((gust(.55, [(0, 900), (.4, 6200), (1, 1500)], 1.8, .35), 0, .7), (v, .12, .8), (cut('sword-clash', [2, 6][k]), .1, .28), (shift(cut('sword-clash', [6, 2][k]), 1.3), .22, .2)), .9, .15)
@sound('dread/cloth', -22, 2)
def _(k):
    # Damp cotton in the wind, and somebody who whispers inside.
    hush = band(noise(1), 1800, 7000) * env(1, .3, .22) * (1 + .6 * np.sin(2 * np.pi * 7 * d.secs(1)))
    return hall(mix((flap(k), 0, 1), (hush, .1, .16), (choir([622, 554][k], .9, (800, 1500, 3000), .4, 4), .1, .28), (gust(.9, [(0, 400), (.5, 1800), (1, 500)], 1.2, .4), 0, .4)), 1.3, .28)
@sound('dread/tree', -18, 2)
def _(k):
    # A trunk that turns to look, and the crows' tree has a throat.
    v = growl(shift(animal('lion2', 5.0, 1.0, 50, .9), .5), 12, .8)
    return hall(mix((creak(1.3, [120, 145][k], [230, 95][k]), 0, .9), (v, .1, .55), (crackle(1.1, 60, 1500, 7000, .1), .1, .25), (cut('footstep-grass', k), .9, .3), (sub(64, 34, 1), .1, .35)), 1.4, .2)

# The peak: fire, stone, thunder and prayers.
@sound('dread/wheel', -18, 2)
def _(k):
    # An ox cart that burns: the axle, the fire, the face in the middle that laughs.
    fire = flame(1.2, 180, 3400, 15) * np.interp(np.linspace(0, 1, int(1.2 * SR)), [0, .15, .6, 1], [0, 1, .7, 0])
    laugh = mix(*[(shift(animal('lion3', 26.0, .3, 90, 1), .95 - .05 * i), .3 + i * .17, .9 - .12 * i) for i in range(4)])
    return hall(mix((fire, 0, .8), (creak(1, 260, 340, 13), 0, .35), (growl(laugh, 31, .5), 0, .8), (sub(74, 40, .8), 0, .3)), 1.2, .18)
@sound('dread/statue', -17, 2)
def _(k):
    # Two blocks that slide on each other, and the bell it has listened to for five hundred years.
    grind = band(noise(1.1), 90, 1400) * env(1.1, .1, .4) * np.abs(band(noise(1.1), hi=30) * 3).clip(.1, 1.4)
    return hall(mix((drive(grind, 1.6), 0, .8), (stones(5, .16, [.5, .44][k]), .05, .8), (bell([146.8, 130.8][k], 1.7, .8), .5, .4), (sub(70, 32, .9), .45, .5)), 1.5, .2)
@sound('dread/thunder', -16, 2)
def _(k):
    # It falls with the lightning and spits like a cat.
    v = growl(animal('tiger', [1.0, 1.15][k], .7, 110, k=[1.3, 1.42][k]), 45, .4)
    return hall(mix((raw(['b_lightning-1', 'b_lightning-2'][k], [0, .75][k], 1.3) * env(1.3, .001, .3), 0, .65), (cut('magic-textures', 4), .02, .3), (v, .14, .85)), 1.1, .16)
@sound('dread/rat', -21, 2)
def _(k):
    # The monk that became a rat: the rings of the staff, a prayer through the teeth, the squeak.
    rings = mix(*[(glass([2637, 3136, 2349, 2793][i], .5), i * .045 + d_rng(0, .02), .5 - .08 * i) for i in range(4)])
    chant = growl(choir([110, 123][k], .8, (320, 700, 2300), .2, 5), 24, .5)
    return hall(mix((rings, 0, .6), (chant, .1, .6), (animal('cavy2', .3, .45, 300, k=[.78, .7][k]), .35, .8), (rattle(4, .06, 900, 1500, .05), .6, .3)), 1.3, .24)

# One more of the common ones, and the champion, for each place.
@sound('dread/fugu', -22, 2)
def _(k):
    # It swallows air in four gulps, squeaks like a balloon, and the spines come out.
    gulps = mix(*[(shift(raw('a_bubbles', [.3, 1.2][k], .5), .9 - .13 * i) * env(.5 / (.9 - .13 * i), .005, .1)[:int(.5 / (.9 - .13 * i) * SR)], i * .13, .5 + .12 * i) for i in range(4)])
    squeak = growl(osc(glide([(0, [520, 560][k]), (.7, [980, 1040][k]), (1, 880)], .55)) * env(.55, .1, .15), 37, .7)
    return hall(mix((gulps, 0, .9), (squeak, .32, .3), (animal('cavy2', .3, .35, 300, k=[.62, .56][k]), .3, .4), (rattle(9, .022, 1500, 3200, .05), .78, .5), (sub(120, 60, .3), .74, .4)), 1.1, .2)
@sound('dread/well', -20, 2)
def _(k):
    # A plate on a plate, once more, and once more; the bottom of the well answers; then the voice.
    plates = mix(*[(glass([1865, 1976][k] * (1 + .012 * i), .45), i * .21, .7 - .08 * i) for i in range(4)], *[(wood(1500, .04, 1.2), i * .21, .4) for i in range(4)])
    v = growl(choir([392, 415][k], 1.0, (780, 1450, 2900), .45, 5), 13, .5) * np.interp(np.linspace(0, 1, int(1.0 * SR)), [0, .5, .9, 1], [0, .5, 1, 0])
    return hall(mix((plates, 0, .75), (v, .6, .6), (shift(f('props-drip'), [.7, .6][k]), .1, .4), (gust(1.4, [(0, 260), (.6, 620), (1, 300)], 2.2, .5), .1, .4)), 2.2, .42)
@sound('dread/drum', -16, 2)
def _(k):
    # Itself: three strokes, the rim, and a laugh inside the barrel.
    hit = raw('b_drum-center-loud')[:int(1.1 * SR)]
    laugh = mix(*[(shift(animal('lion3', 26.0, .3, 90, 1), 1.12 - .06 * i), .55 + i * .15, .8 - .12 * i) for i in range(4)])
    return hall(mix((hit, 0, .8), (shift(hit, 1.12), .2, .6), (raw('b_drum-rim')[:int(.4 * SR)], .32, .5), (shift(hit, [.86, .9][k]), .42, 1), (growl(laugh, 36, .5), 0, .75)), 1.2, .2)
@sound('dread/octopus', -15, 2)
def _(k):
    # The sea opens, something enormous breathes out, and the bell of the gate it wears still rings.
    v = drive(growl(shift(animal('whale', 5.75, 1.1, 60, .8), [.72, .66][k]), 17, .55), 1.5)
    return hall(mix((splash(k, 1.2), 0, .7), (v, .12, .9), (drops(k), .3, .6), (shift(raw('a_bubbles', .3, 1.2), .5), .5, .6), (bell([196, 185][k], 1.4, .8), .25, .25), (sub(64, 28, 1.3), .1, .6)), 1.5, .24)
@sound('dread/rider', -15, 2)
def _(k):
    # Hooves on stone, the scream of a horse that has no lungs, the blade drawn by who has no throat.
    hoof = mix(*[(shift(cut('footstep-stone', i), .72), t_, g_) for i, (t_, g_) in enumerate([(0, .8), (.10, .6), (.22, 1), (.46, .8), (.56, .6), (.68, 1)])])
    neigh = growl(animal('fox3', 19.05, .8, 260, k=[.62, .56][k]), 27, .75) * np.interp(np.linspace(0, 1, len(animal('fox3', 19.05, .8, 260, k=[.62, .56][k]))), [0, .1, .6, 1], [0, 1, .8, 0])
    return hall(mix((hoof, 0, .9), (neigh, .18, .85), (gust(1.4, [(0, 400), (.4, 1500), (1, 260)], 1.5, .4), .1, .6), (shift(cut('sword-clash', [2, 6][k]), .8), .8, .45), (choir([98, 92.5][k], 1.3, (420, 860, 2200), .4, 7), .3, .4), (sub(70, 34, 1), .2, .4)), 1.5, .24)
@sound('dread/fujin', -15, 2)
def _(k):
    # The neck of the bag is loosened by one finger: all the winds want to go out together, and he laughs.
    winds = mix((gust(1.7, [(0, 240), (.45, 1900), (1, 420)], 1.4, .45), 0, 1), (gust(1.6, [(0, 700), (.5, 3600), (1, 900)], 2.6, .5), .08, .45), (gust(1.5, [(0, 150), (.5, 520), (1, 160)], 1.0, .4), .1, .8))
    laugh = mix(*[(shift(animal('lion2', 5.0, .34, 70, 1), [.92, .86][k] - .05 * i), .45 + i * .19, .9 - .1 * i) for i in range(4)])
    return hall(mix((winds, 0, .9), (drive(growl(laugh, 29, .45), 1.3), 0, .9), (flap(k), .1, .5), (sub(58, 30, 1.2), .3, .4)), 1.4, .22)

# In a fight nobody waits for the end of a voice.
for _n in [n for n in SOUNDS if n.startswith('dread/')]:
    _db, _takes, _fn = SOUNDS[_n]
    SOUNDS[_n] = (_db, _takes, lambda k, fn=_fn: fade(fn(k)[:int(1.9 * SR)], 0, .5))

# The lords. Three seconds each: the room goes quiet for them.
def biwa(notes, gap): return mix(*[(drive(koto(n, 1.6, .9, .02), 1.5), i * gap, .9) for i, n in enumerate(notes)])
def lord(name):
    b = {
        # The lute that tells how the clan went down at sea, the clan that sings under the boards, the armour that stands up.
        'heike': lambda: mix((biwa([146.8, 155.6, 220, 146.8], .11), 0, .7), (choir(73.4, 2.5, (340, 720, 2200), .5, 9), .3, .7), (choir(110, 2.4, (340, 720, 2200), .6, 7), .35, .45), (raw('a_splash3', .03, 1.2) * env(1.2, .01, .4), .5, .45), (band(raw('b_stream', 0, 2.4), 80, 1400) * env(2.4, .5, .8), .1, .4), (mix(*[(shift(cut('sword-clash', [2, 6, 2][i]), .55 + .1 * i), i * .14, .5) for i in range(3)]), 1.0, .5), (drive(growl(animal('lion2', 11.35, 1.2, 50, .8, k=.55), 15, .5), 1.4), .9, .7)),
        # Teeth as big as doors that grind, and all those who starved breathing in together.
        'gasha': lambda: mix((creak(1.5, 95, 60, 21), 0, .8), (rattle(16, .07, 170, 420, .18), .1, .9), (gust(2.6, [(0, 200), (.6, 1300), (1, 160)], 1.1, .7), 0, .7), (choir(87.3, 2.6, (560, 980, 2300), .6, 9), .3, .5), (drive(shift(raw('b_monster-growl', 0, 1.8), .52), 1.8), .7, .9), (stones(4, .22, .36), 1.5, .8), (sub(52, 24, 1.8), .8, .6)),
        # Eight throats, never together, and the storm that follows them around.
        'orochi': lambda: mix(*[(drive(growl(animal(*[('lion2', 11.35, 1.1), ('tiger', 1.0, 1.0), ('lion2', 5.0, 1.1), ('lion3', 14.2, .9)][i % 4], 60, .8, k=[.5, .74, .62, .82, .56, .9, .68, .46][i]), 22 + 3 * i, .5), 1.4), .16 * i + d_rng(0, .06), [.9, .5, .7, .5, .6, .4, .5, .9][i]) for i in range(8)], (band(noise(2.2), 3200, 9500) * env(2.2, .5, .6), .3, .10), (growl(animal('crane2', 14.3, .85, 450, k=.38), 43, .7), .5, .35), (band(raw('b_lightning-1', 0, 2.6), hi=1200) * env(2.6, .1, .9), .1, .5), (sub(58, 26, 2), .1, .5)),
    }[name]()
    b = mix((b, 0, 1), (raw('b_drum-center-loud')[:int(1.2 * SR)], 0, .4))
    return hall(fade(b[:int(2.7 * SR)], 0, .7), 1.8, .26)[:int(3.8 * SR)]
def last(name):
    """How they go: what they were made of comes down, and one long breath."""
    b = {
        'heike': lambda: mix((raw('a_splash2', .03, 1.4) * env(1.4, .004, .5), .7, .8), (shift(raw('a_bubbles', .3, 1.6), .55), 1.0, .7), (mix(*[(shift(cut('sword-clash', [2, 6, 2, 6][i]), .6), i * .17, .6 - .1 * i) for i in range(4)]), .1, .6), (choir(98, 2.2, (420, 860, 2200), .1, 9), .1, .6), (biwa([220, 207.6, 146.8], .3), .2, .5)),
        'gasha': lambda: mix((rattle(34, .055, 160, 620, .16), .2, .95), (stones(8, .16, .36), .3, .9), (gust(2.4, [(0, 1200), (.3, 600), (1, 120)], .9, .06), 0, .8), (choir(130.8, 2.2, (560, 980, 2300), .05, 9), .1, .4), (sub(70, 24, 1.6, 2), .9, .8)),
        'orochi': lambda: mix(*[(drive(growl(animal(*[('lion2', 5.0, 1.0), ('tiger', 1.15, .8), ('lion3', 14.2, .9)][i % 3], 60, .8, k=.8 - .09 * i), 24, .5), 1.4), .28 * i, .9 - .05 * i) for i in range(5)], (sub(80, 24, 1.5, 2), 1.3, .8), (crackle(1.2, 90, 500, 4500, 1), 1.3, .5), (band(raw('b_lightning-2', .75, 2.2), hi=2500) * env(2.2, .01, .8), 1.2, .5)),
    }[name]()
    return hall(fade(b[:int(2.8 * SR)], 0, .8), 1.8, .28)[:int(3.8 * SR)]
for _n in ('heike', 'gasha', 'orochi'):
    SOUNDS[f'dread/{_n}'] = (-13, 1, lambda k, n=_n: lord(n))
    SOUNDS[f'dread/{_n}.last'] = (-14, 1, lambda k, n=_n: last(n))

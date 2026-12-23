"""Animals: the mounts and the pets. Run by make.py, with the same tools. A new pet or mount gets its voice here."""
from scipy import signal as _sig

def animal(name, at, dur, lo=80, hush=1.6, k=1.0, a=.01, b=.08):
    """One call out of a recording made outdoors: what is always there in the background is taken away, band by band."""
    whole = raw('a_' + name)
    n, hop = 2048, 512
    _, _, W = _sig.stft(whole, SR, nperseg=n, noverlap=n - hop)
    floor = np.percentile(np.abs(W), 30, axis=1)[:, None]
    x = raw('a_' + name, max(0, at - .05), dur + .1)
    _, _, X = _sig.stft(x, SR, nperseg=n, noverlap=n - hop)
    m = np.abs(X)
    keep = np.clip(1 - (hush * 1.6 * floor / (m + 1e-9)) ** 2, .03, 1)
    # Smooth in time and in pitch, or the background comes back as whistles.
    keep = _sig.convolve2d(keep, np.ones((3, 3)) / 9, 'same', 'symm')
    _, y = _sig.istft(X * keep, SR, nperseg=n, noverlap=n - hop)
    return peak(shift(fade(band(y, lo), a, b), k))
def swell(x, points):
    return x * np.interp(np.linspace(0, 1, len(x)), *zip(*points))
def growl(x, times=30, depth=.5):
    """The folds of a big throat close many times a second: any voice becomes heavier."""
    t = np.arange(len(x)) / SR
    slow = band(noise(len(x) / SR + .01), hi=14)[:len(x)]
    return x * (1 - depth * .5 * (1 + np.sin(2 * np.pi * times * t + 9 * np.cumsum(slow) / SR * 60)))
def stars(notes, gap=.07, size=1.4): return mix(*[(glass(n, size), i * gap, .9 - .1 * i) for i, n in enumerate(notes)])

# ---------------------------------------------------------------- mounts
@sound('mounts/fox_celestial.call', -19)
def _(k):
    # A real fox, lower because this one carries a person, and the bells of its shrine.
    yelp = mix((animal('fox3', 10.85, .46, 380, k=.86), 0, 1), (animal('fox3', 19.05, .46, 380, k=.92), .36, .85))
    return hall(mix((yelp, 0, 1), (stars([1174.66, 1567.98, 2349.32], .08), .5, .28), (bell(SAK[5], 2.2, .5), .5, .22), (choir(SAK[5], 1.5, rise=.4), .3, .12)), 1.5, .24)
@sound('mounts/fox_celestial.act', -20)
def _(k):
    return hall(mix((animal('fox3', 8.57, .42, 380, k=.95), 0, .9), (f('whoosh-medium-hard'), 0, .5), (gust(.6, [(0, 700), (.5, 3600), (1, 1500)], 1.6, .3), .02, .4), (sparkle(.7, [SAK[8], SAK[9] * 2, SAK[10] * 2], 14, .5, 1), .08, .3), (flame(.6, 300, 3000, 12) * env(.6, .04, .16), .05, .3)), 1.2, .2)
@sound('mounts/tiger_royal.call', -16)
def _(k):
    roar = animal('tiger', 1.0, 1.25, 90, k=.86)
    low = shift(raw('b_monster-growl', 0, 3.1), .9)
    return hall(mix((roar, 0, 1), (animal('lion3', 14.2, 1.2, 80, k=.95), .02, .6), (swell(low[:int(1.9 * SR)], [(0, 0), (.2, .8), (.7, .5), (1, 0)]), 0, .45), (sub(85, 42, 1.1), .05, .35), (animal('lion3', 26.0, .6, 80, k=.8), 1.35, .4)), 1.3, .16)
@sound('mounts/tiger_royal.act', -17)
def _(k):
    # The leap: a cough of a roar, the paws that tear the ground, the air.
    return hall(mix((animal('tiger', 1.15, .7, 90, k=1.02), 0, .9), (animal('lion3', 18.55, .7, 80, k=1.05), 0, .6), (crackle(.3, 90, 500, 4500), 0, .4), (f('whoosh-heavy-medium') if os.path.exists(os.path.join(RAW, 'f_whoosh-heavy-medium.wav')) else f('whoosh-medium-hard'), .03, .6), (sub(110, 45, .4), 0, .5)), .9, .12)
@sound('mounts/lion_snow.call', -15)
def _(k):
    big = animal('lion2', 11.35, 2.0, 60, .8, k=.88)
    after = [(animal('lion3', at, .75, 60, k=.84 - .04 * i), 2.0 + i * .5, .5 - .12 * i) for i, at in enumerate((21.45, 24.55, 27.25))]
    frost = swell(band(noise(2.2), 5200, 11000), [(0, 0), (.25, .9), (1, 0)])
    return hall(mix((big, 0, 1), (shift(big, .75), .02, .4), (sub(72, 36, 1.5), .1, .4), (frost, .25, .09), (sparkle(1.4, [2349, 2794, 3520, 4186], 16, .4, -1), .5, .1), *after), 1.9, .22)
@sound('mounts/lion_snow.act', -16)
def _(k):
    # Its breath freezes: ice that grows and cracks.
    ice = mix((crackle(.8, 110, 2600, 12000, .2), .1, .5), (sparkle(.8, [2349, 3136, 3520, 4699], 22, .35), .12, .3), (gust(.9, [(0, 1800), (.3, 6000), (1, 3500)], 1, .3), .05, .4))
    return hall(mix((animal('lion2', 5.0, .95, 60, .8, k=.95), 0, .95), (ice, .05, .7), (sub(95, 40, .5), 0, .4)), 1.2, .18)
@sound('mounts/nue_abyss.call', -15)
def _(k):
    # The old books say it cried like a thrush at night, thin and sad; under it a throat that is not of a bird, and the hiss of the tail.
    thrush = mix((shift(animal('uguisu3', 1.0, 1.1, 900), .42), 0, .9), (osc(glide([(0, 740), (.3, 830), (1, 554)], 1.3)) * swell(np.ones(int(1.3 * SR)), [(0, 0), (.15, 1), (.7, .6), (1, 0)]), .05, .22))
    ape = growl(shift(animal('gecker', .4, 1.0, 150), .5), 33, .6)
    hiss = band(noise(.9), 3800, 11000) * env(.9, .2, .25)
    return hall(mix((thrush, 0, .8), (ape, .35, .8), (animal('tiger', 1.0, 1.0, 90, k=.8), .4, .5), (hiss, .9, .14), (band(raw('b_lightning-2', 1.2, 2), hi=500) * env(2, .2, .7), .3, .4)), 2.2, .3)
@sound('mounts/nue_abyss.act', -16)
def _(k):
    return hall(mix((growl(shift(animal('gecker', 1.0, .7, 150), .55), 36, .6), 0, .8), (gust(.9, [(0, 300), (.35, 2200), (1, 500)], .9, .25), 0, .7), (cut(ZAP, 4), .05, .4), (f('whoosh-medium-hard'), .03, .5), (sub(100, 40, .5), 0, .4)), 1.4, .22)
@sound('mounts/lion_azure.call', -15)
def _(k):
    # The lion of the gates: a roar with the bronze of the temple bell under it, and the wave that breaks.
    big = animal('lion2', 5.0, 1.7, 60, .8, k=.80)
    surf = swell(band(noise(2.4), 400, 5200), [(0, 0), (.35, .9), (.5, .7), (1, 0)])
    return hall(mix((big, 0, 1), (animal('lion3', 14.2, 1.3, 70, k=.80), .06, .6), (bell(SAK[0] / 2, 3.0, .7), .02, .34), (sub(66, 36, 1.4), .05, .45), (surf, .3, .12), (animal('lion3', 26.0, .7, 70, k=.76), 1.6, .4)), 2.0, .24)
@sound('mounts/lion_azure.act', -17)
def _(k):
    # The second leap: a cloud that gives under the paws, a short roar, a small bell.
    cloud = gust(.7, [(0, 300), (.25, 2600), (1, 700)], .9, .25)
    return hall(mix((animal('lion3', 18.55, .6, 80, k=.92), 0, .75), (cloud, 0, .8), (sub(130, 60, .35), 0, .55), (bell(SAK[5], 1.4, .5), .03, .22), (f('whoosh-medium-hard'), .02, .45)), 1.2, .2)
@sound('mounts/dragon_sky.call', -14)
def _(k):
    # Thunder below, a lion slowed to half, a whale and a crane above: nobody has ever heard a dragon.
    chest = drive(mix((animal('lion2', 11.35, 1.6, 50, .8, k=.52), 0, 1), (animal('lion2', 5.0, 1.4, 50, .8, k=.6), .12, .7)), 1.8)
    cry = growl(animal('crane2', 14.3, .85, 450, k=.42), 43, .7)
    song = growl(animal('whale', 5.75, 2.4, 80, .8, k=1.7), 21, .5)
    return hall(mix((chest, 0, 1), (cry, .22, .38), (song, .1, .5), (band(raw('b_lightning-1', 1.2, 2.6), hi=600) * env(2.6, .2, .9), .1, .5), (sub(62, 29, 1.9), .05, .5)), 2.2, .24)
@sound('mounts/dragon_sky.act', -15)
def _(k):
    fire = flame(1.1, 200, 3800, 16) * np.interp(np.linspace(0, 1, int(1.1 * SR)), [0, .12, .5, 1], [0, 1, .7, 0])
    return hall(mix((drive(animal('lion2', 8.4, .9, 50, .8, k=.66), 1.8), 0, .9), (growl(animal('crane2', 6.3, .7, 450, k=.55), 43, .6), .05, .3), (fire, .12, .75), (f('whoosh-medium-hard'), .08, .5), (sub(90, 32, .8), .05, .5)), 1.5, .2)
@sound('mounts/koi_sky.call', -20)
def _(k):
    # It does not shout: bubbles, and a song like that of the whales.
    song = mix((animal('whale', 5.8, 2.6, 80, .8, k=2.6), 0, .8), (osc(glide([(0, 392), (.45, 587), (1, 330)], 1.5)) * swell(np.ones(int(1.5 * SR)), [(0, 0), (.3, 1), (.7, .7), (1, 0)]), .1, .35))
    return hall(mix((shift(raw('a_bubbles', .5, 1.1), 1.1), 0, .7), (song, .25, .8), (choir(SAK[3], 1.5, (500, 900, 2400), .4), .3, .18), (stars([SAK[8], SAK[10]], .16, 1.2), .5, .15)), 2.0, .34)
@sound('mounts/koi_sky.act', -20)
def _(k):
    return hall(mix((raw('a_splash2', .04, .9) * env(.9, .004, .22), 0, .8), (shift(raw('a_bubbles', 1.4, .7), 1.35), .1, .6), (osc(glide([(0, 392), (1, 784)], .7)) * env(.7, .15, .2), .05, .3), (stars([SAK[5] * 2, SAK[8] * 2], .1, 1), .15, .16)), 1.4, .26)
def beat(k): return fade(raw('a_wings', [.2, 4.05, 6.6][k % 3], .62), .02, .12)
@sound('mounts/wing.dragon', -21, 3)
def _(k): return mix((shift(beat(k), .84), 0, 1), (sub(70, 34, .35), .05, .4), (band(f('foley-fabric-slide'), 200, 3500), .08, .4))
@sound('mounts/wing.soft', -30, 3)
def _(k): return mix((gust(.5, [(0, 420), (.4, 1500), (1, 500)], .7, .4), 0, .7), (band(shift(beat(k), 1.25), 220), 0, .5))

# ---------------------------------------------------------------- pets
@sound('pets/neko', -21, 2)
def _(k): return hall(animal(['cat', 'cat3'][k], [.12, .28][k], [1.1, .78][k], 330, 1.0, k=[1.06, 1.12][k]), .5, .07)
@sound('pets/shiba', -19, 2)
def _(k):
    one, two = animal('dog', .56, .5, 160, .5, k=1.1), animal('dog2', .72, .42, 160, .5, k=1.04)
    return hall(mix((one, 0, 1), ((two, .27, .85) if k else (shift(one, 1.05), .25, .85))), .6, .08)
@sound('pets/kitsune', -21, 2)
def _(k): return hall(mix((animal('fox3', [8.57, 15.57][k], .42, 420, k=1.2), 0, 1), (animal('fox3', [19.05, 10.85][k], .42, 420, k=1.28), .31, .8)), .8, .12)
@sound('pets/ltd_snow_fox', -21)
def _(k): return hall(mix((animal('fox3', 15.57, .42, 420, k=1.42), 0, 1), (animal('fox3', 5.72, .47, 420, k=1.5), .27, .8), (sparkle(.8, [2349, 3136, 3520], 9, .5), .3, .14)), 1.2, .2)
def belly(bells):
    # A tanuki drums on its belly, then chuckles.
    out = []
    for i, at in enumerate((0, .2, .32)):
        out.append((shift(raw('b_drum-center-soft', 0, 1.2), 1.7 + .25 * (i > 0))[:int(.5 * SR)], at, .9))
        out.append((taiko(150 + 30 * (i > 0), .3, .5), at, .5))
        if bells: out.append((bell(1318 + 220 * i, 1.4, .5), at + .01, .22))
    out.append((animal('gecker', 1.1, .34, 420, k=.88), .58, .4))
    return hall(mix(*out), .8, .12)
@sound('pets/tanuki', -20)
def _(k): return belly(False)
@sound('pets/ltd_silver_tanuki', -20)
def _(k): return belly(True)
@sound('pets/baby_dragon', -20)
def _(k):
    # A big roar in a small throat, and a puff of fire that nobody expected.
    small = mix((animal('lion2', 5.0, 1.0, 120, .8, k=1.75), 0, 1), (growl(animal('gecker', 2.15, .3, 400, k=.8), 36, .4), .05, .4))
    puff = flame(.5, 500, 5000, 18) * env(.5, .03, .12)
    return hall(mix((small, 0, 1), (puff, .58, .7), (crackle(.4, 30, 2000, 9000), .62, .25)), .7, .1)
@sound('pets/ltd_lucky_crane', -21, 2)
def _(k): return hall(mix((animal('crane2', [6.3, 16.55][k], [.72, .9][k], 450, k=1.06), 0, 1), (animal('crane', 21.5, .85, 450, k=1.1), .62, .4)), 1.1, .16)
@sound('pets/ltd_uguisu', -23, 2)
def _(k): return hall(animal('uguisu3', [6.65, 9.95][k], [1.3, .95][k], 950, 2.0, b=.12), 1.2, .18)
@sound('pets/red_panda', -22, 2)
def _(k):
    # The real one twitters and huffs; no free recording of it, so its cousins speak for it.
    a, b = animal('kinka', 1.03, .14, 900, k=.62), animal('kinka', 1.36, .16, 900, k=.55)
    return hall(mix((a, 0, .8), (b, .2, 1), (shift(a, 1.1), .42, .8), (shift(b, 1.12 - .1 * k), .56, .9), (animal('gecker', 2.15, .2, 420, k=1.35), .3 + .1 * k, .25)), .6, .09)
def rabbit():
    # Rabbits hardly speak: a small nose, and a foot on the ground.
    return [(animal('cavy2', .1, .24, 420, k=1.12), 0, .7), (animal('cavy2', .5, .2, 420, k=1.22), .2, .5), (shift(cut('footstep-grass', 1), .8), .44, .7), (sub(120, 60, .12, 1), .44, .5)]
@sound('pets/ltd_sakura_rabbit', -23)
def _(k): return hall(mix(*rabbit(), (stars([2093, 2637, 3136], .07, .9), .5, .2), (gust(.7, [(0, 1800), (1, 4200)], .8, .4), .45, .12)), 1.1, .18)
@sound('pets/moon_rabbit', -22)
def _(k):
    # On the moon it pounds rice for the mochi.
    blow = mix((wood(210, .2, .6), 0, .8), (sub(130, 60, .16, 1.2), 0, .6), (glass(1318, 1), 0, .12))
    return hall(mix(*rabbit(), (blow, .62, .8), (blow, .86, .9)), 1.1, .16)

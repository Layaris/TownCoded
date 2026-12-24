"""Builds every effect of the game out of free recordings (fetch.py downloads them, SOURCES.md says whose they are) and the instruments of dsp.py.

  python3 scripts/sounds/make.py <folder of the raw recordings> <folder of the results> [only names that start with...]

One WAV for each take: <pack>/<name>@<n>.wav. pack.py turns them into the files of the site.
"""
import os, sys
import numpy as np
import dsp as d
from dsp import SR, mix, peak, fade, shift, band, drive, env, hall, koto, bell, glass, wood, taiko, sub, gust, crackle, sparkle, flame, choir, noise, glide, osc, trim

RAW, OUT = sys.argv[1], sys.argv[2]
ONLY = sys.argv[3:]
SOUNDS = {}
_cache = {}

def raw(name, at=0.0, dur=None):
    if name not in _cache: _cache[name] = d.load(os.path.join(RAW, name + '.wav'))
    x = _cache[name]
    a = int(at * SR)
    return x[a:a + int(dur * SR)] if dur else x[a:].copy()
f = lambda n: raw('f_' + n)
SLOT = {'sword-clash': .9, 'footstep-stone': .45, 'footstep-grass': .4, 'land': .7, 'shield-block': .6, 'page-turn': 1.25, 'chest-open': 3.7, 'monster-growl': 3.2, 'impact-hits': .7, 'whoosh-cuts': .6, 'magic-textures': .7, 'ui-tactile': .4}
def cut(name, k):
    s = SLOT[name]
    x = trim(raw('b_' + name, k * s, s - .1))
    # In some of them the blades meet again as they part: one blow, one clash.
    return fade(x[:int(.52 * SR)], 0, .18) if name == 'sword-clash' else x
def loop_of(x, length, cross=.6):
    """Its end is melted into its start: it can go round for ever."""
    n, c = int(length * SR), int(cross * SR)
    x = x[:n + c]
    k = np.sqrt(np.linspace(0, 1, c))
    head = x[:c] * k + x[n:n + c] * k[::-1]
    return np.concatenate([head, x[c:n]])
def loud(x):
    """How loud the ear finds its loudest moment, in dB."""
    w = band(x, 90) + band(x, 1500, order=1) * .6
    n = int(.08 * SR)
    p = np.convolve(w ** 2, np.ones(n) / n, 'same') if len(w) > n else np.array([np.mean(w ** 2)])
    return 10 * np.log10(np.max(p) + 1e-12)
def level(x, db):
    """At the asked loudness; what sticks out over the edge is rounded, not cut."""
    x = x - np.mean(x)
    x = x * 10 ** ((db - loud(x)) / 20)
    m = np.max(np.abs(x))
    if m > .93: x = np.where(np.abs(x) > .7, np.sign(x) * (.7 + .23 * np.tanh((np.abs(x) - .7) / .3)), x)
    return x
def sound(name, db, takes=1):
    def add(fn):
        SOUNDS[name] = (db, takes, fn)
        return fn
    return add
pickof = lambda seq, k: seq[k % len(seq)]
D4 = 293.665
SAK = [D4 * 2 ** (s / 12) for s in (0, 2, 5, 7, 9, 12, 14, 17, 19, 21, 24)]
def run(notes, gap, instrument=koto, **k):
    return mix(*[(instrument(n, **k), i * gap, .75 + .25 * i / len(notes)) for i, n in enumerate(notes)])

# ---------------------------------------------------------------- steps and movement
@sound('core/step.grass', -31, 8)
def _(k): return mix((band(cut('footstep-grass', k), 90, 9000), 0, 1), (sub(105, 60, .09, 1), .004, .1))
@sound('core/step.stone', -30, 8)
def _(k):
    # The hiking boot under, the wood of the sandal over it.
    return mix((band(cut('footstep-stone', k), 120, 11000), 0, .55), (wood(d.rng.uniform(380, 460), .11, .5), .003, .4), (wood(d.rng.uniform(300, 350), .1, .3), .045, .16))
@sound('core/jump', -27, 2)
def _(k): return mix((f(['whoosh-medium-soft', 'swipe-slow-soft'][k]), 0, .8), (f('foley-fabric-slide'), .01, .5), (cut('footstep-grass', k + 2), 0, .35))
@sound('core/land.grass', -22, 2)
def _(k): return mix((cut('land', k), 0, 1), (sub(92, 45, .22), 0, .5), (cut('footstep-grass', k), .01, .6))
@sound('core/land.stone', -22, 2)
def _(k): return mix((cut('land', 2 - k), 0, .8), (wood(300, .18), 0, .5), (cut('footstep-stone', k + 1), .005, .8), (sub(100, 52, .18), 0, .4))
@sound('core/slide.grass', -25)
def _(k): return mix((band(noise(.62), 500, 3600) * np.interp(np.linspace(0, 1, int(.62 * SR)), [0, .1, .5, 1], [0, 1, .6, 0]), 0, .5), (crackle(.6, 90, 900, 5000, .6), 0, .6), (cut('footstep-grass', 3), 0, .8), (f('foley-fabric-slide'), .02, .4))
@sound('core/slide.stone', -24)
def _(k): return mix((gust(.62, [(0, 3400), (1, 700)], .8, .12), 0, .5), (crackle(.6, 170, 1500, 9000, .5), 0, .9), (cut('footstep-stone', 7), 0, .7))
@sound('core/flap', -24, 2)
def _(k):
    one = mix((gust(.34, [(0, 240), (.4, 900), (1, 260)], .7, .4), 0, 1), (band(f('foley-fabric-slide'), 300, 5000), .03, .6), (sub(80, 45, .16, 1), .06, .3))
    return mix((shift(one, 1 - .08 * k), 0, 1), (shift(one, 1.15), .19, .45))

# ---------------------------------------------------------------- little prizes
@sound('core/note', -27)
def _(k): return hall(mix((koto(SAK[6], 1.1), 0, .8), (glass(SAK[6] * 2, .8), 0, .3)), .9, .16)
@sound('core/mission', -23)
def _(k): return hall(mix((run([SAK[4], SAK[5], SAK[8]], .085), 0, 1), (glass(SAK[8] * 2, 1.6), .17, .45), (f('shimmer-medium-soft'), .16, .22), (cut('ui-tactile', 1), 0, .3)), 1.1, .2)
@sound('core/levelup', -20)
def _(k):
    up = run([SAK[0], SAK[2], SAK[3], SAK[5], SAK[7], SAK[8], SAK[10]], .07, d=1.8, bright=.75)
    end = mix((bell(SAK[0], 2.6, .8), 0, .5), (glass(SAK[10], 2), 0, .35), (glass(SAK[8] * 2, 1.6), .06, .2), (taiko(74, 1), 0, .7), (choir(SAK[0], 1.7, rise=.15), 0, .22), (choir(SAK[3], 1.7, rise=.15), 0, .16))
    return hall(mix((up, 0, .9), (end, .49, 1), (f('shimmer-long-sparkle'), .5, .16), (f('reverse-whoosh-short-soft'), .12, .3)), 1.4, .22)
@sound('core/rare', -19)
def _(k):
    run1 = run([SAK[5], SAK[7], SAK[8], SAK[10], SAK[8], SAK[10]], .075, d=1.6, bright=.85)
    return hall(mix((run1, 0, .8), (f('shimmer-long-bright'), .4, .3), (bell(SAK[5], 2.6, 1.1), .44, .55), (sparkle(1.3, [SAK[8] * 2, SAK[10] * 2, SAK[7] * 2], 26, .5), .45, .32), (taiko(70, 1.1), .44, .6), (choir(SAK[5], 1.9, rise=.2), .4, .3)), 1.5, .24)
@sound('core/lantern', -26)
def _(k): return hall(mix((flame(.9, 150, 1500, 5) * d.env(.9, .12, .3), 0, .4), (gust(1.4, [(0, 260), (1, 900)], .8, .4), .1, .25), (bell(SAK[5], 2.2, .4), .2, .5), (glass(SAK[9], 1.6), .38, .32)), 1.5, .3)
@sound('core/plant', -25, 2)
def _(k): return mix((cut('footstep-grass', 1 + k), 0, .8), (cut('footstep-grass', 5 + k), .13, .6), (sub(120, 62, .16, 1.2), .01, .6), (crackle(.24, 26, 600, 4000), .02, .4))
@sound('core/harvest', -22)
def _(k): return hall(mix((crackle(.2, 50, 1200, 7000, .3), 0, .5), (cut('footstep-grass', 4), .02, .6), (shift(f('pop-large-out'), .75), .19, .9), (run([SAK[3], SAK[5], SAK[8]], .075, d=1.1), .24, .55)), .9, .14)
@sound('core/escape', -24)
def _(k): return hall(mix((koto(SAK[4], .9, .4, .02), 0, .8), (koto(SAK[2], 1, .35, .02), .15, .8), (koto(SAK[0], 1.4, .3), .31, .9), (band(f('faller-1s-soft'), hi=2600), 0, .2)), 1, .16)
def rocket(k, seconds=.75):
    x = osc(glide([(0, 620), (.75, 2300 + 200 * k), (1, 2100)], seconds)) * np.interp(np.linspace(0, 1, int(seconds * SR)), [0, .1, .85, 1], [0, .5, .3, 0])
    return mix((x, 0, .35), (gust(seconds, [(0, 900), (1, 3800)], .9, .7), 0, .6))
def flower(k):
    """A chrysanthemum that opens: the blow, the valley that answers, the crackle that falls."""
    bang = mix((f('cinematic-slam-big'), 0, .5), (f('boom-hit-strong'), 0, .7), (cut('impact-hits', 6), 0, .6), (sub(110, 34, .8), 0, .6), (band(noise(.35), 300, 7000) * env(.35, .001, .06), 0, .6))
    return mix((bang, 0, 1), (band(raw('f_celebration-fireworks', .95, 2.3), 700), .05, .5), (crackle(1.7, 260, 1800, 12000, .1) * np.interp(np.linspace(0, 1, int(1.7 * SR) + 2000), [0, .2, 1], [.2, 1, .1]), .32, .5), (band(raw('b_lightning-1', 1.2, 2.2), hi=420) * d.env(2.2, .2, .7), .2, .4))
@sound('core/firework', -16, 2)
def _(k): return hall(mix((rocket(k), 0, .4), (flower(k), .72, 1)), 1.8, .2)

# ---------------------------------------------------------------- the duel
WH = 'whoosh-cuts'
@sound('fight/swing', -26, 4)
def _(k): return mix((cut(WH, [0, 1, 4, 6][k]), 0, .8), (f(['whoosh-fast-hard', 'whoosh-fast-medium', 'swish-hard', 'swipe-fast-firm'][k]), .02, .6))
@sound('fight/kick', -22, 3)
def _(k): return mix((shift(cut(WH, [3, 5, 2][k]), .82), 0, 1), (f(['whoosh-medium-hard', 'whoosh-medium-medium', 'whoosh-medium-hard'][k]), 0, .7), (f('foley-fabric-slide'), .03, .35), (sub(70, 48, .25, 1), .08, .25))
def fist(k, heavy=False):
    a, b = cut('impact-hits', pickof([0, 3, 4, 5, 1], k)), cut('impact-hits', pickof([6, 2, 7, 6, 2], k))
    x = mix((a, 0, 1), (b, .002, .7), (f(pickof(['impact-medium-hard', 'impact-heavy-hard', 'impact-heavy-firm'], k)), 0, .6), (sub(130, 52, .2), 0, .5))
    return drive(x, 1.6) if not heavy else x
@sound('fight/hit', -17, 5)
def _(k): return fist(k)
def smash(k):
    """The blow that sends flying: skin, bone, the ground that shakes."""
    return drive(mix((fist(k, True), 0, 1), (shift(cut('impact-hits', 1 + k), .72), .004, .8), (f(['cinematic-slam-big', 'cinematic-drum-big', 'cinematic-slam-big'][k]), 0, .65), (f('boom-hit-medium'), .005, .6), (band(noise(.09), 1500, 9000) * env(.09, .0005, .016), 0, .5), (crackle(.4, 40, 900, 5000, .8), .03, .22)), 1.5)
@sound('fight/smash', -12, 3)
def _(k): return hall(smash(k), .7, .08)
@sound('fight/block', -19, 3)
def _(k): return drive(mix((cut('shield-block', [0, 2, 4][k]), 0, .5), (cut('impact-hits', [6, 2, 7][k]), 0, .9), (wood([240, 270, 215][k], .16, .6), 0, .5), (sub(125, 66, .14), 0, .4)), 1.3)
@sound('fight/parry', -15, 2)
def _(k):
    # Time stands still for a moment: steel, a clear bell, the air that is thrown back.
    return hall(mix((cut('sword-clash', [2, 6][k]), 0, .7), (bell(1174.7, 1.5, 1.3, 1.6), 0, .55), (glass(2349, 1.3), .004, .45), (f('shimmer-medium-sparkle'), .02, .3), (f('impact-medium-hard'), 0, .7), (gust(.4, [(0, 5200), (1, 900)], .8, .06), .01, .4)), 1.2, .24)
@sound('fight/break', -13)
def _(k):
    shards = mix(*[(glass(d.rng.uniform(1500, 5200), .5), .01 + d.rng.random() ** 2 * .5, d.rng.uniform(.1, .5)) for _ in range(26)])
    return hall(mix((smash(1), 0, .8), (cut('shield-block', 3), 0, .7), (shards, .01, .5), (crackle(.6, 110, 2200, 13000, .7), 0, .6), (f('faller-1s-strong'), .03, .22)), 1, .15)
@sound('fight/charge', -24)
def _(k): return fade(mix((f('riser-1s-strong')[:int(1.0 * SR)], 0, .4), (osc(glide([(0, 72), (1, 210)], 1.05), shape='saw') * np.linspace(.1, 1, int(1.05 * SR)) * .25, 0, .7), (crackle(1.0, 60, 2000, 11000, -.4), 0, .25), (gust(1.05, [(0, 260), (1, 1700)], 1.4, .95), 0, .6)), .02, .09)
@sound('fight/strike', -16, 2)
def _(k): return mix((shift(cut(WH, [3, 5][k]), .66), 0, .9), (f('whoosh-slow-hard')[int(.2 * SR):], 0, .7), (sub(86, 38, .42), .1, .6), (f('zip-out-hard'), .06, .4))
@sound('fight/fall', -14)
def _(k): return hall(mix((osc(glide([(0, 980), (1, 140)], 1.15)) * d.env(1.15, .05, .5), 0, .16), (gust(1.3, [(0, 2600), (1, 300)], 1.1, .3), 0, .6), (f('faller-1s-strong'), 0, .3), (f('boom-drop-strong'), .85, .9), (raw('b_drum-center-loud'), .85, .5)), 1.8, .26)
def gong(k=1): return shift(raw('b_gong-1'), k)[:int(6 * SR)]
@sound('fight/gong', -15)
def _(k): return fade(mix((gong(.86), 0, 1), (raw('b_drum-center-loud'), 0, .55)), .001, 2.2)[:int(4.6 * SR)] * d.env(4.6, .001, 1.7)
@sound('fight/ko', -11)
def _(k):
    # One blow, then the drum, the gong and a voice of men, as at the end of a match.
    return hall(mix((smash(0), 0, 1), (raw('b_drum-center-loud'), .3, .8), (raw('b_drum-center-loud'), .46, .9), (fade(gong(.75)[:int(3.6 * SR)], 0, 2.4), .46, .75), (f('cinematic-drum-massive'), .46, .6), (choir(98, 2.4, (480, 900, 2500), .12), .46, .3), (choir(147, 2.2, (480, 900, 2500), .12), .46, .2)), 1.6, .16)[:int(4.4 * SR)]
# weapons
@sound('fight/bokken.swing', -24, 3)
def _(k): return shift(cut(WH, [2, 6, 7][k]), .92)
@sound('fight/bokken.kick', -21, 2)
def _(k): return mix((cut(WH, [2, 4][k]), 0, .8), (shift(cut(WH, [3, 5][k]), .9), .12, 1))
@sound('fight/bokken.hit', -15, 3)
def _(k): return mix((wood([690, 760, 640][k], .16, 1.2), 0, .9), (cut('ui-tactile', 1), 0, .5), (raw('b_drum-rim', 0, .3), 0, .5), (cut('impact-hits', 6), .002, .5), (sub(140, 70, .12), 0, .3))
@sound('fight/bokken.smash', -11, 2)
def _(k): return hall(mix((wood([560, 610][k], .22, 1.3), 0, .9), (raw('b_drum-rim'), 0, .7), (smash(k), .003, .8), (wood(410, .2, .6), .06, .35)), .7, .1)
@sound('fight/bokken.strike', -16)
def _(k): return mix((f('foley-wood-slide'), 0, .3), (shift(cut(WH, 3), .6), .06, 1), (f('whoosh-medium-hard'), .08, .7), (sub(85, 36, .4), .13, .55))
def flutter(n, gap, seed=0):
    page = band(cut('page-turn', 1 + seed), 900)
    return mix(*[(fade(page[int((.02 + i * .013) * SR):int((.02 + i * .013) * SR) + int(.045 * SR)], .001, .02), i * gap, .5 + .5 * i / n) for i in range(n)])
@sound('fight/fan.swing', -23, 3)
def _(k): return mix((flutter(4, .026, k), 0, .9), (f(['whoosh-fast-medium', 'whoosh-fast-hard', 'swipe-medium-firm'][k]), .06, .8), (f('foley-paper-slide'), .02, .5))
@sound('fight/fan.kick', -21, 2)
def _(k): return mix((flutter(9, .03, k), 0, .8), (f('whoosh-medium-hard'), .05, .8), (gust(.55, [(0, 700), (.5, 2400), (1, 800)], .9, .4), .05, .6))
@sound('fight/fan.hit', -16, 3)
def _(k): return mix((f(['click-clap-firm', 'click-snap-firm', 'click-clap-medium'][k]), 0, .9), (flutter(2, .02, k), 0, .5), (wood([480, 430, 520][k], .1), 0, .4), (fist(k), .002, .6))
@sound('fight/fan.smash', -12)
def _(k): return hall(mix((f('click-clap-firm'), 0, .8), (smash(1), .002, .9), (gust(1, [(0, 500), (.3, 2600), (1, 500)], .8, .2), .02, .6), (flutter(8, .035), .06, .4)), .8, .12)
@sound('fight/fan.strike', -15)
def _(k): return hall(mix((flutter(6, .024, 2), 0, .7), (gust(1.3, [(0, 180), (.4, 1700), (1, 420)], .7, .3, .5), .08, 1), (gust(1.1, [(0, 900), (.5, 4200), (1, 1200)], 1, .4, .6), .15, .5), (f('whoosh-slow-hard'), .02, .6), (sub(70, 40, .7), .2, .45)), 1, .12)
@sound('fight/spear.swing', -23, 3)
def _(k): return mix((cut(WH, [0, 1, 0][k]), 0, .9), (shift(f('swish-hard'), 1.2 + .1 * k), .01, .7), (glass(3300 + 300 * k, .3), .02, .05))
@sound('fight/spear.kick', -21, 2)
def _(k): return mix((shift(cut(WH, [3, 5][k]), .85), 0, 1), (f('whoosh-slow-hard')[int(.22 * SR):], 0, .7), (glass(2600, .5), .1, .05))
@sound('fight/spear.hit', -16, 3)
def _(k): return mix((cut('sword-clash', [0, 3, 5][k]), 0, .8), (fist(k), .002, .7), (glass([2380, 2600, 2200][k], .5), .001, .22))
@sound('fight/spear.smash', -11)
def _(k): return hall(mix((cut('sword-clash', 1), 0, .7), (smash(2), .002, 1), (bell(880, .9, 1.6, 2), 0, .25)), .8, .12)
@sound('fight/spear.strike', -15)
def _(k): return hall(mix((osc(glide([(0, 1400), (1, 3300)], .4)) * env(.4, .06, .16), 0, .12), (shift(cut(WH, 1), .8), .05, 1), (f('zip-out-hard'), .06, .6), (f('whoosh-medium-hard'), .02, .7), (sub(92, 40, .36), .11, .5), (cut('sword-clash', 4), .1, .22)), .7, .1)
def beads(n, gap, seed=0):
    return mix(*[(wood(d.rng.uniform(1250, 2700), .05, .8), i * gap * d.rng.uniform(.75, 1.25), d.rng.uniform(.3, 1)) for i in range(n)])
@sound('fight/beads.swing', -24, 3)
def _(k): return mix((beads(9, .016), 0, .7), (f(['whoosh-fast-medium', 'whoosh-fast-soft', 'swipe-medium-firm'][k]), .01, .8))
@sound('fight/beads.kick', -22, 2)
def _(k): return mix((beads(22, .017), 0, .7), (f('whoosh-medium-medium'), 0, .9), (cut(WH, 5 - k), .04, .5))
@sound('fight/beads.hit', -16, 3)
def _(k): return hall(mix((beads(7, .013), 0, .6), (fist(k), 0, .8), (bell([784, 880, 659][k], .9, .7), 0, .4)), .9, .15)
@sound('fight/beads.smash', -12)
def _(k): return hall(mix((beads(16, .014), 0, .6), (smash(0), 0, 1), (bell(392, 2, 1), 0, .55)), 1.4, .2)
@sound('fight/beads.strike', -15)
def _(k): return hall(mix((beads(14, .02), 0, .6), (bell(294, 2.2, .9), .09, .7), (gust(.7, [(0, 400), (.4, 2600), (1, 700)], .8, .3), .06, .7), (choir(147, 1.3, (400, 850, 2500), .15), .08, .35)), 1.4, .22)

# ---------------------------------------------------------------- energy
ZAP = 'magic-textures'
@sound('aura/ignite', -13)
def _(k):
    return hall(mix((f('cinematic-thunder-big')[:int(1.2 * SR)], 0, .5), (f('boom-hit-strong'), 0, .7), (f('zip-out-hard'), 0, .5), (gust(.9, [(0, 220), (.35, 3600), (1, 700)], .7, .18), 0, 1), (flame(.9, 160, 3200, 16) * d.env(.9, .02, .35), .02, .7), (cut(ZAP, 1), .02, .4), (crackle(.7, 70, 2500, 13000, .3), .04, .35), (sub(58, 150, .5), 0, .5)), .9, .12)
def aura_bed(length=4.0):
    """The aura that burns, round and round: a hum of the body, fire that beats ten times a second, sparks, stones that tremble."""
    n = length + .8
    t = d.secs(n)
    rate = 10.5
    beat = .5 + .5 * np.maximum(0, np.sin(2 * np.pi * rate * t)) ** .7
    wob = 1 + .25 * np.sin(2 * np.pi * 1.25 * t)
    fire = raw('b_campfire', .1, n)
    hum = sum(osc(q, n, 'saw', p) * g for q, p, g in ((73.5, 0, .5), (74.25, 1, .5), (110.25, 2, .3), (147, .5, .25), (220.5, 1.6, .12)))
    hum = d.sweep(drive(hum * .7, 2.2), 620 + 380 * np.sin(2 * np.pi * rate * t) + 160 * np.sin(2 * np.pi * .5 * t), 1.4)
    air = band(noise(n), 300, 2600) * beat * wob
    high = band(noise(n), 3500, 12000) * beat ** 3
    zaps = mix(*[(cut(ZAP, pickof([1, 3, 4, 5, 7], i)), n * (i + d.rng.random() * .7) / 9, d.rng.uniform(.25, .6)) for i in range(9)])[:len(t)]
    zaps = np.pad(zaps, (0, len(t) - len(zaps)))
    low = band(noise(n), 28, 95) * (.6 + .4 * beat)
    x = hum * .5 * (.55 + .45 * beat) + air * .5 + high * .16 + zaps * .16 + low * 1.5 + band(fire, 200) * .25 + osc(49, n) * .3
    return loop_of(drive(x * .6, 1.3), length)
@sound('aura/loop', -19)
def _(k):
    x = aura_bed()
    return np.concatenate([x[-int(.25 * SR):], x, x[:int(.35 * SR)]])
@sound('aura/full', -15)
def _(k): return hall(mix((run([523.3, 784, 1174.7, 1568], .04, glass, d=1.6), 0, .5), (bell(587.3, 2, 1), .05, .5), (f('appear-burst'), 0, .5), (gust(.6, [(0, 700), (.3, 6000), (1, 1500)], .8, .2), 0, .6), (choir(294, 1.2, rise=.12), 0, .4), (choir(440, 1.2, rise=.12), 0, .3), (f('boom-hit-soft'), 0, .6)), 1.3, .2)
@sound('aura/off', -25)
def _(k): return mix((gust(.5, [(0, 1700), (1, 260)], .8, .06), 0, .9), (f('digital-power-down')[:int(.5 * SR)] * np.linspace(1, 0, int(.5 * SR)), 0, .12), (crackle(.4, 20, 2500, 9000), .02, .2))
@sound('aura/bolt', -17, 3)
def _(k):
    beam = osc(glide([(0, 1900 - 150 * k), (.25, 620), (1, 150)], .26), shape='saw') * env(.26, .002, .07)
    return mix((drive(beam, 2), 0, .5), (cut(WH, [0, 1, 4][k]), 0, .7), (f('zip-out-hard'), 0, .6), (cut(ZAP, [1, 3, 0][k]), 0, .35), (f('impact-medium-hard'), 0, .6), (sub(170, 60, .18), 0, .5))
@sound('aura/gather', -20)
def _(k):
    n = 1.3
    t = d.secs(n)
    trem = .6 + .4 * np.sin(2 * np.pi * np.cumsum(np.linspace(9, 34, len(t))) / SR)
    ball = (osc(glide([(0, 110), (1, 470)], n), shape='saw') * .4 + osc(glide([(0, 221), (1, 946)], n)) * .5) * trem * np.linspace(.1, 1, len(t))
    return fade(mix((band(ball, 100, 5000), 0, .55), (f('riser-1s-soft'), .08, .5), (gust(n, [(0, 300), (1, 3400)], 1.8, .97), 0, .6), (sparkle(1.2, [659, 880, 1175, 1568, 2093, 2637], 22, .25, 1), .05, .3), (crackle(1.2, 50, 3000, 13000, -.5), 0, .3), (sub(46, 70, 1.2, 1), 0, .25)), .02, .1)
@sound('aura/blast', -10)
def _(k):
    # The cannon kicks at 0.16 s, when the hands open; then the wave runs away.
    n = 1.7
    t = d.secs(n)
    wave = (osc(glide([(0, 260), (.2, 130), (1, 58)], n), shape='saw') + osc(glide([(0, 263), (.2, 131.4), (1, 58.7)], n), shape='saw')) * (.7 + .3 * np.sin(2 * np.pi * 27 * t))
    wave = drive(band(wave, 60, 3800), 2.5) * d.env(n, .012, .5)
    return hall(mix((f('reverse-whoosh-short-strong')[int(.17 * SR):], 0, .5), (f('cinematic-slam-massive')[:int(2 * SR)], .15, .6), (sub(180, 30, .8), .155, .7), (wave, .16, .5), (gust(1.6, [(0, 4600), (.15, 2400), (1, 300)], .7, .06), .15, .8), (flame(1.4, 200, 4000, 20) * d.env(1.4, .02, .5), .17, .5), (cut(ZAP, 4), .16, .35), (raw('b_lightning-1', .02, .9) * d.env(.9, .001, .3), .16, .35)), 1.2, .14)
@sound('aura/burst', -15, 3)
def _(k): return drive(mix((f(['impact-heavy-hard', 'impact-deep-hard', 'impact-heavy-hard'][k]), 0, .8), (cut('impact-hits', [0, 4, 1][k]), 0, .5), (cut(ZAP, [0, 3, 5][k]), 0, .5), (gust(.3, [(0, 4200), (1, 600)], .7, .04), 0, .7), (sub(190, 50, .24), 0, .6), (crackle(.35, 40, 1800, 11000), .01, .35)), 1.4)
@sound('aura/boom', -8, 2)
def _(k):
    return hall(drive(mix((f(['cinematic-slam-massive', 'cinematic-thunder-massive'][k])[:int(3 * SR)], 0, .8), (f('boom-drop-strong')[:int(2.6 * SR)], .01, .6), (raw('b_lightning-2', 1.55 if k else .75, 1.8) * d.env(1.8, .001, .6), 0, .5), (sub(120, 24, 1.3, 2), 0, .7), (band(noise(.2), 800, 9000) * env(.2, .0005, .035), 0, .6), (flame(1.6, 90, 1500, 14) * d.env(1.6, .01, .5), .03, .6), (crackle(1.7, 130, 500, 5000, .7), .1, .4)), 1.3), 1.9, .2)
@sound('aura/clash', -11)
def _(k):
    ring = osc(glide([(0, 2100), (1, 1500)], .8)) * env(.8, .002, .2)
    return hall(mix((cut(ZAP, 4), 0, .6), (cut(ZAP, 5), .09, .6), (cut(ZAP, 7), .2, .4), (smash(1), 0, .7), (ring, 0, .22), (bell(415, 1, 1.6, 3), 0, .3), (gust(.7, [(0, 6000), (1, 500)], .7, .05), 0, .7), (sub(150, 38, .5), 0, .6), (crackle(.8, 120, 2500, 14000, .4), .02, .45)), 1.1, .16)
@sound('aura/back', -14)
def _(k): return hall(mix((bell(1318.5, 1, 1.5, 2), 0, .55), (glass(1975.5, .9), .01, .4), (cut('sword-clash', 2), 0, .35), (f('impact-medium-hard'), 0, .7), (osc(glide([(0, 380), (1, 1700)], .32), shape='saw') * env(.32, .02, .12), .02, .3), (cut(WH, 0), .04, .9), (f('zip-out-hard'), .02, .6)), .9, .15)
@sound('aura/rush', -18, 2)
def _(k): return mix((f(['zip-out-hard', 'zip-in-hard'][k]), 0, .5), (cut(WH, [1, 0][k]), 0, .9), (f('whoosh-fast-hard'), .01, .8), (sub(66, 150, .16, 1.4), 0, .5), (band(noise(.03), 2000, 12000) * env(.03, .0005, .006), 0, .5), (crackle(.2, 14, 3000, 12000), .02, .25))

# ---------------------------------------------------------------- special moves: 0.7 s to gather, then the blow
RISE, LAND = {}, {}
def special(voice, rise_db, land_db):
    def add(cls):
        SOUNDS[f'special/{voice}.rise'] = (rise_db, 1, lambda k: fade(cls.rise()[:int(.74 * SR)], .004, .03))
        SOUNDS[f'special/{voice}.land'] = (land_db, 1, lambda k: cls.land())
        return cls
    return add
def under(k=1, tail=2.2): return mix((f('cinematic-slam-massive')[:int(tail * SR)], 0, .6 * k), (sub(110, 27, 1.1, 2), 0, .7 * k), (smash(2), 0, .6 * k))
@special('ofuda', -18, -10)
class _:
    def rise(): return mix(*[(shift(band(cut('page-turn', 1 + i % 6), 700)[:int(.12 * SR)], 1 + i * .035), i * .05, .35 + i * .05) for i in range(13)], (gust(.72, [(0, 700), (1, 4600)], .9, .95), 0, .6), (raw('b_drum-rim', 0, .4), .58, .6))
    def land(): return hall(mix((raw('b_drum-rim'), 0, 1), (wood(980, .25, 1.4), 0, .6), (under(), 0, .9), (sum(band(cut('page-turn', 3), 900)[:int(.5 * SR)] for _ in range(1)), .06, .4), (crackle(.8, 60, 1500, 9000), .05, .3), (bell(147, 2.2, .6), .02, .4)), 1.5, .2)
@special('petals', -19, -12)
class _:
    def rise(): return hall(mix((run([D4 * 2 ** (s / 12) for s in (0, 2, 5, 7, 9, 12, 14, 17, 19)], .072, d=1.2, bright=.85), 0, .8), (gust(.9, [(0, 500), (1, 2800)], .9, .8), 0, .6)), .6, .15)
    def land(): return hall(mix((gust(1.7, [(0, 800), (.25, 3000), (1, 600)], .7, .15, .55), 0, .8), (under(.75), 0, .8), (run([SAK[10], SAK[8], SAK[7], SAK[5], SAK[3]], .1, d=1.6, bright=.9), .08, .6), (sparkle(1.5, SAK[5:], 26, .5, -1), .1, .25), (f('shimmer-long-soft'), .05, .3)), 1.8, .26)
@special('fireflies', -20, -12)
class _:
    def rise(): return mix((sparkle(.72, [1175, 1319, 1568, 1760, 2093, 2637, 3136], 34, .22, 1), 0, .8), (choir(392, .75, rise=.95), 0, .3), (f('riser-1s-soft')[int(.32 * SR):], 0, .35))
    def land(): return hall(mix((sparkle(1.6, [1175, 1319, 1568, 1760, 2093, 2637, 3136], 60, .5, -1), 0, .5), (f('shimmer-long-bright'), 0, .5), (under(.7), 0, .8), (glass(1175, 2), 0, .5), (choir(587, 1.7, rise=.08), 0, .3), (choir(440, 1.7, rise=.08), 0, .25), (f('appear-burst'), 0, .5)), 1.8, .26)
@special('foxfire', -18, -10)
class _:
    def rise(): return mix(*[(shift(flame(.2, 220, 2600, 20) * env(.2, .01, .06), .8 + i * .07), i * .072, .5 + i * .06) for i in range(9)], *[(sub(70 + i * 9, 50 + i * 6, .1, 1), i * .072, .25) for i in range(9)], (osc(glide([(0, 520), (.5, 1150), (1, 760)], .7)) * np.interp(np.linspace(0, 1, int(.7 * SR)), [0, .3, 1], [0, 1, .2]) * (1 + .3 * np.sin(2 * np.pi * 7 * d.secs(.7))), 0, .1), (choir(233, .74, (520, 1000, 2600), .9), 0, .22))
    def land(): return hall(mix((flame(1.9, 110, 3400, 13) * d.env(1.9, .01, .6), 0, .9), (under(.95), 0, .9), (gust(1.3, [(0, 3400), (1, 260)], .7, .05), 0, .7), (choir(233, 1.5, (520, 1000, 2600), .1), 0, .3), (raw('b_campfire', .2, 1.8) * d.env(1.8, .05, .8), .1, .3), (f('cinematic-thunder-big')[:int(2 * SR)], 0, .35)), 1.7, .2)
@special('sun', -19, -10)
class _:
    def rise(): return mix(*[(choir(q, .76, rise=.96), 0, .3) for q in (147, 220, 294, 440)], (gust(.74, [(0, 1500), (1, 8000)], 1, .97), 0, .45), (f('riser-1s-strong')[int(.3 * SR):], 0, .3), (sparkle(.7, [1175, 1760, 2349, 3520], 16, .3, 1), 0, .25))
    def land(): return hall(mix((bell(147, 3.6, 1), 0, .8), (bell(220, 3, .9), .01, .4), *[(choir(q, 2.4, rise=.06), 0, .24) for q in (147, 220, 294, 370, 440)], (under(.95), 0, .9), (f('shimmer-long-bright'), 0, .35), (gust(1.5, [(0, 8000), (1, 1200)], .7, .04), 0, .45)), 2, .26)
@special('thunder', -17, -7)
class _:
    def rise(): return mix(*[(cut(ZAP, pickof([1, 3, 4, 5, 7, 2], i)), i * .085 + d.rng.random() * .02, .35 + i * .08) for i in range(8)], (osc(glide([(0, 55), (1, 118)], .74), shape='saw') * np.linspace(.2, 1, int(.74 * SR)), 0, .25), (f('riser-1s-strong')[int(.3 * SR):], 0, .3))
    def land(): return mix((raw('b_lightning-1', 0, 5) * d.env(5, .001, 2), 0, .9), (raw('b_lightning-2', .75, 4) * d.env(4, .001, 1.6), .03, .6), (band(noise(.12), 1500, 15000) * env(.12, .0003, .018), 0, .9), (sub(105, 24, 1.6, 2.2), 0, .8), (smash(0), 0, .5), (f('cinematic-thunder-massive'), .02, .5))
@special('rift', -17, -9)
class _:
    def rise(): return fade(mix((osc(glide([(0, 2600), (1, 190)], .74), shape='saw') * (.6 + .4 * np.sign(np.sin(2 * np.pi * 31 * d.secs(.74)))), 0, .16), (osc(glide([(0, 1830), (1, 131)], .74), shape='saw'), 0, .12), (gust(.74, [(0, 6500), (1, 380)], 3, .9), 0, .8), (f('reverse-whoosh-medium-strong')[:int(.72 * SR)], 0, .5), (choir(104, .74, (380, 800, 2300), .95), 0, .3)), .01, .01)
    def land(): return hall(mix((cut('sword-clash', 5), 0, .7), (shift(cut('sword-clash', 1), .6), 0, .5), (cut(WH, 0), 0, 1), (gust(.5, [(0, 900), (.2, 9000), (1, 1200)], .9, .2), 0, .9), (under(1), .02, 1), (f('cinematic-metal-massive')[:int(2.4 * SR)], .01, .6), (choir(98, 1.8, (380, 800, 2300), .06), .02, .4), (choir(104, 1.8, (380, 800, 2300), .06), .02, .3)), 1.8, .22)
@special('dragon', -17, -8)
class _:
    def rise(): return mix((band(raw('b_stream', .2, .9), 60, 3000) * np.linspace(1, .5, int(.9 * SR)), 0, .5), (gust(.76, [(0, 2600), (1, 160)], .8, .4), 0, .8), (sub(38, 70, .74, 1.4), 0, .5), (fade(shift(raw('b_monster-growl', 6.4, 1), .8), .2, .1), 0, .5))
    def land():
        roar = shift(raw('b_monster-growl', 6.42, 2.9), .72)
        wave = band(noise(2.8), 90, 5200) * np.interp(np.linspace(0, 1, int(2.8 * SR)), [0, .04, .2, .5, 1], [0, 1, .7, .4, 0]) ** 1.3
        drops = mix(*[(shift(f('props-drip'), d.rng.uniform(.8, 2)), .6 + d.rng.random() * 1.5, d.rng.uniform(.1, .4)) for _ in range(12)])
        return hall(mix((roar, .03, .9), (wave, 0, .5), (shift(f('props-splash'), .55), 0, .8), (under(.9), 0, .9), (drops, 0, .3), (band(raw('b_stream', .3, 3), 300) * d.env(3, .3, 1), .2, .4)), 1.8, .2)
@special('will', -17, -7)
class _:
    def rise(): return fade(mix((f('reverse-whoosh-medium-strong')[int(.02 * SR):int(.72 * SR)], 0, .6), *[(osc(q, .72, 'saw') * np.linspace(0, 1, int(.72 * SR)) ** 2, 0, .2) for q in (55, 58.3, 82.4, 110)], (gust(.72, [(0, 140), (1, 4200)], 1, .98), 0, .8), (choir(110, .72, (350, 700, 2400), .97), 0, .35)), .01, .004)
    def land():
        # Nothing for a breath, then the sky comes down.
        stones = mix(*[(cut('footstep-stone', i % 12), .15 + d.rng.random() * 1.6, d.rng.uniform(.15, .6)) for i in range(16)])
        return hall(mix((f('cinematic-slam-massive'), 0, .9), (f('bass-sub-drop-long')[:int(3.2 * SR)], 0, .9), (sub(98, 20, 2.2, 2.6), 0, .9), (smash(1), 0, .7), (f('bass-rumble-long')[:int(3 * SR)] * d.env(3, .1, 1.2), .1, .7), (stones, .05, .5), (gong(.55)[:int(3 * SR)] * d.env(3, .002, 1), 0, .3), (choir(55, 2.4, (350, 700, 2400), .06), 0, .4), (osc(glide([(0, 1480), (1, 1390)], 1.4)) * env(1.4, .1, .5), .1, .04)), 2, .18)

@special('abyss', -17, -8)
class _:
    # A bell that rings backwards, wood that groans far above; then five floors that come down one after the other, and the well that drinks them.
    def rise(): return fade(mix((bell(110, 1.4, .8)[:int(.74 * SR)][::-1], 0, .5), (choir(220, .74, (420, 900, 2500), .96), 0, .28), (shift(raw('b_chest-open', 0, 1.2), .62)[:int(.7 * SR)], 0, .5), (gust(.74, [(0, 3800), (1, 260)], 1.2, .9), 0, .6), (osc(glide([(0, 880), (1, 196)], .74)) * np.linspace(.1, 1, int(.74 * SR)), 0, .10)), .01, .008)
    def land():
        floors = mix(*[(mix((wood(210 - 22 * i, .4, .9), 0, .9), (cut('impact-hits', [6, 2, 7, 6, 2][i]), 0, .6), (crackle(.25, 40, 700, 5000, 1.2), 0, .4)), .02 + i * .13, .95 - .11 * i) for i in range(5)])
        drain = shift(raw('a_bubbles', .4, 1.6), .55) * d.env(int(1.6 * SR / .55) / SR, .3, 1.0)[:len(shift(raw('a_bubbles', .4, 1.6), .55))]
        return hall(mix((under(1), 0, .95), (floors, 0, .8), (bell(110, 3.2, 1.1), 0, .7), (bell(73.4, 3.4, .8), .02, .5), (gust(2, [(0, 2600), (.3, 700), (1, 140)], .8, .05, .5), .05, .8), (choir(110, 2, (380, 800, 2300), .08), .05, .3), (drain, .5, .3)), 2, .22)
# ---------------------------------------------------------------- the Upside-down Pagoda
@sound('abyss/open', -15)
def _(k): return hall(mix((shift(raw('b_chest-open', 0, 3), .6), 0, .6), (bell(110, 3.6, .9), .15, .8), (bell(164.8, 3, .6), .5, .35), (gust(2.4, [(0, 160), (.5, 900), (1, 220)], .8, .5, .5), 0, .7), (choir(110, 2.6, (380, 800, 2300), .5), .2, .3), (sub(70, 34, 1.6), .15, .5)), 2.4, .3)
@sound('abyss/floor', -18)
def _(k): return hall(mix((raw('b_drum-center-loud')[:int(1.5 * SR)], 0, .8), (wood(440, .2, 1), .22, .4), (wood(440, .2, 1), .36, .5), (run([SAK[1], SAK[3], SAK[4]], .11, bright=.5), .3, .45), (gust(1.2, [(0, 300), (.4, 1500), (1, 400)], .8, .3), 0, .4)), 1.6, .24)
@sound('abyss/clear', -18)
def _(k): return hall(mix((run([SAK[3], SAK[5], SAK[7], SAK[8]], .09, d=1.6), 0, .9), (bell(SAK[3], 2.4, .7), .30, .45), (taiko(72, .9, .6), .30, .5), (choir(SAK[3], 1.6, (500, 900, 2400), .3), .2, .2)), 1.7, .24)
@sound('abyss/warn', -24, 2)
def _(k): return fade(mix((glass([1480, 1320][k], .35), 0, .5), (gust(.3, [(0, 900), (1, 3400)], 1.2, .8), 0, .8), (osc(glide([(0, 300), (1, 620)], .26)) * env(.26, .18, .05), 0, .25)), .003, .06)
@sound('abyss/burst', -15, 3)
def _(k): return hall(mix((flame(.7, 160, 3200, 14) * env(.7, .004, .2), 0, .8), (cut('impact-hits', [6, 2, 7][k]), 0, .7), (sub(120, 42, .4), 0, .6), (crackle(.4, 80, 900, 7000, 1.4), .02, .4)), .8, .12)
@sound('abyss/slam', -11, 3)
def _(k): return hall(mix((smash(k), 0, .8), (sub(92, 28, .8, 2), 0, .8), (cut('footstep-stone', 2 + k), .05, .5), (cut('footstep-stone', 6 + k), .13, .35), (crackle(.5, 70, 500, 4500, 1.3), .02, .5)), 1.1, .15)
@sound('abyss/water', -14, 2)
def _(k): return hall(mix((raw(['a_splash2', 'a_splash3'][k], .03, 1.3) * env(1.3, .004, .4), 0, .9), (shift(f('props-splash'), .6), 0, .6), (gust(1.1, [(0, 2600), (1, 200)], .7, .08), 0, .5), (sub(85, 36, .5), 0, .4)), 1.1, .16)
@sound('abyss/beam', -17)
def _(k): return hall(mix((osc(glide([(0, 196), (.2, 392), (1, 370)], 1.1), shape='saw') * env(1.1, .05, .5), 0, .12), (gust(1.1, [(0, 900), (.3, 5200), (1, 1800)], 2, .1), 0, .8), (choir(392, 1.1, (700, 1500, 3000), .1), 0, .3)), 1, .16)
@sound('abyss/thunder', -11, 2)
def _(k): return mix((raw(['b_lightning-1', 'b_lightning-2'][k], [0, .75][k], 2.4) * env(2.4, .001, .7), 0, .9), (sub(100, 30, .8, 2), 0, .5))
@sound('abyss/fall', -17)
def _(k):
    # Boards that give way and drop into the void.
    return hall(mix(*[(shift(cut('footstep-stone', i), .7), i * .06, .6 - i * .06) for i in range(5)], (wood(260, .3, 1.2), 0, .9), (wood(190, .35, 1), .10, .8), (gust(1.3, [(0, 1600), (1, 160)], .8, .1), .12, .7)), 1.4, .3)
@sound('abyss/crack', -24, 3)
def _(k): return mix((wood([330, 290, 370][k], .16, 1.6), 0, .8), (crackle(.18, 26, 700, 6000, 1), 0, .6), (cut('footstep-stone', 3 + k), .02, .4))
@sound('abyss/foe', -21, 3)
def _(k):
    # Something that wakes up in the dark.
    v = [lambda: shift(animal('cavy2', .3, .5, 200), .5), lambda: shift(animal('kinka', .4, .5, 300), .42), lambda: shift(animal('gecker', .5, .5, 200), .6)][k]()
    return hall(mix((f('appear-poof'), 0, .5), (growl(v, 34, .5), .04, .7), (flame(.4, 200, 1800, 10) * env(.4, .03, .12), 0, .4)), 1.1, .26)
@sound('abyss/gone', -21, 3)
def _(k): return hall(mix((f(['appear-dissolve', 'appear-poof', 'appear-dissolve'][k]), 0, .6), (sparkle(.7, [SAK[8], SAK[7], SAK[5]], 14, .4, -1), 0, .4), (choir([294, 262, 330][k], .8, (520, 1000, 2600), .05), 0, .25), (wood(300, .14, .8), 0, .4)), 1.3, .26)
def roars(name):
    b = {
        'kappa': lambda: mix((growl(shift(animal('gecker', .4, 1.0, 150), .42), 26, .7), 0, .9), (shift(raw('a_bubbles', .3, 1.2), .7), .1, .7), (raw('a_splash3', .03, .8) * env(.8, .004, .3), 0, .4)),
        'nurikabe': lambda: mix((drive(shift(raw('b_monster-growl', 0, 1.4), .5), 1.6), 0, .8), *[(shift(cut('footstep-stone', i), .5), i * .17, .7) for i in range(7)], (f('bass-rumble-short'), 0, .7)),
        'bakeneko': lambda: mix((growl(shift(animal('cat', .1, .9, 150), .5), 38, .6), 0, 1), (shift(animal('cat3', .2, .8, 200), .62), .25, .6), (flame(1.2, 200, 2600, 14) * env(1.2, .2, .5), .1, .4)),
        'jorogumo': lambda: mix((choir(311, 1.8, (900, 1700, 3200), .2), 0, .5), (choir(330, 1.8, (900, 1700, 3200), .3), .05, .4), (crackle(1.4, 150, 2200, 9000, .1), 0, .4), (growl(shift(animal('fox3', 10.85, .46, 380), .45), 40, .6), .15, .5), (sub(90, 45, 1), 0, .4)),
        'tengu': lambda: mix((growl(shift(animal('crane2', 14.3, .85, 400), .55), 30, .5), 0, .9), (gust(1.8, [(0, 400), (.4, 2800), (1, 600)], .8, .3, .5), 0, .8), (raw('b_drum-center-loud')[:int(1.2 * SR)], .02, .7), (raw('a_wings', .2, .62), .5, .5)),
        'umibozu': lambda: mix((growl(animal('whale', 5.75, 2.4, 60, .8, k=.8), 14, .4), 0, 1), (band(noise(2.6), 60, 900) * env(2.6, .5, 1), 0, .6), (sub(60, 26, 1.8), .1, .6), (shift(raw('a_bubbles', .3, 1.5), .6), .4, .4)),
        'oni': lambda: mix((drive(animal('lion2', 11.35, 1.5, 60, .8, k=.72), 1.6), 0, .9), (shift(raw('b_monster-growl', 0, 1.6), .8), 0, .6), (raw('b_drum-center-loud')[:int(1.2 * SR)], 0, .6)),
    }[name]()
    return hall(mix((b, 0, 1), (sub(70, 34, 1), 0, .3)), 1.9, .24)
for _n in ('kappa', 'nurikabe', 'bakeneko', 'jorogumo', 'tengu', 'umibozu', 'oni'):
    SOUNDS[f'abyss/{_n}'] = (-13, 1, lambda k, n=_n: roars(n))
@sound('abyss/exposed', -16)
def _(k): return hall(mix((bell(880, 1.4, 1.4), 0, .6), (glass(1760, 1.2), .02, .5), (run([SAK[8], SAK[10]], .06, glass, d=1), .05, .5), (cut('sword-clash', 2), 0, .3)), 1.1, .2)
@sound('abyss/down', -17)
def _(k): return hall(mix((raw('b_drum-center-loud')[:int(1 * SR)], 0, .8), (koto(D4 / 2, 1.8, .3, -.03), .05, .8), (koto(D4 / 2 * 2 ** (1 / 12), 1.8, .3, -.03), .20, .6), (gust(1, [(0, 1200), (1, 180)], .8, .1), 0, .4)), 1.6, .24)
@sound('abyss/lift', -18)
def _(k): return hall(mix((run([SAK[2], SAK[4], SAK[5], SAK[7], SAK[8]], .06, d=1.4), 0, .8), (choir(SAK[2] * 2, 1.4, rise=.3), 0, .25), (sparkle(.9, [SAK[8] * 2, SAK[10] * 2], 18, .4, 1), .1, .3)), 1.4, .24)
@sound('abyss/pick', -20)
def _(k): return hall(mix((band(cut('page-turn', 2), 600)[:int(.4 * SR)], 0, .8), (raw('b_drum-rim', 0, .5), .08, .7), (glass(SAK[8], 1), .08, .4), (flame(.5, 300, 2600, 12) * env(.5, .05, .15), .1, .3)), 1, .2)
@sound('abyss/unison', -12)
def _(k): return hall(mix((bell(D4, 2.6, 1.2), 0, .7), (bell(D4 * 1.5, 2.2, 1), .01, .5), (smash(0), 0, .7), (f('whoosh-fast-hard'), 0, .5), (sparkle(1, SAK[7:], 26, .4, -1), .03, .3)), 1.5, .22)
@sound('abyss/won', -14)
def _(k): return hall(mix((raw('b_gong-1')[:int(4 * SR)] * d.env(4, .001, 1.6), 0, .6), (run([SAK[0], SAK[2], SAK[3], SAK[5], SAK[7], SAK[8], SAK[10]], .12, d=2.2), .15, .9), *[(choir(q, 3, rise=.25), .5, .22) for q in (147, 220, 294, 440)], *[(taiko(66, 1, .8), .95 + i * .16, .5) for i in range(3)], (sparkle(2.4, SAK[6:], 40, .5, 1), .9, .3)), 2.4, .28)
@sound('abyss/lost', -17)
def _(k): return hall(mix((run([SAK[4] / 2, SAK[2] / 2, SAK[1] / 2, SAK[0] / 2], .3, d=2.4, bright=.35), 0, .8), (bell(110, 3.6, .7), .9, .6), (choir(110, 2.6, (380, 800, 2300), .4), .6, .25), (gust(2.6, [(0, 700), (1, 130)], .8, .3), .3, .5)), 2.4, .32)
def pitbed(k):
    n = 12.7
    low = band(noise(n), 40, 190) * (1 + .5 * np.sin(2 * np.pi * d.secs(n) / 6)) + band(noise(n), 260, 900) * .22 * (1 + .7 * np.sin(2 * np.pi * d.secs(n) / 4 + 1))
    drone = sum(osc(q, n) * a for q, a in ((55, .12), (82.5, .07), (110.4, .05), (164.8, .02)))
    drops = mix((np.zeros(int(n * SR)), 0, 1), *[(hall(shift(f('props-drip'), [.7, 1.1, .85, .6][i]), 1.6, .5), [1.3, 4.6, 7.9, 10.1][i], .10) for i in range(4)])[:int(n * SR)]
    x = loop_of(low + drone + drops, 12.0, .6)
    return np.concatenate([x[-int(.2 * SR):], x, x[:int(.2 * SR)]])
SOUNDS['abyss/bed.loop'] = (-27, 1, pitbed)

# ---------------------------------------------------------------- games on the island
@sound('isle/toss', -25, 2)
def _(k): return mix((cut(WH, [4, 6][k]), 0, .9), (f('foley-fabric-slide'), 0, .3))
@sound('isle/splat', -20, 3)
def _(k): return mix((crackle(.26, 120, 900, 6000, 1.6), 0, .8), (cut('footstep-grass', k + 1), 0, .7), (f(['pop-large-bubble', 'pop-medium-bubble', 'pop-large-out'][k]), 0, .5), (f('impact-medium-soft'), 0, .8), (sub(150, 65, .14), 0, .4))
@sound('isle/tag', -19)
def _(k): return hall(mix((f('click-clap-medium'), 0, .8), (raw('b_drum-rim', 0, .4), 0, .5), (run([SAK[6], SAK[8]], .08, d=1, bright=.9), .03, .8), (glass(SAK[8] * 2, .8), .1, .3)), .8, .14)
@sound('isle/found', -19)
def _(k): return hall(mix((f('appear-poof'), 0, .7), (run([SAK[5], SAK[7], SAK[8], SAK[10]], .06, d=1.2, bright=.85), .05, .8), (raw('b_drum-center-soft', 0, 1), 0, .5), (f('shimmer-short-bright'), .2, .3)), .9, .16)
@sound('isle/wrong', -22)
def _(k): return hall(mix((wood(196, .3, .5), 0, .8), (wood(147, .4, .5), .18, .9), (koto(D4 / 2, 1, .2, -.02), 0, .4), (koto(D4 / 2 * .944, 1.2, .2, -.02), .18, .5)), .7, .12)
@sound('isle/veil', -22)
def _(k): return hall(mix((f('appear-dissolve'), 0, .7), (sparkle(.8, [SAK[8] * 2, SAK[10] * 2, SAK[9] * 2], 20, .5), 0, .5), (gust(.8, [(0, 700), (.4, 4500), (1, 1500)], .8, .3), 0, .5)), 1.3, .25)
def ghost():
    n = 2.4
    t = d.secs(n)
    wob = 1 + .018 * np.sin(2 * np.pi * 5.1 * t) * np.linspace(.3, 1, len(t))
    base = glide([(0, 330), (.25, 520), (.55, 470), (.8, 390), (1, 260)], n) * wob
    v = osc(base) + osc(base * 2) * .25 + osc(base * 1.007) * .7
    e = np.interp(np.linspace(0, 1, len(t)), [0, .2, .6, 1], [0, 1, .8, 0])
    return mix((v * e, 0, .5), (d.sweep(noise(n), base * 2, 6) * e, 0, .8), (choir(262, n, (420, 850, 2500), .4), 0, .35))
@sound('isle/spook', -20)
def _(k): return hall(ghost(), 2.4, .5, 3600)
@sound('isle/hint', -30)
def _(k): return hall(glass(SAK[8] * 2, .9), 1.2, .3)
@sound('isle/move', -18)
def _(k): return fade(mix((f('bass-rumble-short'), 0, .9), (band(noise(1.4), 60, 700) * np.interp(np.linspace(0, 1, int(1.4 * SR)), [0, .3, 1], [0, 1, 0]), 0, .6), *[(cut('footstep-stone', i), .05 + i * .1, .3) for i in range(11)], (raw('b_drum-center-soft'), 1.15, .7)), .01, .2)
@sound('isle/lit', -22)
def _(k): return mix((cut(ZAP, 6), 0, .8), (crackle(.7, 170, 2800, 14000, -.1), .06, .7), (glass(SAK[8], .5), .05, .25))
@sound('isle/fuse', -28, 3)
def _(k): return mix((crackle(.12, 40, 3000, 14000, .2), 0, .8), (wood(1250 + 40 * k, .06, .4), 0, .5))
@sound('isle/boom', -9)
def _(k): return hall(mix((smash(0), 0, .7), (f('cinematic-slam-big'), 0, .7), (sub(120, 34, .7, 2), 0, .7), (rocket(1, .52), .1, .35), (flower(1), .62, 1)), 1.8, .2)

# ---------------------------------------------------------------- the sky and the courses
@sound('sky/boing', -19, 2)
def _(k):
    n = .75
    t = d.secs(n)
    base = glide([(0, 95), (.12, 330), (.3, 230), (1, 205)], n) * (1 + .22 * np.exp(-t * 5) * np.sin(2 * np.pi * 13 * t)) * (1 + .06 * k)
    return mix((drive(osc(base) + .3 * osc(base * 2) + .12 * osc(base * 3), 1.4) * d.env(n, .005, .17), 0, .8), (shift(f('move-spring'), .8), 0, .35), (f('pop-large-bubble'), 0, .5), (f('whoosh-medium-soft'), .06, .5), (sub(80, 50, .2), 0, .4))
@sound('sky/wind', -20)
def _(k): return hall(mix((gust(2.6, [(0, 280), (.35, 1500), (1, 700)], .7, .25, .5), 0, 1), (gust(2.4, [(0, 900), (.5, 3600), (1, 1700)], 1.2, .4, .6), .15, .5), (f('whoosh-slow-hard'), 0, .6), (run([SAK[5], SAK[7], SAK[8], SAK[10]], .11, glass, d=1.4), .15, .22), (choir(294, 2, rise=.4), .1, .18)), 1.6, .24)
@sound('sky/crack', -20)
def _(k): return mix((raw('b_chest-open', 7.45, .3), 0, .6), (wood(330, .12, 1.6), 0, .8), (crackle(.1, 26, 900, 6000, 1), 0, .8), (wood(410, .1, 1.6), .12, .6), (crackle(.12, 30, 1200, 8000, 1), .12, .6))
@sound('sky/lantern', -21)
def _(k): return hall(mix((flame(.5, 200, 2600, 12) * env(.5, .02, .14), 0, .5), (koto(SAK[7], 1.3, .8), .04, .7), (koto(SAK[10], 1.5, .8), .13, .8), (glass(SAK[10], 1.4), .13, .4)), 1.1, .2)
@sound('sky/fall', -21)
def _(k): return mix((osc(glide([(0, 700), (1, 190)], .5)) * env(.5, .02, .2), 0, .25), (gust(.65, [(0, 2600), (1, 400)], 1, .2), 0, .8), (f('appear-poof'), .36, .7), (cut('land', 1), .4, .4))
@sound('sky/roof', -20)
def _(k): return mix((cut('land', 0), 0, .7), *[(glass(d.rng.uniform(700, 1300), .12) + 0, .005 + i * .021, d.rng.uniform(.2, .5)) for i in range(7)], (cut('footstep-stone', 6), 0, .8), (sub(115, 60, .16), 0, .5))
@sound('sky/start', -20)
def _(k): return hall(mix((raw('b_drum-center-soft', 0, 1.2), 0, .7), (koto(SAK[5], 1.2, .85), .02, .7), (koto(SAK[8], 1.4, .85), .12, .8), (raw('b_drum-rim', 0, .4), .12, .35)), .9, .15)
@sound('sky/ring', -20)
def _(k): return hall(mix((f('whoosh-fast-medium'), 0, .7), (run([SAK[5], SAK[8], SAK[10]], .05, glass, d=1.2), .02, .6), (run([SAK[5], SAK[8], SAK[10]], .05, d=1, bright=.9), .02, .5)), 1, .18)
@sound('sky/goal', -16)
def _(k): return hall(mix((run([SAK[0], SAK[3], SAK[5], SAK[7], SAK[8], SAK[10]], .08, d=1.8, bright=.85), 0, .8), (raw('b_drum-center-loud'), .42, .8), (raw('b_drum-center-loud'), 0, .4), (bell(SAK[0], 3, .9), .42, .6), (choir(SAK[0], 2.2, rise=.1), .4, .3), (choir(SAK[3], 2.2, rise=.1), .4, .25), (choir(SAK[5], 2.2, rise=.1), .4, .2), (f('celebration-popper'), .42, .3), (f('shimmer-long-sparkle'), .45, .2)), 1.7, .22)
@sound('sky/put', -23, 2)
def _(k): return mix((wood([330, 370][k], .2, .8), 0, .9), (cut('ui-tactile', 1), 0, .5), (glass(SAK[8], .5), .04, .2))
@sound('sky/take', -24)
def _(k): return mix((wood(420, .1, .6), 0, .6), (f('pop-medium-out'), .02, .8), (f('swipe-fast-soft'), 0, .5))
@sound('sky/bell', -14)
def _(k): return hall(mix((bell(98, 5.6, .85, .5), 0, 1), (bell(196, 3.4, .5, .8), 0, .3), (wood(150, .3, .3), 0, .5), (sub(98, 92, .5, 1), 0, .3)), 2.2, .22)[:int(6 * SR)]

# ---------------------------------------------------------------- together
@sound('together/taiko.low', -13, 2)
def _(k): return mix((shift(raw('b_drum-center-loud'), .84 + .03 * k), 0, 1), (taiko(62, 1.3), 0, .5))
@sound('together/taiko.high', -14, 2)
def _(k): return mix((raw('b_drum-edge-loud', 0, 1.6), 0, .7), (shift(raw('b_drum-center-loud'), 1.12 + .03 * k), 0, .7), (taiko(88, .9), 0, .3))
@sound('together/chime', -26, 3)
def _(k): return hall(mix(*[(glass(q * (1 + d.rng.uniform(-.004, .004)), 1.9), at, g) for q, at, g in [[(2349, 0, .9), (3136, .16, .6)], [(2637, 0, .8), (2349, .13, .7), (3520, .33, .4)], [(3136, 0, .7), (2637, .11, .7), (2349, .27, .6), (3136, .52, .3)]][k]]), 1.4, .22)
@sound('together/feed', -29, 2)
def _(k): return mix(*[(shift(f('props-drip'), d.rng.uniform(1.4, 2.4))[:int(.2 * SR)], .02 + i * .055 * d.rng.uniform(.6, 1.4), d.rng.uniform(.3, .9)) for i in range(6)])
def splash(k, big=1.0):
    x = shift(f('props-splash'), [1, 1.14, .88][k % 3] / big ** .3)
    real = shift(raw('a_splash2' if k % 2 else 'a_splash3', .03, .5 * big), 1.25 / big ** .3)
    return mix((x, 0, .7), (fade(real * env(len(real) / SR + .001, .003, .16 * big)[:len(real)], .001, .2 * big), 0, .55), (band(noise(.4 * big), 700, 7000) * env(.4 * big, .008, .09 * big), .01, .3), *[(shift(f('props-drip'), d.rng.uniform(1, 2.2))[:int(.3 * SR)], .12 + d.rng.random() * .5 * big, d.rng.uniform(.1, .35)) for _ in range(int(5 * big))])
@sound('together/splash', -23, 3)
def _(k): return splash(k)
@sound('together/coin', -26)
def _(k): return mix((osc(987.8, .07, 'square') * env(.07, .002, .05), 0, .5), (osc(1318.5, .3, 'square') * env(.3, .002, .08), .06, .5), (f('money-coin-drop')[:int(.4 * SR)], .03, .4))
@sound('together/miss', -24)
def _(k): return mix((osc(glide([(0, 250), (1, 82)], .36), shape='square') * env(.36, .002, .16), 0, .5), (f('impact-medium-soft'), 0, .6))
@sound('together/clap', -14, 2)
def _(k): return hall(mix((f(['click-clap-firm', 'click-clap-medium'][k]), 0, 1), (cut('impact-hits', 5), 0, .5), (band(noise(.05), 900, 5000) * env(.05, .0005, .01), .001, .6), (glass(SAK[10], 1), .05, .14)), .8, .14)
@sound('together/friend', -22)
def _(k): return hall(mix((run([SAK[5], SAK[7], SAK[10]], .11, d=1.5, bright=.7), 0, .8), (run([SAK[5] * 2, SAK[8] * 2], .22, glass, d=1.5), 0, .25)), 1.2, .22)
@sound('together/throw', -19)
def _(k): return mix((shift(cut(WH, 5), .8), 0, 1), (f('foley-fabric-slide'), 0, .5), (osc(glide([(0, 170), (1, 520)], .32)) * env(.32, .05, .12), 0, .2), (f('whoosh-medium-hard'), .02, .6))
@sound('together/sit', -28)
def _(k): return mix((f('foley-fabric-slide'), 0, .8), (f('foley-fabric-touch'), .1, .7), (f('impact-light-soft'), .12, .6))

# ---------------------------------------------------------------- fishing on foot, treasure
@sound('shore/cast', -23)
def _(k):
    reel = mix(*[(wood(1500 + 9 * i, .018, 1.5), .16 + .4 * (i / 26) ** 1.35, .5 - .012 * i) for i in range(26)])
    return mix((cut(WH, 0), 0, .8), (f('swish-hard'), .05, .7), (reel, 0, .3), (gust(.5, [(0, 1500), (1, 4200)], 1.6, .3), .1, .25))
@sound('shore/plop', -22, 2)
def _(k): return mix((shift(f('pop-large-bubble'), .72 + .06 * k), 0, .8), (splash(k, .6), .01, .5), (shift(f('props-drip'), .8), .03, .6))
@sound('shore/bite', -18)
def _(k): return hall(mix((shift(f('pop-large-bubble'), .66), 0, .9), (splash(1, .5), 0, .5), (shift(f('pop-large-bubble'), .72), .13, .9), (splash(2, .5), .13, .5), (bell(SAK[9], .9, .7), .05, .35), (bell(SAK[10], 1, .7), .15, .4)), .8, .12)
@sound('shore/tug', -17, 2)
def _(k):
    clicks = mix(*[(wood(1150, .02, 1.6), i * .017, .5) for i in range(20)])
    return mix((clicks, 0, .5), (raw('b_chest-open', 7.5 + .3 * k, .4), 0, .5), (splash(k, .9), 0, .8), (osc(glide([(0, 92), (1, 150)], .4), shape='saw') * env(.4, .05, .15), 0, .14), (sub(80, 60, .25), 0, .4))
@sound('shore/ok', -22)
def _(k): return mix(*[(wood(900 + 140 * i, .04, 1.4), i * .035, .6) for i in range(5)], (koto(SAK[7], .8, .8), .02, .5))
@sound('shore/slip', -23)
def _(k): return mix((osc(glide([(0, 420), (1, 130)], .3)) * env(.3, .01, .12), 0, .4), (splash(1, .5), .02, .6), (koto(SAK[1], .7, .3, .06), 0, .4))
def caught(n):
    notes = [SAK[i] for i in (3, 5, 7, 8, 10, 9)][:3 + n] if n < 3 else [SAK[3], SAK[5], SAK[7], SAK[8], SAK[9], SAK[10]]
    out = [(splash(n, 1.4 + .3 * n), 0, .9), (run(notes, .085, d=1.6, bright=.8), .34, .75), (raw('b_drum-center-soft'), .34, .5)]
    if n > 1:
        end = .34 + len(notes) * .085
        out += [(bell(SAK[5], 2.8, 1), end, .5), (choir(SAK[0], 2, rise=.12), end - .05, .3), (choir(SAK[3], 2, rise=.12), end - .05, .24), (raw('b_drum-center-loud'), end, .7), (f('shimmer-long-sparkle'), end, .2)]
    return hall(mix(*out), 1.3, .18)
for _n in range(4): SOUNDS[f'shore/catch.{_n}'] = (-18 + min(_n, 2), 1, (lambda n: lambda k: caught(n))(_n))
@sound('shore/lost', -21)
def _(k): return hall(mix((splash(0, .8), 0, .7), (cut(WH, 1), 0, .3), (koto(SAK[4], .9, .4), .12, .6), (koto(SAK[3], .9, .4), .26, .6), (koto(SAK[0], 1.4, .3, .015), .42, .7)), 1, .16)
@sound('shore/dig', -19, 2)
def _(k): return mix((crackle(.26, 130, 700, 5200, .9), 0, .7), (cut('footstep-stone', 8 + k), 0, .8), (f('impact-medium-firm'), 0, .6), (glass(2100, .12), 0, .06), (crackle(.35, 70, 500, 4000, .4), .3, .4), (cut('footstep-grass', 2 + k), .32, .5))
@sound('shore/chest', -16)
def _(k):
    coins = mix((f('money-coins-pour'), 0, .8), *[(shift(f('money-coin-drop'), d.rng.uniform(.9, 1.4))[:int(.5 * SR)], .1 + d.rng.random() * .7, d.rng.uniform(.15, .4)) for _ in range(7)])
    return hall(mix((f('mechanical-lock-heavy'), 0, .7), (trim(raw('b_chest-open', 0, 3.6))[:int(1.1 * SR)], .1, .8), (coins, .5, .5), (run([SAK[5], SAK[7], SAK[8], SAK[9], SAK[10]], .075, d=1.8, bright=.9), .5, .6), (choir(SAK[0], 2.2, rise=.25), .45, .28), (choir(SAK[4], 2.2, rise=.25), .45, .2), (f('shimmer-long-sparkle'), .55, .25), (bell(SAK[5], 2.2, .9), .88, .4)), 1.6, .22)

# ---------------------------------------------------------------- the instruments of the music (played by sound.ts)
KEYS = {'d3': 146.83, 'a3': 220, 'd4': D4, 'a4': 440, 'd5': 587.33, 'a5': 880}
for _n, _f in KEYS.items():
    SOUNDS[f'music/koto.{_n}'] = (-20, 1, (lambda q: lambda k: hall(koto(q, 2.8, .62), .9, .1))(_f))
for _n in ('d4', 'a4', 'd5', 'a5'):
    SOUNDS[f'music/glass.{_n}'] = (-22, 1, (lambda q: lambda k: hall(mix((glass(q, 2.6), 0, 1), (koto(q, 1.4, .4), 0, .25)), 1, .15))(KEYS[_n]))
for _n in ('d4', 'g4', 'a4', 'd5', 'a5'):
    # A long breath: the held middle is what the player stretches.
    SOUNDS[f'music/flute.{_n}'] = (-20, 1, (lambda q: lambda k: hall(fade(trim(raw('s_shakuhachi-' + q))[:int(2.9 * SR)], .02, .35), 1.2, .2))(_n))
def pad(files, seconds=5.0):
    return mix(*[(fade(raw('b_' + n)[int(.05 * SR):int(5.6 * SR)], .5, 1.3), 0, g) for n, g in files])
SOUNDS['music/pad.low'] = (-24, 1, lambda k: hall(pad([('str-vc-d3', 1), ('str-vc-a3', .7)]), 1.6, .3, 3000))
SOUNDS['music/pad.high'] = (-25, 1, lambda k: hall(pad([('str-va-d4', 1), ('str-va-a4', .6), ('str-vn-a4', .4)]), 1.6, .3, 4000))
SOUNDS['music/big'] = (-16, 2, lambda k: fade(mix((raw(['b_drum-center-loud', 'b_drum-center-soft'][k])[:int(1.5 * SR)], 0, 1), (taiko(66, 1.2, .5), 0, .5)), 0, .5))
SOUNDS['music/small'] = (-19, 2, lambda k: fade(mix((raw('b_drum-edge-loud')[:int(.8 * SR)], 0, .8), (taiko([108, 122][k], .6), 0, .6)), 0, .3))
SOUNDS['music/wood'] = (-20, 2, lambda k: mix((raw('b_drum-rim')[:int(.35 * SR)], 0, .7), (wood([880, 990][k], .14), 0, .6)))
SOUNDS['music/shake'] = (-27, 3, lambda k: band(noise(.11), 4200, 12500) * env(.11, .012, .022) * (1 + .1 * k))
SOUNDS['music/boom'] = (-14, 1, lambda k: hall(mix((raw('b_timp-lo')[:int(3 * SR)], 0, .6), (raw('b_drum-center-loud'), 0, .8)), 1.4, .2))
def windbed(k):
    n = 8.7
    x = band(noise(n), 220, 1500) * (1 + .5 * np.sin(2 * np.pi * d.secs(n) / 4)) + band(noise(n), 1500, 5200) * .3 * (1 + .6 * np.sin(2 * np.pi * d.secs(n) / 2 + 1))
    x = loop_of(x, 8.0, .6)
    return np.concatenate([x[-int(.2 * SR):], x, x[:int(.2 * SR)]])
SOUNDS['music/wind.loop'] = (-24, 1, windbed)

# The animals have a file of their own.
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'beasts.py')).read())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'nature.py')).read())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dread.py')).read())

def build(name):
    db, takes, fn = SOUNDS[name]
    d.rng = np.random.default_rng(abs(hash_of(name)))
    pack, clip = name.split('/')
    os.makedirs(os.path.join(OUT, pack), exist_ok=True)
    for k in range(takes):
        x = level(fn(k), db)
        # A tail nobody hears is only weight.
        e = np.convolve(np.abs(x), np.ones(480) / 480, 'same')
        live = np.nonzero(e > .0011)[0]
        if len(live) and 'loop' not in clip: x = fade(x[:min(len(x), live[-1] + 480)], .0005, .04)
        d.save(os.path.join(OUT, pack, f'{clip}@{k}.wav'), x)
    return name
def hash_of(s):
    h = 2166136261
    for c in s: h = ((h ^ ord(c)) * 16777619) & 0xffffffff
    return h
if __name__ == '__main__':
    from multiprocessing import Pool
    names = [n for n in SOUNDS if not ONLY or any(n.startswith(o) for o in ONLY)]
    with Pool(min(4, os.cpu_count() or 1)) as p:
        for i, n in enumerate(p.imap_unordered(build, names)): pass
    print(len(names), 'sounds')

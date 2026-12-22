"""Instruments and tools for the sounds of the island: strings, bells, drums, winds, all computed here."""
import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 48000
rng = np.random.default_rng(7)

def secs(d): return np.arange(int(d * SR)) / SR
def noise(d): return rng.standard_normal(int(d * SR)) * 0.35
def env(d, attack=0.004, tau=None, hold=0.0):
    t = secs(d)
    tau = tau or d / 5
    e = np.minimum(1, t / max(attack, 1e-4)) * np.exp(-np.maximum(0, t - attack - hold) / tau)
    tail = min(len(e), int(0.012 * SR))
    e[-tail:] *= np.linspace(1, 0, tail)
    return e
def glide(points, d):
    """A curve through (moment 0-1, value), straight on a logarithmic scale."""
    x, y = zip(*points)
    return np.exp(np.interp(np.linspace(0, 1, int(d * SR)), x, np.log(y)))
def osc(freq, d=None, shape='sine', phase=0.0):
    f = np.full(int(d * SR), float(freq)) if np.isscalar(freq) else freq
    p = 2 * np.pi * np.cumsum(f) / SR + phase
    if shape == 'sine': return np.sin(p)
    # Soft edges: a sum of partials, so nothing folds back under the ear.
    out = np.zeros_like(p)
    top = SR * 0.45
    for k in range(1, 41 if shape == 'saw' else 40, 1 if shape == 'saw' else 2):
        out += np.where(f * k < top, np.sin(k * p) / k, 0)
    return out * 0.6
def band(x, lo=None, hi=None, order=2):
    if lo and hi: sos = signal.butter(order, [lo, min(hi, SR * 0.49)], 'band', fs=SR, output='sos')
    elif lo: sos = signal.butter(order, lo, 'high', fs=SR, output='sos')
    else: sos = signal.butter(order, min(hi, SR * 0.49), 'low', fs=SR, output='sos')
    return signal.sosfilt(sos, x)
def sweep(x, curve, q=1.2):
    """A band that moves: state-variable filter, one step for each sample."""
    f = np.minimum(curve, SR / 6.5)
    g = 2 * np.sin(np.pi * f / SR)
    low = bandv = 0.0
    out = np.empty_like(x)
    damp = 1 / q
    for i in range(len(x)):
        low += g[i] * bandv
        high = x[i] - low - damp * bandv
        bandv += g[i] * high
        out[i] = bandv
    return out
def drive(x, k=2.0): return np.tanh(x * k) / np.tanh(k)
def peak(x, to=0.9):
    m = np.max(np.abs(x)) if len(x) else 0
    return x * (to / m) if m > 0 else x
def mix(*layers):
    """Layers as (sound, second, gain)."""
    n = max(int(at * SR) + len(s) for s, at, _ in layers)
    out = np.zeros(n)
    for s, at, g in layers:
        i = int(at * SR)
        out[i:i + len(s)] += s * g
    return out
def fade(x, a=0.002, b=0.03):
    x = x.copy()
    i, j = int(a * SR), int(b * SR)
    if i: x[:i] *= np.linspace(0, 1, i)
    if j and len(x) > j: x[-j:] *= np.linspace(1, 0, j) ** 2
    return x
def shift(x, k):
    """Tape speed: k above 1 is higher and shorter."""
    n = int(len(x) / k)
    return np.interp(np.arange(n) * k, np.arange(len(x)), x)
def hall(x, d=1.2, amount=0.2, dark=5200):
    t = secs(d)
    ir = band(rng.standard_normal(len(t)) * np.exp(-t * 6 / d), 200, dark)
    ir /= np.sqrt(np.sum(ir ** 2))
    dry = np.concatenate([x, np.zeros(len(t))])
    wet = signal.fftconvolve(x, ir)[:len(dry)]
    return dry + np.pad(wet, (0, len(dry) - len(wet))) * amount

# ---- instruments ----
def koto(f, d=1.6, bright=0.6, bend=0.0):
    """A silk string over a wooden body: plucked near the bridge, with the ivory nail."""
    n = int(d * SR)
    up = f * (1 + bend)
    period = SR / up
    m = int(period)
    frac = period - m
    burst = rng.uniform(-1, 1, m + 1)
    burst = band(burst, hi=1500 + 9000 * bright, order=1)
    pick = max(1, int(m * 0.13))
    burst = burst - np.roll(burst, pick)
    # The loop as a filter: delay, a soft average, a little loss at each turn.
    loss = 0.5 ** (1 / (f * d * 0.32))
    damp = 0.32 - 0.22 * bright
    a = np.zeros(m + 3)
    a[0] = 1
    a[m] -= loss * (1 - frac) * (1 - damp)
    a[m + 1] -= loss * ((1 - damp) * frac + damp * (1 - frac))
    a[m + 2] -= loss * damp * frac
    s = signal.lfilter([1], a, np.concatenate([burst, np.zeros(n - len(burst))]))
    body = band(s, 150, 420) * 0.8 + band(s, 700, 1300) * 0.35
    nail = band(noise(0.012), 2500, 9000) * env(0.012, 0.0005, 0.003)
    return peak(fade(mix((s + body, 0, 1), (peak(nail), 0, 0.12 * np.max(np.abs(s)))), 0.0005, 0.12))
BELL = [(1, 1, 1), (2.0, .55, .72), (2.41, .3, .6), (3.01, .34, .5), (4.17, .25, .34), (5.43, .18, .24), (6.79, .1, .17), (8.21, .06, .12)]
def bell(f, d=2.4, hard=1.0, beat=0.6):
    """Bronze: partials out of tune, each in two voices that beat."""
    out = np.zeros(int(d * SR))
    for k, g, life in BELL:
        if f * k > 17000: continue
        e = env(d, 0.0015, d * life / 4.2)
        out += g * hard ** (k - 1) * e * (osc(f * k, d) + 0.6 * osc(f * k + beat * (0.6 + k * 0.2), d, phase=1.3))
    strike = band(noise(0.03), 2000, 9000) * env(0.03, 0.0005, 0.006)
    return peak(mix((out, 0, 1), (strike, 0, 0.5 * hard)))
def glass(f, d=1.4):
    out = np.zeros(int(d * SR))
    for k, g, life in [(1, 1, 1), (2.76, .35, .45), (5.4, .16, .22), (8.93, .07, .12)]:
        if f * k < 18000: out += g * env(d, 0.001, d * life / 4.5) * osc(f * k + rng.uniform(-1, 1), d)
    return peak(out)
def wood(f, d=0.22, dry=1.0):
    out = np.zeros(int(d * SR))
    for k, g, life in [(1, 1, 1), (2.57, .6, .5), (4.95, .35, .3), (7.6, .2, .2)]:
        if f * k < 18000: out += g * env(d, 0.0006, d * life / 6) * osc(f * k * rng.uniform(.99, 1.01), d)
    click = band(noise(0.012), 1800, 8000) * env(0.012, 0.0003, 0.0025)
    return peak(mix((out, 0, 1), (click, 0, 1.4 * dry)))
def taiko(f=68, d=1.6, hit=1.0):
    """A big drum: the skin drops as it is struck, the belly answers, the stick clicks."""
    t = secs(d)
    skin = np.zeros(len(t))
    for k, g, life in [(1, 1, 1), (1.59, .5, .42), (2.14, .32, .3), (2.65, .22, .22), (3.6, .12, .14)]:
        skin += g * osc(f * k * (1 + 0.55 * np.exp(-t / 0.028)), phase=0) * env(d, 0.0015, d * life / 5)
    belly = band(noise(d), 60, 260) * env(d, 0.004, 0.12)
    stick = band(noise(0.04), 900, 6500) * env(0.04, 0.0005, 0.008)
    return peak(drive(mix((skin, 0, 0.9), (belly, 0, 0.8), (stick, 0, 0.8 * hit)), 1.5))
def sub(f0=95, f1=32, d=0.9, k=1.6):
    """The push in the chest under a heavy blow; driven, so a phone hears it too."""
    return peak(drive(osc(glide([(0, f0), (.18, (f0 + f1) / 2), (1, f1)], d)) * env(d, 0.003, d / 3.6), k))
def gust(d, curve, q=1.1, rise=0.35, wild=0.3):
    x = sweep(noise(d), glide(curve, d), q)
    e = np.interp(np.linspace(0, 1, len(x)), [0, rise, 1], [0, 1, 0]) ** 1.6
    slow = np.interp(np.linspace(0, 1, len(x)), np.linspace(0, 1, 14), 1 - wild * rng.random(14))
    return peak(x * e * slow)
def crackle(d, many=60, lo=1500, hi=9000, fall=1.0):
    out = np.zeros(int(d * SR) + 2000)
    for _ in range(many):
        at = d * rng.random() ** (1 + fall)
        g = np.clip(rng.lognormal(-1.2, .7), 0, 1.4) * (1 - at / d * .7)
        s = band(noise(0.02), lo * rng.uniform(.8, 1.3), hi) * env(0.02, 0.0003, rng.uniform(.001, .005))
        i = int(at * SR)
        out[i:i + len(s)] += s * g
    return peak(out)
def sparkle(d, notes, many=24, size=0.5, up=0):
    """Small glass notes scattered in time."""
    layers = []
    for i in range(many):
        at = d * (i + rng.random()) / many
        f = notes[int(np.clip((at / d if up > 0 else 1 - at / d if up < 0 else rng.random()) * len(notes) + rng.integers(-1, 2), 0, len(notes) - 1))]
        layers.append((glass(f * rng.choice([1, 1, 2]), size), at, rng.uniform(.25, .9)))
    return peak(mix(*layers))
def flame(d, lo=180, hi=2200, puff=9):
    x = noise(d)
    slow = band(rng.standard_normal(len(x)), hi=puff, order=2)
    slow = np.clip(1 + slow / np.std(slow) * .45, .08, 3)
    return peak((band(x, lo, hi) + band(x, 40, 160) * 1.3) * slow)
def choir(f, d, vowel=(700, 1150, 2700), rise=.3, voices=7):
    out = np.zeros(int(d * SR))
    for _ in range(voices):
        wob = 1 + .004 * np.sin(2 * np.pi * rng.uniform(4.2, 5.8) * secs(d) + rng.uniform(0, 6)) + rng.uniform(-.006, .006)
        out += osc(f * wob, shape='saw', phase=rng.uniform(0, 6))
    form = sum(band(out, v * .88, v * 1.12) * g for v, g in zip(vowel, (1, .6, .3)))
    e = np.interp(np.linspace(0, 1, len(out)), [0, rise, .75, 1], [0, 1, .8, 0]) ** 1.5
    return peak((form + band(out, hi=vowel[0]) * .25) * e)

# ---- files ----
def load(path):
    sr, x = wavfile.read(path)
    x = x.astype(np.float64) / (np.iinfo(x.dtype).max if x.dtype.kind == 'i' else 1)
    if x.ndim > 1: x = x.mean(axis=1)
    return x if sr == SR else signal.resample_poly(x, SR, sr)
def save(path, x):
    wavfile.write(path, SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
def trim(x, floor=0.02, lead=0.003, tail=0.05):
    """From the first sound to the last one."""
    e = signal.lfilter(np.ones(240) / 240, [1], np.abs(x))
    loud = np.nonzero(e > floor * np.max(e))[0]
    if not len(loud): return x
    a = max(0, loud[0] - 240 - int(lead * SR))
    return fade(x[a:min(len(x), loud[-1] + int(tail * SR))], .0015, min(.06, tail))
def hits(x, least=0.12, over=0.22, longest=0.6):
    """Single blows out of a recording of many."""
    e = np.sqrt(signal.lfilter(np.ones(480) / 480, [1], x ** 2))
    p, _ = signal.find_peaks(e, height=over * np.max(e), distance=int(least * SR))
    out = []
    for i, k in enumerate(p):
        a = k
        while a > 0 and e[a] > 0.06 * e[k] and k - a < 0.09 * SR: a -= 1
        b = min(k + int(longest * SR), len(x), (p[i + 1] - int(.03 * SR)) if i + 1 < len(p) else len(x))
        if b - a > 0.04 * SR: out.append(fade(x[max(0, a - 200):b], .001, .03))
    return out

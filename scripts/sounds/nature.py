"""What the island says when nobody does anything: birds by day, crickets by night, and the snow under the feet. Run by make.py.

Single calls, not a carpet that goes round: src/nature.ts lets them out one at a time, each from its own side.
"""
@sound('nature/song', -27, 3)
def _(k):
    # The whole phrase of a songbird, as if from the trees of the next garden.
    at, dur = [(1.24, 3.65), (10.98, 2.3), (17.2, 2.75)][k]
    return hall(fade(band(raw('a_songbird', at, dur), 1500, 11000), .01, .1), 1.3, .3)
@sound('nature/call', -28, 2)
def _(k):
    at, dur = [(1.33, 1.7), (6.22, 1.6)][k]
    return hall(fade(band(raw('a_callbird', at, dur), 1100, 9000), .01, .1), 1.3, .3)
def rasp(f, seconds, pulses, share=.62):
    """A wing drawn over the other: a clear note cut in pulses, each a little lower at its end."""
    n = int(seconds * SR)
    x, one = np.zeros(n + SR // 10), int(seconds / pulses * SR)
    long = int(one * share)
    bow = np.sin(np.pi * np.linspace(0, 1, long)) ** .8
    for i in range(pulses):
        a = i * one
        tone = osc(np.linspace(f * 1.012, f * .985, long)) + .12 * osc(np.linspace(f * 2.02, f * 1.97, long))
        x[a:a + long] += tone * bow * (.7 + .3 * min(1, i / 2))
    return x[:n]
@sound('nature/cricket', -33, 2)
def _(k):
    # Three or four quick strokes, twice.
    f, n = [(4650, 4), (4380, 3)][k]
    one = rasp(f, n * .043, n)
    return hall(mix((one, 0, .9), (one, .46, 1), *([(one, .93, .85)] if k else [])), .7, .2, 9000)
@sound('nature/bell', -34, 2)
def _(k):
    # The bell cricket of the Japanese autumn: one long note that shivers, swells and goes.
    f, long = [(4120, 1.15), (3950, 1.4)][k]
    x = rasp(f, long, int(long * 27), .9)
    return hall(x * np.interp(np.linspace(0, 1, len(x)), [0, .35, .7, 1], [0, .7, 1, 0]), .8, .25, 9000)
@sound('nature/step.snow', -29, 8)
def _(k):
    at = [0, 1.02, 1.905, 2.77, 3.67, 4.505, 5.495, 6.4][k]
    return fade(band(raw('a_snow', at, .36), 110, 10000), .004, .09)

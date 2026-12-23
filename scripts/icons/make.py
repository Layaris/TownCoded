"""Builds the icons of the game: one family, with the same outline, light from the top left and dark side.

    pip install fonttools brotli skia-pathops picosvg
    python3 scripts/icons/make.py            # writes apps/web/public/assets/icone-v3

Sources, all flat: the drawings in drawn.py, the pictures in twemoji/, the symbols of icone-v2/symbols.woff2 and the pictures of icone-v2.
Every one goes through relief(). Out come a font (the symbols inside the texts) and one SVG for each <GameIcon>. Light is made
of flat see-through bands: iPhones do not know gradients in fonts, and nothing here needs a filter, slow on phones. A changed picture needs a new folder: files in /assets are kept for a year.
"""
import colorsys, glob, os, re, sys
import pathops
from fontTools.colorLib.builder import buildCOLR, buildCPAL
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont
from picosvg.svg import SVG
from drawn import DRAWN, NAMED

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '../../apps/web/public/assets')
OLD, NEW = os.path.join(ASSETS, 'icone-v2'), os.path.join(ASSETS, 'icone-v3')

INK = '#33201f'
# Everything is worked out on a square of 1000 with y going down, then moved where it is needed.
EDGE, LIP, ROOM = 30, 22, 0.9

# The <GameIcon> names that share the drawing of a symbol. The others keep their own drawing and get the same finish.
TWINS = {
    'paper-lamp': '🏮', 'fox': '🦊', 'duel': '⚔', 'shrine': '⛩', 'home': '🏠', 'trophy': '🏆', 'chat': '💬', 'map': '🗺', 'coins': '🪙', 'dice': '🎲',
    'gift': '🎁', 'robot': '🤖', 'forge': '⚒', 'crate': '📦', 'kimono': '👘', 'oni': '👹', 'lotto': '🎟', 'compass': '🧭', 'momiji': '🍁', 'sakura': '🌸',
    'firework': '🎆', 'ballot': '🗳', 'diary': '📒', 'attack': '🗡', 'boost-fish': '🐟', 'carps': '🎏',
}


def shape(d='', pen_draw=None):
    path = pathops.Path()
    if pen_draw:
        pen_draw(path.getPen(glyphSet=None))
    else:
        parse_path(d, path.getPen(glyphSet=None))
    return path


def moved(path, m):
    out = pathops.Path()
    path.draw(TransformPen(out.getPen(glyphSet=None), m))
    return out


def join(paths):
    out = pathops.Path()
    for p in paths:
        out = pathops.op(out, p, pathops.PathOp.UNION)
    return out


def cut(a, b):
    return pathops.op(a, b, pathops.PathOp.DIFFERENCE)


def both(a, b):
    return pathops.op(a, b, pathops.PathOp.INTERSECTION)


def grown(path, by):
    edge = pathops.Path(path)
    edge.stroke(by * 2, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4)
    edge.convertConicsToQuads()
    edge.simplify(fix_winding=True)
    return join([path, edge])


def from_svg(text, box):
    """Flat layers [(path on the square of 1000, colour)] of a picture: strokes and shapes become paths."""
    pico = SVG.fromstring(text).topicosvg()
    k = 1000 / box
    out = []
    for s in pico.shapes():
        fill = s.fill if s.fill.startswith('#') else {'white': '#ffffff', 'black': '#000000', 'red': '#d8433a'}.get(s.fill, '#000000')
        path = moved(shape(s.as_path().d), (k, 0, 0, k, 0, 0))
        path.simplify(fix_winding=True)
        alpha = s.opacity * s.fill_opacity
        out.append((path, full(fill), alpha))
    return out


def drawing(body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">{body}</svg>'


def full(c):
    c = c.lower()
    return '#' + ''.join(x * 2 for x in c[1:]) if len(c) == 4 else c[:7]


def from_font(font, char):
    glyphs = font.getGlyphSet()
    palette = font['CPAL'].palettes[0]
    out = []
    for layer in font['COLR'].ColorLayers[font.getBestCmap()[ord(char)]]:
        c = palette[layer.colorID]
        path = pathops.Path()
        glyphs[layer.name].draw(TransformPen(path.getPen(glyphSet=glyphs), (1, 0, 0, -1, 0, 850)))
        path.simplify(fix_winding=True)
        out.append((path, '#%02x%02x%02x' % (c.red, c.green, c.blue), c.alpha / 255))
    return out


def lively(c):
    """The flat colours a little fuller, so that light and dark have something to work on."""
    r, g, b = (int(c[i:i + 2], 16) / 255 for i in (1, 3, 5))
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    if s > 0.12:
        s = min(1, s * 1.12)
    return '#%02x%02x%02x' % tuple(round(v * 255) for v in colorsys.hls_to_rgb(h, l, s))


def thick(path):
    """How many units of light fit on it: none on lines and small dots."""
    x0, y0, x1, y1 = path.bounds
    return min(x1 - x0, y1 - y0), abs(path.area)


def shift(path, dx, dy):
    return moved(path, (1, 0, 0, 1, dx, dy))


# Symbols of the island and of the bars: their font comes first and small, the others only where a page shows one of the rest.
FIRST = '⚔⚠⛩✅✨❔☀☁⭐❤🌊🌟🎁🎉🎟🎣🎮🎲🏆🏠🏡🏮🏳🐾👀👑👺👻👹💤💬📒🔍🔑🔒🔔🔥🗝🗺🚩🥇🥈🥉🦊🧿🪙🙂🧘🕒🟢'

# Drawn after the two fonts were online: a small one of their own, so nobody downloads the others again.
LATER = '🏹🥁'

# In the bars and at the foot of every page, or on the first page and on the island: without a font of their own, a page of text
# downloaded all the others for the sake of two of these.
COMMON = '📖🪦🧭🏯👘📦📮🏗🎌🏅🔗🌿🎰🎆♾⛓🤝📜'
# The others in this many fonts: a page takes only those with something it shows.
REST = 'efghi'


# Bands of light and dark: how deep, how light, how dark. The font has one less, it is downloaded with the first page.
FINE = ((95, 0.16, 0.13), (52, 0.2, 0.14), (22, 0.26, 0.16))
PLAIN = ((78, 0.22, 0.17), (28, 0.36, 0.23))


def relief(layers, bands):
    """Flat layers -> [(path, colour, alpha)] with outline, light and dark side."""
    whole = join([p for p, _, a in layers if a > 0.5] or [p for p, _, _ in layers])
    x0, y0, x1, y1 = whole.bounds
    # Every icon fills the same square, whoever drew it.
    k = min((1000 - 2 * EDGE - 24) / (x1 - x0), (1000 - 2 * EDGE - LIP - 24) / (y1 - y0), 1.45)
    m = (k, 0, 0, k, 500 - k * (x0 + x1) / 2, 500 - LIP / 2 - k * (y0 + y1) / 2)
    layers = [(moved(p, m), c, a) for p, c, a in layers]
    whole = moved(whole, m)
    rim = grown(whole, EDGE)
    out = [(join([rim, shift(rim, 0, LIP)]), INK, 1)]
    for path, colour, alpha in layers:
        out.append((path, lively(colour), alpha))
        side, area = thick(path)
        if side < 110 or area < 16000 or alpha < 0.9:
            continue
        wide = min(1, side / 420)
        for deep, light, dark in bands:
            step = deep * wide
            out.append((cut(path, shift(path, step * 0.6, step)), '#fff6dc', light))
            out.append((cut(path, shift(path, -step * 0.6, -step)), '#4a1c33', dark))
    return [(p, c, a) for p, c, a in out if abs(p.area) > 60]


def finish(layers):
    """relief(), fitted in the em of the font."""
    m = (ROOM, 0, 0, ROOM, 500 * (1 - ROOM), 500 * (1 - ROOM))
    return [(moved(p, m), c, a) for p, c, a in relief(layers, PLAIN)]


def write_font(icons, where):
    order, glyphs, metrics, cmap, colours, palette = ['.notdef', 'space', 'vs16'], {}, {}, {0x20: 'space', 0xFE0F: 'vs16'}, {}, []
    empty = TTGlyphPen(None).glyph()
    for name, width in (('.notdef', 500), ('space', 300), ('vs16', 0)):
        glyphs[name], metrics[name] = empty, (width, 0)
    seen = {}

    def ink(c, a):
        key = tuple(int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)) + (round(a, 2),)
        if key not in palette:
            palette.append(key)
        return palette.index(key)

    for char, layers in icons.items():
        base = 'u%x' % ord(char)
        cmap[ord(char)] = base
        order.append(base)
        parts = []
        for path, c, a in layers:
            pen = TTGlyphPen(None)
            path.draw(Cu2QuPen(TransformPen(pen, (1, 0, 0, -1, 0, 850)), 2.5, reverse_direction=False))
            g = pen.glyph()
            key = bytes(repr((list(g.coordinates), list(g.endPtsOfContours), list(g.flags))), 'ascii') if g.numberOfContours else b''
            if not key:
                continue
            if key not in seen:
                seen[key] = f'{base}.{len(parts)}'
                order.append(seen[key])
                glyphs[seen[key]], metrics[seen[key]] = g, (1000, 0)
            parts.append((seen[key], ink(c, a)))
        colours[base] = parts
        # Where colours are not known the outline is still there to be read.
        glyphs[base], metrics[base] = glyphs[parts[0][0]], (1000, 0)
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    glyf = fb.font['glyf']
    fb.setupHorizontalMetrics({n: (w, getattr(glyf[n], 'xMin', 0) if glyf[n].numberOfContours else 0) for n, (w, _) in metrics.items()})
    fb.setupHorizontalHeader(ascent=850, descent=-150)
    fb.setupNameTable({'familyName': 'TownCoded Symbols', 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=850, sTypoDescender=-150, usWinAscent=850, usWinDescent=150)
    fb.setupPost(keepGlyphNames=False)
    fb.font['COLR'] = buildCOLR(colours, version=0)
    fb.font['CPAL'] = buildCPAL([palette])
    fb.font.flavor = 'woff2'
    fb.font.save(where)
    print(f'{len(icons)} symbols, {len(order)} glyphs, {len(palette)} colours, {os.path.getsize(where) / 1024:.0f} KB')


def d_of(path):
    from fontTools.pens.svgPathPen import SVGPathPen
    pen = SVGPathPen(None, ntos=lambda v: ('%.1f' % v).rstrip('0').rstrip('.'))
    path.draw(TransformPen(pen, (0.064, 0, 0, 0.064, 0, 0)))
    return pen.getCommands()


def write_svg(layers, where):
    body = ''.join(f'<path fill="{c}"' + ('' if a > 0.99 else f' opacity="{a:.2f}"') + f' d="{d_of(path)}"/>' for path, c, a in relief(layers, FINE))
    with open(where, 'w') as f:
        f.write(drawing(body).replace('viewBox', 'width="64" height="64" viewBox') + '\n')


def write_css(sets):
    rules = []
    for letter, codes in sets.items():
        rules.append(f"""@font-face {{
  font-family: 'TownCoded Symbols';
  src: url('/assets/icone-v3/symbols-{letter}.woff2') format('woff2');
  font-weight: 100 900;
  font-display: swap;
  unicode-range: {', '.join('U+%X' % c for c in sorted(codes))};
}}\n""")
    with open(os.path.join(HERE, '../../apps/web/src/symbols.css'), 'w') as f:
        f.write('/* Written by scripts/icons/make.py: do not edit. Twemoji adaptation, attribution in assets/icone-v3/symbols-LICENSE.txt. */\n' + '\n'.join(rules))


def main():
    os.makedirs(NEW, exist_ok=True)
    old = TTFont(os.path.join(OLD, 'symbols.woff2'))
    source = {chr(c): (lambda c=c: from_font(old, chr(c))) for c in old.getBestCmap()}
    for file in glob.glob(os.path.join(HERE, 'twemoji/*.svg')):
        text = open(file).read()
        source[chr(int(os.path.basename(file)[:-4], 16))] = lambda text=text: from_svg(text, 36)
    for char, body in DRAWN.items():
        source[char] = lambda body=body: from_svg(drawing(body), 64)
    only = set(sys.argv[1]) if len(sys.argv) > 1 else None
    flat = {c: make() for c, make in sorted(source.items()) if (only is None or c in only) and ord(c) > 0x20}
    done = {c: finish(layers) for c, layers in flat.items()}
    others = [c for c in flat if c not in FIRST + LATER + COMMON]
    group = lambda c: 'a' if c in FIRST else 'c' if c in LATER else 'd' if c in COMMON else REST[others.index(c) * len(REST) // len(others)]
    letters = 'acd' + REST
    for letter in letters:
        write_font({c: v for c, v in done.items() if group(c) == letter}, os.path.join(NEW, f'symbols-{letter}.woff2'))
    write_css({letter: [ord(c) for c in flat if group(c) == letter] for letter in letters})
    for file in sorted(glob.glob(os.path.join(OLD, '*.svg'))):
        name = os.path.basename(file)[:-4]
        twin = TWINS.get(name)
        if name in NAMED:
            write_svg(from_svg(drawing(NAMED[name]), 64), os.path.join(NEW, name + '.svg'))
        elif twin and twin in flat:
            write_svg(flat[twin], os.path.join(NEW, name + '.svg'))
        elif only is None:
            write_svg(from_svg(open(file).read(), 32), os.path.join(NEW, name + '.svg'))


if __name__ == '__main__':
    main()

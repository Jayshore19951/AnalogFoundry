"""9.2: fonts packed tighter (fonts.h, fontfrq.h); the screen gets exactly the same pixels.

Input: fonts_trim.h, fontfrq_trim.h (the 8.5b tables: each glyph's 2-bit pixels, 4 to a byte, with the blank bytes at
its start and end cut off, found through an offset and a lead table). The fonts named in PACK are written as runs:
for each glyph in order, one byte = how many bytes follow (0: a blank glyph), then a bit stream, high bit first,
zero-padded to a whole byte:
  hb bits  the first row that has ink (y0)          hb = bits for 0 .. h-1 (the font's hb)
  hb bits  how many rows from there, less one       (rows above and below are background)
  then the pixels of those rows, row after row, each row the full cell width, as runs: a run is how many pixels in a
  row are the same as the pixel above them (above the first row: background), written as an Elias gamma code of the
  count plus one (n zero bits, then the n + 1 bits of count + 1); after each run one pixel that differs from the one
  above it: 0 = the likeliest of the other three values (font_ord[above] bits 0-1), 10 = the next (bits 2-3),
  11 = the last (bits 4-5); then the next run. The last run covers the rest.
A packed font whose whole cell is more than 64 bytes or wider than 12 pixels (F0_BIG, F_FRQ) is a FontL: only
text_l() takes it, and draws each row as it is decoded (gly_open / gly_row). The others keep the type Font: text()
unpacks a glyph into its full cell, 2 bits a pixel, on its stack (gly_cell, a row as one word) and draws it as before.
The script decodes every packed glyph again the way the firmware does and stops if a single pixel differs."""
import re, sys
D = sys.argv[1] if len(sys.argv) > 1 else '.'
PACK = ['F0_BIG', 'F0_MED', 'F0_SML', 'F_FRQ']

def parse(path):
    s = open(path).read()
    arrs = {m.group(2): [int(x) for x in m.group(3).split(',') if x.strip()]
            for m in re.finditer(r'static const (\w+) (\w+)\[\] = \{([^}]*)\};', s)}
    fonts = {}
    for m in re.finditer(r'static const Font (\w+) = \{ (\w+), (\w+), (\w+), (\d+), (\d+), (\d+), (\d+), (\d+) \};(.*)', s):
        bits, off, lead = arrs[m.group(2)], arrs[m.group(3)], arrs[m.group(4)]
        w, h, first, count = map(int, m.group(5, 6, 7, 8))
        glyphs = []
        for c in range(count):
            a = lead[c]; b = a + off[c + 1] - off[c]
            cell = [bits[off[c] - a + i] if a <= i < b else 0 for i in range((w * h + 3) // 4)]
            glyphs.append([(cell[i >> 2] >> (6 - 2 * (i & 3))) & 3 for i in range(w * h)])
        lines = [l for l in s.split('\n') if re.match(r'static const \w+ %s(_bits|_off|_lead)?(\[\])? = ' % m.group(1), l)]
        fonts[m.group(1)] = dict(w=w, h=h, first=first, count=count, glyphs=glyphs, note=m.group(10), lines=lines)
    return s, fonts

def rows_of(f, g):
    w = f['w']
    ink = [i // w for i, v in enumerate(g) if v]
    return (ink[0], ink[-1]) if ink else None

def runs_of(f, g, y0, y1):
    """[(run, above, value), ..., (last run, None, None)]"""
    w, out, run = f['w'], [], 0
    for i in range(y0 * w, (y1 + 1) * w):
        above = g[i - w] if i - w >= y0 * w else 0
        if g[i] == above:
            run += 1
        else:
            out.append((run, above, g[i])); run = 0
    out.append((run, None, None))
    return out

class W:
    def __init__(self): self.bits = []
    def put(self, v, n): self.bits += [(v >> (n - 1 - k)) & 1 for k in range(n)]
    def gamma(self, run):
        v = run + 1; n = v.bit_length() - 1
        self.put(0, n); self.put(v, n + 1)
    def bytes(self):
        b = self.bits + [0] * (-len(self.bits) % 8)
        return [int(''.join(map(str, b[i:i + 8])), 2) for i in range(0, len(b), 8)]

def hb_of(f):
    return max(1, (f['h'] - 1).bit_length())

def encode(f, ordv):
    out, hb = [], hb_of(f)
    for g in f['glyphs']:
        r = rows_of(f, g)
        if r is None:
            out.append(0); continue
        y0, y1 = r
        wr = W(); wr.put(y0, hb); wr.put(y1 - y0, hb)
        for run, above, v in runs_of(f, g, y0, y1):
            wr.gamma(run)
            if v is not None:
                k = ordv[above].index(v)
                wr.put([0, 2, 3][k], [1, 2, 2][k])
        b = wr.bytes()
        assert 0 < len(b) < 256
        out += [len(b)] + b
    return out

def decode(f, data, ord_byte):
    """what gly_open / gly_row do (the row buffer, runs that skip the pixels the same as above), as pixel lists"""
    w, h, hb, p, res = f['w'], f['h'], hb_of(f), 0, []
    for c in range(f['count']):
        n = data[p]; p += 1
        st = {'p': p, 'acc': 0x80000000}
        def bit():
            if st['acc'] == 0x80000000:
                st['acc'] = (data[st['p']] << 24) | 0x800000; st['p'] += 1
            v = st['acc'] >> 31; st['acc'] = (st['acc'] << 1) & 0xFFFFFFFF
            return v
        def get(k):                      # gly_get: k bits, or with k = 0 a gamma code (count + 1)
            v = 1
            if not k:
                k = 1
                while not bit(): k += 1
            else:
                v = 0; k += 1
            k -= 1
            while k:
                v = (v << 1) | bit(); k -= 1
            return v
        y0, y1, run = 255, 0, 0
        row = [0] * 32
        if n:
            y0 = get(hb); y1 = y0 + get(hb); run = get(0) - 1
        px = []
        for r in range(h):
            if r > y1:
                row[:w] = [0] * w
            elif r >= y0:
                i = 0
                while run < w - i:
                    i += run
                    v = ord_byte[row[i]]
                    if bit():
                        v >>= 2
                        if bit():
                            v >>= 2
                    row[i] = v & 3; i += 1
                    run = get(0) - 1
                run -= w - i
            px += row[:w]
        assert st['p'] <= p + n
        res.append(px); p += n
    assert p == len(data)
    return res

src1, f1 = parse(D + '/fonts_trim.h')
src2, f2 = parse(D + '/fontfrq_trim.h')
allf = dict(f1); allf.update(f2)
# the likeliest order of the other three values, from every font together (all four, so the order does not change
# with the list of packed fonts)
cnt = {}
for f in allf.values():
    for g in f['glyphs']:
        r = rows_of(f, g)
        if r:
            for run, above, v in runs_of(f, g, *r):
                if v is not None:
                    cnt[(above, v)] = cnt.get((above, v), 0) + 1
ordv = [sorted([v for v in range(4) if v != a], key=lambda v: (-cnt.get((a, v), 0), v)) for a in range(4)]
ord_byte = [o[0] | o[1] << 2 | o[2] << 4 for o in ordv]

def emit(src, fonts, first_file):
    out = []
    if first_file:
        out.append('/* generated by pack_fonts.py from fonts_trim.h (9.2: %s as runs, see the script) */' % ', '.join(PACK))
        old = [l for l in src.split('\n') if l.startswith('typedef struct')]
        assert len(old) == 1
        if not all(n in PACK for n in fonts):
            out.append(old[0])
        out.append('typedef struct { const uint8_t *bits; uint8_t w, h, first, count, hb; } Pfont;   /* a font as runs */')
        if all(n in PACK for n in fonts):
            out.append('typedef Pfont Font;                                /* at most 64 bytes a glyph: text() */')
        out.append('typedef struct { Pfont f; } FontL;                 /* a large font as runs: text_l() only */')
        out.append('static const uint8_t font_ord[4] = {%s};   /* for each pixel value above: the other three, likeliest first */'
                   % ','.join(map(str, ord_byte)))
    else:
        out.append('/* generated by pack_fonts.py from fontfrq_trim.h (frequency digits, DejaVu Sans Condensed Bold 38 in a 24x40 cell;'
                   ' "." and "/" blank) */')
    for name, f in fonts.items():
        if name not in PACK:
            out += f['lines']
            print(name, 'kept as it was')
            continue
        data = encode(f, ordv)
        assert decode(f, data, ord_byte) == f['glyphs'], name
        big = (f['w'] * f['h'] + 3) // 4 > 64 or f['w'] > 12      # text()'s buffer and gly_cell's row word
        out.append('static const uint8_t %s_bits[] = {%s};' % (name, ','.join(map(str, data))))
        out.append('static const %s %s = { %s%s_bits, %d, %d, %d, %d, %d %s};%s'
                   % ('FontL' if big else 'Font', name, '{ ' if big else '', name, f['w'], f['h'], f['first'], f['count'], hb_of(f),
                      '} ' if big else '', f['note']))
        print(name, 'packed', len(data), 'bytes')
    return '\n'.join(out) + '\n'

open(D + '/fonts.h', 'w').write(emit(src1, f1, True))
open(D + '/fontfrq.h', 'w').write(emit(src2, f2, False))
print('order', ordv, 'every packed glyph decodes to the same pixels')

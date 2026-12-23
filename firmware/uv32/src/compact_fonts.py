"""Write fonts_trim.h and fontfrq_trim.h (then run pack_fonts.py for fonts.h, fontfrq.h) with each glyph's blank start and end cut off (8.5b). Each font gets an offset
table (where each glyph's kept bytes start, count + 1 entries) and a lead table (how many zero bytes were cut
from the front). text() draws the cut bytes as background, so the screen is exactly as before.
Input: fonts_full.h, fontfrq_full.h (the tables as gen_fonts.py and the 8.x edits left them)."""
import re, sys
D = sys.argv[1] if len(sys.argv) > 1 else '.'
def conv(src, names, typedef):
    out = src
    for name in names:
        m = re.search(r'static const uint8_t ' + name + r'_bits\[\] = \{([^}]*)\};', out)
        arr = list(map(int, m.group(1).split(',')))
        f = re.search(r'static const Font ' + name + r' = \{ ' + name + r'_bits, (\d+), (\d+), (\d+), (\d+), (\d+) \};', out)
        w, h, first, count, stride = map(int, f.groups())
        assert len(arr) == count * stride, (name, len(arr), count * stride)
        data, off, lead = [], [], []
        for c in range(count):
            g = arr[c * stride:(c + 1) * stride]
            nz = [i for i, b in enumerate(g) if b]
            a, b = (nz[0], nz[-1] + 1) if nz else (0, 0)
            off.append(len(data)); lead.append(a); data += g[a:b]
        off.append(len(data))
        assert max(off) < 65536 and max(lead) < 65536
        # check: expanding gives the original bytes back
        for c in range(count):
            exp = [0] * lead[c] + data[off[c]:off[c + 1]]
            exp += [0] * (stride - len(exp))
            assert exp == arr[c * stride:(c + 1) * stride], (name, c)
        new = ('static const uint8_t %s_bits[] = {%s};\nstatic const uint16_t %s_off[] = {%s};\nstatic const uint16_t %s_lead[] = {%s};'
               % (name, ','.join(map(str, data)), name, ','.join(map(str, off)), name, ','.join(map(str, lead))))
        out = out[:m.start()] + new + out[m.end():]
        out = out.replace(f.group(0), 'static const Font %s = { %s_bits, %s_off, %s_lead, %d, %d, %d, %d, %d };' % (name, name, name, name, w, h, first, count, stride))
        print(name, len(arr), '->', len(data) + 4 * count + 2)
    if typedef:
        old = 'typedef struct { const uint8_t *bits; uint8_t w, h, first, count; uint16_t stride; } Font;'
        assert out.count(old) == 1
        out = out.replace(old, 'typedef struct { const uint8_t *bits; const uint16_t *off, *lead; uint8_t w, h, first, count; uint16_t stride; } Font;   /* 8.5b: glyphs without their blank start and end */')
    return out
open(D + '/fonts_trim.h', 'w').write(conv(open(D + '/fonts_full.h').read(), ['F0_BIG', 'F0_MED', 'F0_SML'], True))
open(D + '/fontfrq_trim.h', 'w').write(conv(open(D + '/fontfrq_full.h').read(), ['F_FRQ'], False))

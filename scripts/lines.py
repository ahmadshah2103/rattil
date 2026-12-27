# How wide every line of the mushaf is, and how large the names of the surahs are, measured with the fonts in src/fonts. The app stretches
# a line to the edge of its page, and with src/fonts/lines.json it does not have to measure any text while a page opens. Run this after
# scripts/fonts.py has made the fonts of the print, or when the lines have changed. Needs uharfbuzz and fonttools.
# Usage: python scripts/lines.py
#
# `lines`: a page is one text, with two characters for each line: its width in steps of 0.017 of the size of the letters, in base 36.
# `heads`: the head of each surah, how wide it is and how far it reaches above and below its base line. `space`: how wide the space between
# two words is. `base`: how far the base line of a row is below its middle. All in parts of the size of the letters.
import io, json, pathlib, subprocess
import uharfbuzz as hb
from fontTools.ttLib import TTFont

STEP, DIGITS = 0.017, '0123456789abcdefghijklmnopqrstuvwxyz'
root = pathlib.Path(__file__).resolve().parent.parent

class Pen:
    def __init__(self, file):
        t = TTFont(root / 'src/fonts' / file); t.flavor = None; b = io.BytesIO(); t.save(b)
        self.font = hb.Font(hb.Face(b.getvalue())); self.upem = t['head'].unitsPerEm; self.known = {}
        self.space = t['hmtx'][t.getBestCmap()[32]][0] / self.upem; self.base = (t['hhea'].ascent + t['hhea'].descent) / 2 / self.upem
    def shape(self, text):
        B = hb.Buffer(); B.add_str(text); B.guess_segment_properties(); hb.shape(self.font, B)
        return list(zip(B.glyph_infos, B.glyph_positions))
    def wide(self, w):
        if w not in self.known: self.known[w] = sum(p.x_advance for _, p in self.shape(w)) / self.upem
        return self.known[w]
    def ink(self, text):
        up = down = 0
        for i, p in self.shape(text):
            e = self.font.get_glyph_extents(i.codepoint)
            if e and e.height: up = max(up, e.y_bearing + p.y_offset); down = max(down, -(e.y_bearing + e.height + p.y_offset))
        return [round(x, 3) for x in (sum(p.x_advance for _, p in self.shape(text)) / self.upem, up / self.upem, down / self.upem)]

said = json.loads(subprocess.run(['node', '--no-warnings', root / 'scripts/font-words.ts', 'lines'], capture_output=True, check=True, text=True).stdout)
out = {}
for edition, file in (('1441', 'print-new.woff2'), ('1405', 'print.woff2')):
    pen = Pen(file); rows = []
    for page in said[edition]:
        codes = [round(sum(map(pen.wide, words)) / STEP) for words in page]
        assert max(codes) < 1296
        rows.append(''.join(DIGITS[n // 36] + DIGITS[n % 36] for n in codes))
    out[edition] = {'space': round(pen.space, 4), 'base': round(pen.base, 4), 'heads': [pen.ink(t) for t in said['heads']], 'lines': rows}
(root / 'src/fonts/lines.json').write_text(json.dumps(out, separators=(',', ':')) + '\n')
print({k: (len(v['lines']), sum(map(len, v['lines'])) // 2, v['heads'][1], v['space'], v['base']) for k, v in out.items()})

# Writes src/ui/digits.ts: the Arabic digits of Scheherazade New as outlines, for the sign beside a page of the mushaf. As text they would
# cost a third of a second on each page in WebKit, which prepares the whole font anew for every text in a drawing.
#   python scripts/digits.py node_modules/@fontsource/scheherazade-new/files/scheherazade-new-arabic-700-normal.woff2
import sys
from pathlib import Path
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

font = TTFont(sys.argv[1])
glyphs, names, k = font.getGlyphSet(), font.getBestCmap(), 100 / font['head'].unitsPerEm
out = ['// Made by scripts/digits.py from Scheherazade New (SIL Open Font License). Arabic digits from 0 to 9: how wide each is, and its outline, at a size of 100.', 'export const DIGITS: [number, string][] = [']
for i in range(10):
    glyph, pen = glyphs[names[0x660 + i]], SVGPathPen(glyphs, ntos=lambda v: str(round(v, 1)).removesuffix('.0'))
    glyph.draw(TransformPen(pen, (k, 0, 0, -k, 0, 0)))
    out.append(f"  [{glyph.width * k:.1f}, '{pen.getCommands()}'],")
Path(__file__).parent.parent.joinpath('src/ui/digits.ts').write_text('\n'.join([*out, '];', '']), encoding='utf8')

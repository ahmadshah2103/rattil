# Makes the fonts in src/fonts. Usage: python scripts/fonts.py <DigitalKhattOldMadina-VF.ttf> <DigitalKhattNewMadina-VF.ttf> [print|text|clear|classic|book ...]
# The two fonts are from github.com/DigitalKhatt/oldmadinafont and .../madinafont. Needs fonttools, brotli and uharfbuzz, and `npm install`.
#
# print.woff2          the letters of the printed mushaf, for its pages: one weight, with nothing but what the Quran needs
# text.woff2           the same hand, lighter and more open, for all other Quran text. Its letters are made as large as those of
#                      Scheherazade New, so that one can stand for the other, and words have a space between them
# *-level.woff2        for browsers on WebKitGTK. They draw every letter of a word at one height: the up and down that a font asks
#                      for in its positioning table (GPOS) is lost, and vowel signs land in the wrong place. In these fonts every sign
#                      that has to sit higher or lower is a letter form of its own, drawn there, and its neighbours choose the form
#                      (feature mset, "mark positioning via substitution"). Every word is checked against the original.
#                      book-level is for the library, where whole lines would also stand too high or too low
import collections, copy, io, json, pathlib, re, subprocess, sys, unicodedata
import uharfbuzz as hb
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables import otTables as ot
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphComponent
from fontTools.varLib import instancer

# How many neighbours before and after a rule looks at. The last rule that fits wins, so no rule may stand after
# one that contains it. A sign always has its letter before it.
SIGNS = [(0, 0), (1, 0), (2, 0), (1, 1), (3, 0), (2, 1), (1, 2), (3, 1), (2, 2), (4, 0), (4, 1), (3, 2), (2, 3), (3, 3), (5, 0), (5, 1), (4, 2), (5, 2), (4, 3), (6, 1), (5, 3), (3, 4), (7, 0), (7, 1), (6, 3), (5, 5), (8, 6), (12, 10)]
LETTERS = [(k, n - k) for n in range(8) for k in range(n + 1)] + [(6, 6)]

def hbfont(t):
    b = io.BytesIO(); f = t.flavor; t.flavor = None; t.save(b); t.flavor = f
    return hb.Font(hb.Face(b.getvalue()))

def shape(font, order, w):
    B = hb.Buffer(); B.add_str(w); B.guess_segment_properties(); hb.shape(font, B)
    return [(order[i.codepoint], p.x_advance, p.x_offset, p.y_offset) for i, p in zip(B.glyph_infos, B.glyph_positions)]

def keep_only(t, words):
    """The font with nothing but what the words need."""
    order = t.getGlyphOrder(); font = hbfont(t); used = set()
    for w in words: used |= {g[0] for g in shape(font, order, w)}
    o = subset.Options(); o.layout_features = ['*']; o.layout_closure = False; o.name_IDs = ['*']; o.notdef_outline = True; o.glyph_names = True; o.hinting = False; o.legacy_kern = False; o.drop_tables += ['STAT']
    s = subset.Subsetter(o); s.populate(glyphs=used, unicodes={ord(c) for w in words for c in w}); s.subset(t); t.flavor = None
    b = io.BytesIO(); t.save(b); b.seek(0); return TTFont(b)

def telling(t, words, nb=3, na=1):
    """All pieces of the words that this font can draw, and the few of them that show every sign next to every letter it is found with."""
    order = t.getGlyphOrder(); font = hbfont(t); mark = {g for g, k in t['GDEF'].table.GlyphClassDef.classDefs.items() if k == 3}; seen = set(); few = []
    drawn = re.compile('[' + ''.join(re.escape(chr(c)) for c in t.getBestCmap() if c != 32) + ']+'); every = sorted({x for w in words for x in drawn.findall(w) if any(unicodedata.category(c) != 'Mn' for c in x)}, key=lambda w: (len(w), w))
    for w in every:
        s = shape(font, order, w)[::-1]; g = tuple(x[0] for x in s)
        new = {(g[max(0, i - nb):i], g[i], g[i + 1:i + 1 + na], x[3]) for i, x in enumerate(s) if x[0] in mark} - seen
        if new: seen |= new; few.append(w)
    return [' ', *every], [' ', *few]

def learn(seqs, step, tol, LEVELS):
    """For every glyph the heights by context, short contexts first and longer ones only where they are needed.
    A row: (glyph or None, height, its name for what follows, its name for what comes before)."""
    occ = collections.defaultdict(list)
    for s in seqs:
        for i, (g, y, *_) in enumerate(s):
            if g: occ[g].append((s, i, y))
    def ctx(s, i, nb, na): return None if i < nb or i + na >= len(s) else (tuple(x[2] for x in s[i - nb:i]), tuple(x[3] for x in s[i + 1:i + 1 + na]))
    def fit(ys):  # the height that serves most of them, ends of words first
        c = collections.Counter()
        for y, w in ys: c[y] += w
        best = max({round(y / step) * step for y in c}, key=lambda k: (sum(n for y, n in c.items() if abs(y - k) <= tol), -abs(k)))
        near = [(y, n) for y, n in c.items() if abs(y - best) <= tol]
        return round(sum(y * n for y, n in near) / sum(n for _, n in near) / step) * step if near else best
    rules, given = {}, {}
    for g, every in occ.items():
        if all(abs(y) <= 1 for _, _, y in every): continue
        table = [dict() for _ in LEVELS]; now = [0] * len(every); todo = [j for j, (_, _, y) in enumerate(every) if abs(y) > tol]
        for L, (nb, na) in enumerate(LEVELS):
            if not todo: break
            cs = [ctx(s, i, nb, na) for s, i, _ in every]; wrong = {cs[j] for j in todo} - {None}
            if not wrong: continue
            votes = collections.defaultdict(list)
            for j, c in enumerate(cs):
                if c in wrong: s, i, y = every[j]; votes[c].append((y, 10 ** sum(ctx(s, i, *l) is None for l in LEVELS[L + 1:])))
            for c, v in votes.items(): table[L][c] = fit(v)
            now = [table[L].get(c, n) for c, n in zip(cs, now)]
            todo = [j for j, (_, _, y) in enumerate(every) if abs(now[j] - y) > tol]
        rules[g] = (table, len(todo))
        for (s, i, _), k in zip(every, now): given[id(s), i] = k
    return rules, given

def zero_y(gpos):
    seen = set()
    def walk(o):
        if id(o) in seen: return
        seen.add(id(o))
        if isinstance(o, ot.Anchor):
            o.YCoordinate = 0; o.Format = 1
            for a in ('AnchorPoint', 'XDeviceTable', 'YDeviceTable'):
                if hasattr(o, a): delattr(o, a)
            return
        if type(o).__name__ == 'ValueRecord':
            for a in ('YPlacement', 'YAdvance', 'YPlaDevice', 'YAdvDevice'):
                if hasattr(o, a): delattr(o, a)
            return
        if isinstance(o, (list, tuple)):
            for x in o: walk(x)
        elif hasattr(o, '__dict__'):
            for x in list(o.__dict__.values()): walk(x)
    walk(gpos)

def add_forms(t, forms):
    """Let every new form behave like the letter it was made from. forms: glyph -> [new names]"""
    rank = {g: i for i, g in enumerate(t.getGlyphOrder())}
    def parallel(cov, *lists):
        rows = list(zip(cov.glyphs, *lists)); rows += [(n, *(copy.copy(x) for x in r[1:])) for r in rows for n in forms.get(r[0], ())]
        rows.sort(key=lambda r: rank[r[0]]); cov.glyphs = [r[0] for r in rows]
        for k, l in enumerate(lists): l[:] = [r[k + 1] for r in rows]
    def cover(c): parallel(c)
    def classes(c):
        if c is None: return
        for g, k in list(c.classDefs.items()):
            for n in forms.get(g, ()): c.classDefs[n] = k
    def one(st, lk):
        T, F = st.LookupType, getattr(st, 'Format', 1)
        if T == 1:
            if F == 1: cover(st.Coverage)
            else: parallel(st.Coverage, st.Value); st.ValueCount = len(st.Value)
        elif T == 2:
            if F == 1:
                for p in st.PairSet:
                    r = p.PairValueRecord; new = []
                    for x in r:
                        for n in forms.get(x.SecondGlyph, ()): y = copy.copy(x); y.SecondGlyph = n; new.append(y)
                    p.PairValueRecord = sorted(r + new, key=lambda x: rank[x.SecondGlyph]); p.PairValueCount = len(p.PairValueRecord)
                parallel(st.Coverage, st.PairSet); st.PairSetCount = len(st.PairSet)
            else: cover(st.Coverage); classes(st.ClassDef1); classes(st.ClassDef2)
        elif T == 3: parallel(st.Coverage, st.EntryExitRecord); st.EntryExitCount = len(st.EntryExitRecord)
        elif T == 4:
            parallel(st.MarkCoverage, st.MarkArray.MarkRecord); st.MarkArray.MarkCount = len(st.MarkArray.MarkRecord)
            parallel(st.BaseCoverage, st.BaseArray.BaseRecord); st.BaseArray.BaseCount = len(st.BaseArray.BaseRecord)
        elif T == 5:
            parallel(st.MarkCoverage, st.MarkArray.MarkRecord); st.MarkArray.MarkCount = len(st.MarkArray.MarkRecord)
            parallel(st.LigatureCoverage, st.LigatureArray.LigatureAttach); st.LigatureArray.LigatureCount = len(st.LigatureArray.LigatureAttach)
        elif T == 6:
            parallel(st.Mark1Coverage, st.Mark1Array.MarkRecord); st.Mark1Array.MarkCount = len(st.Mark1Array.MarkRecord)
            parallel(st.Mark2Coverage, st.Mark2Array.Mark2Record); st.Mark2Array.Mark2Count = len(st.Mark2Array.Mark2Record)
        elif T == 8 and F == 3:
            for c in st.BacktrackCoverage + st.InputCoverage + st.LookAheadCoverage: cover(c)
        elif T == 8 and F == 2: cover(st.Coverage); classes(st.BacktrackClassDef); classes(st.InputClassDef); classes(st.LookAheadClassDef)
        else: raise SystemExit(f'lookup type {T} format {F} is not handled')
    def cov(gs):
        c = ot.Coverage(); c.glyphs = sorted({x for g in gs for x in (g, *forms.get(g, ()))}, key=rank.get); return c
    for lk in t['GPOS'].table.LookupList.Lookup:
        subs = [s.ExtSubTable if lk.LookupType == 9 else s for s in lk.SubTable]; done = []
        for s in subs:
            if s.LookupType == 8 and s.Format == 1:  # rules that name single glyphs: one subtable each
                for first, rs in zip(s.Coverage.glyphs, s.ChainPosRuleSet):
                    for r in (rs.ChainPosRule if rs else []):
                        n = ot.ChainContextPos(); n.Format = 3
                        n.BacktrackCoverage = [cov([g]) for g in r.Backtrack]; n.InputCoverage = [cov([g]) for g in [first, *r.Input]]; n.LookAheadCoverage = [cov([g]) for g in r.LookAhead]
                        n.BacktrackGlyphCount, n.InputGlyphCount, n.LookAheadGlyphCount = len(n.BacktrackCoverage), len(n.InputCoverage), len(n.LookAheadCoverage)
                        n.PosLookupRecord = r.PosLookupRecord; n.PosCount = len(r.PosLookupRecord); done.append(n)
            else: one(s, lk); done.append(s)
        lk.SubTable = done; lk.LookupType = done[0].LookupType if done else lk.LookupType; lk.SubTableCount = len(done)
    gd = t['GDEF'].table; classes(gd.GlyphClassDef); classes(getattr(gd, 'MarkAttachClassDef', None))
    if getattr(gd, 'MarkGlyphSetsDef', None):
        for c in gd.MarkGlyphSetsDef.Coverage: cover(c)

def enlarge(t, new):
    t.setGlyphOrder(new); t['glyf'].glyphOrder = new
    if hasattr(t, '_reverseGlyphOrderDict'): del t._reverseGlyphOrderDict

def halves(t):
    """Lam and alif become one letter, and a sign on its second half sits lower than one on the first. Only the positioning knows which
    is which, so a sign on the second half gets a name of its own while the two are still apart."""
    order = t.getGlyphOrder(); c = t.getBestCmap(); marks = [g for g in order if t['GDEF'].table.GlyphClassDef.classDefs.get(g) == 3]; second = {g: g + '.second' for g in marks}
    for g, n in second.items(): t['glyf'].glyphs[n] = copy.deepcopy(t['glyf'][g]); t['hmtx'].metrics[n] = t['hmtx'].metrics[g]
    enlarge(t, [*order, *second.values()]); add_forms(t, {g: [n] for g, n in second.items()})
    L = t['GSUB'].table.LookupList; one = ot.SingleSubst(); one.mapping = second; rows = []
    for before in ([c[0x627]], [c[0x644]]), ([c[0x627]], marks, [c[0x644]]):  # from the sign back to the lam
        o = ot.ChainContextSubst(); o.Format = 3; r = ot.SubstLookupRecord(); r.SequenceIndex, r.LookupListIndex = 0, len(L.Lookup)
        def cov(g): k = ot.Coverage(); k.glyphs = g; return k
        o.BacktrackCoverage, o.InputCoverage, o.LookAheadCoverage, o.SubstLookupRecord = [cov(g) for g in before], [cov(marks)], [], [r]
        o.BacktrackGlyphCount, o.InputGlyphCount, o.LookAheadGlyphCount, o.SubstCount = len(before), 1, 0, 1; rows.append(o)
    for kind, subs in (1, [one]), (6, rows): k = ot.Lookup(); k.LookupType, k.LookupFlag, k.SubTable, k.SubTableCount = kind, 0, subs, len(subs); L.Lookup.append(k)
    L.LookupCount = len(L.Lookup); done = 0
    for f in t['GSUB'].table.FeatureList.FeatureRecord:
        if f.FeatureTag == 'ccmp' and len(L.Lookup) - 1 not in f.Feature.LookupListIndex: f.Feature.LookupListIndex.append(len(L.Lookup) - 1); f.Feature.LookupCount += 1; done += 1
    assert done, 'this font has no ccmp'

def bake(t, words, family, step, tol, every=None):
    """step: heights are a multiple of it, tol: what may be left over; both in font units. every: what to check, if it is more than what to learn from."""
    order = t.getGlyphOrder(); font = hbfont(t); glyf = t['glyf']; upem = t['head'].unitsPerEm
    empty = {g for g in order if glyf[g].numberOfContours == 0}
    before = {w: shape(font, order, w) for w in words}; mark = {g for g, k in t['GDEF'].table.GlyphClassDef.classDefs.items() if k == 3}
    form = lambda g, k: f'{g}.y{k}'.replace('-', 'm') if k else g
    logical = [[(g, 0 if g in empty else y) for g, _, _, y in reversed(s)] for s in before.values()]
    # letters first, from the end of the word: a letter stands on the one that follows it
    forms = collections.defaultdict(list); height = {}
    for s in logical:
        for g, y in s:
            if g not in mark and y and form(g, y) not in height: height[form(g, y)] = y; forms[g].append(form(g, y))
    rows = [[(g, y) for g, y in s if g not in mark] for s in logical]
    keep = [[(g, y, g, form(g, y)) for g, y in s] for s in rows]; A, given = learn(keep, 1, 0, LETTERS)  # what comes before is not raised yet
    second = []
    for s, r in zip(logical, keep):  # the signs see the letters as they really came out
        n = iter(range(len(r))); second.append([(g, y, g, g) if g in mark else (None, 0, *[form(g, given.get((id(r), next(n)), 0))] * 2) for g, y in s])
    B, _ = learn(second, step, tol, SIGNS)
    for g, (tb, _) in B.items():
        for k in sorted({k for lv in tb for k in lv.values() if k}): height[form(g, k)] = k; forms[g].append(form(g, k))
    new_order = order + [n for g in forms for n in forms[g]]
    for g in forms:
        for n in forms[g]:
            c = GlyphComponent(); c.glyphName = g; c.x, c.y = 0, height[n]; c.flags = 0x0002 | 0x0004
            o = Glyph(); o.numberOfContours = -1; o.components = [c]; glyf.glyphs[n] = o; t['hmtx'].metrics[n] = t['hmtx'].metrics[g]
    enlarge(t, new_order)
    rank = {g: i for i, g in enumerate(new_order)}
    if 'post' in t: t['post'].formatType = 3.0
    zero_y(t['GPOS'].table); add_forms(t, forms)
    gs = t['GSUB'].table; L = gs.LookupList.Lookup
    def cov(names):  # a sign in any of its forms, a letter in just the one
        c = ot.Coverage(); c.glyphs = sorted({x for g in names for x in ((g, *forms.get(g, ())) if g in mark else (g,))}, key=rank.get); return c
    def patterns(lv, nb, na):
        """Neighbours that lead to the same height are written as one set, position by position."""
        by = collections.defaultdict(set)
        for (b, a), k in lv.items(): by[k].add((*reversed(b), *a))
        for k, cs in by.items():
            pats = [tuple(frozenset([x]) for x in c) for c in cs]
            for pos in range(nb + na):
                m = collections.defaultdict(set)
                for p in pats: m[p[:pos] + p[pos + 1:]] |= p[pos]
                pats = [r[:pos] + (frozenset(x),) + r[pos:] for r, x in m.items()]
            for p in pats: yield k, [cov(x) for x in p[:nb]], [cov(x) for x in p[nb:]]
    def far(kind, xs):  # reached by long offsets: there are too many for short ones
        o = []
        for x in xs: e = kind(); e.Format = 1; e.ExtSubTable = x; o.append(e)
        return o
    def lookup(subs, flag, kind=ot.ExtensionSubst):
        k = ot.Lookup(); k.LookupType = 7; k.LookupFlag = flag; k.SubTable = far(kind, subs); k.SubTableCount = len(subs); L.append(k); return len(L) - 1
    use = []; count = [0, 0]
    subs = []
    for i in range(len(LETTERS) - 1, -1, -1):
        for g, (tb, _) in A.items():
            for k, b, a in patterns(tb[i], *LETTERS[i]):
                r = ot.ReverseChainSingleSubst(); r.Format = 1; c = ot.Coverage(); c.glyphs = [g]; r.Coverage = c; r.BacktrackCoverage, r.LookAheadCoverage = b, a
                r.BacktrackGlyphCount, r.LookAheadGlyphCount = len(b), len(a); r.Substitute = [form(g, k)]; r.GlyphCount = 1; subs.append(r)
    count[0] = len(subs)
    if subs: use.append(lookup(subs, 0x0008))
    signs = {g: f for g, f in forms.items() if g in mark}; first = len(L)
    for n in range(max(map(len, signs.values()))):
        o = ot.SingleSubst(); o.mapping = {g: f[n] for g, f in signs.items() if len(f) > n}
        k = ot.Lookup(); k.LookupType = 1; k.LookupFlag = 0; k.SubTable = [o]; k.SubTableCount = 1; L.append(k)
    for g, (tb, _) in B.items():
        subs = []
        for i in range(len(SIGNS) - 1, -1, -1):
            for k, b, a in patterns(tb[i], *SIGNS[i]):
                o = ot.ChainContextSubst(); o.Format = 3; c = ot.Coverage(); c.glyphs = [g]; o.BacktrackCoverage, o.InputCoverage, o.LookAheadCoverage = b, [c], a
                o.BacktrackGlyphCount, o.InputGlyphCount, o.LookAheadGlyphCount = len(b), 1, len(a); o.SubstLookupRecord = []
                if k: r = ot.SubstLookupRecord(); r.SequenceIndex = 0; r.LookupListIndex = first + forms[g].index(form(g, k)); o.SubstLookupRecord = [r]
                o.SubstCount = len(o.SubstLookupRecord); subs.append(o)
        if subs: use.append(lookup(subs, 0)); count[1] += len(subs)
    gs.LookupList.LookupCount = len(L)
    for lk in t['GPOS'].table.LookupList.Lookup: lk.SubTable = far(ot.ExtensionPos, lk.SubTable); lk.LookupType = 9
    # Arabic text takes it last of all; a lone sign has no script of its own
    for tag, scripts in (('mset', [r for r in gs.ScriptList.ScriptRecord if r.ScriptTag != 'DFLT']), ('calt', [r for r in gs.ScriptList.ScriptRecord if r.ScriptTag == 'DFLT'])):
        if not scripts: continue
        f = ot.Feature(); f.FeatureParams = None; f.LookupListIndex = use; f.LookupCount = len(use)
        fr = ot.FeatureRecord(); fr.FeatureTag = tag; fr.Feature = f; gs.FeatureList.FeatureRecord.append(fr); at = len(gs.FeatureList.FeatureRecord) - 1; gs.FeatureList.FeatureCount = at + 1
        for sr in scripts:
            for ls in [sr.Script.DefaultLangSys, *(r.LangSys for r in sr.Script.LangSysRecord)]:
                if ls: ls.FeatureIndex.append(at); ls.FeatureCount = len(ls.FeatureIndex)
    print(family, 'forms', len(new_order) - len(order), 'rules for letters and signs', count, flush=True)
    rename(t, family)
    b = io.BytesIO(); t.save(b)
    # proof: every word again, with the new font, letter by letter
    order2 = new_order; back = {n: (g, height[n]) for g in forms for n in forms[g]}
    font2 = hb.Font(hb.Face(b.getvalue())); worst = 0; wrong = []; up = 0
    for w in every or words:
        a, z = before.get(w) or shape(font, order, w), shape(font2, order2, w)
        if len(a) != len(z): wrong.append((w, 'length')); continue
        for (g, xa, xo, yo), (h, xa2, xo2, yo2) in zip(a, z):
            base, k = back.get(h, (h, 0))
            if base != g or xa != xa2 or xo != xo2: wrong.append((w, g, h, xa - xa2, xo - xo2)); break
            up = max(up, abs(yo2))
            if g not in empty:
                d = abs(k - yo); worst = max(worst, d)
                if d > max(tol + step, upem / 18): wrong.append((w, g, yo, k)); break
    print(f'{family}: {len(every or words)} words, {len(new_order) - len(order)} new forms, {sum(count)} rules, not settled {sum(r[1] for r in A.values())} letters and {sum(r[1] for r in B.values())} signs | drawn elsewhere: {len(wrong)} words {wrong[:4]} | most off {worst / upem:.4f} em | heights still asked for by position: {up}')
    return b.getvalue(), wrong

def rename(t, family):
    for r in list(t['name'].names):
        if r.nameID in (1, 4, 16): r.string = family
        elif r.nameID == 6: r.string = family.replace(' ', '')
        elif r.nameID == 3: r.string = family + ' 1'
        elif r.nameID in (2, 17): r.string = 'Regular'

def fitted(t, scale, space, above, below):
    """Letters larger by `scale`, a space between words, and what a line has above and below its base, in sizes of the letter."""
    u = t['head'].unitsPerEm = round(t['head'].unitsPerEm / scale); h, o = t['hhea'], t['OS/2']
    t['hmtx'][t.getBestCmap()[32]] = (round(space * u), 0)
    h.ascent = o.sTypoAscender = o.usWinAscent = round(above * u); h.lineGap = o.sTypoLineGap = 0
    h.descent = o.sTypoDescender = -round(below * u); o.usWinDescent = round(below * u); o.fsSelection |= 128
    return t

if __name__ == '__main__':
    root = pathlib.Path(__file__).resolve().parent.parent; out = root / 'src/fonts'; pack = root / 'node_modules/@fontsource'; bad = 0
    said = json.loads(subprocess.run(['node', root / 'scripts/font-words.ts'], capture_output=True, check=True, text=True).stdout)
    only = sys.argv[3:]
    for key, font, words, family, step, tol in (
        ('print', sys.argv[1], said['print'], 'Rattil Print', .02, .025),
        ('print-new', sys.argv[2], said['print'], 'Rattil Print New', .02, .025),
        ('text', sys.argv[2], said['text'], 'Rattil Text', .012, .014),
        ('clear', pack / 'scheherazade-new/files/scheherazade-new-arabic-400-normal.woff2', said['flow'], 'Rattil Clear', .008, .008),
        ('classic', pack / 'amiri-quran/files/amiri-quran-arabic-400-normal.woff2', said['flow'], 'Rattil Classic', .008, .008),
        ('book', pack / 'scheherazade-new/files/scheherazade-new-arabic-400-normal.woff2', said['book'], 'Rattil Book', .012, .012)):
        if only and key not in only: continue
        t = TTFont(font)
        if 'fvar' in t: t = instancer.instantiateVariableFont(t, {a.axisTag: (540 if key == 'print-new' else 400) if a.axisTag == 'wght' else a.defaultValue for a in t['fvar'].axes})
        every = None
        if key == 'book': every, words = telling(t, words); print(len(every), 'words, learnt from', len(words), flush=True)
        t = keep_only(t, every or words)
        if key == 'book': halves(t)
        if key == 'text': fitted(t, 1.06, .27, 1.42, .62)
        if key == 'print-new': t['head'].unitsPerEm = round(t['head'].unitsPerEm / .93) # its lines are wider: now both prints fill the same page
        u = t['head'].unitsPerEm
        if key in ('print', 'print-new', 'text'): rename(t, family); t.flavor = 'woff2'; t.save(out / f'{key}.woff2'); t.flavor = None
        data, wrong = bake(t, words, family + ' Level', round(u * step), round(u * tol), every); bad += len(wrong)
        x = TTFont(io.BytesIO(data)); x.flavor = 'woff2'; x.save(out / f'{key}-level.woff2')
    if bad: sys.exit(f'{bad} words are not drawn as in the original')

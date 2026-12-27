# Fetches the pages of the Muwatta out of the public dump of Arabic Wikisource, without loading the rest of it (270 MB).
# python3 -I pages.py <index.txt.bz2, loaded before> <muwatta.json>
# Used on 27 December 2026 with the dump of 1 December 2026: 46 pages, most of them last changed in 2008.
import bz2, html, json, re, subprocess, sys
AT = 'https://dumps.wikimedia.org/arwikisource/latest/arwikisource-latest-pages-articles-multistream.xml.bz2'
rows = [l.split(':', 2) for l in bz2.open(sys.argv[1], 'rt', encoding='utf8').read().splitlines()]
offs, want = sorted({int(r[0]) for r in rows}), {r[2]: int(r[0]) for r in rows if r[2] == 'الموطأ' or r[2].startswith('موطأ الإمام مالك/')}
out = {}
for o in sorted(set(want.values())):
    k = offs.index(o); end = offs[k + 1] - 1 if k + 1 < len(offs) else ''
    x = bz2.decompress(subprocess.run(['curl', '-sf', '-m', '60', '-r', f'{o}-{end}', AT], capture_output=True, check=True).stdout).decode('utf8')
    for p in re.findall(r'<page>.*?</page>', x, re.S):
        t = html.unescape(re.search(r'<title>(.*?)</title>', p).group(1))
        if t in want: out[t] = {'text': html.unescape(re.search(r'<text[^>]*>(.*?)</text>', p, re.S).group(1)), 'revision': int(re.search(r'<revision>\s*<id>(\d+)', p).group(1))}
assert set(out) == set(want), set(want) - set(out)
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False)
print(len(out), 'pages')

import json,glob,sys,collections; S='/work/'
R=[json.loads(l) for f in sorted(glob.glob(S+f'trial/{sys.argv[1]}-reta-?.jsonl')) for l in open(f) if l.strip()]
print('VOWEL not found: word, said, what the model said about it (first, sure)'); c=collections.Counter(); n=0
for r in R:
    if r['kind']!='vowel' or r['hit']: continue
    P=[p for p in r['pairs'] if p['w']==r['p']]; m=max([p['by'] for p in P],default=None); c['none' if m is None else '>6' if m>6 else '2..6' if m>2 else '0..2' if m>0 else '-3..0' if m>-3 else '<-3']+=1
    if (m is None or m<3) and n<26: n+=1; print(r['id'],r['word'],'|',r['said'],'|',[(p['by'],p['o'],p['c'],p['sure'],p['t']) for p in P],r['b0'])
print(c)
print('\nFALSE at 5: recording, word, against, by what'); T=0
for r in R:
    if r['kind']!='right': continue
    for p in r['pairs']:
        if p['by']>5 and not any(abs(s['w']-p['w'])<=1 for s in r['slips']): T+=1; print(r['id'],'w',p['w'],'of',r['n'],'letter',p['c'],'→',p['o'] or 'nothing',p['by'],'sure' if p['sure'] else 'soon','fit',p['f'])
print(T)

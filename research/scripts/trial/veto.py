import json,glob,collections,numpy as np; S='/work/'
R=[json.loads(l) for f in sorted(glob.glob(S+'trial/l3-reta-?.jsonl')) for l in open(f) if l.strip()]
def by(r,w):
    z=[p['by'] for p in r['pairs'] if p['w']==w]; return max(z) if z else None
print('alarms of the first check in right recordings:')
for r in R:
    if r['kind']=='right':
        for s in r['slips']: print(' ',r['id'],s['word'],s['kind'],'mended' if s['mended'] else '','fit',[p['f'] for p in r['pairs'] if p['w']==s['w']][-1:],'second',by(r,s['w']))
H=collections.defaultdict(list)
for r in R:
    if r['kind']!='right' and r['hit']: H[r['kind'],r['as']].append(by(r,r['p']) if by(r,r['p']) is not None else 99)
for k,v in H.items(): print(k,len(v),'second below -3 / 0 / 2:',sum(x<-3 for x in v),sum(x<0 for x in v),sum(x<2 for x in v))

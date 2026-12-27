import json,glob,collections,itertools,numpy as np
S='/work/'
R=[json.loads(l) for f in sorted(glob.glob(S+'voice/con?.jsonl')) for l in open(f)]
hz=lambda s:100*2**(s/12)
for w in sorted({r['who'] for r in R if r['set']=='pro'}):
    Q=[r for r in R if r['who']==w and r['voiced']>200]; print(f"{w[:28]:28s} {len(Q):4d} verses | middle {hz(np.median([r['med'] for r in Q])):.0f} Hz | 5-95 % of a verse spans {np.median([r['hi']-r['lo'] for r in Q]):.1f} semitones")
sex={str(c[0]):c[9] for c in json.load(open(S+'ml/reta/index.json'))}
for s in ('male','female'):
    Q=[r['med'] for r in R if r['set']=='phone' and sex.get(r['who'].split('#')[1])==s and r['voiced']>100]
    if Q: print('learners',s,len(Q),'middle, 10-50-90 %:',[round(hz(v)) for v in np.percentile(Q,[10,50,90])],'Hz')
Q=[r['med'] for r in R if r['set']=='student' and r['voiced']>100]; print('students',len(Q),[round(hz(v)) for v in np.percentile(Q,[10,50,90])])
# heavy-light pairs of the same voice in the same recitation, long a against long a
F=json.load(open(S+'voice/form.json')); by=collections.defaultdict(lambda:{'heavy':[],'light':[]})
for r in F:
    if r['set']=='pro' and r['long']: by[r['id']][r['kind']].append(r['f2'])
pairs=[(np.median(v['heavy']),np.median(v['light'])) for v in by.values() if v['heavy'] and v['light']]; q=np.array([a/b for a,b in pairs]); print('heavy / light long a in the same verse:',len(q),'verses, 10-50-90 %:',np.percentile(q,[10,50,90]).round(2),'| below 0.9: %.0f %%'%(100*np.mean(q<.9)))
by=collections.defaultdict(lambda:{'heavy':[],'light':[]})
for r in F:
    if r['set']=='pro' and r['long']: by[r['who']][r['kind']].append(r['f2'])
o=[];l=[]
rng=np.random.default_rng(1)
for v in by.values():
    if len(v['heavy'])>=3 and len(v['light'])>=6:
        for _ in range(4000): o.append(np.median(rng.choice(v['heavy'],3))/np.median(rng.choice(v['light'],3))); l.append(np.median(rng.choice(v['light'],3))/np.median(rng.choice(v['light'],3)))
o=np.array(o);l=np.array(l); print('three heavy against three light by one voice: below 0.88 in %.1f %%; three light against three light: %.1f %%'%(100*np.mean(o<.88),100*np.mean(l<.88)))

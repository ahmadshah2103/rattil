import json,collections,numpy as np
S='/work/voice/'
F=json.load(open(S+'form.json')); H={(r['id'],r['i']):r for r in json.load(open(S+'sifa.json'))}
own=collections.defaultdict(list)
for r in F:
    if r['kind']=='light': own[r['id'] if r['set']=='phone' else r['who']].append(r['f2'])
for r in F:
    k=r['id'] if r['set']=='phone' else r['who']; r['rel']=r['f2']/np.median(own[k]) if len(own[k])>=2 else np.nan; r['llr']=H.get((r['id'],r['i']),{}).get('llr',np.nan)
F=[r for r in F if np.isfinite(r['rel']) and np.isfinite(r['llr'])]
P=[r for r in F if r['set']=='pro']
for name,sel in (('all heavy letters',lambda r:True),('r only',lambda r:r['s']=='ر')):
    Q=[r for r in P if r['kind']=='heavy' and sel(r)]; a=np.array([r['rel'] for r in Q]); b=np.array([r['llr'] for r in Q])
    print('professionals,',name,len(Q),'| called light by the formant (>=.9) %.1f %%, by the output (<0) %.1f %%, by both %.1f %%'%(100*np.mean(a>=.9),100*np.mean(b<0),100*np.mean((a>=.9)&(b<0))),'| rank correlation of the two %.2f'%np.corrcoef(np.argsort(np.argsort(-a)),np.argsort(np.argsort(b)))[0,1])
Q=[r for r in P if r['kind']=='light']; a=np.array([r['rel'] for r in Q]); b=np.array([r['llr'] for r in Q]); print('professionals, light',len(Q),'| called heavy by the formant (<.85) %.1f %%, by the output (>0) %.1f %%, by both %.1f %%'%(100*np.mean(a<.85),100*np.mean(b>0),100*np.mean((a<.85)&(b>0))))
L=[json.loads(l) for l in open(S+'spots.jsonl')]; lab={e['id']:e['label'] for e in L}
W=[r for r in F if r['set']=='phone' and r['i'] in (10,18)]
for l in ('correct','in_correct',None):
    ids={r['id'] for r in W if lab[r['id']]==l}; both={r['id'] for r in W if lab[r['id']]==l and r['rel']>=.9 and r['llr']<0}; o={r['id'] for r in W if lab[r['id']]==l and r['llr']<0}; f={r['id'] for r in W if lab[r['id']]==l and r['rel']>=.9}
    print('learners, label',l,len(ids),'recordings | an r sounds light by the formant',len(f),', by the output',len(o),', by both',len(both))

import json,glob,collections,numpy as np
S='/work/'; ld=lambda p:[json.loads(l) for f in sorted(glob.glob(S+p)) for l in open(f) if l.strip()]
F=ld('pipe/fd-?.jsonl'); A=[r for r in ld('ml/t7/reta-*.jsonl') if r['kind'] in('cons','vowel')]
us=lambda r: bool(r['o']) or r['nk'] not in('','bounce','long'); by=lambda r: r['by'] if us(r) else -60; til=lambda r: max(r['ts'], r['td'] if r['nk'] not in('','bounce','long') else -60); fc=lambda r:max(r['s'],r['d']); fs=lambda r:r['s']
def planted(R,f,name):
    out=name.ljust(34)
    for k in('cons','vowel'):
        c=np.sort([f(r) for r in R if r['L']=='correct' and not r['m'] and r['kind']==k])[::-1]; w=np.array([f(r) for r in R if r['m'] and r['kind']==k and r['L']=='correct']); out+=f" | {'letters' if k=='cons' else 'vowels'} ({len(w)}) at .1/.25/.5/1 % false: "+' '.join(f'{100*np.mean(w>c[int(q*len(c))]):.1f}' for q in(.001,.0025,.005,.01))
    print(out)
planted(A,by,'ours'); planted(A,til,'Tilawa'); planted(F,fc,'FastConformer, left out too'); planted(F,fs,'FastConformer, only changed')
auc=lambda a,b: float(np.mean([(b<x).mean()+.5*(b==x).mean() for x in a]))
def clip(R,f):
    d={};
    for r in R:
        if not r['m']: d[r['id'].lstrip('r').zfill(4)]=max(d.get(r['id'].lstrip('r').zfill(4),-60),f(r))
    return d
L={r['id'].lstrip('r').zfill(4):r['L'] for r in A}; bs=lambda r: r['by'] if r['o'] else -60; ts=lambda r:r['ts']; SA=[r for r in ld('ml/t7s/reta-*.jsonl') if r['kind'] in('cons','vowel')]
V={'ours':clip(A,by),'ours, changed only':clip(A,bs),'Salam':clip(SA,by),'Salam, changed only':clip(SA,bs),'Tilawa':clip(A,til),'Tilawa, changed only':clip(A,ts),'FastConformer':clip(F,fc),'FastConformer, changed only':clip(F,fs)}; ids=[i for i in L if all(i in v for v in V.values())]
rk=lambda d:dict(zip(ids,np.argsort(np.argsort([d[i] for i in ids])))); R={k:rk(v) for k,v in V.items()}
def mix(*k): V[' + '.join(x.replace(', changed only','*') for x in k)]={i:sum(R[x][i] for x in k) for i in ids}
mix('ours','Tilawa'); mix('ours','Tilawa, changed only'); mix('ours','FastConformer'); mix('ours','FastConformer, changed only'); mix('Tilawa','FastConformer, changed only'); mix('ours','Tilawa','FastConformer, changed only'); mix('Salam','FastConformer, changed only')
c=[i for i in ids if L[i]=='correct']; w=[i for i in ids if L[i]=='in_correct']; rng=np.random.default_rng(5); B=[(rng.integers(0,len(w),len(w)),rng.integers(0,len(c),len(c))) for _ in range(1000)]; ref=None; print(len(c),'correct',len(w),'marked wrong')
for n,v in V.items():
    a=np.array([v[i] for i in w]);b=np.array([v[i] for i in c]); d=np.array([auc(a[x],b[y]) for x,y in B]); ref=d if ref is None else ref; q=np.percentile(d-ref,[2.5,97.5]); s=np.sort(b)[::-1]; print(f"  {n:36s} {auc(a,b):.3f} ({q[0]:+.3f} to {q[1]:+.3f}) at 5/10/20 %: "+' '.join(f'{100*np.mean(a>s[int(f*len(s))]):.0f}' for f in(.05,.1,.2)))

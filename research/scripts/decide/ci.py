import json,glob,os,numpy as np; D='/work/dec/'; X={os.path.basename(p)[:-5]:json.load(open(p)) for p in glob.glob(D+'b/*.json')}
Q=(.0025,.005,.01); rng=np.random.default_rng(3); out={}
def prep(r,k):
    ids=sorted({i for i,_,_ in X['ours']['neg']}); ix={i:n for n,i in enumerate(ids)}; f=lambda z:(np.array([ix[i] for i,kk,v in z if kk==k]),np.array([v for i,kk,v in z if kk==k])); return len(ids),f(r['neg']),f(r['pos'])
def meas(n,neg,pos,w):
    # mean share found at 0.25, 0.5 and 1 % false doubts, recordings weighted
    o=np.argsort(-neg[1]); cw=np.cumsum(w[neg[0]][o]); tot=cw[-1]; r=[]
    for q in Q: t=neg[1][o][min(len(o)-1,np.searchsorted(cw,q*tot))]; pw=w[pos[0]]; r.append((pw*(pos[1]>t)).sum()/pw.sum())
    return np.array(r)
W=None
for n,r in X.items():
    out[n]={}
    for k in('cons','vowel'):
        N,a,b=prep(r,k); 
        if W is None: W=[np.bincount(rng.integers(N,size=N),minlength=N).astype(float) for _ in range(600)]
        out[n][k]=(meas(N,a,b,np.ones(N)),np.array([meas(N,a,b,w) for w in W]))
def line(n): return ' | '.join(f"{100*out[n][k][0][1]:.0f} ({100*np.percentile(out[n][k][1][:,1],2.5):.0f}-{100*np.percentile(out[n][k][1][:,1],97.5):.0f}), mean of three {100*out[n][k][0].mean():.0f}" for k in('cons','vowel'))
for n in ['ours','Tilawa']+[f'{s}-{h}-1' for s in 'abcde' for h in(1,4,16,0)]+[x for x in out if x.endswith('long')]:
    if n in out: print(f'{n:12s}',line(n), '| not seen %.4f'%X[n]['val'][0] if 'val' in X[n] else '')
print('differences, mean of three, letters')
for a,b in(('c-0-1','b-0-1'),('d-0-1','c-0-1'),('e-0-1','c-0-1'),('c-0-1','Tilawa'),('b-0-1','Tilawa'),('b-0-1','ours'),('e-0-2-long','c-0-2-long'),('e-0-2-long','c-0-1'),('e-0-2-long','b-0-1'),('e-0-2-long','Tilawa'),('e-0-2-long','ours'),('c-0-1','ours')):
    if a in out:
        for k in('cons','vowel'): d=100*(out[a][k][1].mean(1)-out[b][k][1].mean(1)); print(f'  {a} against {b}, {k}: {100*(out[a][k][0].mean()-out[b][k][0].mean()):+.0f} ({np.percentile(d,2.5):+.0f} to {np.percentile(d,97.5):+.0f})')
json.dump({n:{k:[float(x) for x in out[n][k][0]] for k in out[n]} for n in out},open(D+'ci.json','w'))
